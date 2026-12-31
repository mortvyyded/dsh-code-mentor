#!/usr/bin/env node
// Code Mentor 0.2.10.1 rework — isolated headless run against the REAL plugin routes.
// Not part of `npm test`: it starts a local HTTP server, uses a temporary workspace,
// copies only the workspace tools, mocks the model service, and never touches DSH
// profiles, the shared clipboard, or personal reports.
//
//   cd <P> && node tests/real-server-headless.mjs
//
// Env: CM_BROWSER_ENV, CM_CHROMIUM_EXE (same defaults as browser-acceptance.mjs)
//      CM_WORKSPACE (default ../code-mentor) is used only to copy tools/*.py into
//      the temporary workspace and to store evidence under reports/evidence-v0.2.10.1-rework.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { apply } from '../index.js';

// Tests run against a temporary workspace; never inherit modules from the caller's
// working folder (or the developer's PYTHONPATH). Every local import must come from
// the isolated <workspace>/tools directory copied below.
delete process.env.PYTHONPATH;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const P = path.resolve(__dirname, '..');
const W = process.env.CM_WORKSPACE ? path.resolve(process.env.CM_WORKSPACE) : P;
const EVIDENCE = path.join(W, 'reports', 'evidence-v0.2.10.1-rework', 'real-server');
const ENV = process.env.CM_BROWSER_ENV || path.join(os.tmpdir(), 'cm-browser-env', 'node_modules');
const EXE = process.env.CM_CHROMIUM_EXE || '';
fs.mkdirSync(EVIDENCE, { recursive: true });

const clientJs = fs.readFileSync(path.join(P, 'client.js'), 'utf8');
const reactUmd = fs.readFileSync(path.join(ENV, 'react', 'umd', 'react.development.js'), 'utf8');
const reactDomUmd = fs.readFileSync(path.join(ENV, 'react-dom', 'umd', 'react-dom.development.js'), 'utf8');
const { chromium } = await import(pathToFileURL(path.join(ENV, 'playwright-core', 'index.mjs')).href);

const INIT = `
(function () {
  window.__errors = [];
  window.addEventListener('error', function (e) { window.__errors.push('pageerror: ' + (e && e.message || 'error')); });
  window.addEventListener('unhandledrejection', function (e) { var r = e && e.reason; window.__errors.push('unhandledrejection: ' + (r && r.message || String(r))); });
  window.__modules = {};
  window.__ModuleLoader__ = { load: function (def) { window.__modules[def.id] = def; return def; } };
  window.__h = {
    norm: function (s) { return String(s == null ? '' : s).replace(/\\s+/g, ' ').trim(); },
    text: function (sel) { var el = document.querySelector(sel); return el ? el.innerText : ''; },
    visible: function (el) { if (!el) return false; var r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return false; var cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden'; },
    click: function (sel, opts) {
      opts = opts || {};
      var el = document.querySelectorAll(sel)[opts.nth || 0];
      if (!el || el.disabled) return { clicked: false, found: !!el, disabled: !!(el && el.disabled) };
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
      return { clicked: true };
    },
    clickText: function (sel, text) {
      var el = Array.prototype.slice.call(document.querySelectorAll(sel)).find(function (e) { return window.__h.norm(e.innerText) === text; });
      if (!el) return false;
      el.click();
      return true;
    },
    async mount(locale) {
      var react = window.React;
      var def = window.__modules['dsh-code-mentor'];
      if (!def) throw new Error('module dsh-code-mentor not loaded');
      var loc = {
        active: locale || 'ru', dict: null, subs: [],
        register: function (ns, dict) { this.dict = dict; return function () {}; },
        bind: function () { var self = this; return function (key) { var d = self.dict && (self.dict[self.active] || self.dict.ru); return d && Object.prototype.hasOwnProperty.call(d, key) ? d[key] : key; }; },
        subscribe: function () { return function () {}; },
        getSnapshot: function () { return { active: this.active }; },
      };
      window.__locale = loc;
      window.__chat = { created: [], startSession: [], openWorkspace: [] };
      var svc = {
        workspaces: { create: async function (opts) { window.__chat.created.push(opts); return { workspaceId: 'ws-test' }; } },
        uiWorkspace: {
          openWorkspace: function (id) { window.__chat.openWorkspace.push(id); },
          startSession: function (id, opts) { window.__chat.startSession.push({ id: id, prompt: opts && opts.prompt, whenDraftExists: opts && opts.whenDraftExists }); },
        },
      };
      var slots = {};
      var ctx = {
        _disposers: [],
        get: function (name) { if (name === 'locale') return loc; if (name === 'workspaces') return svc.workspaces; if (name === 'uiWorkspace') return svc.uiWorkspace; return null; },
        effect: function (fn) { try { var d = fn(); if (typeof d === 'function') this._disposers.push(d); } catch (e) { window.__errors.push('effect: ' + (e && e.message || e)); } return function () {}; },
        slots: {
          inject: function (name, cb) { try { cb(); } catch (e) { window.__errors.push('inject: ' + (e && e.message || e)); } },
          register: function (meta, comp) { slots[meta.name] = { meta: meta, comp: comp }; return function () { delete slots[meta.name]; }; },
        },
      };
      var plugin = def.factory(function (name) { if (name === 'react') return react; throw new Error('unknown require: ' + name); });
      plugin.apply(ctx);
      if (!slots.main) throw new Error('main slot not registered');
      ReactDOM.createRoot(document.getElementById('root')).render(react.createElement(slots.main.comp, {}));
      await new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
      return true;
    },
  };
})();
`;

const HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Code Mentor real server harness</title>
<style>
:root { --dsw-alias-bg-base:#ffffff; --dsw-alias-bg-layer-1:#f7f8fa; --dsw-alias-bg-layer-2:#eef1f5; --dsw-alias-border-l1:#d7dce3; --dsw-alias-label-primary:#1b2330; --dsw-alias-label-secondary:#5b6675; --dsw-alias-brand-primary:#3463d6; --dsw-alias-state-success-primary:#1f8a4c; --dsw-alias-state-warn-primary:#b26a00; --dsw-alias-state-error-primary:#c0392b; }
html,body,#root{height:100%;margin:0;} body{font-family:"Segoe UI",Arial,sans-serif;background:#fff;}
</style></head><body><div id="root"></div>
<script>${reactUmd}</script>
<script>${reactDomUmd}</script>
<script>${INIT}</script>
<script src="/client.js"></script>
</body></html>`;

const REPORT_TEXT = '## Вердикт\nПроверка выполнена.\n\n## Находки\n- Критических ошибок не найдено.\n\n<!-- code-mentor-candidates:start -->\n[]\n<!-- code-mentor-candidates:end -->';
// build_dashboard.py imports audit_authorship.py, data_lock.py and report_links.py.
// Keep every real local dependency in the fixture; only build_dashboard.py may be
// intentionally omitted by the negative dashboard-failure scenario.
const TOOL_FILES = ['build_dashboard.py', 'audit_authorship.py', 'data_lock.py', 'report_links.py'];

function mountRoutes(workspacePath, services) {
  const routes = [];
  const webServer = { register(route) { routes.push(route); return () => {}; } };
  const sctx = { get: name => (name === 'webServer' ? webServer : services[name]), effect(fn) { return fn(); } };
  apply({ inject: (_deps, callback) => callback(sctx) }, { workspacePath });
  return routes;
}

async function createServer(opts = {}) {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'cm-real-server-'));
  const workspace = path.join(root, 'workspace');
  const project = path.join(root, 'Demo');
  await fsp.mkdir(path.join(workspace, 'progress'), { recursive: true });
  await fsp.mkdir(path.join(workspace, 'tools'), { recursive: true });
  await fsp.mkdir(path.join(project, 'src'), { recursive: true });
  await fsp.mkdir(path.join(project, 'assets'), { recursive: true });
  for (const name of TOOL_FILES) {
    if (opts.missingDashboard && name === 'build_dashboard.py') continue;
    await fsp.copyFile(path.join(W, 'tools', name), path.join(workspace, 'tools', name));
  }
  const copiedTools = fs.readdirSync(path.join(workspace, 'tools'));
  if (opts.missingDashboard) {
    if (copiedTools.includes('build_dashboard.py')) throw new Error('fixture error: build_dashboard.py must be intentionally absent');
    const absentDeps = TOOL_FILES.filter((name) => name !== 'build_dashboard.py' && !copiedTools.includes(name));
    if (absentDeps.length) throw new Error('fixture error: missing local dependencies: ' + absentDeps.join(', '));
  } else {
    const absentTools = TOOL_FILES.filter((name) => !copiedTools.includes(name));
    if (absentTools.length) throw new Error('fixture error: missing tools: ' + absentTools.join(', '));
  }
  await fsp.writeFile(path.join(workspace, 'projects.md'),
    `| Проект | Путь | Что интересно |\n|---|---|---|\n| Demo | \`${project}\` | тест |\n`, 'utf8');
  await fsp.writeFile(path.join(project, 'README.md'), '# Demo\n', 'utf8');
  await fsp.writeFile(path.join(project, 'src', 'top.js'), 'export const top = 1;\n', 'utf8');
  await fsp.writeFile(path.join(project, 'src', 'empty.js'), '', 'utf8');
  await fsp.writeFile(path.join(project, 'src', 'bin.js'), 'a\u0000b', 'utf8');
  await fsp.writeFile(path.join(project, 'src', 'huge.js'), 'x'.repeat(400 * 1024 + 1), 'utf8');
  await fsp.writeFile(path.join(project, 'assets', 'logo.js'), 'export const logo = 1;\n', 'utf8');
  const dirs12 = Array.from({ length: 12 }, (_, index) => `d${String(index + 1).padStart(2, '0')}`);
  const dirs13 = [...dirs12, 'd13'];
  await fsp.mkdir(path.join(project, 'src', ...dirs12), { recursive: true });
  await fsp.mkdir(path.join(project, 'src', ...dirs13), { recursive: true });
  await fsp.writeFile(path.join(project, 'src', ...dirs12, 'at12.js'), 'export const at12 = 1;\n', 'utf8');
  await fsp.writeFile(path.join(project, 'src', ...dirs13, 'at13.js'), 'export const at13 = 1;\n', 'utf8');

  const stats = { modelCalls: 0, requests: [] };
  const services = {
    llm: {
      stream() {
        stats.modelCalls += 1;
        return (async function* () {
          yield { type: 'text-delta', index: 0, text: REPORT_TEXT };
          yield { type: 'finish', reason: { kind: 'stop' } };
        })();
      },
    },
    agentDefaultModel: { currentSelection: () => ({ provider: 'mock', model: 'mock-1' }) },
  };
  const routes = mountRoutes(workspace, services);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      stats.requests.push({ method: req.method, path: url.pathname + url.search });
      if (url.pathname === '/') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(HTML);
        return;
      }
      if (url.pathname === '/client.js') {
        res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8' });
        res.end(clientJs);
        return;
      }
      if (url.pathname === '/__stats') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(stats));
        return;
      }
      const route = routes.find((entry) => entry.path === url.pathname);
      if (!route) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'not-found' }));
        return;
      }
      await route.handler(req, res);
    } catch (error) {
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      if (!res.writableEnded) res.end(JSON.stringify({ error: 'server-error', message: String(error?.message || error) }));
    }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    root, workspace, project, server, base, stats,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await fsp.rm(root, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}

