import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const start = source.indexOf('    const CODE_LANGUAGES');
const dateStart = source.indexOf('    function makeDateFormatter');
const end = source.indexOf('    function SidebarIcon');
assert.ok(start >= 0 && dateStart > start && end > dateStart, 'client.js helper block is present');
const block = source.slice(start, dateStart) + source.slice(dateStart, end);
const fakeH = (tag, props, ...children) => ({ tag, props, children });
const helpers = new Function('h', 'React', `${block}
return {
  parseAiText, computeHunks, applyHunksInfo,
  compactPath, pluralCategory, makeDateFormatter, formatLocalDateTime,
  stripServiceMarkers, trustedReportMeta, addAllWithinLimit,
};`)(fakeH, { Fragment: Symbol('Fragment'), createElement: fakeH, useState: () => [null, () => {}], useEffect: () => {}, useCallback: fn => fn, useRef: value => ({ current: value }), useMemo: fn => fn() });

const fence = String.fromCharCode(96).repeat(3);

test('S7: empty and whitespace fixed blocks are rejected, valid spaces are kept', () => {
  const make = (fixed) => [
    '<<<CODE_MENTOR_FIXED',
    fixed,
    'CODE_MENTOR_FIXED>>>',
    '<<<CODE_MENTOR_EXPLANATION',
    'ok',
    'CODE_MENTOR_EXPLANATION>>>',
  ].join('\n');
  const emptyFence = helpers.parseAiText(make(`${fence}\n${fence}`), 'fix');
  assert.equal(emptyFence.fixed, null);
  assert.equal(emptyFence.empty, true);
  const whitespace = helpers.parseAiText(make('\n   \n'), 'fix');
  assert.equal(whitespace.fixed, null);
  assert.equal(whitespace.empty, true);
  const indented = helpers.parseAiText(make('  x = 1\n    y = 2'), 'fix');
  assert.equal(indented.fixed, '  x = 1\n    y = 2');
});

test('S7: repeated or misplaced markers are ambiguous, never guessed', () => {
  const repeated = [
    '<<<CODE_MENTOR_FIXED', 'a', 'CODE_MENTOR_FIXED>>>',
    '<<<CODE_MENTOR_FIXED', 'b', 'CODE_MENTOR_FIXED>>>',
    '<<<CODE_MENTOR_EXPLANATION', 'ok', 'CODE_MENTOR_EXPLANATION>>>',
  ].join('\n');
  assert.equal(helpers.parseAiText(repeated, 'fix').ambiguous, true);
  const misplaced = [
    '<<<CODE_MENTOR_EXPLANATION', 'ok', 'CODE_MENTOR_EXPLANATION>>>',
    '<<<CODE_MENTOR_FIXED', 'a', 'CODE_MENTOR_FIXED>>>',
  ].join('\n');
  assert.equal(helpers.parseAiText(misplaced, 'fix').ambiguous, true);
});

test('S7: applying only a deletion that yields empty/whitespace text is flagged', () => {
  const hunks = helpers.computeHunks('a\n', '\nb');
  assert.ok(hunks.length >= 2);
  const deletion = hunks.find(hunk => hunk.removed.length > 0);
  assert.ok(deletion);
  const decisions = {};
  hunks.forEach(hunk => { decisions[hunk.id] = hunk.id === deletion.id ? 'accept' : 'reject'; });
  const info = helpers.applyHunksInfo('a\n', hunks, decisions);
  assert.equal(info.empty, true);
  assert.equal(info.text.trim(), '');
});

test('S19: compactPath keeps name and distinguishing directory segments', () => {
  const a = helpers.compactPath('packages/alpha/src/main/utils/helpers/parser.py', 34);
  const b = helpers.compactPath('packages/bravo/src/main/utils/helpers/parser.py', 34);
  assert.notEqual(a, b);
  assert.ok(a.includes('parser.py') && b.includes('parser.py'));
  assert.ok(a.includes('alpha') && b.includes('bravo'));
  assert.ok(a.length <= 34 && b.length <= 34);
  const one = helpers.compactPath('x'.repeat(80), 30);
  assert.ok(one.length <= 30);
  assert.ok(one.includes('…'));
  const cyr = helpers.compactPath('ФайлЗаметки'.repeat(8), 40);
  assert.ok(cyr.length <= 40 && cyr.includes('…'));
});

test('S20: plural categories for RU/EN cardinal forms', () => {
  const cases = [
    [1, 'one', 'one'], [2, 'few', 'many'], [5, 'many', 'many'],
    [11, 'many', 'many'], [21, 'one', 'many'], [83, 'few', 'many'],
  ];
  for (const [count, ru, en] of cases) {
    assert.equal(helpers.pluralCategory('ru', count), ru, `ru ${count}`);
    assert.equal(helpers.pluralCategory('en', count), en, `en ${count}`);
  }
});

test('S16: calendar dates do not shift, instants are converted to local time', () => {
  const format = helpers.makeDateFormatter('ru');
  const dateOnly = format('2026-12-27');
  assert.ok(dateOnly.includes('27'));
  const iso = '2026-12-27T22:30:00Z';
  const local = new Date(iso);
  const expected = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short' })
    .format(local).replace(/\.$/, '').replace(' г.', '').replace(' г', '');
  assert.equal(format(iso), expected);
});

