import { randomBytes } from 'node:crypto';
import { hostname } from 'node:os';
import { mkdir, readFile, readdir, rename, rmdir, stat, unlink, writeFile, link } from 'node:fs/promises';
import path from 'node:path';
import { recoverPending } from './data-journal.js';

/**
 * Cross-process data lock for progress/ files (scores.jsonl, audit-coverage.json,
 * dashboard.html). The same on-disk protocol is implemented by tools/data_lock.py.
 *
 * Protocol:
 * - Ownership is a directory `<progress>/.code-mentor.lock/` containing a complete
 *   `owner.json` ({pid, host, token, createdAt}) published by renaming a prepared
 *   temporary directory, so an owned directory never appears half-written.
 * - Owner state is tri-state: live, proven-dead (same host, valid PID that no
 *   longer exists), or unknown (missing host/token/PID, malformed/unreadable
 *   record, remote host). Only a proven-dead, fully re-validated owner may be
 *   recovered. Empty lock directories and broken/empty legacy claims never prove
 *   death on their own.
 * - Stale-lock recovery is serialized by the short guard
 *   `<progress>/.code-mentor.lock.guard`. Cleanup of a stale guard is itself
 *   serialized by unique bakery-ticket marker files, so no process removes a
 *   guard path based only on a past read.
 * - The whole operation, including waiting in the in-process queue, shares one
 *   deadline. An expired waiter never runs later and never blocks the next
 *   waiter.
 * - Release verifies our token and renames the directory to a unique trash name;
 *   it never removes a foreign token.
 */

const LOCK_NAME = '.code-mentor.lock';
const OWNER_FILE = 'owner.json';
const TMP_PREFIX = '.code-mentor.lock.tmp.';
const GUARD_NAME = '.code-mentor.lock.guard';
const GUARD_TMP_PREFIX = '.code-mentor.lock.guard.tmp.';
const RECOVERY_PREFIX = '.code-mentor.recovery.';
const RECOVERY_TMP_PREFIX = '.code-mentor.recovery.tmp.';
const CLAIM_PREFIX = '.code-mentor.claim.';
const DEFAULT_TIMEOUT_MS = 8000;
const RETRY_MS = 40;

const processQueues = new Map();

function lockError(code, extra = {}) {
  const error = new Error(code);
  error.code = code;
  Object.assign(error, extra);
  return error;
}

function safeHost(host) {
  return String(host).replace(/[^a-zA-Z0-9._-]+/g, '_');
}

function sameHost(a, b) {
  return String(a || '').toLowerCase() === String(b || '').toLowerCase();
}

export function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return Boolean(error && error.code === 'EPERM');
  }
}

/**
 * Return 'alive', 'dead' or 'unknown'. Unknown is deliberately never treated
 * as proof of death.
 */
function ownerState(owner, host) {
  if (!owner || typeof owner !== 'object' || Array.isArray(owner)) return 'unknown';
  const { pid, token } = owner;
  const ownerHost = owner.host;
  if (!Number.isInteger(pid) || pid <= 0) return 'unknown';
  if (typeof ownerHost !== 'string' || ownerHost.length === 0) return 'unknown';
  if (typeof token !== 'string' || token.length === 0) return 'unknown';
  if (!sameHost(ownerHost, host)) return 'unknown';
  return pidAlive(pid) ? 'alive' : 'dead';
}

