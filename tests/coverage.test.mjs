import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  classifyFileCoverage,
  getProjectCoverage,
  projectCoverageKey,
  recordAuditCoverage,
  removeReportCoverage,
  summarizeCoverage,
  syncLegacyCoverage,
} from '../lib/coverage.js';

async function workspaceFixture() {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-coverage-'));
  const workspace = path.join(root, 'workspace');
  const project = path.join(root, 'demo');
  await mkdir(path.join(workspace, 'progress'), { recursive: true });
  await mkdir(path.join(workspace, 'audits'), { recursive: true });
  await mkdir(path.join(project, 'src'), { recursive: true });
  return { root, workspace, project };
}

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

test('classifyFileCoverage compares hashes and reports new, audited and changed', () => {
  assert.deepEqual(classifyFileCoverage({ hash: HASH_A }, []), {
    status: 'new', auditedAt: null, reportPath: null, verifiedBy: null, reportId: null,
  });
  const event = {
    reportPath: 'audits/2026-12-27-demo-audit.md',
    auditedAt: '2026-12-27T10:00:00.000Z',
    hash: HASH_A,
  };
  assert.equal(classifyFileCoverage({ hash: HASH_A }, [event]).status, 'audited');
  assert.equal(classifyFileCoverage({ hash: HASH_B }, [event]).status, 'changed');
  assert.equal(classifyFileCoverage({ hash: HASH_A }, [{ ...event, reportPath: null }]).status, 'new');
});

test('summarizeCoverage counts audited, changed and new files', () => {
  const summary = summarizeCoverage([
    { status: 'audited' }, { status: 'audited' }, { status: 'changed' }, { status: 'new' }, {},
  ]);
  assert.deepEqual(summary, { total: 5, audited: 2, changed: 1, newCount: 2, remaining: 3 });
});

test('recordAuditCoverage stores hashes and removeReportCoverage falls back to older audit', async () => {
  const fixture = await workspaceFixture();
  try {
    const { workspace, project } = fixture;
    const reportA = 'audits/2026-12-27-demo-audit.md';
    const reportB = 'audits/2026-12-28-demo-audit.md';
    const validLegacy = (label) => [
      '# Аудит проекта «Demo»',
      '',
      `- Дата: 2026-12-2${label === 'A' ? '7' : '8'}T10:00:00.000Z`,
      `- Папка проекта: \`${project}\``,
      '- Файлов передано на проверку: 1',
      '- Режим: только чтение — файлы проекта не изменялись.',
      '',
      '## Файлы, переданные на проверку',
      '',
      '- `src/a.py`',
      '',
      '---',
      '',
      `Отчёт ${label}.`,
      '',
    ].join('\n');
    await writeFile(path.join(workspace, reportA), validLegacy('A'), 'utf8');
    await writeFile(path.join(workspace, reportB), validLegacy('B'), 'utf8');
    await recordAuditCoverage(workspace, {
      projectPath: project,
      reportPath: reportA,
      auditedAt: '2026-12-27T10:00:00.000Z',
      files: [{ path: 'src/a.py', hash: HASH_A }],
    });
    await recordAuditCoverage(workspace, {
      projectPath: project,
      reportPath: reportB,
      auditedAt: '2026-12-28T10:00:00.000Z',
      files: [{ path: 'src/a.py', hash: HASH_B }],
    });
    const coverage = await getProjectCoverage(workspace, project);
    const audits = coverage['src/a.py'].audits;
    assert.equal(audits.length, 2);
    assert.equal(audits[0].reportPath, reportB);
    assert.equal(audits[0].hash, HASH_B);
    assert.equal(classifyFileCoverage({ hash: HASH_B }, audits).status, 'audited');
    assert.equal(classifyFileCoverage({ hash: HASH_A }, audits).status, 'changed');

    const removed = await removeReportCoverage(workspace, reportB);
    assert.equal(removed.removed, 1);
    await rm(path.join(workspace, reportB));
    const fallback = classifyFileCoverage({ hash: HASH_A }, (await getProjectCoverage(workspace, project))['src/a.py'].audits);
    assert.equal(fallback.status, 'audited');
    assert.equal(fallback.reportPath, reportA);

    await removeReportCoverage(workspace, reportA);
    await rm(path.join(workspace, reportA));
    const empty = await getProjectCoverage(workspace, project);
    assert.deepEqual(empty, {});
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('syncLegacyCoverage imports old reports and uses report mtime for change detection', async () => {
  const fixture = await workspaceFixture();
  try {
    const { workspace, project } = fixture;
    const source = path.join(project, 'src', 'a.py');
    await writeFile(source, 'print(1)\n', 'utf8');
    const reportPath = 'audits/2026-12-27-demo-audit.md';
    await writeFile(path.join(workspace, reportPath), [
      '# Аудит проекта «Demo»',
      '',
      '- Дата: 2026-12-27T10:00:00.000Z',
      `- Папка проекта: \`${project}\``,
      '- Файлов передано на проверку: 1',
      '',
      '## Файлы, переданные на проверку',
      '',
      '- `src/a.py` (строки 1–1)',
      '',
      '---',
      '',
      'Отчёт.',
    ].join('\n'), 'utf8');
    const reportStat = await stat(path.join(workspace, reportPath));
    await utimes(source, new Date(reportStat.mtimeMs - 10_000), new Date(reportStat.mtimeMs - 10_000));
    const imported = await syncLegacyCoverage(workspace, project);
    assert.equal(imported.imported, 1);
    const fileStat = await stat(source);
    const oldCoverage = await getProjectCoverage(workspace, project);
    const event = oldCoverage['src/a.py'].audits[0];
    assert.equal(event.legacy, true);
    assert.equal(event.hash, '');
    assert.equal(classifyFileCoverage({ hash: 'c'.repeat(64), mtimeMs: fileStat.mtimeMs }, oldCoverage['src/a.py'].audits).status, 'audited');

    await utimes(source, new Date(reportStat.mtimeMs + 10_000), new Date(reportStat.mtimeMs + 10_000));
    const changed = classifyFileCoverage({ hash: 'c'.repeat(64), mtimeMs: (await stat(source)).mtimeMs }, oldCoverage['src/a.py'].audits);
    assert.equal(changed.status, 'changed');
    assert.equal(changed.reportPath, reportPath);

    const again = await syncLegacyCoverage(workspace, project);
    assert.equal(again.imported, 0);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('projectCoverageKey is canonical for the same folder', () => {
  const base = path.join(tmpdir(), 'Demo Folder');
  assert.equal(projectCoverageKey(base), projectCoverageKey(`${base}${path.sep}`));
  assert.equal(projectCoverageKey(base), projectCoverageKey(path.join(base, '..', 'Demo Folder')));
});
