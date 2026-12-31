import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSummary, buildSummaryFromText, loadSummary, parseScores, scoreValue, unclearList } from '../lib/summary.js';

const TODAY = '2026-12-27';

function fixture() {
  return [
    { ts: '2026-12-16T10:00:00+03:00', project: 'mailhub', kind: 'lesson', topic: 'Синхронизация', mentor: 8, mentor_by: 'self', learner: 6, unclear: ['зачем UIDVALIDITY'], review_next: '2026-12-20' },
    { ts: '2026-12-18T10:00:00+03:00', project: 'mailhub', kind: 'quiz', topic: 'Флаги', mentor: 9, mentor_by: 'user', learner: 7, unclear: [], review_next: '2027-01-05' },
    { ts: '2026-12-20T10:00:00+03:00', project: 'mailhub', kind: 'review', topic: 'Синхронизация', mentor: 7, mentor_by: 'user', learner: 5, unclear: ['exponential backoff'], review_next: '2026-12-25' },
    { ts: '2026-12-22T10:00:00+03:00', project: 'dsh-memory', kind: 'explanation', topic: 'Память DSH', mentor: 8, mentor_by: 'self', learner: 6, unclear: [], review_next: null },
    { ts: '2026-12-23T10:00:00+03:00', project: 'mailhub', kind: 'audit', topic: 'Миграции', mentor: '8', mentor_by: 'self', learner: '6', unclear: 'почему нужна миграция', review_next: '' },
    { ts: '2026-12-24T10:00:00+03:00', project: 'mailhub', kind: 'code-review', topic: 'Ошибки сети', mentor: 7, mentor_by: 'self', learner: 5, unclear: ['как работает retry'], review_next: '2026-12-26', notes: 'секретная заметка', verified: ['src/a.js:1'] },
  ];
}

test('scoreValue accepts only numbers in 0..10', () => {
  assert.equal(scoreValue(0), 0);
  assert.equal(scoreValue(10), 10);
  assert.equal(scoreValue('8'), 8);
  assert.equal(scoreValue(' 7.5 '), 7.5);
  assert.equal(scoreValue(null), null);
  assert.equal(scoreValue(undefined), null);
  assert.equal(scoreValue(true), null);
  assert.equal(scoreValue(''), null);
  assert.equal(scoreValue('abc'), null);
  assert.equal(scoreValue(-1), null);
  assert.equal(scoreValue(11), null);
  assert.equal(scoreValue(Infinity), null);
});

test('unclearList normalizes arrays and single strings', () => {
  assert.deepEqual(unclearList([' a ', '', 'b']), ['a', 'b']);
  assert.deepEqual(unclearList(' one '), ['one']);
  assert.deepEqual(unclearList(null), []);
  assert.deepEqual(unclearList(42), []);
});

test('parseScores counts broken and non-object lines, skips blanks', () => {
  const parsed = parseScores('\n{"ts":"a"}\n{bad}\n[]\n"str"\nnull\n  \n');
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.skippedLines, 4);
});

test('empty file is a valid empty summary', () => {
  const summary = buildSummaryFromText('', { today: TODAY, generatedAt: 'now' });
  assert.equal(summary.hasData, false);
  assert.equal(summary.sessions, 0);
  assert.equal(summary.skippedLines, 0);
  assert.deepEqual(summary.averages, { mentor: null, learner: null });
  assert.equal(summary.dueCount, 0);
  assert.equal(summary.overdueCount, 0);
  assert.equal(summary.next, null);
  assert.deepEqual(summary.due, []);
  assert.deepEqual(summary.weak, []);
  assert.deepEqual(summary.trend, []);
  assert.deepEqual(summary.recent, []);
  assert.deepEqual(summary.projects, []);
});