async function readJsonRecord(filePath) {
  let raw;
  try {
    raw = await readFile(filePath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return { kind: 'missing' };
    return { kind: 'unreadable', error };
  }
  try {
    const value = JSON.parse(raw);
    if (value && typeof value === 'object' && !Array.isArray(value)) return { kind: 'ok', value };
    return { kind: 'invalid' };
  } catch {
    return { kind: 'invalid' };
  }
}

async function pathKind(filePath) {
  try {
    const info = await stat(filePath);
    return info.isDirectory() ? 'dir' : 'file';
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
}

async function safeUnlink(filePath) {
  try {
    await unlink(filePath);
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
  }
}

async function readClaims(progressDir, host) {
  let names;
  try {
    names = await readdir(progressDir);
  } catch (error) {
    if (error && error.code === 'ENOENT') return { live: [], dead: [], unknown: [] };
    return { live: [], dead: [], unknown: [{ claim: null, filePath: progressDir }] };
  }
  const live = [];
  const dead = [];
  const unknown = [];
  for (const name of names) {
    if (!name.startsWith(CLAIM_PREFIX) || !name.endsWith('.json')) continue;
    const filePath = path.join(progressDir, name);
    const record = await readJsonRecord(filePath);
    if (record.kind === 'missing') continue;
    if (record.kind !== 'ok') {
      unknown.push({ claim: null, filePath });
      continue;
    }
    const state = ownerState(record.value, host);
    if (state === 'alive') live.push({ claim: record.value, filePath });
    else if (state === 'dead') dead.push({ claim: record.value, filePath });
    else unknown.push({ claim: record.value, filePath });
  }
  return { live, dead, unknown };
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function remainingMs(deadline) {
  return deadline - Date.now();
}

async function sleepUntilDeadline(attempt, deadline) {
  const left = remainingMs(deadline);
  if (left <= 0) return;
  await sleep(Math.min(RETRY_MS * Math.min(attempt, 4), 200, left));
}

async function writeTempOwnerFile(progressDir, prefix, owner) {
  const temporary = path.join(
    progressDir,
    `${prefix}${safeHost(owner.host)}.${owner.pid}.${owner.token}.json`,
  );
  await writeFile(temporary, JSON.stringify(owner), { encoding: 'utf8', flag: 'wx' });
  return temporary;
}

async function publishWithLink(temporaryPath, targetPath, content) {
  try {
    await link(temporaryPath, targetPath);
    return true;
  } catch (error) {
    if (error && error.code === 'EEXIST') return false;
    if (error && ['EPERM', 'ENOTSUP', 'EINVAL', 'ENOSYS', 'EXDEV'].includes(error.code)) {
      try {
        await writeFile(targetPath, content, { encoding: 'utf8', flag: 'wx' });
        return true;
      } catch (inner) {
        if (inner && inner.code === 'EEXIST') return false;
        throw inner;
      }
    }
    throw error;
  }
}

async function removeDirQuietly(dirPath) {
  await safeUnlink(path.join(dirPath, OWNER_FILE)).catch(() => {});
  await rmdir(dirPath).catch(() => {});
}

function recoveryMarkerName(owner) {
  return `${RECOVERY_PREFIX}${safeHost(owner.host)}.${owner.pid}.${owner.token}.json`;
}

async function publishRecoveryMarker(progressDir, markerPath, data) {
  const temporary = path.join(
    progressDir,
    `${RECOVERY_TMP_PREFIX}${process.pid}.${randomBytes(6).toString('hex')}.tmp`,
  );
  const content = JSON.stringify(data);
  await writeFile(temporary, content, { encoding: 'utf8', flag: 'wx' });
  try {
    const published = await publishWithLink(temporary, markerPath, content);
    if (!published) {
      throw lockError('data-lock-busy', { reason: 'recovery-marker-collision' });
    }
  } finally {
    await safeUnlink(temporary).catch(() => {});
  }
}

async function replaceRecoveryMarker(progressDir, markerPath, data) {
  const temporary = path.join(
    progressDir,
    `${RECOVERY_TMP_PREFIX}${process.pid}.${randomBytes(6).toString('hex')}.tmp`,
  );
  await writeFile(temporary, JSON.stringify(data), { encoding: 'utf8', flag: 'wx' });
  try {
    await rename(temporary, markerPath);
  } catch (error) {
    await safeUnlink(temporary).catch(() => {});
    throw error;
  }
}

async function listRecoveryMarkers(progressDir, host) {
  let names;
  try {
    names = await readdir(progressDir);
  } catch (error) {
    if (error && error.code === 'ENOENT') return [];
    return [{ name: null, path: progressDir, state: 'uncertain', data: null }];
  }
  const items = [];
  for (const name of names) {
    if (!name.startsWith(RECOVERY_PREFIX) || !name.endsWith('.json')) continue;
    if (name.startsWith(RECOVERY_TMP_PREFIX)) continue;
    const filePath = path.join(progressDir, name);
    const record = await readJsonRecord(filePath);
    if (record.kind === 'missing') continue;
    if (record.kind !== 'ok') {
      items.push({ name, path: filePath, state: 'uncertain', data: null });
      continue;
    }
    const state = ownerState(record.value, host);
    if (state === 'dead') {
      items.push({ name, path: filePath, state: 'dead', data: record.value });
    } else if (state === 'unknown') {
      items.push({ name, path: filePath, state: 'uncertain', data: record.value });
    } else if (
      typeof record.value.choosing !== 'boolean'
      || !Number.isInteger(record.value.ticket)
      || record.value.ticket < 0
    ) {
      items.push({ name, path: filePath, state: 'uncertain', data: record.value });
    } else {
      items.push({ name, path: filePath, state: 'alive', data: record.value });
    }
  }
  return items;
}

async function cleanupDeadMarkers(items) {
  for (const item of items) {
    if (item.state === 'dead' && item.path) {
      await safeUnlink(item.path).catch(() => {});
    }
  }
}

/**
 * Lamport bakery over unique per-process marker files. Every marker name is
 * bound to the creator's unique token, so a dead marker can be removed without
 * ever racing with a new owner of the same file name. A live or uncertain
 * marker is never removed and blocks recovery until the shared deadline.
 */
async function withBakeryGuard(progressDir, host, owner, deadline, task) {
  const markerOwner = {
    pid: owner.pid,
    host: owner.host,
    token: `${owner.token}.${randomBytes(6).toString('hex')}`,
    createdAt: owner.createdAt,
  };
  const markerName = recoveryMarkerName(markerOwner);
  const markerPath = path.join(progressDir, markerName);
  let published = false;
  try {
    await publishRecoveryMarker(progressDir, markerPath, {
      ...markerOwner,
      choosing: true,
      ticket: 0,
    });
    published = true;

    const snapshot = await listRecoveryMarkers(progressDir, host);
    await cleanupDeadMarkers(snapshot);
    let maxTicket = 0;
    for (const item of snapshot) {
      if (item.state === 'alive' && item.data && Number.isInteger(item.data.ticket)) {
        maxTicket = Math.max(maxTicket, item.data.ticket);
      }
    }
    const ticket = maxTicket + 1;
    await replaceRecoveryMarker(progressDir, markerPath, {
      ...markerOwner,
      choosing: false,
      ticket,
    });

    let attempt = 0;
    while (true) {
      if (remainingMs(deadline) <= 0) {
        throw lockError('data-lock-busy', { reason: 'recovery-guard-busy' });
      }
      const markers = await listRecoveryMarkers(progressDir, host);
      await cleanupDeadMarkers(markers);
      if (markers.some(item => item.state === 'uncertain')) {
        attempt += 1;
        await sleepUntilDeadline(attempt, deadline);
        continue;
      }
      let blocked = false;
      for (const item of markers) {
        if (item.state !== 'alive' || item.name === markerName) continue;
        if (item.data.choosing) {
          blocked = true;
          break;
        }
        const otherTicket = item.data.ticket;
        if (otherTicket < ticket || (otherTicket === ticket && item.name < markerName)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) return await task();
      attempt += 1;
      await sleepUntilDeadline(attempt, deadline);
    }
  } finally {
    if (published) await safeUnlink(markerPath).catch(() => {});
  }
}

async function removeDeadGuard(progressDir, host, owner, deadline) {
  const guardPath = path.join(progressDir, GUARD_NAME);
  let removed = false;
  await withBakeryGuard(progressDir, host, owner, deadline, async () => {
    const record = await readJsonRecord(guardPath);
    if (record.kind === 'missing') {
      removed = true;
      return;
    }
    // Re-read under the bakery: never unlink based only on an earlier read.
    if (record.kind !== 'ok' || ownerState(record.value, host) !== 'dead') return;
    try {
      await unlink(guardPath);
      removed = true;
    } catch (error) {
      if (error && error.code === 'ENOENT') removed = true;
    }
  });
  return removed;
}

async function withRecoveryGuard(progressDir, host, owner, deadline, task) {
  const guardPath = path.join(progressDir, GUARD_NAME);
  let acquired = false;
  let temporary = null;
  let attempt = 0;
  try {
    while (!acquired) {
      if (remainingMs(deadline) <= 0) {
        throw lockError('data-lock-busy', { reason: 'recovery-guard-busy' });
      }
      try {
        temporary = temporary || await writeTempOwnerFile(progressDir, GUARD_TMP_PREFIX, owner);
        acquired = await publishWithLink(temporary, guardPath, JSON.stringify(owner));
        if (acquired) break;
      } catch (error) {
        if (temporary) await safeUnlink(temporary).catch(() => {});
        temporary = null;
        throw error;
      }
      const record = await readJsonRecord(guardPath);
      if (record.kind === 'missing') continue;
      if (record.kind === 'ok' && ownerState(record.value, host) === 'dead') {
        if (await removeDeadGuard(progressDir, host, owner, deadline)) continue;
      }
      attempt += 1;
      await sleepUntilDeadline(attempt, deadline);
    }
    if (temporary) {
      await safeUnlink(temporary).catch(() => {});
      temporary = null;
    }
    const result = await task();
    return result;
  } finally {
    if (temporary) await safeUnlink(temporary).catch(() => {});
    if (acquired) {
      const record = await readJsonRecord(guardPath);
      if (record.kind === 'ok' && record.value.token === owner.token) {
        await safeUnlink(guardPath).catch(() => {});
      }
    }
  }
}

async function breakStaleLockDir(progressDir, lockPath, expectedOwner, host, guardOwner, deadline) {
  return withRecoveryGuard(progressDir, host, guardOwner, deadline, async () => {
    if (await pathKind(lockPath) !== 'dir') return false;
    const ownerRecord = await readJsonRecord(path.join(lockPath, OWNER_FILE));
    if (expectedOwner) {
      if (
        ownerRecord.kind !== 'ok'
        || !ownerRecord.value.token
        || ownerRecord.value.token !== expectedOwner.token
        || ownerState(ownerRecord.value, host) !== 'dead'
      ) {
        return false;
      }
    } else {
      if (ownerRecord.kind !== 'missing') return false;
      const { live, dead, unknown } = await readClaims(progressDir, host);
      // Only fully valid, proven-dead legacy claims prove the empty lock is
      // abandoned. An empty/unreadable/unknown claim is never proof of death.
      if (live.length > 0 || unknown.length > 0 || dead.length === 0) return false;
    }
    const trash = `${lockPath}.stale.${process.pid}.${randomBytes(4).toString('hex')}`;
    try {
      await rename(lockPath, trash);
    } catch (error) {
      if (error && (error.code === 'ENOENT' || error.code === 'EPERM' || error.code === 'EACCES')) return false;
      throw error;
    }
    const movedRecord = await readJsonRecord(path.join(trash, OWNER_FILE));
    if (expectedOwner) {
      if (
        movedRecord.kind !== 'ok'
        || !movedRecord.value.token
        || movedRecord.value.token !== expectedOwner.token
      ) {
        try {
          await rename(trash, lockPath);
        } catch {
          // A new lock appeared meanwhile; leave the moved directory for inspection.
        }
        return false;
      }
    } else {
      if (movedRecord.kind !== 'missing') {
        try { await rename(trash, lockPath); } catch { /* keep for inspection */ }
        return false;
      }
      const after = await readClaims(progressDir, host);
      if (after.live.length > 0 || after.unknown.length > 0) {
        try { await rename(trash, lockPath); } catch { /* keep for inspection */ }
        return false;
      }
      for (const item of after.dead) {
        const check = await readJsonRecord(item.filePath);
        if (check.kind === 'ok' && ownerState(check.value, host) === 'dead') {
          await safeUnlink(item.filePath).catch(() => {});
        }
      }
    }
    await removeDirQuietly(trash);
    return true;
  });
}

async function inspectLockDir(progressDir, lockPath, host) {
  const ownerRecord = await readJsonRecord(path.join(lockPath, OWNER_FILE));
  if (ownerRecord.kind === 'ok') {
    const state = ownerState(ownerRecord.value, host);
    if (state === 'alive') return { state: 'alive', owner: ownerRecord.value };
    if (state === 'dead') return { state: 'dead-owner', owner: ownerRecord.value };
    return { state: 'uncertain', owner: null };
  }
  if (ownerRecord.kind !== 'missing') return { state: 'uncertain', owner: null };
  const { live, dead, unknown } = await readClaims(progressDir, host);
  if (live.length > 0) return { state: 'alive', owner: live[0].claim };
  if (unknown.length > 0) return { state: 'uncertain', owner: null };
  if (dead.length > 0) return { state: 'dead-claims', owner: null };
  return { state: 'uncertain', owner: null };
}

function normalizedTimeout(options = {}) {
  const configured = Number(options.timeoutMs ?? process.env.CODE_MENTOR_LOCK_TIMEOUT_MS);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_TIMEOUT_MS;
}

async function acquireFileLock(workspacePath, options = {}) {
  const timeoutMs = normalizedTimeout(options);
  const deadline = Number.isFinite(options.deadline) ? options.deadline : Date.now() + timeoutMs;
  const progressDir = path.join(workspacePath, 'progress');
  await mkdir(progressDir, { recursive: true });
  const lockPath = path.join(progressDir, LOCK_NAME);
  const host = hostname();
  const token = `${process.pid}-${Date.now().toString(36)}-${randomBytes(6).toString('hex')}`;
  const owner = { pid: process.pid, host, token, createdAt: new Date().toISOString() };
  const tempDir = path.join(
    progressDir,
    `${TMP_PREFIX}${safeHost(host)}.${process.pid}.${token}`,
  );
  await mkdir(tempDir);
  await writeFile(path.join(tempDir, OWNER_FILE), JSON.stringify(owner), 'utf8');

  let attempt = 0;
  let owned = false;
  let lastHolder = null;
  let lastReason = '';

  try {
    while (!owned) {
      if (remainingMs(deadline) <= 0) {
        throw lockError('data-lock-busy', {
          owner: lastHolder,
          timeoutMs,
          reason: lastReason || 'busy',
        });
      }
      const kind = await pathKind(lockPath);
      if (kind === null) {
        try {
          await rename(tempDir, lockPath);
          owned = true;
          break;
        } catch (error) {
          const code = error && error.code;
          if (!['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES', 'ENOTDIR'].includes(code)) throw error;
          lastReason = 'publish-race';
        }
      } else if (kind === 'file') {
        // A foreign/legacy file lock: never stolen; wait until it disappears.
        lastReason = 'foreign-lock-file';
      } else {
        const state = await inspectLockDir(progressDir, lockPath, host);
        lastHolder = state.owner || null;
        if (state.state === 'dead-owner') {
          const broke = await breakStaleLockDir(progressDir, lockPath, state.owner, host, owner, deadline);
          if (broke) continue;
        } else if (state.state === 'dead-claims') {
          const broke = await breakStaleLockDir(progressDir, lockPath, null, host, owner, deadline);
          if (broke) continue;
        } else if (state.state === 'alive') {
          lastReason = 'locked';
        } else {
          lastReason = 'lock-owner-unreadable';
        }
      }
      attempt += 1;
      await sleepUntilDeadline(attempt, deadline);
    }
  } finally {
    await removeDirQuietly(tempDir).catch(() => {});
  }

  return {
    owner,
    lockPath,
    async release() {
      if (await pathKind(lockPath) !== 'dir') return { released: false, reason: 'lock-lost' };
      const record = await readJsonRecord(path.join(lockPath, OWNER_FILE));
      if (record.kind !== 'ok' || !record.value.token || record.value.token !== token) {
        return { released: false, reason: 'lock-lost' };
      }
      const trash = `${lockPath}.release.${process.pid}.${randomBytes(4).toString('hex')}`;
      try {
        await rename(lockPath, trash);
      } catch (error) {
        if (error && error.code === 'ENOENT') return { released: false, reason: 'lock-lost' };
        throw error;
      }
      await removeDirQuietly(trash);
      return { released: true };
    },
  };
}

async function waitForQueue(previous, deadline, timeoutMs) {
  const left = remainingMs(deadline);
  if (left <= 0) {
    throw lockError('data-lock-busy', { timeoutMs, reason: 'queue-busy' });
  }
  let timer;
  try {
    await Promise.race([
      previous,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(lockError('data-lock-busy', { timeoutMs, reason: 'queue-busy' }));
        }, left);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Run `task` while holding the shared data lock for the workspace. Task callbacks
 * must not call another locking function for the same workspace. Recovery runs
 * inside the lock; `handle.recovery` is available to the task. Writers must
 * check `handle.recovery.blocking` before performing dependent changes.
 */
export async function withDataLock(workspacePath, task, options = {}) {
  const key = path.resolve(String(workspacePath ?? ''));
  const timeoutMs = normalizedTimeout(options);
  const deadline = Number.isFinite(options.deadline) ? options.deadline : Date.now() + timeoutMs;
  const previous = processQueues.get(key) || Promise.resolve();
  const previousSettled = previous.catch(() => {});
  let releaseQueue;
  const gate = new Promise(resolve => { releaseQueue = resolve; });
  const tail = previousSettled.then(() => gate);
  processQueues.set(key, tail);
  let handle;
  try {
    await waitForQueue(previousSettled, deadline, timeoutMs);
    handle = await acquireFileLock(workspacePath, { ...options, deadline, timeoutMs });
    if (options.recover !== false) {
      try {
        handle.recovery = await recoverPending(workspacePath);
      } catch (error) {
        handle.recovery = {
          recovered: 0,
          remaining: null,
          blocking: true,
          issues: [{ action: 'recovery-failed', blocking: true, error: String(error?.message || error) }],
        };
      }
    }
    return await task(handle);
  } finally {
    if (handle) await handle.release().catch(() => {});
    releaseQueue();
    if (processQueues.get(key) === tail) processQueues.delete(key);
  }
}