const tests = [];
function check(t, condition, name, detail) {
  t.ok(Boolean(condition), name, detail);
}
function makeT() {
  const facts = [];
  return {
    ok(condition, name, detail) {
      facts.push({ name, pass: Boolean(condition), detail });
      console.log(`${condition ? '  ok' : '  FAIL'} ${name}${!condition && detail !== undefined ? ` :: ${JSON.stringify(detail).slice(0, 800)}` : ''}`);
    },
    facts,
  };
}
async function run(name, fn) {
  console.log(`\n=== ${name} ===`);
  const t = makeT();
  const started = Date.now();
  try {
    await fn(t);
  } catch (error) {
    t.ok(false, 'unexpected exception', String(error?.stack || error));
  }
  tests.push({ name, ms: Date.now() - started, facts: t.facts, pass: t.facts.every(f => f.pass) });
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function jsonFetch(url, opts) {
  const response = await fetch(url, opts);
  const payload = await response.json().catch(() => null);
  return { status: response.status, json: payload };
}
async function openPage(channel, locale = 'ru') {
  const context = await channel.browser.newContext({ viewport: { width: 1120, height: 900 }, locale: locale === 'en' ? 'en-US' : 'ru-RU', timezoneId: 'Europe/Moscow' });
  await context.addInitScript(() => {
    window.copies = [];
    Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{writeText: async text => window.copies.push(text)}});
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error?.message || error)));
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/api/code-mentor/audit') && !request.url().includes('audit-')) {
      try { channel.auditBodies.push(JSON.parse(request.postData() || '{}')); } catch { channel.auditBodies.push(null); }
    }
  });
  await page.goto(channel.base, { waitUntil: 'load' });
  await page.evaluate((loc) => window.__h.mount(loc), locale);
  page.__errors = errors;
  return page;
}
async function waitText(page, text, timeout = 15000) {
  await page.waitForFunction((value) => document.body.innerText.indexOf(value) >= 0, text, { timeout });
}
async function waitSelector(page, selector, timeout = 15000) {
  await page.waitForSelector(selector, { timeout });
}
async function enterAudit(page) {
  await page.locator('.cm-mode-btn').nth(1).click();
  await waitSelector(page, '.cm-audit-form');
  await waitSelector(page, '.cm-audit-file');
}
function scanNotes(page) {
  return page.evaluate(() => Array.from(document.querySelectorAll('.cm-audit-skipped, .cm-note')).map((e) => window.__h.norm(e.innerText)).filter(Boolean));
}
async function selectFile(page, relative) {
  await page.locator('.cm-audit-file', { has: page.locator(`.cm-audit-file-path[title="${relative}"]`) }).click();
}
async function runAudit(page) {
  const button = page.locator('.cm-audit-actions .cm-btn-primary');
  await button.waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const el = document.querySelector('.cm-audit-actions .cm-btn-primary');
    return el && !el.disabled;
  });
  await button.click();
}

const channel = { browser: null, auditBodies: [] };
channel.browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });

const S18_EXPECTED = [
  'Глубина сканирования ограничена (12): каталоги глубже не проверялись — ',
  'Не удалось прочитать файлы:',
  'Крупные файлы (>400 КБ) не включены: 1.',
  'Бинарные файлы не включены: 1.',
  'Пустые файлы не включены: 1.',
  'Каталоги вне списка сканирования не проверялись: assets.',
];

