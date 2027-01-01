import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  aiErrorCode,
  aiErrorInfo,
  buildSystemPrompt,
  buildUserMessage,
  friendlyAiError,
  validateAiRequest,
} from '../lib/ai.js';
import { apply } from '../index.js';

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
    ended: false,
    writableEnded: false,
    listeners: {},
    writeHead(status, headers) {
      this.status = status;
      this.headers = headers;
    },
    write(chunk) {
      this.chunks.push(String(chunk));
      return true;
    },
    end(chunk = '') {
      if (chunk) this.chunks.push(String(chunk));
      this.ended = true;
      this.writableEnded = true;
    },
    on(name, fn) {
      this.listeners[name] = fn;
    },
    off(name) {
      delete this.listeners[name];
    },
  };
}

function eventsOf(response) {
  return response.chunks
    .join('')
    .split('\n\n')
    .map(block => block.trim())
    .filter(block => block.startsWith('data: '))
    .map(block => JSON.parse(block.slice(6)));
}

function mount(services) {
  const routes = [];
  const disposers = [];
  const workspacePath = mkdtempSync(path.join(tmpdir(), 'code-mentor-ai-test-'));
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
    aiRoute: routes.find(route => route.path === '/api/code-mentor/ai'),
    dispose: () => {
      disposers.splice(0).forEach(fn => fn());
      rmSync(workspacePath, { recursive: true, force: true });
    },
  };
}

