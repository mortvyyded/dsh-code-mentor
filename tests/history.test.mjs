import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  deleteAuditReport,
  listAuditReports,
  normalizeReportPath,
  rateAuditReport,
  readAuditReport,
} from '../lib/history.js';
import { saveAuditReport } from '../lib/reports.js';

async function withWorkspace(fn) {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-history-'));
  const workspace = path.join(root, 'workspace');
  try {
    await mkdir(path.join(workspace, 'audits'), { recursive: true });
    await mkdir(path.join(workspace, 'progress'), { recursive: true });
    await fn(workspace);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function writeAudit(workspace, fileName, text) {
  await writeFile(path.join(workspace, 'audits', fileName), text, 'utf8');
}

async function writeScores(workspace, records, tail = '') {
  const lines = records.map(record => JSON.stringify(record)).join('\n');
  await writeFile(path.join(workspace, 'progress', 'scores.jsonl'), `${lines}\n${tail}`, 'utf8');
}

async function readScores(workspace) {
  const raw = await readFile(path.join(workspace, 'progress', 'scores.jsonl'), 'utf8');
  return raw.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
}

test('normalizeReportPath accepts only flat audit markdown files', () => {
  assert.equal(normalizeReportPath('audits\\2026-12-27-mailhub-аудит.md'),
    'audits/2026-12-27-mailhub-аудит.md');
  assert.equal(normalizeReportPath('./audits/demo.md'), 'audits/demo.md');
  for (const bad of [
    null, undefined, 42, '', 'audits/', 'audits/README.md', 'audits/_TEMPLATE.md',
    'audits/.hidden.md', 'audits/nested/report.md', 'audits/../report.md',
    'audits/report.txt', 'other/report.md', 'audits/report:stream.md',
  ]) {
    assert.equal(normalizeReportPath(bad), null, String(bad));
  }
});

test('history links records explicitly, by notes, and by legacy project/date fallback', async () => {
  await withWorkspace(async (workspace) => {
    await writeAudit(workspace, '2026-12-27-demo-audit.md', '# Аудит проекта «Demo»\n\nТекст демо.');
    await writeAudit(workspace, '2026-12-27-legacy-аудит.md', '# Legacy report\n\nСтарый текст.');
    await writeAudit(workspace, '2026-12-27-mailhub-аудит.md', '# Аудит MailHub\n\nПочта.');
    await writeAudit(workspace, '2026-12-26-orphan.md', '# Отчёт без записи\n\nСирота.');
    await writeAudit(workspace, 'README.md', '# Справка');
    await writeAudit(workspace, '_TEMPLATE.md', '# Шаблон');
    await writeScores(workspace, [
      {
        ts: '2026-12-27T18:00:00+03:00', project: 'Other', kind: 'audit', topic: 'Тема из записи',
        mentor: 8, mentor_by: 'user', notes: '', report_path: 'audits/2026-12-27-demo-audit.md',
      },
      {
        ts: '2026-12-27T10:00:00Z', project: 'Legacy', kind: 'audit', topic: 'Старая тема',
        mentor: 7.5, mentor_by: 'self', notes: '',
      },
      {
        ts: '2026-12-27T17:29:33+03:00', project: 'mailhub', kind: 'audit', topic: 'Почта',
        mentor: null, notes: 'отчёт: audits/2026-12-27-mailhub-аудит.md; файлов: 12',
      },
    ], '{broken json\n');

    const audits = await listAuditReports(workspace);
    assert.equal(audits.length, 4);
    const byFile = Object.fromEntries(audits.map(item => [item.fileName, item]));

    const demo = byFile['2026-12-27-demo-audit.md'];
    assert.equal(demo.reportPath, 'audits/2026-12-27-demo-audit.md');
    assert.equal(demo.title, 'Аудит проекта «Demo»');
    assert.equal(demo.project, 'Other');
    assert.equal(demo.topic, 'Тема из записи');
    assert.equal(demo.mentor, 8);
    assert.equal(demo.mentorBy, 'user');
    assert.equal(demo.hasRecord, true);

    const legacy = byFile['2026-12-27-legacy-аудит.md'];
    assert.equal(legacy.project, 'Legacy');
    assert.equal(legacy.topic, 'Старая тема');
    assert.equal(legacy.mentor, 7.5);
    assert.equal(legacy.date, '2026-12-27');
    assert.equal(legacy.hasRecord, true);

    const mailhub = byFile['2026-12-27-mailhub-аудит.md'];
    assert.equal(mailhub.project, 'mailhub');
    assert.equal(mailhub.title, 'Аудит MailHub');
    assert.equal(mailhub.topic, 'Почта');
    assert.equal(mailhub.mentor, null);
    assert.equal(mailhub.hasRecord, true);

    const orphan = byFile['2026-12-26-orphan.md'];
    assert.equal(orphan.project, 'orphan');
    assert.equal(orphan.topic, 'Отчёт без записи');
    assert.equal(orphan.mentor, null);
    assert.equal(orphan.date, '2026-12-26');
    assert.equal(orphan.hasRecord, false);

    const loaded = await readAuditReport(workspace, demo.reportPath);
    assert.equal(loaded.reportPath, demo.reportPath);
    assert.match(loaded.text, /Текст демо/);
    assert.equal(loaded.audit.fileName, demo.fileName);
    await assert.rejects(() => readAuditReport(workspace, 'audits/../demo.md'),
      error => error.code === 'invalid-report');
    await assert.rejects(() => readAuditReport(workspace, 'audits/missing.md'),
      error => error.code === 'ENOENT');
  });
});

test('rateAuditReport updates a linked legacy record and creates a missing one', async () => {
  await withWorkspace(async (workspace) => {
    await writeAudit(workspace, '2026-12-27-legacy-аудит.md', '# Legacy report\n\nТекст.');
    await writeAudit(workspace, '2026-12-26-orphan.md', '# Отчёт без записи\n\nТекст.');
    await writeScores(workspace, [{
      ts: '2026-12-27T10:00:00Z', project: 'Legacy', kind: 'audit', topic: 'Старая тема',
      mentor: null, mentor_by: null, notes: 'ручная запись', custom: 'keep-me',
    }]);

    const updated = await rateAuditReport(workspace, 'audits/2026-12-27-legacy-аудит.md', '9.5');
    assert.equal(updated.mentor, 9.5);
    assert.equal(updated.mentorBy, 'user');
    assert.equal(updated.recordCreated, false);
    let scores = await readScores(workspace);
    assert.equal(scores.length, 1);
    assert.equal(scores[0].mentor, 9.5);
    assert.equal(scores[0].mentor_by, 'user');
    assert.equal(scores[0].report_path, 'audits/2026-12-27-legacy-аудит.md');
    assert.equal(scores[0].notes, 'ручная запись');
    assert.equal(scores[0].custom, 'keep-me');

    const created = await rateAuditReport(workspace, 'audits/2026-12-26-orphan.md', 8);
    assert.equal(created.mentor, 8);
    assert.equal(created.recordCreated, true);
    scores = await readScores(workspace);
    assert.equal(scores.length, 2);
    const orphan = scores.find(record => record.report_path === 'audits/2026-12-26-orphan.md');
    assert.equal(orphan.project, 'orphan');
    assert.equal(orphan.kind, 'audit');
    assert.equal(orphan.topic, 'Отчёт без записи');
    assert.equal(orphan.mentor, 8);
    assert.equal(orphan.mentor_by, 'user');
    assert.match(orphan.notes, /audits\/2026-12-26-orphan\.md/);

    for (const bad of [-1, 10.1, 'abc', '', null, true, Number.NaN]) {
      await assert.rejects(() => rateAuditReport(workspace, 'audits/2026-12-26-orphan.md', bad),
        error => error.code === 'invalid-score');
    }
    await assert.rejects(() => rateAuditReport(workspace, 'audits/../x.md', 8),
      error => error.code === 'invalid-report');
    await assert.rejects(() => rateAuditReport(workspace, 'audits/missing.md', 8),
      error => error.code === 'ENOENT');
  });
});

test('deleteAuditReport removes the report and its linked score record only', async () => {
  await withWorkspace(async (workspace) => {
    await writeAudit(workspace, '2026-12-27-demo-audit.md', '# Demo');
    await writeAudit(workspace, '2026-12-27-legacy-аудит.md', '# Legacy');
    await writeAudit(workspace, '2026-12-26-orphan.md', '# Orphan');
    await writeScores(workspace, [
      { ts: '2026-12-27T18:00:00Z', project: 'Demo', kind: 'audit', mentor: 8,
        report_path: 'audits/2026-12-27-demo-audit.md' },
      { ts: '2026-12-27T10:00:00Z', project: 'Legacy', kind: 'audit', mentor: 7 },
      { ts: '2026-12-20T10:00:00Z', project: 'Other', kind: 'lesson', topic: 'Другое', mentor: 9 },
    ]);

    const removed = await deleteAuditReport(workspace, 'audits/2026-12-27-demo-audit.md');
    assert.equal(removed.recordDeleted, true);
    await assert.rejects(() => readFile(path.join(workspace, 'audits', '2026-12-27-demo-audit.md'), 'utf8'),
      error => error.code === 'ENOENT');
    let scores = await readScores(workspace);
    assert.deepEqual(scores.map(record => record.project), ['Legacy', 'Other']);

    const legacy = await deleteAuditReport(workspace, 'audits/2026-12-27-legacy-аудит.md');
    assert.equal(legacy.recordDeleted, true);
    scores = await readScores(workspace);
    assert.deepEqual(scores.map(record => record.project), ['Other']);

    const orphan = await deleteAuditReport(workspace, 'audits/2026-12-26-orphan.md');
    assert.equal(orphan.recordDeleted, false);
    scores = await readScores(workspace);
    assert.deepEqual(scores.map(record => record.project), ['Other']);

    await assert.rejects(() => deleteAuditReport(workspace, 'audits/missing.md'),
      error => error.code === 'ENOENT');
    await assert.rejects(() => deleteAuditReport(workspace, 'audits/README.md'),
      error => error.code === 'invalid-report');
  });
});

test('new saved audits link to their record explicitly', async () => {
  await withWorkspace(async (workspace) => {
    const saved = await saveAuditReport(workspace, {
      projectName: 'Demo',
      projectPath: 'C:/demo',
      focus: '',
      files: ['a.py'],
      coverage: [{ path: 'a.py', startLine: 1, endLine: 3 }],
      report: '# Отчёт\n\nВсё хорошо.',
      generatedAt: '2026-12-27T10:00:00Z',
    });
    const scores = await readScores(workspace);
    assert.equal(scores[0].report_path, saved.reportPath);
    const audits = await listAuditReports(workspace);
    assert.equal(audits.length, 1);
    assert.equal(audits[0].hasRecord, true);
    assert.equal(audits[0].title, 'Аудит проекта «Demo»');
    assert.equal(audits[0].topic, 'Полный аудит проекта «Demo»');
  });
});
