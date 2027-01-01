import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { apply } from '../index.js';

const ROWS = [
  { ts: '2026-12-20T10:00:00+03:00', project: 'mailhub', kind: 'lesson', topic: 'IMAP', mentor: 8, mentor_by: 'user', learner: 6, review_next: '2026-12-22' },
  { ts: '2026-12-24T10:00:00+03:00', project: 'dsh-memory', kind: 'review', topic: 'Память', mentor: 7, mentor_by: 'self', learner: 8, unclear: 'зачем нужен heap snapshot' },
];

function mount(workspacePath, services = {}) {
  const routes = [];
  const disposers = [];
  const webServer = {
    register(route) {
      routes.push(route);
      return () => {
        const index = routes.indexOf(route);
        if (index >= 0) routes.splice(index, 1);
      };
    },
  };
  const sctx = {
    get: name => (name === 'webServer' ? webServer : services[name]),
    effect(fn) {
      const dispose = fn();
      if (typeof dispose === 'function') disposers.push(dispose);
      return dispose;
    },
  };
  const ctx = {
    inject(deps, callback) {
      assert.deepEqual(deps, ['webServer']);
      callback(sctx);
    },
  };
  apply(ctx, { workspacePath });
  return { routes, dispose: () => disposers.splice(0).forEach(fn => fn()) };
}

async function call(route, method = 'GET', url = '/api/code-mentor/summary') {
  let status = 0;
  let headers = {};
  let body = '';
  const response = {
    writeHead(nextStatus, nextHeaders) { status = nextStatus; headers = nextHeaders; },
    end(chunk = '') { body += chunk; },
  };
  await route.handler({ method, url }, response);
  return { status, headers, json: body ? JSON.parse(body) : null };
}

async function withWorkspace(rows, fn) {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-route-'));
  try {
    await mkdir(path.join(root, 'progress'), { recursive: true });
    if (rows !== null) {
      await writeFile(path.join(root, 'progress', 'scores.jsonl'), rows.map(row => JSON.stringify(row)).join('\n') + '\n', 'utf8');
    }
    await fn(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('registers summary, AI, audit and history routes with required auth', async () => {
  await withWorkspace([], async root => {
    const { routes, dispose } = mount(root);
    assert.equal(routes.length, 12);
    assert.deepEqual(routes.map(route => route.path), [
      '/api/code-mentor/summary',
      '/api/code-mentor/model-settings',
      '/api/code-mentor/ai',
      '/api/code-mentor/projects',
      '/api/code-mentor/project-files',
      '/api/code-mentor/audit',
      '/api/code-mentor/audits',
      '/api/code-mentor/audit-file',
      '/api/code-mentor/audit-rate',
      '/api/code-mentor/audit-delete',
      '/api/code-mentor/rebuild-dashboard',
      '/api/code-mentor/retry-cleanup',
    ]);
    for (const route of routes) {
      assert.equal(route.kind, 'exact');
      assert.equal(route.auth, 'required');
    }
    dispose();
    assert.equal(routes.length, 0);
  });
});

test('GET returns the summary and the configured workspace path', async () => {
  await withWorkspace(ROWS, async root => {
    const { routes, dispose } = mount(root);
    try {
      const result = await call(routes[0]);
      assert.equal(result.status, 200);
      assert.equal(result.headers['cache-control'], 'no-store');
      assert.equal(result.json.workspacePath, root);
      assert.equal(result.json.hasData, true);
      assert.equal(result.json.sessions, 2);
      assert.deepEqual(result.json.projects, ['dsh-memory', 'mailhub']);
      assert.equal(result.json.next.reason, 'limitations');
    } finally {
      dispose();
    }
  });
});

test('GET applies the project filter from the query string', async () => {
  await withWorkspace(ROWS, async root => {
    const { routes, dispose } = mount(root);
    try {
      const result = await call(routes[0], 'GET', '/api/code-mentor/summary?project=mailhub');
      assert.equal(result.status, 200);
      assert.equal(result.json.sessions, 1);
      assert.equal(result.json.recent[0].project, 'mailhub');
      assert.deepEqual(result.json.projects, ['dsh-memory', 'mailhub']);
    } finally {
      dispose();
    }
  });
});

test('a missing scores file is an empty summary, not an error', async () => {
  await withWorkspace(null, async root => {
    const { routes, dispose } = mount(root);
    try {
      const result = await call(routes[0]);
      assert.equal(result.status, 200);
      assert.equal(result.json.hasData, false);
      assert.equal(result.json.sessions, 0);
      assert.equal(result.json.next, null);
    } finally {
      dispose();
    }
  });
});

test('non-GET methods are rejected with 405 and Allow: GET', async () => {
  await withWorkspace([], async root => {
    const { routes, dispose } = mount(root);
    try {
      const result = await call(routes[0], 'POST');
      assert.equal(result.status, 405);
      assert.equal(result.headers.allow, 'GET');
      assert.deepEqual(result.json, { error: 'method-not-allowed' });
    } finally {
      dispose();
    }
  });
});

test('an unusable workspace is reported as 500 without leaking the error', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-route-'));
  try {
    // progress/scores.jsonl is a directory, so readFile fails with EISDIR.
    await mkdir(path.join(root, 'progress', 'scores.jsonl'), { recursive: true });
    const { routes, dispose } = mount(root);
    try {
      const result = await call(routes[0]);
      assert.equal(result.status, 500);
      assert.deepEqual(result.json, {
        error: 'summary-unavailable',
        message: 'Не удалось прочитать данные Code Mentor.',
      });
    } finally {
      dispose();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
