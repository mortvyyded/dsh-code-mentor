import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, copyFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const P_ROOT = path.resolve(HERE, '..');
const RUNNER = path.join(P_ROOT, 'scripts', 'run-tests.mjs');

test('S14: run-tests discovers new modules and fails on a failing or mismatched run', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'cm-runner-'));
  try {
    await mkdir(path.join(root, 'scripts'), { recursive: true });
    await mkdir(path.join(root, 'tests', 'nested'), { recursive: true });
    await copyFile(RUNNER, path.join(root, 'scripts', 'run-tests.mjs'));
    await writeFile(path.join(root, 'tests', 'a.test.mjs'),
      "import test from 'node:test'; import assert from 'node:assert/strict'; test('a', () => assert.equal(1, 1));\n", 'utf8');
    let run = spawnSync(process.execPath, ['scripts/run-tests.mjs'], { cwd: root, encoding: 'utf8', timeout: 30000 });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.match(run.stdout + run.stderr, /a\.test\.mjs/);
    // A newly added nested module must be discovered, not only counted.
    await writeFile(path.join(root, 'tests', 'nested', 'new.test.mjs'),
      "import test from 'node:test'; import assert from 'node:assert/strict'; test('new', () => assert.equal(1, 1));\n", 'utf8');
    run = spawnSync(process.execPath, ['scripts/run-tests.mjs'], { cwd: root, encoding: 'utf8', timeout: 30000 });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.match(run.stdout + run.stderr, /new\.test\.mjs/);
    // A failing module must make the command fail.
    await writeFile(path.join(root, 'tests', 'nested', 'fail.test.mjs'),
      "import test from 'node:test'; import assert from 'node:assert/strict'; test('fail', () => assert.equal(1, 2));\n", 'utf8');
    run = spawnSync(process.execPath, ['scripts/run-tests.mjs'], { cwd: root, encoding: 'utf8', timeout: 30000 });
    assert.notEqual(run.status, 0);
    assert.match(run.stdout + run.stderr, /fail\.test\.mjs/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('S14: run-tests reports skipped, mixed and zero-test modules with a nonzero code', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'cm-runner-skip-'));
  try {
    await mkdir(path.join(root, 'scripts'), { recursive: true });
    await mkdir(path.join(root, 'tests', 'nested'), { recursive: true });
    await copyFile(RUNNER, path.join(root, 'scripts', 'run-tests.mjs'));
    await writeFile(path.join(root, 'tests', 'pass.test.mjs'),
      "import test from 'node:test'; import assert from 'node:assert/strict'; test('healthy pass', () => assert.equal(1, 1));\n", 'utf8');
    await writeFile(path.join(root, 'tests', 'nested', 'skip.test.mjs'),
      "import test from 'node:test'; test.skip('required skip', () => {});\n", 'utf8');
    let run = spawnSync(process.execPath, ['scripts/run-tests.mjs'], { cwd: root, encoding: 'utf8', timeout: 30000 });
    assert.notEqual(run.status, 0);
    assert.match(run.stdout, /PASS tests\/pass\.test\.mjs::healthy pass/);
    assert.match(run.stdout, /SKIP tests\/nested\/skip\.test\.mjs::required skip/);
    assert.match(run.stderr, /skipped test/i);
    // A module that does not register any test must not be accepted as green.
    await rm(path.join(root, 'tests', 'nested', 'skip.test.mjs'));
    await writeFile(path.join(root, 'tests', 'nested', 'zero.test.mjs'),
      "import test from 'node:test'; // no test() calls at all\n", 'utf8');
    run = spawnSync(process.execPath, ['scripts/run-tests.mjs'], { cwd: root, encoding: 'utf8', timeout: 30000 });
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /zero tests|no TAP test summary/i);
    assert.match(run.stdout + run.stderr, /zero\.test\.mjs/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('S14: run-tests fails visibly on a missing module dependency and a missing tests directory', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'cm-runner-missing-'));
  try {
    await mkdir(path.join(root, 'scripts'), { recursive: true });
    await mkdir(path.join(root, 'tests'), { recursive: true });
    await copyFile(RUNNER, path.join(root, 'scripts', 'run-tests.mjs'));
    await writeFile(path.join(root, 'tests', 'dependency.test.mjs'),
      "import test from 'node:test'; import 'node:this-module-does-not-exist'; test('never', () => {});\n", 'utf8');
    let run = spawnSync(process.execPath, ['scripts/run-tests.mjs'], { cwd: root, encoding: 'utf8', timeout: 30000 });
    assert.notEqual(run.status, 0);
    assert.match(run.stdout + run.stderr, /dependency\.test\.mjs/);
    await rm(path.join(root, 'tests'), { recursive: true, force: true });
    run = spawnSync(process.execPath, ['scripts/run-tests.mjs'], { cwd: root, encoding: 'utf8', timeout: 30000 });
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /no test modules found/i);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
