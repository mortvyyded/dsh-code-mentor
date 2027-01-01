import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { apply } from '../index.js';
import {
  FRAGMENTS_SCOPE,
  MODEL_PREFERENCES_FILE,
  clearScopePreference,
  loadModelCatalog,
  normalizeCatalog,
  normalizeSelection,
  preferenceFilePath,
  projectScopeKey,
  readPreferences,
  resolveEffective,
  saveScopePreference,
  unavailableEffective,
  validateModelSelection,
} from '../lib/model-settings.js';

const CATALOG = {
  default: { provider: 'deepseek-official', model: 'deepseek-flash' },
  routableProviders: ['deepseek-official', 'openrouter'],
  groups: [
    {
      id: 'deepseek-official',
      name: 'DeepSeek Official',
      models: [
        {
          id: 'deepseek-flash',
          name: 'DeepSeek Flash',
          reasoning: {
            efforts: [
              { id: 'low', name: 'Low' },
              { id: 'high', name: 'High', description: 'More thinking' },
            ],
            defaultEffort: 'high',
          },
        },
        { id: 'deepseek-chat', name: 'DeepSeek Chat' },
      ],
    },
    {
      id: 'openrouter',
      name: 'OpenRouter',
      models: [{ id: 'other/model', name: 'Other Model', reasoning: { efforts: [{ id: 'medium', name: 'Medium' }] } }],
    },
  ],
  failures: [{ id: 'broken', name: 'Broken', message: 'raw provider endpoint https://internal.invalid?key=secret' }],
};

function requestStream(body) {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() {
      yield Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8');
    },
  };
}

function responseMock() {
  return {
    status: 0,
    headers: {},
    chunks: [],
    listeners: {},
    writeHead(status, headers) { this.status = status; this.headers = headers; },
    write(chunk) { this.chunks.push(String(chunk)); return true; },
    end(chunk = '') { if (chunk) this.chunks.push(String(chunk)); },
    on(name, fn) { this.listeners[name] = fn; },
    off() {},
  };
}

function json(response) {
  return JSON.parse(response.chunks.join(''));
}

