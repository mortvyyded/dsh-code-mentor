import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile, stat } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import path from 'node:path';
import { apply } from '../index.js';
import { buildSummary } from '../lib/summary.js';
import { listAuditReports } from '../lib/history.js';

function mount(workspacePath, services = {}, extraConfig = {}) {
  const routes = [];
  const webServer = {
    register(route) { routes.push(route); return () => {}; },
  };
  const sctx = {
    get: name => (name === 'webServer' ? webServer : services[name]),
    effect(fn) { return fn(); },
  };
  apply({ inject: (_deps, callback) => callback(sctx) }, { workspacePath, ...extraConfig });
  return routes;
}

async function callJson(route, method, url, payload) {
  let status = 0;
  let raw = '';
  const response = {
    writableEnded: false,
    writeHead(next) { status = next; },
    end(chunk = '') { raw += chunk; this.writableEnded = true; },
  };
  const body = payload === undefined ? null : Buffer.from(JSON.stringify(payload));
  const request = {
    method,
    url,
    headers: payload === undefined ? {} : { 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { if (body) yield body; },
  };
  await route.handler(request, response);
  return { status, json: raw ? JSON.parse(raw) : null };
}

async function callSse(route, payload, options = {}) {
  let status = 0;
  let raw = '';
  const listeners = {};
  let destroyed = Boolean(options.destroyed);
  const response = {
    writableEnded: false,
    destroyed,
    writeHead(next) { status = next; },
    write(chunk) { raw += chunk; },
    end(chunk = '') { raw += chunk; this.writableEnded = true; },
    on(name, fn) { listeners[name] = fn; },
    off(name) { delete listeners[name]; },
  };
  const body = Buffer.from(JSON.stringify(payload));
  const request = {
    method: 'POST',
    url: '/api/code-mentor/audit',
    headers: { 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield body; },
  };
  await route.handler(request, response);
  const events = [];
  for (const block of raw.split('\n\n')) {
    const line = block.trim();
    if (line.startsWith('data: ')) events.push(JSON.parse(line.slice(6)));
  }
  return { status, events, raw };
}

const EMPTY_CANDIDATES = '\n\n<!-- code-mentor-candidates:start -->\n[]\n<!-- code-mentor-candidates:end -->';

function fakeLlm(eventsFactory) {
  const calls = [];
  return {
    calls,
    services: {
      llm: {
        stream(options) {
          calls.push(options);
          return (async function* () {
            for (const event of eventsFactory(options, calls.length)) yield event;
          })();
        },
      },
      agentDefaultModel: { currentSelection: () => ({ provider: 'mock', model: 'mock-1' }) },
    },
  };
}

async function tempWorkspace(prefix = 'cm-server-') {
  const root = await mkdtemp(path.join(tmpdir(), prefix));
  const ws = path.join(root, 'workspace');
  await mkdir(path.join(ws, 'progress'), { recursive: true });
  return { root, ws, async cleanup() { await rm(root, { recursive: true, force: true }); } };
}

async function addProject(ws, name = 'Demo') {
  const project = path.join(path.dirname(ws), name.toLowerCase());
  await mkdir(path.join(project, 'src'), { recursive: true });
  await writeFile(path.join(project, 'src', 'hello.py'), 'print("hi")\n', 'utf8');
  await writeFile(path.join(ws, 'projects.md'),
    `| Проект | Путь | Что интересно |\n|---|---|---|\n| ${name} | \`${project}\` | тест |\n`, 'utf8');
  return project;
}

async function readErrorLog(ws) {
  const text = await readFile(path.join(ws, 'progress', 'ai-errors.jsonl'), 'utf8');
  return text.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
}

test('S17: whitespace-only AI stream is EMPTY_RESPONSE, not done, with safe diagnostics', async () => {
  const fixture = await tempWorkspace();
  try {
    const { ws } = fixture;
    const { services, calls } = fakeLlm(() => [
      { type: 'text-delta', index: 0, text: '   ' },
      { type: 'text-delta', index: 0, text: '\n\t' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]);
    const routes = mount(ws, services);
    const ai = routes.find(route => route.path === '/api/code-mentor/ai');
    const result = await callSse(ai, { action: 'fix', code: 'SECRET_MARKER_CODE', language: 'Python' });
    assert.equal(result.status, 200);
    const terminals = result.events.filter(event => ['done', 'error'].includes(event.type));
    assert.equal(terminals.length, 1);
    assert.equal(terminals[0].type, 'error');
    assert.match(terminals[0].message, /EMPTY_RESPONSE/);
    assert.doesNotMatch(result.raw, /SECRET_MARKER_CODE/);
    assert.equal(calls.length, 1);
    const log = await readErrorLog(ws);
    assert.equal(log.length, 1);
    assert.equal(log[0].route, 'ai');
    assert.equal(log[0].stage, 'fix');
    assert.equal(log[0].code, 'EMPTY_RESPONSE');
    assert.equal(log[0].attempt, 1);
    assert.equal(log[0].maxAttempts, 1);
    assert.equal(JSON.stringify(log[0]).includes('SECRET_MARKER_CODE'), false);
  } finally {
    await fixture.cleanup();
  }
});

test('S17: nested SERVER status=503 is extracted safely without raw provider text', async () => {
  const fixture = await tempWorkspace();
  try {
    const { ws } = fixture;
    const { services } = fakeLlm(() => [
      {
        type: 'finish',
        reason: {
          kind: 'error',
          failure: {
            message: 'RAW_PROVIDER_MARKER',
            failure: { cause: { code: 'SERVER', status: 503, message: 'RAW_PROVIDER_MARKER' } },
          },
        },
      },
    ]);
    const routes = mount(ws, services);
    const ai = routes.find(route => route.path === '/api/code-mentor/ai');
    const result = await callSse(ai, { action: 'explain', code: 'print(1)', language: 'Python' });
    const error = result.events.find(event => event.type === 'error');
    assert.ok(error);
    assert.match(error.message, /SERVER/);
    assert.doesNotMatch(result.raw, /RAW_PROVIDER_MARKER/);
    const log = await readErrorLog(ws);
    assert.equal(log[0].status, 503);
    assert.equal(log[0].code, 'SERVER');
    assert.equal(log[0].route, 'ai');
    assert.equal(JSON.stringify(log[0]).includes('RAW_PROVIDER_MARKER'), false);
  } finally {
    await fixture.cleanup();
  }
});

test('S17/S11: audit whitespace answer fails, derived-step failures are reported and retryable', async () => {
  const fixture = await tempWorkspace();
  try {
    const { ws } = fixture;
    await addProject(ws);
    // Invalid coverage map must not crash the committed audit; it produces coverageError.
    await writeFile(path.join(ws, 'progress', 'audit-coverage.json'), '{broken', 'utf8');
    const whitespace = fakeLlm(() => [
      { type: 'text-delta', index: 0, text: '  \n ' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]);
    let routes = mount(ws, whitespace.services);
    const audit = routes.find(route => route.path === '/api/code-mentor/audit');
    const failed = await callSse(audit, { project: 'Demo', files: ['src/hello.py'] });
    assert.equal(failed.events.some(event => event.type === 'done'), false);
    const terminal = failed.events.filter(event => ['error','done','partial'].includes(event.type));
    assert.deepEqual(terminal.map(event => event.type), ['partial']);
    assert.match(terminal[0].reason, /пустой/i);
    assert.equal(await readdir(path.join(ws, 'audits')).catch(() => []).then(list => list.length), 0);
    await assert.rejects(() => stat(path.join(ws, 'progress', 'scores.jsonl')));

    const good = fakeLlm(() => [
      { type: 'text-delta', index: 0, text: 'Короткий вердикт: всё ок.' + EMPTY_CANDIDATES },
      { type: 'finish', reason: { kind: 'stop' } },
    ]);
    routes = mount(ws, good.services);
    const audit2 = routes.find(route => route.path === '/api/code-mentor/audit');
    const saved = await callSse(audit2, { project: 'Demo', files: ['src/hello.py'] });
    const done = saved.events.find(event => event.type === 'done');
    assert.ok(done);
    assert.ok(done.saved.reportPath);
    assert.equal(done.documentReady, true);
    assert.ok(done.coverageError);
    assert.ok(done.dashboard && done.dashboard.ok === false);
    assert.ok(done.warnings.includes('coverageError'));
    assert.ok(done.warnings.includes('dashboardError'));
    assert.equal(done.snapshot.fileCount, 1);
    assert.equal(done.snapshot.project, 'Demo');
    assert.equal(done.scan.totalFiles, 1);
    assert.equal(done.reportPath, done.saved.reportPath);
    // Main result is committed exactly once.
    const rowsBefore = (await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8')).trim().split(/\r?\n/).length;
    const auditsBefore = (await readdir(path.join(ws, 'audits'))).filter(name => name.endsWith('.md')).length;
    assert.equal(rowsBefore, 1);
    assert.equal(auditsBefore, 1);

    // Retry derived map via project-files (no model call, no new score/report).
    await writeFile(path.join(ws, 'progress', 'audit-coverage.json'), '{"version":1,"projects":{}}', 'utf8');
    const filesRoute = routes.find(route => route.path === '/api/code-mentor/project-files');
    const files = await callJson(filesRoute, 'GET', '/api/code-mentor/project-files?project=Demo');
    assert.equal(files.status, 200);
    assert.equal(files.json.files[0].status, 'audited');
    // Retry dashboard via explicit route with a temporary builder script.
    await mkdir(path.join(ws, 'tools'), { recursive: true });
    await writeFile(path.join(ws, 'tools', 'build_dashboard.py'),
      "from pathlib import Path\nPath('dashboard.html').write_text('rebuilt', encoding='utf-8')\n", 'utf8');
    const rebuild = routes.find(route => route.path === '/api/code-mentor/rebuild-dashboard');
    const rebuilt = await callJson(rebuild, 'POST', '/api/code-mentor/rebuild-dashboard', {});
    assert.equal(rebuilt.status, 200);
    assert.equal(rebuilt.json.ok, true);
    assert.equal(await readFile(path.join(ws, 'dashboard.html'), 'utf8'), 'rebuilt');
    assert.equal((await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8')).trim().split(/\r?\n/).length, rowsBefore);
    assert.equal((await readdir(path.join(ws, 'audits'))).filter(name => name.endsWith('.md')).length, auditsBefore);
    assert.equal(good.calls.length, 1);
  } finally {
    await fixture.cleanup();
  }
});

test('S11/S17: closed connection before the first model call saves nothing and makes no provider call', async () => {
  const fixture = await tempWorkspace();
  try {
    const { ws } = fixture;
    await addProject(ws);
    const llm = fakeLlm(() => [
      { type: 'text-delta', index: 0, text: 'x' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]);
    const routes = mount(ws, llm.services);
    const audit = routes.find(route => route.path === '/api/code-mentor/audit');
    const result = await callSse(audit, { project: 'Demo', files: ['src/hello.py'] }, { destroyed: true });
    assert.equal(llm.calls.length, 0);
    assert.equal(result.events.length, 0);
    assert.equal(await readdir(path.join(ws, 'audits')).catch(() => []).then(list => list.length), 0);
    await assert.rejects(() => stat(path.join(ws, 'progress', 'scores.jsonl')));
  } finally {
    await fixture.cleanup();
  }
});

test('S18: project-files and model prompt pass scan limitations separately', async () => {
  const fixture = await tempWorkspace();
  try {
    const { ws } = fixture;
    const project = await addProject(ws);
    await mkdir(path.join(project, 'business'), { recursive: true });
    await writeFile(path.join(project, 'business', 'ignored.py'), 'print(1)\n', 'utf8');
    // A directory chain deeper than MAX_SCAN_DEPTH (12) under src.
    let deep = path.join(project, 'src');
    for (let index = 0; index < 14; index += 1) deep = path.join(deep, `d${index}`);
    await mkdir(deep, { recursive: true });
    await writeFile(path.join(deep, 'deep.py'), 'print(2)\n', 'utf8');
    const llm = fakeLlm(() => [
      { type: 'text-delta', index: 0, text: 'ok' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]);
    const routes = mount(ws, llm.services);
    const filesRoute = routes.find(route => route.path === '/api/code-mentor/project-files');
    const files = await callJson(filesRoute, 'GET', '/api/code-mentor/project-files?project=Demo');
    assert.equal(files.status, 200);
    assert.ok(files.json.skippedDirs.includes('business'));
    assert.ok(Array.isArray(files.json.depthLimitDirs) && files.json.depthLimitDirs.length > 0);
    assert.ok(Array.isArray(files.json.readErrors));
    assert.ok(files.json.files.some(file => file.path === 'src/hello.py'));
    assert.equal(files.json.files.some(file => file.path.startsWith('business/')), false);
    const audit = routes.find(route => route.path === '/api/code-mentor/audit');
    await callSse(audit, { project: 'Demo', files: ['src/hello.py'] });
    assert.equal(llm.calls.length, 1);
    const userText = llm.calls[0].messages[0].content[0].text;
    assert.match(userText, /Каталоги вне списка сканирования/);
    assert.match(userText, /глубже лимита вложенности/);
    assert.match(userText, /business/);
  } finally {
    await fixture.cleanup();
  }
});

test('S9: code-work review_next creates no learning due; learning records keep due', () => {
  const today = '2026-12-23';
  const dueCode = buildSummary([{
    ts: '2026-12-21', project: 'Demo', kind: 'audit', topic: 'Review',
    review_next: '2026-12-22', unclear: [],
  }], { today });
  assert.equal(dueCode.dueCount, 0);
  assert.equal(dueCode.overdueCount, 0);
  assert.deepEqual(dueCode.due, []);
  assert.notEqual(dueCode.next.reason, 'due');
  assert.equal(dueCode.next.reason, 'audit');

  const mixed = buildSummary([
    { ts: '2026-12-20', project: 'Demo', kind: 'audit', topic: 'Audit', review_next: '2026-12-21', unclear: [] },
    { ts: '2026-12-20', project: 'Demo', kind: 'lesson', topic: 'Lesson', review_next: '2026-12-21', unclear: [] },
  ], { today });
  assert.equal(mixed.dueCount, 1);
  assert.equal(mixed.due[0].topic, 'Lesson');

  const progress = JSON.parse(JSON.stringify([
    { ts: '2026-12-27T22:30:00Z', project: 'Alpha', kind: 'audit', topic: 'Sample 0', mentor: 7.5, mentor_by: 'user', learner: null, unclear: [] },
    { ts: '2026-12-27T22:31:00Z', project: 'Beta', kind: 'audit', topic: 'Sample 1', mentor: 8, mentor_by: 'self', learner: null, unclear: [] },
    { ts: '2026-12-27T22:32:00Z', project: 'Gamma', kind: 'audit', topic: 'Sample 2', mentor: null, mentor_by: null, learner: null, unclear: [] },
  ]));
  const summary = buildSummary(progress, { today });
  assert.equal(summary.sessions, 3);
  assert.equal(summary.averages.mentor, 7.8);
  assert.equal(summary.averages.learner, null);
  assert.equal(summary.counts.mentor, 2);
  assert.equal(summary.counts.learner, 0);
  assert.equal(summary.next.reason, 'audit');
});

test('S10: summary links only verified documents and sends missing/ambiguous to project history', async () => {
  const fixture = await tempWorkspace();
  try {
    const { ws } = fixture;
    await mkdir(path.join(ws, 'audits'), { recursive: true });
    await writeFile(path.join(ws, 'audits', 'A.md'), '# Аудит проекта «Demo»\n', 'utf8');
    await writeFile(path.join(ws, 'audits', 'B.md'), '# Аудит проекта «Demo»\n', 'utf8');
    await writeFile(path.join(ws, 'audits', 'C.md'), '# Аудит проекта «Demo»\n', 'utf8');
    const rows = [
      { ts: '2026-12-27T10:00:00+03:00', project: 'Demo', kind: 'audit', topic: 'ok', report_path: 'audits/A.md', unclear: [] },
      { ts: '2026-12-27T11:00:00+03:00', project: 'Demo', kind: 'audit', topic: 'missing', report_path: 'audits/missing.md', unclear: [] },
      { ts: '2026-12-27T12:00:00+03:00', project: 'Demo', kind: 'audit', topic: 'conflict', report_path: 'audits/B.md', reportPath: 'audits/C.md', unclear: [] },
    ];
    await writeFile(path.join(ws, 'progress', 'scores.jsonl'),
      rows.map(row => JSON.stringify(row)).join('\n') + '\n', 'utf8');
    const { loadSummary } = await import('../lib/summary.js');
    const summary = await loadSummary({ workspacePath: ws, today: '2026-12-27' });
    const byTopic = Object.fromEntries(summary.recent.map(item => [item.topic, item]));
    assert.equal(byTopic.ok.reportPath, 'audits/A.md');
    assert.equal(byTopic.ok.reportLinkStatus, 'linked');
    assert.equal('reportPath' in byTopic.missing, false);
    assert.equal(byTopic.missing.reportLinkStatus, 'none');
    assert.equal(byTopic.missing.reportLinkReason, 'missing');
    assert.equal('reportPath' in byTopic.conflict, false);
    assert.equal(byTopic.conflict.reportLinkStatus, 'conflict');
    assert.equal(summary.next.reason, 'audit');
    assert.equal(summary.next.reportPath, null);
    assert.equal(summary.next.reportLinkStatus, 'conflict');
    // History list still gives the link state per report.
    const items = await listAuditReports(ws);
    assert.equal(items.find(item => item.reportPath === 'audits/A.md').linkStatus, 'linked');
    assert.equal(items.find(item => item.reportPath === 'audits/B.md').linkStatus, 'conflict');
    assert.equal(items.find(item => item.reportPath === 'audits/C.md').linkStatus, 'conflict');
  } finally {
    await fixture.cleanup();
  }
});

test('S17: unknown raw marker in AI code, message, cause and failure is dropped from body and log', async () => {
  const fixture = await tempWorkspace();
  try {
    const { ws } = fixture;
    const raw = {
      code: 'RAW_PROVIDER_MARKER',
      message: 'RAW_PROVIDER_MARKER',
      status: 502,
      failure: { code: 'RAW_PROVIDER_MARKER', message: 'RAW_PROVIDER_MARKER' },
      cause: { code: 'RAW_PROVIDER_MARKER', message: 'RAW_PROVIDER_MARKER' },
    };
    raw.cause.cause = raw;
    const { services } = fakeLlm(() => { throw raw; });
    const routes = mount(ws, services);
    const ai = routes.find(route => route.path === '/api/code-mentor/ai');
    const result = await callSse(ai, { action: 'explain', code: 'print(1)', language: 'Python' });
    assert.equal(result.status, 200);
    const error = result.events.find(event => event.type === 'error');
    assert.ok(error);
    assert.match(error.message, /не удалось|повтори/i);
    assert.doesNotMatch(error.message, /RAW_PROVIDER_MARKER|код:/);
    assert.doesNotMatch(result.raw, /RAW_PROVIDER_MARKER/);
    const log = await readErrorLog(ws);
    assert.equal(log.length, 1);
    assert.equal(log[0].route, 'ai');
    assert.equal(log[0].stage, 'explain');
    assert.equal(log[0].code, 'UNKNOWN');
    assert.equal(log[0].status, 502);
    assert.equal(log[0].attempt, 1);
    assert.equal(log[0].maxAttempts, 1);
    assert.equal(JSON.stringify(log[0]).includes('RAW_PROVIDER_MARKER'), false);
  } finally {
    await fixture.cleanup();
  }
});

test('S11: busy data lock returns 503 with stable code for reads, history writes and retries without mutations', async () => {
  const fixture = await tempWorkspace();
  const previousTimeout = process.env.CODE_MENTOR_LOCK_TIMEOUT_MS;
  try {
    const { ws } = fixture;
    await addProject(ws);
    const llm = fakeLlm(() => [
      { type: 'text-delta', index: 0, text: 'Короткий вердикт: всё ок.' + EMPTY_CANDIDATES },
      { type: 'finish', reason: { kind: 'stop' } },
    ]);
    let routes = mount(ws, llm.services);
    const audit = routes.find(route => route.path === '/api/code-mentor/audit');
    const saved = await callSse(audit, { project: 'Demo', files: ['src/hello.py'] });
    const done = saved.events.find(event => event.type === 'done');
    assert.ok(done && done.reportPath);
    const reportPath = done.reportPath;
    const rowsFile = path.join(ws, 'progress', 'scores.jsonl');
    const rowsBefore = await readFile(rowsFile, 'utf8');

    const lockDir = path.join(ws, 'progress', '.code-mentor.lock');
    await mkdir(lockDir, { recursive: true });
    await writeFile(path.join(lockDir, 'owner.json'), JSON.stringify({
      pid: process.pid,
      host: hostname(),
      token: 'foreign-live-owner',
      createdAt: new Date().toISOString(),
    }), 'utf8');
    process.env.CODE_MENTOR_LOCK_TIMEOUT_MS = '90';
    routes = mount(ws, llm.services);
    const byPath = suffix => routes.find(route => route.path === `/api/code-mentor/${suffix}`);
    const calls = [
      ['summary', await callJson(byPath('summary'), 'GET', '/api/code-mentor/summary')],
      ['audits', await callJson(byPath('audits'), 'GET', '/api/code-mentor/audits')],
      ['audit-file', await callJson(byPath('audit-file'), 'GET', `/api/code-mentor/audit-file?report=${encodeURIComponent(reportPath)}`)],
      ['audit-rate', await callJson(byPath('audit-rate'), 'POST', '/api/code-mentor/audit-rate', {
        reportPath, mentor: 7,
      })],
      ['audit-delete', await callJson(byPath('audit-delete'), 'POST', '/api/code-mentor/audit-delete', {
        reportPath,
      })],
      ['rebuild-dashboard', await callJson(byPath('rebuild-dashboard'), 'POST', '/api/code-mentor/rebuild-dashboard', {})],
      ['retry-cleanup', await callJson(byPath('retry-cleanup'), 'POST', '/api/code-mentor/retry-cleanup', {})],
    ];
    for (const [name, response] of calls) {
      assert.equal(response.status, 503, `${name} status`);
      assert.ok(['data-lock-busy', 'recovery-conflict'].includes(response.json?.error), `${name} error: ${JSON.stringify(response.json)}`);
      assert.doesNotMatch(JSON.stringify(response.json), /foreign-live-owner/);
    }
    assert.equal(await readFile(rowsFile, 'utf8'), rowsBefore);
    await stat(path.join(ws, reportPath));
    assert.ok((await readFile(path.join(lockDir, 'owner.json'), 'utf8')).includes('foreign-live-owner'));
  } finally {
    if (previousTimeout === undefined) delete process.env.CODE_MENTOR_LOCK_TIMEOUT_MS;
    else process.env.CODE_MENTOR_LOCK_TIMEOUT_MS = previousTimeout;
    await fixture.cleanup();
  }
});

test('S11: deleting a report reports dashboard failure explicitly while the committed deletion stays deleted', async () => {
  const fixture = await tempWorkspace();
  try {
    const { ws } = fixture;
    await addProject(ws);
    const llm = fakeLlm(() => [
      { type: 'text-delta', index: 0, text: 'Короткий вердикт: всё ок.' + EMPTY_CANDIDATES },
      { type: 'finish', reason: { kind: 'stop' } },
    ]);
    const routes = mount(ws, llm.services);
    const audit = routes.find(route => route.path === '/api/code-mentor/audit');
    const saved = await callSse(audit, { project: 'Demo', files: ['src/hello.py'] });
    const done = saved.events.find(event => event.type === 'done');
    assert.ok(done && done.reportPath);
    const reportPath = done.reportPath;
    await mkdir(path.join(ws, 'tools'), { recursive: true });
    await writeFile(path.join(ws, 'tools', 'build_dashboard.py'), 'raise SystemExit(2)\n', 'utf8');
    const audits = await callJson(routes.find(route => route.path === '/api/code-mentor/audits'), 'GET', '/api/code-mentor/audits');
    assert.equal(audits.status, 200);
    const item = audits.json.audits.find(entry => entry.reportPath === reportPath);
    assert.ok(item && item.version);
    const deleted = await callJson(routes.find(route => route.path === '/api/code-mentor/audit-delete'), 'POST', '/api/code-mentor/audit-delete', {
      reportPath,
      version: item.version,
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.json.recordDeleted, true);
    assert.equal(deleted.json.dashboard.ok, false);
    await assert.rejects(() => stat(path.join(ws, reportPath)));
    const rowsAfter = await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8').catch(() => '');
    assert.equal(rowsAfter.trim(), '');
  } finally {
    await fixture.cleanup();
  }
});

test('S11: retry-cleanup keeps a foreign/uncertain state intact and finishes only after the cause is fixed', async () => {
  const fixture = await tempWorkspace();
  try {
    const { ws } = fixture;
    await writeFile(path.join(ws, 'progress', 'audit-coverage.json'), '{broken', 'utf8');
    const journalFile = path.join(ws, 'progress', 'data-journal.json');
    await writeFile(journalFile, JSON.stringify({
      version: 1,
      operations: [{
        id: 'op-s11',
        type: 'delete',
        reportPath: 'audits/demo-2026-12-28-audit.md',
        trashPath: 'audits/.trash/op-s11-demo-2026-12-28-audit.md', documentHash: 'a'.repeat(64),
        documentReportId: 'rid-s11',
        record: { lineText: '{"mentor":7}' },
      }],
    }), 'utf8');
    const routes = mount(ws, {});
    const retry = routes.find(route => route.path === '/api/code-mentor/retry-cleanup');
    const first = await callJson(retry, 'POST', '/api/code-mentor/retry-cleanup', {});
    assert.equal(first.status, 503);
    assert.equal(first.json.error, 'cleanup-pending');
    const journalAfterFirst = JSON.parse(await readFile(journalFile, 'utf8'));
    assert.equal(journalAfterFirst.operations.length, 1);
    await writeFile(path.join(ws, 'progress', 'audit-coverage.json'), '{"version":1,"projects":{}}', 'utf8');
    const second = await callJson(retry, 'POST', '/api/code-mentor/retry-cleanup', {});
    assert.equal(second.status, 200);
    assert.equal(second.json.ok, true);
    const journalAfterSecond = JSON.parse(await readFile(journalFile, 'utf8'));
    assert.equal(journalAfterSecond.operations.length, 0);
    assert.ok((await readdir(path.join(ws, 'progress'))).includes('data-journal.json'));
  } finally {
    await fixture.cleanup();
  }
});

test('S17: whitespace-normalized known HTTP_429 survives on AI and audit routes', async () => {
  const fixture = await tempWorkspace();
  try {
    const { ws } = fixture;
    await addProject(ws);
    const aiLlm = fakeLlm(() => [{
      type: 'finish',
      reason: {
        kind: 'error',
        failure: {
          code: '  HTTP_429  ',
          status: 429,
          message: 'RAW_PROVIDER_MARKER',
          failure: { code: 'RAW_PROVIDER_MARKER', message: 'RAW_PROVIDER_MARKER' },
        },
      },
    }]);
    let routes = mount(ws, aiLlm.services);
    const ai = routes.find(route => route.path === '/api/code-mentor/ai');
    const aiResult = await callSse(ai, { action: 'fix', code: 'print(1)', language: 'Python' });
    const aiError = aiResult.events.find(event => event.type === 'error');
    assert.ok(aiError);
    assert.match(aiError.message, /ограничила|повтори/i);
    assert.match(aiError.message, /код: HTTP_429/);
    assert.doesNotMatch(aiResult.raw, /RAW_PROVIDER_MARKER/);
    const aiLog = await readErrorLog(ws);
    assert.equal(aiLog[0].route, 'ai');
    assert.equal(aiLog[0].code, 'HTTP_429');
    assert.equal(aiLog[0].status, 429);
    assert.equal(JSON.stringify(aiLog[0]).includes('RAW_PROVIDER_MARKER'), false);

    const auditLlm = fakeLlm(() => [{
      type: 'finish',
      reason: {
        kind: 'error',
        failure: {
          code: 'RAW_PROVIDER_MARKER',
          message: 'RAW_PROVIDER_MARKER',
          status: 429,
          cause: { code: 'RAW_PROVIDER_MARKER', message: 'RAW_PROVIDER_MARKER' },
          failure: { code: 'RAW_PROVIDER_MARKER', message: 'RAW_PROVIDER_MARKER' },
        },
      },
    }]);
    routes = mount(ws, auditLlm.services);
    const audit = routes.find(route => route.path === '/api/code-mentor/audit');
    const auditResult = await callSse(audit, { project: 'Demo', files: ['src/hello.py'] });
    const [auditError] = auditResult.events.filter(event => event.type === 'partial');
    assert.deepEqual(auditResult.events.filter(event => ['error','done','partial'].includes(event.type)), [auditError]);
    assert.match(auditError.reason, /не удалось|повтори/i);
    assert.doesNotMatch(auditError.reason, /RAW_PROVIDER_MARKER|код:/);
    assert.doesNotMatch(auditResult.raw, /RAW_PROVIDER_MARKER/);
    const log = await readErrorLog(ws);
    const auditLog = log.find(entry => entry.route === 'audit');
    assert.ok(auditLog);
    assert.equal(auditLog.stage, 'single');
    assert.equal(auditLog.code, 'UNKNOWN');
    assert.equal(auditLog.status, 429);
    assert.equal(auditLog.attempt, 1);
    assert.equal(auditLog.maxAttempts, 1);
    assert.equal(JSON.stringify(log).includes('RAW_PROVIDER_MARKER'), false);
  } finally {
    await fixture.cleanup();
  }
});
