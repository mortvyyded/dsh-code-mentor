import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm, stat, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withDataLock } from '../lib/locking.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const P_ROOT = path.resolve(HERE, '..');
const W_ROOT = P_ROOT;
const PY_LOCK = path.join(W_ROOT, 'tools', 'data_lock.py');
const LOCK_URL = pathToFileURL(path.join(P_ROOT, 'lib', 'locking.js')).href;

async function tempRoot(prefix = 'cm-lock-') {
  const root = await mkdtemp(path.join(os.tmpdir(), prefix));
  const ws = path.join(root, 'ws');
  await mkdir(path.join(ws, 'progress'), { recursive: true });
  return { root, ws, progress: path.join(ws, 'progress'), async cleanup() { await rm(root, { recursive: true, force: true }); } };
}

async function waitFor(predicate, timeoutMs = 8000, intervalMs = 20) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return true;
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
  return false;
}

function nodeHolderScript() {
  return `
import fs from 'node:fs/promises';
import path from 'node:path';
import { withDataLock } from ${JSON.stringify(LOCK_URL)};
const ws = process.argv[2];
const ready = path.join(ws, 'holder-ready');
await withDataLock(ws, async () => {
  await fs.writeFile(ready, String(process.pid));
  await new Promise(resolve => setTimeout(resolve, 30000));
}, { timeoutMs: 3000 });
`;
}

function pythonHolderScript() {
  return `
import pathlib, sys, time
sys.path.insert(0, ${JSON.stringify(path.dirname(PY_LOCK))})
from data_lock import data_lock
ws = pathlib.Path(sys.argv[1])
with data_lock(ws / 'progress', timeout_ms=3000):
    (ws / 'holder-ready').write_text(str(__import__('os').getpid()), encoding='utf-8')
    time.sleep(30)
`;
}

function nodeWriterScript() {
  return `
import fs from 'node:fs/promises';
import path from 'node:path';
import { withDataLock } from ${JSON.stringify(LOCK_URL)};
const ws = process.argv[2];
const topic = process.argv[3];
const timeout = Number(process.argv[4] || 4000);
const delay = Number(process.argv[5] || 0);
await withDataLock(ws, async () => {
  if (delay) await new Promise(resolve => setTimeout(resolve, delay));
  const file = path.join(ws, 'progress', 'scores.jsonl');
  let source = '';
  try { source = await fs.readFile(file, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  await fs.writeFile(file, source + JSON.stringify({ topic }) + '\\n', 'utf8');
}, { timeoutMs: timeout });
console.log('NODE_OK');
`;
}

function pythonWriterScript() {
  return `
import json, pathlib, sys, time
sys.path.insert(0, ${JSON.stringify(path.dirname(PY_LOCK))})
from data_lock import data_lock
ws = pathlib.Path(sys.argv[1]); topic = sys.argv[2]
timeout = int(sys.argv[3]) if len(sys.argv) > 3 else 4000
with data_lock(ws / 'progress', timeout_ms=timeout):
    file = ws / 'progress' / 'scores.jsonl'
    source = file.read_text(encoding='utf-8') if file.exists() else ''
    file.write_text(source + json.dumps({'topic': topic}, ensure_ascii=False) + '\\n', encoding='utf-8')
print('PY_OK')
`;
}

function spawnProcess(command, args, options = {}) {
  const child = spawn(command, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', data => { stdout += String(data); });
  child.stderr.on('data', data => { stderr += String(data); });
  const done = new Promise(resolve => child.on('close', code => resolve({ code, stdout, stderr })));
  return { child, done };
}

function runSync(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8', timeout: 30000, windowsHide: true, ...options,
  });
  return { code: result.status, stdout: result.stdout || '', stderr: result.stderr || '' };
}

test('S3: live Node/Python owner blocks the other runtime; dead owner is recovered', async () => {
  assert.ok(existsSync(PY_LOCK), 'sibling W tools/data_lock.py is required');
  const fixture = await tempRoot();
  try {
    const { root, ws, progress } = fixture;
    const nodeScript = path.join(root, 'node-holder.mjs');
    await writeFile(nodeScript, nodeHolderScript(), 'utf8');
    const holder = spawnProcess(process.execPath, [nodeScript, ws]);
    try {
      assert.ok(await waitFor(async () => existsSync(path.join(ws, 'holder-ready'))));
      const owner = JSON.parse(await readFile(path.join(progress, '.code-mentor.lock', 'owner.json'), 'utf8'));
      assert.equal(owner.pid, holder.child.pid);
      const py = runSync('python', ['-B', '-X', 'utf8', '-c', pythonWriterScript(), ws, 'blocked', '400']);
      assert.notEqual(py.code, 0, py.stdout + py.stderr);
      assert.match(py.stdout + py.stderr, /data-lock-busy/);
      assert.equal(existsSync(path.join(progress, 'scores.jsonl')), false);
      assert.equal(existsSync(path.join(progress, '.code-mentor.lock', 'owner.json')), true);
    } finally {
      holder.child.kill();
      await holder.done;
    }
    assert.ok(await waitFor(async () => existsSync(path.join(progress, '.code-mentor.lock', 'owner.json'))));
    const writer = path.join(root, 'node-writer.mjs');
    await writeFile(writer, nodeWriterScript(), 'utf8');
    const recovered = runSync(process.execPath, [writer, ws, 'after-dead', '4000']);
    assert.equal(recovered.code, 0, recovered.stderr);
    assert.match(await readFile(path.join(progress, 'scores.jsonl'), 'utf8'), /after-dead/);
    assert.equal(existsSync(path.join(progress, '.code-mentor.lock')), false);

    // Reverse direction: Python holds, Node waits and fails on bounded timeout.
    await rm(path.join(ws, 'holder-ready'), { force: true });
    const pyScript = path.join(root, 'py-holder.py');
    await writeFile(pyScript, pythonHolderScript(), 'utf8');
    const pyHolder = spawnProcess('python', ['-B', '-X', 'utf8', pyScript, ws]);
    try {
      assert.ok(await waitFor(async () => existsSync(path.join(ws, 'holder-ready'))));
      const blocked = runSync(process.execPath, [writer, ws, 'blocked-node', '400']);
      assert.notEqual(blocked.code, 0);
      assert.match(blocked.stdout + blocked.stderr, /data-lock-busy/);
      assert.equal((await readFile(path.join(progress, 'scores.jsonl'), 'utf8')).includes('blocked-node'), false);
    } finally {
      pyHolder.child.kill();
      await pyHolder.done;
    }
    assert.ok(await waitFor(async () => existsSync(path.join(progress, '.code-mentor.lock', 'owner.json'))));
    const afterPython = runSync('python', ['-B', '-X', 'utf8', '-c', pythonWriterScript(), ws, 'after-python', '4000']);
    assert.equal(afterPython.code, 0, afterPython.stderr);
    assert.match(await readFile(path.join(progress, 'scores.jsonl'), 'utf8'), /after-python/);
  } finally {
    await fixture.cleanup();
  }
});

