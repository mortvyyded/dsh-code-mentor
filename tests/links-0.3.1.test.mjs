import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { saveAuditReport } from '../lib/reports.js';
import {
  deleteAuditReport,
  listAuditReports,
  rateAuditReport,
  readAuditReport,
  readScores,
} from '../lib/history.js';
import { loadSummary } from '../lib/summary.js';

async function withWorkspace(fn) {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-031-links-'));
  const ws = path.join(root, 'workspace');
  try {
    await mkdir(path.join(ws, 'progress'), { recursive: true });
    await mkdir(path.join(ws, 'audits'), { recursive: true });
    await fn(ws);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function setup(ws) {
  const base = {
    projectPath: 'C:/Demo', generatedAt: '2026-12-28T10:00:00Z',
    files: [{ path: 'main.js', hash: 'a'.repeat(64) }], report: 'BODY',
  };
  const a = await saveAuditReport(ws, { ...base, projectName: 'Demo', report: 'A' });
  const b = await saveAuditReport(ws, { ...base, projectName: 'Another', report: 'B' });
  return { a, b };
}

async function putRows(ws, rows) {
  const text = rows.map(row => JSON.stringify(row)).join('\n') + '\n';
  await writeFile(path.join(ws, 'progress', 'scores.jsonl'), text, 'utf8');
  return text;
}

test('D01: bad path with valid id and a free same-day row keep both scores and mark A disputed', async () => {
  await withWorkspace(async (ws) => {
    const { a } = await setup(ws);
    const base = { ts: a.ts, kind: 'audit', project: 'Demo', mentor_by: 'user', mentor: 9, report_id: a.reportId };
    const rows = [
      { ...base, report_path: 'audits/invalid/sub.md' },
      { ts: a.ts, kind: 'audit', project: 'Demo', mentor_by: 'user', mentor: 4 },
    ];
    const beforeBytes = await putRows(ws, rows);
    const read = await readAuditReport(ws, a.reportPath);
    assert.equal(read.linkStatus, 'conflict');
    assert.equal(read.linkVia, null);
    const list = await listAuditReports(ws);
    assert.equal(list.find(item => item.reportPath === a.reportPath).linkStatus, 'conflict');
    const summary = await loadSummary({ workspacePath: ws });
    assert.equal(summary.recent.some(item => item.reportPath === a.reportPath), false);
    assert.equal(summary.recent.find(item => item.reportPath === a.reportPath), undefined);
    const rated = await rateAuditReport(ws, a.reportPath, 2).catch(error => error);
    assert.equal(rated.code, 'conflict-link');
    assert.equal(await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8'), beforeBytes);
    const deleted = await deleteAuditReport(ws, a.reportPath);
    assert.equal(deleted.recordDeleted, false);
    assert.equal(deleted.disputedScoresPreserved, true);
    assert.ok(deleted.warnings.includes('conflict-link'));
    assert.equal(await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8'), beforeBytes);
    const scored = (await readScores(ws)).entries.map(entry => entry.value.mentor);
    assert.deepEqual(scored, [9, 4]);
  });
});

test('D01: both id spellings on different documents keep the whole row and dispute both documents (all permutations)', async () => {
  for (const withPath of [true, false]) {
    for (const swapped of [false, true]) {
      await withWorkspace(async (ws) => {
        const { a, b } = await setup(ws);
        const row = {
          ts: a.ts, kind: 'audit', project: 'Demo', mentor_by: 'user', mentor: 9,
          ...(withPath ? { report_path: a.reportPath } : {}),
          ...(swapped
            ? { report_id: b.reportId, reportId: a.reportId }
            : { report_id: a.reportId, reportId: b.reportId }),
        };
        const beforeBytes = await putRows(ws, [row]);
        const readA = await readAuditReport(ws, a.reportPath);
        const readB = await readAuditReport(ws, b.reportPath);
        assert.equal(readA.linkStatus, 'conflict', JSON.stringify({ withPath, swapped }));
        assert.equal(readB.linkStatus, 'conflict', JSON.stringify({ withPath, swapped }));
        const summary = await loadSummary({ workspacePath: ws });
        assert.equal(summary.recent.some(item => item.reportPath === a.reportPath || item.reportPath === b.reportPath), false);
        const rated = await rateAuditReport(ws, a.reportPath, 3).catch(error => error);
        assert.equal(rated.code, 'conflict-link');
        assert.equal(await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8'), beforeBytes);
        const deleted = await deleteAuditReport(ws, a.reportPath);
        assert.equal(deleted.recordDeleted, false);
        assert.equal(deleted.disputedScoresPreserved, true);
        assert.ok(deleted.warnings.includes('conflict-link'));
        assert.equal(await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8'), beforeBytes);
        const scored = (await readScores(ws)).entries.map(entry => entry.value.mentor);
        assert.deepEqual(scored, [9]);
      });
    }
  }
});
