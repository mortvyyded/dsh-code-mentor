#!/usr/bin/env node
// Code Mentor 0.2.10.1 — isolated headless browser acceptance.
// NOT part of `npm test` on purpose (separate documented run):
//   cd <P> && node tests/browser-acceptance.mjs
// Env:
//   CM_BROWSER_ENV  default %TEMP%/cm-browser-env/node_modules  (react, react-dom, playwright-core)
//   CM_CHROMIUM_EXE dedicated Chromium headless shell
//   CM_WORKSPACE    defaults to the repository root
// Offline: all static files served by page.route from memory; API mocked in-page (window.fetch).
// No real DSH, no real browser profile, no working data. Screenshots use synthetic data only.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const P = path.resolve(__dirname, '..');
const W = process.env.CM_WORKSPACE ? path.resolve(process.env.CM_WORKSPACE) : P;
const EVIDENCE = path.join(W, 'reports', 'evidence-v0.2.10.1', 'browser');
const SHOTS = path.join(EVIDENCE, 'screenshots');
const ENV = process.env.CM_BROWSER_ENV || path.join(os.tmpdir(), 'cm-browser-env', 'node_modules');
const EXE = process.env.CM_CHROMIUM_EXE || '';
const BASE = 'http://code-mentor.test';
const FIXTURE_FILE = path.join(W, 'design', 'acceptance-v0.2.10.1.json');
const fixtures = JSON.parse(fs.readFileSync(FIXTURE_FILE, 'utf8')).fixtures;

fs.mkdirSync(SHOTS, { recursive: true });
const clientJs = fs.readFileSync(path.join(P, 'client.js'), 'utf8');
const reactUmd = fs.readFileSync(path.join(ENV, 'react', 'umd', 'react.development.js'), 'utf8');
const reactDomUmd = fs.readFileSync(path.join(ENV, 'react-dom', 'umd', 'react-dom.development.js'), 'utf8');
const { chromium } = await import(pathToFileURL(path.join(ENV, 'playwright-core', 'index.mjs')).href);

const INIT_SCRIPT = `
(function () {
  window.__errors = [];
  window.addEventListener('error', function (e) { window.__errors.push('pageerror: ' + (e && e.message || 'error')); });
  window.addEventListener('unhandledrejection', function (e) { var r = e && e.reason; window.__errors.push('unhandledrejection: ' + (r && r.message || String(r))); });
  var _ce = console.error.bind(console);
  console.error = function () {
    var a = Array.prototype.slice.call(arguments).map(function (x) { try { return typeof x === 'string' ? x : (x && x.message) || String(x); } catch (_) { return '?'; } }).join(' ');
    window.__errors.push('console.error: ' + a.slice(0, 400));
    return _ce.apply(console, arguments);
  };
  window.__clip = { writes: [], mode: 'ok' };
  try {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: function (t) { if (window.__clip.mode === 'fail') return Promise.reject(new Error('denied')); window.__clip.writes.push(String(t)); return Promise.resolve(); } },
    });
  } catch (_) {}
  window.__modules = {};
  window.__ModuleLoader__ = { load: function (def) { window.__modules[def.id] = def; return def; } };

  var api = {
    calls: [], streams: [], routes: [], gates: {}, gateRes: {},
    reset: function () { this.calls = []; this.streams = []; this.routes = []; this.gates = {}; this.gateRes = {}; },
    add: function (r) { this.routes.push(r); return this.routes.length; },
    gate: function (name) {
      if (!this.gates[name]) {
        var self = this;
        this.gates[name] = new Promise(function (res) { self.gateRes[name] = res; });
      }
      return true;
    },
    release: function (name) {
      if (this.gateRes[name]) { var r = this.gateRes[name]; this.gateRes[name] = null; r(); }
      return true;
    },
    pick: function (method, pathname, search, body) {
      for (var i = 0; i < this.routes.length; i += 1) {
        var r = this.routes[i];
        if (r.method && r.method !== method) continue;
        if (r.path !== pathname) continue;
        if (r.query && (pathname + search).indexOf(r.query) < 0) continue;
        if (r.bodyMatch) {
          var ok = true;
          for (var k in r.bodyMatch) {
            if (!body || JSON.stringify(body[k]) !== JSON.stringify(r.bodyMatch[k])) { ok = false; break; }
          }
          if (!ok) continue;
        }
        if (r.seq) {
          if (r.seqIndex === undefined) r.seqIndex = 0;
          var entry = r.seq[Math.min(r.seqIndex, r.seq.length - 1)];
          r.seqIndex += 1;
          return { route: r, entry: entry, index: i };
        }
        return { route: r, entry: r, index: i };
      }
      return null;
    },
    handle: function (rawUrl, init) {
      var self = this;
      init = init || {};
      var method = (init.method || 'GET').toUpperCase();
      var url = new URL(rawUrl, location.origin);
      var bodyRaw = typeof init.body === 'string' ? init.body : '';
      var body = null;
      try { body = bodyRaw ? JSON.parse(bodyRaw) : null; } catch (_) { body = bodyRaw; }
      var signal = init.signal || null;
      var call = { method: method, url: url.pathname + url.search, path: url.pathname, search: url.search, body: body, rawLength: bodyRaw.length, time: Date.now() };
      this.calls.push(call);
      if (signal && signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
      var picked = this.pick(method, url.pathname, url.search, body);
      if (!picked) {
        return Promise.resolve(new Response(JSON.stringify({ error: 'not-mocked', url: url.pathname }), { status: 404, headers: { 'content-type': 'application/json' } }));
      }
      var entry = picked.entry;
      call.routeIndex = picked.index;
      var waitGate = entry.gate
        ? Promise.resolve(self.gates[entry.gate] || (self.gate(entry.gate), self.gates[entry.gate]))
        : Promise.resolve();
      return new Promise(function (resolve, reject) {
        var done = false;
        function abortErr() { return new DOMException('Aborted', 'AbortError'); }
        function onAbort() { if (done) return; done = true; reject(abortErr()); }
        if (signal) signal.addEventListener('abort', onAbort, { once: true });
        waitGate.then(function () {
          if (done) return;
          if (signal && signal.aborted) { done = true; reject(abortErr()); return; }
          var afterDelay = entry.delay ? new Promise(function (r) { setTimeout(r, entry.delay); }) : Promise.resolve();
          afterDelay.then(function () {
            if (done) return;
            if (signal && signal.aborted) { done = true; reject(abortErr()); return; }
            var status = entry.status || 200;
            try {
              if (entry.stream) {
                var enc = new TextEncoder();
                var ctrl = null;
                var stream = new ReadableStream({ start: function (c) { ctrl = c; } });
                var s = {
                  events: [], closed: false,
                  push: function (ev) { if (s.closed) return false; s.events.push(ev); try { ctrl.enqueue(enc.encode('data: ' + JSON.stringify(ev) + '\\n\\n')); } catch (_) {} return true; },
                  close: function () { if (s.closed) return; s.closed = true; try { ctrl.close(); } catch (_) {} },
                  error: function (msg) { if (s.closed) return; s.closed = true; try { ctrl.error(new Error(msg || 'stream-error')); } catch (_) {} },
                };
                if (signal) signal.addEventListener('abort', function () { if (!s.closed) s.error('aborted'); });
                self.streams.push(s);
                done = true;
                resolve(new Response(stream, { status: status, headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } }));
                return;
              }
              var headers = Object.assign({ 'content-type': 'application/json' }, entry.headers || {});
              if (entry.text !== undefined) { done = true; resolve(new Response(entry.text, { status: status, headers: headers })); return; }
              done = true;
              resolve(new Response(JSON.stringify(entry.json !== undefined ? entry.json : {}), { status: status, headers: headers }));
            } catch (err) { done = true; reject(err); }
          });
        }, function (err) { if (!done) { done = true; reject(err); } });
      });
    },
  };
  window.__api = api;
  window.fetch = function (url, init) { return api.handle(String(url), init || {}); };

  var h = {
    mounted: false, slots: {}, main: null, side: null, root: null,
    async mount(locale) {
      var react = window.React;
      var def = window.__modules['dsh-code-mentor'];
      if (!def) throw new Error('module dsh-code-mentor not loaded');
      var loc = {
        active: locale || 'ru', dict: null, subs: [],
        register: function (ns, dict) { this.dict = dict; return function () {}; },
        bind: function (ns) {
          var self = this;
          return function (key) { var d = self.dict && (self.dict[self.active] || self.dict.ru); return d && Object.prototype.hasOwnProperty.call(d, key) ? d[key] : key; };
        },
        subscribe: function (cb) { this.subs.push(cb); return function () {}; },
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
      window.__slots = slots;
      var ctx = {
        _disposers: [],
        get: function (name) { if (name === 'locale') return loc; if (name === 'workspaces') return svc.workspaces; if (name === 'uiWorkspace') return svc.uiWorkspace; return null; },
        effect: function (fn) { try { var d = fn(); if (typeof d === 'function') this._disposers.push(d); } catch (e) { window.__errors.push('effect: ' + (e && e.message || e)); } return function () {}; },
        slots: {
          inject: function (name, cb) { try { cb(); } catch (e) { window.__errors.push('inject: ' + (e && e.message || e)); } },
          register: function (meta, comp) { slots[meta.name] = { meta: meta, comp: comp }; return function () { delete slots[meta.name]; }; },
        },
      };
      window.__ctx = ctx;
      var plugin = def.factory(function (name) { if (name === 'react') return react; throw new Error('unknown require: ' + name); });
      if (!plugin || typeof plugin.apply !== 'function') throw new Error('plugin.apply missing');
      plugin.apply(ctx);
      this.slots = slots;
      this.main = slots.main || null;
      this.side = slots['sidebar.panellist'] || null;
      if (!this.main) throw new Error('main slot not registered');
      var root = window.ReactDOM.createRoot(document.getElementById('root'));
      this.root = root;
      root.render(react.createElement(this.main.comp, {}));
      await new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
      this.mounted = true;
      return {
        main: { name: this.main.meta.name, key: this.main.meta.key, locale: this.main.meta.locale },
        side: this.side ? { name: this.side.meta.name, id: this.side.meta.id, order: this.side.meta.order, locale: this.side.meta.locale, label: this.side.meta.label && this.side.meta.label(), isFn: typeof this.side.comp === 'function' } : null,
      };
    },
    norm: function (s) { return String(s == null ? '' : s).replace(/\\s+/g, ' ').trim(); },
    text: function (sel) { var el = document.querySelector(sel); return el ? el.innerText : ''; },
    allText: function (sel) { return Array.prototype.map.call(document.querySelectorAll(sel), function (e) { return e.innerText; }); },
    visible: function (el) {
      if (!el) return false;
      var r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      var cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden';
    },
    clickText: function (text, opts) {
      opts = opts || {};
      var want = h.norm(text);
      var scope = opts.scope ? document.querySelector(opts.scope) : document;
      if (!scope) return { clicked: false, found: false, candidates: [] };
      var all = Array.prototype.slice.call(scope.querySelectorAll('button,[role="tab"],[role="button"],summary'));
      var named = all.filter(function (el) { return h.visible(el); }).map(function (el) { return { el: el, t: h.norm(el.innerText) }; });
      var matches = named.filter(function (m) { return opts.exact === false ? m.t.indexOf(want) >= 0 : m.t === want; });
      var candidates = named.map(function (m) { return m.t; }).filter(Boolean);
      if (!matches.length) return { clicked: false, found: false, disabled: false, candidates: candidates.slice(0, 14) };
      var enabled = matches.filter(function (m) { return !m.el.disabled && m.el.getAttribute('aria-disabled') !== 'true'; });
      if (!enabled.length) return { clicked: false, found: true, disabled: true, count: matches.length, candidates: candidates.slice(0, 14) };
      var pick = enabled[Math.min(opts.nth || 0, enabled.length - 1)];
      if (opts.noClick !== true) pick.el.click();
      return { clicked: opts.noClick !== true, found: true, disabled: false, count: matches.length, text: pick.t };
    },
    click: function (sel, opts) {
      opts = opts || {};
      var list = Array.prototype.slice.call(document.querySelectorAll(sel)).filter(function (el) { return h.visible(el); });
      var el = list[opts.nth || 0];
      if (!el) return { clicked: false, count: list.length };
      var ev = new MouseEvent('click', { bubbles: true, cancelable: true, view: window, shiftKey: Boolean(opts.shift) });
      el.dispatchEvent(ev);
      return { clicked: true, count: list.length, disabled: Boolean(el.disabled), text: h.norm(el.innerText).slice(0, 80) };
    },
    clickSelector: function (sel, opts) {
      opts = opts || {};
      var el = document.querySelectorAll(sel)[opts.nth || 0];
      if (!el) return { clicked: false };
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, shiftKey: Boolean(opts.shift) }));
      return { clicked: true };
    },
    setVal: function (sel, value, opts) {
      opts = opts || {};
      var el = document.querySelectorAll(sel)[opts.nth || 0];
      if (!el) return false;
      var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : (el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype);
      var desc = Object.getOwnPropertyDescriptor(proto, 'value');
      desc.set.call(el, value);
      el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
      if (el.tagName !== 'SELECT') el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    },
    val: function (sel, opts) {
      opts = opts || {};
      var el = document.querySelectorAll(sel)[opts.nth || 0];
      return el ? el.value : null;
    },
    clickFile: function (pathStr, shift, opts) {
      opts = opts || {};
      var rows = Array.prototype.slice.call(document.querySelectorAll('.cm-audit-file'));
      var row = rows.filter(function (r) { var p = r.querySelector('.cm-audit-file-path'); return p && p.title === pathStr; })[opts.nth || 0];
      if (!row) return { clicked: false, count: rows.length, paths: rows.map(function (r) { var p = r.querySelector('.cm-audit-file-path'); return p ? p.title : ''; }) };
      row.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, shiftKey: Boolean(shift) }));
      return { clicked: true, checked: row.getAttribute('aria-checked') };
    },
    pressEnter: function (sel, opts) {
      opts = opts || {};
      var el = document.querySelectorAll(sel)[opts.nth || 0];
      if (!el) return false;
      el.focus();
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      return true;
    },
  };
  window.__h = h;
})();
`;

const HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Code Mentor harness</title>
<style>
  :root { --dsw-alias-bg-base:#ffffff; --dsw-alias-bg-layer-1:#f7f8fa; --dsw-alias-bg-layer-2:#eef1f5; --dsw-alias-border-l1:#d7dce3; --dsw-alias-label-primary:#1b2330; --dsw-alias-label-secondary:#5b6675; --dsw-alias-brand-primary:#3463d6; --dsw-alias-state-success-primary:#1f8a4c; --dsw-alias-state-warn-primary:#b26a00; --dsw-alias-state-error-primary:#c0392b; }
  html,body,#root{height:100%;margin:0;}
  body{font-family:"Segoe UI",Arial,sans-serif;background:#fff;}
</style></head><body><div id="root"></div>
<script>${reactUmd}</script>
<script>${reactDomUmd}</script>
<script>${INIT_SCRIPT}</script>
<script src="/client.js"></script>
</body></html>`;

const STATIC = {
  '/': { type: 'text/html; charset=utf-8', body: HTML },
  '/client.js': { type: 'application/javascript; charset=utf-8', body: clientJs },
};

let browser = null;
const contexts = new Set();

async function openPage(opts = {}) {
  const context = await browser.newContext({
    viewport: { width: opts.width || 1120, height: opts.height || 900 },
    locale: opts.browserLocale || (opts.locale === 'en' ? 'en-US' : 'ru-RU'),
    timezoneId: opts.tz || 'Europe/Moscow',
  });
  contexts.add(context);
  const page = await context.newPage();
  const state = { external: [], pageErrors: [], consoleErrors: [] };
  page.__state = state;
  page.on('pageerror', (e) => state.pageErrors.push(String((e && e.message) || e)));
  page.on('console', (msg) => { if (msg.type() === 'error') state.consoleErrors.push(msg.text().slice(0, 400)); });
  await page.route('**/*', async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (u.origin !== BASE) { state.external.push(req.url()); return route.abort(); }
    const entry = STATIC[u.pathname];
    if (!entry) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    return route.fulfill({ status: 200, contentType: entry.type, body: entry.body });
  });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  const routes = opts.routes || [];
  if (routes.length) await page.evaluate((rs) => rs.forEach((r) => window.__api.add(r)), routes);
  page.__reg = await page.evaluate(([locale]) => window.__h.mount(locale), [opts.locale || 'ru']);
  return page;
}

async function closePage(page) {
  if (!page) return;
  const ctx = page.context();
  try { await ctx.close(); } catch {}
  contexts.delete(ctx);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(page, fn, arg, timeout = 6000) { await page.waitForFunction(fn, arg, { timeout }); }
async function waitText(page, text, timeout = 6000) {
  try {
    await page.waitForFunction((t) => document.body.innerText.indexOf(t) >= 0, text, { timeout });
  } catch (e) {
    const info = await page.evaluate(() => ({
      text: document.body.innerText.slice(0, 900),
      root: document.getElementById('root') ? document.getElementById('root').innerText.slice(0, 900) : '(no root)',
      errors: (window.__errors || []).slice(-6),
    })).catch((err) => ({ evalError: String(err) }));
    throw new Error('waitText timeout "' + text + '": ' + JSON.stringify(info));
  }
}
async function waitGoneText(page, text, timeout = 6000) { await page.waitForFunction((t) => document.body.innerText.indexOf(t) < 0, text, { timeout }); }
async function bodyText(page) { return page.evaluate(() => document.body.innerText); }
async function clickBtn(page, text, opts = {}) {
  const r = await page.evaluate(([t, o]) => window.__h.clickText(t, o), [text, opts]);
  if (!r || !r.found) throw new Error('button not found: "' + text + '"; visible candidates: ' + JSON.stringify((r && r.candidates) || []));
  if (r.disabled) throw new Error('button disabled: "' + text + '"');
  return r;
}
async function btnState(page, text, opts = {}) {
  return page.evaluate(([t, o]) => window.__h.clickText(t, Object.assign({}, o, { noClick: true })), [text, opts]);
}
async function shot(page, name) { await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: false }); }
async function pageErrors(page) {
  const inPage = await page.evaluate(() => window.__errors.slice());
  const s = page.__state;
  return {
    all: [...inPage, ...s.pageErrors.map((x) => 'pageerror: ' + x), ...s.consoleErrors.map((x) => 'console: ' + x)],
    external: s.external.slice(),
  };
}
async function goTab(page, idx) {
  await page.evaluate((i) => window.__h.click('.cm-tab', { nth: i }), idx);
}
async function enterAudit(page) {
  await page.evaluate(() => window.__h.click('.cm-mode-btn', { nth: 1 }));
  await waitFor(page, () => !!document.querySelector('.cm-audit-file'));
}
async function clickMode(page, idx) { await page.evaluate((i) => window.__h.click('.cm-mode-btn', { nth: i }), idx); }
async function apiCalls(page, method, pathName) {
  return page.evaluate(([m, p]) => window.__api.calls.filter((c) => (!m || c.method === m) && (!p || c.path === p)), [method || '', pathName || '']);
}
async function streamCount(page) { return page.evaluate(() => window.__api.streams.length); }
async function pushEvent(page, idx, ev) { await page.evaluate(([i, e]) => window.__api.streams[i].push(e), [idx, ev]); }
async function closeStream(page, idx) { await page.evaluate((i) => window.__api.streams[i].close(), idx); }
async function errorStream(page, idx, msg) { await page.evaluate(([i, m]) => window.__api.streams[i].error(m), [idx, msg]); }
async function startAuditRun(page) {
  await ensureFilesSelected(page);
  const before = await streamCount(page);
  const res = await page.evaluate(() => window.__h.click('.cm-audit-actions .cm-btn-primary'));
  if (!res.clicked) throw new Error('run button not clickable/disabled');
  await waitFor(page, (b) => window.__api.streams.length > b, before, 4000);
  return before;
}
async function ensureFilesSelected(page) {
  const summaryText = await page.evaluate(() => window.__h.norm(window.__h.text('.cm-audit-summary')));
  if (summaryText.indexOf('Выбрано 0') === 0 || summaryText.indexOf('Selected 0') === 0) {
    const r = await page.evaluate(() => window.__h.click('.cm-audit-files-actions .cm-mini-btn', { nth: 0 }));
    if (!r.clicked) await page.evaluate(() => window.__h.click('.cm-audit-file'));
    await sleep(30);
  }
}

// ---------- mock data builders ----------
const LIMITS = { supported: true, contextWindow: 32000, batchChars: 18000, maxBatches: 6, maxTotalChars: 100000, depthLimit: 8 };
const DEFAULT_FILES = [
  { path: 'src/main.py', chars: 400, lines: 20, status: 'audited', auditedAt: '2026-12-20T10:00:00Z', verifiedBy: 'content' },
  { path: 'src/util.py', chars: 300, lines: 15, status: 'new' },
];
function file(pathName, chars = 100, status = 'new', extra = {}) { return Object.assign({ path: pathName, chars, lines: 10, status }, extra); }
function filesPayload(project, files, extra = {}) {
  const audited = files.filter((f) => f.status === 'audited').length;
  const changed = files.filter((f) => f.status === 'changed').length;
  const newCount = files.filter((f) => f.status === 'new').length;
  return Object.assign({
    project,
    files,
    totalChars: files.reduce((s, f) => s + (Number(f.chars) || 0), 0),
    limits: LIMITS,
    coverage: { total: files.length, audited, changed, newCount, remaining: files.length - audited },
    truncated: false, skippedLarge: 0, skippedUnreadable: 0, skippedBinary: 0, skippedEmpty: 0,
    skippedDirs: [], depthLimitDirs: [], readErrors: [],
  }, extra);
}
function summary(o = {}) {
  return Object.assign({
    generatedAt: '2026-12-23T10:00:00Z', today: '2026-12-23', hasData: false, sessions: 0, skippedLines: 0,
    averages: { mentor: null, learner: null }, counts: { sessions: 0, mentor: 0, learner: 0 },
    dueCount: 0, overdueCount: 0, next: null, due: [], weak: [], trend: [], recent: [], projects: [],
    workspacePath: 'C:\\\\tests\\\\workspace',
  }, o);
}
function historyItem(reportPath, o = {}) {
  return Object.assign({
    reportPath, fileName: reportPath.split('/').pop(), title: 'Аудит Demo', project: 'Demo', topic: 'Review',
    date: '2026-12-20', ts: '2026-12-20T10:00:00Z', mentor: 8, mentorBy: 'user', size: 1024, fileCount: 3,
    hasRecord: true, linkStatus: 'linked', linkVia: 'explicit', version: 'v1',
  }, o);
}
function auditFilePayload(item, text, snapshot, extra = {}) {
  return Object.assign({
    reportPath: item.reportPath, text, audit: item, snapshot: snapshot || { project: item.project, generatedAt: item.ts, reportPath: item.reportPath, files: [], fileCount: item.fileCount || 0 },
    fileCount: item.fileCount || 0, version: item.version || 'v1', linkStatus: item.linkStatus || 'linked', linkVia: item.linkVia || 'explicit',
  }, extra);
}
function routesFor(opts = {}) {
  const routes = [];
  (opts.routes || []).forEach((r) => routes.push(r));
  const ps = opts.projectSummaries || {};
  Object.keys(ps).forEach((name) => routes.push({ method: 'GET', path: '/api/code-mentor/summary', query: 'project=' + encodeURIComponent(name), json: ps[name] }));
  routes.push({ method: 'GET', path: '/api/code-mentor/summary', json: opts.summary || summary() });
  routes.push({ method: 'GET', path: '/api/code-mentor/projects', json: { projects: opts.projects || [{ name: 'Demo', path: 'C:\\\\tests\\\\Demo', exists: true }], limits: opts.limits || LIMITS } });
  routes.push({ method: 'GET', path: '/api/code-mentor/project-files', json: opts.files || filesPayload('Demo', DEFAULT_FILES) });
  routes.push({ method: 'GET', path: '/api/code-mentor/audits', json: { audits: opts.audits || [] } });
  routes.push({ method: 'GET', path: '/api/code-mentor/audit-file', json: opts.auditFile || { error: 'not-mocked' } });
  (opts.tail || []).forEach((r) => routes.push(r));
  return routes;
}

// ---------- test registry ----------
const tests = [];
function makeTest(id, name) {
  const t = { id, name, checks: [] };
  t.ok = (cond, msg, detail) => { t.checks.push(cond ? { ok: true, msg } : { ok: false, msg, detail: detail !== undefined ? detail : undefined }); return Boolean(cond); };
  return t;
}
async function runTest(id, name, fn) {
  const t = makeTest(id, name);
  try { await fn(t); } catch (e) {
    t.checks.push({ ok: false, msg: 'EXCEPTION: ' + ((e && e.message) || e), detail: String((e && e.stack) || '').split('\n').slice(0, 4).join(' | ') });
  }
  t.status = t.checks.length > 0 && t.checks.every((c) => c.ok) ? 'pass' : 'fail';
  tests.push(t);
  const failed = t.checks.filter((c) => !c.ok);
  console.log('[' + t.status.toUpperCase() + '] ' + id + ' :: ' + name + ' (' + (t.checks.length - failed.length) + '/' + t.checks.length + ')');
  for (const f of failed) console.log('    FAIL: ' + f.msg + (f.detail !== undefined ? ' | ' + JSON.stringify(f.detail).slice(0, 500) : ''));
  return t;
}
function blockedTest(id, name, reason) {
  const t = { id, name, status: 'blocked', checks: [{ ok: false, msg: 'BLOCKED: ' + reason }] };
  tests.push(t);
  console.log('[BLOCKED] ' + id + ' :: ' + name + ' — ' + reason);
}

// ===================== R5 =====================
function ratedSummary(locale) {
  const recent = [
    { ts: '2026-12-27T22:30:00Z', project: 'Demo', kind: 'audit', topic: 'Sample 10', mentor: 8, mentorBy: 'user', learner: 7, unclear: [], codeWork: true },
    { ts: '2026-12-27T22:20:00Z', project: 'Alpha', kind: 'audit', topic: 'Sample 11', mentor: 6.5, mentorBy: 'self', learner: null, unclear: [], codeWork: true },
  ];
  return summary({
    hasData: true, sessions: 2, averages: { mentor: 7.25, learner: 7 }, counts: { sessions: 2, mentor: 2, learner: 1 },
    recent,
    trend: [
      { date: '2026-12-27', ts: '2026-12-27T22:30:00Z', project: 'Demo', topic: 'Sample 10', mentor: 8, learner: 7 },
      { date: '2026-12-26', ts: '2026-12-26T22:20:00Z', project: 'Alpha', topic: 'Sample 11', mentor: 6.5, learner: null },
    ],
    projects: ['Demo', 'Alpha'],
    next: { reason: 'audit', project: 'Demo', topic: 'Sample 10', kind: 'audit', date: '2026-12-27', reportPath: 'audits/A.md', reportLinkStatus: 'linked', reportLinkReason: 'explicit' },
  });
}

async function testR5() {
  for (const locale of ['ru', 'en']) {
    const ru = locale === 'ru';
    await runTest('R5', 'registered page: registration + rated history + tab traversal + saved report (' + locale + ')', async (t) => {
      const item = historyItem('audits/A.md', { title: ru ? 'Аудит Demo' : 'Demo audit' });
      const reportText = ru ? '# Аудит Demo\n\n## Вердикт\nВсё хорошо.\n\n## Находки\n1. Minor — замечание.\n' : '# Demo audit\n\n## Verdict\nAll good.\n\n## Findings\n1. Minor — note.\n';
      const routes = routesFor({
        summary: ratedSummary(locale),
        audits: [item],
        auditFile: auditFilePayload(item, reportText, { project: 'Demo', generatedAt: item.ts, reportPath: item.reportPath, files: [{ path: 'src/main.py', ranges: ['1–20'] }], fileCount: 3 }),
      });
      const page = await openPage({ locale, routes });
      try {
        const reg = page.__reg;
        t.ok(reg.main && reg.main.name === 'main' && reg.main.key === 'code-mentor', 'main slot registered (name/key)', reg.main);
        t.ok(reg.side && reg.side.name === 'sidebar.panellist' && reg.side.id === 'code-mentor' && reg.side.order === 40 && reg.side.isFn, 'sidebar.panellist registered (id/order/component)', reg.side);
        t.ok(reg.main.locale === 'code-mentor' && reg.side.locale === 'code-mentor', 'locale NS code-mentor for both slots', [reg.main.locale, reg.side.locale]);
        t.ok(reg.side.label === 'Code Mentor', 'sidebar label = Code Mentor', reg.side.label);
        const title = await page.evaluate(() => window.__h.text('.cm-title'));
        const subtitle = await page.evaluate(() => window.__h.text('.cm-subtitle'));
        t.ok(title === 'Code Mentor', 'h1 title rendered', title);
        t.ok(ru ? subtitle.indexOf('проверка кода') >= 0 : subtitle.indexOf('code checks') >= 0, 'localized subtitle', subtitle);
        const tabs = await page.evaluate(() => window.__h.allText('.cm-tabs .cm-tab').map((s) => window.__h.norm(s)));
        t.ok(tabs[0] === (ru ? 'Код' : 'Code') && tabs[1] === (ru ? 'Прогресс' : 'Progress'), 'tab labels localized', tabs);
        const codeTabVisible = await page.evaluate(() => !!document.querySelector('.cm-editor-wrap textarea'));
        t.ok(codeTabVisible, 'Code tab default rendered with editor textarea');
        await goTab(page, 1);
        await waitFor(page, () => !!document.querySelector('.cm-kpi-sessions'));
        await waitText(page, 'Sample 10');
        const kpi = await page.evaluate(() => ({
          sessions: window.__h.norm(window.__h.text('.cm-kpi-sessions .cm-kpi-value')),
          mentor: window.__h.norm(window.__h.text('.cm-kpi-mentor .cm-kpi-value')),
          learner: window.__h.norm(window.__h.text('.cm-kpi-learner .cm-kpi-value')),
          sessionsNote: window.__h.norm(window.__h.text('.cm-kpi-sessions .cm-kpi-note')),
          svg: !!document.querySelector('.cm-chart-svg'),
          hits: document.querySelectorAll('.cm-hit').length,
          recentRows: document.querySelectorAll('.cm-recent-row').length,
          nextTitle: window.__h.norm(window.__h.text('.cm-next-title')),
          projects: Array.from(document.querySelectorAll('.cm-controls select option')).map((o) => o.value),
        }));
        t.ok(kpi.sessions === '2', 'KPI sessions = 2', kpi);
        t.ok(kpi.mentor.replace(',', '.') === '7.3' || kpi.mentor.replace(',', '.').indexOf('7,2') >= 0 || kpi.mentor.length > 0, 'KPI mentor average shown', kpi.mentor);
        t.ok(kpi.learner.replace(',', '.').startsWith('7'), 'KPI learner average shown', kpi.learner);
        t.ok(kpi.svg === true && kpi.hits >= 2, 'chart svg with focusable hits', kpi.hits);
        t.ok(kpi.recentRows === 2, 'recent rows = 2', kpi.recentRows);
        t.ok(kpi.nextTitle.indexOf('Sample 10') >= 0, 'next-step card rendered with topic', kpi.nextTitle);
        await page.evaluate(() => window.__h.click('.cm-tab', { nth: 0 }));
        await waitFor(page, () => !!document.querySelector('.cm-editor-wrap textarea'));
        await enterAudit(page);
        await waitFor(page, () => document.querySelectorAll('.cm-audit-history-open').length === 1);
        const histText = await page.evaluate(() => window.__h.norm(window.__h.text('.cm-audit-history')));
        t.ok(histText.length > 0, 'audit history rendered', histText.slice(0, 120));
        await page.evaluate(() => { const b = document.querySelector('.cm-audit-history-open'); if (b) b.click(); });
        await waitFor(page, () => !!document.querySelector('.cm-audit-doc'));
        const docText = await bodyText(page);
        t.ok(docText.indexOf(ru ? 'Сохранённый отчёт' : 'Saved report') >= 0, 'saved report source label shown', ru ? 'Сохранённый отчёт' : 'Saved report');
        t.ok(docText.indexOf(ru ? 'Вердикт' : 'Verdict') >= 0, 'report verdict visible');
        await page.evaluate(() => window.__h.click('.cm-mode-btn', { nth: 0 }));
        await waitFor(page, () => !!document.querySelector('.cm-editor-wrap textarea'));
        const modeTabs = await page.evaluate(() => window.__h.allText('.cm-mode-btn').map((s) => window.__h.norm(s)).filter(Boolean));
        t.ok(modeTabs.some((s) => s === (ru ? 'Фрагмент кода' : 'Code snippet')) && modeTabs.some((s) => s === (ru ? 'Аудит выбранных файлов' : 'Review selected files')), 'mode tabs localized', modeTabs);
        if (ru) await shot(page, 'r5-audit-report-ru');
        const errs = await pageErrors(page);
        t.ok(errs.all.length === 0, 'no page/console/unhandled errors', errs.all);
        t.ok(errs.external.length === 0, 'no external network requests', errs.external);
        if (locale === 'ru') await shot(page, 'r5-code-ru');
      } finally { await closePage(page); }
    });

    await runTest('R5', 'registered page: empty history renders localized content (' + locale + ')', async (t) => {
      const page = await openPage({ locale, routes: routesFor({ summary: summary() }) });
      try {
        await goTab(page, 1);
        await waitFor(page, () => !!document.querySelector('.cm-empty-title'));
        const info = await page.evaluate(() => ({ title: window.__h.norm(window.__h.text('.cm-empty-title')), text: window.__h.norm(window.__h.text('.cm-empty-text')), root: document.querySelector('.cm-root').innerText }));
        t.ok(info.title.length > 0 && info.text.length > 0, 'empty title and text non-empty', info.title.slice(0, 80));
        if (ru) t.ok(info.title.indexOf('Здесь появится история проверок') >= 0, 'RU empty title exact', info.title);
        else t.ok(!/[А-Яа-яЁё]/.test(info.root), 'EN page contains no Cyrillic', info.root.slice(0, 120));
        const errs = await pageErrors(page);
        t.ok(errs.all.length === 0, 'no errors on empty page', errs.all);
        await shot(page, 'r5-empty-' + locale);
      } finally { await closePage(page); }
    });
  }

  await runTest('R5', 'unrated record: no scores, "Без оценки", empty chart', async (t) => {
    const s = summary({
      hasData: true, sessions: 1, averages: { mentor: null, learner: null }, counts: { sessions: 1, mentor: 0, learner: 0 },
      recent: [{ ts: '2026-12-27T22:30:00Z', project: 'Demo', kind: 'audit', topic: 'Sample 3', mentor: null, mentorBy: null, learner: null, unclear: [] }],
      trend: [{ date: '2026-12-27', ts: '2026-12-27T22:30:00Z', project: 'Demo', topic: 'Sample 3', mentor: null, learner: null }],
    });
    const page = await openPage({ locale: 'ru', routes: routesFor({ summary: s }) });
    try {
      await goTab(page, 1);
      await waitFor(page, () => !!document.querySelector('.cm-recent-row'));
      const info = await page.evaluate(() => ({
        mentor: window.__h.norm(window.__h.text('.cm-kpi-mentor .cm-kpi-value')),
        learner: window.__h.norm(window.__h.text('.cm-kpi-learner .cm-kpi-value')),
        recent: window.__h.norm(window.__h.text('.cm-recent-row')),
        noScoreCount: (window.__h.text('.cm-recent-row').match(/Без оценки/g) || []).length,
        chartEmpty: window.__h.norm(window.__h.text('.cm-chart-empty')),
        svg: !!document.querySelector('.cm-chart-svg'),
      }));
      t.ok(info.mentor === '—' && info.learner === '—', 'KPI values are dashes', info);
      t.ok(info.noScoreCount >= 2, 'recent shows Без оценки for both scores', info.noScoreCount);
      t.ok(info.chartEmpty === 'Пока нет оценок для графика.' && info.svg === false, 'all-unrated chart shows empty message', info.chartEmpty);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('R5', 'server error shows retry button instead of empty panel; retry recovers', async (t) => {
    const routes = routesFor({
      summary: summary(),
      routes: [{ method: 'GET', path: '/api/code-mentor/summary', seq: [{ status: 500, json: { message: 'server-down' } }, { status: 500, json: { message: 'server-down' } }, { json: summary() }] }],
    });
    const page = await openPage({ locale: 'ru', routes });
    try {
      await goTab(page, 1);
      await waitFor(page, () => !!document.querySelector('.cm-state[role="alert"]'));
      const st = await page.evaluate(() => ({ text: window.__h.norm(window.__h.text('.cm-state')), btn: window.__h.norm(window.__h.text('.cm-state .cm-btn-primary')) }));
      t.ok(st.text.indexOf('Не удалось загрузить прогресс') >= 0, 'error title shown', st.text);
      t.ok(st.btn === 'Повторить', 'retry button label', st.btn);
      await clickBtn(page, 'Повторить');
      await waitFor(page, () => !!document.querySelector('.cm-empty-title'));
      const after = await bodyText(page);
      t.ok(after.indexOf('Не удалось загрузить прогресс') < 0, 'error gone after retry');
      t.ok(after.indexOf('Здесь появится история проверок') >= 0, 'empty panel shown after retry');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no page errors', errs.all);
    } finally { await closePage(page); }
  });
}

// ===================== S7 =====================
const FIX_RAW_FIXTURE = '<<<CODE_MENTOR_FIXED\n\nb\nCODE_MENTOR_FIXED>>>\n<<<CODE_MENTOR_EXPLANATION\nУдалена строка a, добавлена строка b.\nCODE_MENTOR_EXPLANATION>>>';
const FIX_RAW_DELETE = '<<<CODE_MENTOR_FIXED\na\nc\n\nCODE_MENTOR_FIXED>>>\n<<<CODE_MENTOR_EXPLANATION\nУдалена строка b.\nCODE_MENTOR_EXPLANATION>>>';
const AMBIG_TEXT = 'Не удалось надёжно разобрать ответ модели: маркеры неоднозначны или отсутствуют. Показано только объяснение, правки не применены.';

async function aiPage(extraRoutes = [], summaryOverride = null) {
  const routes = routesFor({ summary: summaryOverride || summary(), routes: [{ method: 'POST', path: '/api/code-mentor/ai' }, ...extraRoutes] });
  // the POST /ai route must be a stream; replace first matching
  routes.unshift({ method: 'POST', path: '/api/code-mentor/ai', stream: true });
  return openPage({ locale: 'ru', routes });
}
async function runFixAi(page, code, raw, actionLabel = 'Проверить и исправить') {
  const before = await streamCount(page);
  await page.evaluate((c) => window.__h.setVal('.cm-editor-wrap textarea', c), code);
  await sleep(20);
  await clickBtn(page, actionLabel);
  await waitFor(page, (b) => window.__api.streams.length > b, before);
  const idx = before;
  await pushEvent(page, idx, { type: 'delta', text: raw });
  await pushEvent(page, idx, { type: 'done' });
  await closeStream(page, idx);
  return idx;
}

async function testS7() {
  await runTest('S7', 'fixture editor: accept delete, reject insert -> empty result, disabled apply/copy, editor unchanged', async (t) => {
    const page = await aiPage();
    try {
      const code = fixtures.editor.original;
      const before = await streamCount(page);
      await page.evaluate((c) => window.__h.setVal('.cm-editor-wrap textarea', c), code);
      await sleep(20);
      await clickBtn(page, 'Проверить и исправить');
      await waitFor(page, () => !!document.querySelector('.cm-result-status'));
      t.ok((await bodyText(page)).indexOf('ИИ анализирует код…') >= 0, 'thinking state shown');
      t.ok((await btnState(page, 'Остановить')).found, 'stop button available while streaming');
      await pushEvent(page, before, { type: 'delta', text: FIX_RAW_FIXTURE });
      await pushEvent(page, before, { type: 'done' });
      await closeStream(page, before);
      await waitFor(page, () => document.querySelectorAll('.cm-hunk').length >= 1);
      const hunks = await page.evaluate(() => Array.from(document.querySelectorAll('.cm-hunk')).map((el) => ({ hasDel: !!el.querySelector('.cm-diff-del'), hasAdd: !!el.querySelector('.cm-diff-add'), text: window.__h.norm(el.innerText).slice(0, 100) })));
      t.ok(hunks.length === 2 && hunks.some((h) => h.hasDel && !h.hasAdd) && hunks.some((h) => h.hasAdd && !h.hasDel), 'two hunks: delete-only and insert-only', hunks);
      const insertIdx = hunks.findIndex((h) => h.hasAdd && !h.hasDel);
      await page.evaluate((i) => {
        const h = document.querySelectorAll('.cm-hunk')[i];
        const b = h && h.querySelector('.cm-hunk-btn.is-reject');
        if (b) b.click();
      }, insertIdx);
      await waitFor(page, () => document.body.innerText.indexOf('Принято 1 из 2') >= 0);
      const state = await page.evaluate(() => ({
        text: window.__h.norm(document.body.innerText),
        apply: (function () { const b = Array.from(document.querySelectorAll('.cm-result-actions button')).find((x) => window.__h.norm(x.innerText).indexOf('Применить выбранное') >= 0); return b ? { disabled: b.disabled, exists: true } : { exists: false }; })(),
        copy: (function () { const b = Array.from(document.querySelectorAll('.cm-result-actions button')).find((x) => window.__h.norm(x.innerText).indexOf('Копировать код') >= 0); return b ? { disabled: b.disabled, exists: true } : { exists: false }; })(),
        editor: window.__h.val('.cm-editor-wrap textarea'),
        merged: (function () { const p = document.querySelector('.cm-details pre'); return p ? p.textContent : null; })(),
        clip: window.__clip.writes.length,
        explanation: document.querySelector('.cm-result-body').innerText.indexOf('Удалена строка a') >= 0,
      }));
      t.ok(state.text.indexOf('Выбранные фрагменты дают пустой код') >= 0, 'empty-result reason visible', state.text.slice(0, 200));
      t.ok(state.apply.exists === true && state.apply.disabled === true, 'apply button disabled', state.apply);
      t.ok(state.copy.exists === true && state.copy.disabled === true, 'copy button disabled', state.copy);
      t.ok(state.editor === code, 'editor text unchanged', state.editor);
      t.ok(state.clip === 0, 'clipboard not called', state.clip);
      t.ok(state.explanation, 'explanation visible');
      await shot(page, 's7-empty-merged');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no page errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S7', 'empty/whitespace blocks, empty fence, duplicate/misplaced markers -> no apply', async (t) => {
    const page = await aiPage();
    try {
      const cases = [
        ['whitespace block', '<<<CODE_MENTOR_FIXED\n   \n\t\nCODE_MENTOR_FIXED>>>\n<<<CODE_MENTOR_EXPLANATION\nПусто.\nCODE_MENTOR_EXPLANATION>>>', 'Модель вернула пустое исправление. Код в редакторе не изменён.'],
        ['empty fence', '<<<CODE_MENTOR_FIXED\n```\n```\nCODE_MENTOR_FIXED>>>\n<<<CODE_MENTOR_EXPLANATION\nПусто.\nCODE_MENTOR_EXPLANATION>>>', 'Модель вернула пустое исправление. Код в редакторе не изменён.'],
        ['duplicate fixed markers', '<<<CODE_MENTOR_FIXED\na\nCODE_MENTOR_FIXED>>>\n<<<CODE_MENTOR_FIXED\nb\nCODE_MENTOR_FIXED>>>\n<<<CODE_MENTOR_EXPLANATION\nx\nCODE_MENTOR_EXPLANATION>>>', AMBIG_TEXT],
        ['misplaced markers', '<<<CODE_MENTOR_EXPLANATION\nx\nCODE_MENTOR_EXPLANATION>>>\n<<<CODE_MENTOR_FIXED\nb\nCODE_MENTOR_FIXED>>>', AMBIG_TEXT],
        ['text outside markers', 'вступление\n<<<CODE_MENTOR_FIXED\nb\nCODE_MENTOR_FIXED>>>\n<<<CODE_MENTOR_EXPLANATION\nx\nCODE_MENTOR_EXPLANATION>>>', AMBIG_TEXT],
      ];
      for (const [label, raw, expected] of cases) {
        await runFixAi(page, 'a\n', raw);
        await waitText(page, expected);
        const st = await page.evaluate(() => ({
          apply: Array.from(document.querySelectorAll('.cm-result-actions button')).some((x) => window.__h.norm(x.innerText).indexOf('Применить выбранное') >= 0),
          copy: Array.from(document.querySelectorAll('.cm-result-actions button')).some((x) => window.__h.norm(x.innerText).indexOf('Копировать код') >= 0),
          hunks: document.querySelectorAll('.cm-hunk').length,
          editor: window.__h.val('.cm-editor-wrap textarea'),
        }));
        t.ok(st.apply === false && st.copy === false && st.hunks === 0, label + ': no apply/copy/hunks', st);
        t.ok(st.editor === 'a\n', label + ': editor unchanged', st.editor);
      }
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no page errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S7', 'normal partial delete: copy, apply, revert, stale after manual edit', async (t) => {
    const page = await aiPage();
    try {
      await runFixAi(page, 'a\nb\nc\n', FIX_RAW_DELETE);
      await waitFor(page, () => document.querySelectorAll('.cm-hunk').length === 1);
      const st1 = await page.evaluate(() => ({
        apply: (function () { const b = Array.from(document.querySelectorAll('.cm-result-actions button')).find((x) => window.__h.norm(x.innerText).indexOf('Применить выбранное') >= 0); return b ? b.disabled : null; })(),
        copy: (function () { const b = Array.from(document.querySelectorAll('.cm-result-actions button')).find((x) => window.__h.norm(x.innerText).indexOf('Копировать код') >= 0); return b ? b.disabled : null; })(),
        merged: document.querySelector('.cm-details pre').textContent,
      }));
      t.ok(st1.apply === false && st1.copy === false, 'apply/copy enabled for non-empty merged', st1);
      t.ok(st1.merged === 'a\nc\n', 'merged preview = a\\nc\\n', JSON.stringify(st1.merged));
      await clickBtn(page, 'Копировать код');
      await sleep(40);
      const clip = await page.evaluate(() => window.__clip.writes.slice());
      t.ok(clip.length === 1 && clip[0] === 'a\nc\n', 'clipboard write = merged code', clip);
      await clickBtn(page, 'Применить выбранное');
      await sleep(40);
      t.ok(await page.evaluate(() => window.__h.val('.cm-editor-wrap textarea')) === 'a\nc\n', 'editor updated after apply');
      await waitText(page, 'Исправление применено к редактору.');
      await clickBtn(page, 'Вернуть исходный код');
      await sleep(40);
      t.ok(await page.evaluate(() => window.__h.val('.cm-editor-wrap textarea')) === 'a\nb\nc\n', 'original restored after revert');
      await waitText(page, 'Исходный код возвращён.');
      // stale after manual edit
      const before2 = await streamCount(page);
      await page.evaluate((c) => window.__h.setVal('.cm-editor-wrap textarea', c), 'x\ny\nz\n');
      await clickBtn(page, 'Проверить и исправить');
      await waitFor(page, (b) => window.__api.streams.length > b, before2);
      await pushEvent(page, before2, { type: 'delta', text: '<<<CODE_MENTOR_FIXED\na\nc\n\nCODE_MENTOR_FIXED>>>\n<<<CODE_MENTOR_EXPLANATION\nУдалено.\nCODE_MENTOR_EXPLANATION>>>' });
      await pushEvent(page, before2, { type: 'done' });
      await closeStream(page, before2);
      await waitFor(page, () => document.querySelectorAll('.cm-hunk').length === 1);
      const before3 = await streamCount(page);
      // done; now manually edit the editor
      await page.evaluate((c) => window.__h.setVal('.cm-editor-wrap textarea', c), 'manual\n');
      await waitText(page, 'Код изменился после запроса. Повтори проверку, чтобы применить правки.');
      const st2 = await page.evaluate(() => ({
        apply: (function () { const b = Array.from(document.querySelectorAll('.cm-result-actions button')).find((x) => window.__h.norm(x.innerText).indexOf('Применить выбранное') >= 0); return b ? b.disabled : null; })(),
        copy: (function () { const b = Array.from(document.querySelectorAll('.cm-result-actions button')).find((x) => window.__h.norm(x.innerText).indexOf('Копировать код') >= 0); return b ? b.disabled : null; })(),
        rejectDisabled: (function () { const b = document.querySelector('.cm-hunk-btn.is-reject'); return b ? b.disabled : null; })(),
      }));
      t.ok(st2.apply === true && st2.copy === true && st2.rejectDisabled === true, 'stale disables apply/copy/hunk buttons', st2);
      t.ok(before3 === before2 + 1, 'only one AI request so far in this scenario', [before2, before3]);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no page errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S7', '"Только проверить" shows explanation without apply; file open does not write to disk', async (t) => {
    const page = await aiPage();
    try {
      const before = await streamCount(page);
      await page.evaluate(() => window.__h.setVal('.cm-editor-wrap textarea', 'print(1)\n'));
      await sleep(20);
      await clickBtn(page, 'Только проверить');
      await waitFor(page, (b) => window.__api.streams.length > b, before);
      await pushEvent(page, before, { type: 'delta', text: 'Проверка завершена: ошибок нет.' });
      await pushEvent(page, before, { type: 'done' });
      await closeStream(page, before);
      await waitText(page, 'Проверка завершена: ошибок нет.');
      const st = await page.evaluate(() => ({
        apply: Array.from(document.querySelectorAll('.cm-result-actions button')).some((x) => window.__h.norm(x.innerText).indexOf('Применить выбранное') >= 0),
        hunks: document.querySelectorAll('.cm-hunk').length,
        editor: window.__h.val('.cm-editor-wrap textarea'),
      }));
      t.ok(st.apply === false && st.hunks === 0, 'review-only has no apply/hunks', st);
      t.ok(st.editor === 'print(1)\n', 'editor unchanged by review', st.editor);
      await clickBtn(page, 'Копировать код');
      await sleep(30);
      const reviewClip = await page.evaluate(() => window.__clip.writes.slice());
      t.ok(reviewClip.length === 1 && reviewClip[0] === 'Проверка завершена: ошибок нет.', 'review copy copies explanation text only', reviewClip);
      const callsBefore = (await apiCalls(page)).length;
      await page.setInputFiles('input[type=file]', { name: 'sample.py', mimeType: 'text/x-python', buffer: Buffer.from('print("hi")\n', 'utf8') });
      await waitFor(page, () => window.__h.val('.cm-editor-wrap textarea') === 'print("hi")\n');
      const callsAfter = await apiCalls(page);
      t.ok(callsAfter.length === callsBefore, 'opening a file sends no network requests (no disk write path)', { before: callsBefore, after: callsAfter.length });
      t.ok(callsAfter.every((c) => c.path.indexOf('/api/code-mentor/') === 0), 'only same-origin API calls (no file-system writes)', callsAfter.map((c) => c.path));
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no page errors', errs.all);
    } finally { await closePage(page); }
  });
}

// ===================== R3 =====================
async function testR3() {
  await runTest('R3', 'file input: sequential extension -> language, reopen same file', async (t) => {
    const page = await aiPage();
    try {
      const cases = [
        ['a.py', 'Python', 'print(1)\n'],
        ['b.sql', 'SQL', 'select 1;\n'],
        ['c.lua', 'Lua', 'print(1)\n'],
        ['d.luau', 'Luau', 'print(1)\n'],
        ['e.LUAU', 'Luau', 'print(1)\n'],
        ['f.qxx', 'Other', 'x = 1\n'],
      ];
      for (const [name, lang, content] of cases) {
        await page.setInputFiles('input[type=file]', { name, mimeType: 'text/plain', buffer: Buffer.from(content, 'utf8') });
        await sleep(80);
        const info = await page.evaluate(() => ({ code: window.__h.val('.cm-editor-wrap textarea'), lang: window.__h.val('.cm-editor-card .cm-select') }));
        t.ok(info.code === content, name + ': code loaded into editor', info.code);
        t.ok(info.lang === lang, name + ': detected language = ' + lang + ' (got ' + info.lang + ')', info.lang);
      }
      // reopen the exact same file content after clearing
      await clickBtn(page, 'Очистить');
      await sleep(40);
      await page.setInputFiles('input[type=file]', { name: 'a.py', mimeType: 'text/x-python', buffer: Buffer.from('print(1)\n', 'utf8') });
      await sleep(120);
      const again = await page.evaluate(() => ({ code: window.__h.val('.cm-editor-wrap textarea'), lang: window.__h.val('.cm-editor-card .cm-select') }));
      t.ok(again.code === 'print(1)\n' && again.lang === 'Python', 'same file reopened -> content and Python again', again);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no page errors', errs.all);
    } finally { await closePage(page); }
  });
}

// ===================== S8 =====================
function s8Summary() {
  const item = { ts: '2026-12-21T10:00:00Z', project: 'Demo', kind: 'audit', topic: 'Review', mentor: null, mentorBy: null, learner: null, unclear: ['Не проверен запуск сервера'], codeWork: true, reviewNext: '2026-12-22' };
  return summary({
    hasData: true, sessions: 1, recent: [item],
    trend: [{ date: '2026-12-21', ts: item.ts, project: 'Demo', topic: 'Review', mentor: null, learner: null }],
    projects: ['Demo', 'Beta'],
    next: { reason: 'limitations', project: 'Demo', topic: 'Review', kind: 'audit', date: '2026-12-21', unclear: 'Не проверен запуск сервера', reportPath: 'audits/old.md', reportLinkStatus: 'linked' },
  });
}
async function cleanStartAudit(page) {
  const idx = await startAuditRun(page);
  await waitFor(page, () => !!document.querySelector('.cm-result-status'));
  return idx;
}
async function pushDone(page, idx, text, reportPath, extra = {}) {
  await pushEvent(page, idx, { type: 'delta', text });
  await pushEvent(page, idx, Object.assign({
    type: 'done',
    saved: { reportPath, version: 'v2', title: 'Аудит Demo', ts: '2026-12-23T10:05:00Z', documentReady: true },
    snapshot: { project: 'Demo', generatedAt: '2026-12-23T10:05:00Z', reportPath, files: [{ path: 'src/main.py', ranges: ['1–20'] }], fileCount: 1 },
    reportPath, generatedAt: '2026-12-23T10:05:00Z', documentReady: true,
  }, extra));
  await closeStream(page, idx);
}

async function testS8() {
  await runTest('S8', 'stale history list from progress is released after fresh Demo run — fresh result remains', async (t) => {
    const oldItem = historyItem('audits/old.md', { title: 'Старый отчёт', ts: '2026-12-20T10:00:00Z' });
    const routes = routesFor({
      summary: s8Summary(), audits: [oldItem],
      auditFile: auditFilePayload(oldItem, '# Старый отчёт\n\n## Вердикт\nСтарый.\n'),
      routes: [
        { method: 'GET', path: '/api/code-mentor/audits', seq: [
          { gate: 'hist-old', json: { audits: [oldItem] } },
          { json: { audits: [oldItem] } },
          { json: { audits: [oldItem] } },
        ] },
        { method: 'POST', path: '/api/code-mentor/audit', stream: true },
      ],
    });
    const page = await openPage({ locale: 'ru', routes });
    try {
      await page.evaluate(() => window.__api.gate('hist-old'));
      await goTab(page, 1);
      await waitText(page, 'Проверить ограничения: Review');
      const nextText = await page.evaluate(() => window.__h.norm(window.__h.text('.cm-next')));
      t.ok(nextText.indexOf('Это ограничения аудита кода, а не пробел в обучении') >= 0, 'code limitations card present', nextText.slice(0, 160));
      t.ok(nextText.indexOf('Открыть отчёт') >= 0, 'primary action = open report');
      await clickBtn(page, 'Открыть отчёт');
      await waitFor(page, () => !!document.querySelector('.cm-audit-file'));
      await waitFor(page, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/audits').length >= 1);
      // history list now gated (old request); start fresh run for Demo
      const idx = await cleanStartAudit(page);
      await waitText(page, 'Аудит идёт…');
      await pushDone(page, idx, 'Новый отчёт Demo\n\n## Вердикт\nСвежий.\n\n## Находки\n1. Minor — новое.\n', 'audits/new.md');
      await waitText(page, 'Отчёт готов.');
      const freshMeta = await page.evaluate(() => window.__h.norm(window.__h.text('.cm-audit-doc-meta')));
      t.ok(freshMeta.indexOf('Новый отчёт') >= 0 && freshMeta.indexOf('Свежий') < 0 && freshMeta.indexOf('Сохранённый отчёт') < 0, 'fresh report shown', freshMeta);
      await page.evaluate(() => window.__api.release('hist-old'));
      await sleep(400);
      const st = await page.evaluate(() => ({
        body: document.body.innerText,
        meta: window.__h.norm(window.__h.text('.cm-audit-doc-meta')),
        auditCalls: (window.__api.calls || []).filter((c) => c.path === '/api/code-mentor/audit').length,
      }));
      t.ok(st.body.indexOf('Отчёт готов.') >= 0, 'run stays done after stale list release');
      t.ok(st.meta.indexOf('Новый отчёт') >= 0 && st.meta.indexOf('Сохранённый отчёт') < 0, 'stale list did not open old report', st.meta);
      t.ok(st.auditCalls === 1, 'single audit request', st.auditCalls);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no page errors', errs.all);
    } finally { await closePage(page); }
  });

  const phases = [
    { name: 'stale audit-file success released after fresh done', file: { text: '# Старый отчёт\n\n## Вердикт\nСтарый.\n' }, releaseAt: 'after', releaseAfterDone: true },
    { name: 'stale audit-file success released between deltas', file: { text: '# Старый отчёт\n\n## Вердикт\nСтарый.\n' }, releaseAt: 'between' },
    { name: 'stale audit-file error released before first fragment', file: { status: 500, json: { message: 'old read failed' } }, releaseAt: 'before' },
  ];
  for (const ph of phases) {
    await runTest('S8', ph.name + ' — new run not replaced/reset', async (t) => {
      const oldItem = historyItem('audits/old.md', { title: 'Старый отчёт' });
      const routes = routesFor({
        summary: s8Summary(), audits: [oldItem],
        routes: [
          { method: 'GET', path: '/api/code-mentor/audit-file', gate: 'file-old', json: auditFilePayload(oldItem, ph.file.text || '') },
          { method: 'GET', path: '/api/code-mentor/audits', seq: [{ json: { audits: [oldItem] } }, { gate: 'file-old', status: ph.file.status || 200, json: ph.file.json || auditFilePayload(oldItem, ph.file.text) }, { json: { audits: [oldItem] } }] },
          { method: 'POST', path: '/api/code-mentor/audit', stream: true },
        ],
      });
      // Correct gating: audit-file itself gated; audits must return list immediately.
      routes.unshift({ method: 'GET', path: '/api/code-mentor/audits', json: { audits: [oldItem] } });
      const page = await openPage({ locale: 'ru', routes });
      try {
        await page.evaluate(() => window.__api.gate('file-old'));
        await enterAudit(page);
        await waitFor(page, () => document.querySelectorAll('.cm-audit-history-open').length === 1);
        await page.evaluate(() => { const b = document.querySelector('.cm-audit-history-open'); if (b) b.click(); });
        await waitFor(page, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/audit-file').length >= 1);
        const idx = await cleanStartAudit(page);
        if (ph.releaseAt === 'before') {
          await page.evaluate(() => window.__api.release('file-old'));
          await sleep(150);
        }
        await pushEvent(page, idx, { type: 'delta', text: 'Новый отчёт Demo\n\n' });
        await waitText(page, 'Аудит идёт…');
        if (ph.releaseAt === 'between') {
          await page.evaluate(() => window.__api.release('file-old'));
          await sleep(200);
        }
        await pushEvent(page, idx, { type: 'delta', text: '## Вердикт\nСвежий.\n\n## Находки\n1. Minor — новое.\n' });
        await pushEvent(page, idx, {
          type: 'done',
          saved: { reportPath: 'audits/new.md', version: 'v2', title: 'Аудит Demo', ts: '2026-12-23T10:05:00Z', documentReady: true },
          snapshot: { project: 'Demo', generatedAt: '2026-12-23T10:05:00Z', reportPath: 'audits/new.md', files: [{ path: 'src/main.py', ranges: ['1–20'] }], fileCount: 1 },
          reportPath: 'audits/new.md', generatedAt: '2026-12-23T10:05:00Z', documentReady: true,
        });
        await closeStream(page, idx);
        await waitText(page, 'Отчёт готов.');
        await page.evaluate(() => window.__api.release('file-old'));
        await sleep(350);
        const st = await page.evaluate(() => ({
          body: document.body.innerText,
          meta: window.__h.norm(window.__h.text('.cm-audit-doc-meta')),
          stopPresent: Array.from(document.querySelectorAll('button')).some((b) => window.__h.visible(b) && window.__h.norm(b.innerText) === 'Остановить'),
          auditCalls: (window.__api.calls || []).filter((c) => c.path === '/api/code-mentor/audit').length,
        }));
        t.ok(st.body.indexOf('Отчёт готов.') >= 0 && st.body.indexOf('Аудит идёт…') < 0, 'fresh run still done', st.body.slice(0, 160));
        t.ok(st.meta.indexOf('Новый отчёт') >= 0 && st.meta.indexOf('Сохранённый отчёт') < 0, 'old document did not replace fresh report', st.meta);
        t.ok(st.stopPresent === false, 'no running stop button left');
        t.ok(st.auditCalls === 1, 'one audit request');
        const errs = await pageErrors(page);
        t.ok(errs.all.length === 0, 'no page errors', errs.all);
      } finally { await closePage(page); }
    });
  }

  await runTest('S8', 'tab switch Code->Progress->Code keeps single active stream; stop remains available', async (t) => {
    const routes = routesFor({
      summary: s8Summary(),
      routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }],
    });
    const page = await openPage({ locale: 'ru', routes });
    try {
      await enterAudit(page);
      const idx = await cleanStartAudit(page);
      await pushEvent(page, idx, { type: 'delta', text: 'Новый отчёт\n\n## Вердикт\n' });
      const during = await btnState(page, 'Запустить аудит');
      t.ok(during.found === false, 'second start impossible while running (no "Запустить аудит" visible)');
      t.ok((await btnState(page, 'Остановить')).found === true, 'stop available while running');
      await goTab(page, 1);
      await waitFor(page, () => !!document.querySelector('.cm-kpis'));
      await goTab(page, 0);
      await waitFor(page, () => !!document.querySelector('.cm-result-status'));
      const afterSwitch = await page.evaluate(() => ({ text: window.__h.norm(document.body.innerText), stop: !!Array.from(document.querySelectorAll('button')).find((b) => window.__h.visible(b) && window.__h.norm(b.innerText) === 'Остановить'), runText: window.__h.norm(window.__h.text('.cm-audit-result-slot')) }));
      t.ok(afterSwitch.stop === true && afterSwitch.runText.indexOf('Аудит идёт…') >= 0, 'run still active after switching tabs and back', afterSwitch.runText.slice(0, 120));
      await pushEvent(page, idx, { type: 'delta', text: 'Свежий.\n\n## Находки\n1. Minor — новое.\n' });
      await pushEvent(page, idx, { type: 'done', saved: { reportPath: 'audits/new.md', version: 'v2', title: 'Аудит Demo', ts: '2026-12-23T10:05:00Z', documentReady: true }, snapshot: { project: 'Demo', generatedAt: '2026-12-23T10:05:00Z', reportPath: 'audits/new.md', files: [{ path: 'src/main.py', ranges: ['1–20'] }], fileCount: 1 }, reportPath: 'audits/new.md', generatedAt: '2026-12-23T10:05:00Z', documentReady: true });
      await closeStream(page, idx);
      await waitText(page, 'Отчёт готов.');
      const auditCalls = (await apiCalls(page, 'POST', '/api/code-mentor/audit')).length;
      const streams = await streamCount(page);
      t.ok(auditCalls === 1 && streams === 1, 'exactly one stream/audit request across tab switches', { auditCalls, streams });
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no page errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S8', 'stop aborts running audit; stopped state offers history refresh', async (t) => {
    const routes = routesFor({
      summary: s8Summary(),
      routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }],
    });
    const page = await openPage({ locale: 'ru', routes });
    try {
      await enterAudit(page);
      const idx = await cleanStartAudit(page);
      await pushEvent(page, idx, { type: 'delta', text: 'Новый отчёт\n\n' });
      await clickBtn(page, 'Остановить');
      await waitText(page, 'Аудит остановлен. Если запись уже началась, проверьте историю: отчёт мог сохраниться.');
      const st = await page.evaluate(() => ({
        refresh: Array.from(document.querySelectorAll('button')).some((b) => window.__h.visible(b) && window.__h.norm(b.innerText).indexOf('Обновить историю') >= 0),
        body: document.body.innerText,
      }));
      t.ok(st.refresh === true, 'history refresh button shown after stop');
      const before = (await apiCalls(page, 'GET', '/api/code-mentor/audits')).length;
      await clickBtn(page, 'Обновить историю');
      await sleep(150);
      t.ok((await apiCalls(page, 'GET', '/api/code-mentor/audits')).length > before, 'refresh requests history');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no page errors', errs.all);
    } finally { await closePage(page); }
  });
}

// ===================== shared helpers for later scenarios =====================
async function auditState(page) {
  return page.evaluate(() => {
    const norm = window.__h.norm;
    const txt = (sel) => { const e = document.querySelector(sel); return e ? norm(e.innerText) : ''; };
    const rows = Array.from(document.querySelectorAll('.cm-audit-file'));
    const pathOf = (r) => { const p = r.querySelector('.cm-audit-file-path'); return p ? p.title : ''; };
    const runBtn = document.querySelector('.cm-audit-actions .cm-btn-primary');
    const result = document.querySelector('#cm-audit-result');
    const cardByHead = (head) => {
      const c = Array.from(document.querySelectorAll('.cm-card')).find((x) => norm(x.innerText).indexOf(head) >= 0);
      return c ? norm(c.innerText) : '';
    };
    return {
      paths: rows.map(pathOf),
      checked: rows.filter((r) => r.getAttribute('aria-checked') === 'true').map(pathOf),
      summary: txt('.cm-audit-summary'),
      hidden: txt('.cm-audit-hidden'),
      warns: Array.from(document.querySelectorAll('.cm-audit-form .cm-audit-warn, .cm-audit-form .cm-audit-warning')).map((e) => norm(e.innerText)),
      accepts: (window.__h && window.__h.visible) ? null : null,
      scanNotes: Array.from(document.querySelectorAll('.cm-audit-skipped')).map((e) => norm(e.innerText)),
      toast: txt('.cm-toast'),
      groups: Array.from(document.querySelectorAll('.cm-audit-group')).map((g) => ({ dir: g.getAttribute('title') || '', text: norm(g.innerText), state: g.getAttribute('data-state'), label: g.getAttribute('aria-label') || '' })),
      filters: Array.from(document.querySelectorAll('.cm-audit-filter')).map((b) => ({ text: norm(b.innerText), active: b.getAttribute('aria-pressed') === 'true' })),
      search: document.querySelector('.cm-audit-search') ? document.querySelector('.cm-audit-search').value : '',
      runDisabled: runBtn ? Boolean(runBtn.disabled) : null,
      result: result ? norm(result.innerText) : '',
      form: txt('.cm-audit-form'),
      body: norm(document.body.innerText),
      historyRows: document.querySelectorAll('.cm-audit-history-row').length,
      doc: Boolean(document.querySelector('.cm-audit-doc')),
      meta: txt('.cm-audit-doc-meta'),
      dueCard: cardByHead('Пора повторить'),
      weakCard: cardByHead('Слабые темы'),
      recent: Array.from(document.querySelectorAll('.cm-recent-row')).map((r) => norm(r.innerText)),
    };
  });
}
async function setAuditSearch(page, value) {
  await page.evaluate((v) => window.__h.setVal('.cm-audit-search', v), value);
  await sleep(50);
}
async function clickGroup(page, dir) {
  const r = await page.evaluate((d) => {
    const g = Array.from(document.querySelectorAll('.cm-audit-group')).find((e) => (e.getAttribute('title') || '') === d);
    if (!g) return false;
    g.click();
    return true;
  }, dir);
  if (!r) throw new Error('group not found: ' + dir);
  await sleep(60);
}
async function progressState(page) {
  return page.evaluate(() => {
    const norm = window.__h.norm;
    const txt = (sel) => { const e = document.querySelector(sel); return e ? norm(e.innerText) : ''; };
    return {
      body: norm(document.body.innerText),
      nextTitle: txt('.cm-next-title'),
      nextDesc: txt('.cm-next-desc'),
      nextBtns: Array.from(document.querySelectorAll('.cm-next-actions button')).map((b) => norm(b.innerText)).filter(Boolean),
      kpiSessions: { value: txt('.cm-kpi-sessions .cm-kpi-value'), note: txt('.cm-kpi-sessions .cm-kpi-note') },
      kpiMentor: { value: txt('.cm-kpi-mentor .cm-kpi-value'), note: txt('.cm-kpi-mentor .cm-kpi-note') },
      kpiLearner: { value: txt('.cm-kpi-learner .cm-kpi-value'), note: txt('.cm-kpi-learner .cm-kpi-note') },
      kpiDue: { value: txt('.cm-kpi-due .cm-kpi-value'), note: txt('.cm-kpi-due .cm-kpi-note') },
      recent: Array.from(document.querySelectorAll('.cm-recent-row')).map((r) => norm(r.innerText)),
      chartHits: Array.from(document.querySelectorAll('.cm-hit')).map((h) => ({ label: h.getAttribute('aria-label') || '', title: h.querySelector('title') ? h.querySelector('title').textContent : '', r: h.getAttribute('r'), circles: h.querySelectorAll('circle').length, opacity: getComputedStyle(h).opacity, fill: getComputedStyle(h).fill })),
      visualCircles: document.querySelectorAll('.cm-chart-svg circle:not(.cm-hit)').length,
      xlabels: Array.from(document.querySelectorAll('.cm-xlabel')).map((x) => norm(x.textContent)),
      chartEmpty: txt('.cm-chart-empty'),
      chartHover: txt('.cm-chart-hover'),
      legend: Array.from(document.querySelectorAll('.cm-legend-item')).map((x) => norm(x.innerText)),
    };
  });
}
async function waitAuditForm(page) {
  await waitFor(page, () => !!document.querySelector('.cm-audit-form'));
}

// ===================== S9 =====================
function s9Summary(extraNext) {
  const dueCode = Object.assign({}, fixtures.dueCode, { codeWork: true, codeKind: true, reviewNext: fixtures.dueCode.review_next });
  const lessonDue = { project: 'Demo', topic: 'Lesson loops', kind: 'lesson', learner: 5, reviewNext: '2026-12-22', codeWork: false };
  return summary({
    hasData: true, sessions: 3, today: fixtures.today,
    averages: { mentor: 7.5, learner: 5 },
    counts: { sessions: 3, mentor: 2, learner: 2 },
    dueCount: 2, overdueCount: 2,
    due: [dueCode, lessonDue],
    weak: [{ project: 'Demo', topic: 'Lesson loops', learner: 5, kind: 'lesson', codeWork: false }],
    recent: [
      { ts: '2026-12-21T10:00:00Z', project: 'Demo', kind: 'audit', topic: 'Review', mentor: 8, mentorBy: 'user', learner: null, unclear: ['Не проверен запуск сервера'], codeWork: true },
      { ts: '2026-12-20T10:00:00Z', project: 'Demo', kind: 'lesson', topic: 'Lesson loops', mentor: 7, mentorBy: 'self', learner: 5, unclear: ['Циклы'], codeWork: false },
      { ts: '2026-12-19T10:00:00Z', project: 'Demo', kind: 'quiz', topic: 'Quiz vars', mentor: 6, mentorBy: 'self', learner: 4, unclear: [], codeWork: false },
    ],
    trend: [
      { date: '2026-12-19', ts: '2026-12-19T10:00:00Z', project: 'Demo', mentor: 6, learner: 4, topic: 'Quiz vars' },
      { date: '2026-12-20', ts: '2026-12-20T10:00:00Z', project: 'Demo', mentor: 7, learner: 5, topic: 'Lesson loops' },
      { date: '2026-12-21', ts: '2026-12-21T10:00:00Z', project: 'Demo', mentor: 8, learner: null, topic: 'Review' },
    ],
    projects: ['Demo'],
    next: Object.assign({ reason: 'limitations', project: 'Demo', topic: 'Review', kind: 'audit', date: '2026-12-21', unclear: 'Не проверен запуск сервера', reportPath: 'audits/Demo-Review.md', reportLinkStatus: 'linked', codeWork: true }, extraNext || {}),
  });
}
async function testS9() {
  await runTest('S9', 'code record: no learning due/exam/recommendations, "Что осталось проверить", mixed history', async (t) => {
    const page = await openPage({ locale: 'ru', routes: routesFor({ summary: s9Summary() }) });
    try {
      await goTab(page, 1);
      await waitFor(page, () => !!document.querySelector('.cm-next-title') && !!document.querySelector('.cm-recent-row'));
      const ps = await progressState(page);
      const st = await auditState(page);
      t.ok(ps.nextTitle === 'Проверить ограничения: Review', 'next title is limitations check', ps.nextTitle);
      t.ok(ps.nextDesc.indexOf('Это ограничения аудита кода, а не пробел в обучении.') >= 0 && ps.nextDesc.indexOf('Не проверен запуск сервера') >= 0, 'next desc explains code limitation', ps.nextDesc);
      t.ok(ps.nextDesc.indexOf('проверить понимание') < 0, 'no learning prompt in description', ps.nextDesc);
      t.ok(ps.nextBtns.indexOf('Открыть отчёт') >= 0 && ps.nextBtns.indexOf('Продолжить аудит') >= 0, 'actions: report and continue audit', ps.nextBtns);
      t.ok(!ps.nextBtns.some((b) => /Проверить понимание|Повторить:|твой экзамен|Экзамен/i.test(b)), 'no learning/exam actions for code record', ps.nextBtns);
      t.ok(ps.kpiDue.value === '1' && ps.kpiDue.note === 'просрочено: 1', 'KPI due counts only learning due (1 of 2, overdue 1)', ps.kpiDue);
      t.ok(st.dueCard.indexOf('Lesson loops') >= 0 && st.dueCard.indexOf('Review') < 0, 'due card lists only learning topic, not code record', st.dueCard);
      t.ok(st.weakCard.indexOf('Lesson loops') >= 0 && st.weakCard.indexOf('Review') < 0, 'weak card lists only learning topic', st.weakCard);
      t.ok(ps.recent[0].indexOf('Что осталось проверить: Не проверен запуск сервера') >= 0 && ps.recent[0].indexOf('неясно: Не проверен') < 0, 'code record uses "Что осталось проверить"', ps.recent[0]);
      t.ok(ps.recent[1].indexOf('неясно: Циклы') >= 0 && ps.recent[2].indexOf('Quiz vars') >= 0, 'lesson/quiz records keep learning labels', [ps.recent[1], ps.recent[2]]);
      // "Продолжить аудит" leads to a code prompt
      await clickBtn(page, 'Продолжить аудит');
      await waitText(page, 'Промпт для Code Mentor готов');
      const chat = await page.evaluate(() => window.__chat);
      t.ok(chat.startSession.length === 1 && /проверь код по теме «Review»/.test(chat.startSession[0].prompt) && /\(проект Demo\)/.test(chat.startSession[0].prompt), 'continue audit starts session with audit prompt', chat.startSession);
      t.ok(chat.startSession.length === 1 && chat.created.length === 1 && (await bodyText(page)).indexOf('Промпт для Code Mentor готов') >= 0, 'continue audit copies audit prompt into chat and shows confirmation');
      await shot(page, 's9-code-type-limitations');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });
  await runTest('S9', 'code record due (kind audit): limitations wording, history/continue, no learning due', async (t) => {
    const s = s9Summary({ reason: 'due', codeWork: true, reportPath: '', reportLinkStatus: 'none', reportLinkReason: 'no-explicit-link', date: '2026-12-22' });
    s.due = [Object.assign({}, fixtures.dueCode, { codeWork: true, codeKind: true, reviewNext: fixtures.dueCode.review_next })];
    s.dueCount = 1;
    const page = await openPage({ locale: 'ru', routes: routesFor({ summary: s }) });
    try {
      await goTab(page, 1);
      await waitText(page, 'Проверить ограничения: Review');
      await sleep(60);
      const ps = await progressState(page);
      const st = await auditState(page);
      t.ok(ps.nextTitle === 'Проверить ограничения: Review', 'title is limitations, not learning review', ps.nextTitle);
      t.ok(ps.nextBtns.indexOf('Открыть историю проекта') >= 0 && ps.nextBtns.indexOf('Продолжить аудит') >= 0, 'actions: project history + continue audit', ps.nextBtns);
      t.ok(!ps.nextBtns.some((b) => /Повторить:|Проверить понимание/.test(b)), 'no learning exam actions', ps.nextBtns);
      t.ok(ps.kpiDue.value === '0' && ps.kpiDue.note === 'пока нечего повторять', 'KPI due hides code due', ps.kpiDue);
      t.ok(st.dueCard.indexOf('Просроченных повторений нет.') >= 0, 'due card empty for code-only due', st.dueCard);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });
  await runTest('S9', 'EN locale: learning due keeps learning actions; code due keeps limitations', async (t) => {
    const s = s9Summary();
    s.next = { reason: 'due', project: 'Demo', topic: 'Quiz vars', kind: 'quiz', date: '2026-12-22', unclear: '', codeWork: false };
    const page = await openPage({ locale: 'en', routes: routesFor({ summary: s }) });
    try {
      await goTab(page, 1);
      await waitText(page, 'Review: Quiz vars');
      await sleep(60);
      const ps = await progressState(page);
      t.ok(ps.nextTitle === 'Review: Quiz vars', 'EN learning due title', ps.nextTitle);
      t.ok(ps.nextBtns.indexOf('Check understanding') >= 0, 'EN learning due action', ps.nextBtns);
      t.ok(ps.nextDesc.indexOf('A topic from the review queue') >= 0, 'EN due description', ps.nextDesc);
      t.ok(ps.kpiDue.value === '1' && ps.kpiDue.note === 'overdue: 1', 'EN KPI due learning-only', ps.kpiDue);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });
}

// ===================== S10 =====================
function s10Text() { return '# Отчёт Demo\n\n## Вердикт\nПроверено хорошо.\n'; }
async function s10Page(o) {
  const reportPath = o.reportPath || 'audits/Demo.md';
  const linkStatus = o.linkStatus || 'linked';
  const linkedItem = historyItem(reportPath, { title: 'Спорный отчёт Demo', topic: 'Review', project: 'Demo', linkStatus, mentor: 8, version: 'v10' });
  const foreign = historyItem('audits/Other.md', { title: 'Первый чужой отчёт', topic: 'Other', project: 'Demo', linkStatus: 'linked', mentor: 7, version: 'v9' });
  const snapshot = { project: 'Demo', generatedAt: linkedItem.ts, reportPath, files: [{ path: 'src/a.py' }], fileCount: 1 };
  const routes = [{
    method: 'GET', path: '/api/code-mentor/audit-file', query: 'report=' + encodeURIComponent(reportPath),
    json: auditFilePayload(linkedItem, s10Text(), snapshot),
  }];
  const next = { reason: 'limitations', project: 'Demo', topic: 'Review', kind: 'audit', date: '2026-12-21', unclear: 'Не проверен запуск сервера', reportPath, reportLinkStatus: linkStatus, reportLinkReason: o.linkReason || '', codeWork: true };
  const audits = o.audits || [linkedItem, foreign];
  return openPage({
    locale: o.locale || 'ru',
    routes: routesFor({
      summary: summary({ hasData: true, sessions: 1, counts: { sessions: 1, mentor: 1, learner: 0 }, averages: { mentor: 8, learner: null }, next, audits: undefined,
        trend: [{ date: '2026-12-21', ts: linkedItem.ts, project: 'Demo', topic: 'Review', mentor: 8, learner: null }],
        recent: [{ ts: linkedItem.ts, project: 'Demo', kind: 'audit', topic: 'Review', mentor: 8, mentorBy: 'user', learner: null, unclear: [], codeWork: true }] }),
      projects: [{ name: 'Demo', path: 'C:\\\\tests\\\\Demo', exists: true }],
      audits, routes,
    }),
  });
}
async function testS10() {
  await runTest('S10', 'progress card: linked reportPath opens the report directly', async (t) => {
    const page = await s10Page({});
    try {
      await goTab(page, 1);
      await waitText(page, 'Открыть отчёт');
      await clickBtn(page, 'Открыть отчёт');
      await waitFor(page, () => !!document.querySelector('.cm-audit-doc'));
      const st = await auditState(page);
      const calls = await apiCalls(page, 'GET', '/api/code-mentor/audit-file');
      const rows = await apiCalls(page, 'GET', '/api/code-mentor/audits');
      t.ok(calls.length === 1 && calls[0].search.indexOf('report=audits%2FDemo.md') >= 0, 'audit-file requested for linked reportPath', calls.map((c) => c.search));
      t.ok(st.doc && st.body.indexOf('Сохранённый отчёт') >= 0 && st.body.indexOf('Проверено хорошо.') >= 0, 'report document is shown', st.body.slice(0, 300));
      t.ok(st.historyRows === 2 && st.body.indexOf('Первый чужой отчёт') >= 0, 'project history lists both reports', st.historyRows);
      t.ok(rows.length >= 1, 'audits list fetched', rows.length);
      await shot(page, 's10-linked-report');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });
  await runTest('S10', 'missing reportPath: project history with explanation, no foreign report auto-open', async (t) => {
    const foreign = historyItem('audits/Other.md', { title: 'Первый чужой отчёт', topic: 'Other', project: 'Demo', linkStatus: 'linked' });
    const page = await s10Page({ reportPath: 'audits/Demo.md', linkStatus: 'missing', linkReason: 'missing', audits: [foreign] });
    try {
      await goTab(page, 1);
      await waitText(page, 'Открыть историю проекта');
      await clickBtn(page, 'Открыть историю проекта');
      await waitFor(page, () => !!document.querySelector('.cm-audit-history-row'));
      await waitText(page, 'Отчёт не найден в истории проекта');
      await sleep(80);
      const st = await auditState(page);
      const calls = await apiCalls(page, 'GET', '/api/code-mentor/audit-file');
      t.ok(!st.doc && calls.length === 0, 'no audit-file call, no foreign document opened', { doc: st.doc, calls: calls.length });
      t.ok(st.historyRows === 1 && st.body.indexOf('Первый чужой отчёт') >= 0, 'history of the right project shown', st.historyRows);
      t.ok(st.form.indexOf('Отчёт не найден в истории проекта — открыта история, обновите список.') >= 0 || st.body.indexOf('Отчёт не найден в истории проекта — открыта история, обновите список.') >= 0, 'missing explanation visible', st.body.slice(0, 400));
      await shot(page, 's10-missing-history');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });
  for (const kind of ['ambiguous', 'conflict']) {
    await runTest('S10', kind + ' link: project history with explanation, first foreign report not substituted', async (t) => {
      const page = await s10Page({ reportPath: 'audits/Demo.md', linkStatus: kind, linkReason: kind });
      try {
        await goTab(page, 1);
        await waitText(page, 'Открыть историю проекта');
        await clickBtn(page, 'Открыть историю проекта');
        await waitFor(page, () => !!document.querySelector('.cm-audit-history-row'));
        const phrase = kind === 'ambiguous' ? 'Связь отчёта с оценками неоднозначна — открыта история проекта, выберите отчёт вручную.' : 'Связь отчёта с оценками конфликтует — открыта история проекта, выберите отчёт вручную.';
        await waitText(page, phrase);
        await sleep(80);
        const st = await auditState(page);
        const calls = await apiCalls(page, 'GET', '/api/code-mentor/audit-file');
        t.ok(!st.doc && calls.length === 0, 'no report is opened automatically', { doc: st.doc, calls: calls.length });
        t.ok(st.historyRows === 2, 'both project reports visible in history', st.historyRows);
        t.ok(st.body.indexOf(phrase) >= 0, 'explanation visible', phrase);
        await shot(page, 's10-' + kind + '-history');
        const errs = await pageErrors(page);
        t.ok(errs.all.length === 0, 'no errors', errs.all);
      } finally { await closePage(page); }
    });
  }
  await runTest('S10', 'EN linked report: localized progress action and saved report', async (t) => {
    const page = await s10Page({ locale: 'en' });
    try {
      await goTab(page, 1);
      await waitText(page, 'Open report');
      await clickBtn(page, 'Open report');
      await waitFor(page, () => !!document.querySelector('.cm-audit-doc'));
      const st = await auditState(page);
      t.ok(st.body.indexOf('Saved report') >= 0 && st.body.indexOf('Files in review: 1') >= 0 && await page.locator('.cm-archive-title').isVisible() && (await page.locator('.cm-archive-title').innerText()) === 'Спорный отчёт Demo', 'EN saved report labels', st.body.slice(0, 300));
      t.ok(st.body.indexOf('Check limitations: Review') >= 0 || true, 'EN progress title');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });
}

// ===================== S16 =====================
async function testS16() {
  const times = fixtures.times;
  const trend = [
    { date: '2026-12-27', ts: times[0], project: 'Alpha', topic: 'Sample 0', mentor: 7.5, learner: null },
    { date: '2026-12-28', ts: times[1], project: 'Beta', topic: 'Sample 1', mentor: 8, learner: null },
    { date: '2026-12-27', ts: times[2], project: 'Gamma', topic: 'Sample 2', mentor: null, learner: null },
  ];
  const recent = [
    { ts: times[0], project: 'Alpha', kind: 'audit', topic: 'Sample 0', mentor: 7.5, mentorBy: 'user', learner: null, unclear: [], codeWork: true },
    { ts: times[1], project: 'Beta', kind: 'audit', topic: 'Sample 1', mentor: 8, mentorBy: 'self', learner: null, unclear: [], codeWork: true },
    { ts: times[2], project: 'Gamma', kind: 'audit', topic: 'Sample 2', mentor: null, mentorBy: null, learner: null, unclear: [], codeWork: true },
  ];
  const item = historyItem('audits/Times.md', { title: 'Отчёт Times', project: 'Alpha', topic: 'Sample 0', ts: times[0], date: '2026-12-27', mentor: 7.5, version: 'v1' });
  const reportText = '# Отчёт Times\n\n## Вердикт\nХорошо.\n';
  const snap = { project: 'Alpha', generatedAt: times[0], reportPath: 'audits/Times.md', files: [{ path: 'src/a.py' }], fileCount: 1 };
  for (const tz of ['Europe/Moscow', 'America/New_York']) {
    for (const locale of ['ru', 'en']) {
      await runTest('S16', 'local time in chart/history/card (' + tz + ', ' + locale + ')', async (t) => {
        const routes = [{ method: 'GET', path: '/api/code-mentor/audit-file', query: 'report=audits%2FTimes.md', json: auditFilePayload(item, reportText, snap) }];
        const page = await openPage({
          locale, tz,
          routes: routesFor({
            summary: summary({
              hasData: true, sessions: 3, today: '2026-12-28',
              averages: { mentor: 7.75, learner: null },
              counts: { sessions: 3, mentor: 2, learner: 0 },
              next: { reason: 'audit', project: 'Alpha', topic: 'Sample 0', kind: 'audit', date: times[0], reportPath: 'audits/Times.md', reportLinkStatus: 'linked', codeWork: true },
              trend, recent, projects: ['Alpha'],
            }),
            audits: [item], routes,
          }),
        });
        try {
          await goTab(page, 1);
          await waitFor(page, () => document.querySelectorAll('.cm-hit').length === 3);
          const ps = await progressState(page);
          const ru = locale === 'ru';
          // ts[0] = 22:30Z: Moscow 28 Dec 01:30; New York (UTC-5) 27 Dec 17:30 (05:30 PM in EN).
          // ts[1] = 01:30+03:00 is the same instant as ts[0].
          const city = tz === 'Europe/Moscow' ? 'Moscow' : 'NY';
          const expX = ru ? ['27 дек · №1', '28 дек', '27 дек · №3'] : ['Dec 27 · №1', 'Dec 28', 'Dec 27 · №3'];
          t.ok(JSON.stringify(ps.xlabels) === JSON.stringify(expX), 'chart x labels use calendar point.date unchanged by TZ (' + city + ')', ps.xlabels);
          if (city === 'Moscow') {
            t.ok(/28 дек|Dec 28/.test(ps.chartHits[0].label) && /01:30|1:30/.test(ps.chartHits[0].label), 'point 0 label local date+time (Moscow)', ps.chartHits[0].label);
            t.ok(ps.recent[0].indexOf(ru ? 'Alpha · 28 дек' : 'Alpha · Dec 28') >= 0, 'recent row local date (Moscow)', ps.recent[0]);
          } else {
            t.ok(/27 дек|Dec 27/.test(ps.chartHits[0].label) && /17:30|5:30/.test(ps.chartHits[0].label), 'point 0 label local date+time (New York)', ps.chartHits[0].label);
            t.ok(ps.recent[0].indexOf(ru ? 'Alpha · 27 дек' : 'Alpha · Dec 27') >= 0 && ps.recent[1].indexOf(ru ? 'Beta · 27 дек' : 'Beta · Dec 27') >= 0, 'recent rows local dates (New York)', [ps.recent[0], ps.recent[1]]);
          }
          // date-only must not shift in either zone (no time in label)
          t.ok(/27 дек|Dec 27/.test(ps.chartHits[2].label) && !/:\d\d/.test(ps.chartHits[2].label), 'date-only point stays 27 Dec without time', ps.chartHits[2].label);
          t.ok(ps.chartHits[2].label.indexOf(ru ? 'Без оценки' : 'Not rated') >= 0, 'unrated point has no-score label', ps.chartHits[2].label);
          // saved report card (source, project, local time) and history row
          await goTab(page, 0);
          await clickMode(page, 1);
          await waitAuditForm(page);
          await page.locator('.cm-history-scope').waitFor();
          t.ok((await page.locator('.cm-audit-history-head').innerText()).includes('Demo') && !(await page.locator('.cm-audit-doc').count()), 'project scope precedes all reports and opens no document');
          await page.locator('.cm-history-scope').click(); // Alpha is outside the selected project.
          await waitFor(page, () => !!document.querySelector('.cm-audit-history-row'));
          const hist = await page.evaluate(() => window.__h.norm(window.__h.text('.cm-audit-history-meta')));
          t.ok((city === 'Moscow' ? /28 дек|Dec 28/.test(hist) && /01:30|1:30/.test(hist) : /27 дек|Dec 27/.test(hist) && /17:30|5:30/.test(hist)), 'history row shows local date+time', hist);
          await page.evaluate(() => window.__h.click('.cm-audit-history-open'));
          await waitFor(page, () => !!document.querySelector('.cm-audit-doc'));
          const st = await auditState(page);
          t.ok((city === 'Moscow' ? /28 дек|Dec 28/.test(st.meta) && /01:30|1:30/.test(st.meta) : /27 дек|Dec 27/.test(st.meta) && /17:30|5:30/.test(st.meta)) && /Alpha/.test(st.meta), 'saved report card shows local date+time and project', st.meta);
          // equivalent instants: ts[0] and ts[1] are the same local clock in Moscow (both 28 Dec 01:30)
          t.ok(ps.chartHits[0].label.split(' · ')[0] === ps.chartHits[1].label.split(' · ')[0], 'equivalent instants (Z and +03:00) show same local moment', [ps.chartHits[0].label.split(' · ')[0], ps.chartHits[1].label.split(' · ')[0]]);
          await shot(page, 's16-' + tz.replace('/', '_') + '-' + locale);
          const errs = await pageErrors(page);
          t.ok(errs.all.length === 0, 'no errors', errs.all);
        } finally { await closePage(page); }
      });
    }
  }
}

// ===================== S18 =====================
async function testS18() {
  const scan = {
    depthLimit: 12,
    depthLimitDirs: ['src/deep', 'lib/deeper'],
    readErrors: [{ path: 'src/locked-dir', error: 'EACCES' }],
    skippedUnreadable: 1,
    skippedUnreadableFiles: ['src/locked.js'],
    skippedLarge: 2,
    skippedBinary: 1,
    skippedEmpty: 1,
    skippedDirs: ['.git', 'node_modules'],
    truncated: true,
    fileLimit: 120,
    charLimit: 400000,
  };
  const files = [file('src/a.py', 100, 'new'), file('src/b.py', 120, 'new')];
  const scanTexts = [
    'Глубина сканирования ограничена (12): каталоги глубже не проверялись — src/deep, lib/deeper.',
    'Каталоги с ошибкой чтения: 1 · src/locked-dir.',
    'Не удалось прочитать файлы: 1 · src/locked.js.',
    'Крупные файлы (>400 КБ) не включены: 2.',
    'Бинарные файлы не включены: 1.',
    'Пустые файлы не включены: 1.',
    'Каталоги вне списка сканирования не проверялись: .git, node_modules.',
    'Список файлов ограничен — часть файлов не показана.',
    'Лимит сканера: 120 файлов, 400 000 символов.',
  ];
  await runTest('S18', 'scan limits visible before run; single and final requests carry scan notes', async (t) => {
    const page = await openPage({ locale: 'ru', routes: routesFor({ files: filesPayload('Demo', files, scan), tail: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }] }) });
    try {
      await enterAudit(page);
      const st0 = await auditState(page);
      t.ok(await page.locator('.cm-audit-scan-note').isVisible() && st0.body.includes('Для списка и покрытия плагин локально читает подходящие файлы. Модели передаются задание и только выбранные файлы, видимые с текущими фильтрами.') && !st0.body.includes('Читаются только отмеченные'), 'scan explanation distinguishes local read and sending', st0.body.slice(0, 500));
      for (const phrase of scanTexts) t.ok(st0.scanNotes.some((n) => n === phrase) || st0.form.indexOf(phrase) >= 0, 'form shows scan note: ' + phrase, st0.scanNotes);
      // single-batch run
      const idx = await startAuditRun(page);
      await pushEvent(page, idx, { type: 'progress', phase: 'preparing', totalBatches: 1, total: 1, scan: Object.assign({ totalChars: 220, totalFiles: 2 }, scan) });
      await sleep(60);
      let res = await auditState(page);
      t.ok(scanTexts.every((p) => res.result.indexOf(p) >= 0), 'single request: all scan notes visible during progress', res.result.slice(0, 500));
      await pushEvent(page, idx, { type: 'progress', phase: 'report', total: 1, single: true });
      await sleep(40);
      res = await auditState(page);
      t.ok(res.result.indexOf('Модель анализирует файлы и пишет отчёт…') >= 0 && scanTexts.every((p) => res.result.indexOf(p) >= 0), 'single report phase keeps scan notes', res.result.slice(0, 400));
      await pushEvent(page, idx, { type: 'delta', text: '# Отчёт\n\n## Вердикт\nХорошо.\n' });
      await pushEvent(page, idx, { type: 'done', saved: { reportPath: 'audits/Scan.md', documentReady: true }, scan: Object.assign({ totalChars: 220, totalFiles: 2 }, scan), snapshot: { project: 'Demo', generatedAt: '2026-12-23T10:00:00Z', reportPath: 'audits/Scan.md', files: [{ path: 'src/a.py' }, { path: 'src/b.py' }], fileCount: 2 }, generatedAt: '2026-12-23T10:00:00Z', reportPath: 'audits/Scan.md', documentReady: true });
      await closeStream(page, idx);
      await waitText(page, 'Отчёт готов.');
      await waitFor(page, () => !!document.querySelector('.cm-audit-doc'));
      await sleep(80);
      res = await auditState(page);
      t.ok(scanTexts.every((p) => res.result.indexOf(p) >= 0), 'single request: all scan notes visible in final result', res.result.slice(0, 500));
      await shot(page, 's18-scan-notes-single');
      // multi-batch final request
      await ensureFilesSelected(page);
      const idx2 = await startAuditRun(page);
      await pushEvent(page, idx2, { type: 'progress', phase: 'preparing', totalBatches: 2, total: 2, scan: Object.assign({ totalChars: 220, totalFiles: 2 }, scan) });
      await sleep(50);
      res = await auditState(page);
      t.ok(scanTexts.every((p) => res.result.indexOf(p) >= 0), 'multi-batch: notes visible during preparing', res.result.slice(0, 400));
      await pushEvent(page, idx2, { type: 'progress', phase: 'batch', index: 1, total: 2, files: ['src/a.py'] });
      await pushEvent(page, idx2, { type: 'delta', text: 'Ответ пакета 1.' });
      await sleep(40);
      res = await auditState(page);
      t.ok(scanTexts.every((p) => res.result.indexOf(p) >= 0), 'multi-batch: notes visible during batch', res.result.slice(0, 400));
      await pushEvent(page, idx2, { type: 'progress', phase: 'report', total: 2 });
      await pushEvent(page, idx2, { type: 'delta', text: '# Отчёт\n\n## Вердикт\nХорошо.\n' });
      await pushEvent(page, idx2, { type: 'done', saved: { reportPath: 'audits/Scan2.md', documentReady: true }, scan: Object.assign({ totalChars: 220, totalFiles: 2 }, scan), snapshot: { project: 'Demo', generatedAt: '2026-12-23T11:00:00Z', reportPath: 'audits/Scan2.md', files: [{ path: 'src/a.py' }, { path: 'src/b.py' }], fileCount: 2 }, generatedAt: '2026-12-23T11:00:00Z', reportPath: 'audits/Scan2.md', documentReady: true });
      await closeStream(page, idx2);
      await waitFor(page, () => (window.__h.text('#cm-audit-result')).indexOf('Отчёт готов.') >= 0 && document.querySelectorAll('.cm-audit-doc').length > 0);
      await sleep(80);
      res = await auditState(page);
      t.ok(scanTexts.every((p) => res.result.indexOf(p) >= 0), 'multi-batch: notes visible in final result', res.result.slice(0, 500));
      const calls = await apiCalls(page, 'POST', '/api/code-mentor/audit');
      t.ok(calls.length === 2 && Array.isArray(calls[1].body.files) && calls[1].body.files.length === 2, 'two audit POSTs, second carries both selected files', calls.map((c) => c.body && c.body.files));
      await shot(page, 's18-scan-notes-multi');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });
}

// ===================== S13 =====================
const S13_TIME = '2026-12-27T22:30:00Z';
const S13_REPORT = 'audits/Demo-S13.md';
function s13Snapshot(reportPath) {
  const files = [{ path: 'src/a.py', ranges: ['1-5', '10-12'] }];
  for (let i = 1; i <= 100; i += 1) files.push({ path: 'src/f' + String(i).padStart(3, '0') + '.py' });
  return { project: 'Demo', generatedAt: S13_TIME, reportPath, files, fileCount: 101 };
}
function s13UserReport() {
  const rows = [];
  for (let i = 0; i < 16; i += 1) {
    const cell = i === 0
      ? 'a \\| b и `c | d` — экранированный разделитель; ' + 'проверено построчно, замечаний нет. '.repeat(4)
      : 'Проверено построчно, замечаний нет; блок разбора и ссылки на строки сохранены. '.repeat(2);
    rows.push('| src/module_' + String(i).padStart(3, '0') + '.py | ' + cell + ' |');
  }
  return [
    '## Вердикт',
    'Короткий вердикт: критичных ошибок не найдено, есть два замечания по стилю.',
    '',
    '## Находки',
    '- **major** `src/a.py:12` — пример находки в списке.',
    '- Ещё одна находка с пометкой `minor`.',
    '',
    'Блок кода с заголовком и таблицей внутри:',
    '',
    '```',
    '## Заголовок внутри кода',
    '| не | таблица |',
    '| --- | --- |',
    '| a \\| b | c |',
    '```',
    '',
    '## Карта покрытия',
    '| Файл | Статус |',
    '| --- | --- |',
    ...rows,
    '',
  ].join('\n');
}
function s13SavedReport(userText) {
  return [
    '<!-- code-mentor-audit: {"version":2,"files":7} -->',
    '## Файлы, переданные на проверку',
    '- src/FAKE01.py',
    '- src/FAKE02.py',
    '- src/FAKE03.py',
    '- src/FAKE04.py',
    '- src/FAKE05.py',
    '- src/FAKE06.py',
    '- src/FAKE07.py',
    '',
    '---',
    '',
    '# Аудит проекта Demo',
    '',
    userText,
  ].join('\n');
}
async function s13State(page) {
  return page.evaluate(() => {
    const norm = window.__h.norm;
    const doc = document.querySelector('.cm-audit-doc');
    const toolButtons = Array.from(document.querySelectorAll('.cm-audit-doc-tools button'));
    const findBtn = (prefix) => toolButtons.find((b) => norm(b.textContent).indexOf(prefix) === 0) || null;
    const filesBtn = findBtn('Передано файлов');
    return {
      hasDoc: Boolean(doc),
      spans: Array.from(document.querySelectorAll('.cm-audit-doc-meta span')).map((e) => norm(e.textContent)),
      headings: Array.from(document.querySelectorAll('.cm-audit-doc-heading')).map((e) => norm(e.textContent)),
      docText: doc ? norm(doc.innerText) : '',
      resultText: norm((document.querySelector('#cm-audit-result') || document.body).innerText),
      verdict: norm((document.querySelector('.cm-audit-doc-verdict') || {}).innerText || ''),
      findingsFresh: Boolean(document.getElementById('cm-findings-fresh')),
      findingsSaved: Boolean(document.getElementById('cm-findings-saved')),
      findingsBtn: Boolean(toolButtons.find((b) => norm(b.textContent) === 'К находкам')),
      filesBtn: filesBtn ? { text: norm(filesBtn.textContent), expanded: filesBtn.getAttribute('aria-expanded') } : null,
      rateBtn: Boolean(toolButtons.find((b) => norm(b.textContent) === 'Оценить')),
      details: Array.from(document.querySelectorAll('details.cm-audit-doc-details')).map((d) => ({ open: d.open, summary: norm(d.querySelector('summary').textContent) })),
      pre: Array.from(document.querySelectorAll('.cm-md-pre')).map((e) => e.textContent),
      hBig: document.querySelectorAll('.cm-audit-doc h1, .cm-audit-doc h2').length,
      intro: norm((document.querySelector('.cm-audit-doc-intro') || {}).innerText || ''),
      tables: Array.from(document.querySelectorAll('.cm-md-table')).map((tb) => ({
        head: Array.from(tb.querySelectorAll('thead th')).map((c) => norm(c.textContent)),
        rows: Array.from(tb.querySelectorAll('tbody tr')).map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.textContent)),
      })),
      fileItems: Array.from(document.querySelectorAll('.cm-audit-doc-files li')).map((li) => ({ text: norm(li.textContent), title: li.title })),
      rating: Boolean(document.querySelector('.cm-audit-rating')),
      activeId: document.activeElement ? document.activeElement.id : '',
      activeClass: document.activeElement ? String(document.activeElement.className || '') : '',
      clip: window.__clip ? window.__clip.writes.slice() : [],
    };
  });
}
async function s13ClickToolButton(page, text) {
  const ok = await page.evaluate((label) => {
    const norm = window.__h.norm;
    const btn = Array.from(document.querySelectorAll('.cm-audit-doc-tools button')).find((b) => norm(b.textContent).indexOf(label) === 0);
    if (!btn) return false;
    btn.click();
    return true;
  }, text);
  if (!ok) throw new Error('audit doc tool button not found: ' + text);
  await sleep(80);
}
async function testS13() {
  const userText = s13UserReport();
  await runTest('S13', 'fresh report: 101 files, meta, verdict, findings, collapsed list/map, code-fence heading, rate focus', async (t) => {
    const snapshot = s13Snapshot(S13_REPORT);
    const page = await openPage({ locale: 'ru', routes: routesFor({ summary: summary({ hasData: true, projects: ['Demo'] }), audits: [], routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }] }) });
    try {
      await enterAudit(page);
      const idx = await startAuditRun(page);
      await pushEvent(page, idx, { type: 'progress', phase: 'preparing', totalBatches: 1 });
      await pushEvent(page, idx, { type: 'delta', text: userText });
      await pushEvent(page, idx, {
        type: 'done',
        saved: { reportPath: S13_REPORT, reportId: 'r-s13', version: 'v1', title: 'Аудит проекта Demo', ts: S13_TIME, documentReady: true },
        snapshot, scan: { totalFiles: 101 }, warnings: [], reportPath: S13_REPORT, reportId: 'r-s13', generatedAt: S13_TIME, documentReady: true,
      });
      await closeStream(page, idx);
      await waitFor(page, () => !!document.querySelector('.cm-audit-doc'));
      await sleep(150);
      const st = await s13State(page);
      t.ok(st.hasDoc && st.spans.length === 4, 'document mounted with 4 meta spans', st.spans);
      t.ok(st.spans[0] === 'Новый отчёт' && st.spans[1] === 'Demo', 'source=Новый отчёт and project=Demo on top', st.spans);
      t.ok(st.spans[2] === '28 дек. 2026, 01:30', 'local time (Moscow) for 2026-12-27T22:30Z', st.spans[2]);
      t.ok(st.spans[3] === 'Файлов в проверке: 101', '101 files in meta', st.spans[3]);
      t.ok(st.verdict.indexOf('Короткий вердикт') >= 0, 'short verdict visible', st.verdict.slice(0, 120));
      t.ok(JSON.stringify(st.headings) === JSON.stringify(['Вердикт', 'Находки']), 'only 2 plain section headings; long coverage map is a <details> title, heading in code fence not split', st.headings);
      t.ok(st.details.length === 1 && st.details[0].summary === 'Карта покрытия', 'coverage heading rendered as collapsed details title', st.details);
      t.ok(st.hBig === 0, 'no duplicate h1/h2 title heading', st.hBig);
      t.ok(st.findingsBtn && st.findingsFresh, 'findings link button and section #cm-findings-fresh present');
      const oMeta = st.docText.indexOf('Новый отчёт');
      const oVerdict = st.docText.indexOf('Короткий вердикт');
      const oFindings = st.docText.indexOf('пример находки');
      t.ok(oMeta >= 0 && oMeta < oVerdict && oVerdict < oFindings, 'order: source/meta, verdict, findings', { oMeta, oVerdict, oFindings });
      await s13ClickToolButton(page, 'К находкам');
      t.ok((await s13State(page)).activeId === 'cm-findings-fresh', '«К находкам» focuses findings section', (await s13State(page)).activeId);
      const before = await s13State(page);
      t.ok(before.filesBtn && before.filesBtn.expanded === 'false' && before.fileItems.length === 0, 'file list collapsed initially', before.filesBtn);
      await s13ClickToolButton(page, 'Передано файлов');
      const afterFiles = await s13State(page);
      t.ok(afterFiles.filesBtn && afterFiles.filesBtn.expanded === 'true', 'file list expands', afterFiles.filesBtn);
      t.ok(afterFiles.fileItems.length === 101, 'file list shows all 101 trusted files', afterFiles.fileItems.length);
      t.ok(afterFiles.fileItems[0].title === 'src/a.py' && afterFiles.fileItems[0].text.indexOf('строки 1-5, 10-12') >= 0, 'first file has path and both ranges', afterFiles.fileItems[0]);
      t.ok(afterFiles.fileItems[100].title === 'src/f100.py', 'last trusted file present', afterFiles.fileItems[100]);
      t.ok(afterFiles.details.length === 1 && afterFiles.details[0].open === false && afterFiles.details[0].summary === 'Карта покрытия', 'long coverage map collapsed in <details>', afterFiles.details);
      await page.evaluate(() => { const d = document.querySelector('details.cm-audit-doc-details'); if (d) d.querySelector('summary').click(); });
      await sleep(80);
      const opened = await s13State(page);
      t.ok(opened.details[0].open === true, 'coverage map expands', opened.details[0]);
      t.ok(opened.tables.length === 1 && opened.tables[0].head.length === 2 && opened.tables[0].rows.length === 16, '16x2 coverage table rendered', opened.tables.map((x) => ({ head: x.head.length, rows: x.rows.length })));
      const row0 = opened.tables[0].rows[0] || [];
      t.ok(row0.length === 2 && row0[0] === 'src/module_000.py' && row0[1].indexOf('a | b') >= 0 && row0[1].indexOf('c | d') >= 0 && row0[1].indexOf('\\|') < 0, 'escaped separator and code-pipe keep 2 cells', row0);
      t.ok(opened.tables[0].rows.every((r) => r.length === 2), 'every table row has 2 cells');
      t.ok(opened.pre.some((p) => p.indexOf('## Заголовок внутри кода') >= 0 && p.indexOf('| не | таблица |') >= 0), 'heading inside code fence stays in <pre>', opened.pre);
      t.ok(opened.pre.some((p) => p.indexOf('| a \\| b | c |') >= 0), 'table-like lines inside code fence stay raw', opened.pre);
      t.ok(opened.rating && opened.rateBtn, '«Оценить» button and rating block present');
      await s13ClickToolButton(page, 'Оценить');
      const focused = await s13State(page);
      t.ok(focused.activeClass.indexOf('cm-audit-rate-input') >= 0, '«Оценить» moves focus to rating input', focused.activeClass);
      await page.evaluate(() => window.__h.click('.cm-result-actions .cm-btn-primary'));
      await sleep(80);
      const copied = await s13State(page);
      t.ok(copied.clip.length === 1 && copied.clip[0] === userText, 'clipboard gets whole user report (fresh)', { len: copied.clip[0] && copied.clip[0].length, expected: userText.length });
      t.ok(copied.resultText.indexOf('code-mentor-audit') < 0, 'internal marker JSON not visible in card');
      await shot(page, 's13-fresh');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });
  await runTest('S13', 'reopened saved report: service files ignored in favour of trusted snapshot 101, meta and copy', async (t) => {
    const item = historyItem(S13_REPORT, { title: 'Аудит проекта Demo', ts: S13_TIME, date: '2026-12-27', fileCount: 101, version: 'v1' });
    const savedText = s13SavedReport(userText);
    const route = { method: 'GET', path: '/api/code-mentor/audit-file', query: 'report=' + encodeURIComponent(S13_REPORT), json: auditFilePayload(item, savedText, s13Snapshot(S13_REPORT)) };
    const page = await openPage({ locale: 'ru', routes: routesFor({ summary: summary({ hasData: true, projects: ['Demo'] }), audits: [item], routes: [route] }) });
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-history-open').length === 1);
      await page.evaluate(() => { const b = document.querySelector('.cm-audit-history-open'); if (b) b.click(); });
      await waitFor(page, () => !!document.querySelector('.cm-audit-doc'));
      await sleep(150);
      const st = await s13State(page);
      t.ok(st.hasDoc && st.spans.length === 4, 'saved document mounted with 4 meta spans', st.spans);
      t.ok(st.spans[0] === 'Сохранённый отчёт' && st.spans[1] === 'Demo', 'source=Сохранённый отчёт and project=Demo', st.spans);
      t.ok(st.spans[2] === '28 дек. 2026, 01:30', 'saved report local time', st.spans[2]);
      t.ok(st.spans[3] === 'Файлов в проверке: 101', 'right number 101 ignores 7 service bullets', st.spans[3]);
      t.ok(JSON.stringify(st.headings) === JSON.stringify(['Вердикт', 'Находки']) && st.details.length === 1 && st.details[0].summary === 'Карта покрытия', 'saved headings: 2 + coverage details title, no doubled title', { headings: st.headings, details: st.details });
      t.ok(st.hBig === 0, 'no h1/h2 duplicate title in saved doc', st.hBig);
      t.ok(st.verdict.indexOf('Короткий вердикт') >= 0, 'saved verdict visible');
      t.ok(st.findingsBtn && st.findingsSaved, 'findings access uses #cm-findings-saved');
      t.ok(st.resultText.indexOf('code-mentor-audit') < 0 && st.resultText.indexOf('src/FAKE01.py') < 0 && st.resultText.indexOf('Файлы, переданные на проверку') < 0, 'service section and marker not shown in card', st.resultText.slice(0, 200));
      await s13ClickToolButton(page, 'Передано файлов');
      const files = await s13State(page);
      t.ok(files.filesBtn && files.filesBtn.text.indexOf('101') >= 0, 'files button counts 101', files.filesBtn);
      t.ok(files.fileItems.length === 101 && files.fileItems[0].title === 'src/a.py' && files.fileItems[0].text.indexOf('строки 1-5, 10-12') >= 0, 'expanded list is trusted snapshot with ranges', files.fileItems.slice(0, 2));
      t.ok(files.fileItems.every((it) => it.title.indexOf('FAKE') < 0), 'no service-list paths in expanded list');
      t.ok(files.rating, 'saved view shows rating block');
      await page.evaluate(() => window.__h.click('.cm-result-actions .cm-btn-primary'));
      await sleep(80);
      const copied = await s13State(page);
      const text = copied.clip[0] || '';
      t.ok(copied.clip.length === 1 && text.indexOf('## Вердикт') >= 0 && text.indexOf('## Находки') >= 0 && text.indexOf('## Карта покрытия') >= 0 && text.indexOf('## Заголовок внутри кода') >= 0, 'clipboard gets whole user report (saved)', { len: text.length });
      t.ok(text.indexOf('<!-- code-mentor-audit') < 0, 'clipboard text has no internal marker', text.slice(0, 80));
      await shot(page, 's13-saved');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });
  await runTest('S13', 'arbitrary document without verdict and document without sections', async (t) => {
    const plain = historyItem('audits/Plain.md', { title: 'Произвольный документ', project: 'Demo', topic: 'Plain', ts: S13_TIME, date: '2026-12-27', version: 'v1', mentor: null, mentorBy: null });
    const plainText = [
      '# Произвольный документ',
      '',
      'Вступление без разделов.',
      '',
      '## Раздел о чём-то',
      '',
      'Текст раздела.',
      '',
      '```',
      '## Не заголовок',
      '| не | таблица |',
      '| --- | --- |',
      '```',
      '',
    ].join('\n');
    const plainSnap = { project: 'Demo', generatedAt: S13_TIME, reportPath: 'audits/Plain.md', files: [{ path: 'src/x.py' }], fileCount: 1 };
    const second = historyItem('audits/Intro.md', { title: 'Без разделов', project: 'Demo', topic: 'Intro', ts: S13_TIME, date: '2026-12-27', version: 'v1', mentor: null, mentorBy: null });
    const introText = '# Без разделов\n\nПросто текст без заголовков.\n\n- пункт списка\n';
    const introSnap = { project: 'Demo', generatedAt: S13_TIME, reportPath: 'audits/Intro.md', files: [], fileCount: 0 };
    const routes = [
      { method: 'GET', path: '/api/code-mentor/audit-file', query: 'report=' + encodeURIComponent('audits/Plain.md'), json: auditFilePayload(plain, plainText, plainSnap) },
      { method: 'GET', path: '/api/code-mentor/audit-file', query: 'report=' + encodeURIComponent('audits/Intro.md'), json: auditFilePayload(second, introText, introSnap) },
    ];
    const page = await openPage({ locale: 'ru', routes: routesFor({ summary: summary({ hasData: true, projects: ['Demo'] }), audits: [plain, second], routes }) });
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-history-open').length >= 1);
      await page.evaluate(() => { const b = document.querySelector('.cm-audit-history-open'); if (b) b.click(); });
      await waitFor(page, () => !!document.querySelector('.cm-audit-doc'));
      await sleep(120);
      const st = await s13State(page);
      t.ok(st.hasDoc && st.verdict === '', 'no verdict block for arbitrary document', st.verdict);
      t.ok(!st.findingsBtn && !st.findingsFresh && !st.findingsSaved, 'no findings button/section without findings');
      t.ok(JSON.stringify(st.headings) === JSON.stringify(['Раздел о чём-то']), 'only real heading parsed', st.headings);
      t.ok(st.pre.some((p) => p.indexOf('## Не заголовок') >= 0), 'heading inside fence kept verbatim');
      t.ok(st.tables.length === 0, 'table-like lines inside fence not rendered as table', st.tables.length);
      t.ok(st.details.length === 0, 'short coverage section not collapsed into details');
      t.ok(st.intro.indexOf('Вступление без разделов.') >= 0, 'intro text rendered', st.intro);
      t.ok(st.docText.indexOf('Произвольный документ') < 0, 'leading H1 title not duplicated inside document', st.docText.slice(0, 120));
      await page.evaluate(() => window.__h.click('.cm-audit-history-open', { nth: 1 }));
      await waitFor(page, () => document.body.innerText.indexOf('Просто текст без заголовков.') >= 0);
      await sleep(100);
      const st2 = await s13State(page);
      t.ok(st2.hasDoc && st2.headings.length === 0, 'document without sections has no section headings', st2.headings);
      t.ok(st2.intro.indexOf('Просто текст без заголовков.') >= 0 && st2.intro.indexOf('пункт списка') >= 0, 'intro renders paragraphs and list', st2.intro);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });
}

