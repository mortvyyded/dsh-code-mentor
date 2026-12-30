import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm, stat, unlink } from 'node:fs/promises';
import fsPromises from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import os from 'node:os';
import {
  deleteAuditReport,
  listAuditReports,
  rateAuditReport,
  readAuditReport,
  reportPathsInNotes,
  resolveReportLinks,
} from '../lib/history.js';
import { saveAuditReport, parseReportSnapshot, buildAuditMarkdown } from '../lib/reports.js';
import { addJournalOperation, recoverPending } from '../lib/data-journal.js';
import { withDataLock } from '../lib/locking.js';
import {
  classifyFileCoverage,
  getProjectCoverage,
  getProjectCoverageStatus,
  recordAuditCoverage,
  removeReportCoverage,
  syncLegacyCoverage,
} from '../lib/coverage.js';

async function workspace(prefix = 'cm-int-') {
  const root = await mkdtemp(path.join(os.tmpdir(), prefix));
  const ws = path.join(root, 'code-mentor');
  await mkdir(path.join(ws, 'audits'), { recursive: true });
  await mkdir(path.join(ws, 'progress'), { recursive: true });
  return { root, ws, async cleanup() { await rm(root, { recursive: true, force: true }); } };
}

async function writeScores(ws, rows) {
  await writeFile(path.join(ws, 'progress', 'scores.jsonl'),
    rows.map(row => JSON.stringify(row)).join('\n') + (rows.length ? '\n' : ''), 'utf8');
}

async function readScores(ws) {
  try {
    const text = await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8');
    return text.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
  } catch (error) {
    if (error && error.code === 'ENOENT') return [];
    throw error;
  }
}

async function putReports(ws, names) {
  for (const name of names) {
    await writeFile(path.join(ws, name), `# Аудит проекта «Demo»\n\n${name}\n`, 'utf8');
  }
}

test('S1: notes paths require exact boundaries and Unicode-aware endings', () => {
  const notes = [
    'other-audits/A.md',
    'prefixaudits/A.md',
    'audits/A.mdБ',
    'audits/A.md.bak',
    'audits/A-2.md',
    'Отчёт `audits/Тест с пробелом-2.md`',
  ].join(' | ');
  const found = reportPathsInNotes(notes);
  assert.equal(found.has('audits/A.md'), false);
  assert.equal(found.has('audits/A-2.md'), true);
  assert.equal(found.has('audits/Тест с пробелом-2.md'), true);
  assert.equal(found.has('audits/A.mdБ'), false);
});

