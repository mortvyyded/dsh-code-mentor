import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fsPromises from 'node:fs/promises';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { saveAuditReport, parseReportSnapshot, rebuildDashboard } from '../lib/reports.js';
import {
  deleteAuditReport,
  listAuditReports,
  rateAuditReport,
  readAuditReport,
  readScores,
  retryDataCleanup,
} from '../lib/history.js';
import {
  addJournalOperation,
  recoverPending,
  updateJournalOperation,
} from '../lib/data-journal.js';
import { recordAuditCoverage } from '../lib/coverage.js';
import { withDataLock } from '../lib/locking.js';

const execFileAsync = promisify(execFile);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const P = path.resolve(HERE, '..');

function sha256(value) {
  return createHash('sha256').update(String(value), 'utf8').digest('hex');
}

async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

async function withWorkspace(fn) {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-031-recovery-'));
  const ws = path.join(root, 'workspace');
  try {
    await mkdir(path.join(ws, 'progress'), { recursive: true });
    await mkdir(path.join(ws, 'audits'), { recursive: true });
    await fn(ws, root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function auditInput(extra = {}) {
  return {
    projectName: 'Demo',
    projectPath: 'C:/Demo',
    generatedAt: '2026-12-27T22:30:00Z',
    files: [{ path: 'main.js', hash: 'a'.repeat(64) }],
    report: 'ORIGINAL_A',
    ...extra,
  };
}

async function readRows(ws) {
  return (await readScores(ws)).entries.map(entry => entry.value);
}

async function journalOperations(ws) {
  return JSON.parse(await readFile(path.join(ws, 'progress', 'data-journal.json'), 'utf8')).operations;
}

test('D10: same reportId foreign document is never overwritten by publish; both copies survive recovery', async () => {
  await withWorkspace(async (ws) => {
    let foreign = '';
    const result = await saveAuditReport(ws, auditInput(), {
      beforePublish: async ({ finalPath, reportId }) => {
        foreign = `<!-- code-mentor-audit: ${JSON.stringify({ version: 2, reportId, auditedAt: 'T-B', files: [] })} -->\n# Foreign B\n`;
        await writeFile(finalPath, foreign, { encoding: 'utf8', flag: 'wx' });
      },
    });
    assert.equal(result.warning, 'conflict-final');
    assert.equal(result.documentReady, false);
    const finalBytes = await readFile(path.join(ws, result.reportPath), 'utf8');
    assert.equal(finalBytes, foreign);
    const stagingDir = path.join(ws, 'audits', '.staging');
    const stagingFiles = await readdir(stagingDir);
    assert.equal(stagingFiles.length, 1);
    const stagingBytes = await readFile(path.join(stagingDir, stagingFiles[0]), 'utf8');
    assert.match(stagingBytes, /ORIGINAL_A/);
    assert.equal((await readRows(ws)).length, 1);
    const ops = await journalOperations(ws);
    assert.equal(ops.length, 1);
    assert.equal(ops[0].contentHash, sha256(stagingBytes));

    const first = await withDataLock(ws, async handle => handle.recovery);
    assert.equal(first.blocking, true);
    assert.equal(first.remaining, 1);
    assert.ok(first.issues.some(item => item.action === 'conflict-final' && item.blocking));
    const second = await withDataLock(ws, async handle => handle.recovery);
    assert.equal(second.remaining, 1);
    assert.equal(await exists(path.join(stagingDir, stagingFiles[0])), true);
    assert.equal(await readFile(path.join(ws, result.reportPath), 'utf8'), foreign);
    assert.equal((await readRows(ws)).length, 1);
    const blockedSave = await saveAuditReport(ws, auditInput({ report: 'SECOND' })).catch(error => error);
    assert.equal(blockedSave.code, 'recovery-conflict');

    // Safe resolution on the copy: move B away, then recovery publishes A once.
    const kept = path.join(ws, 'resolved-B.txt');
    await writeFile(kept, foreign, 'utf8');
    await unlink(path.join(ws, result.reportPath));
    const recovered = await recoverPending(ws);
    assert.equal(recovered.recovered, 1);
    assert.equal(recovered.remaining, 0);
    assert.equal(recovered.blocking, false);
    const finalA = await readFile(path.join(ws, result.reportPath), 'utf8');
    assert.match(finalA, /ORIGINAL_A/);
    assert.equal(await readFile(kept, 'utf8'), foreign);
    assert.deepEqual(await readdir(stagingDir), []);
    assert.equal((await readRows(ws)).length, 1);
    const again = await recoverPending(ws);
    assert.equal(again.recovered, 0);
    assert.equal((await readRows(ws)).length, 1);
    assert.equal(await readFile(path.join(ws, result.reportPath), 'utf8'), finalA);

    // First read in a fresh process sees the recovered document and one linked row.
    const historyUrl = pathToFileURL(path.join(P, 'lib', 'history.js')).href;
    const script = `import { readAuditReport } from ${JSON.stringify(historyUrl)};
      const r = await readAuditReport(${JSON.stringify(ws)}, ${JSON.stringify(result.reportPath)});
      console.log(JSON.stringify({ linkStatus: r.linkStatus, reportId: r.snapshot.reportId, version: r.version }));`;
    const child = await execFileAsync(process.execPath, ['--input-type=module', '-e', script], { cwd: P });
    const childResult = JSON.parse(child.stdout.trim());
    assert.equal(childResult.linkStatus, 'linked');
    assert.equal(childResult.reportId, result.reportId);
    assert.ok(childResult.version);
  });
});

test('D10: EACCES and unsupported publish mechanisms fail safely without replacing anything', async () => {
  await withWorkspace(async (ws) => {
    const realLink = fsPromises.link;
    fsPromises.link = async () => {
      throw Object.assign(new Error('not supported'), { code: 'EPERM' });
    };
    syncBuiltinESMExports();
    let result;
    let blocked;
    try {
      result = await saveAuditReport(ws, auditInput({ report: 'UNSUPPORTED_TEST' }));
      blocked = await withDataLock(ws, async handle => handle.recovery);
    } finally {
      fsPromises.link = realLink;
      syncBuiltinESMExports();
    }
    assert.equal(result.warning, 'publish-unsupported');
    assert.equal(result.documentReady, false);
    assert.equal(await exists(path.join(ws, result.reportPath)), false);
    const stagingFiles = await readdir(path.join(ws, 'audits', '.staging'));
    assert.equal(stagingFiles.length, 1);
    assert.match(await readFile(path.join(ws, 'audits', '.staging', stagingFiles[0]), 'utf8'), /UNSUPPORTED_TEST/);
    assert.equal((await readRows(ws)).length, 1);
    assert.equal(blocked.blocking, true);
    assert.ok(blocked.issues.some(item => item.action === 'publish-unsupported' && item.blocking));
    const recovered = await recoverPending(ws);
    assert.equal(recovered.recovered, 1);
    assert.equal(recovered.remaining, 0);
    assert.match(await readFile(path.join(ws, result.reportPath), 'utf8'), /UNSUPPORTED_TEST/);
    assert.equal((await readRows(ws)).length, 1);
  });
  await withWorkspace(async (ws) => {
    let foreign = '';
    const result = await saveAuditReport(ws, auditInput({ report: 'EACCES_TEST' }), {
      beforePublish: async ({ finalPath, reportId }) => {
        foreign = `<!-- code-mentor-audit: ${JSON.stringify({ version: 2, reportId, auditedAt: 'T-B', files: [] })} -->\n# B with same marker\n`;
        await writeFile(finalPath, foreign, 'utf8');
        throw Object.assign(new Error('busy'), { code: 'EACCES' });
      },
    });
    assert.equal(result.documentReady, false);
    assert.equal(await readFile(path.join(ws, result.reportPath), 'utf8'), foreign);
    const stagingFiles = await readdir(path.join(ws, 'audits', '.staging'));
    assert.equal(stagingFiles.length, 1);
    assert.match(await readFile(path.join(ws, 'audits', '.staging', stagingFiles[0]), 'utf8'), /EACCES_TEST/);
    assert.equal((await readRows(ws)).length, 1);
    const recovery = await withDataLock(ws, async handle => handle.recovery);
    assert.equal(recovery.blocking, true);
    assert.equal(recovery.remaining, 1);
  });
});

test('D11: failed score write keeps A in trash and a same-name B at the original path', async () => {
  await withWorkspace(async (ws) => {
    const saved = await saveAuditReport(ws, auditInput({ report: 'DELETE_ROLLBACK_A' }));
    const reportPath = saved.reportPath;
    const absolute = path.join(ws, reportPath);
    const original = await readFile(absolute, 'utf8');
    const reportId = parseReportSnapshot(original).reportId;
    const foreign = `<!-- code-mentor-audit: ${JSON.stringify({ version: 2, reportId, auditedAt: 'T-B', files: [] })} -->\n# Manual B replacing A\n`;
    const failure = await deleteAuditReport(ws, reportPath, {
      writeScores: async () => {
        await writeFile(absolute, foreign, 'utf8');
        throw Object.assign(new Error('busy'), { code: 'EACCES' });
      },
    }).catch(error => error);
    assert.equal(failure.code, 'EACCES');
    assert.equal(await readFile(absolute, 'utf8'), foreign);
    const trashDir = path.join(ws, 'audits', '.trash');
    const trashFiles = await readdir(trashDir);
    assert.equal(trashFiles.length, 1);
    assert.equal(await readFile(path.join(trashDir, trashFiles[0]), 'utf8'), original);
    assert.equal((await readRows(ws)).length, 1);
    const ops = await journalOperations(ws);
    assert.equal(ops.length, 1);
    assert.equal(ops[0].documentHash, sha256(original));
    const first = await withDataLock(ws, async handle => handle.recovery);
    assert.equal(first.blocking, true);
    assert.ok(first.issues.some(item => item.action === 'conflict-final' && item.blocking));
    const second = await withDataLock(ws, async handle => handle.recovery);
    assert.equal(second.blocking, true);
    assert.equal(await readFile(absolute, 'utf8'), foreign);
    assert.equal((await readRows(ws)).length, 1);
    // Resolve by moving B away; recovery restores A into the free name once.
    await writeFile(path.join(ws, 'resolved-B.txt'), foreign, 'utf8');
    await unlink(absolute);
    const recovered = await recoverPending(ws);
    assert.equal(recovered.recovered, 1);
    assert.equal(recovered.remaining, 0);
    assert.equal(await readFile(absolute, 'utf8'), original);
    assert.deepEqual(await readdir(trashDir), []);
    assert.equal((await readRows(ws)).length, 1);
    const again = await recoverPending(ws);
    assert.equal(again.recovered, 0);
    assert.equal(await readFile(absolute, 'utf8'), original);
  });
});

test('D11: delete cleanup failure and journal unlink failure stay visible and are retryable', async () => {
  await withWorkspace(async (ws) => {
    const saved = await saveAuditReport(ws, auditInput({ report: 'CLEANUP_TRASH_FAIL' }));
    const reportPath = saved.reportPath;
    const realUnlink = fsPromises.unlink;
    fsPromises.unlink = async (target) => {
      if (String(target).includes(`${path.sep}.trash${path.sep}`)) {
        throw Object.assign(new Error('busy'), { code: 'EACCES' });
      }
      return realUnlink(target);
    };
    syncBuiltinESMExports();
    let result;
    try {
      result = await deleteAuditReport(ws, reportPath);
    } finally {
      fsPromises.unlink = realUnlink;
      syncBuiltinESMExports();
    }
    assert.ok(result.warnings.includes('cleanup-pending'));
    assert.equal((await readRows(ws)).length, 0);
    assert.equal(await exists(path.join(ws, reportPath)), false);
    assert.equal((await journalOperations(ws)).length, 1);
    assert.equal((await readdir(path.join(ws, 'audits', '.trash'))).length, 1);
    const retried = await retryDataCleanup(ws);
    assert.equal(retried.ok, true);
    assert.deepEqual(await readdir(path.join(ws, 'audits', '.trash')), []);
    assert.equal((await journalOperations(ws)).length, 0);
  });
  await withWorkspace(async (ws) => {
    const saved = await saveAuditReport(ws, auditInput({ report: 'CLEANUP_JOURNAL_FAIL' }));
    const reportPath = saved.reportPath;
    const realRename = fsPromises.rename;
    let journalRenames = 0;
    fsPromises.rename = async (from, to) => {
      if (String(to).endsWith(`${path.sep}data-journal.json`)) {
        journalRenames += 1;
        if (journalRenames >= 2) throw Object.assign(new Error('busy'), { code: 'EACCES' });
      }
      return realRename(from, to);
    };
    syncBuiltinESMExports();
    let result;
    try {
      result = await deleteAuditReport(ws, reportPath);
    } finally {
      fsPromises.rename = realRename;
      syncBuiltinESMExports();
    }
    assert.ok(result.warnings.includes('cleanup-pending'));
    assert.equal((await readRows(ws)).length, 0);
    assert.equal((await journalOperations(ws)).length, 1);
    const retried = await retryDataCleanup(ws);
    assert.equal(retried.ok, true);
    assert.equal((await journalOperations(ws)).length, 0);
    assert.equal(await exists(path.join(ws, reportPath)), false);
  });
});

test('D11: legacy document without ID is restored only when the journal proves ownership by content hash', async () => {
  await withWorkspace(async (ws) => {
    const reportPath = 'audits/legacy.md';
    const trashPath = 'audits/.trash/op-legacy-legacy.md';
    const doc = '# Аудит проекта «Demo»\n\nLEGACY_TEXT\n';
    const lineText = JSON.stringify({ ts: '2026-12-27T10:00:00Z', kind: 'audit', mentor: 7, notes: 'Оценка отчёта: audits/legacy.md' });
    await mkdir(path.join(ws, 'audits', '.trash'), { recursive: true });
    await writeFile(path.join(ws, trashPath), doc, 'utf8');
    await writeFile(path.join(ws, 'progress', 'scores.jsonl'), `${lineText}\n`, 'utf8');
    await addJournalOperation(ws, {
      id: 'op-legacy', type: 'delete', reportPath, trashPath,
      record: { ts: '2026-12-27T10:00:00Z', lineText },
    });
    const blocked = await recoverPending(ws);
    assert.equal(blocked.blocking, true);
    assert.ok(blocked.issues.some(item => item.action === 'conflict-trash' && item.blocking));
    assert.equal(await readFile(path.join(ws, trashPath), 'utf8'), doc);
    assert.equal(await exists(path.join(ws, reportPath)), false);
    assert.equal(await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8'), `${lineText}\n`);

    await updateJournalOperation(ws, 'op-legacy', { documentHash: sha256(doc) });
    const restored = await recoverPending(ws);
    assert.equal(restored.recovered, 1);
    assert.equal(restored.remaining, 0);
    assert.equal(await readFile(path.join(ws, reportPath), 'utf8'), doc);
    assert.equal(await exists(path.join(ws, trashPath)), false);
    assert.equal(await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8'), `${lineText}\n`);
  });
});

test('D12: every invalid journal shape preserves bytes, blocks writes, and survives marker/restart', async () => {
  const variants = [
    ['{', 'json-parse'],
    ['{"version":2,"operations":[]}', 'journal-version'],
    ['{"version":1,"operations":{}}', 'operations-type'],
    ['{"version":1,"operations":[{"id":"x","type":"unknown","reportPath":"audits/A.md"}]}', 'operation-type'],
    ['{"version":1,"operations":[{"id":"x","type":"create","reportPath":"audits/A.md"}]}', 'operation-staging-path'],
    ['{"version":1,"operations":[{"id":"x","type":"delete","reportPath":"audits/A.md"}]}', 'operation-trash-path'],
    ['{"version":1,"operations":[{"id":"","type":"create","reportPath":"audits/A.md","stagingPath":"a"}]}', 'operation-id'],
  ];
  for (const [raw, reason] of variants) {
    await withWorkspace(async (ws) => {
      const reportPath = 'audits/2026-12-27-demo-audit.md';
      const doc = '# Аудит проекта «Demo»\n\n- Дата: 2026-12-27T10:00:00Z\n- Файлов передано на проверку: 0\n\nBODY\n';
      await writeFile(path.join(ws, reportPath), doc, 'utf8');
      await writeFile(path.join(ws, 'progress', 'scores.jsonl'),
        `${JSON.stringify({ ts: '2026-12-27T10:00:00Z', kind: 'audit', project: 'Demo', mentor: 7, notes: 'Оценка отчёта: audits/2026-12-27-demo-audit.md' })}\n`,
        'utf8');
      await writeFile(path.join(ws, 'progress', 'data-journal.json'), raw, 'utf8');
      await writeFile(path.join(ws, 'dashboard.html'), 'SENTINEL_HTML', 'utf8');
      const recovery = await withDataLock(ws, async handle => handle.recovery);
      assert.equal(recovery.corrupt, true, reason);
      assert.equal(recovery.blocking, true, reason);
      const corruptIssue = recovery.issues.find(item => item.action === 'journal-corrupt-preserved');
      assert.ok(corruptIssue && corruptIssue.blocking, reason);
      assert.equal(await readFile(path.join(ws, 'progress', 'data-journal.json'), 'utf8'), raw, reason);
      const marker = JSON.parse(await readFile(path.join(ws, 'progress', 'data-journal.corrupt.json'), 'utf8'));
      assert.equal(marker.reason, reason);
      assert.equal(marker.journalSha256, sha256(raw));
      assert.equal(marker.journalSize, Buffer.byteLength(raw, 'utf8'));

      // Safe reads still work and report the stored document unchanged.
      const read = await readAuditReport(ws, reportPath);
      assert.equal(read.text, doc);
      assert.equal((await listAuditReports(ws)).length, 1);

      // Every dependent write is refused before mutating anything.
      const saved = await saveAuditReport(ws, auditInput()).catch(error => error);
      assert.equal(saved.code, 'recovery-conflict');
      const rated = await rateAuditReport(ws, reportPath, 9).catch(error => error);
      assert.equal(rated.code, 'recovery-conflict');
      const deleted = await deleteAuditReport(ws, reportPath).catch(error => error);
      assert.equal(deleted.code, 'recovery-conflict');
      const covered = await recordAuditCoverage(ws, {
        projectPath: 'C:/Demo', reportPath, reportId: '', files: [{ path: 'a.js', hash: 'a'.repeat(64) }],
      }).catch(error => error);
      assert.equal(covered.code, 'recovery-conflict');
      const dashboard = await rebuildDashboard(ws);
      assert.equal(dashboard.ok, false);
      assert.equal(await readFile(path.join(ws, 'dashboard.html'), 'utf8'), 'SENTINEL_HTML');
      assert.equal(await readFile(path.join(ws, reportPath), 'utf8'), doc);
      assert.equal((await readRows(ws)).length, 1);
      assert.equal((await readRows(ws))[0].mentor, 7);
    });
  }
});

test('D12: durable marker survives restart and a replaced journal; explicit cleanup on a copy restores writes', async () => {
  await withWorkspace(async (ws) => {
    await writeFile(path.join(ws, 'progress', 'data-journal.json'), '{"bad":', 'utf8');
    const first = await withDataLock(ws, async handle => handle.recovery);
    assert.equal(first.corrupt, true);
    const historyUrl = pathToFileURL(path.join(P, 'lib', 'data-journal.js')).href;
    const lockUrl = pathToFileURL(path.join(P, 'lib', 'locking.js')).href;
    const script = `import { withDataLock } from ${JSON.stringify(lockUrl)};
      const r = await withDataLock(${JSON.stringify(ws)}, async handle => handle.recovery);
      console.log(JSON.stringify({ corrupt: r.corrupt, blocking: r.blocking }));`;
    const child = await execFileAsync(process.execPath, ['--input-type=module', '-e', script], { cwd: P });
    assert.deepEqual(JSON.parse(child.stdout.trim()), { corrupt: true, blocking: true });

    // Renaming/replacing the journal does not clear the durable block.
    await writeFile(path.join(ws, 'progress', 'data-journal.json'), '{"version":1,"operations":[]}\n', 'utf8');
    const still = await saveAuditReport(ws, auditInput()).catch(error => error);
    assert.equal(still.code, 'recovery-conflict');
    const second = await withDataLock(ws, async handle => handle.recovery);
    assert.equal(second.corrupt, true);
    assert.equal(second.blocking, true);

    // Operator procedure on a copy: keep the corrupt bytes, reconcile, remove only the marker.
    await writeFile(path.join(ws, 'progress', 'data-journal.json.corrupt.backup.json'),
      '{"bad":', 'utf8');
    await unlink(path.join(ws, 'progress', 'data-journal.corrupt.json'));
    const saved = await saveAuditReport(ws, auditInput({ report: 'AFTER_RECONCILE' }));
    assert.equal(saved.documentReady, true);
    assert.equal((await readRows(ws)).length, 1);
  });
});

test('E09 early protection: malformed stored evidence is hidden as a whole; old Markdown has no invented evidence', async () => {
  await withWorkspace(async (ws) => {
    const saved = await saveAuditReport(ws, auditInput({
      report: 'EVIDENCE_TEST',
      evidence: {
        schemaVersion: 1,
        items: [null],
        counts: { verified_code: 0, reproduced: 0, needs_check: 0, missing_context: 0, refuted: 0, invalid_evidence: 0 },
        coverage: { plannedFiles: 0, sentFiles: 0, processedFiles: null, totalSections: 0, sentSections: 0, processedSections: null, complete: false },
        verification: { mode: 'programmatic', status: 'not-run', attempts: 0, groups: 0, processed: 0, remaining: 0, elapsedMs: 0, inputChars: 0, tokens: null },
        uniqueCandidates: 1, duplicates: 0, totalCandidates: 1, severeHypotheses: 0, verifiedSevere: 0,
        parseErrors: [], modelReportPresent: true,
      },
    }));
    // Malformed evidence is already rejected when the save response parses the marker.
    assert.equal(saved.snapshot.evidence, undefined);
    assert.equal(saved.snapshot.evidenceInvalid, true);
    const reopened = await readAuditReport(ws, saved.reportPath);
    assert.equal(reopened.evidence, undefined);
    assert.equal(reopened.evidenceInvalid, true);
    assert.equal(reopened.text.includes('EVIDENCE_TEST'), true);
    // Old Markdown without a marker stays a normal case.
    const oldPath = 'audits/old-manual.md';
    const oldText = '# Аудит проекта «Demo»\n\n- Дата: 2026-12-27\n\n## Итог\nОбычный текст.\n';
    await writeFile(path.join(ws, oldPath), oldText, 'utf8');
    const old = await readAuditReport(ws, oldPath);
    assert.equal(old.evidence, undefined);
    assert.equal(old.evidenceInvalid, undefined);
    assert.equal(old.snapshot.fileCount, 0);
  });
});
