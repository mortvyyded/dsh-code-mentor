#!/usr/bin/env node
// Code Mentor 0.3.1.1 — B08 isolated headless checks for evidence cards and report completeness.
// Run: CM_WORKSPACE=<W> CM_BROWSER_ENV=<node_modules> CM_CHROMIUM_EXE=<headless-shell> node tests/browser-b08-0.3.1.1.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const P = path.resolve(path.dirname(__filename), '..');
const W = process.env.CM_WORKSPACE ? path.resolve(process.env.CM_WORKSPACE) : P;
const D = path.join(W, 'reports', 'evidence-v0.3.1.1', 'ui', 'b08');
await fs.mkdir(D, { recursive: true });
const env = process.env.CM_BROWSER_ENV || path.join(os.tmpdir(), 'cm-browser-env', 'node_modules');
const exe = process.env.CM_CHROMIUM_EXE;
assert.ok(exe && /headless[_-]shell(?:\.exe)?$/i.test(exe), 'Set CM_CHROMIUM_EXE to dedicated Headless Shell');
const req = createRequire(import.meta.url);
const { chromium } = req(path.join(env, 'playwright-core'));
const client = await fs.readFile(path.join(P, 'client.js'), 'utf8');
const sha = b => createHash('sha256').update(b).digest('hex');
const ISOW = '2026-12-27T22:30:00.000Z';
const FILE = { path: 'src/demo.js', lineCount: 20 };

const makeItem = (id, status, severity, extra = {}) => ({
  id, status, severity,
  claim: `Утверждение ${id}: результат функции не проверяется перед возвратом.`,
  precondition: 'Пользователь передаёт пустой список файлов.',
  action: 'Функция возвращает значение без проверки.',
  effect: 'Возвращается пустой результат без предупреждения.',
  check: 'Запустить функцию с пустым списком и проверить результат.',
  ...extra,
});
const CONFIRMED_REF = { path: FILE.path, from: 2, to: 4, quote: 'function demo(items) {\n  return items[0];\n}', batch: 1 };
const CONFIRMED_REVIEW = { path: FILE.path, from: 2, to: 4, quote: 'return items[0];', batch: 1 };
const SECOND_BATCH_REF = { path: FILE.path, from: 8, to: 10, quote: 'items.forEach(handle);', batch: 2 };
const SECOND_BATCH_REVIEW = { path: FILE.path, from: 8, to: 10, quote: 'items.forEach(handle);', batch: 2 };
const states = {
  confirmed: [
    makeItem('C1', 'verified_code', 'critical', {
      reason: 'review-confirmed', reviewReason: 'Фрагмент кода совпадает с утверждением.',
      fix: 'Добавить проверку пустого массива перед возвратом.',
      evidence: [CONFIRMED_REF], reviewRefs: [CONFIRMED_REVIEW],
    }),
  ],
  multiple: [
    makeItem('C1', 'verified_code', 'major', {
      reason: 'review-confirmed', reviewReason: 'Фрагмент кода совпадает с утверждением.',
      fix: 'Добавить проверку пустого массива.',
      evidence: [CONFIRMED_REF], reviewRefs: [CONFIRMED_REVIEW],
    }),
    makeItem('C2', 'verified_code', 'major', {
      reason: 'review-confirmed', reviewReason: 'Поведение подтверждено вторым пакетом.',
      claim: 'Утверждение C2: обработчик не получает второй элемент списка.',
      fix: 'Исправить индекс в цикле.',
      evidence: [SECOND_BATCH_REF], reviewRefs: [SECOND_BATCH_REVIEW],
    }),
  ],
  questions: [
    makeItem('C1', 'needs_check', 'major', {
      reason: 'review-not-run', check: 'Перепроверить вызов вручную.',
      evidence: [CONFIRMED_REF], requested: [CONFIRMED_REF],
    }),
    makeItem('C2', 'missing_context', 'critical', {
      reason: 'review-missing-context', missing: 'Не передан модуль обработки.',
      requested: [{ from: 1, to: 5, pathHidden: true, pathHash: '0123456789abcdef' }],
    }),
  ],
  removed: [
    makeItem('C1', 'refuted', 'major', {
      reason: 'review-refuted', reviewReason: 'Проверка кода опровергла утверждение.',
      evidence: [CONFIRMED_REF], reviewRefs: [CONFIRMED_REVIEW],
    }),
    makeItem('C2', 'invalid_evidence', 'minor', {
      reason: 'invalid-decision', reviewReason: 'Неполное решение проверки.',
      evidence: [SECOND_BATCH_REF], reviewRefs: [SECOND_BATCH_REVIEW],
    }),
  ],
  mixed: [
    makeItem('C1', 'verified_code', 'critical', {
      reason: 'review-confirmed', reviewReason: 'Фрагмент кода совпадает с утверждением.',
      fix: 'Добавить проверку пустого массива.', evidence: [CONFIRMED_REF], reviewRefs: [CONFIRMED_REVIEW],
    }),
    makeItem('C2', 'verified_code', 'major', {
      reason: 'review-confirmed', reviewReason: 'Поведение подтверждено вторым пакетом.',
      claim: 'Утверждение C2: обработчик не получает второй элемент списка.',
      fix: 'Исправить индекс в цикле.', evidence: [SECOND_BATCH_REF], reviewRefs: [SECOND_BATCH_REVIEW],
    }),
    makeItem('C3', 'needs_check', 'major', {
      reason: 'review-not-run', check: 'Перепроверить вызов вручную.', evidence: [CONFIRMED_REF],
    }),
    makeItem('C4', 'missing_context', 'minor', {
      reason: 'review-missing-context', missing: 'Не передан вспомогательный модуль.',
      requested: [{ from: 11, to: 12, pathHidden: true, pathHash: 'fedcba9876543210' }],
    }),
    makeItem('C5', 'refuted', 'major', {
      reason: 'review-refuted', reviewReason: 'Проверка кода опровергла утверждение.',
      evidence: [CONFIRMED_REF], reviewRefs: [CONFIRMED_REVIEW],
    }),
    makeItem('C6', 'invalid_evidence', 'minor', {
      reason: 'invalid-decision', reviewReason: 'Неполное решение проверки.',
      evidence: [SECOND_BATCH_REF], reviewRefs: [SECOND_BATCH_REVIEW],
    }),
  ],
  empty: [],
};
const STATUSES = ['verified_code', 'reproduced', 'needs_check', 'missing_context', 'refuted', 'invalid_evidence'];