function fakeServices() {
  const calls = [];
  const stream = {
    async *stream(options) {
      calls.push(options);
      yield { type: 'text-delta', index: 0, text: 'answer' };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
    async resolveModelInfo(provider, model) {
      return { context: { contextWindow: 128000 } };
    },
  };
  return {
    calls,
    services: {
      llm: stream,
      agentDefaultModel: {
        currentSelection: () => ({ provider: 'deepseek-official', model: 'deepseek-flash' }),
      },
      modelController: { catalog: async () => CATALOG },
    },
  };
}

async function mount(services, workspacePath) {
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
  apply({
    inject(deps, callback) {
      assert.deepEqual(deps, ['webServer']);
      callback(sctx);
    },
  }, { workspacePath });
  return {
    route: name => routes.find(route => route.path === `/api/code-mentor/${name}`),
    dispose: () => disposers.splice(0).forEach(fn => fn()),
  };
}

async function withTemp(fn) {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-model-'));
  try {
    await fn(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function getRoute(route, url) {
  const response = responseMock();
  return Promise.resolve(route.handler({ method: 'GET', url, headers: { 'accept-language': 'ru' } }, response))
    .then(() => response);
}

function postRoute(route, body, headers = {}) {
  const response = responseMock();
    return Promise.resolve(route.handler({
      ...requestStream(body),
      headers: { 'content-type': 'application/json', 'accept-language': 'ru', ...headers },
    }, response)).then(() => response);
}

test('normalizeSelection and validateModelSelection keep only bounded fields', () => {
  assert.equal(normalizeSelection(null), null);
  // Local-path safety is deliberately strict: markup and path-shaped model
  // identifiers are not stored in preferences or provenance.
  assert.equal(normalizeSelection({ provider: 'p', model: 'm<script>', reasoningEffort: 'bad\n' }), null);
  assert.equal(normalizeSelection({ provider: 'p', model: 'm', reasoningEffort: 'bad\n' }).reasoningEffort, 'bad');
  assert.equal(normalizeSelection({ provider: 'p', model: 'm', reasoningEffort: 'ba\nd' }).reasoningEffort, undefined);
  assert.equal(normalizeSelection({ provider: 'p', model: 'bad\u0001x' }), null);
  assert.deepEqual(normalizeSelection({ provider: ' p ', model: ' m ', reasoningEffort: ' high ', extra: 1 }), {
    provider: 'p', model: 'm', reasoningEffort: 'high',
  });
  assert.deepEqual(validateModelSelection(undefined), { ok: true, selection: { mode: 'inherit' } });
  assert.deepEqual(validateModelSelection({ mode: 'saved' }), { ok: true, selection: { mode: 'saved' } });
  assert.deepEqual(validateModelSelection({ mode: 'once', provider: 'p', model: 'm', reasoningEffort: '' }), {
    ok: true, selection: { mode: 'once', provider: 'p', model: 'm', reasoningEffort: null },
  });
  assert.equal(validateModelSelection({ mode: 'once', provider: 'p' }).ok, false);
  assert.equal(validateModelSelection({ mode: 'once', provider: 'p', model: 'm', reasoningEffort: 'a\nb' }).ok, false);
  assert.equal(validateModelSelection({ mode: 'default' }).ok, false);
});

test('normalizeCatalog drops provider error text and invalid entries', () => {
  const catalog = normalizeCatalog({
    default: { provider: 'p', model: 'm' },
    routableProviders: ['p', '', null],
    groups: [
      { id: 'p', name: 'Provider', models: [{ id: 'm', name: 'Model' }, { id: 'm', name: 'Dup' }, { id: '' }] },
      { id: 'p', name: 'Dup', models: [{ id: 'x', name: 'X' }] },
      { id: 'empty', name: 'Empty', models: [] },
    ],
    failures: [{ id: 'f', name: 'F', message: 'secret raw text' }, { id: 'f', name: 'Dup' }],
  });
  assert.equal(catalog.available, true);
  assert.deepEqual(catalog.providers.map(provider => provider.id), ['p']);
  assert.deepEqual(catalog.providers[0].models.map(model => model.id), ['m']);
  assert.deepEqual(catalog.failures, [{ id: 'f', name: 'F' }]);
  assert.deepEqual(catalog.routableProviders, ['p']);
  assert.deepEqual(catalog.default, { provider: 'p', model: 'm' });
});

test('resolveEffective resolves explicit, default, unsupported and unavailable selections', () => {
  const catalog = normalizeCatalog(CATALOG);
  const dsh = { provider: 'deepseek-official', model: 'deepseek-flash' };

  const inherited = resolveEffective({ dsh, catalog, request: { mode: 'inherit' } });
  assert.equal(inherited.ok, true);
  assert.equal(inherited.effective.source, 'dsh');
  assert.equal(inherited.effective.reasoningEffort, null);
  assert.equal(inherited.effective.reasoningEffortName, 'High');
  assert.equal(inherited.effective.reasoningEffortSource, 'provider-default');
  assert.deepEqual(inherited.llmSelection, dsh);

  const explicit = resolveEffective({
    dsh, catalog, request: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'low' },
  });
  assert.equal(explicit.ok, true);
  assert.equal(explicit.effective.source, 'once');
  assert.equal(explicit.effective.reasoningEffort, 'low');
  assert.equal(explicit.effective.reasoningEffortName, 'Low');
  assert.equal(explicit.effective.reasoningEffortSource, 'explicit');
  assert.equal(explicit.llmSelection.reasoningEffort, 'low');

  const unsupported = resolveEffective({
    dsh, catalog, request: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-chat' },
  });
  assert.equal(unsupported.ok, true);
  assert.equal(unsupported.effective.reasoningEffortSource, 'unsupported');
  assert.equal(unsupported.effective.reasoningEffort, null);

  assert.equal(resolveEffective({
    dsh, catalog, request: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-chat', reasoningEffort: 'high' },
  }).error, 'selection-effort-unsupported');
  assert.equal(resolveEffective({
    dsh, catalog, request: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'max' },
  }).error, 'selection-effort-unavailable');
  assert.equal(resolveEffective({
    dsh, catalog, request: { mode: 'once', provider: 'someone', model: 'm' },
  }).error, 'selection-provider-unavailable');
  assert.equal(resolveEffective({
    dsh, catalog, request: { mode: 'saved' },
  }).error, 'selection-preference-missing');
  assert.equal(resolveEffective({
    dsh: null, catalog, request: { mode: 'inherit' },
  }).error, 'model-unavailable');

  const unavailableCatalog = { ...catalog, available: false };
  const inheritOnly = resolveEffective({ dsh, catalog: unavailableCatalog, request: { mode: 'inherit' } });
  assert.equal(inheritOnly.ok, true);
  assert.equal(inheritOnly.effective.reasoningEffortSource, 'unknown');
  assert.equal(resolveEffective({
    dsh, catalog: unavailableCatalog, request: { mode: 'once', provider: 'p', model: 'm' },
  }).error, 'selection-catalog-unavailable');

  const gone = resolveEffective({
    dsh, catalog, saved: { provider: 'gone', model: 'model', reasoningEffort: 'high' }, request: { mode: 'saved' },
  });
  assert.equal(gone.ok, false);
  assert.equal(gone.error, 'selection-provider-unavailable');
  const view = unavailableEffective({
    saved: { provider: 'gone', model: 'model', reasoningEffort: 'high' },
    catalog,
    error: gone.error,
  });
  assert.equal(view.status, 'unavailable');
  assert.equal(view.providerName, 'gone');
  assert.equal(view.modelName, 'model');
  assert.equal(view.reasoningEffortName, 'high');
  assert.equal(view.issue, 'selection-provider-unavailable');
});

test('loadModelCatalog uses the controller, falls back to llm and reports failure as data', async () => {
  const controller = await loadModelCatalog({
    modelController: { catalog: async () => CATALOG },
    defaultSelection: { provider: 'deepseek-official', model: 'deepseek-flash' },
  });
  assert.equal(controller.available, true);
  assert.equal(controller.source, 'controller');
  assert.equal(controller.providers.length, 2);
  assert.equal(controller.failures[0].message, undefined);

  const llm = {
    listProviders: () => [{ id: 'p', name: 'Provider' }],
    listModels: async () => [{ id: 'm', name: 'Model' }],
    resolveModelInfo: async () => ({ reasoning: { efforts: [{ id: 'low', name: 'Low' }], defaultEffort: 'low' } }),
  };
  const fallback = await loadModelCatalog({ llm, defaultSelection: { provider: 'p', model: 'm' } });
  assert.equal(fallback.available, true);
  assert.equal(fallback.source, 'llm');
  assert.equal(fallback.providers[0].models[0].reasoning.defaultEffort, 'low');

  const failed = await loadModelCatalog({
    modelController: { catalog: async () => { throw new Error('secret raw failure'); } },
    llm: { listProviders: () => { throw new Error('raw'); } },
  });
  assert.equal(failed.available, false);
  assert.equal(failed.error, 'catalog-unavailable');
  assert.deepEqual(failed.providers, []);
});

test('preferences are per scope, atomic and store no paths', async () => {
  await withTemp(async root => {
    const one = await mkdir(path.join(root, 'one'), { recursive: true });
    const two = await mkdir(path.join(root, 'two'), { recursive: true });
    void one; void two;
    const scopeOne = projectScopeKey(path.join(root, 'one'));
    const scopeTwo = projectScopeKey(path.join(root, 'two'));
    assert.match(scopeOne, /^project:[0-9a-f]{64}$/);
    assert.equal(projectScopeKey(`${path.join(root, 'one')}${path.sep}`), scopeOne);

    await saveScopePreference(root, scopeOne, { provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'high' });
    await saveScopePreference(root, scopeTwo, { provider: 'openrouter', model: 'other/model' });
    await saveScopePreference(root, FRAGMENTS_SCOPE, { provider: 'deepseek-official', model: 'deepseek-chat' });
    const stored = await readPreferences(root);
    assert.equal(stored.version, 1);
    assert.equal(Object.keys(stored.scopes).length, 3);
    assert.equal(stored.scopes[scopeOne].reasoningEffort, 'high');
    assert.equal(stored.scopes[scopeTwo].reasoningEffort, null);

    const raw = await readFile(preferenceFilePath(root), 'utf8');
    assert.equal(raw.includes('one'), false);
    assert.equal(raw.includes('two'), false);
    assert.equal(JSON.parse(raw).scopes[scopeOne].provider, 'deepseek-official');

    await clearScopePreference(root, scopeOne);
    const after = await readPreferences(root);
    assert.equal(after.scopes[scopeOne], undefined);
    assert.equal(after.scopes[scopeTwo].model, 'other/model');
    assert.equal(after.scopes[FRAGMENTS_SCOPE].model, 'deepseek-chat');

    await writeFile(preferenceFilePath(root), '{"version":1,"scopes":{"project:bad":{"provider":"p","model":"m"}}}', 'utf8');
    assert.deepEqual((await readPreferences(root)).scopes, {});
    await writeFile(preferenceFilePath(root), '{broken', 'utf8');
    assert.deepEqual((await readPreferences(root)).scopes, {});
  });
});

test('model-settings route reads, saves, validates and clears preferences', async () => {
  await withTemp(async root => {
    const { services } = fakeServices();
    const mounted = await mount(services, root);
    try {
      const route = mounted.route('model-settings');
      const initial = await getRoute(route, '/api/code-mentor/model-settings');
      assert.equal(initial.status, 200);
      const initialJson = json(initial);
      assert.equal(initialJson.scopeKind, 'fragments');
      assert.equal(initialJson.catalog.available, true);
      assert.equal(initialJson.catalog.providers.length, 2);
      assert.equal(initialJson.preference, null);
      assert.equal(initialJson.effective.status, 'ready');
      assert.equal(initialJson.effective.source, 'dsh');
      assert.equal(initialJson.effective.provider, 'deepseek-official');
      assert.equal(initialJson.effective.modelName, 'DeepSeek Flash');
      assert.equal(initialJson.effective.reasoningEffortSource, 'provider-default');
      assert.equal(initialJson.effective.reasoningEffortName, 'High');
      assert.equal(initialJson.dsh.available, true);

      const saved = await postRoute(route, {
        action: 'save',
        selection: { mode: 'once', provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium' },
      });
      assert.equal(saved.status, 200);
      const savedJson = json(saved);
      assert.equal(savedJson.preference.provider, 'openrouter');
      assert.equal(savedJson.preference.model, 'other/model');
      assert.equal(savedJson.preference.reasoningEffort, 'medium');
      assert.equal(savedJson.effective.source, 'saved');
      assert.equal(savedJson.effective.providerName, 'OpenRouter');
      assert.equal(savedJson.effective.modelName, 'Other Model');
      assert.equal(savedJson.effective.reasoningEffort, 'medium');
      assert.equal(savedJson.effective.reasoningEffortName, 'Medium');
      assert.equal(savedJson.effective.reasoningEffortSource, 'explicit');

      const reloaded = await getRoute(route, '/api/code-mentor/model-settings');
      assert.equal(json(reloaded).preference.model, 'other/model');
      assert.equal(json(reloaded).effective.source, 'saved');

      const missingModel = await postRoute(route, {
        action: 'save',
        selection: { mode: 'once', provider: 'openrouter', model: 'missing' },
      });
      assert.equal(missingModel.status, 409);
      assert.equal(json(missingModel).error, 'selection-model-unavailable');
      assert.equal(json(missingModel).message.length > 0, true);

      const badEffort = await postRoute(route, {
        action: 'save',
        selection: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-chat', reasoningEffort: 'high' },
      });
      assert.equal(badEffort.status, 409);
      assert.equal(json(badEffort).error, 'selection-effort-unsupported');

      const notOnce = await postRoute(route, {
        action: 'save',
        selection: { mode: 'inherit' },
      });
      assert.equal(notOnce.status, 400);
      assert.equal(json(notOnce).error, 'invalid-model-selection');

      const badAction = await postRoute(route, { action: 'reset' });
      assert.equal(badAction.status, 400);
      assert.equal(json(badAction).error, 'invalid-model-settings');

      const badType = await postRoute(route, { action: 'save' }, { 'content-type': 'text/plain' });
      assert.equal(badType.status, 415);

      const cleared = await postRoute(route, { action: 'clear' });
      assert.equal(cleared.status, 200);
      assert.equal(json(cleared).cleared, true);
      assert.equal(json(cleared).preference, null);
      assert.equal(json(cleared).effective.source, 'dsh');

      const wrongMethod = responseMock();
      await route.handler({ method: 'DELETE', url: '/api/code-mentor/model-settings', headers: {} }, wrongMethod);
      assert.equal(wrongMethod.status, 405);
      assert.equal(wrongMethod.headers.allow, 'GET, POST');
    } finally {
      mounted.dispose();
    }
  });
});

test('project scopes keep independent model choices and never expose the path in storage', async () => {
  await withTemp(async root => {
    const workspace = path.join(root, 'workspace');
    const projectA = path.join(root, 'project-alpha');
    const projectB = path.join(root, 'project-beta');
    await mkdir(workspace, { recursive: true });
    await mkdir(projectA, { recursive: true });
    await mkdir(projectB, { recursive: true });
    const { services } = fakeServices();
    const mounted = await mount(services, workspace);
    try {
      const route = mounted.route('model-settings');
      const saveA = await postRoute(route, {
        action: 'save',
        projectPath: projectA,
        selection: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'low' },
      });
      assert.equal(saveA.status, 200);
      assert.equal(json(saveA).scopeKind, 'project');
      assert.equal(json(saveA).effective.model, 'deepseek-flash');

      const saveB = await postRoute(route, {
        action: 'save',
        projectPath: projectB,
        selection: { mode: 'once', provider: 'openrouter', model: 'other/model' },
      });
      assert.equal(saveB.status, 200);

      const readA = json(await getRoute(route, `/api/code-mentor/model-settings?projectPath=${encodeURIComponent(projectA)}`));
      const readB = json(await getRoute(route, `/api/code-mentor/model-settings?projectPath=${encodeURIComponent(projectB)}`));
      const readFragments = json(await getRoute(route, '/api/code-mentor/model-settings'));
      assert.equal(readA.preference.provider, 'deepseek-official');
      assert.equal(readB.preference.provider, 'openrouter');
      assert.equal(readFragments.preference, null);
      assert.equal(readFragments.effective.source, 'dsh');

      const raw = await readFile(preferenceFilePath(workspace), 'utf8');
      assert.equal(raw.includes('project-alpha'), false);
      assert.equal(raw.includes('project-beta'), false);
      assert.equal(raw.includes('alpha'), false);
      assert.equal(Object.keys(JSON.parse(raw).scopes).length, 2);

      const missing = await getRoute(route, `/api/code-mentor/model-settings?projectPath=${encodeURIComponent(path.join(root, 'missing'))}`);
      assert.equal(missing.status, 404);
      assert.equal(json(missing).error, 'project-not-found');

      const clearedA = await postRoute(route, { action: 'clear', projectPath: projectA });
      assert.equal(clearedA.status, 200);
      const readBB = json(await getRoute(route, `/api/code-mentor/model-settings?projectPath=${encodeURIComponent(projectB)}`));
      assert.equal(readBB.preference.provider, 'openrouter');
    } finally {
      mounted.dispose();
    }
  });
});

test('saved and one-time selections drive AI checks with the chosen model and effort', async () => {
  await withTemp(async root => {
    const { services, calls } = fakeServices();
    const mounted = await mount(services, root);
    try {
      const settingsRoute = mounted.route('model-settings');
      const aiRoute = mounted.route('ai');
      const saved = await postRoute(settingsRoute, {
        action: 'save',
        selection: { mode: 'once', provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium' },
      });
      assert.equal(saved.status, 200);

      const savedResponse = await postRoute(aiRoute, {
        action: 'fix', code: 'print(1)', modelSelection: { mode: 'saved' },
      });
      assert.equal(savedResponse.status, 200);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].provider, 'openrouter');
      assert.equal(calls[0].model, 'other/model');
      assert.equal(calls[0].reasoningEffort, 'medium');
      const savedEvents = savedResponse.chunks.join('').split('\n\n')
        .filter(block => block.trim().startsWith('data: '))
        .map(block => JSON.parse(block.trim().slice(6)));
      assert.equal(savedEvents[0].type, 'start');
      assert.equal(savedEvents[0].model.source, 'saved');
      assert.equal(savedEvents[0].model.providerName, 'OpenRouter');
      assert.equal(savedEvents[0].model.modelName, 'Other Model');
      assert.equal(savedEvents[0].model.reasoningEffortName, 'Medium');

      const onceResponse = await postRoute(aiRoute, {
        action: 'explain',
        code: 'print(2)',
        modelSelection: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-chat' },
      });
      assert.equal(onceResponse.status, 200);
      assert.equal(calls.length, 2);
      assert.equal(calls[1].provider, 'deepseek-official');
      assert.equal(calls[1].model, 'deepseek-chat');
      assert.equal(calls[1].reasoningEffort, undefined);

      const inheritResponse = await postRoute(aiRoute, {
        action: 'explain', code: 'print(3)', modelSelection: { mode: 'inherit' },
      });
      assert.equal(inheritResponse.status, 200);
      assert.equal(calls[2].provider, 'deepseek-official');
      assert.equal(calls[2].model, 'deepseek-flash');
      assert.equal(calls[2].reasoningEffort, undefined);

      const rejected = await postRoute(aiRoute, {
        action: 'explain',
        code: 'print(4)',
        modelSelection: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'max' },
      });
      assert.equal(rejected.status, 409);
      assert.equal(json(rejected).error, 'selection-effort-unavailable');
      assert.equal(rejected.headers['content-type'], 'application/json; charset=utf-8');
      assert.equal(calls.length, 3);

      const missingSaved = await postRoute(aiRoute, {
        action: 'explain', code: 'print(5)', modelSelection: { mode: 'saved' },
      });
      assert.equal(missingSaved.status, 200);
      assert.equal(calls[3].provider, 'openrouter');
      assert.equal(calls[3].model, 'other/model');
    } finally {
      mounted.dispose();
    }
  });
});