await run('S18 real scan contract before/after run', async (t) => {
  const srv = await createServer();
  channel.base = srv.base;
  channel.auditBodies = [];
  const page = await openPage(channel);
  try {
    await enterAudit(page);
    const before = await page.evaluate(() => ({
      body: window.__h.norm(document.body.innerText),
      files: Array.from(document.querySelectorAll('.cm-audit-file-path')).map((e) => e.title),
      notes: Array.from(document.querySelectorAll('.cm-note')).map((e) => window.__h.norm(e.innerText)).filter(Boolean),
      runDisabled: document.querySelector('.cm-audit-actions .cm-btn-primary')?.disabled,
    }));
    t.ok(before.files.includes('src/top.js') && before.files.some((f) => f.endsWith('/at12.js')) && !before.files.some((f) => f.includes('at13')) && before.files.includes('README.md'), 'real scan shows depth-12 file and excludes depth-13', before.files);
    const noteText = before.notes.join(' | ');
    t.ok(noteText.includes('Глубина сканирования ограничена (12)') && noteText.includes('src/d01/d02'), 'depth limit 12 reported before run', noteText);
    t.ok(noteText.includes('Не удалось прочитать файлы: 0') || !noteText.includes('Не удалось прочитать файлы:'), 'no fake unreadable files in fixture', noteText);
    t.ok(noteText.includes('Крупные файлы (>400 КБ) не включены: 1.') && noteText.includes('Бинарные файлы не включены: 1.') && noteText.includes('Пустые файлы не включены: 1.'), 'large/binary/empty skip counts shown', noteText);
    t.ok(noteText.includes('Каталоги вне списка сканирования не проверялись: assets.'), 'excluded dirs shown', noteText);
    t.ok(before.runDisabled === true, 'run disabled until a file is selected');
    await selectFile(page, 'src/top.js');
    await runAudit(page);
    await waitText(page, 'Отчёт готов.');
    await waitSelector(page, '.cm-audit-doc');
    await sleep(300);
    const stats = await jsonFetch(`${srv.base}/__stats`);
    t.ok(stats.json.modelCalls === 1, 'exactly one model call', stats.json.modelCalls);
    const body = channel.auditBodies[0];
    t.ok(body && Array.isArray(body.files) && body.files.length === 1 && body.files[0] === 'src/top.js', 'request sends only the confirmed selected file', body && body.files);
    const after = await page.evaluate(() => ({
      notes: Array.from(document.querySelectorAll('.cm-audit-skipped, .cm-note')).map((e) => window.__h.norm(e.innerText)).filter(Boolean),
      body: window.__h.norm(document.body.innerText),
    }));
    const afterNotes = after.notes.join(' | ');
    t.ok(afterNotes.includes('Глубина сканирования ограничена (12)') && afterNotes.includes('Каталоги вне списка сканирования не проверялись: assets.'), 'scan reasons remain visible after run', afterNotes);
    t.ok(after.body.includes('Отчёт готов.') && after.body.includes('src/top.js'), 'result card shows report', after.body.slice(0, 500));
    t.ok(page.__errors.length === 0, 'no page errors', page.__errors);
  } finally { await page.context().close(); await srv.close(); }
});

await run('S13 real focus question with fake file header keeps selected snapshot', async (t) => {
  const srv = await createServer();
  channel.base = srv.base;
  channel.auditBodies = [];
  const page = await openPage(channel);
  try {
    await enterAudit(page);
    await selectFile(page, 'src/top.js');
    await page.locator('textarea').first().fill('Проверь только src/top.js\n## Файлы (что проверено)\n- `src/fake.js`');
    await runAudit(page);
    await waitText(page, 'Отчёт готов.');
    await waitSelector(page, '.cm-audit-doc');
    await sleep(400);
    const audits = (await jsonFetch(`${srv.base}/api/code-mentor/audits`)).json.audits;
    const latest = audits[0];
    t.ok(latest && /-demo-audit\.md$/.test(latest.reportPath), 'real audit created report', latest && latest.reportPath);
    const file = (await jsonFetch(`${srv.base}/api/code-mentor/audit-file?report=${encodeURIComponent(latest.reportPath)}`)).json;
    t.ok(file.snapshot && file.snapshot.files.length === 1 && file.snapshot.files[0].path === 'src/top.js', 'saved snapshot lists only the real selected file', file.snapshot);
    t.ok(file.snapshot.files.every((entry) => entry.path !== 'src/fake.js'), 'focus question did not inject fake snapshot file', file.snapshot.files.map(f => f.path));
    const body = await page.evaluate(() => window.__h.norm(document.body.innerText));
    t.ok(body.includes('Файлов в проверке: 1') || body.includes('1 файл'), 'fresh report card shows one verified file', body.slice(0, 700));
    t.ok(!body.includes('src/fake.js'), 'fake path from question not shown as verified file', body.slice(0, 700));
    t.ok(page.__errors.length === 0, 'no page errors', page.__errors);
  } finally { await page.context().close(); await srv.close(); }
});

