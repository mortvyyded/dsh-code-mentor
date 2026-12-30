import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { apply } from '../index.js';

function mount(workspacePath) {
  const routes = [];
  const webServer = {
    register(route) { routes.push(route); return () => {}; },
  };
  const sctx = {
    get: name => (name === 'webServer' ? webServer : undefined),
    effect(fn) { return fn(); },
  };
  apply({ inject: (_deps, callback) => callback(sctx) }, { workspacePath });
  return Object.fromEntries(routes.map(route => [route.path, route]));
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

test('audit history routes list, open, rate and delete a report', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-history-route-'));
  try {
    const workspace = path.join(root, 'workspace');
    await mkdir(path.join(workspace, 'audits'), { recursive: true });
    await mkdir(path.join(workspace, 'progress'), { recursive: true });
    const reportPath = 'audits/2026-12-27-demo-audit.md';
    await writeFile(path.join(workspace, reportPath), '# Аудит проекта «Demo»\n\nВердикт: всё ок.\n', 'utf8');
    await writeFile(path.join(workspace, 'progress', 'scores.jsonl'),
      `${JSON.stringify({
        ts: '2026-12-27T18:00:00Z', project: 'Demo', kind: 'audit', topic: 'Полный аудит',
        mentor: null, mentor_by: null, notes: '', report_path: reportPath,
      })}\n`, 'utf8');
    const routes = mount(workspace);

    const list = await callJson(routes['/api/code-mentor/audits'], 'GET', '/api/code-mentor/audits');
    assert.equal(list.status, 200);
    assert.equal(list.json.audits.length, 1);
    assert.equal(list.json.audits[0].reportPath, reportPath);
    assert.equal(list.json.audits[0].project, 'Demo');
    assert.equal(list.json.audits[0].mentor, null);

    const opened = await callJson(routes['/api/code-mentor/audit-file'], 'GET',
      `/api/code-mentor/audit-file?report=${encodeURIComponent(reportPath)}`);
    assert.equal(opened.status, 200);
    assert.match(opened.json.text, /Вердикт: всё ок/);
    assert.equal(opened.json.audit.reportPath, reportPath);

    const rated = await callJson(routes['/api/code-mentor/audit-rate'], 'POST',
      '/api/code-mentor/audit-rate', { reportPath, mentor: 9, version: opened.json.version });
    assert.equal(rated.status, 200);
    assert.equal(rated.json.mentor, 9);
    assert.equal(rated.json.mentorBy, 'user');
    const afterRate = (await readFile(path.join(workspace, 'progress', 'scores.jsonl'), 'utf8'))
      .trim().split('\n').map(line => JSON.parse(line));
    assert.equal(afterRate[0].mentor, 9);
    assert.equal(afterRate[0].mentor_by, 'user');

    const deleted = await callJson(routes['/api/code-mentor/audit-delete'], 'POST',
      '/api/code-mentor/audit-delete', { reportPath, version: rated.json.version });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.json.recordDeleted, true);
    await assert.rejects(() => readFile(path.join(workspace, reportPath), 'utf8'),
      error => error.code === 'ENOENT');
    const afterDelete = await readFile(path.join(workspace, 'progress', 'scores.jsonl'), 'utf8');
    assert.equal(afterDelete.trim(), '');

    const missing = await callJson(routes['/api/code-mentor/audit-file'], 'GET',
      '/api/code-mentor/audit-file?report=audits%2Fmissing.md');
    assert.equal(missing.status, 404);
    assert.equal(missing.json.error, 'report-not-found');

    const traversal = await callJson(routes['/api/code-mentor/audit-file'], 'GET',
      '/api/code-mentor/audit-file?report=audits%2F..%2Fsecret.md');
    assert.equal(traversal.status, 400);
    assert.equal(traversal.json.error, 'invalid-report');

    const badScore = await callJson(routes['/api/code-mentor/audit-rate'], 'POST',
      '/api/code-mentor/audit-rate', { reportPath, mentor: 11 });
    assert.equal(badScore.status, 400);
    assert.equal(badScore.json.error, 'invalid-score');

    const wrongMethod = await callJson(routes['/api/code-mentor/audits'], 'POST',
      '/api/code-mentor/audits');
    assert.equal(wrongMethod.status, 405);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
