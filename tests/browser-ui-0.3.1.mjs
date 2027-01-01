#!/usr/bin/env node
// Code Mentor 0.3.1 — isolated headless UI acceptance (U01–U11).
// Run: CM_WORKSPACE=<W> CM_BROWSER_ENV=<node_modules> CM_CHROMIUM_EXE=<headless-shell> node tests/browser-ui-0.3.1.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const __filename = fileURLToPath(import.meta.url);
const P = path.resolve(path.dirname(__filename), '..');
const W = process.env.CM_WORKSPACE ? path.resolve(process.env.CM_WORKSPACE) : P;
const D = path.join(W, 'reports', 'evidence-v0.3.1', 'ui');
await fs.mkdir(D, { recursive: true });
const { buildSummary } = await import(pathToFileURL(path.join(P, 'lib/summary.js')));
const env = process.env.CM_BROWSER_ENV || path.join(os.tmpdir(), 'cm-browser-env', 'node_modules');
const exe = process.env.CM_CHROMIUM_EXE
  || '';
assert.ok(/headless[_-]shell(?:\.exe)?$/i.test(exe), 'Set CM_CHROMIUM_EXE to dedicated Headless Shell');
const req = createRequire(import.meta.url);
const { chromium } = req(path.join(env, 'playwright-core'));
const client = await fs.readFile(path.join(P, 'client.js'), 'utf8');
const sha = b => createHash('sha256').update(b).digest('hex');
const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--disable-background-networking'] });
const out = { sha256: sha(client), browser: browser.version(), checks: {}, errors: [] };
const check = (id, name, ok, detail = '') => {
  const row = { id, name, ok: !!ok, detail };
  (out.checks[id] ||= []).push(row);
  if (!ok) console.log('FAIL', id, name, detail);
};
const rows = Array.from({ length: 12 }, (_, i) => ({
  project: i < 6 ? 'Demo' : 'Other', topic: `Topic ${String(i).padStart(2, '0')}`,
  kind: 'quiz', ts: '2026-12-20T10:00:00Z', mentor: i === 0 ? 0 : 8, learner: 4 + (i % 3),
  review_next: '2026-12-20', notes: 'synthetic',
}));
const summary = buildSummary(rows, { today: '2026-12-28' });
const paths = ['src/alpha/main.js', 'src/bravo/with space/main.js', '\u0441\u0440\u043e\u0447\u043d\u043e.js',
  ...Array.from({ length: 18 }, (_, i) => `src/folder${i}/${'long-name-'.repeat(8)}${i}.js`)];