test('model-settings GET reports unavailable saved model instead of silently inheriting', async () => {
  await withTemp(async root => {
    const { services } = fakeServices();
    const mounted = await mount(services, root);
    try {
      const route = mounted.route('model-settings');
      await postRoute(route, {
        action: 'save',
        selection: { mode: 'once', provider: 'openrouter', model: 'other/model' },
      });
      services.modelController.catalog = async () => ({
        ...CATALOG,
        groups: [{ id: 'deepseek-official', name: 'DeepSeek Official', models: [{ id: 'deepseek-flash', name: 'DeepSeek Flash' }] }],
      });
      const response = await getRoute(route, '/api/code-mentor/model-settings');
      assert.equal(response.status, 200);
      const body = json(response);
      assert.equal(body.preference.provider, 'openrouter');
      assert.equal(body.preference.model, 'other/model');
      assert.equal(body.effective.status, 'unavailable');
      assert.equal(body.effective.source, 'saved');
      assert.equal(body.effective.providerName, 'openrouter');
      assert.equal(body.effective.modelName, 'other/model');
      assert.equal(body.effective.issue, 'selection-provider-unavailable');

      const auditCheck = await postRoute(route, {
        action: 'save',
        selection: { mode: 'once', provider: 'openrouter', model: 'other/model' },
      });
      assert.equal(auditCheck.status, 409);
      assert.equal(json(auditCheck).error, 'selection-provider-unavailable');

      const modelSettingsFile = preferenceFilePath(root);
      const stored = await readFile(modelSettingsFile, 'utf8');
      assert.equal(stored.includes(MODEL_PREFERENCES_FILE), false);
    } finally {
      mounted.dispose();
    }
  });
});