test('S13: trusted metadata prefers server snapshot and strips service markers', () => {
  const parsed = {
    files: [{ path: 'wrong.py', ranges: [] }],
    fileCount: 1,
  };
  const meta = helpers.trustedReportMeta({
    project: 'Demo',
    finishedAt: '2026-12-27T22:30:00Z',
    files: ['src/a.py', 'src/b.py'],
    reportPath: 'audits/demo.md',
  }, parsed);
  assert.equal(meta.project, 'Demo');
  assert.equal(meta.ts, '2026-12-27T22:30:00Z');
  assert.equal(meta.reportPath, 'audits/demo.md');
  assert.equal(meta.fileCount, 2);
  assert.deepEqual(meta.entries.map(entry => entry.path), ['src/a.py', 'src/b.py']);
  const clean = helpers.stripServiceMarkers('Текст\n<!-- code-mentor-audit: {"x":1} -->\nКонец');
  assert.equal(clean, 'Текст\nКонец');
});

test('S20: addAllWithinLimit reports only files blocked in this operation', () => {
  const result = helpers.addAllWithinLimit(
    [{ path: 'a.py', chars: 2 }, { path: 'b.py', chars: 50 }],
    {},
    0,
    10,
  );
  assert.equal(result.added, 1);
  assert.equal(result.blocked, 1);
  assert.equal(result.next['a.py'], true);
  assert.ok(!result.next['b.py']);
  const hidden = helpers.addAllWithinLimit([{ path: 'a.py', chars: 2 }], { 'old.py': true }, 0, 10);
  assert.equal(hidden.blocked, 0);
  assert.equal(hidden.added, 1);
});

function readDict() {
  const start = source.indexOf('const DICT = {');
  assert.ok(start >= 0, 'DICT is present in client.js');
  const match = /\n    \};\r?\n/.exec(source.slice(start));
  assert.ok(match, 'DICT ends before the CSS block');
  const src = source.slice(start, start + match.index + match[0].length)
    .replace('const DICT =', 'return')
    .replace(/;\s*$/, '');
  return new Function(src)();
}

test('i18n: RU and EN dictionaries have exactly the same keys', () => {
  const DICT = readDict();
  const ru = Object.keys(DICT.ru);
  const en = Object.keys(DICT.en);
  const onlyRu = ru.filter(key => !(key in DICT.en));
  const onlyEn = en.filter(key => !(key in DICT.ru));
  assert.deepEqual(onlyRu, [], `keys missing in EN: ${onlyRu.join(', ')}`);
  assert.deepEqual(onlyEn, [], `keys missing in RU: ${onlyEn.join(', ')}`);
  for (const key of ru) {
    assert.equal(typeof DICT.ru[key], 'string', `RU ${key} is a string`);
    assert.equal(typeof DICT.en[key], 'string', `EN ${key} is a string`);
    assert.ok(DICT.ru[key].trim().length > 0, `RU ${key} is not empty`);
    assert.ok(DICT.en[key].trim().length > 0, `EN ${key} is not empty`);
  }
});

test('i18n: next-unclear and evidence batch lines use localized keys', () => {
  const DICT = readDict();
  assert.equal(DICT.ru.nextUnclearBody, '«{topic}» осталось непонятным: «{unclear}».');
  assert.equal(DICT.en.nextUnclearBody, 'the topic "{topic}" remained unclear: "{unclear}".');
  assert.equal(DICT.ru.auditEvidenceBatch, ' · пакет {batch}');
  assert.equal(DICT.en.auditEvidenceBatch, ' · batch {batch}');
  assert.ok(source.includes("fill(t('nextUnclearBody'), { topic: next.topic, unclear: next.unclear })"));
  assert.equal(source.split("fill(t('auditEvidenceBatch'), { batch: ref.batch })").length - 1, 2);
  assert.equal((source.match(/· пакет/g) || []).length, 1);
  assert.equal((source.match(/осталось непонятным/g) || []).length, 1);
});

test('a11y: result cards are not live regions and busy state is explicit', () => {
  assert.equal(source.includes("'cm-card cm-result', 'aria-live': 'polite'"), false);
  assert.ok(source.includes("'cm-card cm-result', 'aria-busy': 'true'"));
  const persistentStatus = /className: 'cm-live',\s+role: 'status',\s+'aria-live': 'polite',\s+'aria-atomic': 'true',/g;
  assert.equal((source.match(persistentStatus) || []).length, 2);
  assert.ok(source.includes("fill(t('changesFound'), { count: result.hunks.length })"));
});

test('KPI: learner average explains itself instead of using mentor wording', () => {
  assert.ok(source.includes("t('kpiLearnerNote'), 'learner')"));
  assert.equal(source.includes('data.counts.learner'), false);
  assert.equal(source.includes('data.counts && data.counts.learner'), false);
});

test('contrast: status colors for text use AA-safe mixes', () => {
  const expected = { success: 50, warn: 50, error: 35 };
  for (const [name, share] of Object.entries(expected)) {
    const declaration = `--cm-text-${name}:color-mix(in srgb,var(--dsw-alias-state-${name}-primary) ${share}%,var(--dsw-alias-label-primary))`;
    assert.ok(source.includes(declaration), `${name} text token uses label-primary mix`);
    assert.ok(source.includes(`var(--cm-text-${name})`), `${name} text token is used`);
  }
  assert.equal(/color\s*:\s*var\(--dsw-alias-state-(success|warn|error)-primary\)/.test(source), false);
  assert.equal(/background\s*:\s*var\(--dsw-alias-state-/.test(source), false);
  assert.equal(source.includes("'var(--dsw-alias-state-"), false);
});