function fakeLlms(responseText, events = null) {
  const calls = [];
  const llm = {
    async *stream(options) {
      calls.push(options);
      if (events) {
        for (const event of events) yield event;
        return;
      }
      yield { type: 'text-delta', index: 0, text: responseText.slice(0, 3) };
      yield { type: 'text-delta', index: 0, text: responseText.slice(3) };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
  };
  const defaultModel = {
    currentSelection: () => ({ provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'high' }),
  };
  return { calls, services: { llm, agentDefaultModel: defaultModel } };
}

test('validateAiRequest rejects invalid requests and accepts valid code', () => {
  assert.equal(validateAiRequest(null).ok, false);
  assert.equal(validateAiRequest({ action: 'run', code: 'x' }).error, 'invalid-action');
  assert.equal(validateAiRequest({ action: 'fix', code: '   ' }).error, 'empty-code');
  assert.equal(validateAiRequest({ action: 'fix', code: 'x'.repeat(80001) }).status, 413);
  const ok = validateAiRequest({ action: 'fix', code: 'print(1)', language: 'Python<script>' });
  assert.equal(ok.ok, true);
  assert.equal(ok.language, 'Pythonscript');
});

test('prompts keep the code as data and request the fix markers', () => {
  const system = buildSystemPrompt('fix', 'Python');
  assert.match(system, /CODE_MENTOR_FIXED/);
  assert.match(system, /данные для анализа/);
  assert.match(system, /Python/);
  const explain = buildSystemPrompt('explain', 'Python');
  assert.doesNotMatch(explain, /CODE_MENTOR_FIXED/);
  const user = buildUserMessage({ action: 'fix', language: 'Python', code: 'print(1)' });
  assert.match(user, /CODE_MENTOR_INPUT/);
  assert.match(user, /print\(1\)/);
});

test('friendlyAiError does not leak raw provider messages', () => {
  const text = friendlyAiError({ code: 'AUTH', message: 'secret provider detail' });
  assert.match(text, /вход/);
  assert.doesNotMatch(text, /secret provider detail/);
});

test('aiErrorCode reads nested codes and friendlyAiError names the failure without raw text', () => {
  assert.equal(aiErrorCode({ code: 'RATE_LIMIT' }), 'RATE_LIMIT');
  assert.equal(aiErrorCode({ cause: { failure: { code: 'HTTP_503' } } }), 'HTTP_503');
  assert.equal(aiErrorCode({ code: 'bad code!' }), '');
  assert.equal(aiErrorCode(null), '');
  assert.equal(aiErrorCode({ code: '  rate_limit  ' }), 'RATE_LIMIT');
  assert.equal(aiErrorCode({ code: 'RAW_PROVIDER_MARKER' }), '');
  const cyclic = { code: 'RAW_PROVIDER_MARKER', status: 503 };
  cyclic.cause = cyclic;
  assert.deepEqual(aiErrorInfo(cyclic), { code: '', status: 503 });
  let deep = { code: 'RAW_PROVIDER_MARKER', message: 'RAW_PROVIDER_MARKER' };
  for (let index = 0; index < 20; index += 1) deep = { failure: deep, message: 'RAW_PROVIDER_MARKER' };
  assert.deepEqual(aiErrorInfo(deep), { code: '' });

  const cases = [
    ['RATE_LIMIT', /ограничила|повтори/i],
    ['HTTP_429', /ограничила|повтори/i],
    ['CONTEXT_WINDOW_EXCEEDED', /не помещается|меньше/i],
    ['EMPTY_RESPONSE', /пустой ответ/i],
    ['ACCOUNT_QUOTA', /лимит|квот|баланс/i],
    ['SERVER', /сервер|повтори/i],
    ['TRANSPORT', /связ|повтори/i],
  ];
  for (const [code, expected] of cases) {
    const text = friendlyAiError({ code, message: 'RAW_PROVIDER_SECRET' });
    assert.match(text, expected, code);
    assert.match(text, new RegExp(`код: ${code}`), code);
    assert.doesNotMatch(text, /RAW_PROVIDER_SECRET/, code);
    assert.doesNotMatch(text, /Проверь вход в аккаунт и лимиты/, code);
  }
  const unknown = friendlyAiError({ code: 'RAW_PROVIDER_MARKER', message: 'RAW_PROVIDER_MARKER', failure: { cause: { code: 'RAW_PROVIDER_MARKER' } } });
  assert.match(unknown, /не удалось|повтори/i);
  assert.doesNotMatch(unknown, /RAW_PROVIDER_MARKER|RAW_PROVIDER_SECRET|код:/i);
  assert.doesNotMatch(friendlyAiError({ code: ' UNKNOWN_CODE ' }), /UNKNOWN_CODE|код:/);
  const spaced = friendlyAiError({ code: '  http_429  ', message: 'RAW_PROVIDER_SECRET' });
  assert.match(spaced, /ограничила|повтори/i);
  assert.match(spaced, /код: HTTP_429/);
  assert.doesNotMatch(spaced, /RAW_PROVIDER_SECRET/);
});

test('AI route rejects wrong methods, content types, JSON and missing services', async () => {
  const { aiRoute, dispose } = mount({});
  try {
    const badMethod = responseMock();
    await aiRoute.handler({ ...requestStream({ action: 'fix', code: 'x' }), method: 'GET' }, badMethod);
    assert.equal(badMethod.status, 405);
    assert.equal(badMethod.headers.allow, 'POST');

    const badType = responseMock();
    await aiRoute.handler({ ...requestStream({ action: 'fix', code: 'x' }), headers: { 'content-type': 'text/plain' } }, badType);
    assert.equal(badType.status, 415);

    const badJson = responseMock();
    await aiRoute.handler(requestStream('{'), badJson);
    assert.equal(badJson.status, 400);
    assert.equal(JSON.parse(badJson.chunks.join('')).error, 'invalid-json');

    const empty = responseMock();
    await aiRoute.handler(requestStream({ action: 'fix', code: '' }), empty);
    assert.equal(empty.status, 400);
    assert.equal(JSON.parse(empty.chunks.join('')).error, 'empty-code');

    const unavailable = responseMock();
    await aiRoute.handler(requestStream({ action: 'fix', code: 'print(1)' }), unavailable);
    assert.equal(unavailable.status, 503);
    assert.equal(JSON.parse(unavailable.chunks.join('')).error, 'ai-unavailable');
  } finally {
    dispose();
  }
});

test('AI route streams model text and a done event', async () => {
  const { calls, services } = fakeLlms('<<<CODE_MENTOR_FIXED\nprint(1)\nCODE_MENTOR_FIXED>>>');
  const { aiRoute, dispose } = mount(services);
  try {
    const response = responseMock();
    await aiRoute.handler(requestStream({ action: 'fix', code: 'print(0)', language: 'Python' }), response);
    assert.equal(response.status, 200);
    assert.match(response.headers['content-type'], /text\/event-stream/);
    assert.equal(response.ended, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].provider, 'deepseek-official');
    assert.equal(calls[0].model, 'deepseek-flash');
    assert.equal(calls[0].reasoningEffort, 'high');
    assert.equal(calls[0].messages[0].role, 'user');
    assert.match(calls[0].messages[0].content[0].text, /print\(0\)/);
    assert.equal(calls[0].signal.aborted, false);
    const events = eventsOf(response);
    assert.deepEqual(events.map(event => event.type), ['start', 'delta', 'delta', 'done']);
    assert.equal(events[1].text + events[2].text, '<<<CODE_MENTOR_FIXED\nprint(1)\nCODE_MENTOR_FIXED>>>');
    assert.equal(events[0].model.provider, 'deepseek-official');
    assert.equal(events[0].model.reasoningEffort, 'high');
  } finally {
    dispose();
  }
});

