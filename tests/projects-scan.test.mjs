import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MAX_AUDIT_FILES, scanProject } from '../lib/projects.js';

const sorted = list => [...list].sort((a, b) => a.localeCompare(b));

async function withRoot(prefix, fn) {
  const root = await mkdtemp(path.join(await realpath(tmpdir()), prefix));
  try {
    return await fn(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function writeManyFiles(dir, count) {
  for (let start = 0; start < count; start += 100) {
    const batch = [];
    for (let index = start; index < Math.min(start + 100, count); index += 1) {
      const name = `f${String(index).padStart(4, '0')}.js`;
      batch.push(writeFile(path.join(dir, name), `export const value${index} = ${index};\n`, 'utf8'));
    }
    await Promise.all(batch);
  }
}

function normalizedPath(value) {
  const resolved = path.resolve(value);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

test('scanProject applies MAX_AUDIT_FILES only to an additional unique suitable root file', async () => {
  for (const total of [1499, 1500, 1501]) {
    await withRoot('code-mentor-scan-limit-', async root => {
      // README.md is one of the files: it is added at the root and revisited by the
      // fallback walk, so its duplicate must not count as an extra file.
      await writeManyFiles(root, total - 1);
      await writeFile(path.join(root, 'README.md'), '# Demo\n', 'utf8');
      if (total === 1500) {
        await writeFile(path.join(root, 'huge.js'), 'x'.repeat(400 * 1024 + 1), 'utf8');
        await writeFile(path.join(root, 'binary.js'), 'a\u0000b', 'utf8');
        await writeFile(path.join(root, 'empty.js'), '\n', 'utf8');
        await writeFile(path.join(root, 'ignored.min.js'), 'export const min = 1;\n', 'utf8');
      }

      const scan = await scanProject(root);
      const expected = Math.min(total, MAX_AUDIT_FILES);
      assert.equal(scan.files.length, expected, `total=${total}`);
      assert.equal(new Set(scan.files.map(file => file.path)).size, expected, `unique total=${total}`);
      assert.equal(scan.truncated, total > MAX_AUDIT_FILES, `truncated total=${total}`);
      assert.deepEqual(scan.skippedDirs, []);
      assert.deepEqual(scan.depthLimitDirs, []);
      assert.deepEqual(scan.readErrors, []);
      if (total <= MAX_AUDIT_FILES) {
        const expectedPaths = sorted([
          'README.md',
          ...Array.from({ length: total - 1 }, (_, index) => `f${String(index).padStart(4, '0')}.js`),
        ]);
        assert.deepEqual(scan.files.map(file => file.path), expectedPaths, `paths total=${total}`);
      }
      if (total === 1500) {
        assert.equal(scan.skippedLarge, 1);
        assert.equal(scan.skippedBinary, 1);
        assert.equal(scan.skippedEmpty, 1);
      }
    });
  }
});

test('scanProject includes files at depth 12 under src and reports depth 13 exclusion', async () => {
  await withRoot('code-mentor-scan-depth-', async root => {
    const dirs12 = Array.from({ length: 12 }, (_, index) => `d${String(index + 1).padStart(2, '0')}`);
    const dirs13 = [...dirs12, 'd13'];
    await mkdir(path.join(root, 'src', ...dirs12), { recursive: true });
    await mkdir(path.join(root, 'src', ...dirs13), { recursive: true });
    await writeFile(path.join(root, 'src', 'top.js'), 'export const top = 0;\n', 'utf8');
    await writeFile(path.join(root, 'src', ...dirs12, 'at12.js'), 'export const at12 = 12;\n', 'utf8');
    await writeFile(path.join(root, 'src', ...dirs13, 'at13.js'), 'export const at13 = 13;\n', 'utf8');

    const scan = await scanProject(root);
    const paths = scan.files.map(file => file.path);
    assert.ok(paths.includes('src/top.js'));
    assert.ok(paths.includes(`src/${dirs12.join('/')}/at12.js`));
    assert.equal(paths.some(file => file.endsWith('at13.js')), false);
    assert.deepEqual(scan.depthLimitDirs, [`src/${dirs13.join('/')}`]);
    assert.deepEqual(scan.readErrors, []);
    assert.deepEqual(scan.skippedDirs, []);
    assert.equal(scan.truncated, false);
  });
});

test('scanProject records relative directory read errors without raw error text', async () => {
  await withRoot('code-mentor-scan-readerr-', async root => {
    await mkdir(path.join(root, 'src', 'good'), { recursive: true });
    await mkdir(path.join(root, 'src', 'blocked'), { recursive: true });
    await mkdir(path.join(root, 'src', 'broken'), { recursive: true });
    await mkdir(path.join(root, 'lib'), { recursive: true });
    await writeFile(path.join(root, 'src', 'good', 'ok.js'), 'export const ok = true;\n', 'utf8');
    await writeFile(path.join(root, 'src', 'blocked', 'secret.js'), 'export const secret = 1;\n', 'utf8');
    await writeFile(path.join(root, 'src', 'broken', 'lost.js'), 'export const lost = 1;\n', 'utf8');
    await writeFile(path.join(root, 'lib', 'hidden.js'), 'export const hidden = 1;\n', 'utf8');

    const blocked = normalizedPath(path.join(root, 'src', 'blocked'));
    const broken = normalizedPath(path.join(root, 'src', 'broken'));
    const lib = normalizedPath(path.join(root, 'lib'));
    const scan = await scanProject(root, {
      readdir: async (directory, readdirOptions) => {
        const current = normalizedPath(directory);
        if (current === lib) {
          const error = new Error(`EIO: i/o error, scandir '${directory}'`);
          error.code = 'EIO';
          throw error;
        }
        if (current === blocked) {
          const error = new Error(`EACCES: permission denied, scandir '${directory}'`);
          error.code = 'EACCES';
          throw error;
        }
        if (current === broken) throw new Error(`cannot read ${directory}`);
        return readdir(directory, readdirOptions);
      },
    });

    assert.deepEqual(scan.files.map(file => file.path), ['src/good/ok.js']);
    assert.deepEqual(scan.readErrors, [
      { path: 'lib', code: 'EIO' },
      { path: 'src/blocked', code: 'EACCES' },
      { path: 'src/broken', code: 'UNKNOWN' },
    ]);
    assert.equal(JSON.stringify(scan.readErrors).includes(root), false);
    assert.deepEqual(scan.depthLimitDirs, []);
    assert.deepEqual(scan.skippedDirs, []);
    assert.equal(scan.truncated, false);
  });
});

test('scanProject falls back to business next to README and reports excluded dirs when src exists', async () => {
  await withRoot('code-mentor-scan-allowlist-', async root => {
    await mkdir(path.join(root, 'business'), { recursive: true });
    await writeFile(path.join(root, 'business', 'main.js'), 'export const business = 1;\n', 'utf8');
    await writeFile(path.join(root, 'README.md'), '# Demo\n', 'utf8');

    const fallback = await scanProject(root);
    assert.deepEqual(fallback.files.map(file => file.path), sorted(['README.md', 'business/main.js']));
    assert.deepEqual(fallback.skippedDirs, []);
    assert.deepEqual(fallback.depthLimitDirs, []);
    assert.deepEqual(fallback.readErrors, []);
    assert.equal(fallback.truncated, false);

    await mkdir(path.join(root, 'src'), { recursive: true });
    await mkdir(path.join(root, 'assets'), { recursive: true });
    await mkdir(path.join(root, 'refs'), { recursive: true });
    await mkdir(path.join(root, 'node_modules'), { recursive: true });
    await writeFile(path.join(root, 'src', 'app.js'), 'export const app = 1;\n', 'utf8');
    await writeFile(path.join(root, 'assets', 'logo.js'), 'export const logo = 1;\n', 'utf8');
    await writeFile(path.join(root, 'refs', 'old.js'), 'export const old = 1;\n', 'utf8');
    await writeFile(path.join(root, 'node_modules', 'lib.js'), 'export const lib = 1;\n', 'utf8');
    await writeFile(path.join(root, 'notes.txt'), 'not a source file\n', 'utf8');

    const allowlisted = await scanProject(root);
    assert.deepEqual(allowlisted.files.map(file => file.path), sorted(['README.md', 'src/app.js']));
    assert.deepEqual(allowlisted.skippedDirs, ['assets', 'business', 'refs']);
    assert.deepEqual(allowlisted.depthLimitDirs, []);
    assert.deepEqual(allowlisted.readErrors, []);
    assert.equal(allowlisted.truncated, false);
  });
});

test('scanProject does not read symbolic links to files or directories', async t => {
  await withRoot('code-mentor-scan-symlink-', async root => {
    const outside = await mkdtemp(path.join(await realpath(tmpdir()), 'code-mentor-scan-outside-'));
    try {
      await mkdir(path.join(root, 'src'), { recursive: true });
      await writeFile(path.join(root, 'src', 'real.js'), 'export const real = 1;\n', 'utf8');
      await writeFile(path.join(outside, 'outside.js'), 'export const outside = 1;\n', 'utf8');

      let linkedDir = false;
      let linkedFile = false;
      try {
        await symlink(outside, path.join(root, 'src', 'linked-dir'), process.platform === 'win32' ? 'junction' : 'dir');
        linkedDir = true;
      } catch (error) {
        if (!['EPERM', 'EACCES', 'ENOTSUP', 'EINVAL', 'ENOSYS'].includes(error?.code)) throw error;
      }
      try {
        await symlink(path.join(outside, 'outside.js'), path.join(root, 'src', 'linked-file.js'), 'file');
        linkedFile = true;
      } catch (error) {
        if (!['EPERM', 'EACCES', 'ENOTSUP', 'EINVAL', 'ENOSYS'].includes(error?.code)) throw error;
      }
      if (!linkedDir && !linkedFile) {
        t.skip('creating symbolic links is not permitted on this system');
        return;
      }

      const scan = await scanProject(root);
      assert.deepEqual(scan.files.map(file => file.path), ['src/real.js']);
      assert.equal(scan.files.some(file => file.path.includes('linked') || file.path.includes('outside')), false);
      assert.deepEqual(scan.depthLimitDirs, []);
      assert.deepEqual(scan.readErrors, []);
    } finally {
      await rm(outside, { recursive: true, force: true });
    }
  });
});
