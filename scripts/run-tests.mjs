import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TESTS_DIR = path.join(ROOT, 'tests');

/** Recursively discover every regular test module (tests/**.test.mjs). */
async function discover(directory) {
  const found = [];
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error && error.code === 'ENOENT') return found;
    throw error;
  }
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      found.push(...await discover(absolute));
    } else if (entry.isFile() && /\.test\.mjs$/i.test(entry.name)) {
      found.push(absolute);
    }
  }
  return found;
}

/** Parse machine-readable Node TAP output (--test-reporter=tap). */
function parseTap(stdout) {
  const summary = {};
  for (const line of stdout.split(/\r?\n/)) {
    const match = /^# (tests|suites|pass|fail|cancelled|skipped|todo|duration_ms) (.+)$/.exec(line);
    if (!match) continue;
    if (match[1] === 'duration_ms') summary[match[1]] = Number(match[2]);
    else summary[match[1]] = Number.parseInt(match[2], 10);
  }
  const lines = stdout.split(/\r?\n/);
  const tests = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^(\s*)(ok|not ok) (\d+) - (.+?)(?: # (SKIP|TODO)(?::? (.*))?)?$/.exec(lines[index]);
    if (!match) continue;
    let type = '';
    const indent = match[1].length;
    for (let next = index + 1; next < lines.length && next <= index + 12; next += 1) {
      const typeMatch = /^\s+type: '([^']+)'/.exec(lines[next]);
      if (typeMatch) {
        type = typeMatch[1];
        break;
      }
      const sibling = /^(\s*)(ok|not ok) \d+ - /.exec(lines[next]);
      if (sibling && sibling[1].length <= indent) break;
    }
    if (type === 'suite') continue;
    tests.push({
      ok: match[2] === 'ok' && !match[5],
      name: match[4].trim(),
      directive: match[5] || null,
      reason: match[6] || '',
    });
  }
  return { summary, tests };
}

function moduleSummary(summary) {
  const keys = ['tests', 'pass', 'fail', 'skipped', 'todo', 'cancelled', 'duration_ms'];
  return keys.map(key => `${key}=${Number.isFinite(summary[key]) ? summary[key] : '?'}`).join(' ');
}

const files = (await discover(TESTS_DIR)).sort((a, b) => a.localeCompare(b, 'en'));
if (files.length === 0) {
  console.error('ERROR: no test modules found under tests/');
  process.exit(1);
}

const discoveredList = files.map(file => path.relative(ROOT, file).split(path.sep).join('/'));
const executed = [];
const failures = [];
const childEnv = { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' };
delete childEnv.NODE_TEST_CONTEXT;
let totalTests = 0;
let totalPassed = 0;
let totalSkipped = 0;
let totalFailed = 0;

for (let index = 0; index < files.length; index += 1) {
  const file = files[index];
  const relative = discoveredList[index];
  console.log(`\n=== ${relative} ===`);
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], {
    cwd: ROOT,
    encoding: 'utf8',
    env: childEnv,
    maxBuffer: 64 * 1024 * 1024,
    timeout: 180000,
  });
  executed.push(relative);
  if (result.error) {
    const reason = `failed to start ${relative}: ${result.error.message}`;
    failures.push(reason);
    console.error(`ERROR: ${reason}`);
    continue;
  }
  if (result.status !== 0 || result.signal) {
    failures.push(`${relative}: child exited with status=${result.status} signal=${result.signal || 'none'}`);
  }
  if (result.stderr && result.stderr.trim()) {
    console.error(`[${relative}] stderr:\n${result.stderr.trim()}`);
  }
  const { summary, tests } = parseTap(result.stdout || '');
  if (summary.tests === undefined || summary.pass === undefined || summary.fail === undefined || summary.skipped === undefined) {
    failures.push(`${relative}: no TAP test summary (status=${result.status})`);
    console.error(`[${relative}] stdout:\n${(result.stdout || '').trim() || '(empty)'}`);
    continue;
  }
  const leafCount = tests.length;
  if (leafCount !== summary.tests) {
    failures.push(`${relative}: TAP test-name count ${leafCount} does not match summary tests=${summary.tests}`);
  }
  const normalizeName = value => String(value).replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\.\//, '');
  const wrapperNames = new Set([normalizeName(file), normalizeName(relative), normalizeName(path.resolve(file))]);
  const wrapperOnly = tests.length > 0 && tests.every(test => wrapperNames.has(normalizeName(test.name)) || normalizeName(file).endsWith(normalizeName(test.name)));
  if (wrapperOnly) {
    // Node's TAP reporter emits the file itself as one test when the module
    // registers no tests. That is not an actual executed test.
    summary.tests = 0;
    summary.pass = 0;
    tests.length = 0;
  }
  if (summary.tests === 0 || leafCount === 0) {
    failures.push(`${relative}: zero tests were actually executed`);
  }
  if (summary.fail > 0) failures.push(`${relative}: ${summary.fail} test(s) failed`);
  if (summary.cancelled > 0) failures.push(`${relative}: ${summary.cancelled} test(s) cancelled`);
  if (summary.skipped > 0) {
    const names = tests.filter(test => test.directive === 'SKIP' || test.directive === 'TODO').map(test => `${test.name}${test.reason ? ` (${test.reason})` : ''}`);
    failures.push(`${relative}: ${summary.skipped} skipped test(s)${names.length ? `: ${names.join('; ')}` : ''}`);
  }
  if (summary.todo > 0) {
    const names = tests.filter(test => test.directive === 'TODO' || test.directive === 'SKIP').map(test => test.name);
    failures.push(`${relative}: ${summary.todo} todo test(s)${names.length ? `: ${names.join('; ')}` : ''}`);
  }
  if (summary.tests > 0 && summary.pass === 0) failures.push(`${relative}: zero tests passed`);
  if (tests.some(test => !test.ok && !test.directive) && summary.fail === 0) {
    failures.push(`${relative}: TAP reported not ok without a failure count`);
  }
  for (const test of tests) {
    const tag = test.directive ? test.directive : (test.ok ? 'PASS' : 'FAIL');
    const suffix = test.reason ? ` (${test.reason})` : '';
    console.log(`  ${tag} ${relative}::${test.name}${suffix}`);
  }
  console.log(`  SUMMARY ${moduleSummary(summary)}`);
  totalTests += summary.tests;
  totalPassed += summary.pass;
  totalSkipped += summary.skipped + summary.todo;
  totalFailed += summary.fail;
  if (result.stdout && result.status !== 0 && summary.fail === 0) {
    console.error(`[${relative}] stdout:\n${result.stdout.trim()}`);
  }
  if (result.stdout && (summary.fail > 0 || summary.skipped > 0 || summary.todo > 0 || summary.cancelled > 0)) {
    console.error(`[${relative}] TAP:\n${result.stdout.trim()}`);
  }
}

const missing = discoveredList.filter(file => !executed.includes(file));
const extra = executed.filter(file => !discoveredList.includes(file));
console.log(`\nDiscovered ${discoveredList.length} test module(s); executed ${executed.length}; failed modules ${new Set(failures.map(line => line.split(':')[0])).size}.`);
console.log(`Modules: ${executed.join(', ')}`);
console.log(`Totals: tests=${totalTests} pass=${totalPassed} fail=${totalFailed} skipped=${totalSkipped}`);
if (missing.length || extra.length || executed.length !== discoveredList.length) {
  failures.push(`test module mismatch; missing=[${missing.join(', ')}] extra=[${extra.join(', ')}]`);
}
if (failures.length > 0) {
  for (const reason of failures) console.error(`ERROR: ${reason}`);
  process.exit(1);
}