const reportMarkdown = [
  '# Demo', '',
  '<!-- code-mentor-audit: {"version":2,"reportId":"rid-ui","files":[{"path":"src/demo.js","ranges":["1-4"]}]} -->',
  '## \u0424\u0430\u0439\u043b\u044b, \u043f\u0435\u0440\u0435\u0434\u0430\u043d\u043d\u044b\u0435 \u043d\u0430 \u043f\u0440\u043e\u0432\u0435\u0440\u043a\u0443', '- src/demo.js', '---',
  '## \u0412\u0435\u0440\u0434\u0438\u043a\u0442', 'Synthetic verdict', '', '## \u041d\u0430\u0445\u043e\u0434\u043a\u0438',
  '- First bullet', '- Second bullet', '', '1. One', '2. Two', '', '### \u041f\u0440\u0438\u043c\u0435\u0440',
  '```js', '# not a heading', '- not a list', '```',
].join('\n');
const auditItem = {
  reportPath: 'audits/Demo.md', project: 'Demo', title: 'Demo', ts: '2026-12-27T22:30:00Z',
  mentor: 8, linkStatus: 'linked', version: '1', fileCount: 1, reportId: 'rid-ui',
  ratingSource: 'human', executor: 'human', channel: 'external_ai',
};
const auditFile = { audit: auditItem, text: reportMarkdown, version: '1' };
const files = paths.map((p, i) => ({ path: p, lines: 25, chars: 450, status: i < 2 ? 'audited' : 'new' }));
const loaded = async (lang = 'ru', opts = {}) => {
  const p = await browser.newPage({ viewport: { width: 1120, height: 768 }, timezoneId: 'Europe/Moscow',
    locale: lang === 'ru' ? 'ru-RU' : 'en-US', offline: true, hasTouch: !!opts.touch });
  p.setDefaultTimeout(4000);
  p.on('pageerror', e => out.errors.push(e.message));
  if (opts.reducedMotion) await p.emulateMedia({ reducedMotion: opts.reducedMotion });
  await p.setContent(`<style>
    :root{--dsw-alias-bg-base:#18181b;--dsw-alias-bg-layer-1:#242428;--dsw-alias-bg-layer-2:#303036;--dsw-alias-label-primary:#fafafa;--dsw-alias-label-secondary:#c4c4c9;--dsw-alias-brand-primary:#a3c7ff;--dsw-alias-border-l1:#44444a;--dsw-alias-state-success-primary:#75dfac;--dsw-alias-state-warn-primary:#fdb453}
    html,body,#root{height:100%;margin:0}body{font:14px 'Segoe UI',sans-serif;background:#18181b;color:#fafafa}
  </style><div id="root"></div>`);
  for (const k of ['react', 'react-dom']) await p.addScriptTag({ path: path.join(env, k, 'umd', k + '.development.js') });
  await p.evaluate(() => {
    window.__ModuleLoader__ = { load: s => { window.plugin = s; } };
    window.copies = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => window.copies.push(t) } });
    Element.prototype.__smooth = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (arg) {
      window.__scrollCalls = window.__scrollCalls || [];
      window.__scrollCalls.push(arg && typeof arg === 'object' ? (arg.behavior || '') : '');
      return original.call(this, arg);
    };
  });
  await p.addScriptTag({ content: client });
  await p.evaluate(async ({ lang, summary, paths, files, auditItem, auditFile, opts }) => {
    let dict, Page;
    const locale = { register: (_, d) => { dict = d; }, bind: () => k => dict[lang][k], getSnapshot: () => ({ active: lang }) };
    window.__posts = [];
    window.__rateRelease = null;
    window.__rateGate = null;
    window.__failRate = false;
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    window.fetch = async (url, init = {}) => {
      const u = new URL(url, 'https://test.invalid');
      const k = u.pathname.split('/').pop();
      if (init.method === 'POST' && k === 'audit-rate') {
        const body = JSON.parse(init.body || '{}');
        window.__posts.push(body);
        if (body.mentor !== undefined && window.__rateGate) await window.__rateGate;
        if (window.__failRate) return json({ error: 'busy', message: 'Server rejected' }, 503);
        const updated = { ...auditItem, mentor: body.mentor ?? auditItem.mentor, ratingSource: body.ratingSource || auditItem.ratingSource };
        return json({ ok: true, report: updated, dashboard: { ok: true } });
      }
      if (k === 'summary') return json(opts.summary || summary);
      if (k === 'model-settings') return json({
        dsh: { available: true, selection: { provider: 'deepseek-official', model: 'deepseek-flash' } },
        catalog: { available: true, providers: [{ id: 'deepseek-official', name: 'DeepSeek Official', models: [{ id: 'deepseek-flash', name: 'DeepSeek Flash' }] }], failures: [] },
        preference: null,
        effective: { status: 'ready', source: 'dsh', provider: 'deepseek-official', providerName: 'DeepSeek Official',
          model: 'deepseek-flash', modelName: 'DeepSeek Flash', reasoningEffort: null, reasoningEffortName: null,
          reasoningEffortSource: 'unknown', issue: null },
      });
      if (k === 'projects') return json({ projects: [{ name: 'Demo', path: 'Demo', exists: true }] });
      if (k === 'project-files') return json({ files: opts.partialFiles ? files.slice(0, 3) : files,
        limits: { supported: true, maxTotalChars: 2000000, maxBatches: 16 } });
      if (k === 'audits') return json({ audits: [opts.document?.audit || auditItem] });
      if (k === 'audit-file') return json(opts.document || auditFile);
      throw Error('Missing fixture ' + k);
    };
    const plugin = window.plugin;
    plugin.factory(() => React).apply({
      get: k => k === 'locale' ? locale : null, effect: f => f(),
      slots: { inject: (_, f) => f(), register: (s, c) => { if (s.name === 'main') Page = c; } },
    });
    ReactDOM.createRoot(document.querySelector('#root')).render(React.createElement(Page));
  }, { lang, summary, paths, files, auditItem, auditFile, opts });
  await p.locator('.cm-root').waitFor();
  return p;
};
const tick = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
const openAudit = async p => {
  await p.locator('.cm-mode-btn').nth(1).click();
  await p.locator('.cm-audit-history-open').first().click();
  await p.locator('.cm-audit-doc').waitFor();
  await tick(p);
};

