import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolveProjectTarget } from '../lib/projects.js';

test('resolveProjectTarget rejects relative paths and filesystem roots', async () => {
  assert.equal(await resolveProjectTarget([], { projectPath: 'relative/folder' }), null);
  assert.equal(await resolveProjectTarget([], { projectPath: path.parse(tmpdir()).root }), null);
  assert.equal(await resolveProjectTarget([], { projectPath: 'C:\\definitely-missing-code-mentor-dir' }), null);
});

test('resolveProjectTarget accepts an explicit absolute folder and keeps its name', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'cm-target-'));
  try {
    const target = await resolveProjectTarget([], { projectPath: dir, project: 'MyApp' });
    assert.ok(target);
    assert.equal(target.name, 'MyApp');
    assert.equal(target.path, dir);
    assert.equal(target.exists, true);
    assert.equal(target.source, 'path');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
