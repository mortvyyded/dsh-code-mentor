#!/usr/bin/env node
// Code Mentor 0.3.1 — isolated geometry, contrast, zoom and chart measurements (G07/U02/U08/U09).
// Run: CM_WORKSPACE=<W> CM_BROWSER_ENV=<node_modules> CM_CHROMIUM_EXE=<headless-shell> node tests/browser-geometry-0.3.1.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const __filename = fileURLToPath(import.meta.url);
const defaultP = path.resolve(path.dirname(__filename), '..');
const P = process.env.CM_PLUGIN_ROOT ? path.resolve(process.env.CM_PLUGIN_ROOT) : defaultP;
const W = process.env.CM_WORKSPACE ? path.resolve(process.env.CM_WORKSPACE) : defaultP;
const D = path.join(W, 'reports', 'evidence-v0.3.1', 'ui');
const LABEL = process.env.CM_MEASURE_LABEL || 'after';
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
// Local documented tokens. Dark = tokens used by the isolated harness; light = documented light palette.
const THEMES = {
  dark: { bgBase: '#18181b', bg1: '#242428', bg2: '#303036', primary: '#fafafa', secondary: '#c4c4c9', brand: '#a3c7ff', border: '#44444a', success: '#75dfac', warn: '#fdb453' },
  light: { bgBase: '#ffffff', bg1: '#f4f4f5', bg2: '#e4e4e7', primary: '#18181b', secondary: '#52525b', brand: '#1d4ed8', border: '#a1a1aa', success: '#065f46', warn: '#92400e' },
};
const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--disable-background-networking'] });
const out = { label: LABEL, pluginRoot: P.replace(/\\/g, '/'), sha256: sha(client), browser: browser.version(), tokenSets: THEMES, cases: [], errors: [] };
const rows = Array.from({ length: 14 }, (_, i) => ({
  project: i < 9 ? 'Demo' : 'Other', topic: `Topic ${String(i).padStart(2, '0')}`, kind: 'quiz',
  ts: '2026-12-20T10:00:00Z', mentor: i === 0 ? 0 : i === 1 ? 10 : 8, learner: 4 + (i % 3),
  review_next: '2026-12-20', notes: 'synthetic',
}));
const summary = buildSummary(rows, { today: '2026-12-28' });
const paths = ['src/alpha/main.js', 'src/bravo/with space/main.js', '\u0441\u0440\u043e\u0447\u043d\u043e.js',
  ...Array.from({ length: 18 }, (_, i) => `src/folder${i}/${'long-name-'.repeat(8)}${i}.js`)];
const reportMarkdown = ['# Demo', '',
  '<!-- code-mentor-audit: {"version":2,"reportId":"rid-geom","files":[{"path":"src/demo.js","ranges":["1-4"]}]} -->',
  '## \u0424\u0430\u0439\u043b\u044b, \u043f\u0435\u0440\u0435\u0434\u0430\u043d\u043d\u044b\u0435 \u043d\u0430 \u043f\u0440\u043e\u0432\u0435\u0440\u043a\u0443', '- src/demo.js', '---',
  '## \u0412\u0435\u0440\u0434\u0438\u043a\u0442', 'Synthetic verdict', '', '## \u041d\u0430\u0445\u043e\u0434\u043a\u0438',
  '- First bullet', '- Second bullet', '', '1. One', '2. Two', '', '### \u041f\u0440\u0438\u043c\u0435\u0440', '```js', '# not a heading', '- not a list', '```'].join('\n');
const auditItem = { reportPath: 'audits/Demo.md', project: 'Demo', title: 'Demo', ts: '2026-12-27T22:30:00Z',
  mentor: 8, linkStatus: 'linked', version: '1', fileCount: 1, reportId: 'rid-geom', ratingSource: 'human', executor: 'human', channel: 'external_ai' };