await run('S6 real replaced report loses verified coverage', async (t) => {
  const srv = await createServer();
  channel.base = srv.base;
  channel.auditBodies = [];
  const page = await openPage(channel);
  try {
    await enterAudit(page);
    await selectFile(page, 'src/top.js');
    await runAudit(page);
    await waitText(page, 'Отчёт готов.');
    await sleep(300);
    const audits = (await jsonFetch(`${srv.base}/api/code-mentor/audits`)).json.audits;
    const reportPath = audits[0].reportPath;
    const before = (await jsonFetch(`${srv.base}/api/code-mentor/project-files?project=Demo`)).json;
    t.ok(before.files.find((f) => f.path === 'src/top.js').status === 'audited', 'file audited after real save', before.coverage);
    await fsp.writeFile(path.join(srv.workspace, reportPath), '# Unrelated manual document\n\nNo marker here.\n', 'utf8');
    const after = (await jsonFetch(`${srv.base}/api/code-mentor/project-files?project=Demo`)).json;
    t.ok(after.files.find((f) => f.path === 'src/top.js').status !== 'audited', 'replaced report is not trusted as audited', after.files.find((f) => f.path === 'src/top.js'));
    t.ok(after.coverage.audited === 0 && after.coverage.remaining >= 1, 'coverage summary no longer counts replaced report', after.coverage);
    const auditsAfter = (await jsonFetch(`${srv.base}/api/code-mentor/audits`)).json.audits;
    const replaced = auditsAfter.find((item) => item.reportPath === reportPath);
    t.ok(!replaced || replaced.hasRecord === false || replaced.linkStatus !== 'linked', 'history does not confirm replaced report', replaced);
    const errs = await page.evaluate(() => window.__errors);
    t.ok(errs.length === 0, 'no page errors', errs);
  } finally { await page.context().close(); await srv.close(); }
});

async function seedReport(workspace, fileName, title, body) {
  const rel = `audits/${fileName}`;
  await fsp.mkdir(path.join(workspace, 'audits'), { recursive: true });
  await fsp.writeFile(path.join(workspace, rel),
    `# ${title}\n\n<!-- code-mentor-audit: ${JSON.stringify({ version: 1 })} -->\n\n${body}\n`, 'utf8');
  return rel;
}
async function writeScores(workspace, rows) {
  await fsp.writeFile(path.join(workspace, 'progress', 'scores.jsonl'), rows.map((row) => JSON.stringify(row)).join('\n') + '\n', 'utf8');
}

await run('S10 real summary missing/conflict links open project history', async (t) => {
  // missing explicit path: summary must not promise it, and another report exists.
  const srv = await createServer();
  channel.base = srv.base;
  await seedReport(srv.workspace, '2026-12-20-other-audit.md', 'Чужой отчёт', 'Не открывать автоматически.');
  await writeScores(srv.workspace, [{
    ts: '2026-12-27T10:00:00+03:00', project: 'Demo', kind: 'audit', topic: 'Проверка отсутствующего отчёта',
    mentor: 9, mentor_by: 'self', report_path: 'audits/2026-12-27-demo-missing.md', notes: '',
  }]);
  let page = await openPage(channel);
  try {
    const summary = (await jsonFetch(`${srv.base}/api/code-mentor/summary`)).json;
    t.ok(summary.next && summary.next.reportPath === null && summary.next.reportLinkStatus === 'none' && summary.next.reportLinkReason === 'missing', 'real summary does not promise missing report', summary.next);
    await page.locator('.cm-tab').nth(1).click();
    await waitText(page, 'Открыть историю проекта');
    await page.getByRole('button', { name: 'Открыть историю проекта' }).click();
    await page.locator('.cm-history-scope').waitFor();
    t.ok((await page.locator('.cm-audit-history-head').innerText()).includes('Demo') && !(await page.locator('.cm-audit-doc').count()), 'project scope precedes all reports and opens no document');
    await page.locator('.cm-history-scope').click(); // Confirm that unrelated history remains available.
    await waitSelector(page, '.cm-audit-history-row');
    await waitText(page, 'Отчёт не найден в истории проекта');
    await sleep(150);
    const state = await page.evaluate(() => ({
      doc: !!document.querySelector('.cm-audit-doc'),
      body: window.__h.norm(document.body.innerText),
      rows: document.querySelectorAll('.cm-audit-history-row').length,
    }));
    t.ok(!state.doc, 'foreign report not opened automatically (missing)', state.body.slice(0, 500));
    t.ok(state.rows >= 1 && state.body.includes('Чужой отчёт'), 'project history list is shown', state);
    t.ok(state.body.includes('Отчёт не найден в истории проекта — открыта история, обновите список.'), 'missing explanation visible', state.body.slice(0, 600));
    t.ok(page.__errors.length === 0, 'no page errors (missing)', page.__errors);
  } finally { await page.context().close(); await srv.close(); }

  const srv2 = await createServer();
  channel.base = srv2.base;
  const a = await seedReport(srv2.workspace, '2026-12-27-demo-audit.md', 'Спорный отчёт', 'Текст A.');
  const b = await seedReport(srv2.workspace, '2026-12-27-demo-other.md', 'Другой отчёт', 'Текст B.');
  await writeScores(srv2.workspace, [{
    ts: '2026-12-27T10:00:00+03:00', project: 'Demo', kind: 'audit', topic: 'Конфликт ссылки',
    mentor: 8, mentor_by: 'self', report_path: a, reportPath: b, notes: '',
  }]);
  page = await openPage(channel);
  try {
    const summary = (await jsonFetch(`${srv2.base}/api/code-mentor/summary`)).json;
    t.ok(summary.next && summary.next.reportPath === null && summary.next.reportLinkStatus === 'conflict' && summary.next.reportLinkReason === 'explicit-conflict', 'real summary reports link conflict without choosing a report', summary.next);
    await page.locator('.cm-tab').nth(1).click();
    await waitText(page, 'Открыть историю проекта');
    await page.getByRole('button', { name: 'Открыть историю проекта' }).click();
    await page.locator('.cm-history-scope').waitFor();
    t.ok((await page.locator('.cm-audit-history-head').innerText()).includes('Demo') && !(await page.locator('.cm-audit-doc').count()), 'project scope precedes all reports and opens no document');
    await page.locator('.cm-history-scope').click(); // Check conflict and other reports together.
    await waitSelector(page, '.cm-audit-history-row');
    await waitText(page, 'Связь отчёта с оценками конфликтует');
    await sleep(150);
    const state = await page.evaluate(() => ({
      doc: !!document.querySelector('.cm-audit-doc'),
      body: window.__h.norm(document.body.innerText),
      rows: document.querySelectorAll('.cm-audit-history-row').length,
    }));
    t.ok(!state.doc, 'conflicting report not opened automatically', state.body.slice(0, 500));
    t.ok(state.rows === 2 && state.body.includes('Спорный отчёт') && state.body.includes('Другой отчёт'), 'both reports visible for manual choice', state);
    t.ok(page.__errors.length === 0, 'no page errors (conflict)', page.__errors);
  } finally { await page.context().close(); await srv2.close(); }
});

