import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

function run(command, args, options) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    timeout: 120000,
    ...options,
  });
  assert.equal(result.error, undefined, `could not start ${command}: ${result.error?.message}`);
  assert.equal(result.status, 0, `${command} failed:\n${result.stdout}\n${result.stderr}`);
  return result;
}

async function listFiles(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...await listFiles(path.join(directory, entry.name), relative));
    else files.push(relative);
  }
  return files;
}

test('published tarball is self-contained and its entry imports outside the repository', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'code-mentor-pack-'));
  try {
    const npmCli = process.env.npm_execpath;
    const npmCommand = npmCli ? process.execPath : 'npm';
    const npmArgs = npmCli ? [npmCli] : [];
    const pack = run(npmCommand, [
      ...npmArgs,
      'pack', '--ignore-scripts', '--json', '--pack-destination', root,
    ], {
      cwd: repoRoot,
      shell: !npmCli && process.platform === 'win32',
    });
    const packed = JSON.parse(pack.stdout.slice(pack.stdout.indexOf('['), pack.stdout.lastIndexOf(']') + 1));
    assert.equal(packed.length, 1);
    const tarball = path.join(root, packed[0].filename);

    const extractDir = path.join(root, 'unpacked');
    await mkdir(extractDir, { recursive: true });
    run('tar', ['-xzf', tarball, '-C', extractDir], { cwd: root });
    const packageDir = path.join(extractDir, 'package');

    const files = await listFiles(packageDir);
    assert.ok(files.includes('lib/model-identity.js'), 'lib/model-identity.js must be in the tarball');
    assert.ok(files.includes('index.js'));
    assert.ok(files.includes('client.js'));
    for (const required of ['icon.svg', 'cordis.patch.yml', 'README.md', 'README.ru.md', 'README.zh.md', 'CHANGELOG.md', 'LICENSE']) {
      assert.ok(files.includes(required), `${required} must be in the tarball`);
    }
    for (const locale of ['en', 'ru', 'zh']) {
      assert.ok(files.includes(`locale/${locale}.json`), `locale/${locale}.json must be in the tarball`);
    }
    assert.ok(!files.some(file => file.startsWith('_scratch/') || file.startsWith('tests/')), 'development files must not be published');

    const importScript = [
      "import { pathToFileURL } from 'node:url';",
      "import path from 'node:path';",
      `const entry = pathToFileURL(path.join(process.cwd(), 'package', 'index.js')).href;`,
      "const mod = await import(entry);",
      "if (typeof mod.apply !== 'function') throw new Error('apply export missing');",
      "console.log('import-ok');",
    ].join('\n');
    const cwd = path.dirname(packageDir);
    const imported = run(process.execPath, ['--input-type=module', '-e', importScript], {
      cwd,
      env: { ...process.env, NODE_PATH: '' },
    });
    assert.match(imported.stdout, /import-ok/);
    const packedPackage = JSON.parse(await readFile(path.join(packageDir, 'package.json'), 'utf8'));
    assert.ok(packedPackage.files.includes('lib/model-identity.js'));
    assert.deepEqual(packedPackage.dependencies ?? {}, {});
    const syntaxCheck = run(process.execPath, ['--check', path.join(packageDir, 'client.js')], { cwd });
    assert.equal(syntaxCheck.status, 0);
    assert.ok((await listFiles(path.join(packageDir, 'locale'))).length >= 3);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