test('stale inherited and saved model expectations are rejected before calling the model', async () => {
  await withTemp(async root => {
    const { services, calls } = fakeServices();
    const mounted = await mount(services, root);
    try {
      const settingsRoute = mounted.route('model-settings');
      const aiRoute = mounted.route('ai');
      const saved = await postRoute(settingsRoute, {
        action: 'save',
        selection: { mode: 'once', provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium' },
      });
      assert.equal(saved.status, 200);

      const staleSaved = await postRoute(aiRoute, {
        action: 'fix',
        code: 'print(1)',
        modelSelection: {
          mode: 'saved', provider: 'deepseek-official', model: 'deepseek-flash',
        },
      });
      assert.equal(staleSaved.status, 409);
      assert.equal(json(staleSaved).error, 'model-selection-changed');
      assert.equal(calls.length, 0);

      services.agentDefaultModel.currentSelection = () => ({
        provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium',
      });
      const staleInherit = await postRoute(aiRoute, {
        action: 'fix',
        code: 'print(2)',
        modelSelection: {
          mode: 'inherit', provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: null,
        },
      });
      assert.equal(staleInherit.status, 409);
      assert.equal(json(staleInherit).error, 'model-selection-changed');
      assert.equal(calls.length, 0);

      const staleEffort = await postRoute(aiRoute, {
        action: 'fix',
        code: 'print(3)',
        modelSelection: {
          mode: 'inherit', provider: 'openrouter', model: 'other/model', reasoningEffort: 'high',
        },
      });
      assert.equal(staleEffort.status, 409);
      assert.equal(json(staleEffort).error, 'model-selection-changed');
      assert.equal(calls.length, 0);

      const matchingSaved = await postRoute(aiRoute, {
        action: 'fix',
        code: 'print(4)',
        modelSelection: {
          mode: 'saved', provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium',
        },
      });
      assert.equal(matchingSaved.status, 200);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].provider, 'openrouter');
      assert.equal(calls[0].model, 'other/model');
      assert.equal(calls[0].reasoningEffort, 'medium');

      const matchingInherit = await postRoute(aiRoute, {
        action: 'fix',
        code: 'print(5)',
        modelSelection: {
          mode: 'inherit', provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium',
        },
      });
      // Once a project preference exists, an inherited selection prepared
      // before it was saved is stale even when the DSH default happens to match.
      assert.equal(matchingInherit.status, 409);
      assert.equal(json(matchingInherit).error, 'model-selection-changed');
      assert.equal(calls.length, 1);
    } finally {
      mounted.dispose();
    }
  });
});

