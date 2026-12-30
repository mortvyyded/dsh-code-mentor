import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clarifyAuditReport,
  deleteAuditReport,
  listAuditReports,
  rateAuditReport,
  readAuditReport,
} from '../lib/history.js';
import { COVERAGE_FILE_NAME, recordAuditCoverage } from '../lib/coverage.js';
import { buildSummary } from '../lib/summary.js';
import { apply } from '../index.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const W_ROOT = path.resolve(HERE, '..');
const FIXTURE = path.join(W_ROOT, 'design', 'acceptance-v0.2.11.json');
const fixture = JSON.parse(await readFile(FIXTURE, 'utf8'));
const TEST_TMP = path.join(tmpdir(), 'code-mentor-author-0.2.11-');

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

async function withWorkspace(fn) {
  await mkdir(TEST_TMP, { recursive: true });
  const root = await mkdtemp(path.join(TEST_TMP, 'case-'));
  const workspace = path.join(root, 'workspace');
  try {
    await mkdir(path.join(workspace, 'audits'), { recursive: true });
    await mkdir(path.join(workspace, 'progress'), { recursive: true });
    await fn(workspace);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function applyClarification(row, patch) {
  const out = { ...row };
  if (!patch) return out;
  if ('executor' in patch) {
    const value = patch.executor === null || patch.executor === '' ? 'unknown' : String(patch.executor).trim().toLowerCase();
    out.executor = ['deepseek', 'codex', 'claude', 'gemini', 'other', 'unknown'].includes(value) ? value : patch.executor;
    out.executor_source = out.executor === 'unknown' ? 'unknown' : 'manual';
  }
  if ('channel' in patch) out.channel = String(patch.channel || 'unknown').trim().toLowerCase();
  if ('provider' in patch) out.provider = patch.provider ?? null;
  if ('model' in patch) out.model = patch.model ?? null;
  if ('plugin_version' in patch) out.plugin_version = patch.plugin_version ?? null;
  if ('reviewer' in patch) out.reviewer = patch.reviewer;
  if ('rating_source' in patch) {
    const source = patch.rating_source;
    const hasScore = typeof out.mentor === 'number' && out.mentor >= 0 && out.mentor <= 10;
    if (hasScore) {
      out.rating_source = source;
      if (source === 'self') { out.mentor_by = 'self'; delete out.self_score; }
      else if (source === 'unknown') out.mentor_by = null;
      else out.mentor_by = 'user';
      if (source !== 'external_ai' && !('reviewer' in patch)) delete out.reviewer;
    } else {
      delete out.rating_source;
      if (source === 'self') out.mentor_by = null;
    }
  }
  return out;
}

function poolRows(pool, clarified) {
  const byId = new Map(fixture.rows.map(row => [row.id, row]));
  return [...pool].map((id) => {
    const base = { ...byId.get(id) };
    const row = { ...base, reportPath: base.report_path };
    delete row.report_path;
    return clarified ? applyClarification(row, fixture.clarifications[id]) : row;
  });
}

test('acceptance S01-S15: same cases in the plugin summary', () => {
  for (const item of fixture.cases) {
    const rows = poolRows(item.pool, item.clarified);
    const summary = buildSummary(rows, { auditQuality: item.filters });
    const quality = summary.auditQuality;
    assert.equal(quality.count, item.count, `${item.id} count`);
    assert.deepEqual(quality.used, [...item.used], `${item.id} used`);
    if (item.avg === null) {
      assert.equal(quality.average, null, `${item.id} average`);
      assert.equal(quality.rounded, null, `${item.id} rounded`);
    } else {
      assert.ok(Math.abs(quality.average - item.avg) < 0.011, `${item.id} average ${quality.average}`);
      assert.equal(quality.rounded, item.avg, `${item.id} rounded`);
    }
  }
});

test('default summary slice excludes self and unknown source scores', () => {
  const rows = poolRows('ABCDEFGH', true);
  const summary = buildSummary(rows, {});
  assert.deepEqual(summary.auditQuality.used, ['A', 'C', 'F']);
  assert.equal(summary.auditQuality.count, 3);
  assert.equal(summary.auditQuality.selfCount, 2);
  // No score means no invented source.
  const e = applyClarification({ ...fixture.rows.find(row => row.id === 'E'), reportPath: 'audits/demo-E.md' }, fixture.clarifications.E);
  const single = buildSummary([e], {});
  assert.equal(single.auditQuality.count, 0);
  assert.equal(single.auditQuality.average, null);
});

test('source=unknown shows values without an average; source=self shows self scores', () => {
  const rows = poolRows('ABCDEFGH', true);
  const unknown = buildSummary(rows, { auditQuality: { source: 'unknown' } });
  assert.equal(unknown.auditQuality.average, null);
  assert.equal(unknown.auditQuality.count, 1);
  assert.deepEqual(unknown.auditQuality.values, [10]);
  const self = buildSummary(rows, { auditQuality: { source: 'self' } });
  assert.deepEqual(self.auditQuality.used, ['B', 'D']);
  assert.equal(self.auditQuality.average, 8);
});

test('summary route applies audit quality filters from query parameters', async () => {
  await withWorkspace(async (workspace) => {
    const rows = poolRows('ABCDEFGH', true).map((row) => {
      const out = { ...row, report_path: row.reportPath };
      delete out.reportPath;
      return out;
    });
    await writeFile(path.join(workspace, 'progress', 'scores.jsonl'),
      rows.map(row => JSON.stringify(row)).join('\n') + '\n', 'utf8');
    const routes = mount(workspace);
    const all = await callJson(routes['/api/code-mentor/summary'], 'GET', '/api/code-mentor/summary');
    assert.equal(all.status, 200);
    assert.deepEqual(all.json.auditQuality.used, ['A', 'C', 'F']);
    assert.equal(all.json.auditQuality.rounded, 4.17);

    const self = await callJson(routes['/api/code-mentor/summary'], 'GET',
      '/api/code-mentor/summary?aqSource=self');
    assert.equal(self.status, 200);
    assert.deepEqual(self.json.auditQuality.used, ['B', 'D']);
    assert.equal(self.json.auditQuality.rounded, 8);

    const deepseek = await callJson(routes['/api/code-mentor/summary'], 'GET',
      '/api/code-mentor/summary?aqExecutor=deepseek&aqChannel=plugin');
    assert.equal(deepseek.status, 200);
    assert.equal(deepseek.json.auditQuality.count, 1);
    assert.equal(deepseek.json.auditQuality.average, 5);

    const gamma = await callJson(routes['/api/code-mentor/summary'], 'GET',
      '/api/code-mentor/summary?aqProject=Gamma');
    assert.equal(gamma.status, 200);
    assert.deepEqual(gamma.json.auditQuality.used, ['F']);
    assert.equal(gamma.json.auditQuality.rounded, 0);
  });
});

test('T01: clarify codex author, then save a human score 6.5 and keep self score 8', async () => {
  await withWorkspace(async (workspace) => {
    const row = { ...fixture.rows.find(item => item.id === 'B') };
    await writeFile(path.join(workspace, 'audits', 'demo-B.md'),
      '# Test B\n\n<!-- code-mentor-audit: {"version":2,"reportId":"audit-B"} -->\n', 'utf8');
    await writeFile(path.join(workspace, 'progress', 'scores.jsonl'), JSON.stringify(row) + '\n', 'utf8');

    const clarified = await clarifyAuditReport(workspace, 'audits/demo-B.md', {
      executor: 'codex', channel: 'external', pluginVersion: '0.2.10', provider: 'test-provider', model: 'test-a',
    });
    assert.equal(clarified.executor, 'codex');
    assert.equal(clarified.selfScore, 8);
    assert.equal(clarified.ratingSource, 'self');

    const rated = await rateAuditReport(workspace, 'audits/demo-B.md', 6.5, {
      ratingSource: 'human', version: clarified.version,
    });
    assert.equal(rated.mentor, 6.5);
    assert.equal(rated.mentorBy, 'user');
    assert.equal(rated.ratingSource, 'human');
    assert.equal(rated.selfScore, 8);
    assert.equal(rated.executor, 'codex');
    assert.equal(rated.model, 'test-a');
    const audits = await listAuditReports(workspace);
    assert.equal(audits.length, 1);
    assert.equal(audits[0].mentor, 6.5);
    assert.equal(audits[0].selfScore, 8);
    assert.equal(audits[0].ratingSource, 'human');
  });
});

test('T02: external_ai source clarification keeps score and stores reviewer', async () => {
  await withWorkspace(async (workspace) => {
    const row = {
      ts: '2026-12-23T15:00:00Z', project: 'Beta', kind: 'audit', topic: 'Test C',
      mentor: 5, mentor_by: 'user', learner: null, report_path: 'audits/demo-C.md',
      executor: 'deepseek', executor_source: 'manual', channel: 'plugin',
      plugin_version: '0.2.10', provider: 'test-provider', model: 'test-a',
    };
    await writeFile(path.join(workspace, 'audits', 'demo-C.md'), '# Test C\n', 'utf8');
    await writeFile(path.join(workspace, 'progress', 'scores.jsonl'), JSON.stringify(row) + '\n', 'utf8');
    const result = await clarifyAuditReport(workspace, 'audits/demo-C.md', {
      ratingSource: 'external_ai', reviewer: 'demo-reviewer',
    });
    assert.equal(result.mentor, 5);
    assert.equal(result.mentorBy, 'user');
    assert.equal(result.ratingSource, 'external_ai');
    assert.equal(result.reviewer, 'demo-reviewer');
    const stored = (await readFile(path.join(workspace, 'progress', 'scores.jsonl'), 'utf8'))
      .split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
    const summary = buildSummary(stored, { auditQuality: { source: 'external_ai' } });
    assert.equal(summary.auditQuality.used.length, 1);
    assert.match(String(summary.auditQuality.used[0]).toLowerCase(), /demo-c\.md/);
    assert.equal(summary.auditQuality.average, 5);
  });
});

test('T03: invalid score 12 is rejected and neither record nor HTML changes', async () => {
  await withWorkspace(async (workspace) => {
    const reportPath = 'audits/demo-F.md';
    const row = { ...fixture.rows.find(item => item.id === 'F') };
    await writeFile(path.join(workspace, reportPath), '# Test F\n\nНулевая оценка.\n', 'utf8');
    const scoresPath = path.join(workspace, 'progress', 'scores.jsonl');
    const dashboardPath = path.join(workspace, 'dashboard.html');
    await writeFile(scoresPath, JSON.stringify(row) + '\n', 'utf8');
    await writeFile(dashboardPath, '<html><body>sentinel</body></html>\n', 'utf8');
    const scoresBefore = await readFile(scoresPath, 'utf8');
    const dashboardBefore = await readFile(dashboardPath, 'utf8');
    const opened = await readAuditReport(workspace, reportPath);
    const routes = mount(workspace);
    const result = await callJson(routes['/api/code-mentor/audit-rate'], 'POST',
      '/api/code-mentor/audit-rate', { reportPath, mentor: 12, version: opened.version, ratingSource: 'human' });
    assert.equal(result.status, 400);
    assert.equal(result.json.error, 'invalid-score');
    assert.equal(await readFile(scoresPath, 'utf8'), scoresBefore);
    assert.equal(await readFile(dashboardPath, 'utf8'), dashboardBefore);
    const negative = await callJson(routes['/api/code-mentor/audit-rate'], 'POST',
      '/api/code-mentor/audit-rate', { reportPath, mentor: -1, version: opened.version, ratingSource: 'human' });
    assert.equal(negative.status, 400);
    assert.equal(await readFile(scoresPath, 'utf8'), scoresBefore);
    assert.equal(await readFile(dashboardPath, 'utf8'), dashboardBefore);
  });
});

test('T04: editing A by its report identifier leaves a same-day same-titled report and other record untouched', async () => {
  await withWorkspace(async (workspace) => {
    const reportA = path.join(workspace, 'audits', 'demo-A.md');
    const reportTwin = path.join(workspace, 'audits', '2026-12-26-demo-A.md');
    const textA = '# Test A\n\n<!-- code-mentor-audit: {"version":2,"reportId":"audit-A"} -->\n\nТекст A.\n';
    const textTwin = '# Test A\n\n<!-- code-mentor-audit: {"version":2,"reportId":"audit-twin"} -->\n\nНесвязанный отчёт.\n';
    await writeFile(reportA, textA, 'utf8');
    await writeFile(reportTwin, textTwin, 'utf8');
    const rowA = {
      ts: '2026-12-26T15:00:00Z', project: 'Alpha', kind: 'audit', topic: 'Test A',
      mentor: 7.5, mentor_by: 'user', learner: null, report_path: 'audits/demo-A.md',
    };
    const rowB = {
      ts: '2026-12-26T16:00:00Z', project: 'Alpha', kind: 'audit', topic: 'Test B',
      mentor: 8, mentor_by: 'self', learner: null,
    };
    await writeFile(path.join(workspace, 'progress', 'scores.jsonl'),
      JSON.stringify(rowA) + '\n' + JSON.stringify(rowB) + '\n', 'utf8');

    const opened = await readAuditReport(workspace, 'audits/demo-A.md');
    const result = await clarifyAuditReport(workspace, 'audits/demo-A.md', {
      executor: 'deepseek', channel: 'dsh_chat', ratingSource: 'human',
    }, { requireVersion: true, version: opened.version });
    assert.equal(result.reportPath, 'audits/demo-A.md');
    assert.equal(result.executor, 'deepseek');
    assert.equal(result.ratingSource, 'human');

    assert.equal(await readFile(reportA, 'utf8'), textA, 'report A text is not rewritten');
    assert.equal(await readFile(reportTwin, 'utf8'), textTwin, 'twin report is untouched');
    const rows = (await readFile(path.join(workspace, 'progress', 'scores.jsonl'), 'utf8'))
      .split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
    assert.equal(rows.length, 2);
    assert.equal(rows[0].executor, 'deepseek');
    assert.equal(rows[0].rating_source, 'human');
    assert.deepEqual(rows[1], rowB, 'the other record is byte-identical');
  });
});

test('new record fields survive listing and a rejected clarification changes nothing', async () => {
  await withWorkspace(async (workspace) => {
    await writeFile(path.join(workspace, 'audits', 'demo-E.md'), '# Test E\n', 'utf8');
    await writeFile(path.join(workspace, 'progress', 'scores.jsonl'), JSON.stringify({
      ts: '2026-12-25T15:00:00Z', project: 'Beta', kind: 'audit', topic: 'Test E',
      mentor: null, mentor_by: null, learner: null, report_path: 'audits/demo-E.md',
    }) + '\n', 'utf8');
    const before = await readFile(path.join(workspace, 'progress', 'scores.jsonl'), 'utf8');
    await clarifyAuditReport(workspace, 'audits/demo-E.md', {
      executor: 'deepseek', channel: 'plugin', provider: 'test-provider', model: 'test-b', pluginVersion: '0.2.11',
    });
    const listed = await listAuditReports(workspace);
    assert.equal(listed[0].executor, 'deepseek');
    assert.equal(listed[0].channel, 'plugin');
    assert.equal(listed[0].provider, 'test-provider');
    assert.equal(listed[0].model, 'test-b');
    assert.equal(listed[0].pluginVersion, '0.2.11');
    assert.equal(listed[0].hasScore, false);
    assert.equal(listed[0].ratingSource, null);
    assert.equal(listed[0].selfScore, null);
    const beforeReject = await readFile(path.join(workspace, 'progress', 'scores.jsonl'), 'utf8');
    await assert.rejects(() => clarifyAuditReport(workspace, 'audits/demo-E.md', {
      ratingSource: 'human', reviewer: 'demo-reviewer',
    }), /invalid-reviewer/);
    assert.equal(await readFile(path.join(workspace, 'progress', 'scores.jsonl'), 'utf8'), beforeReject);
    assert.ok(before.length > 0);
  });
});

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

test('A11: unknown fields, spaces and Cyrillic survive read, clarification and rating', async () => {
  await withWorkspace(async (workspace) => {
    const reportPath = 'audits/2026-12-26-alpha-Проверка редактора.md';
    const reportText = '# Проверка  редактора\n\n<!-- code-mentor-audit: {"version":2,"reportId":"audit-cyr"} -->\n\nТекст.\n';
    await writeFile(path.join(workspace, reportPath), reportText, 'utf8');
    const row = {
      ts: '2026-12-26T15:00:00Z', project: 'Проект Альфа', kind: 'audit',
      topic: 'Проверка  редактора', mentor: 7.5, mentor_by: 'user', learner: null,
      report_path: reportPath, custom_unknown_field: { nested: '  значение  ' },
      notes: '  заметка с пробелами  ',
    };
    const scoresPath = path.join(workspace, 'progress', 'scores.jsonl');
    await writeFile(scoresPath, JSON.stringify(row) + '\n', 'utf8');

    const listed = await listAuditReports(workspace);
    assert.equal(listed[0].title, 'Проверка  редактора');
    assert.equal(listed[0].project, 'Проект Альфа');
    assert.equal(listed[0].mentor, 7.5);
    const opened = await readAuditReport(workspace, reportPath);
    assert.equal(opened.audit.topic, 'Проверка  редактора');

    const clarified = await clarifyAuditReport(workspace, reportPath, {
      executor: 'codex', channel: 'external', ratingSource: 'external_ai', reviewer: '  Иван   Петров  ',
    }, { requireVersion: true, version: opened.version });
    assert.equal(clarified.mentor, 7.5);
    assert.equal(clarified.executor, 'codex');
    assert.equal(clarified.reviewer, 'Иван Петров');
    const rated = await rateAuditReport(workspace, reportPath, 8, {
      ratingSource: 'external_ai', version: clarified.version,
    });
    assert.equal(rated.mentor, 8);
    assert.equal(rated.executor, 'codex');
    assert.equal(rated.reviewer, 'Иван Петров');
    const stored = JSON.parse((await readFile(scoresPath, 'utf8')).trim());
    assert.deepEqual(stored.custom_unknown_field, { nested: '  значение  ' });
    assert.equal(stored.notes, '  заметка с пробелами  ');
    assert.equal(stored.topic, 'Проверка  редактора');
  });
});

test('A11: clean reads keep markdown, JSONL and coverage hashes; rating never adds a hash-verified mark', async () => {
  await withWorkspace(async (workspace) => {
    const reportPath = 'audits/demo-coverage.md';
    const reportText = '# Demo coverage\n\n<!-- code-mentor-audit: {"version":2,"reportId":"audit-cov"} -->\n';
    await writeFile(path.join(workspace, reportPath), reportText, 'utf8');
    const scoresPath = path.join(workspace, 'progress', 'scores.jsonl');
    const row = {
      ts: '2026-12-26T15:00:00Z', project: 'Alpha', kind: 'audit', topic: 'Demo coverage',
      mentor: 6, mentor_by: 'user', learner: null, report_path: reportPath,
      report_id: 'audit-cov',
    };
    await writeFile(scoresPath, JSON.stringify(row) + '\n', 'utf8');
    const sourceFile = path.join(workspace, 'audits', 'a.js');
    await writeFile(sourceFile, 'const a = 1;\n', 'utf8');
    const fileHash = sha256('const a = 1;\n');
    const snapshot = {
      version: 2, reportId: 'audit-cov', projectPath: path.dirname(sourceFile),
      auditedAt: row.ts, files: [{ path: 'audits/a.js', hash: fileHash }],
    };
    await assert.rejects(recordAuditCoverage(workspace, { ...snapshot, reportPath }), /coverage-identity-mismatch/);
    await writeFile(path.join(workspace, reportPath),
      '<!-- code-mentor-audit: ' + JSON.stringify(snapshot) + ' -->\n# Demo coverage\n', 'utf8');
    await recordAuditCoverage(workspace, {
      projectPath: path.dirname(sourceFile), reportPath, reportId: 'audit-cov',
      auditedAt: '2026-12-26T15:00:00Z', files: [{ path: 'audits/a.js', hash: fileHash }],
    });
    const coveragePath = path.join(workspace, 'progress', COVERAGE_FILE_NAME);
    assert.equal(existsSync(coveragePath), true);
    const before = {
      markdown: sha256(await readFile(path.join(workspace, reportPath), 'utf8')),
      scores: sha256(await readFile(scoresPath, 'utf8')),
      coverage: sha256(await readFile(coveragePath, 'utf8')),
    };

    await listAuditReports(workspace);
    const opened = await readAuditReport(workspace, reportPath);
    assert.equal(sha256(await readFile(path.join(workspace, reportPath), 'utf8')), before.markdown);
    assert.equal(sha256(await readFile(scoresPath, 'utf8')), before.scores);
    assert.equal(sha256(await readFile(coveragePath, 'utf8')), before.coverage);

    const rated = await rateAuditReport(workspace, reportPath, 7, {
      ratingSource: 'human', version: opened.version,
    });
    await clarifyAuditReport(workspace, reportPath, {
      executor: 'deepseek', channel: 'plugin', ratingSource: 'human',
    }, { requireVersion: true, version: rated.version });
    assert.equal(sha256(await readFile(path.join(workspace, reportPath), 'utf8')), before.markdown);
    assert.equal(sha256(await readFile(coveragePath, 'utf8')), before.coverage);
    const coverage = JSON.parse(await readFile(coveragePath, 'utf8'));
    const events = Object.values(coverage.projects).flatMap(project =>
      Object.values(project.files || {}).flatMap(file => file.audits || []));
    assert.equal(events.length, 1);
    assert.equal(events[0].hash, fileHash);
    assert.equal(events[0].reportPath, reportPath);
  });
});

test('A11: an old client without a rating source does not reset attribution', async () => {
  await withWorkspace(async (workspace) => {
    const reportPath = 'audits/demo-old-client.md';
    await writeFile(path.join(workspace, reportPath), '# Старый клиент\n', 'utf8');
    const scoresPath = path.join(workspace, 'progress', 'scores.jsonl');
    await writeFile(scoresPath, JSON.stringify({
      ts: '2026-12-26T15:00:00Z', project: 'Alpha', kind: 'audit', topic: 'Старый клиент',
      mentor: 8, mentor_by: 'self', learner: null, report_path: reportPath,
      executor: 'codex', executor_source: 'manual', channel: 'external',
      provider: 'test-provider', model: 'gpt-5-codex', plugin_version: '0.2.10',
    }) + '\n', 'utf8');
    const opened = await readAuditReport(workspace, reportPath);
    const rated = await rateAuditReport(workspace, reportPath, 6.5, {
      requireVersion: true, version: opened.version,
    });
    assert.equal(rated.mentor, 6.5);
    assert.equal(rated.mentorBy, 'user');
    assert.equal(rated.ratingSource, 'user_entered');
    assert.equal(rated.executor, 'codex');
    assert.equal(rated.channel, 'external');
    assert.equal(rated.provider, 'test-provider');
    assert.equal(rated.model, 'gpt-5-codex');
    assert.equal(rated.pluginVersion, '0.2.10');
    assert.equal(rated.selfScore, 8);
  });
});

test('A11: self to user to a new rating keeps one record and the preserved self score', async () => {
  await withWorkspace(async (workspace) => {
    const reportPath = 'audits/demo-self-chain.md';
    await writeFile(path.join(workspace, reportPath), '# Self chain\n', 'utf8');
    const scoresPath = path.join(workspace, 'progress', 'scores.jsonl');
    await writeFile(scoresPath, JSON.stringify({
      ts: '2026-12-26T15:00:00Z', project: 'Alpha', kind: 'audit', topic: 'Self chain',
      mentor: 8, mentor_by: 'self', learner: null, report_path: reportPath,
    }) + '\n', 'utf8');
    let opened = await readAuditReport(workspace, reportPath);
    const human = await rateAuditReport(workspace, reportPath, 6.5, {
      ratingSource: 'human', version: opened.version,
    });
    assert.equal(human.selfScore, 8);
    assert.equal(human.ordinaryScore, 6.5);
    opened = await readAuditReport(workspace, reportPath);
    const newer = await rateAuditReport(workspace, reportPath, 7.5, {
      ratingSource: 'external_ai', reviewer: 'demo-reviewer', version: opened.version,
    });
    assert.equal(newer.mentor, 7.5);
    assert.equal(newer.ratingSource, 'external_ai');
    assert.equal(newer.selfScore, 8);
    assert.equal(newer.reviewer, 'demo-reviewer');
    const rows = (await readFile(scoresPath, 'utf8')).split(/\r?\n/).filter(Boolean);
    assert.equal(rows.length, 1);
    const summary = buildSummary([JSON.parse(rows[0])], {});
    assert.equal(summary.auditQuality.count, 1);
    assert.equal(summary.auditQuality.average, 7.5);
    assert.equal(summary.auditQuality.selfCount, 1);
  });
});

test('A11: deleting a report removes its linked record and ratings but keeps neighbouring audits', async () => {
  await withWorkspace(async (workspace) => {
    const reportA = 'audits/demo-del-a.md';
    const reportB = 'audits/demo-del-b.md';
    await writeFile(path.join(workspace, reportA), '# Del A\n\n<!-- code-mentor-audit: {"version":2,"reportId":"audit-da"} -->\n', 'utf8');
    await writeFile(path.join(workspace, reportB), '# Del B\n\n<!-- code-mentor-audit: {"version":2,"reportId":"audit-db"} -->\n', 'utf8');
    const rowA = {
      ts: '2026-12-26T15:00:00Z', project: 'Alpha', kind: 'audit', topic: 'Del A',
      mentor: 9, mentor_by: 'user', rating_source: 'human', learner: null,
      report_path: reportA, report_id: 'audit-da', executor: 'deepseek', channel: 'plugin',
    };
    const rowB = {
      ts: '2026-12-26T16:00:00Z', project: 'Alpha', kind: 'audit', topic: 'Del B',
      mentor: 7, mentor_by: 'user', rating_source: 'human', learner: null,
      report_path: reportB, report_id: 'audit-db', executor: 'codex', channel: 'external',
      custom_unknown_field: 'keep me',
    };
    const scoresPath = path.join(workspace, 'progress', 'scores.jsonl');
    await writeFile(scoresPath, JSON.stringify(rowA) + '\n' + JSON.stringify(rowB) + '\n', 'utf8');
    const opened = await readAuditReport(workspace, reportA);
    const deleted = await deleteAuditReport(workspace, reportA, {
      requireVersion: true, version: opened.version,
    });
    assert.equal(deleted.recordDeleted, true);
    const remaining = (await readFile(scoresPath, 'utf8')).split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
    assert.equal(remaining.length, 1);
    assert.deepEqual(remaining[0], rowB);
    const listed = await listAuditReports(workspace);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].reportPath, reportB);
    assert.equal(listed[0].mentor, 7);
    assert.equal(listed[0].executor, 'codex');
    assert.equal(existsSync(path.join(workspace, reportA)), false);
  });
});