function fixture(stateName, lang) {
  const items = states[stateName].map(item => ({
    ...item,
    claim: lang === 'en' ? item.claim.replace('Утверждение', 'Claim') : item.claim,
  }));
  const counts = Object.fromEntries(STATUSES.map(status => [status, items.filter(x => x.status === status).length]));
  const severe = items.filter(x => x.severity === 'critical' || x.severity === 'major');
  const verifiedSevere = severe.filter(x => x.status === 'verified_code' || x.status === 'reproduced');
  const coverage = {
    plannedFiles: 1, sentFiles: 1, totalSections: 1, sentSections: 1,
    processedFiles: 1, processedSections: 1, complete: true,
  };
  const snapshot = {
    schemaVersion: 1, project: 'Demo', generatedAt: ISOW, files: [FILE], coverage,
    reportId: 'rid-b08',
  };
  const evidence = {
    schemaVersion: 1, snapshot, items,
    uniqueCandidates: items.length, duplicates: 0, totalCandidates: items.length,
    severeHypotheses: severe.length, verifiedSevere: verifiedSevere.length,
    counts, parseErrors: [], modelReportPresent: true,
    structuredStatus: stateName === 'empty' ? 'empty' : 'ok',
    coverage,
    verification: {
      status: 'complete', mode: 'review', attempts: severe.length ? 1 : 0, groups: severe.length ? 1 : 0,
      processed: severe.length, remaining: 0, elapsedMs: 12, inputChars: 120, tokens: null,
    },
  };
  return { evidence, snapshot };
}