// U01 tablists
try {
  const p = await loaded('ru');
  const tabs = p.locator('.cm-tabs .cm-tab');
  const first = tabs.first(), second = tabs.nth(1);
  const ids = await p.evaluate(() => {
    const list = document.querySelector('.cm-tabs');
    const tabs = [...list.querySelectorAll('[role=tab]')];
    return { listRole: list.getAttribute('role'), ids: tabs.map(t => ({ id: t.id, controls: t.getAttribute('aria-controls'),
      selected: t.getAttribute('aria-selected'), tabindex: t.getAttribute('tabindex') })) };
  });
  const panelIds = await p.evaluate(() => [...document.querySelectorAll('[role=tabpanel]')].map(x => x.id));
  await first.focus();
  await p.keyboard.press('ArrowRight');
  const moved = await second.evaluate(e => document.activeElement === e);
  await p.keyboard.press('End');
  const endActive = await second.evaluate(e => document.activeElement === e);
  await p.keyboard.press('Home');
  const homeActive = await first.evaluate(e => document.activeElement === e);
  await p.keyboard.press('ArrowRight');
  const beforeActivate = await second.evaluate(e => document.activeElement === e && e.getAttribute('aria-selected') === 'false');
  await p.keyboard.press('Enter');
  const activated = await second.evaluate(e => document.activeElement === e && e.getAttribute('aria-selected') === 'true');
  const panelId = await second.getAttribute('aria-controls');
  const panelVisible = await p.evaluate(id => {
    const panel = document.getElementById(id);
    return !!panel && !panel.hidden && panel.getAttribute('role') === 'tabpanel';
  }, panelId);
  const modeList = await p.evaluate(() => {
    const list = document.querySelector('.cm-mode-tabs');
    const tabs = [...list.querySelectorAll('[role=tab]')];
    return { role: list.getAttribute('role'), ids: tabs.map(t => ({ id: t.id, controls: t.getAttribute('aria-controls'), selected: t.getAttribute('aria-selected') })) };
  });
  check('U01', 'page tablist ids/controls/selected', ids.listRole === 'tablist' && ids.ids.every(x => x.id && x.controls && panelIds.includes(x.controls)), JSON.stringify(ids));
  check('U01', 'arrow/Home/End/activation', moved && endActive && homeActive && beforeActivate && activated && panelVisible);
  check('U01', 'mode tablist unique linked ids', modeList.role === 'tablist' && modeList.ids.every(x => x.id && x.controls));
  await p.close();
} catch (e) { check('U01', 'threw', false, String(e)); }