test('AI route reports a provider error as an SSE error event', async () => {
  const { services } = fakeLlms('', [{ type: 'finish', reason: { kind: 'error', failure: { code: 'AUTH' } } }]);
  const { aiRoute, dispose } = mount(services);
  try {
    const response = responseMock();
    await aiRoute.handler(requestStream({ action: 'explain', code: 'x = 1' }), response);
    const events = eventsOf(response);
    assert.deepEqual(events.map(event => event.type), ['start', 'error']);
    assert.match(events[1].message, /вход/);
  } finally {
    dispose();
  }
});

test('AI route does not report done when generation was aborted or the stream had no finish', async () => {
  for (const events of [
    [{ type: 'text-delta', index: 0, text: 'part' }, { type: 'finish', reason: { kind: 'aborted' } }],
    [{ type: 'text-delta', index: 0, text: 'part' }],
  ]) {
    const { services } = fakeLlms('', events);
    const { aiRoute, dispose } = mount(services);
    try {
      const response = responseMock();
      await aiRoute.handler(requestStream({ action: 'fix', code: 'x = 1' }), response);
      const eventTypes = eventsOf(response).map(event => event.type);
      assert.deepEqual(eventTypes, ['start', 'delta', 'error']);
    } finally {
      dispose();
    }
  }
});

test('AI route aborts the model signal when the browser closes the connection', async () => {
  let captured;
  const services = {
    llm: {
      async *stream(options) {
        captured = options;
        yield { type: 'text-delta', index: 0, text: 'part' };
        await new Promise(resolve => {
          if (options.signal.aborted) resolve();
          else options.signal.addEventListener('abort', resolve, { once: true });
        });
        yield { type: 'text-delta', index: 0, text: 'late' };
      },
    },
    agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'm' }) },
  };
  const { aiRoute, dispose } = mount(services);
  try {
    const response = responseMock();
    const pending = aiRoute.handler(requestStream({ action: 'fix', code: 'x = 1' }), response);
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (eventsOf(response).some(event => event.type === 'delta')) break;
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    response.destroyed = true;
    response.listeners.close();
    await pending;
    assert.equal(captured.signal.aborted, true);
    assert.deepEqual(eventsOf(response).map(event => event.type), ['start', 'delta']);
  } finally {
    dispose();
  }
});

test('AI route reports a thrown model error without raw details', async () => {
  const services = {
    llm: {
      async *stream() {
        throw Object.assign(new Error('provider stack secret'), { code: 'RATE_LIMIT' });
      },
    },
    agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'm' }) },
  };
  const { aiRoute, dispose } = mount(services);
  try {
    const response = responseMock();
    await aiRoute.handler(requestStream({ action: 'fix', code: 'x = 1' }), response);
    const events = eventsOf(response);
    assert.deepEqual(events.map(event => event.type), ['start', 'error']);
    assert.match(events[1].message, /ограничила|повтори/i);
    assert.doesNotMatch(events[1].message, /provider stack secret/);
  } finally {
    dispose();
  }
});
