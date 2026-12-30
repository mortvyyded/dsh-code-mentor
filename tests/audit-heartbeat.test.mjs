import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mount, withBigProject, candidateBlock } from './audit-fixture.mjs';

// Advance only the heartbeat clock. File I/O and the actual audit route run normally.
for (const outcome of ['complete', 'disconnect']) {
  test('audit heartbeat during a silent batch: ' + outcome, { timeout: 15000 }, async t => {
    t.mock.timers.enable({ apis: ['setInterval'] });
    await withBigProject(async ({ workspace }) => {
      const started = Promise.withResolvers();
      const release = Promise.withResolvers();
      let calls = 0;
      const services = {
        llm: {
          resolveModelInfo: async () => ({ context: { contextWindow: 32000 } }),
          async *stream({ signal }) {
            if (++calls === 1) {
              started.resolve(signal);
              await release.promise;
            }
            yield { type: 'text-delta', index: 0, text: candidateBlock([]) };
            yield { type: 'finish', reason: { kind: 'stop' } };
          },
        },
        agentDefaultModel: { currentSelection: () => ({ provider: 'mock', model: 'mock-1' }) },
      };
      const route = mount(workspace, services).find(r => r.path === '/api/code-mentor/audit');
      const request = {
        method: 'POST', url: route.path, headers: { 'content-type': 'application/json' },
        async *[Symbol.asyncIterator]() {
          yield JSON.stringify({ project: 'Demo', files: ['src/a.py', 'src/b.py'] });
        },
      };
      const chunks = [];
      const response = Object.assign(new EventEmitter(), {
        writeHead(status) { assert.equal(status, 200); },
        write(chunk) { chunks.push(chunk); return true; },
        end() { this.writableEnded = true; },
      });
      const pending = route.handler(request, response);
      const signal = await Promise.race([
        started.promise,
        pending.then(() => { throw new Error('Audit ended before the first batch'); }),
      ]);
      try {
        const initial = chunks.length;
        t.mock.timers.tick(15000);
        assert.deepEqual(chunks.slice(initial), [': keep-alive\n\n']);
        response.writableNeedDrain = true;
        t.mock.timers.tick(15000);
        assert.equal(chunks.length, initial + 1);
        response.writableNeedDrain = false;
        t.mock.timers.tick(15000);
        assert.equal(chunks.length, initial + 2);
        if (outcome === 'disconnect') {
          response.emit('close');
          assert.equal(signal.aborted, true);
          t.mock.timers.tick(30000);
          assert.equal(chunks.length, initial + 2);
        }
      } finally {
        release.resolve();
        await pending;
      }
      const events = chunks.filter(c => c.startsWith('data:')).map(c => JSON.parse(c.slice(5)));
      assert.ok(events[0].totalBatches >= 2);
      if (outcome === 'complete') {
        assert.equal(events.at(-1).type, 'done');
        assert.ok(events.at(-1).saved.reportPath);
        assert.equal(calls, events[0].totalBatches + 1);
      } else {
        assert.equal(calls, 1);
        assert.ok(!events.some(e => e.type === 'done'));
      }
      const finalCount = chunks.length;
      t.mock.timers.tick(60000);
      assert.equal(chunks.length, finalCount);
      assert.equal(response.listenerCount('close'), 0);
    });
  });
}