test('S1: explicit conflicts and invalid direct links never fall back to notes or date', async () => {
  const fixture = await workspace();
  try {
    const { ws } = fixture;
    await putReports(ws, ['audits/A.md', 'audits/A-2.md', 'audits/B.md', 'audits/Тест с пробелом-2.md']);
    await writeScores(ws, [
      { kind: 'audit', project: 'Demo', ts: '2026-12-27T10:00:00+03:00', mentor: 9, notes: 'other-audits/A.md' },
      { kind: 'audit', project: 'Demo', ts: '2026-12-27T10:01:00+03:00', mentor: 9, notes: 'prefixaudits/A.md' },
      { kind: 'audit', project: 'Demo', ts: '2026-12-27T10:02:00+03:00', mentor: 9, notes: 'audits/A.mdБ' },
      { kind: 'audit', project: 'Demo', ts: '2026-12-27T10:03:00+03:00', mentor: 9, notes: 'audits/A.md.bak' },
      {
        kind: 'audit', project: 'Demo', ts: '2026-12-27T10:04:00+03:00', mentor: 9,
        report_path: 'audits/A.md', reportPath: 'audits/B.md', notes: 'audits/A.md',
      },
      {
        kind: 'audit', project: 'Demo', ts: '2026-12-27T10:05:00+03:00', mentor: 9,
        report_path: 'other-audits/A.md', notes: 'audits/A.md',
      },
    ]);
    const items = await listAuditReports(ws);
    const byPath = Object.fromEntries(items.map(item => [item.reportPath, item]));
    assert.equal(byPath['audits/A.md'].linkStatus, 'conflict');
    assert.equal(byPath['audits/B.md'].linkStatus, 'conflict');
    assert.equal(byPath['audits/A.md'].mentor, null);
    assert.equal(byPath['audits/B.md'].mentor, null);
    // Conflicting records must not be changed by rating/deleting.
    const before = await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8');
    await assert.rejects(() => rateAuditReport(ws, 'audits/A.md', 8),
      error => error.code === 'conflict-link');
    assert.equal(await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8'), before);
    const deleted = await deleteAuditReport(ws, 'audits/A.md');
    assert.equal(deleted.disputedScoresPreserved, true);
    assert.ok(deleted.warnings.includes('conflict-link'));
    const after = await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8');
    assert.equal(after, before, 'disputed score rows must stay byte-for-byte');
  } finally {
    await fixture.cleanup();
  }
});

test('S1: notes pair, explicit B with mention A, ambiguous notes and multiple claims', async () => {
  const fixture = await workspace();
  try {
    const { ws } = fixture;
    await putReports(ws, ['audits/A.md', 'audits/A-2.md', 'audits/B.md', 'audits/Тест с пробелом-2.md']);
    await writeScores(ws, [
      { kind: 'audit', project: 'Demo', ts: '2026-12-27T11:00:00+03:00', mentor: 8, report_path: 'audits/B.md', notes: 'см. audits/A.md' },
      { kind: 'audit', project: 'Demo', ts: '2026-12-27T11:01:00+03:00', mentor: 7, notes: 'Отчёт `audits/Тест с пробелом-2.md`' },
    ]);
    let items = await listAuditReports(ws);
    let byPath = Object.fromEntries(items.map(item => [item.reportPath, item]));
    assert.equal(byPath['audits/B.md'].linkStatus, 'linked');
    assert.equal(byPath['audits/B.md'].mentor, 8);
    assert.equal(byPath['audits/A.md'].linkStatus, 'none');
    assert.equal(byPath['audits/Тест с пробелом-2.md'].linkStatus, 'linked');
    assert.equal(byPath['audits/Тест с пробелом-2.md'].mentor, 7);

    await writeScores(ws, [
      { kind: 'audit', project: 'Demo', ts: '2026-12-27T11:00:00+03:00', mentor: 8, notes: 'audits/A.md и audits/B.md' },
      { kind: 'audit', project: 'Demo', ts: '2026-12-27T11:01:00+03:00', mentor: 7, report_path: 'audits/A-2.md' },
      { kind: 'audit', project: 'Demo', ts: '2026-12-27T11:02:00+03:00', mentor: 6, report_path: 'audits/A-2.md' },
    ]);
    items = await listAuditReports(ws);
    byPath = Object.fromEntries(items.map(item => [item.reportPath, item]));
    assert.equal(byPath['audits/A.md'].linkStatus, 'ambiguous');
    assert.equal(byPath['audits/B.md'].linkStatus, 'ambiguous');
    assert.equal(byPath['audits/A-2.md'].linkStatus, 'ambiguous');
    await assert.rejects(() => rateAuditReport(ws, 'audits/A-2.md', 5),
      error => error.code === 'ambiguous-link');
  } finally {
    await fixture.cleanup();
  }
});

test('S1: A-2 keeps its direct 9 when A is rated, deleted and reopened (and mirror)', async () => {
  for (const mirror of [false, true]) {
    const fixture = await workspace();
    try {
      const { ws } = fixture;
      const directReport = mirror ? 'audits/A.md' : 'audits/A-2.md';
      const otherReport = mirror ? 'audits/A-2.md' : 'audits/A.md';
      await putReports(ws, ['audits/A.md', 'audits/A-2.md']);
      const directLine = JSON.stringify({
        kind: 'audit', project: 'Demo', ts: '2026-12-27T12:00:00+03:00',
        mentor: 9, mentor_by: 'user', notes: 'manual', report_path: directReport, custom: 'keep-me',
      });
      await writeScores(ws, [JSON.parse(directLine)]);
      const opened = await readAuditReport(ws, otherReport);
      const rated = await rateAuditReport(ws, otherReport, 7, {
        requireVersion: true, version: opened.version,
      });
      assert.equal(rated.mentor, 7);
      const afterRate = await listAuditReports(ws);
      const byPath = Object.fromEntries(afterRate.map(item => [item.reportPath, item]));
      assert.equal(byPath[directReport].mentor, 9);
      assert.equal(byPath[otherReport].mentor, 7);
      const deleted = await deleteAuditReport(ws, otherReport);
      assert.equal(deleted.recordDeleted, true);
      const rows = await readScores(ws);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].report_path, directReport);
      assert.equal(rows[0].mentor, 9);
      assert.equal(rows[0].custom, 'keep-me');
      const reopened = await listAuditReports(ws);
      const direct = reopened.find(item => item.reportPath === directReport);
      assert.equal(direct.mentor, 9);
      assert.equal(direct.linkStatus, 'linked');
    } finally {
      await fixture.cleanup();
    }
  }
});