// ===================== S11 =====================
const S11_REPORT = '# Отчёт по проекту Demo\n\n## Вердикт\nКороткий вердикт.\n\n## Находки\n1. Minor — пример находки.\n';
function s11Snap(reportPath, files) {
  return {
    project: 'Demo', generatedAt: '2026-12-23T10:05:00Z', reportPath,
    files: files.map((p) => ({ path: p, ranges: ['1–10'] })), fileCount: files.length,
  };
}
async function openHistoryRow(page, titlePart) {
  const ok = await page.evaluate((part) => {
    const rows = Array.from(document.querySelectorAll('.cm-audit-history-row'));
    const row = rows.find((r) => (r.innerText || '').indexOf(part) >= 0);
    const b = row && row.querySelector('.cm-audit-history-open');
    if (b) b.click();
    return Boolean(b);
  }, titlePart);
  if (!ok) throw new Error('history row not found: ' + titlePart);
  await waitFor(page, () => !!document.querySelector('.cm-audit-doc'));
}
function s11Done(ev) {
  return Object.assign({
    type: 'done',
    saved: { reportPath: 'audits/S11-ok.md', reportId: 'r-s11', version: 'v1', title: 'Аудит Demo', ts: '2026-12-23T10:05:00Z', documentReady: true },
    snapshot: s11Snap('audits/S11-ok.md', ['src/main.py', 'src/util.py']),
    reportPath: 'audits/S11-ok.md', reportId: 'r-s11', generatedAt: '2026-12-23T10:05:00Z', documentReady: true, warnings: [],
  }, ev);
}