function reportFor(lang, stateName) {
  const headings = lang === 'ru'
    ? ['## Файлы, переданные на проверку', '- src/demo.js', '---', '## Вердикт', `Проверка состояния «${stateName}».`, '', '<!-- code-mentor-section: {"id":"findings-1","type":"findings"} -->', '## Итоговые замечания по коду', '- Краткая находка без внутренних кодов.', '- Вторая находка для списка.', '', '1. Пункт первый.', '2. Пункт второй.']
    : ['## Files submitted for review', '- src/demo.js', '---', '## Verdict', `Review of the «${stateName}» state.`, '', '<!-- code-mentor-section: {"id":"findings-1","type":"findings"} -->', '## Code review notes', '- A short finding without internal codes.', '- A second finding for the list.', '', '1. First item.', '2. Second item.'];
  return ['# Demo', '', ...headings, ''].join('\n');
}

import { mount, callJson, callSse, withProject, withBigProject, promptText, candidateBlock, reviewBlock } from './audit-fixture.mjs';

// Actual registered routes and saved Markdown, only the client transport is replayed.
async function routedFixture(state) {
  let result;
  const multi = ['multiple','mixed'].includes(state);
  await (multi ? withBigProject : withProject)(async ({workspace, project}) => {
    const files = multi ? ['src/a.py','src/b.py'] : ['src/hello.py'];
    const lines = ['count = total = 0', 'count += 1', 'def update(key, item):', '    if key == item: return', 'total += 1'];
    await fs.writeFile(path.join(project,files[0]), lines.join('\n') + '\n' + (multi ? 'rum=1\n'.repeat(2999) : ''));
    const increase = (name, line) => ({
      line, status: 'verified_code', claim: 'Рост ' + name + ' 🧪', action: name + ' += 1', effect: 'Рост ' + name,
    });
    const count = increase('count', 2);
    const total = increase('total', 5);
    const guard = { line: 4, status: 'refuted', claim: 'Возможна смена key', action: 'смена key', effect: 'Смена key' };
    const question = { ...count, status: 'needs_check', claim: 'Недостаточно данных о count' };
    const cases = {
      confirmed: [count], multiple: [count, total], questions: [question],
      removed: [guard], mixed: [count, guard, question], empty: [],
    }[state];
    const candidates = cases.map(({ line, claim, action, effect }) => ({
      severity: 'major', claim, precondition: 'При выполнении строки', action, effect, fix: 'Проверить границы',
      evidence: [{ path: files[0], from: line, to: line, quote: lines[line - 1] }],
    }));
    const calls = [];
    const llm = {
      resolveModelInfo: async () => ({ context: { contextWindow:multi ? 32000 : 128000 } }),
      async *stream(opts) {
        const prompt = promptText(opts);
        const review = opts.system.includes('Ты повторно проверяешь');
        calls.push({ stage:review ? 'review' : opts.system.includes('собираешь из них') ? 'synthesis' : 'batch', chars:prompt.length });
        let text = candidateBlock(calls.length === 1 ? candidates : []);
        if (review) {
          const list = JSON.parse(prompt.split('\n').find(line => line.startsWith('{"candidates"'))).candidates;
          text = reviewBlock(list.map(c => ({
            id:c.id, refs:c.evidence, missing:'',
            decision:c.claim.includes('key') ? 'refuted' : c.claim.includes('Недостаточно') ? 'needs_check' : 'confirmed',
            reason:c.claim.includes('key') ? 'Условие key == item защищает смену key' : c.claim,
          })));
        }
        yield {type:'text-delta',index:0,text};
        yield {type:'finish',reason:{kind:'stop'}};
      },
    };
    const routes = mount(workspace, {llm,agentDefaultModel:{currentSelection:()=>({provider:'mock',model:'mock'})}});
    const route = name => routes.find(r => r.path === '/api/code-mentor/' + name);
    const {events,raw} = await callSse(route('audit'), {project:'Demo',files,verifySevere:true});
    const done = events.at(-1);
    assert.equal(done.type, 'done', JSON.stringify(done));
    const saved = (await callJson(route('audit-file'), 'GET', '/api/code-mentor/audit-file?report=' + encodeURIComponent(done.reportPath))).json;
    assert.deepEqual(saved.evidence, done.evidence);
    const evidence = saved.evidence;
    assert.ok(evidence && (multi ? evidence.snapshot.batches.length > 1 : evidence.snapshot.batches.length === 1));
    assert.deepEqual(evidence.items.map(i=>i.status).sort(), cases.map(item => item.status).sort());
    result = {raw,saved,evidence,snapshot:saved.snapshot,files,calls,report:done.finalReport};
  });
  return result;
}

