import { createHash, randomBytes } from 'node:crypto';
import { link, lstat, mkdir, readFile, readdir, rename, rm, rmdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { normalizeReportPath } from './report-path.js';

/**
 * Recovery journal for multi-file operations (create / delete report).
 * Journal entries live in progress/data-journal.json and are only written while
 * the shared data lock is held (see locking.js). Recovery is idempotent and
 * verifies ownership (operation id, document reportId, linked row, temp file)
 * before removing anything.
 */

export const JOURNAL_FILE_NAME = 'data-journal.json';
export const CORRUPT_JOURNAL_MARKER = 'data-journal.corrupt.json';

function journalFile(workspacePath) {
  return path.join(workspacePath, 'progress', JOURNAL_FILE_NAME);
}

function corruptMarkerFile(workspacePath) {
  return path.join(workspacePath, 'progress', CORRUPT_JOURNAL_MARKER);
}

function emptyJournal() {
  return { version: 1, operations: [] };
}

function validReportRelative(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  return Boolean(normalizeReportPath(value));
}

function safeRelativePath(value) {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim()) return '';
  if (/[\u0000-\u001f]/.test(value)) return '';
  const normalized = value.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return '';
  if (normalized.split('/').some(part => part === '' || part === '.' || part === '..')) return '';
  return normalized;
}

function validCopyRelative(value, directory) {
  const normalized = safeRelativePath(value);
  const prefix = `audits/${directory}/`;
  if (!normalized.startsWith(prefix)) return false;
  const fileName = normalized.slice(prefix.length);
  if (!fileName.endsWith('.md') || fileName.length <= 3) return false;
  if (/[<>:"|?*]/.test(fileName)) return false;
  return true;
}

function validHash(value) {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

function journalTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) return false;
  return !value.startsWith('0000-') && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value.replace(/(\d\d:\d\d:\d\d)Z$/, '$1.000Z');
}

function validRecordField(record) {
  if (record === null || record === undefined) return true;
  if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
  for (const key of ['ts', 'report_path', 'report_id', 'lineText', 'createdAt']) {
    if (record[key] !== undefined && record[key] !== null && typeof record[key] !== 'string') return false;
  }
  if (typeof record.report_path === 'string' && record.report_path !== ''
    && !validReportRelative(record.report_path)) return false;
  if (record.lineIndex !== undefined && record.lineIndex !== null
    && !(Number.isSafeInteger(record.lineIndex) && record.lineIndex >= 0)) return false;
  return true;
}

/**
 * Validate the journal before trusting it. A damaged journal must never be
 * silently replaced by an empty one: writes stay blocked until the operator
 * reconciles it on a copy.
 */
export function validateJournal(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'journal-shape' };
  }
  if (parsed.version !== 1) return { ok: false, reason: 'journal-version' };
  if (!Array.isArray(parsed.operations)) return { ok: false, reason: 'operations-type' };
  const seenIds = new Set();
  const targets = new Set();
  for (const operation of parsed.operations) {
    if (!operation || typeof operation !== 'object' || Array.isArray(operation)) {
      return { ok: false, reason: 'operation-shape' };
    }
    if (typeof operation.id !== 'string' || !operation.id.trim()
      || operation.id.length > 200 || seenIds.has(operation.id)
      || /[\u0000-\u001f]/.test(operation.id)) {
      return { ok: false, reason: 'operation-id' };
    }
    seenIds.add(operation.id);
    if (operation.type !== 'create' && operation.type !== 'delete') {
      return { ok: false, reason: 'operation-type' };
    }
    if (!validReportRelative(operation.reportPath)) return { ok: false, reason: 'operation-report-path' };
    if (operation.schema !== undefined) {
      if (!Number.isInteger(operation.schema) || operation.schema !== 2) {
        return { ok: false, reason: 'operation-schema' };
      }
    }
    const strict = operation.schema === 2;
    if (strict && !journalTime(operation.createdAt)) {
      return { ok: false, reason: 'operation-time' };
    }
    const target = operation.reportPath.toLowerCase();
    if (normalizeReportPath(operation.reportPath) !== operation.reportPath || targets.has(target)
      || !/^[a-zA-Z0-9_-]+$/.test(operation.id)) return { ok: false, reason: 'operation-binding' };
    targets.add(target);
    const row = operation.record;
    if (operation.coverage !== undefined && typeof operation.coverage !== 'boolean') return { ok: false, reason: 'operation-coverage' };
    if (operation.type === 'create') {
      if (operation.stagingPath !== `audits/.staging/${operation.id}.md` || !validCopyRelative(operation.stagingPath, '.staging')) {
        return { ok: false, reason: 'operation-staging-path' };
      }
      if (operation.reportId !== undefined
        && (typeof operation.reportId !== 'string' || operation.reportId.length > 200)) {
        return { ok: false, reason: 'operation-report-id' };
      }
      if (typeof operation.reportId !== 'string' || !operation.reportId.trim()) {
        return { ok: false, reason: 'operation-report-id' };
      }
      if (!row || row.report_path !== operation.reportPath || typeof row.ts !== 'string' || !row.ts.trim()
        || ((strict || row.report_id !== undefined) && row.report_id !== operation.reportId)) {
        return { ok: false, reason: 'operation-record' };
      }
      if (!validHash(operation.contentHash)) {
        return { ok: false, reason: 'operation-content-hash' };
      }
      if (!validRecordField(operation.record)) return { ok: false, reason: 'operation-record' };
    } else {
      if (operation.trashPath !== `audits/.trash/${operation.id}-${operation.reportPath.slice(7)}` || !validCopyRelative(operation.trashPath, '.trash')) {
        return { ok: false, reason: 'operation-trash-path' };
      }
      for (const key of ['documentReportId', 'reportId']) {
        if (operation[key] !== undefined
          && (typeof operation[key] !== 'string' || operation[key].length > 200)) {
          return { ok: false, reason: 'operation-report-id' };
        }
      }
      if (strict && (typeof operation.documentReportId !== 'string' || !operation.documentReportId.trim())) {
        return { ok: false, reason: 'operation-report-id' };
      }
      for (const key of ['documentHash', 'contentHash']) {
        if (operation[key] !== undefined && !validHash(operation[key])) {
          return { ok: false, reason: 'operation-content-hash' };
        }
      }
      if (row !== null && (!row || typeof row.lineText !== 'string' || !row.lineText.trim()
        || (strict && (row.report_path !== operation.reportPath || row.report_id !== operation.documentReportId
          || !Number.isInteger(row.lineIndex))))) return { ok: false, reason: 'operation-record' };
      if (row && strict) {
        let stored;
        try { stored = JSON.parse(row.lineText); } catch { /* rejected below */ }
        if (!stored || typeof stored !== 'object' || Array.isArray(stored)
          || typeof row.ts !== 'string' || !row.ts.trim() || stored.ts !== row.ts || (stored.report_id && stored.report_id !== row.report_id)
          || (stored.report_path && stored.report_path !== row.report_path)) {
          return { ok: false, reason: 'operation-record-link' };
        }
      }
      if (strict && !validHash(operation.documentHash)) {
        return { ok: false, reason: 'operation-content-hash' };
      }
      if (!validRecordField(operation.record)) return { ok: false, reason: 'operation-record' };
    }
  }
  return { ok: true };
}

