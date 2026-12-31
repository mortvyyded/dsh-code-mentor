import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const start = source.indexOf('    const CODE_LANGUAGES');
const end = source.indexOf('    function makeDateFormatter');
assert.ok(start >= 0 && end > start, 'client.js helper block is present');
const block = source.slice(start, end);
const fakeH = (tag, props, ...children) => ({ tag, props, children });
const helpers = new Function('h', `${block}\nreturn { parseAuditDocument, officialAuditExport, SAMPLE_CODE, parseAiText, computeHunks, applyHunks, detectLanguage, ReportView, addAllWithinLimit, addRangeWithinLimit, auditStatusOf, auditCoverageCounts, filterAuditFiles };`)(fakeH);

test('B04: only official sections survive repeated service headings and damaged drafts', () => {
  const heading = '<!-- code-mentor-section: {"type":"evidence","id":"evidence"} -->\n## Findings\nOK';
  const draft = '<!-- code-mentor-section: {"type":"draft","id":"draft"} -->\n## Notes\nDRAFT_TEST';
  for (const body of [
    heading + '\n## Файлы, переданные на проверку\n---\n' + draft,
    '<!-- code-mentor-candidates:start -->\n' + heading + '\n<!-- code-mentor-candidates:end -->\n' + draft,
    draft.replace(',"id":"draft"', ''),
    draft.replace('"draft"', '{'),
  ]) {
    assert.doesNotMatch(JSON.stringify(helpers.parseAuditDocument(body)), /DRAFT_TEST/);
    assert.doesNotMatch(helpers.officialAuditExport(body), /DRAFT_TEST/);
  }
  assert.equal(helpers.officialAuditExport(heading), '## Findings\n\nOK');
});

test('client plugin declares the locale service it reads through ctx.get', () => {
  let entry;
  new Function('window', 'document', source)(
    { __ModuleLoader__: { load: value => { entry = value; } } },
    { createElement: () => ({}), head: { appendChild() {} } }
  );
  const react = {
    createElement: fakeH,
    Fragment: Symbol('Fragment'),
    useRef: value => ({ current: value }),
    useCallback: fn => fn,
    useEffect() {},
    useState: value => [value, () => {}],
  };
  const plugin = entry.factory(() => react);
  assert.ok(Array.isArray(plugin.inject), 'plugin exposes an inject list');
  assert.ok(plugin.inject.includes('slots'));
  assert.ok(plugin.inject.includes('locale'), 'locale must be declared in inject or ctx.get("locale") is refused');
});

test('parseAiText extracts fixed code and explanation from markers', () => {
  const raw = [
    '<<<CODE_MENTOR_FIXED',
    'x = 1',
    'print(x)',
    'CODE_MENTOR_FIXED>>>',
    '<<<CODE_MENTOR_EXPLANATION',
    'Исправлено присваивание.',
    'CODE_MENTOR_EXPLANATION>>>',
  ].join('\n');
  const parsed = helpers.parseAiText(raw, 'fix');
  assert.equal(parsed.fixed, 'x = 1\nprint(x)');
  assert.equal(parsed.explanation, 'Исправлено присваивание.');
});

test('parseAiText strips an outer code fence and keeps plain review text', () => {
  const raw = '<<<CODE_MENTOR_FIXED\n```python\nx = 1\n```\nCODE_MENTOR_FIXED>>>\n<<<CODE_MENTOR_EXPLANATION\nok\nCODE_MENTOR_EXPLANATION>>>';
  assert.equal(helpers.parseAiText(raw, 'fix').fixed, 'x = 1');
  const review = helpers.parseAiText('Ошибок не найдено.', 'review');
  assert.equal(review.fixed, null);
  assert.equal(review.explanation, 'Ошибок не найдено.');
});

test('parseAiText does not guess code when markers are missing', () => {
  const parsed = helpers.parseAiText('```python\nx = 1\n```', 'fix');
  assert.equal(parsed.fixed, null);
});

test('computeHunks returns no hunks for identical code', () => {
  assert.deepEqual(helpers.computeHunks('a\nb\n', 'a\nb\n'), []);
});

