import { createHash, randomBytes } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { redactSensitiveText } from './evidence.js';
import { withDataLock } from './locking.js';
import { normalizeReportPath } from './report-path.js';

export const COVERAGE_FILE_NAME = 'audit-coverage.json';
const HASH_RE = /^[0-9a-f]{64}$/i;

function emptyStore() {
  return { version: 1, projects: {} };
}

/** Canonical project key: absolute path, forward slashes, case-insensitive on Windows. */
export function projectCoverageKey(projectPath) {
  const resolved = path.resolve(String(projectPath ?? ''));
  let normalized = resolved.split(path.sep).join('/').replace(/\/+$/, '');
  if (!normalized) normalized = '/';
  const canonical = process.platform === 'win32' ? normalized.toLowerCase() : normalized;
  // Keep legacy keys for ordinary paths. A redacted label is not an identity.
  const variants = process.platform === 'win32'
    ? [resolved, resolved.toLowerCase(), resolved.toLowerCase().replace(/[a-z]/g, ch => ch.toUpperCase())]
    : [canonical];
  if (variants.some(value => redactSensitiveText(value) !== value)) {
    return 'sha256:' + createHash('sha256').update(canonical).digest('hex');
  }
  return canonical;
}

// The label and full identity must agree even when only the saved marker is available.
export function coverageLabel(projectPath, key = projectCoverageKey(projectPath)) {
  if (!key.startsWith('sha256:')) return projectPath;
  const native = path.resolve(projectPath);
  if (redactSensitiveText(native) === native && projectCoverageKey(native) === key) return projectPath;
  return '[скрыто sha256:' + key.slice(7, 23) + ']';
}

function displayPath(projectPath) {
  return path.resolve(String(projectPath ?? '')).split(path.sep).join('/');
}

function coverageFile(workspacePath) {
  return path.join(workspacePath, 'progress', COVERAGE_FILE_NAME);
}