// U02/U08 paths, geometry, targets
try {
  const p = await loaded('ru');
  await p.locator('.cm-mode-btn').nth(1).click();
  await p.locator('.cm-audit-file').first().waitFor();
  const before = await p.evaluate(() => {
    const rows = [...document.querySelectorAll('.cm-audit-file')].slice(0, 6);
    return rows.map(r => { const b = r.getBoundingClientRect(); return { y: b.y, h: b.height }; });
  });
  await p.locator('.cm-audit-file').nth(3).focus();
  await tick(p);
  const after = await p.evaluate(() => {
    const rows = [...document.querySelectorAll('.cm-audit-file')].slice(0, 6);
    return rows.map(r => { const b = r.getBoundingClientRect(); return { y: b.y, h: b.height }; });
  });
  const stable = before.every((r, i) => Math.abs(r.h - after[i].h) <= 1);
  const normal = await p.locator('.cm-audit-file').nth(3).evaluate(e => e.getAttribute('aria-label'));
  const pathText = await p.locator('.cm-audit-file').nth(3).locator('.cm-audit-file-path').textContent();
  check('U02', 'focus keeps row heights', stable, JSON.stringify({ before, after }));
  check('U02', 'full path exact in aria/text', normal.includes(paths[3]) && pathText === paths[3], pathText);
  const geometry = await p.evaluate(() => {
    const all = [...document.querySelectorAll('.cm-root *')];
    const buttons = all.filter(e => (e.tagName === 'BUTTON' || e.getAttribute('role') === 'button') && e.offsetParent !== null);
    const smallTargets = buttons.filter(e => { const r = e.getBoundingClientRect(); return r.width < 24 || r.height < 24; }).map(e => e.className + ':' + e.textContent.trim().slice(0, 20));
    const smallFonts = all.filter(e => e.offsetParent !== null && e.children.length === 0 && e.textContent.trim() &&
      parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.className + ':' + e.textContent.trim().slice(0, 20));
    return { smallTargets, smallFonts };
  });
  check('U08', 'no small interactive targets', geometry.smallTargets.length === 0, JSON.stringify(geometry.smallTargets.slice(0, 8)));
  check('U08', 'no functional font under 12px', geometry.smallFonts.length === 0, JSON.stringify(geometry.smallFonts.slice(0, 8)));
  await p.close();
} catch (e) { check('U02', 'threw', false, String(e)); }