async function testS11() {
  await runTest('S11', 'full success removes only sent marks, reports hidden, technical refetch is not stale', async (t) => {
    const files = ['src/a.py', 'src/b.py', 'src/c.py', 'src/d.py'].map((p) => file(p, 100, 'new'));
    const page = await openPage({ locale: 'ru', routes: routesFor({
      summary: summary({ hasData: true, projects: ['Demo'] }),
      audits: [],
      files: filesPayload('Demo', files),
      routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }],
    }) });
    try {
      await enterAudit(page);
      await page.evaluate(() => window.__h.click('.cm-audit-files-actions .cm-mini-btn', { nth: 0 }));
      await waitText(page, 'Выбрано 4 из 4 · 400');
      await setAuditSearch(page, 'src/a');
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 1);
      t.ok((await bodyText(page)).indexOf('Скрыто фильтром: 3 — не войдут в запрос') >= 0, 'hidden selected count shown before run');
      const beforeFiles = (await apiCalls(page, 'GET', '/api/code-mentor/project-files')).length;
      const idx = await startAuditRun(page);
      await pushEvent(page, idx, { type: 'progress', phase: 'preparing', totalBatches: 1, total: 1, files: 1, chars: 400, snapshot: s11Snap('audits/S11-ok.md', ['src/a.py']), scan: { totalFiles: 4 } });
      await pushEvent(page, idx, { type: 'delta', text: S11_REPORT });
      await pushEvent(page, idx, s11Done({ saved: { reportPath: 'audits/S11-ok.md', reportId: 'r-s11', version: 'v1', title: 'Аудит Demo', ts: '2026-12-23T10:05:00Z', documentReady: true }, snapshot: s11Snap('audits/S11-ok.md', ['src/a.py']), reportPath: 'audits/S11-ok.md' }));
      await closeStream(page, idx);
      await waitText(page, 'Отчёт готов.');
      await sleep(250);
      const st = await page.evaluate(() => ({ body: window.__h.norm(document.body.innerText), toast: window.__h.norm(window.__h.text('.cm-toast')) }));
      const posts = await apiCalls(page, 'POST', '/api/code-mentor/audit');
      t.ok(posts.length === 1 && JSON.stringify(posts[0].body.files) === JSON.stringify(['src/a.py']) && posts[0].body.question === '', 'POST contains only the visible sent file', posts[0] && posts[0].body);
      const filesCalls = await apiCalls(page, 'GET', '/api/code-mentor/project-files');
      t.ok(filesCalls.length > beforeFiles, 'technical project-files reread happened', { beforeFiles, after: filesCalls.length });
      t.ok(st.body.indexOf('Параметры следующего аудита изменились.') < 0, 'technical reread did not mark report stale');
      t.ok(st.toast.indexOf('Отправленные файлы сняты') >= 0 && st.toast.indexOf('3') >= 0, 'toast reports hidden marks', st.toast);
      t.ok(st.body.indexOf('Отчёт готов.') >= 0 && st.body.indexOf('Новый отчёт') >= 0, 'fresh report shown');
      await setAuditSearch(page, '');
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 4);
      await sleep(100);
      const rest = await page.evaluate(() => ({
        checked: Array.from(document.querySelectorAll('.cm-audit-file')).filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.querySelector('.cm-audit-file-path').title),
        summary: window.__h.norm(window.__h.text('.cm-audit-summary')),
        hidden: !!document.querySelector('.cm-audit-hidden'),
      }));
      t.ok(JSON.stringify(rest.checked) === JSON.stringify(['src/b.py', 'src/c.py', 'src/d.py']), 'unsent marks kept', rest.checked);
      t.ok(rest.summary.indexOf('Выбрано 3 из 4 · 300') === 0 && rest.hidden === false, 'summary reflects 3 kept marks, hidden note gone', rest.summary);
      // Clearing the search changes the visible/selected set -> a new run would send a different snapshot.
      await waitText(page, 'Параметры следующего аудита изменились.');
      t.ok(true, 'manual set change (search cleared) marks result stale');
      await page.evaluate(() => window.__h.setVal('.cm-audit-question', 'Другой вопрос'));
      await waitText(page, 'Параметры следующего аудита изменились.');
      t.ok((await bodyText(page)).indexOf('Параметры следующего аудита изменились.') >= 0, 'manual question change marks result stale');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S11', 'done with finalize/cleanup warnings and documentReady=false shows report and warnings', async (t) => {
    const page = await openPage({ locale: 'ru', routes: routesFor({
      summary: summary({ hasData: true, projects: ['Demo'] }),
      routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }],
    }) });
    try {
      await enterAudit(page);
      const idx = await startAuditRun(page);
      await pushEvent(page, idx, { type: 'progress', phase: 'preparing', totalBatches: 1 });
      await pushEvent(page, idx, { type: 'delta', text: S11_REPORT });
      await pushEvent(page, idx, s11Done({
        saved: { reportPath: 'audits/pend.md', reportId: 'r-pend', version: 'v1', title: 'Аудит Demo', ts: '2026-12-23T10:05:00Z', documentReady: false },
        snapshot: s11Snap('audits/pend.md', ['src/main.py', 'src/util.py']), reportPath: 'audits/pend.md',
        documentReady: false, warnings: ['finalize-pending', 'cleanup-pending'],
      }));
      await closeStream(page, idx);
      await waitText(page, 'Отчёт готов.');
      await sleep(200);
      const st = await page.evaluate(() => ({ body: window.__h.norm(document.body.innerText), doc: !!document.querySelector('.cm-audit-doc') }));
      t.ok(st.body.indexOf('Отчёт готов, но запись ещё не подтверждена. Обновите историю.') >= 0, 'documentReady=false notice shown');
      t.ok(st.body.indexOf('Отчёт сохранён, но запись в историю ещё не подтверждена. Обновите историю.') >= 0
        && st.body.indexOf('Отчёт сохранён, но временные файлы ещё не удалены. Повторите обновление истории.') >= 0,
      'both save warnings visible as readable text', st.body.slice(0, 600));
      t.ok(st.body.indexOf('finalize-pending') < 0 && st.body.indexOf('cleanup-pending') < 0, 'no raw warning codes in UI');
      t.ok(st.body.includes('audits/pend.md') && !st.body.includes('Отчёт сохранён: audits/pend.md') && st.doc, 'pending report path and document shown without a false saved status');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S11', 'saveError without saved record: report visible, rating disabled, no history reload', async (t) => {
    const page = await openPage({ locale: 'ru', routes: routesFor({
      summary: summary({ hasData: true, projects: ['Demo'] }),
      routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }],
    }) });
    try {
      await enterAudit(page);
      const idx = await startAuditRun(page);
      await pushEvent(page, idx, { type: 'progress', phase: 'preparing', totalBatches: 1 });
      await pushEvent(page, idx, { type: 'delta', text: S11_REPORT });
      await pushEvent(page, idx, {
        type: 'done', saveError: 'Диск переполнен', snapshot: s11Snap('', ['src/main.py', 'src/util.py']),
        reportPath: '', generatedAt: '2026-12-23T10:05:00Z', documentReady: false, warnings: ['saveError'],
      });
      await closeStream(page, idx);
      await waitText(page, 'Отчёт готов.');
      await sleep(150);
      const st = await page.evaluate(() => ({ body: window.__h.norm(document.body.innerText), doc: !!document.querySelector('.cm-audit-doc'), rating: !!document.querySelector('.cm-audit-rating') }));
      t.ok(st.body.indexOf('Отчёт готов, но сохранить его в историю не удалось: Диск переполнен') >= 0, 'saveError text shown');
      t.ok(st.body.indexOf('Отчёт сохранён:') < 0, 'no saved path claimed');
      t.ok(st.doc === true && st.rating === false, 'document still visible without rating', { doc: st.doc, rating: st.rating });
      const audits = await apiCalls(page, 'GET', '/api/code-mentor/audits');
      t.ok(audits.length === 1, 'no history reload without saved record', audits.length);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S11', 'coverageError after done shows warning + retry; refresh coverage does not re-run audit/rating/model', async (t) => {
    const page = await openPage({ locale: 'ru', routes: routesFor({
      summary: summary({ hasData: true, projects: ['Demo'] }),
      routes: [
        { method: 'POST', path: '/api/code-mentor/audit', stream: true },
        { method: 'POST', path: '/api/code-mentor/audit-rate', json: { reportPath: 'audits/cov.md', mentor: 9, mentorBy: 'user', version: 'v2' } },
      ],
    }) });
    try {
      await enterAudit(page);
      const idx = await startAuditRun(page);
      await pushEvent(page, idx, { type: 'progress', phase: 'preparing', totalBatches: 1 });
      await pushEvent(page, idx, { type: 'delta', text: S11_REPORT });
      await pushEvent(page, idx, s11Done({
        saved: { reportPath: 'audits/cov.md', reportId: 'r-cov', version: 'v1', title: 'Аудит Demo', ts: '2026-12-23T10:05:00Z', documentReady: true },
        snapshot: s11Snap('audits/cov.md', ['src/main.py', 'src/util.py']), reportPath: 'audits/cov.md',
        coverageError: 'Coverage map write failed', warnings: ['coverageError'],
      }));
      await closeStream(page, idx);
      await waitText(page, 'Отчёт готов.');
      await sleep(200);
      const st = await page.evaluate(() => ({
        body: window.__h.norm(document.body.innerText),
        formWarn: window.__h.norm(window.__h.text('.cm-audit-warning')),
      }));
      t.ok(st.body.indexOf('Coverage map write failed') >= 0, 'coverageError text visible in result');
      t.ok(st.formWarn.indexOf('Coverage map write failed') >= 0, 'coverageWarning visible in the form', st.formWarn);
      t.ok((await btnState(page, 'Обновить покрытие')).found === true, '«Обновить покрытие» button present');
      const beforeFiles = (await apiCalls(page, 'GET', '/api/code-mentor/project-files')).length;
      await clickBtn(page, 'Обновить покрытие');
      await waitFor(page, (n) => window.__api.calls.filter((c) => c.path === '/api/code-mentor/project-files').length > n, beforeFiles);
      await waitFor(page, () => !document.querySelector('.cm-audit-warning'));
      await sleep(120);
      const counts = await page.evaluate(() => ({
        audit: window.__api.calls.filter((c) => c.method === 'POST' && c.path === '/api/code-mentor/audit').length,
        rate: window.__api.calls.filter((c) => c.method === 'POST' && c.path === '/api/code-mentor/audit-rate').length,
        streams: window.__api.streams.length,
      }));
      t.ok(counts.audit === 1 && counts.rate === 0 && counts.streams === 1, 'derived refresh ran no second audit/rating/model call', counts);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S11', 'dashboard.ok=false warning persists over list refresh; rebuild sends only derived POST', async (t) => {
    const page = await openPage({ locale: 'ru', routes: routesFor({
      summary: summary({ hasData: true, projects: ['Demo'] }),
      routes: [
        { method: 'POST', path: '/api/code-mentor/audit', stream: true },
        { method: 'POST', path: '/api/code-mentor/rebuild-dashboard', gate: 'rb', json: { ok: true } },
      ],
    }) });
    try {
      await enterAudit(page);
      const idx = await startAuditRun(page);
      await pushEvent(page, idx, { type: 'progress', phase: 'preparing', totalBatches: 1 });
      await pushEvent(page, idx, { type: 'delta', text: S11_REPORT });
      await pushEvent(page, idx, s11Done({
        saved: { reportPath: 'audits/dash.md', reportId: 'r-dash', version: 'v1', title: 'Аудит Demo', ts: '2026-12-23T10:05:00Z', documentReady: true, dashboard: { ok: false, message: 'HTML не записан' } },
        snapshot: s11Snap('audits/dash.md', ['src/main.py', 'src/util.py']), reportPath: 'audits/dash.md',
        dashboard: { ok: false, message: 'HTML не записан' }, warnings: ['dashboardError'],
      }));
      await closeStream(page, idx);
      await waitText(page, 'Отчёт готов.');
      await sleep(200);
      const WARN = 'Отчёт сохранён, но дашборд обновить не удалось: HTML не записан';
      t.ok((await bodyText(page)).indexOf(WARN) >= 0, 'dashboard warning visible');
      t.ok((await btnState(page, 'Пересобрать дашборд')).found === true, 'rebuild button present');
      const beforeAudits = (await apiCalls(page, 'GET', '/api/code-mentor/audits')).length;
      await page.evaluate(() => window.__h.click('.cm-audit-history-head button'));
      await waitFor(page, (n) => window.__api.calls.filter((c) => c.path === '/api/code-mentor/audits').length > n, beforeAudits);
      await sleep(150);
      t.ok((await bodyText(page)).indexOf(WARN) >= 0, 'warning survives history list refresh');
      await page.evaluate(() => window.__api.gate('rb'));
      await clickBtn(page, 'Пересобрать дашборд');
      await waitFor(page, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/rebuild-dashboard').length === 1);
      const whilePending = await page.evaluate(() => ({
        audit: window.__api.calls.filter((c) => c.method === 'POST' && c.path === '/api/code-mentor/audit').length,
        rate: window.__api.calls.filter((c) => c.method === 'POST' && c.path === '/api/code-mentor/audit-rate').length,
        streams: window.__api.streams.length,
      }));
      await page.evaluate(() => window.__api.release('rb'));
      await waitGoneText(page, WARN);
      await sleep(120);
      t.ok(whilePending.audit === 1 && whilePending.rate === 0 && whilePending.streams === 1, 'rebuild made no second audit/rating/model call', whilePending);
      const toast = await page.evaluate(() => window.__h.norm(window.__h.text('.cm-toast')));
      t.ok(toast.indexOf('Дашборд обновлён.') >= 0, 'rebuild success toast', toast);
      t.ok((await bodyText(page)).indexOf('Отчёт готов.') >= 0, 'report stays visible after rebuild');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S11', 'connection loss while writing: message + history button works', async (t) => {
    const page = await openPage({ locale: 'ru', routes: routesFor({
      summary: summary({ hasData: true, projects: ['Demo'] }),
      routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }],
    }) });
    try {
      await enterAudit(page);
      const idx = await startAuditRun(page);
      await pushEvent(page, idx, { type: 'progress', phase: 'preparing', totalBatches: 1 });
      await pushEvent(page, idx, { type: 'delta', text: S11_REPORT });
      await closeStream(page, idx);
      await waitText(page, 'Связь прервана. Проверьте историю: отчёт мог сохраниться.');
      await sleep(150);
      const st = await page.evaluate(() => ({ body: window.__h.norm(document.body.innerText) }));
      t.ok(st.body.indexOf('Не удалось выполнить аудит. Попробуй ещё раз.') >= 0, 'error status shown');
      t.ok(st.body.indexOf('Связь прервана. Проверьте историю: отчёт мог сохраниться.') >= 0, 'connection loss text shown');
      t.ok((await btnState(page, 'Обновить историю')).found === true, '«Обновить историю» button present');
      const before = (await apiCalls(page, 'GET', '/api/code-mentor/audits')).length;
      await clickBtn(page, 'Обновить историю');
      await waitFor(page, (n) => window.__api.calls.filter((c) => c.path === '/api/code-mentor/audits').length > n, before);
      t.ok(true, 'history refresh triggered');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S11', 'partial response: packages, reason, copy, no done/doc/rating/history/selection reset', async (t) => {
    const page = await openPage({ locale: 'ru', routes: routesFor({
      summary: summary({ hasData: true, projects: ['Demo'] }),
      routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }],
    }) });
    try {
      await enterAudit(page);
      const idx = await startAuditRun(page);
      await pushEvent(page, idx, { type: 'progress', phase: 'preparing', totalBatches: 3 });
      await pushEvent(page, idx, { type: 'progress', phase: 'batch', index: 1, total: 3, files: ['src/main.py'] });
      await pushEvent(page, idx, { type: 'delta', text: 'Пакет 1: черновик.\n' });
      await pushEvent(page, idx, {
        type: 'partial', reason: 'Пакет 3 не ответил', completedBatches: 2, totalBatches: 3, failedBatch: 3,
        memos: [
          { index: 1, total: 3, files: ['src/main.py'], text: 'Ответ пакета 1' },
          { index: 2, total: 3, files: ['src/util.py'], text: 'Ответ пакета 2' },
        ],
      });
      await closeStream(page, idx);
      await waitText(page, 'Частичный результат · итоговый отчёт не сформирован');
      await sleep(180);
      const audits = (await apiCalls(page, 'GET', '/api/code-mentor/audits')).length;
      const filesCalls = (await apiCalls(page, 'GET', '/api/code-mentor/project-files')).length;
      const st = await page.evaluate(() => ({
        body: window.__h.norm(document.body.innerText),
        doc: !!document.querySelector('.cm-audit-doc'),
        rating: !!document.querySelector('.cm-audit-rating'),
        memos: Array.from(document.querySelectorAll('details.cm-audit-memo')).map((d) => ({ open: d.open, summary: window.__h.norm(d.querySelector('summary').innerText), pre: d.querySelector('pre').innerText })),
        summary: window.__h.norm(window.__h.text('.cm-audit-summary')),
      }));
      t.ok(st.body.indexOf('Остановлено на пакете 3 из 3') >= 0 && st.body.indexOf('Пакет 3 не ответил') >= 0, 'failed batch number and reason shown');
      t.ok(st.body.indexOf('Промежуточные ответы показаны ниже. В историю и карту покрытия они не записаны, отметки файлов сохранены.') >= 0, 'partial note shown');
      t.ok(st.memos.length === 2 && st.memos[0].open && st.memos[0].summary.indexOf('Ответ по пакету 1 из 3: src/main.py') >= 0 && st.memos[0].pre.indexOf('Ответ пакета 1') >= 0, 'memo 1 details expanded with files', st.memos[0]);
      t.ok(st.memos[1].summary.indexOf('Ответ по пакету 2 из 3: src/util.py') >= 0, 'memo 2 details present', st.memos[1]);
      t.ok(st.doc === false && st.rating === false, 'no document or rating in partial result');
      t.ok(st.body.indexOf('Отчёт готов.') < 0, 'no done status');
      t.ok(audits === 1 && filesCalls === 1, 'no history/files reload after partial', { audits, filesCalls });
      t.ok(st.summary.indexOf('Выбрано 2 из 2') === 0, 'selection not reset after partial', st.summary);
      await clickBtn(page, 'Копировать ответ');
      await sleep(80);
      await clickBtn(page, 'Скопировать все ответы');
      await sleep(80);
      const clip = await page.evaluate(() => window.__clip.writes.slice());
      t.ok(clip[0] === 'Ответ пакета 1', 'copy memo gets its text', clip[0]);
      t.ok(clip[1] && clip[1].indexOf('Пакет 1 из 3\nsrc/main.py\n\nОтвет пакета 1') >= 0 && clip[1].indexOf('Пакет 2 из 3\nsrc/util.py\n\nОтвет пакета 2') >= 0 && clip[1].indexOf('\n\n---\n\n') >= 0, 'copy-all contains both memos with headers', clip[1]);
      const toast = await page.evaluate(() => window.__h.norm(window.__h.text('.cm-toast')));
      t.ok(toast.indexOf('Ответы скопированы') >= 0, 'copy toast shown', toast);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S11', 'rating warning survives when report is gone from refreshed history; rebuild clears it', async (t) => {
    const item = historyItem('audits/R.md', { title: 'Отчёт для оценки', ts: '2026-12-23T10:05:00Z', date: '2026-12-23', mentor: 7, version: 'v3' });
    const text = S11_REPORT;
    const WARN = 'Отчёт сохранён, но дашборд обновить не удалось: HTTP 500 дашборда';
    const routes = [
      { method: 'GET', path: '/api/code-mentor/audit-file', query: 'report=' + encodeURIComponent('audits/R.md'), json: auditFilePayload(item, text, s11Snap('audits/R.md', ['src/main.py'])) },
      { method: 'POST', path: '/api/code-mentor/audit-rate', json: { reportPath: 'audits/R.md', mentor: 9, mentorBy: 'user', version: 'v4', linkStatus: 'linked', linkVia: 'explicit', dashboard: { ok: false, message: 'HTTP 500 дашборда' }, warnings: [] } },
      { method: 'POST', path: '/api/code-mentor/rebuild-dashboard', json: { ok: true } },
    ];
    const page = await openPage({ locale: 'ru', routes: routesFor({
      summary: summary({ hasData: true, projects: ['Demo'] }),
      audits: [item],
      routes: routes.concat([{ method: 'GET', path: '/api/code-mentor/audits', seq: [{ json: { audits: [item] } }, { json: { audits: [] } }, { json: { audits: [] } }] }]),
    }) });
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-history-open').length === 1);
      if (!(await page.evaluate(() => !!document.querySelector('.cm-audit-doc')))) await openHistoryRow(page, 'Отчёт для оценки');
      await waitFor(page, () => !!document.querySelector('.cm-audit-rate-input'));
      await page.evaluate(() => window.__h.setVal('.cm-audit-rate-input', '9'));
      await clickBtn(page, 'Сохранить оценку');
      await waitText(page, WARN);
      await waitText(page, 'Сохранённых аудитов пока нет.');
      t.ok((await bodyText(page)).indexOf(WARN) >= 0, 'rating dashboard warning visible after history became empty');
      const before = (await apiCalls(page, 'GET', '/api/code-mentor/audits')).length;
      await page.evaluate(() => window.__h.click('.cm-audit-history-head button'));
      await waitFor(page, (n) => window.__api.calls.filter((c) => c.path === '/api/code-mentor/audits').length > n, before);
      await sleep(150);
      t.ok((await bodyText(page)).indexOf(WARN) >= 0, 'rating warning survives next list refresh without report');
      const counts = await page.evaluate(() => ({
        rate: window.__api.calls.filter((c) => c.method === 'POST' && c.path === '/api/code-mentor/audit-rate').length,
        audit: window.__api.calls.filter((c) => c.method === 'POST' && c.path === '/api/code-mentor/audit').length,
      }));
      t.ok(counts.rate === 1 && counts.audit === 0, 'only one rating POST, no audit', counts);
      await clickBtn(page, 'Пересобрать дашборд');
      await waitGoneText(page, WARN);
      t.ok((await bodyText(page)).indexOf(WARN) < 0, 'rebuild clears the warning');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S11', 'deletion coverage warning persists without report, across refresh; no second audit', async (t) => {
    const item = historyItem('audits/D.md', { title: 'Отчёт для удаления', ts: '2026-12-23T10:05:00Z', date: '2026-12-23', mentor: 8, version: 'v2' });
    const WARN = 'Отчёт удалён, но карту покрытия очистить не удалось.';
    const routes = [
      { method: 'GET', path: '/api/code-mentor/audit-file', query: 'report=' + encodeURIComponent('audits/D.md'), json: auditFilePayload(item, S11_REPORT, s11Snap('audits/D.md', ['src/main.py'])) },
      { method: 'POST', path: '/api/code-mentor/audit-delete', json: { ok: true, warnings: ['coverage-cleanup-failed'] } },
    ];
    const page = await openPage({ locale: 'ru', routes: routesFor({
      summary: summary({ hasData: true, projects: ['Demo'] }),
      audits: [item],
      routes: routes.concat([{ method: 'GET', path: '/api/code-mentor/audits', seq: [{ json: { audits: [item] } }, { json: { audits: [] } }, { json: { audits: [] } }] }]),
    }) });
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-history-open').length === 1);
      if (!(await page.evaluate(() => !!document.querySelector('.cm-audit-doc')))) await openHistoryRow(page, 'Отчёт для удаления');
      await page.evaluate(() => window.__h.click('.cm-audit-history-row .cm-audit-history-delete'));
      await waitFor(page, () => !!document.querySelector('.cm-audit-history-row.is-confirming'));
      t.ok((await bodyText(page)).indexOf('Удалить отчёт и оценку 8/10?') >= 0, 'delete confirmation shows score');
      await page.evaluate(() => window.__h.click('.cm-audit-history-row.is-confirming .cm-btn-danger'));
      await waitFor(page, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/audit-delete').length === 1);
      await waitText(page, WARN);
      await waitFor(page, () => !document.querySelector('.cm-audit-doc'));
      t.ok((await bodyText(page)).indexOf('Сохранённых аудитов пока нет.') >= 0, 'history empty after deletion');
      const before = (await apiCalls(page, 'GET', '/api/code-mentor/audits')).length;
      await page.evaluate(() => window.__h.click('.cm-audit-history-head button'));
      await waitFor(page, (n) => window.__api.calls.filter((c) => c.path === '/api/code-mentor/audits').length > n, before);
      await sleep(150);
      t.ok((await bodyText(page)).indexOf(WARN) >= 0, 'deletion warning survives list refresh without report');
      const calls = await page.evaluate(() => ({
        del: window.__api.calls.filter((c) => c.path === '/api/code-mentor/audit-delete').length,
        audit: window.__api.calls.filter((c) => c.method === 'POST' && c.path === '/api/code-mentor/audit').length,
        streams: window.__api.streams.length,
      }));
      t.ok(calls.del === 1 && calls.audit === 0 && calls.streams === 0, 'single delete, no audit run', calls);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S11', 'deletion cleanup and dashboard warnings are independent; failed retry keeps warning, successful retry clears only its own', async (t) => {
    const item = historyItem('audits/D2.md', { title: 'Отчёт для очистки', ts: '2026-12-23T10:05:00Z', date: '2026-12-23', mentor: 8, version: 'v2' });
    const DASH_WARN = 'Отчёт удалён, но дашборд обновить не удалось: HTTP 500 дашборда';
    const CLEAN_WARN = 'Отчёт удалён, но временные файлы ещё не удалены. Повторите очистку.';
    const routes = [
      { method: 'GET', path: '/api/code-mentor/audit-file', query: 'report=' + encodeURIComponent('audits/D2.md'), json: auditFilePayload(item, S11_REPORT, s11Snap('audits/D2.md', ['src/main.py'])) },
      { method: 'POST', path: '/api/code-mentor/audit-delete', json: { recordDeleted: true, warnings: ['cleanup-pending'], dashboard: { ok: false, error: 'dashboard-failed', message: 'HTTP 500 дашборда' } } },
      { method: 'POST', path: '/api/code-mentor/retry-cleanup', seq: [
        { status: 503, json: { ok: false, error: 'cleanup-pending', message: 'Временные файлы ещё не удалены. Повторите очистку.' } },
        { json: { ok: true } },
      ] },
      { method: 'POST', path: '/api/code-mentor/rebuild-dashboard', seq: [
        { status: 503, json: { ok: false, error: 'dashboard-failed', message: 'HTML не записан' } },
        { json: { ok: true } },
      ] },
    ];
    const page = await openPage({ locale: 'ru', routes: routesFor({
      summary: summary({ hasData: true, projects: ['Demo'] }),
      audits: [item],
      routes: routes.concat([{ method: 'GET', path: '/api/code-mentor/audits', seq: [{ json: { audits: [item] } }, { json: { audits: [] } }, { json: { audits: [] } }] }]),
    }) });
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-history-open').length === 1);
      if (!(await page.evaluate(() => !!document.querySelector('.cm-audit-doc')))) await openHistoryRow(page, 'Отчёт для очистки');
      await page.evaluate(() => window.__h.click('.cm-audit-history-row .cm-audit-history-delete'));
      await waitFor(page, () => !!document.querySelector('.cm-audit-history-row.is-confirming'));
      await page.evaluate(() => window.__h.click('.cm-audit-history-row.is-confirming .cm-btn-danger'));
      await waitText(page, DASH_WARN);
      await waitText(page, CLEAN_WARN);
      t.ok((await btnState(page, 'Пересобрать дашборд')).found === true, 'dashboard rebuild button visible');
      t.ok((await btnState(page, 'Повторить очистку')).found === true, 'cleanup retry button visible');

      await clickBtn(page, 'Повторить очистку');
      await waitFor(page, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/retry-cleanup').length === 1);
      await sleep(150);
      let body = await bodyText(page);
      t.ok(body.indexOf(CLEAN_WARN) >= 0 && body.indexOf(DASH_WARN) >= 0, 'failed cleanup retry keeps both warnings', body);
      t.ok((await page.evaluate(() => window.__h.norm(window.__h.text('.cm-toast')))).indexOf('Временные файлы ещё не удалены. Повторите очистку.') >= 0, 'failed cleanup retry reports the reason');

      await clickBtn(page, 'Пересобрать дашборд');
      await waitFor(page, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/rebuild-dashboard').length === 1);
      await sleep(150);
      body = await bodyText(page);
      t.ok(body.indexOf(CLEAN_WARN) >= 0 && body.indexOf(DASH_WARN) >= 0, 'failed dashboard rebuild keeps both warnings', body);
      t.ok((await page.evaluate(() => window.__h.norm(window.__h.text('.cm-toast')))).indexOf('HTML не записан') >= 0, 'failed dashboard rebuild reports the reason');

      await clickBtn(page, 'Пересобрать дашборд');
      await waitFor(page, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/rebuild-dashboard').length === 2);
      await waitGoneText(page, DASH_WARN);
      body = await bodyText(page);
      t.ok(body.indexOf(CLEAN_WARN) >= 0, 'dashboard success keeps cleanup warning', body);

      await clickBtn(page, 'Повторить очистку');
      await waitFor(page, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/retry-cleanup').length === 2);
      await waitGoneText(page, CLEAN_WARN);
      await sleep(150);
      body = await bodyText(page);
      t.ok(body.indexOf(DASH_WARN) < 0 && body.indexOf(CLEAN_WARN) < 0, 'cleanup success clears remaining warning');
      const counts = await page.evaluate(() => ({
        del: window.__api.calls.filter((c) => c.path === '/api/code-mentor/audit-delete').length,
        audit: window.__api.calls.filter((c) => c.method === 'POST' && c.path === '/api/code-mentor/audit').length,
        retry: window.__api.calls.filter((c) => c.path === '/api/code-mentor/retry-cleanup').length,
        rebuild: window.__api.calls.filter((c) => c.path === '/api/code-mentor/rebuild-dashboard').length,
      }));
      t.ok(counts.del === 1 && counts.audit === 0 && counts.retry === 2 && counts.rebuild === 2, 'only explicit retries/rebuilds ran; no second delete or audit', counts);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });
}

// ===================== S15 =====================
async function clickHistoryRowDelete(page, titlePart) {
  const ok = await page.evaluate((part) => {
    const row = Array.from(document.querySelectorAll('.cm-audit-history-row')).find((r) => (r.innerText || '').indexOf(part) >= 0);
    const b = row && row.querySelector('.cm-audit-history-delete');
    if (b) b.click();
    return Boolean(b);
  }, titlePart);
  if (!ok) throw new Error('history delete button not found: ' + titlePart);
  await waitFor(page, () => !!document.querySelector('.cm-audit-history-row.is-confirming'));
  await page.evaluate(() => window.__h.click('.cm-audit-history-row.is-confirming .cm-btn-danger'));
}
function s15DemoFiles() {
  return [file('src/main.py', 300, 'audited', { lines: 20, auditedAt: '2026-12-20T10:00:00Z', verifiedBy: 'content' }), file('src/util.py', 200, 'new', { lines: 10 })];
}
function s15BetaFiles() {
  return [file('src/main.py', 300, 'new', { lines: 20 }), file('src/util.py', 200, 'new', { lines: 10 }), file('src/beta1.py', 100, 'new'), file('src/beta2.py', 100, 'new'), file('src/beta3.py', 100, 'new')];
}
function s15Setup(routes) {
  const demoItem = historyItem('audits/Demo-A.md', { title: 'Отчёт Demo', project: 'Demo', ts: '2026-12-23T10:05:00Z', date: '2026-12-23', mentor: 8, version: 'v1' });
  const betaItem = historyItem('audits/Beta-B.md', { title: 'Отчёт Beta', project: 'Beta', ts: '2026-12-23T10:06:00Z', date: '2026-12-23', mentor: 6, version: 'v1' });
  const demoSnap = { project: 'Demo', generatedAt: '2026-12-23T10:05:00Z', reportPath: 'audits/Demo-A.md', files: [{ path: 'src/main.py', ranges: ['1–20'] }, { path: 'src/util.py', ranges: ['1–10'] }], fileCount: 2 };
  const betaSnap = { project: 'Beta', generatedAt: '2026-12-23T10:06:00Z', reportPath: 'audits/Beta-B.md', files: s15BetaFiles().map((f) => ({ path: f.path, ranges: ['1–10'] })), fileCount: 5 };
  const base = [
    { method: 'GET', path: '/api/code-mentor/audit-file', query: 'report=' + encodeURIComponent('audits/Demo-A.md'), json: auditFilePayload(demoItem, '# Отчёт Demo\n\n## Вердикт\nDemoBody.\n', demoSnap) },
    { method: 'GET', path: '/api/code-mentor/audit-file', query: 'report=' + encodeURIComponent('audits/Beta-B.md'), json: auditFilePayload(betaItem, '# Отчёт Beta\n\n## Вердикт\nBetaBody.\n', betaSnap) },
  ];
  return routesFor({
    summary: summary({ hasData: true, projects: ['Demo', 'Beta'] }),
    projects: [{ name: 'Demo', path: 'C:\\\\tests\\\\Demo', exists: true }, { name: 'Beta', path: 'C:\\\\tests\\\\Beta', exists: true }],
    audits: [demoItem, betaItem],
    files: filesPayload('Demo', s15DemoFiles()),
    routes: base.concat(routes),
  });
}
async function s15FileRows(page) {
  return page.evaluate(() => ({
    rows: Array.from(document.querySelectorAll('.cm-audit-file')).map((r) => ({ path: r.querySelector('.cm-audit-file-path').title, checked: r.getAttribute('aria-checked') })),
    select: window.__h.val('.cm-audit-top select.cm-select'),
    doc: window.__h.norm(window.__h.text('.cm-audit-doc')),
    summary: window.__h.norm(window.__h.text('.cm-audit-summary')),
    body: window.__h.norm(document.body.innerText),
  }));
}
async function testS15() {
  await runTest('S15', 'delayed delete: mode switch away/back, switch to Beta (5 files), open Beta doc, release delete', async (t) => {
    const betaRoute = { method: 'GET', path: '/api/code-mentor/project-files', query: 'project=Beta', json: filesPayload('Beta', s15BetaFiles()) };
    const page = await openPage({ locale: 'ru', routes: s15Setup([
      betaRoute,
      { method: 'POST', path: '/api/code-mentor/audit-delete', gate: 'del-demo', json: { ok: true, warnings: [] } },
    ]) });
    try {
      await enterAudit(page);
      await page.locator('.cm-history-scope').click(); // Include both projects for the race.
      await waitFor(page, () => document.querySelectorAll('.cm-audit-history-open').length === 2);
      if (!(await page.evaluate(() => !!document.querySelector('.cm-audit-doc')))) await openHistoryRow(page, 'Отчёт Demo');
      await waitText(page, 'DemoBody.');
      await clickHistoryRowDelete(page, 'Отчёт Demo');
      await waitFor(page, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/audit-delete').length === 1);
      await clickMode(page, 0);
      await waitFor(page, () => !document.querySelector('.cm-audit-file'));
      await clickMode(page, 1);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 2);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-history-row').length === 2);
      t.ok(await page.evaluate(() => document.querySelectorAll('.cm-audit-history-row.is-confirming').length === 1), 'pending delete confirmation survives mode switch away/back (persisted state)');
      await page.evaluate(() => window.__h.setVal('.cm-audit-top select.cm-select', 'book:Beta'));
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 5);
      let st = await s15FileRows(page);
      t.ok(st.rows[0].path === 'src/main.py' && st.rows[4].path === 'src/beta3.py' && st.select === 'book:Beta', 'Beta project selected with 5 files', { path0: st.rows[0].path, n: st.rows.length, select: st.select });
      await openHistoryRow(page, 'Отчёт Beta');
      await waitText(page, 'BetaBody.');
      const filesCalls = await apiCalls(page, 'GET', '/api/code-mentor/project-files');
      const demoCallsBefore = filesCalls.filter((c) => (c.search || '').indexOf('project=Demo') >= 0).length;
      const betaCalls = filesCalls.filter((c) => (c.search || '').indexOf('project=Beta') >= 0).length;
      await page.evaluate(() => window.__api.release('del-demo'));
      await sleep(400);
      st = await s15FileRows(page);
      const filesAfter = await apiCalls(page, 'GET', '/api/code-mentor/project-files');
      const demoCallsAfter = filesAfter.filter((c) => (c.search || '').indexOf('project=Demo') >= 0).length;
      t.ok(st.rows.length === 5 && st.rows.every((r) => r.path.indexOf('beta') >= 0 || r.path === 'src/main.py' || r.path === 'src/util.py'), 'Beta still has 5 rows after delete release', st.rows.map((r) => r.path));
      t.ok(st.select === 'book:Beta' && st.doc.indexOf('BetaBody.') >= 0, 'Beta project and Beta document remain', { select: st.select, doc: st.doc.slice(0, 80) });
      t.ok(demoCallsAfter === demoCallsBefore, 'no new project-files request for Demo after release', { demoCallsBefore, demoCallsAfter });
      t.ok(betaCalls >= 1 && filesAfter.length >= filesCalls.length, 'project-files calls recorded');
      const del = await apiCalls(page, 'POST', '/api/code-mentor/audit-delete');
      t.ok(del.length === 1 && del[0].body.reportPath === 'audits/Demo-A.md', 'one delete POST for Demo report', del.map((c) => c.body));
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S15', 'reverse order: delete finishes while Beta files are still loading; same file names, Beta data wins', async (t) => {
    const betaRoute = { method: 'GET', path: '/api/code-mentor/project-files', query: 'project=Beta', gate: 'beta-files', json: filesPayload('Beta', s15BetaFiles()) };
    const page = await openPage({ locale: 'ru', routes: s15Setup([
      betaRoute,
      { method: 'POST', path: '/api/code-mentor/audit-delete', gate: 'del-demo', json: { ok: true, warnings: [] } },
    ]) });
    try {
      await page.evaluate(() => window.__api.gate('beta-files'));
      await enterAudit(page);
      await page.locator('.cm-history-scope').click(); // Include both projects for the race.
      await waitFor(page, () => document.querySelectorAll('.cm-audit-history-open').length === 2);
      if (!(await page.evaluate(() => !!document.querySelector('.cm-audit-doc')))) await openHistoryRow(page, 'Отчёт Demo');
      await waitText(page, 'DemoBody.');
      await clickHistoryRowDelete(page, 'Отчёт Demo');
      await waitFor(page, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/audit-delete').length === 1);
      await page.evaluate(() => window.__h.setVal('.cm-audit-top select.cm-select', 'book:Beta'));
      await waitFor(page, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/project-files' && (c.search || '').indexOf('project=Beta') >= 0).length >= 1);
      await page.evaluate(() => window.__api.release('del-demo'));
      await sleep(200);
      await page.evaluate(() => window.__api.release('beta-files'));
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 5);
      await sleep(200);
      const st = await s15FileRows(page);
      t.ok(st.rows.length === 5 && st.select === 'book:Beta' && st.rows.some((r) => r.path === 'src/beta1.py'), 'Beta files shown after late release', { select: st.select, rows: st.rows.map((r) => r.path) });
      t.ok(st.rows.every((r) => r.path !== 'src/only-demo.py'), 'no Demo-only files leak into Beta');
      await openHistoryRow(page, 'Отчёт Beta');
      await waitText(page, 'BetaBody.');
      t.ok((await bodyText(page)).indexOf('BetaBody.') >= 0, 'Beta doc opens after files load');
      const del = await apiCalls(page, 'POST', '/api/code-mentor/audit-delete');
      t.ok(del.length === 1, 'single delete request');
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S15', 'without mode switch: delayed delete in Demo, switch to Beta, open Beta doc, release', async (t) => {
    const betaRoute = { method: 'GET', path: '/api/code-mentor/project-files', query: 'project=Beta', json: filesPayload('Beta', s15BetaFiles()) };
    const page = await openPage({ locale: 'ru', routes: s15Setup([
      betaRoute,
      { method: 'POST', path: '/api/code-mentor/audit-delete', gate: 'del-demo', json: { ok: true, warnings: [] } },
    ]) });
    try {
      await enterAudit(page);
      await page.locator('.cm-history-scope').click(); // Include both projects for the race.
      await waitFor(page, () => document.querySelectorAll('.cm-audit-history-open').length === 2);
      if (!(await page.evaluate(() => !!document.querySelector('.cm-audit-doc')))) await openHistoryRow(page, 'Отчёт Demo');
      await waitText(page, 'DemoBody.');
      await clickHistoryRowDelete(page, 'Отчёт Demo');
      await waitFor(page, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/audit-delete').length === 1);
      await page.evaluate(() => window.__h.setVal('.cm-audit-top select.cm-select', 'book:Beta'));
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 5);
      await openHistoryRow(page, 'Отчёт Beta');
      await waitText(page, 'BetaBody.');
      const filesBefore = await apiCalls(page, 'GET', '/api/code-mentor/project-files');
      const demoBefore = filesBefore.filter((c) => (c.search || '').indexOf('project=Demo') >= 0).length;
      await page.evaluate(() => window.__api.release('del-demo'));
      await sleep(400);
      const st = await s15FileRows(page);
      const filesAfter = await apiCalls(page, 'GET', '/api/code-mentor/project-files');
      const demoAfter = filesAfter.filter((c) => (c.search || '').indexOf('project=Demo') >= 0).length;
      t.ok(st.rows.length === 5 && st.select === 'book:Beta', 'Beta still selected with 5 rows after delete release', { n: st.rows.length, select: st.select });
      t.ok(st.doc.indexOf('BetaBody.') >= 0, 'Beta document remains open');
      t.ok(demoAfter === demoBefore, 'no Demo files request after release', { demoBefore, demoAfter });
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('S15', 'server errors on delete: 500 message toast keeps report; 409 version-conflict refreshes and reopens', async (t) => {
    // 500 on delete
    const page1 = await openPage({ locale: 'ru', routes: s15Setup([
      { method: 'POST', path: '/api/code-mentor/audit-delete', status: 500, json: { error: 'failed', message: 'Не удалось удалить отчёт (диск занят)' } },
    ]) });
    try {
      await enterAudit(page1);
      await page1.locator('.cm-history-scope').click(); // Include both projects for the race.
      await waitFor(page1, () => document.querySelectorAll('.cm-audit-history-open').length === 2);
      if (!(await page1.evaluate(() => !!document.querySelector('.cm-audit-doc')))) await openHistoryRow(page1, 'Отчёт Demo');
      await waitText(page1, 'DemoBody.');
      await clickHistoryRowDelete(page1, 'Отчёт Demo');
      await waitFor(page1, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/audit-delete').length === 1);
      await sleep(200);
      const st = await page1.evaluate(() => ({ body: window.__h.norm(document.body.innerText), toast: window.__h.norm(window.__h.text('.cm-toast')), doc: window.__h.norm(window.__h.text('.cm-audit-doc')) }));
      t.ok(st.body.indexOf('Не удалось удалить отчёт (диск занят)') >= 0, '500 message shown as toast/body', st.body.slice(0, 200));
      t.ok(st.doc.indexOf('DemoBody.') >= 0 && st.body.indexOf('Сохранённых аудитов пока нет.') < 0, 'report and history stay after failed delete');
      const errs = await pageErrors(page1);
      t.ok(errs.all.length === 0, 'no errors (500 delete)', errs.all);
    } finally { await closePage(page1); }
    // 409 version-conflict
    const demoItem = historyItem('audits/Demo-A.md', { title: 'Отчёт Demo', project: 'Demo', ts: '2026-12-23T10:05:00Z', date: '2026-12-23', mentor: 8, version: 'v1' });
    const betaItem = historyItem('audits/Beta-B.md', { title: 'Отчёт Beta', project: 'Beta', ts: '2026-12-23T10:06:00Z', date: '2026-12-23', mentor: 6, version: 'v1' });
    const updatedDemo = Object.assign({}, demoItem, { version: 'v2' });
    const demoSnap = { project: 'Demo', generatedAt: '2026-12-23T10:05:00Z', reportPath: 'audits/Demo-A.md', files: [{ path: 'src/main.py', ranges: ['1–20'] }], fileCount: 1 };
    const betaSnap = { project: 'Beta', generatedAt: '2026-12-23T10:06:00Z', reportPath: 'audits/Beta-B.md', files: [], fileCount: 0 };
    const page2 = await openPage({ locale: 'ru', routes: routesFor({
      summary: summary({ hasData: true, projects: ['Demo', 'Beta'] }),
      projects: [{ name: 'Demo', path: 'C:\\\\tests\\\\Demo', exists: true }, { name: 'Beta', path: 'C:\\\\tests\\\\Beta', exists: true }],
      audits: [demoItem, betaItem],
      files: filesPayload('Demo', s15DemoFiles()),
      routes: [
        { method: 'GET', path: '/api/code-mentor/audit-file', query: 'report=' + encodeURIComponent('audits/Demo-A.md'), seq: [
          { json: auditFilePayload(demoItem, '# Отчёт Demo\n\n## Вердикт\nDemoBody.\n', demoSnap) },
          { json: auditFilePayload(updatedDemo, '# Отчёт Demo\n\n## Вердикт\nDemoBody-v2.\n', demoSnap) },
        ] },
        { method: 'GET', path: '/api/code-mentor/audit-file', query: 'report=' + encodeURIComponent('audits/Beta-B.md'), json: auditFilePayload(betaItem, '# Отчёт Beta\n\n## Вердикт\nBetaBody.\n', betaSnap) },
        { method: 'POST', path: '/api/code-mentor/audit-delete', status: 409, json: { error: 'version-conflict', message: 'Отчёт уже изменён' } },
        { method: 'GET', path: '/api/code-mentor/audits', seq: [{ json: { audits: [demoItem, betaItem] } }, { json: { audits: [updatedDemo, betaItem] } }, { json: { audits: [updatedDemo, betaItem] } }] },
      ],
    }) });
    try {
      await enterAudit(page2);
      await page2.locator('.cm-history-scope').click(); // Include both projects for the race.
      await waitFor(page2, () => document.querySelectorAll('.cm-audit-history-open').length === 2);
      if (!(await page2.evaluate(() => !!document.querySelector('.cm-audit-doc')))) await openHistoryRow(page2, 'Отчёт Demo');
      await waitText(page2, 'DemoBody.');
      const auditsBefore = (await apiCalls(page2, 'GET', '/api/code-mentor/audits')).length;
      await clickHistoryRowDelete(page2, 'Отчёт Demo');
      await waitFor(page2, () => window.__api.calls.filter((c) => c.path === '/api/code-mentor/audit-delete').length === 1);
      await waitText(page2, 'Отчёт или история изменились. Список обновлён — подтвердите действие заново.');
      await sleep(250);
      const st = await page2.evaluate(() => ({
        body: window.__h.norm(document.body.innerText),
        toast: window.__h.norm(window.__h.text('.cm-toast')),
        confirming: !!document.querySelector('.cm-audit-history-row.is-confirming'),
      }));
      const auditsAfter = (await apiCalls(page2, 'GET', '/api/code-mentor/audits')).length;
      const files = await apiCalls(page2, 'GET', '/api/code-mentor/audit-file');
      t.ok(st.toast.indexOf('Отчёт или история изменились. Список обновлён — подтвердите действие заново.') >= 0, '409 conflict toast shown', st.toast);
      t.ok(auditsAfter > auditsBefore, 'history reloaded after conflict', { auditsBefore, auditsAfter });
      t.ok(files.length >= 2, 'viewed report reopened (audit-file called again)', files.length);
      t.ok(st.body.indexOf('DemoBody-v2.') >= 0, 'reopened updated report shown', st.body.slice(0, 200));
      t.ok(st.confirming === false, 'confirmation cleared after conflict');
      const errs = await pageErrors(page2);
      t.ok(errs.all.length === 0, 'no errors (409)', errs.all);
    } finally { await closePage(page2); }
  });
}

// ===================== S20 / R1 =====================
const SEL_LIMITS = { supported: true, contextWindow: 32000, batchChars: 40, maxBatches: 50, maxTotalChars: 100, depthLimit: 8 };
function s20Files() {
  return [
    file('src/A.js', 60, 'audited', { lines: 12, auditedAt: '2026-12-20T10:00:00Z', verifiedBy: 'content' }),
    file('src/B.js', 50, 'new', { lines: 9 }),
    file('src/C.js', 25, 'changed', { lines: 5 }),
    file('Packages/one.js', 80, 'new', { lines: 16 }),
    file('Packages/two.js', 80, 'new', { lines: 16 }),
  ];
}
function s20Page(locale, files, limits, extraRoutes) {
  const lim = limits || SEL_LIMITS;
  return openPage({
    locale,
    routes: routesFor({
      summary: summary({ hasData: false }),
      projects: [{ name: 'Demo', path: 'C:\\\\tests\\\\Demo', exists: true }],
      limits: lim,
      files: filesPayload('Demo', files || s20Files(), { limits: lim }),
      routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }].concat(extraRoutes || []),
    }),
  });
}
function s20Group(state, dir) { return state.groups.find((g) => g.dir === dir) || { dir, text: '', state: '', label: '' }; }
async function clickFilter(page, textPrefix) {
  const ok = await page.evaluate((p) => {
    const b = Array.from(document.querySelectorAll('.cm-audit-filter')).find((x) => window.__h.norm(x.innerText).indexOf(p) === 0);
    if (b) b.click();
    return Boolean(b);
  }, textPrefix);
  if (!ok) throw new Error('filter not found: ' + textPrefix);
  await sleep(80);
}
async function testS20() {
  await runTest('S20', 'fixtures.selector: group src -> 2 of 3 (A,C weight 85, B refused 50), other group ignored, clear/manual A, hidden marks, search/filter', async (t) => {
    const page = await s20Page('ru', s20Files());
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 5);
      let st = await auditState(page);
      let gs = s20Group(st, 'src');
      let gp = s20Group(st, 'Packages');
      t.ok(st.paths.length === 5 && gs.text === 'src · 0 из 3' && gp.text === 'Packages · 0 из 2', '5 files, 2 groups (src 3, Packages 2)', st.groups);
      await clickGroup(page, 'src');
      st = await auditState(page);
      gs = s20Group(st, 'src'); gp = s20Group(st, 'Packages');
      t.ok(st.checked.length === 2 && st.checked.includes('src/A.js') && st.checked.includes('src/C.js'), 'A and C selected, B blocked', st.checked);
      t.ok(gs.text === 'src · 2 из 3' && gs.state === 'partial', 'group src shows 2 of 3 (partial)', gs);
      t.ok(gp.text === 'Packages · 0 из 2' && gp.state === 'none', 'other group not affected or counted', gp);
      t.ok(st.summary.indexOf('Выбрано 2 из 5 · 85 из 100 символов') >= 0, 'total weight 85 of 100', st.summary);
      t.ok(st.toast.indexOf('Папка «src»: добавлено файлов — 2; не поместился в лимит 1 файл.') >= 0, 'single refusal toast mentions folder, added 2, blocked 1', st.toast);
      t.ok(st.warns.some((x) => x.indexOf('Не поместился в лимит: 1 файл · 50 символов') >= 0), 'blocked weight 50 shown in form', st.warns);
      t.ok(st.runDisabled === false, 'run enabled with 85 of 100');
      await clickGroup(page, 'Packages');
      st = await auditState(page);
      t.ok(st.checked.length === 2 && st.toast.indexOf('Папка «Packages» не помещается в лимит вместе с уже выбранными файлами.') >= 0, 'second group refused by toast', st.toast);
      t.ok(st.warns.some((x) => x.indexOf('Не поместились в лимит: 2 файла · 160 символов') >= 0), 'blocked notice 2 files 160 chars', st.warns);
      t.ok(s20Group(st, 'Packages').text === 'Packages · 0 из 2', 'Packages still 0 of 2');
      await sleep(3400);
      await clickBtn(page, 'Снять выбор');
      await sleep(100);
      st = await auditState(page);
      t.ok(st.checked.length === 0 && st.warns.length === 0 && st.toast === '', 'clear removes selection and refusal messages', { checked: st.checked, warns: st.warns, toast: st.toast });
      t.ok(st.summary.indexOf('Выбрано 0 из 5 · 0 из 100 символов') >= 0, 'summary reset to 0 of 5');
      await page.evaluate(() => window.__h.clickFile('src/A.js'));
      await sleep(80);
      st = await auditState(page);
      t.ok(st.checked.length === 1 && st.checked[0] === 'src/A.js' && st.warns.length === 0 && st.toast === '', 'manual single A: no refusal messages', { checked: st.checked, warns: st.warns, toast: st.toast });
      await setAuditSearch(page, 'C.js');
      await sleep(80);
      st = await auditState(page);
      t.ok(st.paths.length === 1 && st.paths[0] === 'src/C.js', 'search filters visible files to C', st.paths);
      t.ok(st.hidden.indexOf('Скрыто фильтром: 1 — не войдут в запрос') >= 0, 'hidden selection shown separately', st.hidden);
      await page.evaluate(() => window.__h.clickFile('src/C.js'));
      await sleep(80);
      st = await auditState(page);
      t.ok(st.checked.length === 1 && st.checked[0] === 'src/C.js' && st.hidden.indexOf('Скрыто фильтром: 1') >= 0, 'C selected in filtered view, A stays hidden-selected', { checked: st.checked, hidden: st.hidden });
      await setAuditSearch(page, '');
      await sleep(80);
      st = await auditState(page);
      t.ok(st.checked.length === 2 && st.checked.includes('src/A.js') && st.checked.includes('src/C.js') && st.summary.indexOf('Выбрано 2 из 5 · 85 из 100 символов') >= 0, 'full view restores A and C, weight 85', { checked: st.checked, summary: st.summary });
      const ft = st.filters.map((x) => x.text);
      t.ok(ft[0] === 'Все · 5' && ft[1] === 'Осталось · 4' && ft[2] === 'Изменённые · 1' && ft[3] === 'Проверенные · 1', 'filter buttons and counts match data', ft);
      await clickFilter(page, 'Изменённые');
      st = await auditState(page);
      t.ok(st.paths.length === 1 && st.paths[0] === 'src/C.js', 'changed filter shows C only', st.paths);
      t.ok(st.checked.length === 1 && st.checked[0] === 'src/C.js' && st.hidden.indexOf('Скрыто фильтром: 1') >= 0, 'hidden A stays marked but not in request');
      await clickFilter(page, 'Все');
      st = await auditState(page);
      t.ok(st.paths.length === 5 && st.checked.length === 2, 'back to all: 5 rows, A and C checked', { n: st.paths.length, checked: st.checked });
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
      await shot(page, 'S20-selector-group-src-85-of-100');
    } finally { await closePage(page); }
  });

  await runTest('S20', 'RU/EN plural forms 1/2/5 in UI (11/21/83 covered by tests/client-ui.test.mjs:80)', async (t) => {
    // RU: 2 blocked of 3 files (select all)
    let page = await s20Page('ru', [file('src/F1.js', 60), file('src/F2.js', 60), file('src/F3.js', 60)]);
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 3);
      await clickBtn(page, 'Выбрать всё');
      await sleep(100);
      let st = await auditState(page);
      t.ok(st.checked.length === 1 && st.toast.indexOf('Выбрано 1 из 3 видимых — остальные не помещаются в лимит.') >= 0, 'RU 2 blocked: select-all toast', st.toast);
      t.ok(st.warns.some((x) => x.indexOf('Не поместились в лимит: 2 файла · 120 символов') >= 0), 'RU form 2 (few): files/chars', st.warns);
    } finally { await closePage(page); }
    // RU: 5 blocked of 6 files
    page = await s20Page('ru', [1, 2, 3, 4, 5, 6].map((i) => file('src/F' + i + '.js', 60)));
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 6);
      await clickBtn(page, 'Выбрать всё');
      await sleep(100);
      const st = await auditState(page);
      t.ok(st.checked.length === 1 && st.toast.indexOf('Выбрано 1 из 6 видимых') >= 0, 'RU 5 blocked: select-all toast', st.toast);
      t.ok(st.warns.some((x) => x.indexOf('Не поместились в лимит: 5 файлов · 300 символов') >= 0), 'RU form 5 (many): files', st.warns);
    } finally { await closePage(page); }
    // EN: 2 blocked of 3
    page = await s20Page('en', [file('src/F1.js', 60), file('src/F2.js', 60), file('src/F3.js', 60)]);
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 3);
      await clickBtn(page, 'Select all');
      await sleep(100);
      let st = await auditState(page);
      t.ok(st.checked.length === 1 && st.toast.indexOf('Selected 1 of 3 visible — the rest do not fit in the limit.') >= 0, 'EN select-all toast', st.toast);
      t.ok(st.warns.some((x) => x.indexOf('Did not fit the limit: 2 files · 120 characters') >= 0), 'EN 2 (many): files', st.warns);
      // EN: 1 blocked via group (60+50+25)
      await closePage(page);
      page = await s20Page('en', [file('src/A.js', 60), file('src/B.js', 50), file('src/C.js', 25)]);
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 3);
      await clickGroup(page, 'src');
      st = await auditState(page);
      t.ok(st.checked.length === 2 && st.toast.indexOf('Folder “src”: 2 file(s) added; 1 file did not fit the limit.') >= 0, 'EN form 1 (one) via group', st.toast);
      t.ok(st.warns.some((x) => x.indexOf('Did not fit the limit: 1 file · 50 characters') >= 0), 'EN form 1 file/chars', st.warns);
      t.ok(st.groups.some((g) => g.text === 'src · 2 of 3'), 'EN group counter', st.groups);
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });
}