test('S1: legacy project/date fallback links only a unique free pair', () => {
  const descriptors = [
    { reportPath: 'audits/2026-12-27-demo-audit.md', fileName: '2026-12-27-demo-audit.md', info: { date: '2026-12-27', projectGuess: 'demo' }, reportId: '' },
    { reportPath: 'audits/2026-12-27-demo-audit-2.md', fileName: '2026-12-27-demo-audit-2.md', info: { date: '2026-12-27', projectGuess: 'demo' }, reportId: '' },
  ];
  const entries = [
    { value: { kind: 'audit', project: 'Demo', ts: '2026-12-27T10:00:00+03:00', mentor: 8 }, lineIndex: 0 },
  ];
  const links = resolveReportLinks(descriptors, entries);
  assert.equal(links.get(descriptors[0].reportPath).status, 'ambiguous');
  assert.equal(links.get(descriptors[1].reportPath).status, 'ambiguous');
  const one = resolveReportLinks([descriptors[0]], entries);
  assert.equal(one.get(descriptors[0].reportPath).status, 'linked');
  assert.equal(one.get(descriptors[0].reportPath).via, 'fallback');
});

test('S2: stale delete and rate are rejected against a replaced/updated document', async () => {
  const fixture = await workspace();
  try {
    const { ws } = fixture;
    await putReports(ws, ['audits/A.md']);
    const openA = await readAuditReport(ws, 'audits/A.md');
    assert.ok(openA.version);
    assert.equal(openA.linkStatus, 'none');
    const first = await deleteAuditReport(ws, 'audits/A.md', {
      requireVersion: true, version: openA.version,
    });
    assert.equal(first.recordDeleted, false);
    // Second session creates B at the same path with score 8.
    await writeFile(path.join(ws, 'audits', 'A.md'), '# Аудит проекта «Demo»\n\nNEW B\n', 'utf8');
    await writeScores(ws, [{
      kind: 'audit', project: 'Demo', ts: '2026-12-27T14:00:00+03:00',
      mentor: 8, mentor_by: 'user', report_path: 'audits/A.md',
    }]);
    const staleDelete = await deleteAuditReport(ws, 'audits/A.md', {
      requireVersion: true, version: openA.version,
    }).catch(error => error);
    assert.equal(staleDelete.code, 'version-conflict');
    const staleRate = await rateAuditReport(ws, 'audits/A.md', 1, {
      requireVersion: true, version: openA.version,
    }).catch(error => error);
    assert.equal(staleRate.code, 'version-conflict');
    assert.match(await readFile(path.join(ws, 'audits', 'A.md'), 'utf8'), /NEW B/);
    const rows = await readScores(ws);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].mentor, 8);
    assert.equal((await readAuditReport(ws, 'audits/A.md')).snapshot.project, 'Demo');

    // Changing only the score invalidates the old confirmation too.
    const v1 = (await readAuditReport(ws, 'audits/A.md')).version;
    await rateAuditReport(ws, 'audits/A.md', 9, { requireVersion: true, version: v1 });
    const stale = await rateAuditReport(ws, 'audits/A.md', 2, { requireVersion: true, version: v1 }).catch(error => error);
    assert.equal(stale.code, 'version-conflict');
    // Changing a legacy document without an ID changes its text version.
    await putReports(ws, ['audits/old.md']);
    const vOld = (await readAuditReport(ws, 'audits/old.md')).version;
    await writeFile(path.join(ws, 'audits', 'old.md'), '# Аудит проекта «Demo»\n\nEDITED\n', 'utf8');
    const staleOld = await deleteAuditReport(ws, 'audits/old.md', { requireVersion: true, version: vOld }).catch(error => error);
    assert.equal(staleOld.code, 'version-conflict');
    // Missing confirmation (old client) is refused safely.
    const missing = await deleteAuditReport(ws, 'audits/A.md', { requireVersion: true }).catch(error => error);
    assert.equal(missing.code, 'version-required');
  } finally {
    await fixture.cleanup();
  }
});

