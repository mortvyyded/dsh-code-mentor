#!/usr/bin/env node
// Code Mentor 0.3.1.1 — B09 isolated headless checks for timed notifications.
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
const D = path.join(W, 'reports', 'evidence-v0.3.1.1', 'ui');
await fs.mkdir(D, { recursive: true });
const env = process.env.CM_BROWSER_ENV || path.join(os.tmpdir(), 'cm-browser-env', 'node_modules');
const exe = process.env.CM_CHROMIUM_EXE;
assert.ok(exe && /headless[_-]shell(?:\.exe)?$/i.test(exe), 'Set CM_CHROMIUM_EXE to dedicated Headless Shell');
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
const tick = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
const paths = ['src/demo.js'];
const files = [{ path: 'src/demo.js', lines: 4, chars: 80, status: 'audited' }];
const reportMarkdown = [
  '# Demo', '',
  '<!-- code-mentor-audit: {"version":2,"reportId":"rid-b09","files":[{"path":"src/demo.js","ranges":["1-4"]}]} -->',
  '## Файлы, переданные на проверку', '- src/demo.js', '---',
  '## Вердикт', 'Synthetic verdict', '',
].join('\n');
const auditItem = {
  reportPath: 'audits/Demo.md', project: 'Demo', title: 'Demo', ts: '2026-12-27T22:30:00Z',
  mentor: 8, linkStatus: 'linked', version: '1', fileCount: 1, reportId: 'rid-b09',
  ratingSource: 'human', executor: 'human', channel: 'external_ai',
};
const auditFile = { audit: auditItem, text: reportMarkdown, version: '1' };
const loaded = async () => {
  const p = await browser.newPage({ viewport: { width: 1120, height: 768 }, timezoneId: 'Europe/Moscow', locale: 'ru-RU', offline: true });
  p.setDefaultTimeout(4000);
  p.on('pageerror', e => out.errors.push(e.message));
  await p.setContent(`<style>
    :root{--dsw-alias-bg-base:#18181b;--dsw-alias-bg-layer-1:#242428;--dsw-alias-bg-layer-2:#303036;--dsw-alias-label-primary:#fafafa;--dsw-alias-label-secondary:#c4c4c9;--dsw-alias-brand-primary:#a3c7ff;--dsw-alias-border-l1:#44444a;--dsw-alias-state-success-primary:#75dfac;--dsw-alias-state-warn-primary:#fdb453}
    html,body,#root{height:100%;margin:0}body{font:14px 'Segoe UI',sans-serif;background:#18181b;color:#fafafa}
  </style><div id="root"></div>`);
  for (const k of ['react', 'react-dom']) await p.addScriptTag({ path: path.join(env, k, 'umd', k + '.development.js') });
  await p.evaluate(() => {
    window.__ModuleLoader__ = { load: s => { window.plugin = s; } };
    window.copies = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { if (window.failCopy) throw Error('denied'); window.copies.push(t); } } });
  });
  await p.addScriptTag({ content: client });
  await p.evaluate(async ({ paths, files, auditItem, auditFile }) => {
    let dict, Page;
    const locale = { register: (_, d) => { dict = d; }, bind: () => k => dict.ru[k], getSnapshot: () => ({ active: 'ru' }) };
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    window.fetch = async (url) => {
      const u = new URL(url, 'https://test.invalid');
      const k = u.pathname.split('/').pop();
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
      throw Error('Missing fixture ' + k);
    };
    const plugin = window.plugin;
    plugin.factory(() => React).apply({
      get: k => k === 'locale' ? locale : null, effect: f => f(),
      slots: { inject: (_, f) => f(), register: (s, c) => { if (s.name === 'main') Page = c; } },
    });
    ReactDOM.createRoot(document.querySelector('#root')).render(React.createElement(Page));
  }, { paths, files, auditItem, auditFile });
  await p.locator('.cm-root').waitFor();
  await p.locator('.cm-mode-btn').nth(1).click();
  await p.locator('.cm-audit-history-open').first().click();
  await p.locator('.cm-audit-doc').waitFor();
  await tick(p);
  return p;
};