// U03 reduced motion + U04 press/hover + U05 toast/U06/U07/U10 on report
try {
  const p = await loaded('ru', { reducedMotion: 'reduce' });
  await openAudit(p);
  const reduceCss = await p.evaluate(() => {
    const e = document.querySelector('.cm-audit-doc');
    return { mq: matchMedia('(prefers-reduced-motion: reduce)').matches, transition: getComputedStyle(e).transitionDuration };
  });
  check('U03', 'reduced motion media + no long transitions', reduceCss.mq && /0s|1e-0[56]s|0\.001ms/.test(reduceCss.transition), JSON.stringify(reduceCss));
  // U10 report semantics
  const sem = await p.evaluate(() => {
    const doc = document.querySelector('.cm-audit-doc');
    return {
      headings: [...doc.querySelectorAll('h1,h2,h3,h4')].map(h => h.tagName + ':' + h.textContent.trim()),
      ul: doc.querySelectorAll('ul').length, ol: doc.querySelectorAll('ol').length,
      li: doc.querySelectorAll('li').length, code: [...doc.querySelectorAll('code,pre')].map(x => x.textContent).join('\n'),
      h3list: [...doc.querySelectorAll('h3')].length,
    };
  });
  check('U10', 'heading hierarchy and lists', sem.headings.some(h => h.startsWith('H3')) && sem.ul >= 1 && sem.ol >= 1 && sem.li >= 4, JSON.stringify(sem));
  check('U10', 'code keeps literal # and -', sem.code.includes('# not a heading') && sem.code.includes('- not a list'), sem.code.slice(0, 80));
  // U07 files disclosure
  const trigger = p.locator('.cm-audit-doc button[aria-expanded]').first();
  let trigAria = '';
  if (await trigger.count()) {
    await trigger.focus();
    const controls = await trigger.getAttribute('aria-controls');
    const targetExistsClosed = await p.evaluate(id => !!document.getElementById(id), controls);
    await trigger.click();
    await tick(p);
    const expanded = await trigger.getAttribute('aria-expanded');
    const targetVisible = await p.evaluate(id => { const e = document.getElementById(id); return !!e && !e.hidden && e.getBoundingClientRect().height > 0; }, controls);
    const listId = await trigger.getAttribute('aria-controls');
    await p.locator(`#${listId.replace(/[^a-zA-Z0-9_-]/g, '\\$&')}`).focus();
    await trigger.evaluate(e => e.click());
    await tick(p);
    const collapsed = await trigger.getAttribute('aria-expanded');
    const returned = await trigger.evaluate(e => document.activeElement === e);
    trigAria = JSON.stringify({ controls, targetExistsClosed, expanded, targetVisible, collapsed });
    const trigName = await trigger.evaluate(e => e.getAttribute('aria-label') || e.innerText);
    check('U07', 'files disclosure linked and focus returns', targetExistsClosed && expanded === 'true' && targetVisible && collapsed === 'false' && returned && !!trigName, trigAria);
  } else check('U07', 'files trigger found', false);
  // U06 invalid rating error linkage
  const ratingInput = p.locator('.cm-audit-rate-input').first();
  await ratingInput.fill('99');
  await p.locator('.cm-audit-rate-row .cm-btn').first().click();
  await tick(p);
  const errRating = await ratingInput.evaluate(e => ({ invalid: e.getAttribute('aria-invalid'), describedby: e.getAttribute('aria-describedby'),
    hintExists: !!document.getElementById((e.getAttribute('aria-describedby') || '').split(/\s+/)[0]) }));
  check('U06', 'invalid rating linked to field', errRating.invalid === 'true' && errRating.describedby && errRating.hintExists, JSON.stringify(errRating));
  // double submit with held response
  await p.evaluate(() => { window.__rateGate = new Promise(r => { window.__rateRelease = r; }); });
  await ratingInput.fill('7.5');
  const saveBtn = p.locator('.cm-audit-rate-row .cm-btn').first();
  await saveBtn.click();
  await tick(p);
  const saving = await saveBtn.evaluate(e => ({ disabled: e.disabled, busy: e.getAttribute('aria-busy'), name: e.textContent.trim() }));
  await saveBtn.evaluate(e => { if (!e.disabled) e.click(); });
  await ratingInput.press('Enter').catch(() => {});
  await p.evaluate(() => window.__rateRelease());
  await p.waitForFunction(() => {
    const b = document.querySelector('.cm-audit-rate-row .cm-btn');
    return b && !b.disabled;
  });
  await tick(p);
  const posts = await p.evaluate(() => window.__posts.filter(x => x.mentor !== undefined).length);
  check('U06', 'saving busy name and single POST', saving.disabled && saving.busy === 'true' && saving.name && !/^[.…\s]+$/.test(saving.name) && posts === 1, JSON.stringify({ saving, posts }));
  // U05 toast persistence/pause
  await p.locator('.cm-audit-copy, button').filter({ hasText: /Копировать отчёт|Copy report/ }).first().click();
  await tick(p);
  const toast1 = await p.locator('.cm-toast').evaluate(e => ({ text: e.textContent.trim(), live: e.closest('[aria-live]')?.getAttribute('aria-live'), role: e.closest('[role]')?.getAttribute('role') })).catch(() => null);
  await p.locator('.cm-toast').hover();
  await p.waitForTimeout(5200);
  const toastHovered = await p.locator('.cm-toast').count();
  await p.mouse.move(1, 1);
  await p.waitForTimeout(5400);
  const toastGone = await p.locator('.cm-toast').count();
  check('U05', 'toast live region persists on hover then clears', toast1 && /polite/.test(toast1.live || '') && toastHovered === 1 && toastGone === 0, JSON.stringify({ toast1, toastHovered, toastGone }));
  // U04 pressed state styles without layout shift
  const btn = p.locator('.cm-audit-rate-row .cm-btn').first();
  await btn.scrollIntoViewIfNeeded();
  const normalStyle = await btn.evaluate(e => { const s = getComputedStyle(e); return { filter: s.filter, shadow: s.boxShadow, h: e.getBoundingClientRect().height }; });
  const box = await btn.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await tick(p);
  const pressedStyle = await btn.evaluate(e => { const s = getComputedStyle(e); return { filter: s.filter, shadow: s.boxShadow, h: e.getBoundingClientRect().height,
    active: e.matches(':active'), disabled: e.disabled }; });
  await p.mouse.up();
  check('U04', 'pressed state visible no shift', pressedStyle.h === normalStyle.h &&
    (pressedStyle.filter !== normalStyle.filter || pressedStyle.shadow !== normalStyle.shadow), JSON.stringify({ normalStyle, pressedStyle }));
  await p.close();
} catch (e) { check('U03', 'threw', false, String(e)); }