async function readCoverageStore(workspacePath) {
  let raw;
  try {
    raw = await readFile(coverageFile(workspacePath), 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return emptyStore();
    throw error;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('coverage-invalid');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('coverage-invalid');
  const projects = parsed.projects && typeof parsed.projects === 'object' && !Array.isArray(parsed.projects)
    ? parsed.projects
    : {};
  return { version: 1, projects };
}

async function writeCoverageStore(workspacePath, store) {
  const directory = path.join(workspacePath, 'progress');
  await mkdir(directory, { recursive: true });
  const target = coverageFile(workspacePath);
  const temporary = path.join(
    directory,
    `.${COVERAGE_FILE_NAME}.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`,
  );
  await writeFile(temporary, `${JSON.stringify(store, null, 2)}\n`, 'utf8');
  await rename(temporary, target);
}

function normalizeEvent(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const reportPath = normalizeReportPath(raw.reportPath ?? raw.report_path);
  if (!reportPath) return null;
  const auditedAt = typeof raw.auditedAt === 'string' ? raw.auditedAt : '';
  const hash = typeof raw.hash === 'string' && HASH_RE.test(raw.hash) ? raw.hash.toLowerCase() : '';
  const reportId = typeof raw.reportId === 'string' && raw.reportId.trim() ? raw.reportId.trim() : '';
  const event = {
    reportPath,
    auditedAt,
    hash,
    ...(reportId ? { reportId } : {}),
  };
  if (!hash || raw.legacy === true) event.legacy = true;
  if (Number.isFinite(raw.reportMtimeMs)) event.reportMtimeMs = raw.reportMtimeMs;
  return event;
}

function sortEvents(events) {
  return events.sort((a, b) => {
    const timeDiff = (Date.parse(b.auditedAt) || 0) - (Date.parse(a.auditedAt) || 0);
    if (timeDiff) return timeDiff;
    return Number(Boolean(b.hash)) - Number(Boolean(a.hash));
  });
}

function normalizedEvents(rawEvents) {
  if (!Array.isArray(rawEvents)) return [];
  return sortEvents(rawEvents.map(normalizeEvent).filter(Boolean));
}

function projectEntry(store, projectPath, key = projectCoverageKey(projectPath)) {
  const label = coverageLabel(displayPath(projectPath), key);
  let entry = store.projects[key];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    entry = { path: label, files: {} };
    store.projects[key] = entry;
  }
  if (!entry.files || typeof entry.files !== 'object' || Array.isArray(entry.files)) entry.files = {};
  if (!entry.path) entry.path = label;
  return entry;
}

/**
 * Remember that the files were included in a saved audit report. Every file
 * gets its content hash at audit start, so later edits can be detected.
 */
export async function recordAuditCoverage(workspacePath, payload) {
  return withDataLock(workspacePath, async handle => {
    if (handle.recovery?.blocking) {
      throw Object.assign(new Error('recovery-conflict'), { code: 'recovery-conflict', recovery: handle.recovery });
    }
    return recordUnlocked(workspacePath, payload);
  });
}

export async function recoverCoverageUnlocked(workspacePath, operation) {
  const raw = await readFile(path.join(workspacePath, operation.reportPath));
  const marker = parseStructuredMarker(raw.toString('utf8'));
  if (marker?.version !== 2 || marker.reportId !== operation.reportId
    || createHash('sha256').update(raw).digest('hex') !== operation.contentHash) {
    throw new Error('coverage-identity-mismatch');
  }
  return recordUnlocked(workspacePath, { ...marker, reportPath: operation.reportPath }, marker.projectKey);
}

async function recordUnlocked(workspacePath, payload, recoveredKey) {
  const projectPath = typeof payload?.projectPath === 'string' ? payload.projectPath : '';
  const reportPath = normalizeReportPath(payload?.reportPath);
  const reportId = typeof payload?.reportId === 'string' && payload.reportId.trim()
    ? payload.reportId.trim()
    : '';
  const auditedAt = typeof payload?.auditedAt === 'string' && payload.auditedAt
    ? payload.auditedAt
    : new Date().toISOString();
  const files = Array.isArray(payload?.files) ? payload.files : [];
  if (!projectPath || !reportPath) throw new Error('invalid-coverage-request');
  // A coverage entry must agree with the structured identity of the saved
  // report itself: project, id and the exact snapshot (path + hash) per file.
  let reportText;
  try {
    reportText = await readFile(path.join(workspacePath, reportPath), 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') return { recorded: 0, reportPath, pending: true };
    throw error;
  }
  const marker = parseStructuredMarker(reportText);
  const normalized = [];
  for (const file of files) {
    const relative = typeof file === 'string' ? file : file?.path;
    if (typeof relative !== 'string' || !relative.trim()) continue;
    const hash = typeof file?.hash === 'string' && HASH_RE.test(file.hash) ? file.hash.toLowerCase() : '';
    normalized.push({ filePath: relative.replace(/\\/g, '/'), hash });
  }
  const key = recoveredKey ?? projectCoverageKey(projectPath);
  if (reportId || marker?.version === 2) {
    const mismatch = new Error('coverage-identity-mismatch');
    mismatch.code = 'coverage-identity-mismatch';
    if (!marker || marker.invalid || marker.version !== 2 || (reportId && marker.reportId !== reportId)) throw mismatch;
    if (marker.projectKey !== key) throw mismatch;
    const snapshot = new Map(marker.files.map(item => [item.path, item.hash]));
    if (normalized.some(({ filePath, hash }) => !hash || snapshot.get(filePath) !== hash)) throw mismatch;
  }
  const store = await readCoverageStore(workspacePath);
  const entry = projectEntry(store, projectPath, key);
  let recorded = 0;
  for (const { filePath, hash } of normalized) {
    const previous = normalizedEvents(entry.files[filePath]?.audits)
      .filter(event => !(event.reportPath === reportPath
        && (!reportId || !event.reportId || event.reportId === reportId)));
    const next = {
      reportPath,
      ...(reportId ? { reportId } : {}),
      auditedAt,
      hash,
      ...(hash ? {} : { legacy: true }),
    };
    previous.push(next);
    entry.files[filePath] = { audits: sortEvents(previous) };
    recorded += 1;
  }
  if (recorded > 0) await writeCoverageStore(workspacePath, store);
  return { recorded, reportPath };
}

/** Forget the files attributed to a deleted report; older audits remain. */
export async function removeReportCoverageUnlocked(workspacePath, reportPathValue, documentReportId = '') {
  const reportPath = normalizeReportPath(reportPathValue);
  if (!reportPath) throw new Error('invalid-report');
  const store = await readCoverageStore(workspacePath);
  let removed = 0;
  let changed = false;
  for (const key of Object.keys(store.projects)) {
    const entry = store.projects[key];
    if (!entry || typeof entry !== 'object' || !entry.files || typeof entry.files !== 'object') continue;
    for (const filePath of Object.keys(entry.files)) {
      const events = normalizedEvents(entry.files[filePath]?.audits);
      const kept = events.filter(event => {
        if (event.reportPath !== reportPath) return true;
        if (documentReportId && event.reportId && event.reportId !== documentReportId) return true;
        return false;
      });
      if (kept.length === events.length) continue;
      removed += events.length - kept.length;
      changed = true;
      if (kept.length === 0) delete entry.files[filePath];
      else entry.files[filePath] = { audits: kept };
    }
    if (Object.keys(entry.files).length === 0) delete store.projects[key];
  }
  if (changed) await writeCoverageStore(workspacePath, store);
  return { removed, reportPath };
}

/** Forget the files attributed to a deleted report; older audits remain. */
export async function removeReportCoverage(workspacePath, reportPathValue, documentReportId = '') {
  return withDataLock(workspacePath, async handle => {
    if (handle.recovery?.blocking) {
      const error = new Error('recovery-conflict');
      error.code = 'recovery-conflict';
      error.recovery = handle.recovery;
      throw error;
    }
    return removeReportCoverageUnlocked(workspacePath, reportPathValue, documentReportId);
  });
}

/**
 * Parse the structured comment written by buildAuditMarkdown(). Version 2
 * stores the project path, audit time, report id and the exact snapshot of
 * checked files with their content hashes, so coverage never depends on the
 * model's free-form Markdown.
 */
function parseStructuredMarker(text) {
  const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/);
  for (let index = 0; index < Math.min(lines.length, 5); index += 1) {
    const line = lines[index].trim();
    if (!line) continue;
    const match = /^<!--\s*code-mentor-audit:\s*(\{.*\})\s*-->$/.exec(line);
    if (!match) return null;
    let data;
    try {
      data = JSON.parse(match[1]);
    } catch {
      return { invalid: true };
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { invalid: true };
    if (data.version === 1) {
      return typeof data.reportId === 'string' && data.reportId.trim()
        ? { version: 1, reportId: data.reportId.trim() }
        : { invalid: true };
    }
    if (!Number.isInteger(data.version) || data.version !== 2) return { invalid: true };
    const reportId = typeof data.reportId === 'string' ? data.reportId.trim() : '';
    const projectPath = typeof data.projectPath === 'string' ? data.projectPath.trim() : '';
    const auditedAt = typeof data.auditedAt === 'string' ? data.auditedAt.trim() : '';
    if (!reportId || !projectPath || !auditedAt || !Array.isArray(data.files)) return { invalid: true };
    const files = [];
    const seen = new Set();
    for (const item of data.files) {
      if (!item || typeof item !== 'object') return { invalid: true };
      const filePath = typeof item.path === 'string' ? item.path.replace(/\\/g, '/') : '';
      const hash = typeof item.hash === 'string' && HASH_RE.test(item.hash) ? item.hash.toLowerCase() : '';
      if (!filePath.trim() || !hash || seen.has(filePath)) return { invalid: true };
      seen.add(filePath);
      const ranges = Array.isArray(item.ranges)
        ? [...new Set(item.ranges.filter(range => typeof range === 'string' && range.trim()))]
        : [];
      files.push({ path: filePath, hash, ranges });
    }
    if (!('projectKey' in data) && /^\[скрыто sha256:[a-f0-9]{16}\]$/.test(projectPath)) return { invalid: true };
    const projectKey = data.projectKey ?? projectCoverageKey(projectPath);
    if ('projectKey' in data && (typeof data.projectKey !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(projectKey)
      || coverageLabel(projectPath, projectKey) !== projectPath)) return { invalid: true };
    return { version: 2, reportId, projectPath, projectKey, auditedAt, files };
  }
  return null;
}

/**
 * Legacy reports (before structured metadata) are recognised only by their
 * expected service header. The file list ends at the separator, the next
 * section or the first line that does not match the list format, so a model
 * repeating a heading or showing an example cannot add paths.
 */
function parseLegacyReport(text, reportStat) {
  const rawLines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/);
  let index = 0;
  while (index < rawLines.length && !rawLines[index].trim()) index += 1;
  if (index >= rawLines.length) return null;
  const zhReport = /^#\s+项目审计：「[^」]+」\s*$/.test(rawLines[index].trim());
  if (!zhReport && !/^#\s+Аудит проекта «[^»]+»\s*$/.test(rawLines[index].trim())) return null;
  index += 1;
  let date = '';
  let projectPath = '';
  let declared = null;
  let serviceHeader = false;
  let sectionIndex = -1;
  for (; index < rawLines.length; index += 1) {
    const line = rawLines[index].trim();
    if (!line) continue;
    if (/^##\s+/.test(line)) {
      if (line === '## Файлы, переданные на проверку' || line === '## 提交审查的文件') sectionIndex = index;
      break;
    }
    if (/^---\s*$/.test(line) || /^```/.test(line)) break;
    const dateMatch = /^- Дата:\s*(\S+)\s*$/.exec(line) || /^- 日期：\s*(\S+)\s*$/.exec(line);
    if (dateMatch) {
      date = dateMatch[1];
      serviceHeader = true;
      continue;
    }
    const pathMatch = /^- Папка проекта:\s*`([^`]+)`\s*$/.exec(line)
      || /^- Папка проекта:\s*(.+?)\s*$/.exec(line)
      || /^- 项目文件夹：\s*`([^`]+)`\s*$/.exec(line)
      || /^- 项目文件夹：\s*(.+?)\s*$/.exec(line);
    if (pathMatch) {
      projectPath = pathMatch[1].trim();
      serviceHeader = true;
      continue;
    }
    const countMatch = /^- Файлов передано на проверку:\s*(\d+)\s*$/.exec(line)
      || /^- 提交审查的文件数：\s*(\d+)\s*$/.exec(line);
    if (countMatch) {
      declared = Number(countMatch[1]);
      serviceHeader = true;
      continue;
    }
    if (/^- (Фокус|Режим):/.test(line) || /^- (关注点|模式)：/.test(line)) {
      serviceHeader = true;
      continue;
    }
    // A foreign line in the service header ends the reliable header.
    break;
  }
  if (sectionIndex < 0 || !serviceHeader || !projectPath) return null;
  const files = [];
  for (index = sectionIndex + 1; index < rawLines.length; index += 1) {
    const line = rawLines[index].trim();
    if (!line) continue;
    if (/^---\s*$/.test(line) || /^##\s+/.test(line) || /^```/.test(line)) break;
    const match = /^- `([^`]+)`(?:\s+\((?:строки|第)[^)]*\))?\s*$/.exec(line);
    if (!match) break;
    const filePath = match[1].replace(/\\/g, '/');
    if (filePath) files.push(filePath);
  }
  const unique = [...new Set(files)];
  if (declared !== null && declared !== unique.length) return { invalid: true };
  return {
    version: 1,
    projectPath,
    auditedAt: date || reportStat.mtime.toISOString(),
    reportMtimeMs: reportStat.mtimeMs,
    files: unique.map(filePath => ({ path: filePath, hash: '' })),
  };
}

function parseReportDocument(text, reportStat) {
  const marker = parseStructuredMarker(text);
  if (marker && marker.invalid) return null;
  if (marker && marker.version === 2) {
    return {
      version: 2,
      reportId: marker.reportId,
      projectPath: marker.projectPath,
      projectKey: marker.projectKey,
      auditedAt: marker.auditedAt,
      reportMtimeMs: reportStat.mtimeMs,
      files: marker.files,
    };
  }
  const legacy = parseLegacyReport(text, reportStat);
  if (!legacy || legacy.invalid) return null;
  if (marker && marker.version === 1) legacy.reportId = marker.reportId;
  return legacy;
}

function reportProjectPath(text) {
  const marker = parseStructuredMarker(text);
  if (marker && marker.version === 2) return marker.projectPath;
  const legacy = parseLegacyReport(text, { mtime: { toISOString: () => '', }, mtimeMs: 0 });
  return legacy && !legacy.invalid ? legacy.projectPath : '';
}

function reportFilePaths(text) {
  const legacy = parseLegacyReport(text, { mtime: { toISOString: () => '', }, mtimeMs: 0 });
  return new Set(legacy && !legacy.invalid ? legacy.files.map(item => item.path) : []);
}

/**
 * Reports created before coverage tracking still carry the project path and
 * the list of checked files. Import them as legacy entries without a content
 * hash; change detection for those uses the file's mtime against the report.
 */
export async function syncLegacyCoverage(workspacePath, projectPath) {
  const auditsDir = path.join(workspacePath, 'audits');
  const targetKey = projectCoverageKey(projectPath);
  return withDataLock(workspacePath, async handle => {
    if (handle.recovery?.blocking) {
      return {
        imported: 0,
        pruned: 0,
        unavailable: true,
        blocked: true,
        reason: 'recovery-conflict',
        recovery: handle.recovery,
      };
    }
    let entries;
    try {
      entries = await readdir(auditsDir, { withFileTypes: true });
    } catch (error) {
      if (error && error.code === 'ENOENT') entries = [];
      else return { imported: 0, pruned: 0, unavailable: true, reason: 'audits-unreadable' };
    }
    let store;
    let corrupt = false;
    try {
      store = await readCoverageStore(workspacePath);
    } catch (error) {
      if (!error || error.message !== 'coverage-invalid') {
        return { imported: 0, pruned: 0, unavailable: true, reason: 'coverage-unreadable' };
      }
      store = emptyStore();
      corrupt = true;
    }
    let imported = 0;
    let pruned = 0;
    const documents = [];
    const seenPaths = new Map();
    for (const directoryEntry of entries) {
      if (!directoryEntry.isFile() || !directoryEntry.name.endsWith('.md')) continue;
      const reportPath = normalizeReportPath(`audits/${directoryEntry.name}`);
      if (!reportPath) continue;
      let text;
      let reportStat;
      try {
        const absolute = path.join(auditsDir, directoryEntry.name);
        [text, reportStat] = await Promise.all([readFile(absolute, 'utf8'), stat(absolute)]);
      } catch (error) {
        if (error && error.code === 'ENOENT') continue;
        return { imported: 0, pruned: 0, unavailable: true, reason: 'report-unreadable', corrupt };
      }
      const parsed = parseReportDocument(text, reportStat);
      let invalid = false;
      if (!parsed) {
        const marker = parseStructuredMarker(text);
        if (marker && marker.invalid) invalid = true;
        else {
          const legacy = parseLegacyReport(text, reportStat);
          if (legacy && legacy.invalid) invalid = true;
        }
      }
      seenPaths.set(reportPath, { invalid });
      if (parsed) {
        documents.push({
          reportPath,
          ...parsed,
          fileSet: new Set(parsed.files.map(item => item.path)),
          fileMap: new Map(parsed.files.map(item => [item.path, item.hash])),
        });
      }
    }
    const docByPath = new Map(documents.map(doc => [doc.reportPath, doc]));

    // A copy of the same report under another filename has the same reportId
    // and files, so its path must be canonical: the linked score row names the
    // one report path for an id, and without a row the id may occur only once.
    const scorePaths = new Map();
    try {
      const scoresRaw = await readFile(path.join(workspacePath, 'progress', 'scores.jsonl'), 'utf8');
      for (const line of scoresRaw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        let value;
        try {
          value = JSON.parse(trimmed);
        } catch {
          continue;
        }
        if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
        const id = typeof value.report_id === 'string' ? value.report_id.trim() : '';
        const linkedPath = normalizeReportPath(value.report_path ?? value.reportPath ?? '');
        if (!id || !linkedPath) continue;
        if (!scorePaths.has(id)) scorePaths.set(id, new Set());
        scorePaths.get(id).add(linkedPath);
      }
    } catch (error) {
      if (!error || error.code !== 'ENOENT') {
        return { imported: 0, pruned: 0, unavailable: true, reason: 'scores-unreadable', corrupt };
      }
    }
    const idPaths = new Map();
    for (const doc of documents) {
      if (doc.version !== 2 || !doc.reportId) continue;
      if (!idPaths.has(doc.reportId)) idPaths.set(doc.reportId, new Set());
      idPaths.get(doc.reportId).add(doc.reportPath);
    }
    const trustedV2 = new Set();
    for (const doc of documents) {
      if (doc.version !== 2 || !doc.reportId) continue;
      const rowPaths = scorePaths.get(doc.reportId);
      if (rowPaths && rowPaths.size > 0) {
        if (rowPaths.size === 1 && rowPaths.has(doc.reportPath)) trustedV2.add(doc.reportPath);
      } else if (idPaths.get(doc.reportId)?.size === 1) {
        trustedV2.add(doc.reportPath);
      }
    }
    for (const doc of documents) {
      if (doc.version === 2 && !trustedV2.has(doc.reportPath)) {
        docByPath.delete(doc.reportPath);
      }
    }

    // Drop references to deleted reports, reports with another id, files that
    // are no longer in the report snapshot, and events stored for the wrong
    // project. Everything is recomputed under the lock after recovery.
    for (const key of Object.keys(store.projects)) {
      const entry = store.projects[key];
      if (!entry || typeof entry !== 'object' || !entry.files || typeof entry.files !== 'object') continue;
      for (const filePath of Object.keys(entry.files)) {
        const events = normalizedEvents(entry.files[filePath]?.audits);
        const kept = events.filter(event => {
          const doc = docByPath.get(event.reportPath);
          // A saved event is valid only while a verifiable audit document
          // still exists at the exact path. A missing report, a manual
          // replacement, or a malformed/foreign document cannot confirm it.
          if (!doc) return false;
          if ((doc.projectKey ?? projectCoverageKey(doc.projectPath)) !== key) return false;
          if (doc.version === 2) {
            if (!doc.reportId || event.reportId !== doc.reportId) return false;
            if (!doc.fileSet.has(filePath)) return false;
            if ((event.hash || '') !== (doc.fileMap.get(filePath) || '')) return false;
            return true;
          }
          if (!doc.fileSet.has(filePath)) return false;
          if (doc.reportId && event.reportId && event.reportId !== doc.reportId) return false;
          if (!doc.auditedAt && !doc.reportMtimeMs) return false;
          return true;
        });
        if (kept.length !== events.length) {
          pruned += events.length - kept.length;
          if (kept.length === 0) delete entry.files[filePath];
          else entry.files[filePath] = { audits: kept };
        }
      }
      if (Object.keys(entry.files).length === 0) delete store.projects[key];
    }

    for (const doc of documents) {
      if (doc.version === 2) {
        if (!trustedV2.has(doc.reportPath)) continue;
        if (!doc.projectPath) continue;
        const entry = projectEntry(store, doc.projectPath, doc.projectKey);
        for (const item of doc.files) {
          const events = normalizedEvents(entry.files[item.path]?.audits);
          const already = events.some(event => event.reportPath === doc.reportPath
            && event.reportId === doc.reportId && event.hash === item.hash);
          if (already) continue;
          const kept = events.filter(event => event.reportPath !== doc.reportPath);
          kept.push({
            reportPath: doc.reportPath,
            reportId: doc.reportId,
            auditedAt: doc.auditedAt,
            hash: item.hash,
            ...(item.hash ? {} : { legacy: true }),
          });
          entry.files[item.path] = { audits: sortEvents(kept) };
          imported += 1;
        }
      } else {
        if (!doc.projectPath) continue;
        const entry = projectEntry(store, doc.projectPath, doc.projectKey);
        for (const item of doc.files) {
          const events = normalizedEvents(entry.files[item.path]?.audits);
          if (events.some(event => event.reportPath === doc.reportPath)) continue;
          events.push({
            reportPath: doc.reportPath,
            ...(doc.reportId ? { reportId: doc.reportId } : {}),
            auditedAt: doc.auditedAt,
            hash: '',
            legacy: true,
            reportMtimeMs: doc.reportMtimeMs,
          });
          entry.files[item.path] = { audits: sortEvents(events) };
          imported += 1;
        }
      }
    }
    let recovered = false;
    if (corrupt) {
      // Preserve the damaged source next to the map before replacing it. The
      // backup is kept even after a successful rebuild for manual inspection.
      const source = coverageFile(workspacePath);
      const backup = `${source}.corrupt.${Date.now()}`;
      await copyFile(source, backup);
      await writeCoverageStore(workspacePath, store);
      recovered = true;
    } else if (imported > 0 || pruned > 0) {
      await writeCoverageStore(workspacePath, store);
    }
    return {
      imported,
      pruned,
      ...(recovered ? { recovered: true, corrupt: true } : {}),
      target: targetKey,
    };
  });
}

/**
 * Latest audit state of one scanned file. New entries compare SHA-256 content
 * hashes. Legacy entries compare mtime with the report file's mtime.
 */
export function classifyFileCoverage(file, audits) {
  const events = normalizedEvents(audits);
  const latest = events[0];
  if (!latest) {
    return { status: 'new', auditedAt: null, reportPath: null, verifiedBy: null, reportId: null };
  }
  let status = 'audited';
  if (latest.hash) {
    status = latest.hash === file.hash ? 'audited' : 'changed';
  } else {
    const reference = Number.isFinite(latest.reportMtimeMs)
      ? latest.reportMtimeMs
      : (Date.parse(latest.auditedAt) || 0);
    if (reference > 0 && Number.isFinite(file.mtimeMs) && file.mtimeMs > reference) status = 'changed';
  }
  return {
    status,
    auditedAt: latest.auditedAt || null,
    reportPath: latest.reportPath || null,
    verifiedBy: latest.hash ? 'content' : 'date',
    ...(latest.reportId ? { reportId: latest.reportId } : {}),
  };
}

export function summarizeCoverage(files) {
  const summary = { total: files.length, audited: 0, changed: 0, newCount: 0, remaining: 0 };
  for (const file of files) {
    if (file.status === 'audited') summary.audited += 1;
    else if (file.status === 'changed') summary.changed += 1;
    else summary.newCount += 1;
  }
  summary.remaining = summary.changed + summary.newCount;
  return summary;
}

/** Read coverage with provenance flags so callers never present a lost map as a fresh one. */
export async function getProjectCoverageStatus(workspacePath, projectPath) {
  const sync = await syncLegacyCoverage(workspacePath, projectPath);
  if (sync.unavailable) {
    return {
      files: {},
      unavailable: true,
      recovered: false,
      corrupt: Boolean(sync.corrupt),
      trusted: false,
      ...(sync.reason ? { reason: sync.reason } : {}),
      ...(sync.recovery ? { recovery: sync.recovery } : {}),
    };
  }
  let store;
  try {
    store = await readCoverageStore(workspacePath);
  } catch {
    return {
      files: {},
      unavailable: true,
      recovered: false,
      corrupt: true,
      trusted: false,
      reason: 'coverage-unreadable',
    };
  }
  const entry = store.projects[projectCoverageKey(projectPath)];
  const files = entry && entry.files && typeof entry.files === 'object' ? entry.files : {};
  return {
    files,
    unavailable: false,
    recovered: Boolean(sync && sync.recovered),
    corrupt: Boolean(sync && sync.corrupt),
    trusted: true,
  };
}

/** Read coverage for a project, after importing any legacy reports. */
export async function getProjectCoverage(workspacePath, projectPath) {
  return (await getProjectCoverageStatus(workspacePath, projectPath)).files;
}