test('S4: foreign file at publish time is preserved; A waits in staging and recovery finishes once', async () => {
  const fixture = await workspace();
  try {
    const { ws } = fixture;
    const input = {
      projectName: 'Demo', projectPath: 'C:/Demo', generatedAt: '2026-12-27T22:30:00Z',
      files: [{ path: ' main.js', hash: 'a'.repeat(64) }], report: 'FIRST_REPORT',
    };
    let finalB = '';
    const A = await saveAuditReport(ws, input, {
      beforePublish: async ({ finalPath, reportId }) => {
        finalB = `<!-- code-mentor-audit: ${JSON.stringify({ version: 2, reportId, auditedAt: 'T-B', files: [] })} -->\n# Foreign B\n`;
        await writeFile(finalPath, finalB, { encoding: 'utf8', flag: 'wx' });
      },
    });
    assert.equal(A.warning, 'conflict-final');
    assert.equal(A.documentReady, false);
    assert.equal(await readFile(path.join(ws, A.reportPath), 'utf8'), finalB);
    const rows = await readScores(ws);
    assert.equal(rows.length, 1);
    const journal = JSON.parse(await readFile(path.join(ws, 'progress', 'data-journal.json'), 'utf8'));
    assert.equal(journal.operations.length, 1);
    const blocked = await withDataLock(ws, async handle => handle.recovery);
    assert.equal(blocked.remaining, 1);
    assert.equal(blocked.blocking, true);
    assert.ok(blocked.issues.some(item => item.action === 'conflict-final'));
    // Resolving the conflict (moving B away) lets recovery publish A once.
    await writeFile(path.join(ws, 'audits', 'resolved-B.md'), finalB, 'utf8');
    await unlink(path.join(ws, A.reportPath));
    const recovered = await recoverPending(ws);
    assert.equal(recovered.recovered, 1);
    assert.equal(recovered.remaining, 0);
    const finalA = await readFile(path.join(ws, A.reportPath), 'utf8');
    assert.match(finalA, /FIRST_REPORT/);
    assert.deepEqual(await readdir(path.join(ws, 'audits', '.staging')), []);
    const again = await recoverPending(ws);
    assert.equal(again.recovered, 0);
    assert.equal(await readFile(path.join(ws, A.reportPath), 'utf8'), finalA);
    assert.equal((await readScores(ws)).length, 1);
  } finally {
    await fixture.cleanup();
  }
});

test('S4: uncommitted pending create keeps a foreign manual Markdown byte-for-byte', async () => {
  const fixture = await workspace();
  try {
    const { ws } = fixture;
    const manual = '# Manual\n\nkeep exactly\n';
    await writeFile(path.join(ws, 'audits', 'A.md'), manual, 'utf8');
    await mkdir(path.join(ws, 'audits', '.staging'), { recursive: true });
    await writeFile(path.join(ws, 'audits', '.staging', 'op1.md'),
      '<!-- code-mentor-audit: {"version":2,"reportId":"mine"} -->\nSTAGED\n', 'utf8');
    await addJournalOperation(ws, {
      id: 'op1', type: 'create', reportId: 'mine', reportPath: 'audits/A.md',
      stagingPath: 'audits/.staging/op1.md',
      contentHash: (await import('node:crypto')).createHash('sha256').update(await readFile(path.join(ws, 'audits/.staging/op1.md'))).digest('hex'),
      record: { ts: '2026-12-27', report_path: 'audits/A.md', report_id: 'mine' },
    });
    const recovery = await withDataLock(ws, async handle => handle.recovery);
    assert.equal(recovery.remaining, 0);
    assert.ok(recovery.issues.some(item => item.action === 'preserved-foreign-final'));
    assert.equal(await readFile(path.join(ws, 'audits', 'A.md'), 'utf8'), manual);
    await assert.rejects(() => stat(path.join(ws, 'audits', '.staging', 'op1.md')));
  } finally {
    await fixture.cleanup();
  }
});

