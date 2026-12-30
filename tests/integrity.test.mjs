import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  addJournalOperation,
  readJournal,
  recoverPending,
} from '../lib/data-journal.js';
import { withDataLock } from '../lib/locking.js';

async function withWorkspace(fn) {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-integrity-'));
  const workspace = path.join(root, 'workspace');
  try {
    await mkdir(path.join(workspace, 'progress'), { recursive: true });
    await mkdir(path.join(workspace, 'audits', '.staging'), { recursive: true });
    await mkdir(path.join(workspace, 'audits', '.trash'), { recursive: true });
    await fn(workspace);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

function sha256(value) {
  return createHash('sha256').update(String(value), 'utf8').digest('hex');
}

test('recovery finishes an interrupted report create when the score row committed', async () => {
  await withWorkspace(async workspace => {
    const reportPath = 'audits/2026-12-28-demo-audit.md';
    const stagingPath = 'audits/.staging/op-create.md';
    const marker = '<!-- code-mentor-audit: {"version":2,"reportId":"audit-r1"} -->';
    await writeFile(path.join(workspace, stagingPath), `${marker}\n# Отчёт\n`, 'utf8');
    await writeFile(
      path.join(workspace, 'progress', 'scores.jsonl'),
      `${JSON.stringify({ ts: 'T1', kind: 'audit', report_path: reportPath })}\n`,
      'utf8',
    );
    await addJournalOperation(workspace, {
      id: 'op-create', type: 'create', reportId: 'audit-r1', reportPath, stagingPath,
      contentHash: sha256(await readFile(path.join(workspace, stagingPath), 'utf8')),
      record: { ts: 'T1', report_path: reportPath },
    });

    const result = await recoverPending(workspace);
    assert.equal(result.recovered, 1);
    assert.equal(result.remaining, 0);
    assert.equal(await exists(path.join(workspace, reportPath)), true);
    assert.equal(await exists(path.join(workspace, stagingPath)), false);
    assert.match(await readFile(path.join(workspace, reportPath), 'utf8'), /# Отчёт/);
    assert.deepEqual((await readJournal(workspace)).operations, []);
  });
});

test('recovery drops an uncommitted report create without touching other documents', async () => {
  await withWorkspace(async workspace => {
    const reportPath = 'audits/2026-12-28-demo-audit.md';
    const stagingPath = 'audits/.staging/op-create.md';
    const marker = '<!-- code-mentor-audit: {"version":2,"reportId":"audit-r1"} -->';
    await writeFile(path.join(workspace, stagingPath), `${marker}\n# Новый\n`, 'utf8');
    await writeFile(
      path.join(workspace, 'progress', 'scores.jsonl'),
      `${JSON.stringify({ ts: 'OLD', kind: 'audit', report_path: 'audits/other.md' })}\n`,
      'utf8',
    );
    await addJournalOperation(workspace, {
      id: 'op-create', type: 'create', reportId: 'audit-r1', reportPath, stagingPath,
      contentHash: sha256(await readFile(path.join(workspace, stagingPath), 'utf8')),
      record: { ts: 'T1', report_path: reportPath },
    });

    const result = await recoverPending(workspace);
    assert.equal(result.recovered, 1);
    assert.equal(await exists(path.join(workspace, reportPath)), false);
    assert.equal(await exists(path.join(workspace, stagingPath)), false);
    const scores = await readFile(path.join(workspace, 'progress', 'scores.jsonl'), 'utf8');
    assert.match(scores, /audits\/other\.md/);
    assert.deepEqual((await readJournal(workspace)).operations, []);
  });
});

test('recovery restores a delete that did not remove the linked score row', async () => {
  await withWorkspace(async workspace => {
    const reportPath = 'audits/2026-12-28-demo-audit.md';
    const trashPath = 'audits/.trash/op-delete-2026-12-28-demo-audit.md';
    const lineText = JSON.stringify({ ts: 'T1', kind: 'audit', report_path: reportPath });
    const original = '# Отчёт\n';
    await writeFile(path.join(workspace, trashPath), original, 'utf8');
    await writeFile(path.join(workspace, 'progress', 'scores.jsonl'), `${lineText}\n`, 'utf8');
    await addJournalOperation(workspace, {
      id: 'op-delete', type: 'delete', reportPath, trashPath,
      documentHash: sha256(original),
      record: { ts: 'T1', lineText },
    });

    const result = await recoverPending(workspace);
    assert.equal(result.recovered, 1);
    assert.equal(await exists(path.join(workspace, reportPath)), true);
    assert.equal(await exists(path.join(workspace, trashPath)), false);
    assert.deepEqual((await readJournal(workspace)).operations, []);
  });
});

test('recovery finishes a committed delete and purges only that report coverage', async () => {
  await withWorkspace(async workspace => {
    const reportPath = 'audits/2026-12-28-demo-audit.md';
    const otherReport = 'audits/2026-12-27-demo-audit.md';
    const trashPath = 'audits/.trash/op-delete-2026-12-28-demo-audit.md';
    const original = '# Отчёт\n';
    await writeFile(path.join(workspace, trashPath), original, 'utf8');
    const coverageFile = path.join(workspace, 'progress', 'audit-coverage.json');
    await writeFile(coverageFile, JSON.stringify({
      projects: {
        demo: {
          files: {
            'src/a.py': {
              audits: [
                { reportPath, auditedAt: 'T1', hash: 'h1' },
                { reportPath: otherReport, auditedAt: 'T0', hash: 'h1' },
              ],
            },
          },
        },
      },
    }), 'utf8');
    await addJournalOperation(workspace, {
      id: 'op-delete', type: 'delete', reportPath, trashPath,
      documentHash: sha256(original),
      record: { ts: 'T1', lineText: 'removed line' },
    });

    const result = await recoverPending(workspace);
    assert.equal(result.recovered, 1);
    assert.equal(await exists(path.join(workspace, trashPath)), false);
    assert.equal(await exists(path.join(workspace, reportPath)), false);
    const coverage = JSON.parse(await readFile(coverageFile, 'utf8'));
    assert.deepEqual(
      coverage.projects.demo.files['src/a.py'].audits.map(event => event.reportPath),
      [otherReport],
    );
    assert.deepEqual((await readJournal(workspace)).operations, []);
  });
});

test('data lock serializes same-process writers', async () => {
  await withWorkspace(async workspace => {
    const order = [];
    let releaseFirst;
    const firstGate = new Promise(resolve => { releaseFirst = resolve; });
    const first = withDataLock(workspace, async () => {
      order.push('first-start');
      await firstGate;
      order.push('first-end');
    }, { recover: false });
    await new Promise(resolve => setTimeout(resolve, 60));

    const second = withDataLock(workspace, async () => { order.push('second'); }, { recover: false });
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.deepEqual(order, ['first-start']);
    releaseFirst();
    await Promise.all([first, second]);
    assert.deepEqual(order, ['first-start', 'first-end', 'second']);
  });
});

test('data lock times out while a live foreign owner holds the lock', async () => {
  await withWorkspace(async workspace => {
    const lockDir = path.join(workspace, 'progress', '.code-mentor.lock');
    await mkdir(lockDir, { recursive: true });
    await writeFile(path.join(lockDir, 'owner.json'), JSON.stringify({
      pid: process.pid,
      host: hostname(),
      token: 'foreign-owner',
      createdAt: new Date().toISOString(),
    }), 'utf8');
    let busy = null;
    try {
      await withDataLock(workspace, async () => {}, { timeoutMs: 80, recover: false });
    } catch (error) {
      busy = error;
    }
    assert.ok(busy, 'lock acquisition should time out');
    assert.equal(busy.code, 'data-lock-busy');
  });
});