// U09 chart + U11 lists + U01 mode keyboard
try {
  const p = await loaded('ru');
  // U01 mode arrow keyboard
  const m = p.locator('.cm-mode-btn').first();
  await m.focus(); await p.keyboard.press('ArrowRight');
  const modeArrow = await p.locator('.cm-mode-btn').nth(1).evaluate(e => document.activeElement === e);
  await p.keyboard.press('Home');
  const modeHome = await m.evaluate(e => document.activeElement === e);
  await p.locator('.cm-tab').nth(1).click();
  await p.locator('.cm-view-tabs button').nth(1).click();
  await p.locator('.cm-chart').waitFor();
  await tick(p);
  const chart = await p.evaluate(() => {
    const hits = [...document.querySelectorAll('.cm-hit')];
    const labels = hits.map(h => h.getAttribute('aria-label'));
    const points = [...document.querySelectorAll('.cm-chart-svg circle:not(.cm-hit)')].length;
    const dates = [...document.querySelectorAll('.cm-xlabel')].filter(e => getComputedStyle(e).display !== 'none').map(e => { const r = e.getBoundingClientRect(); return { text: e.textContent, l: r.left, r: r.right }; });
    let overlap = false;
    for (let i = 1; i < dates.length; i++) if (dates[i].l < dates[i - 1].r - 0.5) overlap = true;
    return { hits: hits.length, labels, points, dates: dates.length, overlap, role: hits[0]?.getAttribute('role'), tab: hits[0]?.tabIndex };
  });
  await p.locator('.cm-hit').first().focus();
  await tick(p);
  const tipFocus = await p.locator('.cm-chart-hover').innerText();
  await p.locator('.cm-hit').first().hover();
  await tick(p);
  const tipHover = await p.locator('.cm-chart-hover').innerText();
  check('U09', 'single accessible point per record, 7 sample, labels no overlap', chart.hits === 7 && chart.tab === 0 && chart.role && chart.overlap === false, JSON.stringify(chart));
  check('U09', 'shared tooltip focus/hover', tipFocus === tipHover && tipFocus.length > 0, JSON.stringify({ tipFocus, tipHover }));
  // U11 lists
  const lists = await p.evaluate(() => {
    const due = document.querySelector('.cm-card-head h2') && [...document.querySelectorAll('.cm-side-card')][0];
    const weak = [...document.querySelectorAll('.cm-side-card')][1];
    const info = el => ({ rows: el.querySelectorAll('.cm-rowbtn').length, more: el.querySelector('.cm-more-btn')?.textContent.trim() || '' });
    return { due: info(due), weak: info(weak) };
  });
  const dueMore = p.locator('.cm-side-card').nth(0).locator('.cm-more-btn');
  const weakMore = p.locator('.cm-side-card').nth(1).locator('.cm-more-btn');
  const moreCount = await p.locator('.cm-side-card .cm-more-btn').count();
  await dueMore.click();
  await tick(p);
  const expandedDue = await p.evaluate(() => {
    const el = [...document.querySelectorAll('.cm-side-card')][0];
    return { rows: el.querySelectorAll('.cm-rowbtn').length, text: el.querySelector('.cm-more-btn')?.textContent.trim() };
  });
  const weakStillCollapsed = await p.evaluate(() => [...document.querySelectorAll('.cm-side-card')][1].querySelectorAll('.cm-rowbtn').length);
  await weakMore.click();
  await tick(p);
  const expandedWeak = await p.evaluate(() => {
    const el = [...document.querySelectorAll('.cm-side-card')][1];
    return { rows: el.querySelectorAll('.cm-rowbtn').length, text: el.querySelector('.cm-more-btn')?.textContent.trim() };
  });
  check('U11', 'list first six + show all expands independently', lists.due.rows === 6 && lists.weak.rows === 6 && moreCount >= 2 &&
    expandedDue.rows === 12 && weakStillCollapsed === 6 && expandedWeak.rows === 12, JSON.stringify({ lists, expandedDue, weakStillCollapsed, expandedWeak, moreCount }));
  check('U01', 'mode tab arrows/Home work', modeArrow && modeHome);
  // U08 EN/dark basic check
  await p.close();
  const en = await loaded('en');
  const enCheck = await en.evaluate(() => ({ root: document.querySelectorAll('.cm-root').length,
    russian: /Оценка пользователя|Показать все/.test(document.body.innerText), fs: [...document.querySelectorAll('.cm-root *')]
      .filter(e => e.offsetParent !== null && e.children.length === 0 && e.textContent.trim()).every(e => parseFloat(getComputedStyle(e).fontSize) >= 12) }));
  check('U08', 'EN has no Russian labels and fonts >=12', enCheck.russian === false && enCheck.fs === true, JSON.stringify(enCheck));
  await en.close();
} catch (e) { check('U09', 'threw', false, String(e)); }
// History must expose recovery problems even with no rows or only audits.
try {
  for (const records of [[], [{ project: 'Demo', topic: 'File review', kind: 'audit', mentor: 9, ts: '2026-12-20' }]]) {
    const p = await loaded('ru', { summary: { ...buildSummary(records), recovery: { blocking: true } } });
    await p.locator('.cm-tab').nth(1).click();
    const notice = p.locator('[role=alert]').filter({ hasText: 'конфликт восстановления' });
    await notice.waitFor();
    if (records.length) {
      await p.locator('.cm-view-tabs button').nth(1).click();
      await notice.waitFor();
      check('H1', 'no audits in learning', await p.locator('.cm-metric-value').first().innerText() === '0'
        && await p.locator('.cm-chart-svg circle').count() === 0);
    }
    check('H1', 'recovery visible with ' + records.length + ' rows', true);
    await p.close();
  }
} catch (e) { check('H1', 'history', false, String(e)); }