test('S4: committed row without a document copy is a blocking conflict, row is not removed', async () => {
  const fixture = await workspace();
  try {
    const { ws } = fixture;
    const row = {
      kind: 'audit', project: 'Demo', ts: '2026-12-27T22:30:00Z', mentor: null,
      report_path: 'audits/A.md', report_id: 'rid-1',
    };
    await writeScores(ws, [row]);
    await addJournalOperation(ws, {
      id: 'op-missing', type: 'create', reportId: 'rid-1', reportPath: 'audits/A.md',
      stagingPath: 'audits/.staging/op-missing.md', contentHash: 'a'.repeat(64),
      record: { ts: row.ts, report_path: row.report_path, report_id: 'rid-1' },
    });
    const recovery = await withDataLock(ws, async handle => handle.recovery);
    assert.equal(recovery.blocking, true);
    assert.ok(recovery.issues.some(item => item.action === 'missing-both' && item.blocking));
    assert.equal((await readScores(ws)).length, 1);
    const blocked = await saveAuditReport(ws, {
      projectName: 'Demo', projectPath: 'C:/Demo', generatedAt: '2026-12-27T22:31:00Z',
      files: [{ path: 'a.js', hash: 'a'.repeat(64) }], report: 'NEW',
    }).catch(error => error);
    assert.equal(blocked.code, 'recovery-conflict');
    // Corrupted journal keeps its primary bytes and a durable marker; writes stay blocked.
    await writeFile(path.join(ws, 'progress', 'data-journal.json'), '{broken', 'utf8');
    const corrupt = await withDataLock(ws, async handle => handle.recovery);
    assert.equal(corrupt.corrupt, true);
    assert.equal(corrupt.blocking, true);
    const files = await readdir(path.join(ws, 'progress'));
    assert.ok(files.includes('data-journal.json'));
    assert.ok(files.includes('data-journal.corrupt.json'));
    assert.equal(await readFile(path.join(ws, 'progress', 'data-journal.json'), 'utf8'), '{broken');
    // Renaming/replacing the journal alone does not clear the durable block.
    await writeFile(path.join(ws, 'progress', 'data-journal.json'), '{"version":1,"operations":[]}\n', 'utf8');
    const still = await withDataLock(ws, async handle => handle.recovery);
    assert.equal(still.corrupt, true);
    assert.equal(still.blocking, true);
  } finally {
    await fixture.cleanup();
  }
});

test('S4: delete recovery restores an uncommitted document and preserves a new same-name object', async () => {
  const fixture = await workspace();
  try {
    const { ws } = fixture;
    const doc = [
      '# Аудит проекта «Demo»',
      '<!-- code-mentor-audit: ' + JSON.stringify({
        version: 2, reportId: 'rid-old', projectPath: 'C:/Demo',
        auditedAt: '2026-12-27T10:00:00Z', files: [{ path: 'a.js', hash: 'a'.repeat(64) }],
      }) + ' -->',
      '',
      '- Дата: 2026-12-27T10:00:00Z',
      '- Папка проекта: `C:/Demo`',
      '- Файлов передано на проверку: 1',
      '',
      '## Файлы, переданные на проверку',
      '',
      '- `a.js`',
      '',
      '---',
      '',
      'OLD',
      '',
    ].join('\n');
    const row = {
      kind: 'audit', project: 'Demo', ts: '2026-12-27T10:00:00+03:00',
      mentor: 8, mentor_by: 'user', report_path: 'audits/A.md', report_id: 'rid-old',
    };
    await writeScores(ws, [row]);
    await writeFile(path.join(ws, 'audits', 'A.md'), doc, 'utf8');
    await assert.rejects(() => deleteAuditReport(ws, 'audits/A.md', {
      writeScores: async () => { throw new Error('disk full'); },
    }));
    assert.equal(await readFile(path.join(ws, 'audits', 'A.md'), 'utf8'), doc);
    assert.equal((await readScores(ws)).length, 1);
    const journal = JSON.parse(await readFile(path.join(ws, 'progress', 'data-journal.json'), 'utf8'));
    assert.deepEqual(journal.operations, []);
    // Committed delete cleanup recovery must not remove a new same-name document.
    const newDoc = '# Аудит проекта «Demo»\n\nNEW B\n';
    await writeFile(path.join(ws, 'audits', 'A.md'), newDoc, 'utf8');
    await mkdir(path.join(ws, 'audits', '.trash'), { recursive: true });
    await writeFile(path.join(ws, 'audits', '.trash', 'op2-A.md'), doc, 'utf8');
    await addJournalOperation(ws, {
      id: 'op2', type: 'delete', reportPath: 'audits/A.md', trashPath: 'audits/.trash/op2-A.md',
      documentReportId: 'rid-old', documentHash: (await import('node:crypto')).createHash('sha256').update(doc).digest('hex'), record: null,
    });
    // The previous failed transaction still has a linked row. A rowless
    // deletion cannot be trusted until the conflicting row is reconciled.
    const disputed = await recoverPending(ws);
    assert.equal(disputed.blocking, true);
    assert.equal(await readFile(path.join(ws, 'audits', '.trash', 'op2-A.md'), 'utf8'), doc);
    await writeScores(ws, []);
    const recovery = await recoverPending(ws);
    assert.equal(recovery.blocking, false);
    assert.equal(await readFile(path.join(ws, 'audits', 'A.md'), 'utf8'), newDoc);
    await assert.rejects(() => stat(path.join(ws, 'audits', '.trash', 'op2-A.md')));
  } finally {
    await fixture.cleanup();
  }
});