test('model-settings GET reports broken preferences instead of returning an empty profile', async () => {
  await withTemp(async root => {
    const { services } = fakeServices();
    const mounted = await mount(services, root);
    try {
      await mkdir(path.dirname(preferenceFilePath(root)), { recursive: true });
      await writeFile(preferenceFilePath(root), '{broken', 'utf8');
      const response = await getRoute(mounted.route('model-settings'), '/api/code-mentor/model-settings');
      assert.equal(response.status, 503);
      assert.equal(json(response).error, 'model-settings-unavailable');
    } finally {
      mounted.dispose();
    }
  });
});

test('invalid preference entries are isolated to one scope and can be reset', async () => {
  await withTemp(async root => {
    const projectA = path.join(root, 'project-alpha');
    const projectB = path.join(root, 'project-beta');
    await mkdir(projectA, { recursive: true });
    await mkdir(projectB, { recursive: true });
    const { services, calls } = fakeServices();
    const mounted = await mount(services, root);
    try {
      const settingsRoute = mounted.route('model-settings');
      const aiRoute = mounted.route('ai');
      const file = preferenceFilePath(root);
      const saveA = await postRoute(settingsRoute, {
        action: 'save',
        projectPath: projectA,
        selection: { mode: 'once', provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium' },
      });
      assert.equal(saveA.status, 200);
      const saveB = await postRoute(settingsRoute, {
        action: 'save',
        projectPath: projectB,
        selection: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'low' },
      });
      assert.equal(saveB.status, 200);
      const original = JSON.parse(await readFile(file, 'utf8'));
      const keyA = Object.entries(original.scopes).find(([, value]) => value.provider === 'openrouter')[0];
      const keyB = Object.entries(original.scopes).find(([, value]) => value.provider === 'deepseek-official')[0];
      assert.ok(keyA && keyB && keyA !== keyB);
      const validA = original.scopes[keyA];
      const variants = [
        { ...validA, provider: '../escape' },
        { ...validA, model: 'C:/Users/example/model' },
        { ...validA, reasoningEffort: { bad: true } },
        { ...validA, updatedAt: 'not-a-date' },
        ['openrouter', 'other/model'],
        'broken',
        null,
      ];
      for (const variant of variants) {
        const written = JSON.stringify({ ...original, scopes: { ...original.scopes, [keyA]: variant } });
        await writeFile(file, written, 'utf8');
        const damagedA = json(await getRoute(settingsRoute,
          `/api/code-mentor/model-settings?projectPath=${encodeURIComponent(projectA)}`));
        assert.equal(damagedA.preference, null);
        assert.equal(damagedA.preferenceError, 'model-preference-invalid');
        assert.equal(damagedA.effective.status, 'unavailable');
        assert.equal(damagedA.effective.issue, 'model-preference-invalid');
        const healthyB = json(await getRoute(settingsRoute,
          `/api/code-mentor/model-settings?projectPath=${encodeURIComponent(projectB)}`));
        assert.equal(healthyB.preferenceError, null);
        assert.equal(healthyB.preference.provider, 'deepseek-official');
        assert.equal(healthyB.effective.status, 'ready');
        assert.equal(await readFile(file, 'utf8'), written, 'reading settings must not rewrite damaged entries');
      }

      await writeFile(file, JSON.stringify({
        ...original,
        scopes: { ...original.scopes, [keyA]: { ...validA, provider: '../escape' } },
      }), 'utf8');
      const repairedSave = await postRoute(settingsRoute, {
        action: 'save',
        projectPath: projectA,
        selection: { mode: 'once', provider: 'openrouter', model: 'other/model' },
      });
      assert.equal(repairedSave.status, 200);
      assert.equal(json(repairedSave).preferenceError, null);
      assert.equal(json(repairedSave).effective.status, 'ready');
      const resetA = await postRoute(settingsRoute, { action: 'clear', projectPath: projectA });
      assert.equal(resetA.status, 200);
      assert.equal(json(resetA).preference, null);
      assert.equal(json(resetA).effective.status, 'ready');
      assert.equal(json(resetA).effective.source, 'dsh');
      const afterA = JSON.parse(await readFile(file, 'utf8'));
      assert.equal(keyA in afterA.scopes, false);
      assert.equal(afterA.scopes[keyB].provider, 'deepseek-official');

      await writeFile(file, JSON.stringify({
        ...original,
        scopes: { ...original.scopes, [FRAGMENTS_SCOPE]: { provider: 'C:/Users/example/provider', model: 'x' } },
      }), 'utf8');
      const damagedFragments = json(await getRoute(settingsRoute, '/api/code-mentor/model-settings'));
      assert.equal(damagedFragments.preference, null);
      assert.equal(damagedFragments.preferenceError, 'model-preference-invalid');
      assert.equal(damagedFragments.effective.issue, 'model-preference-invalid');
      const inheritBlocked = await postRoute(aiRoute, {
        action: 'fix',
        code: 'print(1)',
        modelSelection: {
          mode: 'inherit', provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: null,
        },
      });
      assert.equal(inheritBlocked.status, 409);
      assert.equal(json(inheritBlocked).error, 'model-preference-invalid');
      assert.equal(calls.length, 0);
      const onceAllowed = await postRoute(aiRoute, {
        action: 'fix',
        code: 'print(2)',
        modelSelection: {
          mode: 'once', provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium',
        },
      });
      assert.equal(onceAllowed.status, 200);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].provider, 'openrouter');
      const projectBStill = json(await getRoute(settingsRoute,
        `/api/code-mentor/model-settings?projectPath=${encodeURIComponent(projectB)}`));
      assert.equal(projectBStill.effective.status, 'ready');
      const resetFragments = await postRoute(settingsRoute, { action: 'clear' });
      assert.equal(resetFragments.status, 200);
      assert.equal(json(resetFragments).preferenceError, null);
      assert.equal(json(resetFragments).effective.source, 'dsh');
      const finalPrefs = JSON.parse(await readFile(file, 'utf8'));
      assert.equal(FRAGMENTS_SCOPE in finalPrefs.scopes, false);
      assert.equal(finalPrefs.scopes[keyB].provider, 'deepseek-official');
    } finally {
      mounted.dispose();
    }
  });
});