test('full summary aggregates latest topics, due, weak, trend and next', () => {
  const summary = buildSummary(fixture(), { today: TODAY, generatedAt: 'now' });
  assert.equal(summary.hasData, true);
  assert.equal(summary.sessions, 6);
  assert.deepEqual(summary.averages, { mentor: 7.8, learner: 5.8 });
  assert.deepEqual(summary.projects, ['dsh-memory', 'mailhub']);
  assert.equal(summary.dueCount, 0);
  assert.equal(summary.overdueCount, 0);
  assert.deepEqual(summary.due, []);
  assert.deepEqual(summary.weak.map(item => item.learner), [5, 5, 6, 6]);
  assert.deepEqual(summary.trend.map(item => item.date), ['2026-12-16', '2026-12-18', '2026-12-20', '2026-12-22', '2026-12-23', '2026-12-24']);
  assert.equal(summary.next.reason, 'limitations');
  assert.equal(summary.next.topic, 'Ошибки сети');
  assert.equal(summary.next.unclear, 'как работает retry');
  assert.equal(summary.next.reportPath, null);
  assert.equal(summary.recent[0].topic, 'Ошибки сети');
  assert.deepEqual(summary.recent[0].unclear, ['как работает retry']);
  assert.equal(summary.recent[0].mentorBy, 'self');
  assert.equal('notes' in summary.recent[0], false);
  assert.equal('verified' in summary.recent[0], false);
  assert.equal(summary.recent.length, 6);
});

test('project filter scopes aggregates but keeps the full project list', () => {
  const summary = buildSummary(fixture(), { today: TODAY, project: 'mailhub' });
  assert.equal(summary.sessions, 5);
  assert.deepEqual(summary.projects, ['dsh-memory', 'mailhub']);
  assert.deepEqual(summary.averages, { mentor: 7.8, learner: 5.8 });
  assert.equal(summary.dueCount, 0);
  assert.equal(summary.weak.length, 3);
  assert.equal(summary.recent.length, 5);

  const memory = buildSummary(fixture(), { today: TODAY, project: 'dsh-memory' });
  assert.equal(memory.sessions, 1);
  assert.deepEqual(memory.averages, { mentor: 8, learner: 6 });
  assert.equal(memory.dueCount, 0);
  assert.equal(memory.weak.length, 1);
  assert.equal(memory.next.reason, 'recent');
  assert.equal(memory.next.topic, 'Память DSH');

  const none = buildSummary(fixture(), { today: TODAY, project: 'missing' });
  assert.equal(none.sessions, 0);
  assert.equal(none.hasData, false);
  assert.equal(none.next, null);
  assert.deepEqual(none.projects, ['dsh-memory', 'mailhub']);
});

test('next falls back from unclear to due to recent to null', () => {
  const due = [{
    ts: '2026-12-01T10:00:00+03:00', project: 'p', topic: 't', learner: 8,
    review_next: '2026-12-20', unclear: [],
  }];
  assert.equal(buildSummary(due, { today: TODAY }).next.reason, 'due');
  assert.equal(buildSummary(due, { today: TODAY }).next.date, '2026-12-20');

  const recent = [{ ts: '2026-12-01T10:00:00+03:00', project: 'p', topic: 't', learner: 8 }];
  assert.equal(buildSummary(recent, { today: TODAY }).next.reason, 'recent');
  assert.equal(buildSummary([], { today: TODAY }).next, null);
});

test('latest record per project+topic wins', () => {
  const rows = [
    { ts: '2026-12-01T10:00:00+03:00', project: 'p', topic: 't', learner: 9, review_next: '2026-12-02' },
    { ts: '2026-12-05T10:00:00+03:00', project: 'p', topic: 't', learner: 4, review_next: '2027-02-01', unclear: ['new gap'] },
  ];
  const summary = buildSummary(rows, { today: TODAY });
  assert.equal(summary.sessions, 2);
  assert.equal(summary.dueCount, 0);
  assert.equal(summary.weak.length, 1);
  assert.equal(summary.weak[0].learner, 4);
  assert.equal(summary.next.reason, 'unclear');
  assert.equal(summary.next.unclear, 'new gap');
});