test('S5/S6: legacy list membership is exact, spaces are significant, invalid header is not trusted', async () => {
  const fixture = await workspace();
  try {
    const { ws } = fixture;
    const project = path.join(fixture.root, 'project');
    await mkdir(project, { recursive: true });
    const legacy = [
      '# Аудит проекта «Demo»',
      '',
      '- Дата: 2026-12-27T10:00:00Z',
      '- Папка проекта: `' + project + '`',
      '- Фокус: full',
      '- Файлов передано на проверку: 2',
      '- Режим: только чтение',
      '',
      '## Файлы, переданные на проверку',
      '',
      '- `a.js` (строки 1–2)',
      '- `b.js`',
      '',
      '---',
      '',
      'Body with `## Файлы, переданные на проверку` and a repeated list:',
      '- `c.js`',
    ].join('\n');
    const reportPath = 'audits/2026-12-27-demo-audit.md';
    await writeFile(path.join(ws, reportPath), legacy, 'utf8');
    const first = await syncLegacyCoverage(ws, project);
    assert.equal(first.imported, 2);
    let map = await getProjectCoverage(ws, project);
    assert.deepEqual(Object.keys(map).sort(), ['a.js', 'b.js']);
    // Remove b.js from the list; a previously imported b.js must stop being audited.
    const withoutB = legacy.replace('- `b.js`\n', '- `c.js`\n').replace('на проверку: 2', 'на проверку: 2');
    await writeFile(path.join(ws, reportPath), withoutB, 'utf8');
    const second = await syncLegacyCoverage(ws, project);
    assert.equal(second.pruned, 1);
    map = await getProjectCoverage(ws, project);
    assert.deepEqual(Object.keys(map).sort(), ['a.js', 'c.js']);
    // Wrong counter and wrong heading do not give a trusted status.
    await writeFile(path.join(ws, reportPath), legacy.replace('на проверку: 2', 'на проверку: 1'), 'utf8');
    await syncLegacyCoverage(ws, project);
    map = await getProjectCoverage(ws, project);
    assert.deepEqual(map, {});
    const noHeader = await getProjectCoverageStatus(ws, project);
    assert.equal(noHeader.trusted, true);
    assert.equal(classifyFileCoverage({ hash: 'b'.repeat(64) }, map['b.js']).status, 'new');

    // v2 snapshot preserves leading spaces as part of the exact path.
    const v2 = buildAuditMarkdown({
      projectName: 'Demo', projectPath: project, generatedAt: '2026-12-27T11:00:00Z',
      reportId: 'rid-v2',
      files: [
        { path: ' main.js', hash: 'a'.repeat(64) },
        { path: 'main.js', hash: 'b'.repeat(64) },
      ],
      report: 'ok',
    });
    await writeFile(path.join(ws, 'audits', '2026-12-27-demo-audit-2.md'), v2, 'utf8');
    await syncLegacyCoverage(ws, project);
    map = await getProjectCoverage(ws, project);
    assert.ok(map[' main.js']);
    assert.ok(map['main.js']);
    assert.equal(map[' main.js'].audits[0].reportId, 'rid-v2');
    assert.equal(map['main.js'].audits[0].reportId, 'rid-v2');
  } finally {
    await fixture.cleanup();
  }
});