test('saved preferences that disappear or change are rejected before calling the model', async () => {
  await withTemp(async root => {
    const { services, calls } = fakeServices();
    const mounted = await mount(services, root);
    try {
      const settingsRoute = mounted.route('model-settings');
      const aiRoute = mounted.route('ai');
      await postRoute(settingsRoute, {
        action: 'save',
        selection: { mode: 'once', provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium' },
      });
      await postRoute(settingsRoute, {
        action: 'save',
        selection: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'low' },
      });
      const staleSaved = await postRoute(aiRoute, {
        action: 'fix',
        code: 'print(1)',
        modelSelection: {
          mode: 'saved', provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium',
        },
      });
      assert.equal(staleSaved.status, 409);
      assert.equal(json(staleSaved).error, 'model-selection-changed');
      assert.equal(calls.length, 0);

      const cleared = await postRoute(settingsRoute, { action: 'clear' });
      assert.equal(cleared.status, 200);
      const staleAfterClear = await postRoute(aiRoute, {
        action: 'fix',
        code: 'print(2)',
        modelSelection: {
          mode: 'saved', provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'low',
        },
      });
      assert.equal(staleAfterClear.status, 409);
      assert.equal(json(staleAfterClear).error, 'model-selection-changed');
      assert.equal(calls.length, 0);

      const missingSaved = await postRoute(aiRoute, {
        action: 'fix',
        code: 'print(3)',
        modelSelection: { mode: 'saved' },
      });
      assert.equal(missingSaved.status, 409);
      assert.equal(json(missingSaved).error, 'selection-preference-missing');
      assert.equal(calls.length, 0);
    } finally {
      mounted.dispose();
    }
  });
});

