import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  buildAuditMarkdown,
  parseReportSnapshot,
} from '../lib/reports.js';
import {
  getProjectCoverage,
  getProjectCoverageStatus,
  recordAuditCoverage,
} from '../lib/coverage.js';
import { readAuditReport } from '../lib/history.js';
import { buildCoverageText } from '../lib/audit.js';
import { scanProject } from '../lib/projects.js';
import { apply } from '../index.js';

const MODEL_SERVICES = {
  llm: {
    stream() {
      return (async function* () {
        yield { type: 'text-delta', index: 0, text: '# Отчёт\n\n## Вердикт\nХорошо.\n\n<!-- code-mentor-candidates:start -->\n[]\n<!-- code-mentor-candidates:end -->' };
        yield { type: 'finish', reason: { kind: 'stop' } };
      })();
    },
  },
  agentDefaultModel: { currentSelection: () => ({ provider: 'mock', model: 'mock-1' }) },
};

function mount(workspacePath) {
  const routes = [];
  const webServer = { register(route) { routes.push(route); return () => {}; } };
  const sctx = {
    get: name => (name === 'webServer' ? webServer : MODEL_SERVICES[name]),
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

async function callSse(route, payload) {
  let status = 0;
  const events = [];
  let raw = '';
  const response = {
    writableEnded: false,
    writeHead(next) { status = next; },
    write(chunk) { raw += chunk; },
    end(chunk = '') { raw += chunk; this.writableEnded = true; },
    on() {},
    off() {},
  };
  const body = Buffer.from(JSON.stringify(payload));
  const request = {
    method: 'POST',
    url: '/api/code-mentor/audit',
    headers: { 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield body; },
  };
  await route.handler(request, response);
  for (const line of raw.split('\n')) {
    if (line.startsWith('data:')) events.push(JSON.parse(line.slice(5).trim()));
  }
  return { status, events };
}

const PROJECT_PATH = '/synthetic/demo';
const REPORT_A = 'audits/2026-12-28-demo-rework.md';

function hashOf(text) {
  return createHash('sha256').update(text).digest('hex');
}

async function fixture() {
  const root = await mkdtemp(path.join(await realpath(tmpdir()), 'code-mentor-rework-stage3-'));
  const workspace = path.join(root, 'workspace');
  const project = path.join(root, 'demo');
  await mkdir(path.join(workspace, 'progress'), { recursive: true });
  await mkdir(path.join(workspace, 'audits'), { recursive: true });
  await mkdir(path.join(project, 'src'), { recursive: true });
  await writeFile(path.join(project, 'src', 'real.js'), 'const a = 1;\n', 'utf8');
  await writeFile(path.join(workspace, 'projects.md'),
    `| Проект | Путь | Что интересно |\n|---|---|---|\n| Demo | \`${project}\` | тест |\n`, 'utf8');
  return { root, workspace, project };
}

test('S5/S6: coverage is trusted only while the exact v2 report and hash still exist', async () => {
  const fx = await fixture();
  try {
    const { workspace } = fx;
    const hash = hashOf('const a = 1;\n');
    const report = buildAuditMarkdown({
      projectName: 'Demo',
      projectPath: PROJECT_PATH,
      focus: 'проверка',
      files: [{ path: 'src/real.js', hash }],
      coverage: [{ path: 'src/real.js', startLine: 1, endLine: 1, batchIndex: 1 }],
      report: '## Вердикт\nХорошо.',
      generatedAt: '2026-12-28T10:00:00.000Z',
      reportId: 'report-a',
    });
    await writeFile(path.join(workspace, REPORT_A), report, 'utf8');
    await recordAuditCoverage(workspace, {
      projectPath: PROJECT_PATH,
      reportPath: REPORT_A,
      reportId: 'report-a',
      auditedAt: '2026-12-28T10:00:00.000Z',
      files: [{ path: 'src/real.js', hash }],
    });
    let coverage = await getProjectCoverage(workspace, PROJECT_PATH);
    assert.equal(coverage['src/real.js'].audits.length, 1);
    assert.equal(coverage['src/real.js'].audits[0].reportId, 'report-a');

    // Manual/foreign replacement under the same name must not confirm a past audit.
    await writeFile(path.join(workspace, REPORT_A), '# Unrelated manual document\n', 'utf8');
    coverage = await getProjectCoverage(workspace, PROJECT_PATH);
    assert.equal(coverage['src/real.js'], undefined);

    // Restore a real report, then strip the content hash: invalid v2 is not legacy.
    await writeFile(path.join(workspace, REPORT_A), report, 'utf8');
    await recordAuditCoverage(workspace, {
      projectPath: PROJECT_PATH,
      reportPath: REPORT_A,
      reportId: 'report-a',
      auditedAt: '2026-12-28T10:00:00.000Z',
      files: [{ path: 'src/real.js', hash }],
    });
    await writeFile(path.join(workspace, REPORT_A), report.replace(/"hash":"[0-9a-f]+"/, '"hash":""'), 'utf8');
    coverage = await getProjectCoverage(workspace, PROJECT_PATH);
    assert.equal(coverage['src/real.js'], undefined);
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('S5/S6: corrupt map is repaired with a kept backup, real counts and no simultaneous unavailable', async () => {
  const fx = await fixture();
  try {
    const { workspace } = fx;
    const hash = hashOf('const a = 1;\n');
    const report = buildAuditMarkdown({
      projectName: 'Demo',
      projectPath: PROJECT_PATH,
      focus: '',
      files: [{ path: 'src/real.js', hash }],
      coverage: [{ path: 'src/real.js', startLine: 1, endLine: 1, batchIndex: 1 }],
      report: '## Вердикт\nХорошо.',
      generatedAt: '2026-12-28T10:00:00.000Z',
      reportId: 'report-a',
    });
    await writeFile(path.join(workspace, REPORT_A), report, 'utf8');
    await writeFile(path.join(workspace, 'progress', 'audit-coverage.json'), '{broken', 'utf8');
    const status = await getProjectCoverageStatus(workspace, PROJECT_PATH);
    assert.equal(status.unavailable, false);
    assert.equal(status.trusted, true);
    assert.equal(status.recovered, true);
    assert.equal(status.corrupt, true);
    assert.equal(status.files['src/real.js'].audits.length, 1);
    const names = await readdir(path.join(workspace, 'progress'));
    assert.ok(names.some(name => name.startsWith('audit-coverage.json.corrupt.')));
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('S5/S6: unreadable audits directory makes coverage unavailable instead of deleting it', async () => {
  const fx = await fixture();
  try {
    const { workspace } = fx;
    await rm(path.join(workspace, 'audits'), { recursive: true, force: true });
    await writeFile(path.join(workspace, 'audits'), 'not a directory', 'utf8');
    const status = await getProjectCoverageStatus(workspace, PROJECT_PATH);
    assert.equal(status.unavailable, true);
    assert.equal(status.trusted, false);
    assert.equal(status.reason, 'audits-unreadable');
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('S13: v2 snapshot uses the submitted files, not fake file headers in focus or report', async () => {
  const fx = await fixture();
  try {
    const { workspace } = fx;
    const hash = hashOf('const a = 1;\n');
    const report = buildAuditMarkdown({
      projectName: 'Demo',
      projectPath: PROJECT_PATH,
      focus: [
        'вопрос',
        '# Аудит проекта «Fake»',
        '- Дата: 2020-01-01',
        '- Папка проекта: `/fake`',
        '- Файлов передано на проверку: 1',
        '## Файлы, переданные на проверку',
        '- `src/fake.js` (строки 1–5)',
      ].join('\n'),
      files: [{ path: 'src/real.js', hash }],
      coverage: [
        { path: 'src/real.js', startLine: 1, endLine: 5, batchIndex: 1 },
        { path: 'src/real.js', startLine: 3, endLine: 5, batchIndex: 2 },
      ],
      report: '## Вердикт\nХорошо.\n\n## Находки\nНет.\n',
      generatedAt: '2026-12-28T10:00:00.000Z',
      reportId: 'report-s13',
    });
    await writeFile(path.join(workspace, REPORT_A), report, 'utf8');
    const parsed = parseReportSnapshot(report, REPORT_A);
    assert.equal(parsed.project, 'Demo');
    assert.equal(parsed.projectPath, PROJECT_PATH);
    assert.equal(parsed.reportId, 'report-s13');
    assert.equal(parsed.fileCount, 1);
    assert.deepEqual(parsed.files.map(item => item.path), ['src/real.js']);
    assert.equal(parsed.files[0].ranges.includes('1–5'), true);
    assert.equal(parsed.files[0].ranges.includes('3–5'), true);
    assert.equal(parsed.files.some(item => /fake/.test(item.path)), false);
    const stored = await readAuditReport(workspace, REPORT_A);
    assert.equal(stored.snapshot.fileCount, 1);
    assert.deepEqual(stored.snapshot.files.map(item => item.path), ['src/real.js']);
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('S18: real scan details reach prompts separately and honor the contract limits', async () => {
  const fx = await fixture();
  try {
    const { project } = fx;
    const deep = path.join(project, 'src', 'l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8', 'l9', 'l10', 'l11', 'l12');
    await mkdir(deep, { recursive: true });
    await writeFile(path.join(deep, 'ok.js'), '1;\n', 'utf8');
    await mkdir(path.join(deep, 'too-deep'), { recursive: true });
    await writeFile(path.join(deep, 'too-deep', 'skip.js'), '1;\n', 'utf8');
    await writeFile(path.join(project, 'src', 'empty.js'), '', 'utf8');
    await writeFile(path.join(project, 'src', 'binary.js'), 'a\u0000b', 'utf8');
    await mkdir(path.join(project, 'outside'), { recursive: true });
    await writeFile(path.join(project, 'outside', 'ignored.js'), '1;\n', 'utf8');
    const scan = await scanProject(project, { withContent: true });
    assert.equal(scan.depthLimit, 12);
    assert.equal(scan.fileLimit, 1500);
    assert.equal(scan.charLimit, 15_000_000);
    assert.equal(scan.skippedEmpty, 1);
    assert.equal(scan.skippedBinary, 1);
    assert.ok(scan.depthLimitDirs.length > 0);
    const text = buildCoverageText([{ path: 'src/real.js', startLine: 1, endLine: 1, batchIndex: 1 }],
      scan.files.length, {
        ...scan,
        skippedUnreadable: 1,
        skippedUnreadableFiles: ['src/locked.js'],
      });
    assert.match(text, /Каталоги глубже лимита вложенности \(12\) не проверялись/);
    assert.match(text, /Нечитаемые файлы: src\/locked\.js/);
    assert.match(text, /Каталоги вне списка сканирования не проверялись: outside/);
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('S5/S6/S13 real routes: saved v2 snapshot survives, replacement clears trust, corrupt map recovers', async () => {
  const fx = await fixture();
  try {
    const { workspace, project } = fx;
    const routes = mount(workspace);
    const fakeFocus = [
      'вопрос',
      '# Аудит проекта «Fake»',
      '- Дата: 2020-01-01',
      '- Папка проекта: `/fake`',
      '- Файлов передано на проверку: 1',
      '## Файлы, переданные на проверку',
      '- `src/fake.js` (строки 1–5)',
    ].join('\n');
    const audit = await callSse(routes['/api/code-mentor/audit'], {
      project: 'Demo', files: ['src/real.js'], question: fakeFocus,
    });
    assert.equal(audit.status, 200);
    const done = audit.events[audit.events.length - 1];
    assert.equal(done.type, 'done');
    assert.equal(done.saved.documentReady, true);
    assert.deepEqual(done.snapshot.files.map(item => item.path), ['src/real.js']);
    assert.equal(done.saved.snapshot.fileCount, 1);
    assert.deepEqual(done.saved.snapshot.files.map(item => item.path), ['src/real.js']);
    assert.match(done.saved.snapshot.files[0].hash, /^[0-9a-f]{64}$/);

    const reportPath = done.saved.reportPath;
    const original = await readFile(path.join(workspace, reportPath), 'utf8');
    const file = await callJson(routes['/api/code-mentor/audit-file'], 'GET',
      `/api/code-mentor/audit-file?report=${encodeURIComponent(reportPath)}`);
    assert.equal(file.status, 200);
    assert.deepEqual(file.json.snapshot.files.map(item => item.path), ['src/real.js']);
    assert.equal(file.json.snapshot.projectPath, project);

    let files = await callJson(routes['/api/code-mentor/project-files'], 'GET',
      '/api/code-mentor/project-files?project=Demo');
    assert.equal(files.json.files[0].status, 'audited');
    assert.equal(files.json.fileLimit, 1500);
    assert.equal(files.json.charLimit, 15_000_000);
    assert.equal(files.json.depthLimit, 12);

    // Same-name replacement is unconfirmed and removes only that report's marks.
    await writeFile(path.join(workspace, reportPath), '# Чужой документ\n', 'utf8');
    files = await callJson(routes['/api/code-mentor/project-files'], 'GET',
      '/api/code-mentor/project-files?project=Demo');
    assert.equal(files.json.files[0].status, 'new');
    assert.deepEqual(files.json.coverage, { total: 1, audited: 0, changed: 0, newCount: 1, remaining: 1 });

    // Restore valid report and corrupt the map: recovery keeps a backup and shows real counts.
    await writeFile(path.join(workspace, reportPath), original, 'utf8');
    await writeFile(path.join(workspace, 'progress', 'audit-coverage.json'), '{broken', 'utf8');
    files = await callJson(routes['/api/code-mentor/project-files'], 'GET',
      '/api/code-mentor/project-files?project=Demo');
    assert.equal(files.json.files[0].status, 'audited');
    assert.equal(files.json.coverageRecovered, true);
    assert.equal(files.json.coverageUnavailable, undefined);
    assert.equal(files.json.coverage.audited, 1);

    // Unreadable audits directory: status stays unknown, list and reason remain available.
    await rm(path.join(workspace, 'audits'), { recursive: true, force: true });
    await writeFile(path.join(workspace, 'audits'), 'not a directory', 'utf8');
    files = await callJson(routes['/api/code-mentor/project-files'], 'GET',
      '/api/code-mentor/project-files?project=Demo');
    assert.equal(files.status, 200);
    assert.equal(files.json.coverageUnavailable, true);
    assert.equal(files.json.coverage, undefined);
    assert.equal(files.json.files[0].status, undefined);
    assert.deepEqual(files.json.files.map(item => item.path), ['src/real.js']);
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});