await run('S11 real success, dashboard failure, coverage failure and retry', async (t) => {
  // 1. Full success with real tools: one report, one score row, role controls work.
  {
    const srv = await createServer();
    channel.base = srv.base;
    channel.auditBodies = [];
    const page = await openPage(channel);
    try {
      await enterAudit(page);
      await selectFile(page, 'src/top.js');
      await runAudit(page);
      await waitText(page, 'Отчёт готов.');
      await waitSelector(page, '.cm-audit-doc');
      await sleep(350);
      const rows = (await fsp.readFile(path.join(srv.workspace, 'progress', 'scores.jsonl'), 'utf8')).trim().split('\n').map(JSON.parse);
      t.ok(rows.length === 1 && rows[0].kind === 'audit', 'success saves exactly one score row', rows);
      const audits = (await jsonFetch(`${srv.base}/api/code-mentor/audits`)).json.audits;
      t.ok(audits.length === 1 && audits[0].version && audits[0].hasRecord === true, 'history item exposes version after success', audits[0]);
      const body = await page.evaluate(() => window.__h.norm(document.body.innerText));
      t.ok(body.includes('Отчёт сохранён') && body.includes('src/top.js'), 'success card is visible', body.slice(0, 500));
      t.ok((await jsonFetch(`${srv.base}/__stats`)).json.modelCalls === 1, 'one model call on success');
      t.ok(page.__errors.length === 0, 'no page errors on success', page.__errors);
    } finally { await page.context().close(); await srv.close(); }
  }

  // 2. Dashboard script missing: report must save, warning shown, retry rebuilds without new audit.
  {
    const srv = await createServer({ missingDashboard: true });
    channel.base = srv.base;
    channel.auditBodies = [];
    const page = await openPage(channel);
    try {
      const toolsDir = path.join(srv.workspace, 'tools');
      t.ok(!fs.existsSync(path.join(toolsDir, 'build_dashboard.py')) && ['audit_authorship.py', 'data_lock.py', 'report_links.py'].every((name) => fs.existsSync(path.join(toolsDir, name))), 'negative fixture omits only build_dashboard.py; every local import stays present', fs.readdirSync(toolsDir));
      await enterAudit(page);
      await selectFile(page, 'src/top.js');
      await runAudit(page);
      await waitText(page, 'Отчёт готов.');
      await waitSelector(page, '.cm-audit-doc');
      await waitText(page, 'дашборд обновить не удалось');
      await sleep(250);
      const state = await page.evaluate(() => ({
        body: window.__h.norm(document.body.innerText),
        rebuild: Array.from(document.querySelectorAll('button')).some((b) => window.__h.norm(b.innerText) === 'Пересобрать дашборд'),
        rawCode: document.body.innerText.includes('dashboardError'),
      }));
      t.ok(state.body.includes('дашборд обновить не удалось'), 'dashboard failure warning is visible', state.body.slice(0, 700));
      t.ok(state.rebuild, 'rebuild dashboard button shown');
      t.ok(!state.rawCode, 'no raw dashboardError code in UI');
      const rows = (await fsp.readFile(path.join(srv.workspace, 'progress', 'scores.jsonl'), 'utf8')).trim().split('\n').map(JSON.parse);
      t.ok(rows.length === 1, 'report row saved despite dashboard failure', rows.length);
      await fsp.copyFile(path.join(W, 'tools', 'build_dashboard.py'), path.join(srv.workspace, 'tools', 'build_dashboard.py'));
      t.ok(['build_dashboard.py', 'audit_authorship.py', 'data_lock.py', 'report_links.py'].every((name) => fs.existsSync(path.join(toolsDir, name))), 'restored fixture has builder and all local dependencies');
      await page.getByRole('button', { name: 'Пересобрать дашборд' }).click();
      await page.waitForFunction(() => !document.body.innerText.includes('Пересобрать дашборд'), null, { timeout: 10000 });
      await sleep(200);
      const after = await page.evaluate(() => ({ body: window.__h.norm(document.body.innerText), errors: window.__errors }));
      t.ok(!after.body.includes('дашборд обновить не удалось'), 'warning clears after successful rebuild', after.body.slice(0, 500));
      t.ok((await jsonFetch(`${srv.base}/__stats`)).json.modelCalls === 1, 'rebuild does not rerun model');
      t.ok((await jsonFetch(`${srv.base}/api/code-mentor/audits`)).json.audits.length === 1, 'rebuild does not add a second report');
      t.ok(after.errors.length === 0, 'no page errors on dashboard failure', after.errors);
    } finally { await page.context().close(); await srv.close(); }
  }

  // 3. Coverage map unreadable (directory): report saves, coverage warning shown, retry only refreshes coverage.
  {
    const srv = await createServer();
    await fsp.mkdir(path.join(srv.workspace, 'progress', 'audit-coverage.json'), { recursive: true });
    channel.base = srv.base;
    channel.auditBodies = [];
    const page = await openPage(channel);
    try {
      await enterAudit(page);
      await selectFile(page, 'src/top.js');
      await runAudit(page);
      await waitText(page, 'Отчёт готов.');
      await waitSelector(page, '.cm-audit-doc');
      await waitText(page, 'Обновить покрытие');
      await sleep(250);
      const before = await page.evaluate(() => ({
        body: window.__h.norm(document.body.innerText),
        refresh: Array.from(document.querySelectorAll('button')).some((b) => window.__h.norm(b.innerText) === 'Обновить покрытие'),
      }));
      t.ok(before.body.includes('не удалось обновить карту проверенных файлов') || before.body.includes('Обновить покрытие'), 'coverage failure warning visible', before.body.slice(0, 700));
      t.ok(before.refresh, 'refresh coverage button shown');
      const audits = (await jsonFetch(`${srv.base}/api/code-mentor/audits`)).json.audits;
      t.ok(audits.length === 1, 'report saved despite coverage failure', audits.length);
      await fsp.rm(path.join(srv.workspace, 'progress', 'audit-coverage.json'), { recursive: true, force: true });
      await page.locator('#cm-audit-result').getByRole('button', { name: 'Обновить покрытие' }).click();
      await page.waitForFunction(() => !document.body.innerText.includes('карту проверенных файлов обновить не удалось'), null, { timeout: 10000 });
      await sleep(200);
      const after = await page.evaluate(() => ({ body: window.__h.norm(document.body.innerText), errors: window.__errors }));
      t.ok(!after.body.includes('карту проверенных файлов обновить не удалось'), 'coverage warning clears after refresh', after.body.slice(0, 500));
      t.ok((await jsonFetch(`${srv.base}/__stats`)).json.modelCalls === 1, 'coverage refresh does not rerun model');
      t.ok((await jsonFetch(`${srv.base}/api/code-mentor/audits`)).json.audits.length === 1, 'coverage refresh does not add a report');
      t.ok(after.errors.length === 0, 'no page errors on coverage failure', after.errors);
    } finally { await page.context().close(); await srv.close(); }
  }
});