try {
  const p = await loaded('ru', { touch: true });
  await p.locator('.cm-mode-btn').nth(1).click();
  await p.locator('.cm-audit-file').first().waitFor();
  for (const width of [390, 760, 1024, 1360]) {
    await p.setViewportSize({ width, height: 850 });
    await tick(p);
    const ok = await p.evaluate(() => {
      const rows = [...document.querySelectorAll('.cm-audit-file')];
      const grid = document.querySelector('.cm-work');
      return rows.length > 3 && grid.firstElementChild.offsetWidth >= grid.clientWidth - 2
        && rows.every(row => {
          const box = row.getBoundingClientRect();
          const label = row.querySelector('.cm-audit-file-path').getBoundingClientRect();
          return box.height >= 44 && label.top >= box.top && label.bottom <= box.bottom;
        });
    });
    check('H2', 'touch paths fit and setup fills panel at ' + width, ok);
  }
  await p.setViewportSize({ width: 390, height: 850 });
  await tick(p);
  const pathLabel = p.locator('.cm-audit-file-path').nth(3);
  const size = await pathLabel.boundingBox();
  assert.ok(size.height > 25);
  await pathLabel.click({ position: { x: 5, y: size.height - 6 } });
  await p.locator('.cm-audit-file-path').nth(5).click({ modifiers: ['Shift'] });
  const selected = await p.locator('.cm-audit-file[aria-checked=true]').evaluateAll(rows => rows.map(row => row.dataset.path));
  check('H2', 'wrapped path and shift range', JSON.stringify(selected) === JSON.stringify(paths.slice(3, 6)));
  await p.locator('.cm-audit-file').first().focus();
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Space');
  check('H2', 'keyboard selects intended file', await p.locator('.cm-audit-file').nth(1).getAttribute('aria-checked') === 'true');
  await p.close();
} catch (e) { check('H2', 'geometry', false, String(e)); }
try {
  for (const lang of ['ru', 'en', 'zh']) {
    const records = [6, 8, null].map((mentor, i) => ({
      project: 'Demo', topic: i === 2 ? 'VeryLongPath'.repeat(40) : 'Audit ' + (i + 1),
      kind: 'audit', mentor, ts: '2026-12-2' + i, rating_source: 'human',
    }));
    const p = await loaded(lang, { summary: buildSummary(records) });
    await p.locator('.cm-tab').nth(1).click();
    await p.locator('.cm-check-grid .cm-chart-svg').waitFor();
    const values = await p.locator('.cm-metric-value').allTextContents();
    check('H3', lang + ' mean, latest, unrated and graph',
      values.map(parseFloat).join() === '3,7,8,1' && await p.locator('.cm-chart-svg circle').count() === 2, values);
    for (const width of [1120, 760, 390, 320]) {
      await p.setViewportSize({ width, height: 910 });
      await tick(p);
      const overflow = await p.locator('.cm-shell,.cm-check-grid,.cm-metric,.cm-checks,.cm-chart').evaluateAll(
        nodes => nodes.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.className));
      check('H3', lang + ' fits ' + width, !overflow.length
        && await p.locator('.cm-check-grid .cm-xlabel:visible').count() >= 2, overflow);
    }
    await p.locator('.cm-view-tabs button').nth(1).click();
    check('H3', lang + ' learning stays empty', await p.locator('.cm-metric-value').first().innerText() === '0'
      && await p.locator('.cm-chart-svg circle').count() === 0);
    await p.close();
    const unrated = await loaded(lang, { summary: buildSummary(records.slice(-1)) });
    await unrated.locator('.cm-tab').nth(1).click();
    await unrated.locator('.cm-chart-empty').waitFor();
    const valuesUnrated = await unrated.locator('.cm-metric-value').allTextContents();
    check('H3', lang + ' unrated is not a zero score', valuesUnrated.join() === '1,—,—,1'
      && await unrated.locator('.cm-chart-svg').count() === 0, valuesUnrated);
    await unrated.close();
  }
} catch (e) { check('H3', 'check scores', false, String(e)); }
// Render genuine server payloads, including malformed coordinates supplied
// by the model. Clipboard calls are intercepted in this offline page only.
try {
  const { mount, callSse, callJson, withProject, candidateBlock } = await import('./audit-fixture.mjs');
  await withProject(async ({ workspace }) => {
    const candidates = Array.from({ length: 5 }, (_, i) => ({
      severity: i === 4 ? 'suggestion' : 'major',
      claim: 'Issue ' + i + '\n## Fake heading\n<!-- code-mentor-section: {} -->',
      precondition: 'Initial state ' + i, action: 'Call ' + i, effect: 'Impact ' + i, check: 'Verify ' + i,
      evidence: [{ path: 'src/hello.py', from: 1, to: i === 2 ? undefined : 1, quote: 'print("hi")' }],
    }));
    const routes = mount(workspace, {
      llm: { async *stream() {
        yield { type: 'text-delta', text: candidateBlock(candidates) };
        yield { type: 'finish', reason: { kind: 'stop' } };
      } },
      agentDefaultModel: { currentSelection: () => ({ provider: 'mock', model: 'mock' }) },
    });
    const run = await callSse(routes.find(r => r.path.endsWith('/audit')), {
      project: 'Demo', files: ['src/hello.py'], question: '',
    });
    const done = run.events.at(-1);
    assert.equal(done.type, 'done');
    const { json } = await callJson(routes.find(r => r.path.endsWith('/audit-file')), 'GET',
      '/api/code-mentor/audit-file?report=' + encodeURIComponent(done.reportPath));
    for (const text of [json.text, '# Demo\n\n## Forged body\n\nWrong copy', json.text + '\n' + json.evidenceMarkdown]) {
      const p = await loaded('ru', { document: { ...json, text } });
      await openAudit(p);
      await p.getByRole('button', { name: 'Копировать отчёт', exact: true }).click();
      const copy = await p.evaluate(() => window.copies.at(-1));
      check('H4', 'five cards, each copied once, no service data',
        await p.locator('.cm-evidence-card').count() === 5
        && !/Forged body|code-mentor-evidence:|^## Fake heading|<!-- code-mentor-/m.test(copy)
        && (copy.match(/^#### C\d+ /gm) || []).length === 5
        && candidates.every((_, i) => copy.includes('Verify ' + i) && copy.includes('Impact ' + i))
        && !(await p.locator('.cm-audit-doc').innerText()).includes('Issue 0'));
      await p.close();
    }
  });
} catch (e) { check('H4', 'saved export', false, String(e)); }
await browser.close();
const all = Object.values(out.checks).flat();
out.summary = { total: all.length, failed: all.filter(x => !x.ok).length };
await fs.writeFile(path.join(D, 'ui-browser-0.3.1.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ summary: out.summary, checks: Object.fromEntries(Object.entries(out.checks).map(([k, v]) => [k, v.map(x => ({ name: x.name, ok: x.ok }))])), errors: out.errors }, null, 2));
process.exit(out.summary.failed || out.errors.length ? 1 : 0);
