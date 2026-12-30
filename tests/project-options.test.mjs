import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const start = source.indexOf('        function auditPathKey');
const end = source.indexOf('        function Workbench');
assert.ok(start >= 0 && end > start, 'client.js project option helpers are present');
const block = source.slice(start, end);
const helpers = new Function(`${block}\nreturn { auditPathKey, auditFolderTitle, isAbsoluteFolderInput, buildProjectOptions };`)();

test('buildProjectOptions merges projects.md, DSH workspaces and extra folders', () => {
  const options = helpers.buildProjectOptions(
    [{ name: 'MailHub', description: 'почта', exists: true, path: 'C:\\mailhub' }],
    [{ title: 'WinCU', path: 'C:\\wincu' }, { title: 'mailhub copy', path: 'c:/MAILHUB/' }],
    [{ name: 'MyApp', path: 'D:\\Projects\\MyApp' }],
  );
  assert.deepEqual(options.map(item => item.source), ['book', 'workspace', 'path']);
  assert.deepEqual(options.map(item => item.name), ['MailHub', 'WinCU', 'MyApp']);
  assert.equal(options[0].key, 'book:MailHub');
  assert.equal(options[1].key, 'ws:C:\\wincu');
  assert.equal(options[2].key, 'path:D:\\Projects\\MyApp');
});

test('buildProjectOptions keeps missing projects.md entries and skips duplicates by name', () => {
  const options = helpers.buildProjectOptions(
    [{ name: 'Missing', exists: false, path: null }, { name: 'Missing', exists: false, path: null }],
    [],
    [],
  );
  assert.equal(options.length, 1);
  assert.equal(options[0].exists, false);
});

test('path helpers handle folders and absolute inputs', () => {
  assert.equal(helpers.auditPathKey('C:\\Work\\App\\'), 'c:/work/app');
  assert.equal(helpers.auditFolderTitle('C:\\Work\\App\\'), 'App');
  assert.equal(helpers.isAbsoluteFolderInput('C:\\Work\\App'), true);
  assert.equal(helpers.isAbsoluteFolderInput('\\\\server\\share\\app'), true);
  assert.equal(helpers.isAbsoluteFolderInput('/home/user/app'), true);
  assert.equal(helpers.isAbsoluteFolderInput('relative\\app'), false);
});