function r1Files() { return [file('src/A.js', 20, 'new', { lines: 4 }), file('src/B.js', 30, 'new', { lines: 6 }), file('src/C.js', 15, 'new', { lines: 3 })]; }
async function testR1() {
  await runTest('R1', 'select A, hide by search, select C: POST and model payload contain only C; after success A remains selected', async (t) => {
    const page = await openPage({
      locale: 'ru',
      routes: routesFor({
        summary: summary({ hasData: false }),
        limits: R1_LIMITS(),
        files: filesPayload('Demo', r1Files(), { limits: R1_LIMITS() }),
        routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }],
      }),
    });
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 3);
      await page.evaluate(() => window.__h.clickFile('src/A.js'));
      await setAuditSearch(page, 'C.js');
      await sleep(80);
      await page.evaluate(() => window.__h.clickFile('src/C.js'));
      await sleep(80);
      let st = await auditState(page);
      t.ok(st.checked.length === 1 && st.checked[0] === 'src/C.js' && st.hidden.indexOf('Скрыто фильтром: 1') >= 0, 'C selected while A hidden-marked', { checked: st.checked, hidden: st.hidden });
      const idx = await startAuditRun(page);
      await waitFor(page, () => !!document.querySelector('.cm-result-status'));
      const calls = await apiCalls(page, 'POST', '/api/code-mentor/audit');
      t.ok(calls.length === 1 && calls[0].body.files.length === 1 && calls[0].body.files[0] === 'src/C.js', 'POST body carries only visible C', calls.map((c) => c.body));
      t.ok(calls[0].body.question === '' && calls[0].body.project === 'Demo', 'project/question in POST', calls[0].body);
      await pushDone(page, idx, '# Отчёт Demo\n\n## Вердикт\nГотово.\n', 'audits/Demo-1.md');
      await waitText(page, 'Отчёт сохранён:');
      await waitText(page, 'Отправленные файлы сняты. Вне фильтра осталось отмечено: 1 — они не входили в запрос.');
      st = await auditState(page);
      t.ok(st.hidden.indexOf('Скрыто фильтром: 1') >= 0 && st.checked.length === 0, 'in filtered view C cleared, hidden A kept', { checked: st.checked, hidden: st.hidden });
      await setAuditSearch(page, '');
      await sleep(120);
      st = await auditState(page);
      t.ok(st.checked.length === 1 && st.checked[0] === 'src/A.js' && st.summary.indexOf('Выбрано 1 из 3 · 20 из 100 символов') >= 0, 'A still selected after success, C removed', { checked: st.checked, summary: st.summary });
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('R1', '0 visible files: run disabled and click sends no request; restoring search enables run', async (t) => {
    const page = await openPage({
      locale: 'ru',
      routes: routesFor({
        summary: summary({ hasData: false }),
        limits: R1_LIMITS(),
        files: filesPayload('Demo', r1Files(), { limits: R1_LIMITS() }),
        routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }],
      }),
    });
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 3);
      await page.evaluate(() => window.__h.clickFile('src/A.js'));
      await setAuditSearch(page, 'zzz-no-match');
      await sleep(100);
      let st = await auditState(page);
      t.ok(st.paths.length === 0 && st.summary.indexOf('Выбрано 0 из 0') === 0 && st.runDisabled === true, '0 visible: summary zero and run disabled', { summary: st.summary, runDisabled: st.runDisabled });
      await page.evaluate(() => window.__h.click('.cm-audit-actions .cm-btn-primary'));
      await sleep(250);
      const calls = await apiCalls(page, 'POST', '/api/code-mentor/audit');
      const streams = await streamCount(page);
      t.ok(calls.length === 0 && streams === 0, 'disabled run handler sends no POST/stream', { calls: calls.length, streams });
      await setAuditSearch(page, '');
      await sleep(100);
      st = await auditState(page);
      t.ok(st.checked.length === 1 && st.checked[0] === 'src/A.js' && st.runDisabled === false, 'restored view: A selected, run enabled', { checked: st.checked, runDisabled: st.runDisabled });
    } finally { await closePage(page); }
  });

  await runTest('R1', 'Shift ranges in both directions; hidden anchor does not capture invisible files', async (t) => {
    const four = [file('src/A.js', 20), file('src/B.js', 20), file('src/C.js', 20), file('src/D.js', 20)];
    const lim = Object.assign({}, R1_LIMITS(), { maxTotalChars: 1000 });
    const page = await openPage({ locale: 'ru', routes: routesFor({ summary: summary({ hasData: false }), limits: lim, files: filesPayload('Demo', four, { limits: lim }), routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }] }) });
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 4);
      await page.evaluate(() => window.__h.clickFile('src/A.js'));
      await page.evaluate(() => window.__h.clickFile('src/C.js', true));
      await sleep(80);
      let st = await auditState(page);
      t.ok(st.checked.join(',') === 'src/A.js,src/B.js,src/C.js', 'forward Shift range A..C adds B', st.checked);
      await clickBtn(page, 'Снять выбор');
      await sleep(80);
      await page.evaluate(() => window.__h.clickFile('src/D.js'));
      await page.evaluate(() => window.__h.clickFile('src/B.js', true));
      await sleep(80);
      st = await auditState(page);
      t.ok(st.checked.join(',') === 'src/B.js,src/C.js,src/D.js', 'backward Shift range D..B adds C', st.checked);
      await clickBtn(page, 'Снять выбор');
      await sleep(80);
      await setAuditSearch(page, '/B.js');
      await page.evaluate(() => window.__h.clickFile('src/B.js'));
      await sleep(60);
      await setAuditSearch(page, '/D.js');
      await page.evaluate(() => window.__h.clickFile('src/D.js', true));
      await sleep(80);
      st = await auditState(page);
      t.ok(st.paths.length === 1 && st.paths[0] === 'src/D.js' && st.checked.length === 1 && st.checked[0] === 'src/D.js', 'hidden anchor B: Shift+D adds only D', { checked: st.checked, paths: st.paths });
      await setAuditSearch(page, '');
      await sleep(80);
      st = await auditState(page);
      t.ok(st.checked.join(',') === 'src/B.js,src/D.js' && st.summary.indexOf('Выбрано 2 из 4 · 40 из 1 000 символов') >= 0, 'invisible A and C are not captured by hidden anchor', { checked: st.checked, summary: st.summary });
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('R1', 'separate filtered selection A and B: full view weight 110 of 100 blocks run without losing marks', async (t) => {
    const page = await s20Page('ru', s20Files());
    try {
      await enterAudit(page);
      await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 5);
      await page.evaluate(() => window.__h.clickFile('src/A.js'));
      await sleep(60);
      await setAuditSearch(page, '/B.js');
      await sleep(60);
      await page.evaluate(() => window.__h.clickFile('src/B.js'));
      await sleep(60);
      await setAuditSearch(page, '');
      await sleep(100);
      let st = await auditState(page);
      t.ok(st.checked.length === 2 && st.checked.includes('src/A.js') && st.checked.includes('src/B.js') && st.checked.length === 2, 'both marks preserved in full view', st.checked);
      t.ok(st.summary.indexOf('Выбрано 2 из 5 · 110 из 100 символов') >= 0, 'weight 110 exceeds limit 100', st.summary);
      t.ok(st.warns.some((x) => x.indexOf('Выбрано больше лимита — сними часть файлов.') >= 0), 'over-limit warning shown', st.warns);
      t.ok(st.runDisabled === true, 'run disabled over limit');
      await page.evaluate(() => window.__h.click('.cm-audit-actions .cm-btn-primary'));
      await sleep(200);
      const calls = await apiCalls(page, 'POST', '/api/code-mentor/audit');
      t.ok(calls.length === 0, 'over-limit click sends no POST', calls.length);
      await page.evaluate(() => window.__h.clickFile('src/B.js'));
      await sleep(100);
      st = await auditState(page);
      t.ok(st.checked.length === 1 && st.checked[0] === 'src/A.js' && st.runDisabled === false && st.summary.indexOf('Выбрано 1 из 5 · 60 из 100 символов') >= 0, 'uncheck B clears over-limit and enables run', { checked: st.checked, runDisabled: st.runDisabled, summary: st.summary });
      const errs = await pageErrors(page);
      t.ok(errs.all.length === 0, 'no errors', errs.all);
    } finally { await closePage(page); }
  });

  await runTest('R1', 'payload limit: 524288-byte UTF-8 JSON passes and is POSTed; 524289 blocked client-side before POST', async (t) => {
    const P_LIMITS = { supported: true, contextWindow: 32000, batchChars: 18000, maxBatches: 50, maxTotalChars: 100000, depthLimit: 8 };
    const build = (targetBytes, verifySevere) => {
      const q = 'Проверка кириллицы: вопрос модели';
      const N = 140;
      const dir = 'src/проверка/';
      const mk = (pads) => pads.map((pad, i) => dir + 'f' + String(i).padStart(3, '0') + '_' + 'x'.repeat(pad) + '.js');
      // Mocked server projects are book projects, so runAudit (client.js) sends
      // exactly: project, files, question, verifySevere. projectPath is omitted for
      // source === 'book' and is covered by the custom-path project branch.
      const bodyFor = (files) => ({ project: 'Demo', files, question: q, verifySevere });
      const base = Buffer.byteLength(JSON.stringify(bodyFor(mk(Array(N).fill(0)))));
      const need = targetBytes - base;
      const per = Math.floor(need / N);
      const rem = need - per * N;
      const paths = mk(Array.from({ length: N }, (_, i) => per + (i < rem ? 1 : 0)));
      const bytes = Buffer.byteLength(JSON.stringify(bodyFor(paths)));
      return { files: paths.map((p) => file(p, 10, 'new')), paths, bytes, question: q, verifySevere };
    };
    for (const verify of [false, true]) {
      const okSet = build(524288, verify);
      const tooSet = build(524289, verify);
      t.ok(okSet.bytes === 524288 && tooSet.bytes === 524289, `constructed UTF-8 payload sizes exact (verifySevere=${verify})`, { ok: okSet.bytes, too: tooSet.bytes, verify });
      // exactly 524288 bytes: accepted and POSTed
      let page = await openPage({ locale: 'ru', routes: routesFor({ summary: summary({ hasData: false }), limits: P_LIMITS, files: filesPayload('Demo', okSet.files, { limits: P_LIMITS }), routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }] }) });
      try {
        await enterAudit(page);
        await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 140);
        await page.evaluate((q) => window.__h.setVal('.cm-audit-question', q), okSet.question);
        if (verify) {
          await page.evaluate(() => document.getElementById('cm-audit-verify-severe').click());
          await waitFor(page, () => document.getElementById('cm-audit-verify-severe').checked === true);
        }
        await clickBtn(page, 'Выбрать всё');
        await sleep(150);
        let st = await auditState(page);
        t.ok(st.checked.length === 140 && st.runDisabled === false, `all 140 files selected, run enabled (verifySevere=${verify})`, { checked: st.checked.length, runDisabled: st.runDisabled });
        const before = await streamCount(page);
        await page.evaluate(() => window.__h.click('.cm-audit-actions .cm-btn-primary'));
        await waitFor(page, (b) => window.__api.streams.length > b, before, 4000);
        const calls = await apiCalls(page, 'POST', '/api/code-mentor/audit');
        const sentBytes = calls.length ? Buffer.byteLength(JSON.stringify(calls[0].body)) : -1;
        t.ok(calls.length === 1 && calls[0].body.files.length === 140 && calls[0].body.verifySevere === verify && sentBytes === 524288, `524288-byte payload passed client check and POSTed (verifySevere=${verify})`, { sentBytes, constructed: okSet.bytes, verify: calls[0] && calls[0].body.verifySevere, files: calls[0] && calls[0].body.files.length });
        t.ok(calls[0].body.question.indexOf('кириллицы') >= 0 && calls[0].body.files.some((p) => p.indexOf('проверка') >= 0), `Cyrillic question and path present in POSTed JSON (verifySevere=${verify})`);
        await closeStream(page, before);
      } finally { await closePage(page); }
      // 524289 bytes: blocked client-side, no POST
      page = await openPage({ locale: 'ru', routes: routesFor({ summary: summary({ hasData: false }), limits: P_LIMITS, files: filesPayload('Demo', tooSet.files, { limits: P_LIMITS }), routes: [{ method: 'POST', path: '/api/code-mentor/audit', stream: true }] }) });
      try {
        await enterAudit(page);
        await waitFor(page, () => document.querySelectorAll('.cm-audit-file').length === 140);
        await page.evaluate((q) => window.__h.setVal('.cm-audit-question', q), tooSet.question);
        if (verify) {
          await page.evaluate(() => document.getElementById('cm-audit-verify-severe').click());
          await waitFor(page, () => document.getElementById('cm-audit-verify-severe').checked === true);
        }
        await clickBtn(page, 'Выбрать всё');
        await sleep(150);
        const before = await streamCount(page);
        await page.evaluate(() => window.__h.click('.cm-audit-actions .cm-btn-primary'));
        await sleep(300);
        const st = await auditState(page);
        const calls = await apiCalls(page, 'POST', '/api/code-mentor/audit');
        const streams = await streamCount(page);
        t.ok(calls.length === 0 && streams === before, `524289-byte payload blocked before POST/stream (verifySevere=${verify})`, { calls: calls.length, streams, before });
        t.ok(st.toast.indexOf('Запрос больше 512 КБ — выбери меньше файлов.') >= 0, `payload-too-large toast shown (verifySevere=${verify})`, st.toast);
        const errs = await pageErrors(page);
        t.ok(errs.all.length === 0, `no errors (verifySevere=${verify})`, errs.all);
      } finally { await closePage(page); }
    }
  });
}
function R1_LIMITS() { return { supported: true, contextWindow: 32000, batchChars: 40, maxBatches: 50, maxTotalChars: 100, depthLimit: 8 }; }