test('S3: two runtimes serialize many writers with no lost lines and no lock leftovers', async () => {
  const fixture = await tempRoot();
  try {
    const { root, ws, progress } = fixture;
    const nodeScript = path.join(root, 'node-writer.mjs');
    const pyScript = path.join(root, 'py-writer.py');
    await writeFile(nodeScript, nodeWriterScript(), 'utf8');
    await writeFile(pyScript, pythonWriterScript(), 'utf8');
    const jobs = [];
    for (let index = 0; index < 5; index += 1) {
      jobs.push(spawnProcess(process.execPath, [nodeScript, ws, `node-${index}`, '20000', '15']).done);
      jobs.push(spawnProcess('python', ['-B', '-X', 'utf8', pyScript, ws, `py-${index}`, '20000']).done);
    }
    const results = await Promise.all(jobs);
    for (const result of results) {
      assert.equal(result.code, 0, result.stdout + result.stderr);
    }
    const rows = (await readFile(path.join(progress, 'scores.jsonl'), 'utf8'))
      .trim().split(/\r?\n/).map(line => JSON.parse(line));
    assert.equal(rows.length, 10);
    assert.equal(new Set(rows.map(row => row.topic)).size, 10);
    assert.equal(existsSync(path.join(progress, '.code-mentor.lock')), false);
    const leftovers = (await readdir(progress)).filter(name => name.startsWith('.code-mentor'));
    assert.deepEqual(leftovers, []);
  } finally {
    await fixture.cleanup();
  }
});

test('S3: two contenders recover a dead owner safely; unreadable/empty lock is not stolen', async () => {
  const fixture = await tempRoot();
  try {
    const { root, ws, progress } = fixture;
    const nodeScript = path.join(root, 'node-writer.mjs');
    await writeFile(nodeScript, nodeWriterScript(), 'utf8');
    const deadPid = 999999;
    const lockDir = path.join(progress, '.code-mentor.lock');
    await mkdir(lockDir, { recursive: true });
    await writeFile(path.join(lockDir, 'owner.json'), JSON.stringify({
      pid: deadPid, host: os.hostname(), token: 'dead-token', createdAt: '2000-01-01T00:00:00Z',
    }), 'utf8');
    const [a, b] = await Promise.all([
      spawnProcess(process.execPath, [nodeScript, ws, 'one', '5000']).done,
      spawnProcess(process.execPath, [nodeScript, ws, 'two', '5000']).done,
    ]);
    assert.equal(a.code, 0, a.stderr);
    assert.equal(b.code, 0, b.stderr);
    const topics = (await readFile(path.join(progress, 'scores.jsonl'), 'utf8'))
      .trim().split(/\r?\n/).map(line => JSON.parse(line).topic).sort();
    assert.deepEqual(topics, ['one', 'two']);
    assert.equal(existsSync(lockDir), false);

    // Empty lock directory without any claim/dead proof is uncertain: bounded refusal.
    await mkdir(lockDir, { recursive: true });
    const before = Date.now();
    const busy = await withDataLock(ws, async () => 'never', { timeoutMs: 250 }).catch(error => error);
    assert.equal(busy.code, 'data-lock-busy');
    assert.equal(busy.reason, 'lock-owner-unreadable');
    assert.ok(Date.now() - before < 3000);
    assert.equal(existsSync(lockDir), true);
    await rm(lockDir, { recursive: true, force: true });
  } finally {
    await fixture.cleanup();
  }
});

test('S3: release never removes a foreign ownership token', async () => {
  const fixture = await tempRoot();
  try {
    const { ws, progress } = fixture;
    const lockDir = path.join(progress, '.code-mentor.lock');
    await withDataLock(ws, async () => {
      const ownerFile = path.join(lockDir, 'owner.json');
      const owner = JSON.parse(await readFile(ownerFile, 'utf8'));
      owner.token = 'foreign-token';
      await writeFile(ownerFile, JSON.stringify(owner), 'utf8');
    }, { timeoutMs: 1000, recover: false });
    assert.equal(existsSync(lockDir), true, 'foreign lock directory must remain after our release attempt');
    const after = JSON.parse(await readFile(path.join(lockDir, 'owner.json'), 'utf8'));
    assert.equal(after.token, 'foreign-token');
    await rm(lockDir, { recursive: true, force: true });
  } finally {
    await fixture.cleanup();
  }
});
