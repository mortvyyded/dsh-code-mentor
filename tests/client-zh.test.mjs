import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

async function loadDict() {
  const source = (await readFile(new URL('../client.js', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
  const start = source.indexOf('const DICT = {');
  const end = source.indexOf('\n    };\n\n    const CSS = ', start);
  assert.ok(start >= 0 && end > start, 'DICT block must be present in client.js');
  const literal = source.slice(start + 'const DICT = '.length, end + '\n    };'.length);
  return new Function(`return ${literal}`)();
}

function placeholders(value) {
  return [...String(value).matchAll(/\{[a-zA-Z0-9_]+\}/g)].map(match => match[0]).sort();
}

test('Chinese UI dictionary covers every English key with matching placeholders', async () => {
  const dict = await loadDict();
  assert.deepEqual(Object.keys(dict), ['ru', 'en', 'zh']);
  assert.deepEqual(Object.keys(dict.zh), Object.keys(dict.en));
  for (const [key, value] of Object.entries(dict.zh)) {
    assert.equal(typeof value, 'string', `${key} must be a string`);
    assert.ok(value.trim().length > 0, `${key} must not be empty`);
    assert.deepEqual(placeholders(value), placeholders(dict.en[key]), `${key} placeholders`);
    assert.doesNotMatch(value, /[\u0400-\u04FF]/, `${key} must not contain Cyrillic`);
  }
  assert.equal(dict.zh.nav, 'Code Mentor');
  assert.equal(dict.zh.act_fix, '检查并修复');
});

test('Chinese locale metadata points to the Chinese docs', async () => {
  const raw = await readFile(new URL('../locale/zh.json', import.meta.url), 'utf8');
  const meta = JSON.parse(raw).meta;
  assert.equal(meta.title, 'Code Mentor');
  assert.equal(meta.detail, 'docs/DETAIL.zh.md');
  assert.match(meta.description, /[\u4e00-\u9fff]/);
});
