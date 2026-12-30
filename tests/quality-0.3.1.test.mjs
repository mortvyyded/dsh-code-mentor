import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildAuditQuality, buildLaunchProvenance, scoreValue } from '../lib/authorship.js';
import { saveAuditReport } from '../lib/reports.js';
import {
  clarifyAuditReport,
  listAuditReports,
  rateAuditReport,
  readAuditReport,
  readScores,
} from '../lib/history.js';

async function withWorkspace(fn) {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-031-quality-'));
  const ws = path.join(root, 'workspace');
  try {
    await mkdir(path.join(ws, 'progress'), { recursive: true });
    await mkdir(path.join(ws, 'audits'), { recursive: true });
    await fn(ws);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function auditInput(extra = {}) {
  return {
    projectName: 'Demo', projectPath: 'C:/Demo', generatedAt: '2026-12-28T10:00:00Z',
    files: [{ path: 'main.js', hash: 'a'.repeat(64) }], report: 'BODY',
    ...extra,
  };
}

async function versionOf(ws, reportPath) {
  return (await readAuditReport(ws, reportPath)).version;
}

async function rows(ws) {
  return (await readScores(ws)).entries.map(entry => entry.value);
}

test('D03: self rating 8 is preserved through human 5, conflict clarification rejects, replacement 5→0 keeps self', async () => {
  await withWorkspace(async (ws) => {
    const saved = await saveAuditReport(ws, auditInput());
    const p = saved.reportPath;
    await rateAuditReport(ws, p, 8, { ratingSource: 'self', requireVersion: true, version: await versionOf(ws, p) });
    await rateAuditReport(ws, p, 5, { ratingSource: 'human', requireVersion: true, version: await versionOf(ws, p) });
    let row = (await rows(ws))[0];
    assert.equal(row.mentor, 5);
    assert.equal(row.self_score, 8);
    assert.equal(row.rating_source, 'human');
    const before = await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8');
    const version = await versionOf(ws, p);
    const rejected = await clarifyAuditReport(ws, p, { ratingSource: 'self' }, { requireVersion: true, version }).catch(error => error);
    assert.equal(rejected.code, 'self-score-conflict');
    assert.equal(rejected.field, 'rating_source');
    assert.equal(await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8'), before);
    assert.equal(await versionOf(ws, p), version);
    assert.equal((await rows(ws)).length, 1);

    const zeroed = await rateAuditReport(ws, p, 0, {
      ratingSource: 'human', requireVersion: true, version: await versionOf(ws, p),
    });
    assert.equal(zeroed.mentor, 0);
    assert.equal(zeroed.selfScore, 8);
    row = (await rows(ws))[0];
    assert.equal(row.mentor, 0);
    assert.equal(row.self_score, 8);
    const listed = (await listAuditReports(ws))[0];
    assert.equal(listed.ordinaryScore, 0);
    assert.equal(listed.selfScore, 8);
  });
  await withWorkspace(async (ws) => {
    const saved = await saveAuditReport(ws, auditInput());
    const p = saved.reportPath;
    await rateAuditReport(ws, p, 6, { ratingSource: 'human', requireVersion: true, version: await versionOf(ws, p) });
    const clarified = await clarifyAuditReport(ws, p, { ratingSource: 'user_entered' }, {
      requireVersion: true, version: await versionOf(ws, p),
    });
    assert.equal(clarified.ratingSource, 'user_entered');
    assert.equal((await rows(ws)).length, 1);
    assert.equal((await rows(ws))[0].mentor, 6);
  });
});

test('D04: proxy/deepseek-fake stays unknown; known provider is positive; known fields are not overwritten or cleared', async () => {
  const proxied = buildLaunchProvenance({ provider: 'proxy', model: 'deepseek-fake' }, '0.3.1');
  assert.equal(proxied.executor, 'unknown');
  assert.equal(proxied.executor_source, 'unknown');
  assert.equal(proxied.provider, 'proxy');
  assert.equal(proxied.model, 'deepseek-fake');
  const known = buildLaunchProvenance({ provider: 'deepseek', model: 'deepseek-chat' }, '0.3.1');
  assert.equal(known.executor, 'deepseek');
  assert.equal(known.executor_source, 'runtime');
  const knownAnthropic = buildLaunchProvenance({ provider: 'anthropic', model: 'claude-x' }, '0.3.1');
  assert.equal(knownAnthropic.executor, 'claude');
  const unknownModel = buildLaunchProvenance({ provider: 'proxy', model: 'deepseek' }, '0.3.1');
  assert.equal(unknownModel.executor, 'unknown');

  await withWorkspace(async (ws) => {
    const saved = await saveAuditReport(ws, auditInput({ provenance: proxied }));
    const read = await readAuditReport(ws, saved.reportPath);
    assert.equal(read.audit.executor, 'unknown');
    assert.equal(read.audit.executorSource, 'unknown');
    assert.equal(read.audit.provider, 'proxy');
    assert.equal(read.audit.model, 'deepseek-fake');
    const filled = await clarifyAuditReport(ws, saved.reportPath, { executor: 'codex' });
    assert.equal(filled.executor, 'codex');
    assert.equal(filled.executorSource, 'manual');
    const before = await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8');
    const conflict = await clarifyAuditReport(ws, saved.reportPath, { executor: 'claude' }).catch(error => error);
    assert.equal(conflict.code, 'provenance-conflict');
    const badExecutor = await clarifyAuditReport(ws, saved.reportPath, { executor: 'bad/path' }).catch(error => error);
    assert.equal(badExecutor.code, 'invalid-meta');
    const conflictProvider = await clarifyAuditReport(ws, saved.reportPath, { provider: 'other-provider' }).catch(error => error);
    assert.equal(conflictProvider.code, 'provenance-conflict');
    const badModel = await clarifyAuditReport(ws, saved.reportPath, { model: 'bad path' }).catch(error => error);
    assert.equal(badModel.code, 'invalid-meta');
    assert.equal(await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8'), before);
  });
  await withWorkspace(async (ws) => {
    const saved = await saveAuditReport(ws, auditInput({ provenance: known }));
    const before = await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8');
    const conflict = await clarifyAuditReport(ws, saved.reportPath, { executor: 'codex' }).catch(error => error);
    assert.equal(conflict.code, 'provenance-conflict');
    const same = await clarifyAuditReport(ws, saved.reportPath, { executor: 'deepseek' });
    assert.equal(same.executor, 'deepseek');
    assert.equal(same.executorSource, 'runtime');
    assert.equal(await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8'), before);
  });
  // Old record without a report marker can still fill unknown technical fields.
  await withWorkspace(async (ws) => {
    const reportPath = 'audits/old-manual.md';
    await writeFile(path.join(ws, reportPath), '# Аудит проекта «Demo»\n\nManual body.\n', 'utf8');
    await writeFile(path.join(ws, 'progress', 'scores.jsonl'),
      `${JSON.stringify({ ts: '2026-12-20T10:00:00Z', kind: 'audit', project: 'Demo', mentor: 7, mentor_by: 'user', report_path: reportPath })}\n`,
      'utf8');
    const clarified = await clarifyAuditReport(ws, reportPath, { executor: 'codex', channel: 'external' });
    assert.equal(clarified.executor, 'codex');
    assert.equal(clarified.executorSource, 'manual');
    const reopened = await readAuditReport(ws, reportPath);
    assert.equal(reopened.audit.executor, 'codex');
    assert.equal(reopened.audit.channel, 'external');
  });
});

test('D05: filter keeps the original link, duplicate/ambiguous claims are one voice or disputed, distinct runs stay separate', async () => {
  const rowsFixture = ['codex', 'deepseek'].map((executor, i) => ({
    kind: 'audit', ts: '2026-12-27', topic: `case${i}`, executor, executor_source: 'manual',
    rating_source: 'human', mentor_by: 'user', mentor: 7 + i,
  }));
  const links = ['audits/A.md', 'audits/B.md'].map(reportPath => ({ reportPath, linkStatus: 'linked' }));
  const filtered = buildAuditQuality(rowsFixture, { executor: 'deepseek', rowLinks: links });
  assert.deepEqual(filtered.recentAudits.map(row => [row.executor, row.reportPath]), [['deepseek', 'audits/B.md']]);
  assert.equal(filtered.count, 1);
  assert.equal(filtered.average, 8);

  const lesson = { kind: 'lesson', ts: '2026-12-26', topic: 'lesson', executor: 'codex', mentor: 1, learner: 1 };
  const withLesson = buildAuditQuality([lesson, ...rowsFixture], { executor: 'deepseek', rowLinks: [null, ...links] });
  assert.deepEqual(withLesson.recentAudits.map(row => row.reportPath), ['audits/B.md']);
  assert.equal(withLesson.count, 1);

  const dupRows = [
    { ...rowsFixture[0], report_path: 'audits/A.md' },
    { ...rowsFixture[1], report_id: 'A' },
  ];
  const ambiguous = buildAuditQuality(dupRows, {
    rowLinks: [{ linkStatus: 'ambiguous' }, { linkStatus: 'ambiguous' }],
  });
  assert.equal(ambiguous.count, 0);
  assert.equal(ambiguous.average, null);
  assert.equal(ambiguous.linkDisputedCount, 2);
  assert.equal(ambiguous.recentAudits.length, 0);

  // Two rows linked to the same accepted report are one voice.
  const duplicateLinked = buildAuditQuality(
    [{ ...rowsFixture[0], mentor: 5 }, { ...rowsFixture[1], mentor: 7.5 }],
    { rowLinks: [{ reportPath: 'audits/A.md', linkStatus: 'linked' }, { reportPath: 'audits/A.md', linkStatus: 'linked' }] },
  );
  assert.equal(duplicateLinked.count, 1);
  assert.equal(duplicateLinked.audits, 1);
  assert.equal(duplicateLinked.average, 5);

  // Distinct autonomous old runs with the same topic/date are not merged.
  const autonomous = buildAuditQuality([
    { ...rowsFixture[0], id: 'old-1', topic: 'Same', ts: '2026-12-27', mentor: 5 },
    { ...rowsFixture[1], id: 'old-2', topic: 'Same', ts: '2026-12-27', mentor: 7.5 },
  ]);
  assert.equal(autonomous.count, 2);
  assert.equal(autonomous.average, 6.25);
});

test('D06: averages of individual scores round half-up once to hundredths', () => {
  const base = { kind: 'audit', ts: '2026-12-28', topic: 't', executor: 'codex', executor_source: 'manual', rating_source: 'human', mentor_by: 'user' };
  const first = buildAuditQuality([
    { ...base, id: 'a', mentor: 5 },
    { ...base, id: 'b', mentor: 7.5 },
  ]);
  assert.equal(first.average, 6.25);
  assert.equal(first.rounded, 6.25);
  const second = buildAuditQuality([
    { ...base, id: 'a', mentor: 8 },
    { ...base, id: 'b', mentor: 8.25 },
  ]);
  assert.equal(second.average, 8.125);
  assert.equal(second.rounded, 8.13);
  assert.equal(second.authors[0].rounded, 8.13);
  const zeros = buildAuditQuality([{ ...base, id: 'z', mentor: 0 }]);
  assert.equal(zeros.average, 0);
  assert.equal(zeros.rounded, 0);
  assert.equal(zeros.count, 1);
  const ten = buildAuditQuality([{ ...base, id: 't', mentor: 10 }]);
  assert.equal(ten.rounded, 10);
  const empty = buildAuditQuality([{ ...base, id: 'u', mentor: null }]);
  assert.equal(empty.average, null);
  assert.equal(empty.rounded, null);
  assert.equal(empty.count, 0);
});

test('D08: invalid score types/ranges are rejected before conversion; zero is saved; version and history stay unchanged', async () => {
  assert.equal(scoreValue(0), 0);
  assert.equal(scoreValue('0'), 0);
  assert.equal(scoreValue(' 7.5 '), 7.5);
  for (const value of [[], [7], {}, true, false, null, undefined, '', 'NaN', NaN, Infinity, -1, 11, '1e1', '0x10', '7,5']) {
    assert.equal(scoreValue(value), null, JSON.stringify(value));
  }
  await withWorkspace(async (ws) => {
    const saved = await saveAuditReport(ws, auditInput());
    const p = saved.reportPath;
    const before = await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8');
    const version = await versionOf(ws, p);
    for (const value of [[], [7], { mentor: 7 }, true, false, null, undefined, '', 'NaN', NaN, Infinity, -1, 11, '1e1', '0x10', '7,5']) {
      const rejected = await rateAuditReport(ws, p, value, { requireVersion: true, version }).catch(error => error);
      assert.equal(rejected.code, 'invalid-score', JSON.stringify(value));
      assert.equal(await readFile(path.join(ws, 'progress', 'scores.jsonl'), 'utf8'), before);
      assert.equal(await versionOf(ws, p), version);
    }
    const zero = await rateAuditReport(ws, p, 0, { requireVersion: true, version });
    assert.equal(zero.mentor, 0);
    assert.equal(zero.ordinaryScore, 0);
    assert.equal((await rows(ws))[0].mentor, 0);
  });
});