const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--disable-background-networking'] });
const out = { sha256: sha(client), browser: browser.version(), checks: {}, cells: [], errors: [] };
const addCheck = (key, ok, detail) => {
  const row = { key, ok: !!ok, detail };
  (out.checks[key] ||= []).push(row);
  if (!ok) console.log('FAIL', key, detail);
};
const tick = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

async function runCell(lang, width, mode, stateName, shot, routed = null) {
  const { evidence, snapshot } = routed || fixture(stateName, lang);
  const report = routed ? routed.report : reportFor(lang, stateName);
  const auditItem = routed ? routed.saved.audit : {
    reportPath: 'audits/Demo-b08.md', project: 'Demo', title: 'Demo', ts: ISOW,
    mentor: null, linkStatus: 'linked', version: '1', fileCount: 1, reportId: 'rid-b08',
    ratingSource: '', executor: 'human', channel: 'external_ai',
  };
  const p = await browser.newPage({ viewport: { width, height: 900 }, timezoneId: 'Europe/Moscow', locale: lang === 'ru' ? 'ru-RU' : 'en-US', offline: true });
  p.setDefaultTimeout(5000);
  const pageErrors = [];
  p.on('pageerror', e => { pageErrors.push(e.message); out.errors.push(`${lang}/${width}/${mode}/${stateName}: ${e.message}`); });
  await p.setContent(`<style>
    :root{--dsw-alias-bg-base:#18181b;--dsw-alias-bg-layer-1:#242428;--dsw-alias-bg-layer-2:#303036;--dsw-alias-label-primary:#fafafa;--dsw-alias-label-secondary:#c4c4c9;--dsw-alias-brand-primary:#a3c7ff;--dsw-alias-border-l1:#44444a;--dsw-alias-state-success-primary:#75dfac;--dsw-alias-state-warn-primary:#fdb453}
    html,body,#root{height:100%;margin:0}body{font:14px 'Segoe UI',sans-serif;background:#18181b;color:#fafafa}
  </style><div id="root"></div>`);
  for (const k of ['react', 'react-dom']) await p.addScriptTag({ path: path.join(env, k, 'umd', k + '.development.js') });
  await p.evaluate(() => {
    window.__ModuleLoader__ = { load: s => { window.plugin = s; } };
    window.copies = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => window.copies.push(t) } });
  });
  await p.addScriptTag({ content: client });
  await p.evaluate(async ({ lang, mode, stateName, evidence, snapshot, report, auditItem, width, routed }) => {
    let dict, Page;
    const locale = { register: (_, d) => { dict = d; }, bind: () => k => dict[lang][k], getSnapshot: () => ({ active: lang }) };
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    const files = routed ? routed.files.map(path => ({ path, lines: 10, chars: 200, status: 'new' })) : [{ path: 'src/demo.js', lines: 20, chars: 420, status: 'new' }];
    const auditFile = routed ? routed.saved : { audit: auditItem, text: report, version: '1', snapshot, evidence, reportPath: auditItem.reportPath };
    window.fetch = async (url, init = {}) => {
      const u = new URL(url, 'https://test.invalid');
      const k = u.pathname.split('/').pop();
      if (init.method === 'POST' && k === 'audit') {
        const body = { type: 'done', snapshot, evidence, finalReport: report, reportPath: auditItem.reportPath, reportId: 'rid-b08', generatedAt: '2026-12-27T22:30:00.000Z', documentReady: true, warnings: [] };
        const stream = new ReadableStream({ start(c) {
          const bytes = new TextEncoder().encode(routed ? routed.raw : 'data: ' + JSON.stringify(body) + '\n\n');
          // P03: a real UTF-8 continuation byte and a service marker cross reads.
          const cuts = new Set([0, bytes.length]);
          const multi = bytes.indexOf(240);
          const marker = bytes.indexOf(60);
          if (multi >= 0) cuts.add(multi + 1);
          if (marker >= 0) cuts.add(marker + 5);
          for (let i = 1; i < bytes.length; i += 97) cuts.add(i);
          const sorted = [...cuts].sort((a,b) => a-b);
          for (let i = 1; i < sorted.length; i++) c.enqueue(bytes.slice(sorted[i-1], sorted[i]));
          window.byteProbe = { multi, marker };
          c.close();
        } });
        return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
      }
      if (k === 'summary') return json({ projectCount: 1, total: 1 });
      if (k === 'model-settings') return json({
        dsh: { available: true, selection: { provider: 'deepseek-official', model: 'deepseek-flash' } },
        catalog: { available: true, providers: [{ id: 'deepseek-official', name: 'DeepSeek Official', models: [{ id: 'deepseek-flash', name: 'DeepSeek Flash' }] }], failures: [] },
        preference: null,
        effective: { status: 'ready', source: 'dsh', provider: 'deepseek-official', providerName: 'DeepSeek Official',
          model: 'deepseek-flash', modelName: 'DeepSeek Flash', reasoningEffort: null, reasoningEffortName: null,
          reasoningEffortSource: 'unknown', issue: null },
      });
      if (k === 'projects') return json({ projects: [{ name: 'Demo', path: 'Demo', exists: true }] });
      if (k === 'project-files') return json({ files, limits: { supported: true, maxTotalChars: 2000000, maxBatches: 16 } });
      if (k === 'audits') return json({ audits: [auditItem] });
      if (k === 'audit-file') return json(auditFile);
      if (k === 'audit-rate') return json({ ok: true, report: auditItem, dashboard: { ok: true } });
      throw Error('Missing fixture ' + k);
    };
    const plugin = window.plugin;
    plugin.factory(() => React).apply({
      get: k => k === 'locale' ? locale : null, effect: f => f(),
      slots: { inject: (_, f) => f(), register: (s, c) => { if (s.name === 'main') Page = c; } },
    });
    ReactDOM.createRoot(document.querySelector('#root')).render(React.createElement(Page));
  }, { lang, mode, stateName, evidence, snapshot, report, auditItem, width, routed });
  await p.locator('.cm-root').waitFor();
  await p.locator('.cm-mode-btn').nth(1).click();
  if (mode === 'saved') {
    await p.locator('.cm-audit-history-open').first().waitFor();
    await p.locator('.cm-audit-history-open').first().click();
  } else {
    await p.locator('.cm-audit-file').first().waitFor();
    await p.locator('.cm-audit-file').first().click();
    await tick(p);
    const runBtn = p.locator('.cm-audit-actions .cm-btn-primary').first();
    await runBtn.waitFor();
    await p.waitForFunction(() => { const b = document.querySelector('.cm-audit-actions .cm-btn-primary'); return b && !b.disabled; });
    await runBtn.click();
  }
  await p.locator('.cm-evidence').waitFor();
  await p.locator('.cm-audit-doc').first().waitFor();
  await tick(p);
  await p.waitForTimeout(60);
  const collapsed = p.locator('.cm-evidence-collapsed > summary');
  if (await collapsed.count()) {
    await collapsed.first().click();
    await tick(p);
  }

  const key = (routed ? 'handler:' : 'fixture:') + `${lang}:${width}:${mode}:${stateName}`;
  const meta = await p.evaluate(({ lang, stateName }) => {
    const scope = document.querySelector('.cm-result') || document.body;
    const evidenceEl = document.querySelector('.cm-evidence');
    const visible = el => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
    };
    const textOf = el => (el ? (el.innerText || '').replace(/\s+/g, ' ').trim() : '');
    const allText = textOf(scope);
    const attrs = [];
    for (const el of scope.querySelectorAll('[aria-label],[title],[alt],[placeholder]')) {
      for (const name of ['aria-label', 'title', 'alt', 'placeholder']) {
        const v = el.getAttribute(name);
        if (v) attrs.push(v);
      }
    }
    const ariaDesc = [];
    for (const el of scope.querySelectorAll('[aria-describedby]')) {
      for (const id of (el.getAttribute('aria-describedby') || '').split(/\s+/)) {
        const target = id && document.getElementById(id);
        if (target) ariaDesc.push(textOf(target));
      }
    }
    const buttons = [...scope.querySelectorAll('button,summary,[role=button]')].filter(visible).map(b => textOf(b) || b.getAttribute('aria-label') || '');
    const cards = [...evidenceEl.querySelectorAll('.cm-evidence-card')].map(c => ({
      status: c.getAttribute('data-status'), severity: c.getAttribute('data-severity'),
      head: textOf(c.querySelector('.cm-evidence-head')), claim: textOf(c.querySelector('.cm-evidence-claim')),
      text: textOf(c), id: textOf(c.querySelector('.cm-evidence-id')),
    }));
    const groups = [...evidenceEl.querySelectorAll('.cm-evidence-group')].map(g => ({
      heading: textOf(g.querySelector('h4')), cards: g.querySelectorAll('.cm-evidence-card').length,
    }));
    const collapsedSummary = textOf(evidenceEl.querySelector('.cm-evidence-collapsed > summary'));
    const collapsedCards = evidenceEl.querySelectorAll('.cm-evidence-collapsed .cm-evidence-card').length;
    const emptyText = [...evidenceEl.querySelectorAll(':scope > p.cm-note')].map(textOf);
    const statusNotes = [...evidenceEl.querySelectorAll('p[role=status]')].map(textOf);
    const title = textOf(evidenceEl.querySelector('h3'));
    const sections = [...scope.querySelectorAll('.cm-audit-doc-section')].map(s => ({ id: s.id, title: textOf(s.querySelector('.cm-audit-doc-heading')) }));
    const headings = [...scope.querySelectorAll('.cm-audit-doc-heading')].map(textOf);
    const docText = textOf(scope.querySelector('.cm-audit-doc'));
    return {
      lang, stateName, evidenceFound: !!evidenceEl && visible(evidenceEl), title,
      invalidNote: allText.includes('не прошли проверку') || allText.includes('failed validation') || allText.includes('повреждён') || allText.includes('damaged'),
      cards, groups, collapsedSummary, collapsedCards, emptyText, statusNotes, attrs, ariaDesc, buttons, sections, headings, docText, allText,
      docHeading: textOf(scope.querySelector('.cm-audit-doc h2, .cm-audit-doc h1')),
    };
  }, { lang, stateName });

  const fixtureItems = routed ? evidence.items : states[stateName];
  const mainCount = fixtureItems.filter(i => ['verified_code', 'reproduced'].includes(i.status)).length;
  const questionCount = fixtureItems.filter(i => ['needs_check', 'missing_context'].includes(i.status)).length;
  const collapsedCount = fixtureItems.filter(i => ['refuted', 'invalid_evidence'].includes(i.status)).length;
  const confirmedOnly = stateName === 'confirmed';
  const expectedCards = fixtureItems.length;

  const surface = [meta.allText, ...meta.attrs, ...meta.ariaDesc, ...meta.buttons].join('\n');
  // Category names in EN may legitimately include "Critical" (display label), so only raw lowercase codes/placeholders are forbidden.
  const forbiddenPatterns = [
    ['placeholder-index', /\{\s*index\s*\}/i],
    ['placeholder-total', /\{\s*total\s*\}/i],
    ['placeholder-any', /\{[A-Za-z_][A-Za-z0-9_]*\}/],
    ['raw-status', /\b(?:verified_code|needs_check|missing_context|invalid_evidence)\b/],
    ['raw-status-reproduced', /\breproduced\b/],
    ['raw-severity', /\b(?:critical|major|minor|suggestion)\b/],
    ['raw-reason', /\breview-[a-z-]+\b/],
    ['raw-field', /\b(?:schemaVersion|uniqueCandidates|severeHypotheses|verifiedSevere|structuredStatus|reviewRefs|pathHidden)\b/],
    ['undefined-value', /\bundefined\b/],
    ['null-value', /\bnull\b/],
    ['nan-value', /\bNaN\b/],
    ['template-key', /\baudit(?:Evidence|Report|Verify)[A-Z][A-Za-z]+\b/],
    ['broken-template', /(?:^|\s)\{[a-zA-Z]+\}(?:\s|$)/],
  ];
  const found = [];
  for (const [name, re] of forbiddenPatterns) {
    const m = surface.match(re);
    if (m) found.push({ name, match: m[0], context: surface.slice(Math.max(0, m.index - 60), m.index + 80).replace(/\s+/g, ' ') });
  }

  // Contradiction: reported card counts must equal fixture counts and group labels.
  const groupMain = meta.groups.find(g => /^\(?\d|\(/.test(g.heading) && meta.groups.length >= 1);
  const actualMain = meta.cards.filter(c => c.status === 'verified_code' || c.status === 'reproduced').length;
  const actualQuestions = meta.cards.filter(c => c.status === 'needs_check' || c.status === 'missing_context').length;
  const actualCollapsed = meta.cards.filter(c => c.status === 'refuted' || c.status === 'invalid_evidence').length;
  const groupChecks = meta.groups.every(g => {
    const m = g.heading.match(/\((\d+)\)\s*$/);
    return m && Number(m[1]) === g.cards;
  });
  const collMatch = meta.collapsedSummary.match(/\((\d+)\)\s*$/);
  const collapsedCountLabelOk = !meta.collapsedSummary || (collMatch && Number(collMatch[1]) === meta.collapsedCards);

  const claimsMissing = fixtureItems.filter(item => {
    const card = meta.cards.find(c => c.id === item.id);
    return !card || !card.claim;
  }).length;
  const fixExpected = fixtureItems.filter(i => ['verified_code','reproduced'].includes(i.status) && i.fix);
  const fixShown = fixExpected.filter(i => (meta.cards.find(c => c.id === i.id) || {}).text?.includes(i.fix)).length;

  // Focus transition without relying on literal heading "Находки": click the findings jump control by class/label when present.
  let focusResult = { available: false };
  const jump = p.locator('.cm-audit-doc-tools .cm-btn-primary').first();
  if (await jump.count()) {
    await jump.scrollIntoViewIfNeeded();
    await jump.click();
    await tick(p);
    focusResult = await p.evaluate(() => {
      const target = document.querySelector('[id^="cm-findings-"]');
      const active = document.activeElement;
      return {
        available: true,
        targetFound: !!target,
        targetHasClass: !!(target && target.classList.contains('is-findings')),
        focusedTarget: !!(target && active === target),
        activeId: active ? active.id : '',
        activeTag: active ? active.tagName : '',
        heading: target ? (target.querySelector('.cm-audit-doc-heading')?.textContent || '').trim() : '',
      };
    });
  }

  // Copy control from the rendered result and verify copied text for placeholders/internal codes.
  let copyText = '';
  const copyBtn = p.locator('.cm-result button').filter({ hasText: /Копировать отчёт|Copy report/i }).first();
  if (await copyBtn.count()) {
    await copyBtn.click();
    await tick(p);
    copyText = (await p.evaluate(() => window.copies[window.copies.length - 1] || '')) || '';
  }
  let copyFound = [];
  if (copyText) {
    for (const [name, re] of forbiddenPatterns) {
      const m = copyText.match(re);
      if (m) copyFound.push({ name, match: m[0] });
    }
  }

  const expectedHeadingLang = lang === 'ru'
    ? { title: 'Проверка доказательств', main: 'Основные находки', questions: 'Вопросы на проверку', collapsed: 'Снятые и отклонённые', empty: 'Структурированный список находок пуст' }
    : { title: 'Evidence check', main: 'Main findings', questions: 'Questions to verify', collapsed: 'Dismissed and rejected', empty: 'The structured findings list is empty' };
  // Fall back to loose marker checks if labels differ across locale revisions.
  const titleOk = meta.title.length > 0 && !/\{/.test(meta.title);
  const groupsConsistent = groupChecks && collapsedCountLabelOk && meta.cards.length === expectedCards;
  const mainOk = actualMain === mainCount && actualQuestions === questionCount && actualCollapsed === collapsedCount;
  const emptyOk = stateName !== 'empty' || (meta.cards.length === 0 && meta.emptyText.length > 0 && /пуст|empty/i.test(meta.emptyText.join(' ')));
  const bytes = await p.evaluate(() => window.byteProbe || null);
  const byteOk = !routed || mode !== 'fresh' || (bytes && bytes.marker >= 0
    && (!mainCount || (bytes.multi >= 0 && copyText.includes('🧪'))) && !copyText.includes('\uFFFD'));
  const copiedOk = copyText.length > 0 && copyFound.length === 0 && (!routed
    || copyText.trim() === report.replace(/^<!-- code-mentor-section:.*-->\s*/, '').trim());
  const jumpRequired = stateName !== 'empty';
  const focusOk = jumpRequired ? (focusResult.available && focusResult.targetFound && focusResult.targetHasClass && focusResult.focusedTarget) : !focusResult.available;
  const expectedFindingsTitle = routed ? 'Проверка доказательств' : lang === 'ru' ? 'Итоговые замечания по коду' : 'Code review notes';
  const sectionsContainEvidence = !jumpRequired || focusResult.heading === expectedFindingsTitle;

  let shotPath = '';
  if (shot) {
    shotPath = path.join(D, `${lang}-${width}-${mode}-${stateName}.png`);
    await p.locator('.cm-result').first().screenshot({ path: shotPath }).catch(() => {});
  }

  const cell = {
    key, lang, width, mode, state: stateName, shot: shotPath,
    checks: {
      evidenceValidRendered: meta.evidenceFound && !meta.invalidNote,
      forbidden: found,
      forbiddenOk: found.length === 0,
      cards: meta.cards.length, expectedCards,
      groups: meta.groups, main: actualMain, mainExpected: mainCount, questionsExpected: questionCount, collapsedExpected: collapsedCount,
      groupsConsistent, mainOk, emptyOk, copiedOk, copyLength: copyText.length, copyFound,
      focus: focusResult, focusOk, sectionsContainEvidence, byteOk, bytes, calls: routed?.calls, batches: evidence.snapshot?.batches?.length,
      fixExpected: fixExpected.length, fixShown, claimsMissing,
      title: meta.title, titleOk,
      buttons: meta.buttons.slice(0, 12),
      sampleText: meta.allText.slice(0, 500),
    },
    ok: byteOk && sectionsContainEvidence && meta.evidenceFound && !meta.invalidNote && found.length === 0 && groupsConsistent && mainOk && emptyOk && copiedOk && focusOk && fixShown === fixExpected.length && claimsMissing === 0 && titleOk,
  };
  out.cells.push(cell);
  addCheck(key, cell.ok, JSON.stringify(cell.checks));
  await p.close();
}

try {
  const stateList = ['confirmed', 'multiple', 'questions', 'removed', 'mixed', 'empty'];
  const real = {};
  for (const state of stateList) real[state] = await routedFixture(state);
  // Full cross product for assertions; screenshots for mixed across all combinations and all states for RU 1120 saved.
  for (const lang of ['ru', 'en']) {
    for (const width of [720, 1120]) {
      for (const mode of ['fresh', 'saved']) {
        for (const stateName of stateList) {
          const shot = (stateName === 'mixed') || (lang === 'ru' && width === 1120 && mode === 'saved');
          await runCell(lang, width, mode, stateName, false);
          await runCell(lang, width, mode, stateName, shot, real[stateName]);
        }
      }
    }
  }
} catch (e) {
  addCheck('B08', false, String(e && e.stack || e));
}
await browser.close();
const all = Object.values(out.checks).flat();
out.summary = { cells: out.cells.length, total: all.length, failed: all.filter(x => !x.ok).length };
await fs.writeFile(path.join(D, 'b08-browser-0.3.1.1.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ summary: out.summary, failed: all.filter(x => !x.ok).map(x => x.key), errors: out.errors }, null, 2));
process.exit(out.summary.failed || out.errors.length || out.cells.length !== 96 ? 1 : 0);