test('trend keeps the last seven records in chronological order', () => {
  const rows = Array.from({ length: 9 }, (_, index) => ({
    ts: `2026-12-${String(index + 1).padStart(2, '0')}T10:00:00+03:00`,
    project: 'p', topic: `t${index + 1}`, learner: index + 1, mentor: 10 - index,
  }));
  const trend = buildSummary(rows, { today: TODAY }).trend;
  assert.equal(trend.length, 7);
  assert.equal(trend[0].date, '2026-12-03');
  assert.equal(trend[6].date, '2026-12-09');
});

test('timestamps with different timezone offsets are ordered by instant, not by string', () => {
  const rows = [
    { ts: '2026-12-27T17:29:33+03:00', project: 'p', topic: 'local', learner: 5 },
    { ts: '2026-12-27T15:00:00Z', project: 'p', topic: 'utc', learner: 6 },
  ];
  const summary = buildSummary(rows, { today: TODAY });
  assert.equal(summary.recent[0].topic, 'utc');
  assert.deepEqual(summary.trend.map(item => item.topic), ['local', 'utc']);
  const latest = buildSummary([
    { ts: '2026-12-27T17:29:33+03:00', project: 'p', topic: 'same', learner: 5 },
    { ts: '2026-12-27T15:00:00Z', project: 'p', topic: 'same', learner: 6 },
  ], { today: TODAY });
  assert.equal(latest.recent[0].learner, 6);
});

test('missing scores do not break averages or trend', () => {
  const summary = buildSummary([
    { ts: '2026-12-01T10:00:00+03:00', project: 'p', topic: 'a', mentor: null, learner: 11 },
    { ts: '2026-12-02T10:00:00+03:00', project: 'p', topic: 'b', mentor: true, learner: 'x' },
  ], { today: TODAY });
  assert.deepEqual(summary.averages, { mentor: null, learner: null });
  assert.deepEqual(summary.trend.map(item => item.learner), [null, null]);
  assert.equal(summary.sessions, 2);
});

test('broken JSONL lines are skipped and counted', () => {
  const source = [
    JSON.stringify({ ts: '2026-12-01T10:00:00+03:00', project: 'p', topic: 'a', learner: 8 }),
    '{broken',
    '[]',
    'null',
    JSON.stringify({ ts: '2026-12-02T10:00:00+03:00', project: 'p', topic: 'b', learner: 6, notes: 'private' }),
  ].join('\n');
  const summary = buildSummaryFromText(source, { today: TODAY });
  assert.equal(summary.sessions, 2);
  assert.equal(summary.skippedLines, 3);
  assert.equal(summary.recent[0].topic, 'b');
  assert.equal('notes' in summary.recent[0], false);
});

test('loadSummary returns empty data when scores.jsonl does not exist', async () => {
  const summary = await loadSummary({ workspacePath: 'Z:/definitely/missing/code-mentor', today: TODAY });
  assert.equal(summary.hasData, false);
  assert.equal(summary.sessions, 0);
});

test('M7: code-work limitations are not learning recommendations', () => {
  const rows = [
    { ts: '2026-12-27T10:00:00+03:00', project: 'MailHub', kind: 'audit', topic: 'Аудит', mentor: 7.5, mentor_by: 'user', unclear: ['живой сервер не проверялся'], report_path: 'audits/2026-12-27-mailhub-audit.md' },
    { ts: '2026-12-27T11:00:00+03:00', project: 'dsh-code-mentor', kind: 'audit', topic: 'Аудит', mentor: 8, mentor_by: 'self', unclear: [] },
    { ts: '2026-12-27T12:00:00+03:00', project: 'Gunsmith', kind: 'audit', topic: 'Аудит', unclear: [] },
  ];
  const summary = buildSummary(rows, { today: TODAY });
  assert.equal(summary.sessions, 3);
  assert.equal(summary.averages.mentor, 7.8);
  assert.equal(summary.averages.learner, null);
  assert.deepEqual(summary.counts, { sessions: 3, mentor: 2, learner: 0 });
  assert.equal(summary.next.reason, 'limitations');
  assert.equal(summary.next.project, 'MailHub');
  assert.equal(summary.next.reportPath, 'audits/2026-12-27-mailhub-audit.md');
  assert.equal(summary.next.kind, 'audit');
  assert.equal(summary.recent.every(item => item.codeWork), true);
  assert.equal(summary.recent[0].unclear.length, 0);
});