test('computeHunks finds separate changes and applyHunks respects accept/reject', () => {
  const before = 'a\nb\nc\nd\ne';
  const after = 'a\nB\nc\nd\nE\nf';
  const hunks = helpers.computeHunks(before, after);
  assert.ok(hunks.length >= 2);
  const decisions = {};
  hunks.forEach(h => { decisions[h.id] = 'accept'; });
  assert.equal(helpers.applyHunks(before, hunks, decisions), after);
  decisions[hunks[0].id] = 'reject';
  const partial = helpers.applyHunks(before, hunks, decisions);
  assert.ok(partial.startsWith('a\nb\nc'));
  assert.ok(partial.endsWith('E\nf'));
});

test('applyHunks handles pure insertion and deletion', () => {
  const insert = helpers.computeHunks('a\nc', 'a\nb\nc');
  assert.equal(insert.length, 1);
  assert.equal(insert[0].removed.length, 0);
  assert.equal(helpers.applyHunks('a\nc', insert, { 0: 'accept' }), 'a\nb\nc');
  assert.equal(helpers.applyHunks('a\nc', insert, { 0: 'reject' }), 'a\nc');
  const remove = helpers.computeHunks('a\nb\nc', 'a\nc');
  assert.equal(remove.length, 1);
  assert.equal(helpers.applyHunks('a\nb\nc', remove, { 0: 'accept' }), 'a\nc');
});

test('SAMPLE_CODE has three independent hunks when fixed', () => {
  const fixed = helpers.SAMPLE_CODE
    .replace('range(1, len(numbers))', 'range(len(numbers))')
    .replace('maximum = 0', 'maximum = numbers[0]')
    .replace('prices[name] = price', 'prices[name] = int(price)');
  const hunks = helpers.computeHunks(helpers.SAMPLE_CODE, fixed);
  assert.equal(hunks.length, 3);
  const decisions = { 0: 'accept', 1: 'reject', 2: 'accept' };
  const applied = helpers.applyHunks(helpers.SAMPLE_CODE, hunks, decisions);
  assert.ok(applied.includes('range(len(numbers))'));
  assert.ok(applied.includes('maximum = 0'));
  assert.ok(applied.includes('prices[name] = int(price)'));
});

test('detectLanguage maps extensions and falls back to Other', () => {
  assert.equal(helpers.detectLanguage('main.py'), 'Python');
  assert.equal(helpers.detectLanguage('main.luau'), 'Luau');
  assert.equal(helpers.detectLanguage('legacy.lua'), 'Lua');
  assert.equal(helpers.detectLanguage('app.tsx'), 'TypeScript');
  assert.equal(helpers.detectLanguage('lib.rs'), 'Rust');
  assert.equal(helpers.detectLanguage('README.md'), 'Other');
});

test('ReportView renders markdown headings, lists and inline formatting', () => {
  const tree = helpers.ReportView({
    text: [
      '# Разбор кода',
      '',
      '**жирный** и *курсив* и `код` и [ссылка](https://example.com/docs)',
      '',
      '- первый пункт',
      '1. нумерованный пункт',
      '',
      '```python',
      'print("ok")',
      '```',
    ].join('\n'),
  });
  const json = JSON.stringify(tree);
  assert.match(json, /cm-md-heading cm-md-h1/);
  assert.match(json, /"tag":"strong"/);
  assert.match(json, /"tag":"em"/);
  assert.match(json, /"tag":"code"/);
  assert.match(json, /"tag":"a".*"href":"https:\/\/example\.com\/docs"/);
  assert.match(json, /cm-md-bullet/);
  assert.match(json, /cm-md-pre/);
  assert.ok(!json.includes('**жирный**'));
});