async function ensureCorruptMarker(workspacePath, reason, rawBytes) {
  const markerPath = corruptMarkerFile(workspacePath);
  try {
    await stat(markerPath);
    return markerPath;
  } catch (error) {
    if (!error || error.code !== 'ENOENT') return markerPath;
  }
  const info = {
    version: 1,
    journalPath: `progress/${JOURNAL_FILE_NAME}`,
    reason,
    journalSha256: createHash('sha256').update(rawBytes).digest('hex'),
    journalSize: Buffer.byteLength(rawBytes ?? '', 'utf8'),
    detectedAt: new Date().toISOString(),
  };
  try {
    await mkdir(path.join(workspacePath, 'progress'), { recursive: true });
    await writeFile(markerPath, `${JSON.stringify(info, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    if (!error || error.code !== 'EEXIST') throw error;
  }
  return markerPath;
}

async function loadJournal(workspacePath) {
  const markerPath = corruptMarkerFile(workspacePath);
  let markerExists = false;
  try {
    await stat(markerPath);
    markerExists = true;
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
  }
  if (markerExists) {
    return {
      journal: emptyJournal(),
      corrupt: true,
      corruptPath: markerPath,
      reason: 'corrupt-marker-present',
    };
  }
  let raw;
  try {
    raw = await readFile(journalFile(workspacePath));
  } catch (error) {
    if (error && error.code === 'ENOENT') return { journal: emptyJournal(), corrupt: false };
    throw error;
  }
  let parsed;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw));
  } catch {
    await ensureCorruptMarker(workspacePath, 'json-parse', raw);
    return { journal: emptyJournal(), corrupt: true, corruptPath: markerPath, reason: 'json-parse' };
  }
  const validation = validateJournal(parsed);
  if (!validation.ok) {
    await ensureCorruptMarker(workspacePath, validation.reason, raw);
    return { journal: emptyJournal(), corrupt: true, corruptPath: markerPath, reason: validation.reason };
  }
  return { journal: { version: 1, operations: [...parsed.operations] }, corrupt: false };
}

export async function readJournal(workspacePath) {
  return (await loadJournal(workspacePath)).journal;
}

async function writeJournal(workspacePath, journal) {
  const directory = path.join(workspacePath, 'progress');
  await mkdir(directory, { recursive: true });
  const target = journalFile(workspacePath);
  const temporary = path.join(directory, `.${JOURNAL_FILE_NAME}.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`);
  await writeFile(temporary, `${JSON.stringify(journal, null, 2)}\n`, 'utf8');
  try {
    await rename(temporary, target);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
}

export async function addJournalOperation(workspacePath, operation) {
  const journal = await readJournal(workspacePath);
  journal.operations = journal.operations.filter(op => op.id !== operation.id);
  journal.operations.push(operation);
  await writeJournal(workspacePath, journal);
}

export async function updateJournalOperation(workspacePath, id, patch) {
  const journal = await readJournal(workspacePath);
  let changed = false;
  journal.operations = journal.operations.map(op => {
    if (op.id !== id) return op;
    changed = true;
    return { ...op, ...patch };
  });
  if (changed) await writeJournal(workspacePath, journal);
}

export async function removeJournalOperation(workspacePath, id) {
  const journal = await readJournal(workspacePath);
  const kept = journal.operations.filter(op => op.id !== id);
  if (kept.length === journal.operations.length) return false;
  await writeJournal(workspacePath, { ...journal, operations: kept });
  return true;
}

export function newOperationId() {
  return `${Date.now().toString(36)}-${randomBytes(6).toString('hex')}`;
}

async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch (error) {
    if (error && error.code === 'ENOENT') return false;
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

/**
 * Publish a completed file without ever replacing an existing destination.
 * A hard link is atomic on one volume and fails with EEXIST when the name is
 * taken; the caller removes the source name afterwards. If hard links are not
 * supported, fail safely instead of falling back to a replacing rename.
 */
export async function publishNoReplace(sourcePath, destinationPath, options = {}) {
  const reportId = typeof options.reportId === 'string' ? options.reportId.trim() : '';
  const contentHash = typeof options.contentHash === 'string' ? options.contentHash : '';
  const ownership = { reportId, contentHash };
  const guarded = Boolean(reportId || contentHash);
  const before = guarded
    ? await verifyOwnedCopy(sourcePath, ownership)
    : { exists: true, owned: true, hash: '' };
  if (guarded && (!before.exists || !before.owned)) {
    // The source name no longer holds our document: never publish someone else's bytes.
    const mismatch = new Error('ownership-mismatch');
    mismatch.code = 'ownership-mismatch';
    throw mismatch;
  }
  try {
    await link(sourcePath, destinationPath);
  } catch (error) {
    if (error && error.code === 'EEXIST') throw error;
    const unsupported = error && ['EPERM', 'ENOTSUP', 'ENOSYS', 'EXDEV', 'EINVAL', 'EMLINK'].includes(error.code);
    if (unsupported) {
      const wrapped = new Error('publish-unsupported');
      wrapped.code = 'publish-unsupported';
      wrapped.cause = error;
      throw wrapped;
    }
    throw error;
  }
  let sourceStillOwned = true;
  if (guarded) {
    const published = await verifyOwnedCopy(destinationPath, ownership);
    if (!published.exists || !published.owned || published.hash !== before.hash) {
      // The name may already point to a replacement. Preserve it on mismatch.
      const mismatch = new Error('ownership-mismatch');
      mismatch.code = 'ownership-mismatch';
      throw mismatch;
    }
    const sourceAfter = await verifyOwnedCopy(sourcePath, ownership);
    sourceStillOwned = sourceAfter.exists && sourceAfter.owned && sourceAfter.hash === before.hash;
  }
  return { destinationPath, contentHash: before.hash || '', sourceStillOwned };
}

async function readScoreEntries(workspacePath) {
  const scoresPath = path.join(workspacePath, 'progress', 'scores.jsonl');
  let source = '';
  try {
    source = await readFile(scoresPath, 'utf8');
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
  }
  const lines = source ? source.split(/\r?\n/) : [];
  const entries = [];
  lines.forEach((line, lineIndex) => {
    const raw = line.trim();
    if (!raw) return;
    try {
      const value = JSON.parse(raw);
      if (value && typeof value === 'object' && !Array.isArray(value)) entries.push({ value, lineIndex });
    } catch {
      // keep broken lines untouched
    }
  });
  return { lines, entries };
}

async function writeScoreLines(workspacePath, lines) {
  const directory = path.join(workspacePath, 'progress');
  await mkdir(directory, { recursive: true });
  const cleaned = [...lines];
  while (cleaned.length > 0 && cleaned[cleaned.length - 1] === '') cleaned.pop();
  const content = cleaned.length > 0 ? `${cleaned.join('\n')}\n` : '';
  const temporary = path.join(directory, `.scores.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`);
  await writeFile(temporary, content, 'utf8');
  await rename(temporary, path.join(directory, 'scores.jsonl'));
}

function scoreRecordMatches(value, operation) {
  if (!value || typeof value !== 'object') return false;
  const reportPath = normalizeReportPath(value.report_path ?? value.reportPath ?? '');
  if (reportPath !== operation.reportPath) return false;
  const ts = operation.record?.ts;
  if (ts !== undefined && value.ts !== ts) return false;
  const expectedId = operation.record?.report_id || operation.reportId || '';
  if (expectedId && value.report_id && value.report_id !== expectedId) return false;
  if (operation.record?.report_id && !value.report_id) return false;
  return true;
}

function findScoreRecord(entries, operation) {
  return entries.findIndex(({ value }) => scoreRecordMatches(value, operation));
}

/** Remove the score line recorded by a create operation, if it still matches. */
async function removeCreatedRecord(workspacePath, operation) {
  const { lines, entries } = await readScoreEntries(workspacePath);
  const index = findScoreRecord(entries, operation);
  if (index < 0) return false;
  lines.splice(entries[index].lineIndex, 1);
  await writeScoreLines(workspacePath, lines);
  return true;
}

/** Resolve a journal-relative path strictly inside the workspace. */
export function resolveJournalPath(workspacePath, relative, expectedPrefix = null) {
  const normalized = safeRelativePath(relative);
  if (!normalized) return null;
  if (expectedPrefix && !normalized.startsWith(expectedPrefix)) return null;
  const root = path.resolve(workspacePath);
  const absolute = path.resolve(root, normalized);
  if (absolute === root || !absolute.startsWith(root + path.sep)) return null;
  return absolute;
}

async function reportMarkerInfo(filePath) {
  try {
    const info = await lstat(filePath);
    if (!info.isFile() || info.isSymbolicLink()) {
      return { exists: true, safe: false, reportId: '', marker: null, hash: '' };
    }
    const raw = await readFile(filePath);
    const text = raw.toString('utf8');
    const hash = createHash('sha256').update(raw).digest('hex');
    const match = /^<!--\s*code-mentor-audit:\s*(\{[\s\S]*?\})\s*-->\s*$/m.exec(text);
    if (!match) return { exists: true, safe: true, reportId: '', marker: null, hash };
    let parsed = null;
    try {
      parsed = JSON.parse(match[1]);
    } catch {
      parsed = null;
    }
    return {
      exists: true,
      safe: true,
      reportId: typeof parsed?.reportId === 'string' ? parsed.reportId.trim() : '',
      marker: parsed,
      hash,
    };
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return { exists: false, safe: true, reportId: '', marker: null, hash: '' };
    }
    return { exists: true, safe: false, reportId: '', marker: null, hash: '' };
  }
}

function ownedBy(info, { reportId = '', contentHash = '' } = {}) {
  if (!info || !info.exists || !info.safe) return false;
  if (!contentHash) return false;
  if (reportId && info.reportId !== reportId) return false;
  if (contentHash && info.hash !== contentHash) return false;
  return true;
}

/**
 * Check that a file is a regular file whose bytes/identity match the owner
 * recorded in the journal operation. A missing or replaced file is never own.
 */
export async function verifyOwnedCopy(filePath, { reportId = '', contentHash = '' } = {}) {
  const info = await reportMarkerInfo(filePath);
  const expectedId = typeof reportId === 'string' ? reportId.trim() : '';
  const expectedHash = typeof contentHash === 'string' ? contentHash : '';
  const owned = info.exists && ownedBy(info, { reportId: expectedId, contentHash: expectedHash });
  return {
    exists: info.exists,
    owned,
    safe: info.safe,
    reportId: info.reportId,
    hash: info.hash,
  };
}

/** Remove a file only when it is still provably our owned copy. */
export async function discardOwnedCopy(filePath, { reportId = '', contentHash = '' } = {}, retainedPath = null) {
  const check = await verifyOwnedCopy(filePath, { reportId, contentHash });
  if (!check.exists) return { removed: false, exists: false, owned: false };
  if (!check.owned) return { removed: false, exists: true, owned: false };
  // Isolate the name before deleting. A substitution between the first
  // check and rename is moved intact and detected by the second check.
  const dir = disposalDirectory(filePath);
  await mkdir(dir, { mode: 0o700 });
  const isolated = path.join(dir, randomBytes(16).toString('hex'));
  try {
    await rename(filePath, isolated);
    const moved = await verifyOwnedCopy(isolated, { reportId, contentHash });
    // Recheck the surviving name after isolation. On a late collision keep
    // both byte sequences and restore the original name exclusively.
    if (!moved.owned || (retainedPath && !(await verifyOwnedCopy(retainedPath, { reportId, contentHash })).owned)) {
      // Never replace a third file. Leave the isolated copy for inspection.
      if (moved.safe && moved.exists) await link(isolated, filePath).catch(() => {});
      return { removed: false, exists: true, owned: false };
    }
    await safeUnlink(isolated);
    return { removed: true, exists: false, owned: true };
  } finally {
    await rmdir(dir).catch(() => {});
  }
}

function disposalDirectory(filePath) {
  const key = createHash('sha256').update(path.basename(filePath)).digest('hex');
  return path.join(path.dirname(filePath), '.discard-' + key);
}

// A crash or EACCES may leave a private removal directory. It never
// authorizes deleting anything except the exact bytes in this operation.
async function resumeDiscard(filePath, owner, restore = true) {
  const dir = disposalDirectory(filePath);
  try {
    const info = await lstat(dir);
    if (!info.isDirectory() || info.isSymbolicLink()) return false;
  } catch (error) {
    if (error.code === 'ENOENT') return true;
    throw error;
  }
  const names = await readdir(dir);
  if (names.length > 1) return false;
  if (names.length) {
    if (!/^[a-f0-9]{32}$/.test(names[0])) return false;
    const isolated = path.join(dir, names[0]);
    if (!(await verifyOwnedCopy(isolated, owner)).owned) return false;
    // Put the verified name back before evaluating transaction state.
    // This can be the last copy if the other name disappeared during a crash.
    const current = await verifyOwnedCopy(filePath, owner);
    if (current.exists && !current.owned) return false;
    if (!current.exists && restore) await publishNoReplace(isolated, filePath, owner);
    await safeUnlink(isolated);
  }
  await rmdir(dir);
  return true;
}

async function reportIdOfFile(filePath) {
  const info = await reportMarkerInfo(filePath);
  return info.reportId || (info.exists ? '' : null);
}

async function purgeCoverage(workspacePath, reportPath, documentReportId = '') {
  const file = path.join(workspacePath, 'progress', 'audit-coverage.json');
  let raw;
  try {
    raw = await readFile(file, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return;
    throw error;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('coverage-invalid');
  }
  const projects = parsed && typeof parsed.projects === 'object' && parsed.projects ? parsed.projects : {};
  let changed = false;
  for (const key of Object.keys(projects)) {
    const entry = projects[key];
    if (!entry || typeof entry !== 'object' || !entry.files || typeof entry.files !== 'object') continue;
    for (const filePath of Object.keys(entry.files)) {
      const audits = Array.isArray(entry.files[filePath]?.audits) ? entry.files[filePath].audits : [];
      const kept = audits.filter(event => {
        if (normalizeReportPath(event?.reportPath ?? event?.report_path) !== reportPath) return true;
        if (documentReportId && event?.reportId && event.reportId !== documentReportId) return true;
        return false;
      });
      if (kept.length === audits.length) continue;
      changed = true;
      if (kept.length === 0) delete entry.files[filePath];
      else entry.files[filePath] = { audits: kept };
    }
    if (Object.keys(entry.files).length === 0) delete projects[key];
  }
  if (!changed) return;
  const directory = path.join(workspacePath, 'progress');
  const temporary = path.join(directory, `.audit-coverage.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`);
  await writeFile(temporary, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
  await rename(temporary, file);
}

async function removeDirIfEmpty(dir) {
  try {
    const names = await readdir(dir);
    if (names.length === 0) await rm(dir, { recursive: false });
  } catch {
    // ignore missing/non-empty service directories
  }
}

function issue(operation, type, action, extra = {}) {
  return { id: operation.id, type, action, ...extra };
}

async function conflictingRows(workspacePath, entries, operation, expectedId, hasRecord) {
  // Reintroduce a missing descriptor for the notes/date fallback. During
  // recovery its document may still be in trash or staging.
  if (!hasRecord && entries.length) {
    const history = await import('./history.js');
    const descriptors = (await history.listReportDescriptorsForLinks(workspacePath))
      .filter(item => item.reportPath !== operation.reportPath);
    descriptors.push({ reportPath: operation.reportPath, reportId: expectedId,
      info: history.reportFileInfo(path.basename(operation.reportPath)) });
    const link = history.resolveReportLinks(descriptors, entries).get(operation.reportPath);
    if (link && link.status !== 'none') return true;
  }
  const related = entries.filter(({ value }) =>
    normalizeReportPath(value.report_path ?? value.reportPath) === operation.reportPath
    || (expectedId && (value.report_id ?? value.reportId) === expectedId));
  return related.length > 0 && (!hasRecord || related.length !== 1);
}

async function recoverCreate(workspacePath, operation, results) {
  const expectedId = typeof operation.reportId === 'string' ? operation.reportId.trim() : '';
  const expectedHash = typeof operation.contentHash === 'string'
    ? operation.contentHash
    : (typeof operation.documentHash === 'string' ? operation.documentHash : '');
  if (!expectedHash) {
    // A legacy/incomplete operation does not prove ownership of any copy.
    results.issues.push(issue(operation, 'create', 'unproven-ownership', { blocking: true }));
    return false;
  }
  const finalPath = resolveJournalPath(workspacePath, operation.reportPath);
  const stagingPath = resolveJournalPath(workspacePath, operation.stagingPath);
  if (!finalPath || !stagingPath) {
    results.issues.push(issue(operation, 'create', 'unsafe-path', { blocking: true }));
    return false;
  }
  const ownership = { reportId: expectedId, contentHash: expectedHash };
  if (!await resumeDiscard(stagingPath, ownership)) {
    results.issues.push(issue(operation, 'create', 'conflict-staging', { blocking: true }));
    return false;
  }
  const [finalInfo, stagingInfo, scoreState] = await Promise.all([
    reportMarkerInfo(finalPath),
    reportMarkerInfo(stagingPath),
    readScoreEntries(workspacePath),
  ]);
  const recordIndex = findScoreRecord(scoreState.entries, operation);
  const hasRecord = recordIndex >= 0;
  if (await conflictingRows(workspacePath, scoreState.entries, operation, expectedId, hasRecord)) {
    results.issues.push(issue(operation, operation.type, 'conflict-record', { blocking: true }));
    return false;
  }
  const finalOwn = finalInfo.exists && ownedBy(finalInfo, ownership);
  const stagingOwn = stagingInfo.exists && ownedBy(stagingInfo, ownership);
  const removeStagingOwned = async () => {
    try {
      const cleanup = await discardOwnedCopy(stagingPath, ownership, hasRecord ? finalPath : null);
      if (cleanup.exists) {
        results.issues.push(issue(operation, 'create', 'conflict-staging', { blocking: true }));
        return false;
      }
      return true;
    } catch {
      results.issues.push(issue(operation, 'create', 'cleanup-pending', { blocking: false }));
      return false;
    }
  };

  if (hasRecord) {
    if (finalInfo.exists) {
      if (!finalOwn) {
        // The committed document is not at its final name (foreign/manual file or
        // a different report/content): keep every copy and never drop the row.
        results.issues.push(issue(operation, 'create', 'conflict-final', { blocking: true }));
        return false;
      }
      if (stagingInfo.exists) {
        if (!stagingOwn) {
          results.issues.push(issue(operation, 'create', 'conflict-staging', { blocking: true }));
          return false;
        }
        if (!await removeStagingOwned()) return false;
      }
      await removeDirIfEmpty(path.join(workspacePath, 'audits', '.staging'));
      return true;
    }
    if (stagingInfo.exists) {
      if (!stagingOwn) {
        results.issues.push(issue(operation, 'create', 'conflict-staging', { blocking: true }));
        return false;
      }
      try {
        await publishNoReplace(stagingPath, finalPath, ownership);
      } catch (error) {
        if (error?.code === 'publish-unsupported') {
          results.issues.push(issue(operation, 'create', 'publish-unsupported', { blocking: true }));
        } else if (error?.code === 'EEXIST') {
          results.issues.push(issue(operation, 'create', 'conflict-final', { blocking: true }));
        } else if (error?.code === 'ownership-mismatch') {
          results.issues.push(issue(operation, 'create', 'conflict-staging', { blocking: true }));
        } else {
          results.issues.push(issue(operation, 'create', 'finalize-pending', { blocking: false }));
        }
        return false;
      }
      const published = await reportMarkerInfo(finalPath);
      if (!ownedBy(published, ownership)) {
        results.issues.push(issue(operation, 'create', 'conflict-final', { blocking: true }));
        return false;
      }
      if (!await removeStagingOwned()) return false;
      await removeDirIfEmpty(path.join(workspacePath, 'audits', '.staging'));
      return true;
    }
    // The score row is committed but both document copies are gone: conflict,
    // never silently remove the only remaining trace (the score row).
    results.issues.push(issue(operation, 'create', 'missing-both', { blocking: true }));
    return false;
  }

  // Not committed: remove only provably our temporary staging copy.
  if (stagingInfo.exists && !stagingOwn) {
    results.issues.push(issue(operation, 'create', 'conflict-staging', { blocking: true }));
    return false;
  }
  if (finalOwn) {
    results.issues.push(issue(operation, 'create', 'conflict-final', { blocking: true }));
    return false;
  }
  if (stagingOwn && !await removeStagingOwned()) return false;
  if (finalInfo.exists) {
    results.issues.push(issue(operation, 'create', 'preserved-foreign-final', { blocking: false }));
  }
  await removeDirIfEmpty(path.join(workspacePath, 'audits', '.staging'));
  return true;
}

async function recoverDelete(workspacePath, operation, results) {
  const rawId = operation.documentReportId ?? operation.reportId ?? operation.record?.report_id ?? '';
  const expectedId = typeof rawId === 'string' ? rawId.trim() : '';
  const expectedHash = typeof operation.documentHash === 'string'
    ? operation.documentHash
    : (typeof operation.contentHash === 'string' ? operation.contentHash : '');
  const originalPath = resolveJournalPath(workspacePath, operation.reportPath);
  const trashPath = resolveJournalPath(workspacePath, operation.trashPath);
  if (!originalPath || !trashPath) {
    results.issues.push(issue(operation, 'delete', 'unsafe-path', { blocking: true }));
    return false;
  }
  const ownership = { reportId: expectedId, contentHash: expectedHash };
  const scoreState = await readScoreEntries(workspacePath);
  let hasRecord = false;
  if (!expectedHash) {
    results.issues.push(issue(operation, 'delete', 'conflict-trash', { blocking: true }));
    return false;
  }
  if (operation.record) {
    if (typeof operation.record.lineText === 'string' && operation.record.lineText) {
      hasRecord = scoreState.lines.includes(operation.record.lineText);
    } else {
      hasRecord = scoreState.entries.some(({ value }) => {
        return normalizeReportPath(value.report_path ?? value.reportPath ?? '') === operation.reportPath
          && value.ts === operation.record.ts
          && (!expectedId || !value.report_id || value.report_id === expectedId);
      });
    }
  }
  if (await conflictingRows(workspacePath, scoreState.entries, operation, expectedId, hasRecord)) {
    results.issues.push(issue(operation, operation.type, 'conflict-record', { blocking: true }));
    return false;
  }
  if (!await resumeDiscard(trashPath, ownership, hasRecord) || !await resumeDiscard(originalPath, ownership)) {
    results.issues.push(issue(operation, 'delete', 'conflict-trash', { blocking: true }));
    return false;
  }
  const [finalInfo, trashInfo] = await Promise.all([reportMarkerInfo(originalPath), reportMarkerInfo(trashPath)]);
  const finalOwn = finalInfo.exists && ownedBy(finalInfo, ownership);
  const trashOwn = trashInfo.exists && ownedBy(trashInfo, ownership);
  const removeTrashOwned = async () => {
    try {
      const cleanup = await discardOwnedCopy(trashPath, ownership, hasRecord || !operation.record && finalOwn ? originalPath : null);
      if (cleanup.exists) {
        results.issues.push(issue(operation, 'delete', 'conflict-trash', { blocking: true }));
        return false;
      }
      return true;
    } catch {
      results.issues.push(issue(operation, 'delete', 'cleanup-pending', { blocking: false }));
      return false;
    }
  };
  const purgeOwnedCoverage = async () => {
    try {
      await purgeCoverage(workspacePath, operation.reportPath, expectedId);
      return true;
    } catch {
      results.issues.push(issue(operation, 'delete', 'cleanup-pending', { blocking: false }));
      return false;
    }
  };

  if (trashInfo.exists && !trashOwn && !finalOwn) {
    results.issues.push(issue(operation, 'delete', 'conflict-trash', { blocking: true }));
    return false;
  }

  if (finalInfo.exists && !trashInfo.exists) {
    if (operation.record && hasRecord) {
      if (finalOwn) {
        // Rename did not happen (or was rolled back): nothing to finish.
        return true;
      }
      // The row is still linked but the final name no longer holds our
      // document. Keep the row, the file and the journal for the operator.
      results.issues.push(issue(operation, 'delete', 'conflict-final', { blocking: true }));
      return false;
    }
    if (operation.record && !hasRecord) {
      // Commit already removed the row. The existing final may be a new file
      // with the same name: never delete it. Finish only our coverage cleanup.
      if (finalOwn) {
        results.issues.push(issue(operation, 'delete', 'conflict-final', { blocking: true }));
        return false;
      }
      if (!await purgeOwnedCoverage()) return false;
      return true;
    }
    // Document without a linked row: rename did not happen, leave the manual file.
    return true;
  }

  if (finalInfo.exists && trashInfo.exists) {
    if (finalOwn) {
      if (!trashOwn) {
        results.issues.push(issue(operation, 'delete', 'conflict-trash', { blocking: true }));
        return false;
      }
      if (operation.record && hasRecord) {
        // Not committed: keep the final copy, drop only our duplicate trash.
        if (!await removeTrashOwned()) return false;
        await removeDirIfEmpty(path.join(workspacePath, 'audits', '.trash'));
        return true;
      }
      // Both names after an interrupted link of a rowless document mean no commit.
      if (!operation.record) return removeTrashOwned();
      results.issues.push(issue(operation, 'delete', 'conflict-final', { blocking: true }));
      return false;
    }
    if (operation.record && hasRecord) {
      // A foreign/new document occupies the name while our document is in trash
      // and the row is still present: preserve both and stop.
      results.issues.push(issue(operation, 'delete', 'conflict-final', { blocking: true }));
      return false;
    }
    // Committed deletion, but a new same-name document appeared: remove only
    // our trash and old coverage (matched by reportId).
    if (!trashOwn) {
      results.issues.push(issue(operation, 'delete', 'conflict-trash', { blocking: true }));
      return false;
    }
    if (!await removeTrashOwned()) return false;
    if (!await purgeOwnedCoverage()) return false;
    await removeDirIfEmpty(path.join(workspacePath, 'audits', '.trash'));
    return true;
  }

  if (!finalInfo.exists && trashInfo.exists) {
    if (!trashOwn) {
      results.issues.push(issue(operation, 'delete', 'conflict-trash', { blocking: true }));
      return false;
    }
    if (operation.record && hasRecord) {
      // Not committed: restore the document.
      try {
        await publishNoReplace(trashPath, originalPath, ownership);
      } catch (error) {
        if (error?.code === 'EEXIST') {
          results.issues.push(issue(operation, 'delete', 'conflict-final', { blocking: true }));
        } else if (error?.code === 'ownership-mismatch') {
          results.issues.push(issue(operation, 'delete', 'conflict-trash', { blocking: true }));
        } else {
          results.issues.push(issue(operation, 'delete', 'restore-pending', { blocking: true }));
        }
        return false;
      }
      const restored = await verifyOwnedCopy(originalPath, ownership);
      if (!restored.exists || !restored.owned) {
        results.issues.push(issue(operation, 'delete', 'conflict-final', { blocking: true }));
        return false;
      }
      if (!await removeTrashOwned()) return false;
      await removeDirIfEmpty(path.join(workspacePath, 'audits', '.trash'));
      return true;
    }
    // Committed: drop our trash and our coverage events, then finish.
    if (!await removeTrashOwned()) return false;
    if (!await purgeOwnedCoverage()) return false;
    await removeDirIfEmpty(path.join(workspacePath, 'audits', '.trash'));
    return true;
  }

  // Neither copy exists.
  if (operation.record && hasRecord) {
    // Document lost while the linked row still exists: never silently remove it.
    results.issues.push(issue(operation, 'delete', 'missing-both', { blocking: true }));
    return false;
  }
  // Committed cleanup: purge our coverage events, then drop the journal entry.
  if (!await purgeOwnedCoverage()) return false;
  await removeDirIfEmpty(path.join(workspacePath, 'audits', '.trash'));
  return true;
}

/**
 * Apply recovery rules to every pending journal operation. Must be called while
 * the shared data lock is held. Returns a report for diagnostics/tests:
 *   { recovered, remaining, issues, blocking, corrupt }
 */
export function recoveryWarning(state) {
  return Boolean(state && (state.corrupt || state.blocking || state.remaining > 0 || state.issues?.length));
}

export async function recoverPending(workspacePath) {
  const { journal, corrupt, corruptPath } = await loadJournal(workspacePath);
  const results = { recovered: 0, remaining: 0, issues: [], blocking: false, corrupt: Boolean(corrupt) };
  if (corrupt) {
    results.issues.push({
      action: 'journal-corrupt-preserved',
      blocking: true,
      ...(corruptPath ? { path: path.basename(corruptPath) } : {}),
    });
  }
  if (journal.operations.length === 0) {
    results.remaining = 0;
    results.blocking = results.issues.some(item => item.blocking);
    return results;
  }
  for (const operation of [...journal.operations]) {
    let done = false;
    try {
      if (operation.type === 'create') {
        done = await recoverCreate(workspacePath, operation, results);
        if (done && operation.coverage && findScoreRecord((await readScoreEntries(workspacePath)).entries, operation) >= 0) {
          const { recoverCoverageUnlocked } = await import('./coverage.js');
          await recoverCoverageUnlocked(workspacePath, operation);
        }
      } else if (operation.type === 'delete') {
        done = await recoverDelete(workspacePath, operation, results);
      } else {
        done = true;
      }
      if (done) {
        await removeJournalOperation(workspacePath, operation.id);
        results.recovered += 1;
      }
    } catch (error) {
      results.issues.push(issue(operation, operation.type, 'recovery-error', {
        blocking: true,
        error: String(error?.message || error),
      }));
    }
  }
  const after = await readJournal(workspacePath);
  results.remaining = after.operations.length;
  results.blocking = results.blocking || results.issues.some(item => item.blocking);
  return results;
}