test('S6: corrupted multi-project map is backed up and rebuilt for all projects', async () => {
  const fixture = await workspace();
  try {
    const { ws } = fixture;
    const demo = path.join(fixture.root, 'demo');
    const beta = path.join(fixture.root, 'beta');
    await mkdir(demo); await mkdir(beta);
    const md = (project, id, file) => buildAuditMarkdown({
      projectName: path.basename(project), projectPath: project, generatedAt: '2026-12-27T10:00:00Z',
      reportId: id, files: [{ path: file, hash: 'c'.repeat(64) }], report: 'ok',
    });
    await writeFile(path.join(ws, 'audits', '2026-12-27-demo-audit.md'), md(demo, 'id-demo', 'demo.js'), 'utf8');
    await writeFile(path.join(ws, 'audits', '2026-12-27-beta-audit.md'), md(beta, 'id-beta', 'beta.js'), 'utf8');
    await writeFile(path.join(ws, 'progress', 'audit-coverage.json'), '{broken json', 'utf8');
    const status = await getProjectCoverageStatus(ws, demo);
    assert.equal(status.recovered, true);
    assert.equal(status.corrupt, true);
    assert.equal(status.trusted, true);
    assert.ok(status.files['demo.js']);
    const raw = JSON.parse(await readFile(path.join(ws, 'progress', 'audit-coverage.json'), 'utf8'));
    const betaKey = Object.keys(raw.projects).find(key => key.toLowerCase().includes('beta'));
    assert.ok(betaKey, 'other project events must not be lost during recovery');
    assert.ok(raw.projects[betaKey].files['beta.js']);
    const backups = (await readdir(path.join(ws, 'progress'))).filter(name => name.startsWith('audit-coverage.json.corrupt.'));
    assert.equal(backups.length, 1);
    assert.equal(await readFile(path.join(ws, 'progress', backups[0]), 'utf8'), '{broken json');

    // Unavailable audits directory never returns a trusted map.
    await rm(path.join(ws, 'audits'), { recursive: true, force: true });
    await writeFile(path.join(ws, 'audits'), 'not a directory', 'utf8');
    const unavailable = await getProjectCoverageStatus(ws, demo);
    assert.equal(unavailable.unavailable, true);
    assert.equal(unavailable.trusted, false);
    assert.deepEqual(unavailable.files, {});
  } finally {
    await fixture.cleanup();
  }
});

test('S6: concurrent coverage sync is serialized with another project write', async () => {
  const fixture = await workspace();
  const realReaddir = fsPromises.readdir;
  try {
    const { ws } = fixture;
    const beta = path.join(fixture.root, 'beta');
    const demo = path.join(fixture.root, 'demo');
    await mkdir(beta); await mkdir(demo);
    const betaDoc = buildAuditMarkdown({
      projectName: 'Beta', projectPath: beta, generatedAt: '2026-12-27T09:00:00Z',
      reportId: 'rid-beta', files: [{ path: 'beta.js', hash: 'd'.repeat(64) }], report: 'ok',
    });
    await writeFile(path.join(ws, 'audits', '2026-12-27-beta-audit.md'), betaDoc, 'utf8');
    const gate = Promise.withResolvers();
    const entered = Promise.withResolvers();
    let paused = false;
    fsPromises.readdir = async (...args) => {
      const result = await realReaddir(...args);
      if (!paused && String(args[0]).endsWith('audits')) {
        paused = true;
        entered.resolve();
        await gate.promise;
      }
      return result;
    };
    syncBuiltinESMExports();
    const sync = syncLegacyCoverage(ws, beta);
    await entered.promise;
    let demoWritten = false;
    const save = saveAuditReport(ws, {
      projectName: 'Demo', projectPath: demo, generatedAt: '2026-12-27T10:00:00Z',
      files: [{ path: 'demo.js', hash: 'e'.repeat(64) }], report: 'demo text',
    }).then(async saved => {
      await recordAuditCoverage(ws, {
        projectPath: demo, reportPath: saved.reportPath, reportId: saved.reportId,
        auditedAt: saved.ts, files: [{ path: 'demo.js', hash: 'e'.repeat(64) }],
      });
      demoWritten = true;
      return saved;
    });
    await new Promise(resolve => setTimeout(resolve, 250));
    assert.equal(demoWritten, false, 'Demo write must wait for the coverage lock holder');
    gate.resolve();
    await sync;
    const saved = await save;
    fsPromises.readdir = realReaddir;
    syncBuiltinESMExports();
    assert.ok(saved.reportPath);
    const demoMap = await getProjectCoverage(ws, demo);
    assert.ok(demoMap['demo.js'], 'Demo coverage event must survive Beta sync');
    const betaMap = await getProjectCoverage(ws, beta);
    assert.ok(betaMap['beta.js']);
  } finally {
    fsPromises.readdir = realReaddir;
    syncBuiltinESMExports();
    await fixture.cleanup();
  }
});