test('A11: concurrent ratings of different reports keep both updates exactly once', async () => {
  await withWorkspace(async (workspace) => {
    const paths = ['audits/demo-p1.md', 'audits/demo-p2.md'];
    const scoresPath = path.join(workspace, 'progress', 'scores.jsonl');
    const rows = [];
    for (let index = 0; index < paths.length; index += 1) {
      await writeFile(path.join(workspace, paths[index]), `# Parallel ${index}\n`, 'utf8');
      rows.push({
        ts: `2026-12-26T1${index}:00:00Z`, project: 'Alpha', kind: 'audit',
        topic: `Parallel ${index}`, mentor: 5, mentor_by: 'user', learner: null,
        report_path: paths[index],
      });
    }
    await writeFile(scoresPath, rows.map(row => JSON.stringify(row)).join('\n') + '\n', 'utf8');
    const opened = await Promise.all(paths.map(reportPath => readAuditReport(workspace, reportPath)));
    const results = await Promise.all([
      rateAuditReport(workspace, paths[0], 6, { ratingSource: 'human', version: opened[0].version }),
      clarifyAuditReport(workspace, paths[1], { executor: 'claude', channel: 'dsh_chat' }, {
        requireVersion: true, version: opened[1].version,
      }),
    ]);
    assert.equal(results[0].mentor, 6);
    assert.equal(results[1].executor, 'claude');
    const stored = (await readFile(scoresPath, 'utf8')).split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
    assert.equal(stored.length, 2);
    assert.equal(stored[0].mentor, 6);
    assert.equal(stored[0].rating_source, 'human');
    assert.equal(stored[1].executor, 'claude');
    assert.equal(stored[1].channel, 'dsh_chat');
    assert.equal(stored[1].mentor, 5);
  });
});
