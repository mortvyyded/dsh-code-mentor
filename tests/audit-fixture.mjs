import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { apply } from '../index.js';

function mount(workspacePath, services = {}, extraConfig = {}) {
  const routes = [];
  const webServer = {
    register(route) { routes.push(route); return () => {}; },
  };
  const sctx = {
    get: name => (name === 'webServer' ? webServer : services[name]),
    effect(fn) { return fn(); },
  };
  apply({ inject: (_deps, callback) => callback(sctx) }, { workspacePath, ...extraConfig });
  return routes;
}

async function callJson(route, method, url, payload) {
  let status = 0;
  let raw = '';
  const response = {
    writableEnded: false,
    writeHead(next) { status = next; },
    end(chunk = '') { raw += chunk; this.writableEnded = true; },
  };
  const body = payload === undefined ? null : Buffer.from(JSON.stringify(payload));
  const request = {
    method,
    url,
    headers: payload === undefined ? {} : { 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { if (body) yield body; },
  };
  await route.handler(request, response);
  return { status, json: raw ? JSON.parse(raw) : null };
}

async function callSse(route, payload) {
  let status = 0;
  const events = [];
  let raw = '';
  const response = {
    writableEnded: false,
    writeHead(next) { status = next; },
    write(chunk) { raw += chunk; },
    end(chunk = '') { raw += chunk; this.writableEnded = true; },
    on() {},
    off() {},
  };
  const body = Buffer.from(JSON.stringify(payload));
  const request = {
    method: 'POST',
    url: '/api/code-mentor/audit',
    headers: { 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield body; },
  };
  await route.handler(request, response);
  for (const line of raw.split('\n')) {
    if (!line.startsWith('data:')) continue;
    events.push(JSON.parse(line.slice(5).trim()));
  }
  return { status, events, raw };
}

async function withProject(fn) {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-audit-route-'));
  try {
    const workspace = path.join(root, 'workspace');
    const project = path.join(root, 'demo');
    await mkdir(path.join(workspace, 'progress'), { recursive: true });
    await mkdir(path.join(project, 'src'), { recursive: true });
    await writeFile(path.join(project, 'src', 'hello.py'), 'print("hi")\n', 'utf8');
    await writeFile(path.join(workspace, 'projects.md'),
      `| Проект | Путь | Что интересно |\n|---|---|---|\n| Demo | \`${project}\` | тест |\n`, 'utf8');
    await fn({ workspace, project });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function withBigProject(fn) {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-audit-retry-'));
  try {
    const workspace = path.join(root, 'workspace');
    const project = path.join(root, 'demo');
    await mkdir(path.join(workspace, 'progress'), { recursive: true });
    await mkdir(path.join(project, 'src'), { recursive: true });
    const source = 'rum=1\n'.repeat(3000);
    await writeFile(path.join(project, 'src', 'a.py'), source, 'utf8');
    await writeFile(path.join(project, 'src', 'b.py'), source, 'utf8');
    await writeFile(path.join(workspace, 'projects.md'),
      `| Проект | Путь | Что интересно |\n|---|---|---|\n| Demo | \`${project}\` | тест |\n`, 'utf8');
    await fn({ workspace, project, root });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function promptText(options) {
  const content = options.messages && options.messages[0] && options.messages[0].content;
  if (Array.isArray(content)) return content.map(part => part && part.text ? part.text : '').join('');
  return String(content || '');
}

function candidateBlock(candidates) {
  return `<!-- code-mentor-candidates:start -->\n${JSON.stringify({ candidates })}\n<!-- code-mentor-candidates:end -->`;
}

function reviewBlock(reviews) {
  return `<!-- code-mentor-review:start -->\n${JSON.stringify({ reviews })}\n<!-- code-mentor-review:end -->`;
}

export { mount, callJson, callSse, withProject, withBigProject, promptText, candidateBlock, reviewBlock };