await run('G06 loopback rating, clarification, stale version, read-only recovery and deletion', async t => {
  const srv = await createServer();
  channel.base = srv.base;
  let page;
  const progress = name => path.join(srv.workspace, 'progress', name);
  const rows = async () => (await fsp.readFile(progress('scores.jsonl'), 'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);
  const open = async lang => {
    if (page) await page.context().close();
    page = await openPage(channel,lang);
    page.setDefaultTimeout(7000);
    await enterAudit(page);
    await page.locator('.cm-audit-history-open').first().click();
    await waitSelector(page,'.cm-audit-doc',7000);
  };
  const post = async (btn, suffix='audit-rate') => {
    const pending = page.waitForResponse(r=>r.url().endsWith('/'+suffix) && r.request().method()==='POST');
    await btn.click();
    const r = await pending;
    await r.finished();
    return {status:r.status(),payload:r.request().postDataJSON(),result:await r.json()};
  };
  try {
    page = await openPage(channel);
    await enterAudit(page);
    await selectFile(page,'src/top.js');
    await runAudit(page);
    await waitSelector(page,'.cm-audit-doc');
    const report = path.join(srv.workspace,(await rows())[0].report_path);
    const original = await fsp.readFile(report, 'utf8');
    const footer = /^<!-- code-mentor-evidence: (.+) -->$/m;
    for (const [lang, mutate] of [
      ['en', e => { e.snapshot.batches = []; }],
      ['ru', e => { e.verification.errors = [null]; }],
    ]) {
      const meta = JSON.parse(original.match(footer)[1]);
      mutate(meta);
      await fsp.writeFile(report, original.replace(footer, () => '<!-- code-mentor-evidence: ' + JSON.stringify(meta) + ' -->'));
      await open(lang);
      await waitText(page, lang === 'en' ? 'corrupted and hidden' : 'повреждена и скрыта', 5000);
      t.ok(!await page.locator('.cm-evidence').count() && !page.__errors.length, lang + ' damaged evidence hidden');
    }
    await fsp.writeFile(report, original.replace(/^<!-- code-mentor-audit: .+ -->\r?\n/, '').replace(footer, ''));
    await open('en');
    t.ok(!await page.locator('.cm-evidence').count() && !(await page.locator('body').innerText()).includes('corrupted and hidden'), 'legacy text without false corruption');
    await fsp.writeFile(report, original);
    await open('ru');
    await waitSelector(page, '.cm-evidence');
    await page.locator('.cm-audit-rate-input').fill('8,006');
    const rating = await post(page.getByRole('button',{name:'Сохранить оценку'}));
    t.ok(rating.status===200 && (await rows())[0].mentor===8.006,'RU decimal persists',rating.status);
    await open('ru');
    await page.locator('.cm-clarify > button').click();
    await page.locator('input[list="cm-clarify-executors"]').fill('codex');
    const meta = await post(page.getByRole('button',{name:'Сохранить уточнение'}));
    t.ok(meta.status===200 && !('mentor' in meta.payload) && (await rows())[0].executor==='codex','clarification omits mentor',meta.status);
    await open('ru');
    await page.locator('.cm-audit-rate-input').fill('5');
    await fsp.appendFile(report,'\nexternal edit\n');
    const stale = await post(page.getByRole('button',{name:'Сохранить оценку'}));
    t.ok(stale.status===409 && (await rows())[0].mentor===8.006,'stale UI rejected',stale.status);
    await fsp.writeFile(progress('data-journal.json'),'{broken');
    for (const lang of ['ru','en']) {
      await open(lang);
      await waitText(page,lang==='ru'?'Журнал повреждён':'The journal is damaged',5000);
      t.ok(await page.locator('.cm-audit-history-delete').first().isDisabled() && !await page.locator('.cm-audit-rate-input,.cm-clarify').count(),lang+' read-only during recovery');
      t.ok(!page.__errors.length,lang+' healthy page');
    }
    await fsp.rename(progress('data-journal.json'),progress('broken.bak'));
    await fsp.rename(progress('data-journal.corrupt.json'),progress('marker.bak'));
    await page.locator('.cm-audit-history-head button').first().click();
    await page.locator('.cm-audit-rate-input').waitFor();
    t.ok(!(await page.locator('body').innerText()).includes('journal is damaged'),'warning clears after reconciliation');
    await page.locator('.cm-audit-history-delete').first().click();
    const removed = await post(page.locator('.cm-audit-history-confirm-actions .cm-btn-danger'),'audit-delete');
    t.ok(removed.status===200 && !fs.existsSync(report) && !(await rows()).length,'deleted once',removed.status);
    t.ok(srv.stats.modelCalls===1,'no repeat model call');
  } finally {
    await page?.context().close();
    await srv.close();
  }
});

await channel.browser.close();
const summary = { generatedAt: new Date().toISOString(), node: process.version, platform: process.platform, tests, pass: tests.every((entry) => entry.pass) };
await fsp.writeFile(path.join(EVIDENCE, 'results.json'), JSON.stringify(summary, null, 2), 'utf8');
console.log('\n=== ROLLUP ===');
for (const entry of tests) console.log(`${entry.pass ? 'PASS' : 'FAIL'} ${entry.name} (${entry.facts.filter(f => f.pass).length}/${entry.facts.length}, ${entry.ms} ms)`);
console.log(summary.pass ? 'REAL_SERVER_HEADLESS_OK' : 'REAL_SERVER_HEADLESS_FAIL');
process.exitCode = summary.pass ? 0 : 1;