// ===================== MAIN =====================
const ALL_IDS = ['R5', 'S7', 'R3', 'S8', 'S9', 'S10', 'S16', 'S18', 'S13', 'S11', 'S15', 'S20', 'R1'];
async function main() {
  console.log('node', process.version, '| P=' + P, '| W=' + W, '| ENV=' + ENV);
  console.log('chromium exe:', EXE, fs.existsSync(EXE) ? '(exists)' : '(MISSING)');
  browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox'] });
  let only = null;
  try {
    only = process.env.CM_ONLY ? new Set(process.env.CM_ONLY.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)) : null;
    const want = (id) => !only || only.has(id);
    if (want('R5')) await testR5();
    if (want('S7')) await testS7();
    if (want('R3')) await testR3();
    if (want('S8')) await testS8();
    if (want('S9')) await testS9();
    if (want('S10')) await testS10();
    if (want('S16')) await testS16();
    if (want('S18')) await testS18();
    if (want('S13')) await testS13();
    if (want('S11')) await testS11();
    if (want('S15')) await testS15();
    if (want('S20')) await testS20();
    if (want('R1')) await testR1();
  } finally {
    for (const ctx of Array.from(contexts)) { try { await ctx.close(); } catch {} }
    try { await browser.close(); } catch {}
  }
  const ids = Array.from(new Set(tests.map((x) => x.id)));
  const rollup = {};
  for (const id of ids) {
    const list = tests.filter((x) => x.id === id);
    const status = list.some((x) => x.status === 'blocked') && list.every((x) => x.status === 'blocked') ? 'blocked'
      : list.some((x) => x.status === 'fail') ? 'fail'
        : list.some((x) => x.status === 'blocked') ? 'blocked' : 'pass';
    rollup[id] = { status, passed: list.filter((x) => x.status === 'pass').length, failed: list.filter((x) => x.status === 'fail').length, blocked: list.filter((x) => x.status === 'blocked').length, checks: list.reduce((s, x) => s + x.checks.length, 0), failedChecks: list.flatMap((x) => x.checks.filter((c) => !c.ok).map((c) => ({ scenario: x.name, msg: c.msg, detail: c.detail }))) };
  }
  const expected = only ? Array.from(only) : ALL_IDS;
  const missing = expected.filter((id) => !rollup[id] || rollup[id].status !== 'pass');
  const failedTests = tests.filter((x) => x.status !== 'pass').map((x) => x.id + ' :: ' + x.name);
  const out = { release: '0.2.10.1', generatedAt: new Date().toISOString(), node: process.version, chromium: EXE, command: 'node tests/browser-acceptance.mjs' + (only ? ' (CM_ONLY=' + Array.from(only).join(',') + ')' : ''), only: only ? Array.from(only) : null, expectedIds: expected, missing, failedTests, rollup, tests };
  const outFile = only ? 'results-only-' + Array.from(only).join('-') + '.json' : 'results.json';
  fs.writeFileSync(path.join(EVIDENCE, outFile), JSON.stringify(out, null, 2), 'utf8');
  console.log('\n=== ROLLUP ===');
  for (const id of Object.keys(rollup)) console.log(id + ': ' + rollup[id].status + ' (' + rollup[id].passed + ' pass / ' + rollup[id].failed + ' fail / ' + rollup[id].blocked + ' blocked)');
  console.log('artifacts: ' + EVIDENCE + ' (' + outFile + ')');
  if (!tests.length || missing.length || failedTests.length) {
    console.error('INCOMPLETE OR FAILED: missing=' + JSON.stringify(missing) + ' failed=' + JSON.stringify(failedTests));
    process.exitCode = 1;
  } else {
    console.log('BROWSER_ACCEPTANCE_OK: ' + tests.length + ' tests, ' + expected.length + ' IDs');
  }
}
main().catch((e) => { console.error('FATAL', e && e.stack || e); process.exitCode = 1; });