test('S6/S5: removing one report falls back to the older hash and last removal makes file new', async () => {
  const fixture = await workspace();
  try {
    const { ws } = fixture;
    const project = path.join(fixture.root, 'demo');
    await mkdir(project);
    const R1 = 'audits/2026-12-27-demo-audit.md';
    const R2 = 'audits/2026-12-28-demo-audit.md';
    const H1 = '1'.repeat(64);
    const H2 = '2'.repeat(64);
    await writeFile(path.join(ws, R1), buildAuditMarkdown({
      projectName: 'Demo', projectPath: project, generatedAt: '2026-12-27T10:00:00Z',
      reportId: 'r1', files: [{ path: 'a.js', hash: H1 }], report: 'one',
    }), 'utf8');
    await writeFile(path.join(ws, R2), buildAuditMarkdown({
      projectName: 'Demo', projectPath: project, generatedAt: '2026-12-28T10:00:00Z',
      reportId: 'r2', files: [{ path: 'a.js', hash: H2 }], report: 'two',
    }), 'utf8');
    await syncLegacyCoverage(ws, project);
    let events = (await getProjectCoverage(ws, project))['a.js'].audits;
    assert.equal(events.length, 2);
    assert.equal(classifyFileCoverage({ hash: H2 }, events).status, 'audited');
    await removeReportCoverage(ws, R2, 'r2');
    await rm(path.join(ws, R2));
    events = (await getProjectCoverage(ws, project))['a.js'].audits;
    assert.equal(events.length, 1);
    assert.equal(classifyFileCoverage({ hash: H1 }, events).status, 'audited');
    assert.equal(classifyFileCoverage({ hash: H1 }, events).reportId, 'r1');
    await removeReportCoverage(ws, R1, 'r1');
    await rm(path.join(ws, R1));
    assert.equal((await getProjectCoverage(ws, project))['a.js'], undefined);
    // Seed a valid old event before replacing its document.
    await writeFile(path.join(ws, R1), buildAuditMarkdown({
      projectName: 'Demo', projectPath: project, generatedAt: '2026-12-27T10:00:00Z',
      reportId: 'old', files: [{ path: 'a.js', hash: H1 }], report: 'old',
    }), 'utf8');
    await recordAuditCoverage(ws, {
      projectPath: project, reportPath: R1, reportId: 'old', auditedAt: '2026-12-27T10:00:00Z',
      files: [{ path: 'a.js', hash: H1 }],
    });
    await writeFile(path.join(ws, R1), buildAuditMarkdown({
      projectName: 'Demo', projectPath: project, generatedAt: '2026-12-29T10:00:00Z',
      reportId: 'new', files: [{ path: 'a.js', hash: H2 }], report: 'new',
    }), 'utf8');
    await syncLegacyCoverage(ws, project);
    events = (await getProjectCoverage(ws, project))['a.js'].audits;
    assert.equal(events.length, 1);
    assert.equal(events[0].reportId, 'new');
  } finally {
    await fixture.cleanup();
  }
});

test('S13: saved report snapshot matches reopened metadata and preserves ranges', async () => {
  const fixture = await workspace();
  try {
    const { ws } = fixture;
    const files = Array.from({ length: 101 }, (_, index) => ({ path: `src/file-${String(index).padStart(3, '0')}.js`, hash: String(index).padStart(64, '0') }));
    const coverage = [
      { path: files[0].path, startLine: 1, endLine: 10 },
      { path: files[0].path, startLine: 20, endLine: 30 },
      { path: files[1].path, startLine: 1, endLine: 5 },
    ];
    const saved = await saveAuditReport(ws, {
      projectName: 'Demo', projectPath: 'C:/Demo', generatedAt: '2026-12-27T22:30:00Z',
      files, coverage, report: 'Короткий вердикт: всё ок.\n\n## Находки\n- нет',
    });
    assert.equal(saved.documentReady, true);
    assert.equal(saved.snapshot.fileCount, 101);
    assert.deepEqual(saved.snapshot.files.find(item => item.path === files[0].path).ranges, ['1–10', '20–30']);
    const reopened = await readAuditReport(ws, saved.reportPath);
    assert.deepEqual(reopened.snapshot, saved.snapshot);
    assert.equal(reopened.snapshot.project, 'Demo');
    assert.equal(reopened.snapshot.generatedAt, '2026-12-27T22:30:00Z');
    assert.match(reopened.text, /Короткий вердикт/);
    assert.equal((await listAuditReports(ws))[0].fileCount, 101);
    assert.equal(parseReportSnapshot(reopened.text, saved.reportPath).fileCount, 101);
  } finally {
    await fixture.cleanup();
  }
});