test('damaged preference store structure returns 503 on every model route without rewriting or calling the model', async () => {
  await withTemp(async root => {
    const workspace = path.join(root, 'workspace');
    const projectA = path.join(root, 'project-alpha');
    const projectB = path.join(root, 'project-beta');
    await mkdir(path.join(workspace, 'progress'), { recursive: true });
    await mkdir(path.join(projectA, 'src'), { recursive: true });
    await mkdir(path.join(projectB, 'src'), { recursive: true });
    await writeFile(path.join(projectA, 'src', 'hello.py'), 'print("hi")\n', 'utf8');
    await writeFile(path.join(projectB, 'src', 'hello.py'), 'print("beta")\n', 'utf8');
    await writeFile(path.join(workspace, 'projects.md'),
      `| Проект | Путь | Что интересно |\n|---|---|---|\n| Alpha | \`${projectA}\` | тест |\n| Beta | \`${projectB}\` | тест |\n`, 'utf8');
    const { services, calls } = fakeServices();
    const mounted = await mount(services, workspace);
    try {
      const settingsRoute = mounted.route('model-settings');
      const projectFilesRoute = mounted.route('project-files');
      const aiRoute = mounted.route('ai');
      const auditRoute = mounted.route('audit');
      const file = preferenceFilePath(workspace);
      const saveA = await postRoute(settingsRoute, {
        action: 'save',
        project: 'Alpha',
        selection: { mode: 'once', provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium' },
      });
      assert.equal(saveA.status, 200);
      const saveB = await postRoute(settingsRoute, {
        action: 'save',
        project: 'Beta',
        selection: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'low' },
      });
      assert.equal(saveB.status, 200);
      const original = JSON.parse(await readFile(file, 'utf8'));
      const variants = [
        '{"version":1}',
        '{"version":1,"scope":{}}',
        '{}',
        JSON.stringify({ scopes: original.scopes }),
        JSON.stringify({ version: 2, scopes: original.scopes }),
        JSON.stringify({ version: '1', scopes: original.scopes }),
        JSON.stringify({ version: 1, scopes: [] }),
        JSON.stringify({ version: 1, scopes: null }),
        JSON.stringify({ version: 1, scopes: 'broken' }),
        '[]',
        'null',
        '{broken',
      ];

      for (const damaged of variants) {
        await writeFile(file, damaged, 'utf8');

        const settingsFragments = await getRoute(settingsRoute, '/api/code-mentor/model-settings');
        assert.equal(settingsFragments.status, 503, `GET model-settings (fragments) for ${damaged}`);
        assert.equal(json(settingsFragments).error, 'model-settings-unavailable');
        const settingsProject = await getRoute(settingsRoute,
          '/api/code-mentor/model-settings?project=Alpha');
        assert.equal(settingsProject.status, 503, `GET model-settings (project) for ${damaged}`);
        assert.equal(json(settingsProject).error, 'model-settings-unavailable');
        assert.equal(json(settingsProject).effective, undefined);

        const postSave = await postRoute(settingsRoute, {
          action: 'save',
          project: 'Alpha',
          selection: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-flash' },
        });
        assert.equal(postSave.status, 503, `POST model-settings save for ${damaged}`);
        assert.equal(json(postSave).error, 'model-preferences-unavailable');
        const postClearProject = await postRoute(settingsRoute, { action: 'clear', project: 'Alpha' });
        assert.equal(postClearProject.status, 503, `POST model-settings clear project for ${damaged}`);
        assert.equal(json(postClearProject).error, 'model-preferences-unavailable');
        const postClearFragments = await postRoute(settingsRoute, { action: 'clear' });
        assert.equal(postClearFragments.status, 503, `POST model-settings clear fragments for ${damaged}`);
        assert.equal(json(postClearFragments).error, 'model-preferences-unavailable');

        const filesLegacy = await getRoute(projectFilesRoute,
          '/api/code-mentor/project-files?project=Alpha');
        assert.equal(filesLegacy.status, 503, `GET project-files (legacy) for ${damaged}`);
        assert.equal(json(filesLegacy).error, 'model-preferences-unavailable');
        const filesSaved = await getRoute(projectFilesRoute,
          `/api/code-mentor/project-files?project=Alpha&modelSelection=${encodeURIComponent(JSON.stringify({ mode: 'saved' }))}`);
        assert.equal(filesSaved.status, 503, `GET project-files (saved) for ${damaged}`);
        assert.equal(json(filesSaved).error, 'model-preferences-unavailable');

        const aiSaved = await postRoute(aiRoute, {
          action: 'fix', code: 'print(1)', modelSelection: { mode: 'saved' },
        });
        assert.equal(aiSaved.status, 503, `POST ai (saved) for ${damaged}`);
        assert.equal(json(aiSaved).error, 'model-preferences-unavailable');
        const aiInherit = await postRoute(aiRoute, {
          action: 'fix', code: 'print(2)', modelSelection: { mode: 'inherit' },
        });
        assert.equal(aiInherit.status, 503, `POST ai (inherit) for ${damaged}`);
        assert.equal(json(aiInherit).error, 'model-preferences-unavailable');
        const aiLegacy = await postRoute(aiRoute, { action: 'fix', code: 'print(3)' });
        assert.equal(aiLegacy.status, 503, `POST ai (legacy) for ${damaged}`);
        assert.equal(json(aiLegacy).error, 'model-preferences-unavailable');

        const auditSaved = await postRoute(auditRoute, {
          project: 'Alpha',
          files: ['src/hello.py'],
          question: '',
          modelSelection: { mode: 'saved' },
        });
        assert.equal(auditSaved.status, 503, `POST audit (saved) for ${damaged}`);
        assert.equal(json(auditSaved).error, 'model-preferences-unavailable');
        const auditLegacy = await postRoute(auditRoute, {
          project: 'Alpha',
          files: ['src/hello.py'],
          question: '',
        });
        assert.equal(auditLegacy.status, 503, `POST audit (legacy) for ${damaged}`);
        assert.equal(json(auditLegacy).error, 'model-preferences-unavailable');

        assert.equal(calls.length, 0, `no model calls for damaged store ${damaged}`);
        assert.equal(await readFile(file, 'utf8'), damaged,
          `damaged store must not be rewritten for ${damaged}`);
      }

      const damaged = '{"version":1}';
      await writeFile(file, damaged, 'utf8');
      const filesOnce = await getRoute(projectFilesRoute,
        `/api/code-mentor/project-files?project=Alpha&modelSelection=${encodeURIComponent(JSON.stringify({
          mode: 'once', provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium',
        }))}`);
      assert.equal(filesOnce.status, 200);
      assert.equal(json(filesOnce).model.source, 'once');
      assert.equal(calls.length, 0);
      const aiOnce = await postRoute(aiRoute, {
        action: 'fix',
        code: 'print(4)',
        modelSelection: {
          mode: 'once', provider: 'openrouter', model: 'other/model', reasoningEffort: 'medium',
        },
      });
      assert.equal(aiOnce.status, 200);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].provider, 'openrouter');
      assert.equal(calls[0].model, 'other/model');
      const auditOnce = await postRoute(auditRoute, {
        project: 'Alpha',
        files: ['src/hello.py'],
        question: '',
        modelSelection: {
          mode: 'once', provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'low',
        },
      });
      assert.equal(auditOnce.status, 200);
      assert.equal(calls.length, 2);
      assert.equal(await readFile(file, 'utf8'), damaged,
        'one-time selections must not rewrite a damaged store');
      const stillBroken = await getRoute(settingsRoute,
        '/api/code-mentor/model-settings?project=Alpha');
      assert.equal(stillBroken.status, 503);

      await rm(file, { force: true });
      const missing = await getRoute(settingsRoute, '/api/code-mentor/model-settings');
      assert.equal(missing.status, 200);
      assert.equal(json(missing).effective.source, 'dsh');
      const missingFiles = await getRoute(projectFilesRoute,
        '/api/code-mentor/project-files?project=Alpha');
      assert.equal(missingFiles.status, 200);
      const saveAfterMissing = await postRoute(settingsRoute, {
        action: 'save',
        project: 'Alpha',
        selection: { mode: 'once', provider: 'deepseek-official', model: 'deepseek-flash' },
      });
      assert.equal(saveAfterMissing.status, 200);
      const restored = JSON.parse(await readFile(file, 'utf8'));
      assert.equal(restored.version, 1);
      assert.equal(Object.values(restored.scopes)[0].provider, 'deepseek-official');
    } finally {
      mounted.dispose();
    }
  });
});