const auditFile = { audit: auditItem, text: reportMarkdown, version: '1' };
const files = paths.map((p, i) => ({ path: p, lines: 25, chars: 450, status: i < 2 ? 'audited' : 'new' }));
const load = async (lang, theme, width, height, windowWidth, zoom) => {
  const p = await browser.newPage({ viewport: { width: windowWidth, height }, timezoneId: 'Europe/Moscow',
    locale: lang === 'ru' ? 'ru-RU' : 'en-US', offline: true, colorScheme: theme });
  p.setDefaultTimeout(4000);
  p.on('pageerror', e => out.errors.push(e.message));
  const t = THEMES[theme];
  const vars = `:root{--dsw-alias-bg-base:${t.bgBase};--dsw-alias-bg-layer-1:${t.bg1};--dsw-alias-bg-layer-2:${t.bg2};--dsw-alias-label-primary:${t.primary};--dsw-alias-label-secondary:${t.secondary};--dsw-alias-brand-primary:${t.brand};--dsw-alias-border-l1:${t.border};--dsw-alias-state-success-primary:${t.success};--dsw-alias-state-warn-primary:${t.warn}}`;
  await p.setContent(`<style>${vars} html,body,#root{height:100%;margin:0}body{font:14px 'Segoe UI',sans-serif;background:${t.bgBase};color:${t.primary}} #root{width:${windowWidth > width ? width : windowWidth}px;max-width:100%;margin:0 auto}</style><div id="root"></div>`);
  for (const k of ['react', 'react-dom']) await p.addScriptTag({ path: path.join(env, k, 'umd', k + '.development.js') });
  await p.evaluate(() => {
    window.__ModuleLoader__ = { load: s => { window.plugin = s; } };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } });
  });
  await p.addScriptTag({ content: client });
  await p.evaluate(async ({ lang, summary, paths, files, auditItem, auditFile, zoom }) => {
    let dict, Page;
    const locale = { register: (_, d) => { dict = d; }, bind: () => k => dict[lang][k], getSnapshot: () => ({ active: lang }) };
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    window.fetch = async (url) => {
      const k = new URL(url, 'https://test.invalid').pathname.split('/').pop();
      if (k === 'summary') return json(summary);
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
      throw Error('Missing fixture ' + k);
    };
    const plugin = window.plugin;
    plugin.factory(() => React).apply({ get: k => k === 'locale' ? locale : null, effect: f => f(),
      slots: { inject: (_, f) => f(), register: (s, c) => { if (s.name === 'main') Page = c; } } });
    ReactDOM.createRoot(document.querySelector('#root')).render(React.createElement(Page));
    if (zoom !== 100) setTimeout(() => { document.documentElement.style.zoom = String(zoom / 100); }, 0);
  }, { lang, summary, paths, files, auditItem, auditFile, zoom });
  await p.locator('.cm-root').waitFor();
  await p.evaluate(z => { if (z !== 100) document.documentElement.style.zoom = String(z / 100); }, zoom);
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  return p;
};
const measure = async (p, lang, theme, zoom) => {
  return await p.evaluate(({ lang, theme, zoom }) => {
    const parse = s => {
      const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return [0, 0, 0, 0];
      const a = m[1].split(',').map(Number); return [a[0], a[1], a[2], a.length > 3 ? a[3] : 1];
    };
    const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
    const blend = (fg, bg) => [0, 1, 2].map(i => fg[i] * fg[3] + bg[i] * (1 - fg[3])).concat(1);
    const bgOf = el => {
      const stack = []; let e = el;
      while (e && e.nodeType === 1) { const c = parse(getComputedStyle(e).backgroundColor); if (c[3] > 0) stack.push(c); e = e.parentElement; }
      let bg = [255, 255, 255, 1];
      const body = parse(getComputedStyle(document.body).backgroundColor); if (body[3] > 0) bg = body;
      for (let i = stack.length - 1; i >= 0; i--) bg = blend(stack[i], bg);
      return bg;
    };
    const all = [...document.querySelectorAll('.cm-root *')];
    const vis = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none';
    const scale = zoom / 100;
    const interactive = all.filter(e => vis(e) && !e.disabled && (e.tagName === 'BUTTON' || e.getAttribute('role') === 'button' || e.tagName === 'A' || e.tagName === 'SELECT' || e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SUMMARY' || e.getAttribute('tabindex') === '0'));
    const targets = interactive.map(e => { const r = e.getBoundingClientRect(); return { tag: e.tagName, cls: String(e.className).slice(0, 50), w: +(r.width).toFixed(1), h: +(r.height).toFixed(1), text: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 28) }; });
    const smallTargets = targets.filter(t => t.w * scale < 23.5 || t.h * scale < 23.5);
    const textEls = all.filter(e => vis(e) && !e.children.length && (e.textContent || '').trim() && e.getAttribute('aria-hidden') !== 'true' && getComputedStyle(e).whiteSpace !== 'normal' || (vis(e) && !e.children.length && (e.textContent || '').trim() && e.getAttribute('aria-hidden') !== 'true'));
    const fonts = textEls.map(e => ({ cls: String(e.className).slice(0, 50), fs: parseFloat(getComputedStyle(e).fontSize) * scale, text: e.textContent.trim().slice(0, 24) }));
    const smallFonts = fonts.filter(f => f.fs < 11.75);
    const contrast = textEls.filter(e => (e.textContent || '').trim().length > 0).map(e => {
      const s = getComputedStyle(e); const fg = parse(s.color); const bg = bgOf(e);
      const fs = parseFloat(s.fontSize); const bold = (parseInt(s.fontWeight, 10) || 400) >= 700;
      const large = fs >= 24 || (fs >= 18.66 && bold);
      return { cls: String(e.className).slice(0, 50), text: e.textContent.trim().slice(0, 28), fg: s.color, bg: `rgb(${bg.slice(0, 3).map(Math.round).join(',')})`, ratio: +ratio(fg, bg).toFixed(2), large };
    });
    const lowContrast = contrast.filter(c => c.ratio < (c.large ? 3 : 4.5));
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const clipped = interactive.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => String(e.className).slice(0, 50) + ':' + (e.textContent || '').trim().slice(0, 24));
    const rects = interactive.map(e => ({ e, r: e.getBoundingClientRect() }));
    let overlaps = [];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j]; if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 1 && h > 1 && w * h > 4) overlaps.push({ a: String(a.e.className).slice(0, 30), b: String(b.e.className).slice(0, 30), area: +(w * h).toFixed(1) });
    }
    const offscreenControls = interactive.filter(e => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > window.innerWidth + 1; }).map(e => ({ cls: String(e.className).slice(0, 40), text: (e.textContent || '').trim().slice(0, 20), left: +e.getBoundingClientRect().left.toFixed(1), right: +e.getBoundingClientRect().right.toFixed(1) }));
    const bottomButtons = interactive.filter(e => e.tagName === 'BUTTON').map(e => { const r = e.getBoundingClientRect(); return { text: (e.textContent || '').trim().slice(0, 24), bottom: +(r.bottom + window.scrollY).toFixed(1), inPageWidth: r.left >= -1 && r.right <= window.innerWidth + 1 }; });
    return { lang, theme, zoom, viewport: [window.innerWidth, window.innerHeight], overflow, targets: targets.length, smallTargets, smallFonts, lowContrast: lowContrast.sort((a, b) => a.ratio - b.ratio).slice(0, 15), contrastMin: contrast.length ? Math.min(...contrast.map(c => c.ratio)) : null, contrastCount: contrast.length, clipped, overlaps: overlaps.slice(0, 10), offscreenControls, bottomActionsInWidth: bottomButtons.filter(b => !b.inPageWidth), buttons: bottomButtons.length };
  }, { lang, theme, zoom });
};
const configs = [];
for (const lang of ['ru', 'en']) for (const theme of ['light', 'dark']) for (const width of [720, 1120]) for (const height of [768, 1032]) configs.push({ lang, theme, width, height, windowWidth: width, kind: 'viewport' });
for (const width of [720, 1120]) for (const height of [768, 1032]) configs.push({ lang: 'ru', theme: 'dark', width, height, windowWidth: 1540, kind: 'window1540' });
for (const c of configs) {
  try {
    const p = await load(c.lang, c.theme, c.width, c.height, c.windowWidth, 100);
    const m = await measure(p, c.lang, c.theme, 100);
    out.cases.push({ ...c, ...m });
    await p.close();
  } catch (e) { out.errors.push(String(e)); }
}
// zoom stress (layout zoom via CSS zoom, RU/EN, light/dark, 720/1120, four scale steps)
out.zoom = [];
for (const lang of ['ru', 'en']) for (const theme of ['light', 'dark']) for (const width of [720, 1120]) for (const zoom of [100, 125, 150, 200]) {
  try {
    const p = await load(lang, theme, width, 900, width, zoom);
    const m = await measure(p, lang, theme, zoom);
    out.zoom.push({ lang, theme, width, zoom, overflow: m.overflow, smallTargets: m.smallTargets.slice(0, 5), smallFonts: m.smallFonts.slice(0, 5), clipped: m.clipped.slice(0, 5), offscreen: m.offscreenControls.slice(0, 5), lowContrast: m.lowContrast.slice(0, 5) });
    await p.close();
  } catch (e) { out.errors.push('zoom ' + String(e)); }
}
// U09 chart dates and tooltip at narrow/wide, plus hover/focus/press colors
out.states = {};
for (const width of [720, 1120]) {
  try {
    const p = await load('ru', 'dark', width, 900, width, 100);
    await p.locator('.cm-tab').nth(1).click();
    await p.locator('.cm-view-tabs button').nth(1).click();
    await p.locator('.cm-chart').waitFor();
    await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const chart = await p.evaluate(() => {
      const hits = [...document.querySelectorAll('.cm-hit')];
      const labels = hits.map(h => h.getAttribute('aria-label'));
      const dates = [...document.querySelectorAll('.cm-xlabel')].filter(e => getComputedStyle(e).display !== 'none').map(e => { const r = e.getBoundingClientRect(); return { text: e.textContent, l: r.left, r: r.right }; });
      let overlap = false; for (let i = 1; i < dates.length; i++) if (dates[i].l < dates[i - 1].r - 0.5) overlap = true;
      return { hits: hits.length, labels, dates: dates.length, overlap, datesData: dates };
    });
    await p.locator('.cm-hit').first().focus();
    const tipFocus = await p.locator('.cm-chart-hover').innerText();
    await p.locator('.cm-hit').first().hover();
    const tipHover = await p.locator('.cm-chart-hover').innerText();
    out.states['chart-' + width] = { ...chart, tipFocus, tipHover, same: tipFocus === tipHover };
    // hover/focus computed styles on a tab and button
    const tab = p.locator('.cm-tab').first();
    const focusState = await tab.evaluate(e => { e.focus(); const s = getComputedStyle(e); return { outline: s.outlineStyle + ' ' + s.outlineWidth + ' ' + s.outlineColor, boxShadow: s.boxShadow, color: s.color, bg: s.backgroundColor }; });
    const beforeHover = await tab.evaluate(e => { const s = getComputedStyle(e); return { color: s.color, bg: s.backgroundColor }; });
    await tab.hover();
    const hoverState = await tab.evaluate(e => { const s = getComputedStyle(e); return { color: s.color, bg: s.backgroundColor }; });
    out.states['focus-' + width] = { focusState, beforeHover, hoverState };
    await p.close();
  } catch (e) { out.errors.push('states ' + String(e)); }
}
// anonymized screenshots (synthetic content only)
out.screenshots = [];
for (const [lang, theme, width] of [['ru', 'dark', 720], ['ru', 'dark', 1120], ['en', 'light', 720], ['en', 'light', 1120]]) {
  try {
    const p = await load(lang, theme, width, 900, width, 100);
    const file = path.join(D, `geometry-${LABEL}-${lang}-${theme}-${width}.png`);
    await p.screenshot({ path: file });
    out.screenshots.push(path.basename(file));
    await p.locator('.cm-tab').nth(1).click();
    await p.locator('.cm-view-tabs button').nth(1).click();
    await p.locator('.cm-chart').waitFor();
    await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const file2 = path.join(D, `geometry-${LABEL}-progress-${lang}-${theme}-${width}.png`);
    await p.screenshot({ path: file2 });
    out.screenshots.push(path.basename(file2));
    await p.close();
  } catch (e) { out.errors.push('shot ' + String(e)); }
}
await browser.close();
out.summary = {
  cases: out.cases.length,
  overflowFailures: out.cases.filter(c => c.overflow > 1).map(c => `${c.lang}/${c.theme}/${c.width}x${c.height}/${c.kind}:${c.overflow}`),
  targetFailures: out.cases.filter(c => c.smallTargets.length).map(c => `${c.lang}/${c.theme}/${c.width}x${c.height}:${c.smallTargets.length}`),
  fontFailures: out.cases.filter(c => c.smallFonts.length).map(c => `${c.lang}/${c.theme}/${c.width}x${c.height}:${c.smallFonts.length}`),
  contrastFailures: out.cases.filter(c => c.lowContrast.length).map(c => `${c.lang}/${c.theme}/${c.width}x${c.height}:${c.lowContrast[0].ratio}`),
  clipFailures: out.cases.filter(c => c.clipped.length).map(c => `${c.lang}/${c.theme}/${c.width}x${c.height}:${c.clipped.length}`),
  overlapFailures: out.cases.filter(c => c.overlaps.length).map(c => `${c.lang}/${c.theme}/${c.width}x${c.height}:${c.overlaps.length}`),
  offscreenFailures: out.cases.filter(c => c.offscreenControls.length).map(c => `${c.lang}/${c.theme}/${c.width}x${c.height}:${c.offscreenControls.length}`),
  zoomFailures: out.zoom.filter(z => z.overflow > 1 || z.smallTargets.length || z.smallFonts.length || z.clipped.length || z.offscreen.length).map(z => `${z.lang}/${z.theme}/${z.width}/${z.zoom}`),
  chartFailures: Object.entries(out.states).filter(([k, v]) => k.startsWith('chart-') && (v.hits !== 7 || v.overlap || !v.same)).map(([k]) => k),
  errors: out.errors,
};
await fs.writeFile(path.join(D, `geometry-${LABEL}.json`), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ label: LABEL, summary: out.summary, minContrast: Math.min(...out.cases.map(c => c.contrastMin ?? 99)) }, null, 2));
process.exit(out.errors.length ? 1 : 0);