test('M7: latest topic state closes old limitations and learning gaps stay learning', () => {
  const rows = [
    { ts: '2026-12-20T10:00:00+03:00', project: 'p', kind: 'code-review', topic: 'Миграции', unclear: ['старый вопрос'] },
    { ts: '2026-12-21T10:00:00+03:00', project: 'p', kind: 'audit', topic: 'Миграции', unclear: [] },
    { ts: '2026-12-22T10:00:00+03:00', project: 'p', kind: 'lesson', topic: 'Синхронизация', learner: 5, unclear: ['UIDVALIDITY'] },
  ];
  const summary = buildSummary(rows, { today: TODAY });
  assert.equal(summary.next.reason, 'unclear');
  assert.equal(summary.next.project, 'p');
  assert.equal(summary.next.topic, 'Синхронизация');
  assert.equal('reportPath' in summary.next, false);

  const closed = buildSummary(rows.concat({
    ts: '2026-12-23T10:00:00+03:00', project: 'p', kind: 'quiz', topic: 'Синхронизация', learner: 8, unclear: [],
  }), { today: TODAY });
  assert.equal(closed.next.reason, 'recent');
  assert.equal(closed.next.kind, 'quiz');
});

test('M7: last audit without limitations offers the report and audit action', () => {
  const audit = buildSummary([{
    ts: '2026-12-27T10:00:00+03:00', project: 'Gunsmith', kind: 'audit', topic: 'Аудит',
    mentor: 8, learner: null, unclear: [], report_path: 'audits/2026-12-27-gunsmith-audit.md',
  }], { today: TODAY });
  assert.equal(audit.next.reason, 'audit');
  assert.equal(audit.next.reportPath, 'audits/2026-12-27-gunsmith-audit.md');
  assert.equal(audit.averages.learner, null);
  assert.equal(audit.counts.mentor, 1);
  assert.equal(audit.counts.learner, 0);
});

test('M7: zero scores are counted and filter scopes counts', () => {
  const rows = [
    { ts: '2026-12-27T10:00:00+03:00', project: 'a', kind: 'audit', topic: 't', mentor: 0, mentor_by: 'user', unclear: [] },
    { ts: '2026-12-27T11:00:00+03:00', project: 'b', kind: 'lesson', topic: 't', mentor: 10, learner: 0, unclear: [] },
  ];
  const summary = buildSummary(rows, { today: TODAY, project: 'a' });
  assert.equal(summary.averages.mentor, 0);
  assert.equal(summary.counts.mentor, 1);
  assert.equal(summary.recent[0].mentor, 0);
  assert.equal(summary.next.reason, 'audit');
  assert.equal(summary.trend[0].project, 'a');
  assert.equal(summary.trend[0].ts, '2026-12-27T10:00:00+03:00');
});

test('learning averages use decimal rounding and exclude file reviews', () => {
  const lessons = [8, 8, 9].map(mentor => ({ kind: 'lesson', mentor }));
  const audit = { kind: 'audit', mentor: 0 };
  assert.deepEqual(buildSummary([audit]).learningAverages, { mentor: null, learner: null });
  assert.equal(buildSummary([...lessons, audit]).learningAverages.mentor, 8.3);
});