try {
  const p = await loaded();
  const copy = p.locator('.cm-audit-copy, button').filter({ hasText: /Копировать отчёт|Copy report/ }).first();
  const toast = () => p.locator('.cm-toast');
  const live = () => p.locator('.cm-live');
  const liveMeta = async () => live().first().evaluate(e => ({
    role: e.getAttribute('role'), live: e.getAttribute('aria-live'), atomic: e.getAttribute('aria-atomic'),
  })).catch(() => null);
  const markNode = () => p.evaluate(() => {
    const node = document.querySelector('.cm-toast');
    window.__toastNode = node;
    const r = node ? node.getBoundingClientRect() : null;
    return { node: !!node, x: r && r.x, y: r && r.y, w: r && r.width, h: r && r.height };
  });
  const sameNode = () => p.evaluate(() => Boolean(window.__toastNode) && window.__toastNode === document.querySelector('.cm-toast') && document.contains(window.__toastNode));
  const activeInfo = () => p.evaluate(() => {
    const e = document.activeElement;
    return e ? { tag: e.tagName, cls: String(e.className || ''), text: (e.textContent || '').trim().slice(0, 30) } : null;
  });
  const show = async () => { await copy.click(); await tick(p); await toast().waitFor(); };
  const before = await liveMeta();
  await copy.focus();
  const baseActive = await activeInfo();
  await show();
  const afterShow = await activeInfo();
  const liveAfter = await liveMeta();
  const mark0 = await markNode();
  check('B09', 'permanent polite live region and focus stays on trigger', before && before.role === 'status' && before.live === 'polite' && before.atomic === 'true' && liveAfter && liveAfter.role === 'status' && afterShow.cls === baseActive.cls, JSON.stringify({ before, liveAfter, baseActive, afterShow }));

  // Order 1: hover, then focus; release hover first, focus last.
  await toast().hover();
  await toast().locator('.cm-mini-btn').focus();
  await tick(p);
  await p.waitForTimeout(5400);
  const visibleBoth = await toast().count();
  const same1 = await sameNode();
  await p.mouse.move(1, 1);
  await p.waitForTimeout(5200);
  const visibleFocusOnly = await toast().count();
  const activeDuring = await activeInfo();
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.waitForTimeout(5300);
  const goneOrder1 = await toast().count();
  check('B09', 'order hover+focus: independent pauses, remaining resumes and clears', visibleBoth === 1 && visibleFocusOnly === 1 && same1 && activeDuring.cls.includes('cm-mini-btn') && goneOrder1 === 0 && (await live().count()) === 1,
    JSON.stringify({ visibleBoth, visibleFocusOnly, same1, activeDuring, goneOrder1 }));

  // Order 2: focus, then hover; release focus first, hover last.
  await show();
  await toast().locator('.cm-mini-btn').focus();
  await toast().hover();
  await tick(p);
  await markNode();
  await p.waitForTimeout(5400);
  const visibleBoth2 = await toast().count();
  const same2 = await sameNode();
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.waitForTimeout(5200);
  const visibleHoverOnly = await toast().count();
  await p.mouse.move(1, 1);
  await p.waitForTimeout(5300);
  const goneOrder2 = await toast().count();
  check('B09', 'order focus+hover: independent pauses, remaining resumes and clears', visibleBoth2 === 1 && same2 && visibleHoverOnly === 1 && goneOrder2 === 0 && (await live().count()) === 1,
    JSON.stringify({ visibleBoth2, same2, visibleHoverOnly, goneOrder2 }));

  // Manual close while hovered.
  await show();
  await toast().hover();
  await toast().locator('.cm-mini-btn').click();
  await tick(p);
  const manualGone = await toast().count();
  await p.mouse.move(1, 1);
  check('B09', 'manual close dismisses and live region stays', manualGone === 0 && (await live().count()) === 1);

  // New text during pause replaces the message without restarting while paused.
  await show();
  const textBefore = await toast().locator('span').first().innerText();
  await toast().hover();
  await toast().locator('.cm-mini-btn').focus();
  await p.evaluate(() => { window.failCopy = true; });
  await copy.evaluate(el => el.click());
  await tick(p);
  const textDuring = await toast().locator('span').first().innerText();
  await p.waitForTimeout(5400);
  const visibleNewDuring = await toast().count();
  await p.mouse.move(1, 1);
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.waitForTimeout(5200);
  const goneNewAfter = await toast().count();
  await p.evaluate(() => { window.failCopy = false; });
  check('B09', 'new text during pause replaces and uses full timer after release',
    textBefore !== textDuring && visibleNewDuring === 1 && goneNewAfter === 0,
    JSON.stringify({ textBefore, textDuring, visibleNewDuring, goneNewAfter }));

  // Repeat replaces the active toast and restarts its full duration.
  await show();
  const sameBeforeRepeat = await markNode();
  await p.waitForTimeout(3000);
  await show();
  const sameAfterRepeat = await sameNode();
  await p.waitForTimeout(3000);
  const visibleAfterReset = await toast().count();
  await p.waitForTimeout(2300);
  const goneAfterReset = await toast().count();
  check('B09', 'repeat restarts full timer without moving children or focus', sameAfterRepeat && visibleAfterReset === 1 && goneAfterReset === 0 &&
    sameBeforeRepeat.w > 0 && (await activeInfo()).cls === baseActive.cls,
    JSON.stringify({ sameAfterRepeat, visibleAfterReset, goneAfterReset, active: await activeInfo() }));

  await show();
  await p.locator('.cm-mode-btn').nth(0).click();
  await tick(p);
  await p.locator('.cm-mode-btn').nth(1).click();
  await tick(p);
  check('B09', 'switching modes clears the prior notification', await toast().count() === 0);
  // Unmount with an active timer: no page errors.
  await show();
  await p.close();
  check('B09', 'unmount with active timer leaves no page errors', out.errors.length === 0, JSON.stringify(out.errors));
} catch (e) {
  check('B09', 'threw', false, String(e && e.stack || e));
}
await browser.close();
const all = Object.values(out.checks).flat();
out.summary = { total: all.length, failed: all.filter(x => !x.ok).length };
await fs.writeFile(path.join(D, 'b09-browser-0.3.1.1.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ summary: out.summary, checks: Object.fromEntries(Object.entries(out.checks).map(([k, v]) => [k, v.map(x => ({ name: x.name, ok: x.ok }))])), errors: out.errors }, null, 2));
process.exit(out.summary.failed ? 1 : 0);