test('ReportView renders GFM tables with alignment, inline markup and escaped pipes', () => {
  const tree = helpers.ReportView({
    text: [
      '## Карта покрытия',
      '',
      '| Пакет | Файлы | Строк |',
      '|:------|:-----:|------:|',
      '| 1 | `src/a.js`, **`src/b.js`** | 120 |',
      '| 2 | экран `A \\| B` | 8 |',
      '',
      'После таблицы.',
    ].join('\n'),
  });
  const json = JSON.stringify(tree);
  assert.match(json, /cm-md-table-wrap/);
  assert.match(json, /cm-md-table/);
  assert.match(json, /"tag":"thead"/);
  assert.match(json, /"tag":"tbody"/);
  assert.match(json, /"tag":"th".*"Пакет"/);
  assert.match(json, /"tag":"th".*textAlign":"center".*Файлы/);
  assert.match(json, /"tag":"td".*textAlign":"right".*120/);
  assert.match(json, /"tag":"strong"/);
  assert.match(json, /"tag":"code".*src\/a\.js/);
  assert.match(json, /A \| B/);
  assert.match(json, /После таблицы\./);
  assert.ok(!json.includes('|:------|'));
});

test('addRangeWithinLimit adds a visible range and stops at the limit', () => {
  const files = [
    { path: 'a', chars: 100 },
    { path: 'b', chars: 200 },
    { path: 'c', chars: 300 },
    { path: 'd', chars: 400 },
  ];
  const result = helpers.addRangeWithinLimit(files, {}, 0, 'b', 'd', 350);
  assert.equal(result.applied, true);
  assert.deepEqual(result.next, { b: true });
  assert.equal(result.added, 1);
  assert.equal(result.blocked, 2);
  assert.equal(result.stoppedAt, 'c');
  const backward = helpers.addRangeWithinLimit(files, {}, 0, 'd', 'b', 700);
  assert.deepEqual(backward.next, { b: true, c: true });
  assert.equal(backward.blocked, 1);
  assert.equal(backward.stoppedAt, 'd');
  const hidden = helpers.addRangeWithinLimit(files, {}, 0, 'a', 'missing', 1000);
  assert.equal(hidden.applied, false);
  const stoppedAfterSelection = helpers.addRangeWithinLimit(
    [{ path: 'a', chars: 300 }, { path: 'b', chars: 1600 }, { path: 'c', chars: 400 }],
    { a: true }, 300, 'a', 'c', 800,
  );
  assert.deepEqual(stoppedAfterSelection.next, { a: true });
  assert.equal(stoppedAfterSelection.added, 0);
  assert.equal(stoppedAfterSelection.stoppedAt, 'b');
});

test('addRangeWithinLimit keeps existing selections and counts their chars', () => {
  const files = [
    { path: 'a', chars: 100 },
    { path: 'b', chars: 200 },
    { path: 'c', chars: 300 },
  ];
  const result = helpers.addRangeWithinLimit(files, { a: true }, 100, 'b', 'c', 500);
  assert.deepEqual(result.next, { a: true, b: true });
  assert.equal(result.added, 1);
  assert.equal(result.blocked, 1);
});

test('addAllWithinLimit selects visible files that fit and skips oversized ones', () => {
  const files = [
    { path: 'a', chars: 100 },
    { path: 'b', chars: 1000 },
    { path: 'c', chars: 200 },
  ];
  const result = helpers.addAllWithinLimit(files, {}, 0, 400);
  assert.deepEqual(result.next, { a: true, c: true });
  assert.equal(result.selectedVisible, 2);
  assert.equal(result.lastAdded, 'c');
  assert.equal(result.blocked, 1);
  const existing = helpers.addAllWithinLimit(files, { a: true }, 100, 400);
  assert.deepEqual(existing.next, { a: true, c: true });
  assert.equal(existing.selectedVisible, 2);
  assert.equal(existing.blocked, 1);
});

test('audit coverage helpers count and filter files by status and search', () => {
  const files = [
    { path: 'src/a.py', status: 'audited' },
    { path: 'src/b.luau', status: 'changed' },
    { path: 'README.md' },
  ];
  assert.equal(helpers.auditStatusOf(files[0]), 'audited');
  assert.equal(helpers.auditStatusOf(files[1]), 'changed');
  assert.equal(helpers.auditStatusOf(files[2]), 'new');
  assert.equal(helpers.auditStatusOf(null), 'new');
  assert.deepEqual(helpers.auditCoverageCounts(files), {
    total: 3, audited: 1, changed: 1, newCount: 1, remaining: 2,
  });
  assert.deepEqual(helpers.filterAuditFiles(files, 'remaining', '').map(file => file.path), ['src/b.luau', 'README.md']);
  assert.deepEqual(helpers.filterAuditFiles(files, 'changed', '').map(file => file.path), ['src/b.luau']);
  assert.deepEqual(helpers.filterAuditFiles(files, 'audited', '').map(file => file.path), ['src/a.py']);
  assert.deepEqual(helpers.filterAuditFiles(files, 'all', 'B.LUAU').map(file => file.path), ['src/b.luau']);
  assert.deepEqual(helpers.filterAuditFiles(files, 'remaining', 'src').map(file => file.path), ['src/b.luau']);
});

// The hidden Progress panel renders as soon as the summary arrives, even on Code.
// Exercise the registered Page and its children, not just module registration.
test('main panel renders the editor and localized learning chart excluding scored audits', () => {
  const ts = '2026-01-15T12:30:00Z';
  const point = { ts, date: '2026-01-15', project: 'Demo', topic: 'Review', mentor: 7.5, learner: null };
  const audit = { ...point, kind: 'audit', codeWork: true, topic: 'File audit', mentor: 10 };
  const summary = { hasData: true, sessions: 2, trend: [point, audit],
    recent: [audit, { ...point, kind: 'lesson' }], projects: ['Demo'] };
  for (const lang of ['ru', 'en']) {
    let plugin, Page, dictionary;
    const locale = {
      register(_name, dict) { dictionary = dict; },
      bind: () => key => dictionary[lang][key],
      getSnapshot: () => ({ active: lang }),
    };
    // Supply the loaded summary to Page's data state and keep hook state across re-renders
    // so the Learning view (chart) can be opened from the History tab.
    const hooks = [];
    let cursor = 0;
    let first = true;
    const react = {
      createElement: fakeH, Fragment: Symbol('Fragment'),
      useRef: current => ({ current }), useCallback: fn => fn, useEffect() {},
      useState(value) {
        const slot = cursor++;
        if (!(slot in hooks)) hooks[slot] = first ? summary : typeof value === 'function' ? value() : value;
        first = false;
        return [hooks[slot], next => { hooks[slot] = typeof next === 'function' ? next(hooks[slot]) : next; }];
      },
    };
    const win = { __ModuleLoader__: { load: entry => { plugin = entry; } } };
    const doc = { createElement: () => ({}), head: { appendChild() {} } };
    new Function('window', 'document', source)(win, doc);
    plugin.factory(() => react).apply({
      get: key => key === 'locale' ? locale : null,
      effect: setup => setup(),
      slots: {
        inject: (_slot, setup) => setup(),
        register(entry, component) { if (entry.name === 'main') Page = component; },
      },
    });
    const nodes = [];
    function render(node) {
      if (Array.isArray(node)) return node.forEach(render);
      if (!node || typeof node !== 'object') return;
      if (typeof node.tag === 'function') return render(node.tag(node.props || {}));
      nodes.push(node);
      render(node.children);
    }
    function textOf(node) {
      if (typeof node === 'string' || typeof node === 'number') return String(node);
      if (!node || typeof node !== 'object') return '';
      return renderText(node.children);
    }
    function renderText(children) {
      return Array.isArray(children) ? children.map(textOf).join('') : textOf(children);
    }
    function draw() {
      nodes.length = 0;
      cursor = 0;
      first = true;
      render(Page({}));
    }
    draw();
    assert.ok(nodes.some(n => n.props?.className === 'cm-code-input'));
    const learningTab = nodes.find(n => n.props?.className?.split(' ').includes('cm-tab')
      && textOf(n) === dictionary[lang].progressLearning);
    assert.ok(learningTab, 'Learning view tab should be rendered');
    learningTab.props.onClick();
    draw();
    const hits = nodes.filter(n => n.props?.className === 'cm-hit');
    assert.equal(hits.length, 1);
    const [hit] = hits;
    const date = new Intl.DateTimeFormat(lang, {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(new Date(ts)).replace(/\.$/, '').replace(' г.', '');
    assert.ok(hit?.props['aria-label'].includes(date + ' · Demo · Review'));
    assert.ok(hit.props['aria-label'].includes(lang === 'ru' ? '7,5' : '7.5'));
  }
});
