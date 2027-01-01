import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  addJournalOperation,
  newOperationId,
  recoveryWarning,
  discardOwnedCopy,
  publishNoReplace,
  removeJournalOperation,
  verifyOwnedCopy,
} from './data-journal.js';
import { removeReportCoverageUnlocked } from './coverage.js';
import { withDataLock } from './locking.js';
import { parseReportSnapshot, rebuildDashboard } from './reports.js';
import { cleanRef, normalizeReportPath } from './report-path.js';
import { scoreValue } from './summary.js';
import { SCORE_RE, parseScoreDecimal } from './score-number.js';
import {
  CHANNELS,
  deriveAudit,
  normalizeChannel,
  normalizeExecutor,
  normalizeModel,
  normalizePluginVersion,
  normalizeProvider,
  normalizeRatingSource,
  normalizeReviewer,
  sanitizeClarificationPatch,
} from './authorship.js';

export { normalizeReportPath } from './report-path.js';

const LESSON_KINDS = new Set(['lesson', 'quiz', 'training']);
const FALLBACK_KIND = 'audit';

function historyError(code, extra = {}) {
  const error = new Error(code);
  error.code = code;
  Object.assign(error, extra);
  return error;
}

function sha256(value) {
  return createHash('sha256').update(String(value ?? ''), 'utf8').digest('hex');
}

function reportIdFromText(text) {
  const match = /^<!--\s*code-mentor-audit:\s*(\{[\s\S]*?\})\s*-->\s*$/m.exec(String(text ?? ''));
  if (!match) return '';
  try {
    const parsed = JSON.parse(match[1]);
    return typeof parsed?.reportId === 'string' ? parsed.reportId.trim() : '';
  } catch {
    return '';
  }
}

function linkRevision(link, scores) {
  const entry = link && link.status === 'linked' && link.entry ? link.entry : null;
  const lineText = entry ? (scores.lines[entry.lineIndex] ?? JSON.stringify(entry.value)) : '';
  return sha256(`${link?.status || 'none'}|${link?.via || ''}|${entry?.value?.report_id || ''}|${lineText}`);
}

export function documentRevision(text, link, scores, reportPath) {
  const documentVersion = sha256(text);
  const linkVersion = linkRevision(link, scores);
  return {
    documentVersion,
    linkVersion,
    version: sha256(`${reportPath}|${documentVersion}|${linkVersion}`),
  };
}

function assertRecoveryAllowed(handle) {
  if (handle.recovery?.blocking) {
    throw historyError('recovery-conflict', { recovery: handle.recovery });
  }
}

function asText(value) {
  if (value === null || value === undefined) return '';
  return typeof value === 'string' ? value.trim() : '';
}

export function reportFileInfo(fileName) {
  const base = fileName.replace(/\.md$/i, '');
  const match = /^(\d{4}-\d{2}-\d{2})-(.+)$/.exec(base);
  let projectGuess = match ? match[2] : base;
  projectGuess = projectGuess
    .replace(/(?:-audit(?:-\d+)?|-аудит(?:-\d+)?)$/iu, '')
    .trim();
  return { date: match ? match[1] : '', projectGuess };
}

function titleFromText(text, fileName) {
  const match = /^\s*#\s+(.+?)\s*$/m.exec(String(text ?? ''));
  return match ? match[1].trim() : fileName.replace(/\.md$/i, '');
}

function localDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = number => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Calendar day in the local zone; a date-only value stays a calendar date. */
function calendarDate(value) {
  const text = asText(value);
  if (!text) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const ms = Date.parse(text);
  return Number.isFinite(ms) ? localDate(new Date(ms)) : '';
}

function instantValue(value) {
  const text = asText(value);
  if (!text) return -Infinity;
  const ms = Date.parse(text);
  return Number.isFinite(ms) ? ms : -Infinity;
}

export async function readScores(workspacePath) {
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
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        entries.push({ value, lineIndex });
      }
    } catch {
      // Broken lines stay untouched; they are already reported by the summary.
    }
  });
  return { scoresPath, lines, entries };
}

function serializeScores(lines) {
  const cleaned = [...lines];
  while (cleaned.length > 0 && cleaned[cleaned.length - 1] === '') cleaned.pop();
  return cleaned.length > 0 ? `${cleaned.join('\n')}\n` : '';
}

async function writeScores(workspacePath, lines) {
  const progressDir = path.join(workspacePath, 'progress');
  await mkdir(progressDir, { recursive: true });
  const scoresPath = path.join(progressDir, 'scores.jsonl');
  const temporary = path.join(
    progressDir,
    `.scores.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`,
  );
  await writeFile(temporary, serializeScores(lines), 'utf8');
  await rename(temporary, scoresPath);
}

async function listReportDescriptors(workspacePath) {
  const auditsDir = path.join(workspacePath, 'audits');
  let directoryEntries;
  try {
    directoryEntries = await readdir(auditsDir, { withFileTypes: true });
  } catch (error) {
    if (error && error.code === 'ENOENT') return [];
    throw error;
  }
  const descriptors = [];
  for (const entry of directoryEntries) {
    if (!entry.isFile()) continue;
    const reportPath = normalizeReportPath(`audits/${entry.name}`);
    if (!reportPath) continue;
    descriptors.push({
      reportPath,
      fileName: entry.name,
      info: reportFileInfo(entry.name),
      reportId: '',
    });
  }
  await Promise.all(descriptors.map(async descriptor => {
    try {
      const text = await readFile(path.join(workspacePath, descriptor.reportPath), 'utf8');
      descriptor.reportId = reportIdFromText(text);
    } catch {
      // the item read will report a vanished file; links simply have no id
    }
  }));
  return descriptors;
}

/** Extract normalized report paths explicitly mentioned in free-form notes. */
export function reportPathsInNotes(notes) {
  const text = typeof notes === 'string' ? notes : '';
  if (!text) return new Set();
  const found = new Set();
  const backticked = /`([^`]+)`/g;
  let match;
  while ((match = backticked.exec(text)) !== null) {
    const candidate = match[1].trim();
    if (!/\.md$/i.test(candidate)) continue;
    const normalized = normalizeReportPath(cleanRef(candidate));
    if (normalized) found.add(normalized);
  }
  const plain = /(?<![\p{L}\p{N}_.\-\\/])audits[\\/][^\r\n`'"<>|;,*?]+?\.md(?![\p{L}\p{N}_\-\\/]|\.[\p{L}\p{N}])/giu;
  while ((match = plain.exec(text)) !== null) {
    const normalized = normalizeReportPath(match[0]);
    if (normalized) found.add(normalized);
  }
  return found;
}

const BEFORE_BOUNDARY = /[\p{L}\p{N}_.\-/\\]/u;
const AFTER_BOUNDARY = /[\p{L}\p{N}_\-/\\]/u;

/** Exact, boundary-checked occurrence of a known report path inside text. */
function containsBoundedPath(text, reportPath) {
  if (!text || !reportPath) return false;
  const haystack = text.replace(/\\/g, '/').toLowerCase();
  const needle = reportPath.toLowerCase();
  let from = 0;
  for (;;) {
    const index = haystack.indexOf(needle, from);
    if (index < 0) return false;
    const before = index > 0 ? haystack[index - 1] : '';
    const after = index + needle.length < haystack.length ? haystack[index + needle.length] : '';
    const afterNext = index + needle.length + 1 < haystack.length ? haystack[index + needle.length + 1] : '';
    const beforeOk = !before || !BEFORE_BOUNDARY.test(before);
    const afterOk = !after || (!AFTER_BOUNDARY.test(after) && !(after === '.' && /[\p{L}\p{N}]/u.test(afterNext)));
    if (beforeOk && afterOk) return true;
    from = index + 1;
  }
}

/**
 * Resolve the report <-> score record relation across the whole history.
 * Returns a Map keyed by normalized reportPath:
 *   { status: 'linked'|'ambiguous'|'none', via: 'explicit'|'notes'|'fallback'|null,
 *     entry, lineIndex }
 * Rules (C1):
 *   1. exact normalized report_path/reportPath first; a record pointing to a
 *      different path is excluded from any further matching;
 *   2. records without a direct path may link by an unambiguous exact path
 *      mention in notes;
 *   3. the legacy project+local-date fallback links only when a group has
 *      exactly one unlinked report and one unlinked audit record; conflicts are
 *      reported as ambiguous instead of picking the newest line.
 */
export function resolveReportLinks(descriptors, entries) {
  const reportPaths = descriptors.map(descriptor => descriptor.reportPath);
  const byPath = new Map(descriptors.map(descriptor => [descriptor.reportPath, descriptor]));
  const byReportId = new Map();
  for (const descriptor of descriptors) {
    if (descriptor.reportId) {
      if (!byReportId.has(descriptor.reportId)) byReportId.set(descriptor.reportId, []);
      byReportId.get(descriptor.reportId).push(descriptor);
    }
  }
  const links = new Map(reportPaths.map(reportPath => [reportPath, {
    status: 'none',
    via: null,
    entry: null,
    lineIndex: null,
  }]));
  const setStatus = (reportPath, status, reason = '') => {
    if (!links.has(reportPath)) return;
    const current = links.get(reportPath);
    if (current.status === 'linked') return;
    links.set(reportPath, {
      status,
      via: null,
      entry: null,
      lineIndex: null,
      ...(reason ? { reason } : {}),
    });
  };

  const candidates = entries.map(({ value, lineIndex }) => {
    const pathFields = [];
    let pathInvalid = false;
    for (const key of ['report_path', 'reportPath']) {
      if (Object.prototype.hasOwnProperty.call(value, key)) {
        const raw = value[key];
        if (raw === null || raw === undefined) continue;
        if (typeof raw !== 'string') {
          pathInvalid = true;
          pathFields.push({ key, text: '', normalized: null, invalid: true });
          continue;
        }
        const fieldText = raw.trim();
        if (!fieldText) continue;
        const normalized = normalizeReportPath(fieldText);
        if (!normalized) pathInvalid = true;
        pathFields.push({ key, text: fieldText, normalized });
      }
    }
    const ids = [];
    let idInvalid = false;
    for (const key of ['report_id', 'reportId']) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
      const raw = value[key];
      if (raw === null || raw === undefined) continue;
      if (typeof raw !== 'string') {
        idInvalid = true;
        continue;
      }
      const text = raw.trim();
      if (text) ids.push(text);
    }
    const distinctIds = [...new Set(ids)];
    const distinctPaths = [...new Set(pathFields.map(item => item.normalized).filter(Boolean))];
    const pathConflict = pathInvalid || distinctPaths.length > 1;
    const idConflict = idInvalid || distinctIds.length > 1;
    const hasExplicitPath = pathFields.length > 0;
    const hasExplicitId = ids.length > 0 || idInvalid;
    const notes = typeof value.notes === 'string' ? value.notes : '';
    const mentions = reportPathsInNotes(notes);
    for (const reportPath of reportPaths) {
      if (containsBoundedPath(notes, reportPath)) mentions.add(reportPath);
    }
    return {
      value,
      lineIndex,
      kind: String(value.kind ?? '').trim().toLowerCase(),
      pathFields,
      hasDirect: hasExplicitPath || hasExplicitId,
      hasExplicitPath,
      distinctPaths,
      distinctIds,
      pathConflict,
      idConflict,
      mentions,
    };
  });

  const excluded = new Set();
  const directClaims = new Map();
  const notesClaims = new Map();
  const conflictPaths = new Set();
  const markConflict = (candidate) => {
    for (const field of candidate.pathFields) {
      if (field.normalized && byPath.has(field.normalized)) conflictPaths.add(field.normalized);
    }
    for (const id of candidate.distinctIds) {
      for (const descriptor of byReportId.get(id) || []) conflictPaths.add(descriptor.reportPath);
    }
  };

  for (const candidate of candidates) {
    if (LESSON_KINDS.has(candidate.kind)) {
      excluded.add(candidate.lineIndex);
      continue;
    }
    if (candidate.hasDirect) {
      excluded.add(candidate.lineIndex);
      // All explicit paths and both ID spellings are collected before any
      // fallback. A malformed or contradictory field makes every affected
      // document disputed, never auto-matched by id or by date.
      if (candidate.pathConflict || candidate.idConflict) {
        markConflict(candidate);
        continue;
      }
      const explicitPath = candidate.distinctPaths[0] || null;
      const explicitPathKnown = explicitPath && byPath.has(explicitPath) ? explicitPath : null;
      let directPath = null;
      if (candidate.distinctIds.length === 1) {
        const idDescriptors = byReportId.get(candidate.distinctIds[0]) || [];
        if (idDescriptors.length === 0) {
          // Explicit id does not identify any document: never fall back to text/date.
          if (explicitPathKnown) conflictPaths.add(explicitPathKnown);
          for (const field of candidate.pathFields) {
            if (field.normalized && byPath.has(field.normalized)) conflictPaths.add(field.normalized);
          }
        } else if (idDescriptors.length > 1) {
          for (const descriptor of idDescriptors) conflictPaths.add(descriptor.reportPath);
          if (explicitPathKnown) conflictPaths.add(explicitPathKnown);
        } else {
          const idPath = idDescriptors[0].reportPath;
          if (candidate.hasExplicitPath) {
            // An explicit path that is missing or points elsewhere is a conflict,
            // never an absent constraint that lets the id choose its document.
            if (!explicitPathKnown || explicitPathKnown !== idPath) {
              conflictPaths.add(idPath);
              if (explicitPathKnown) conflictPaths.add(explicitPathKnown);
              for (const field of candidate.pathFields) {
                if (field.normalized && byPath.has(field.normalized)) conflictPaths.add(field.normalized);
              }
            } else {
              directPath = idPath;
            }
          } else {
            directPath = idPath;
          }
        }
      } else if (candidate.hasExplicitPath) {
        directPath = explicitPathKnown;
      }
      if (directPath) {
        if (!directClaims.has(directPath)) directClaims.set(directPath, []);
        directClaims.get(directPath).push(candidate);
      }
      continue;
    }
    if (candidate.mentions.size > 0) {
      excluded.add(candidate.lineIndex);
      const known = [...candidate.mentions].filter(reportPath => byPath.has(reportPath));
      if (candidate.mentions.size === 1 && known.length === 1) {
        if (!notesClaims.has(known[0])) notesClaims.set(known[0], []);
        notesClaims.get(known[0]).push(candidate);
      } else {
        // A record mentioning several or unknown reports is not evidence for any of them.
        for (const reportPath of known) setStatus(reportPath, 'ambiguous', 'notes-multiple');
      }
    }
  }

  for (const conflictPath of conflictPaths) setStatus(conflictPath, 'conflict', 'explicit-conflict');

  const claimed = new Set();
  for (const reportPath of reportPaths) {
    const direct = directClaims.get(reportPath) || [];
    const notes = notesClaims.get(reportPath) || [];
    if (direct.length === 0 && notes.length === 0) continue;
    if (links.get(reportPath).status !== 'none') {
      for (const item of [...direct, ...notes]) excluded.add(item.lineIndex);
      continue;
    }
    const allClaims = [...direct, ...notes];
    if (allClaims.length === 1 && !claimed.has(allClaims[0].lineIndex)) {
      const entry = allClaims[0];
      claimed.add(entry.lineIndex);
      links.set(reportPath, {
        status: 'linked',
        via: direct.length > 0 ? 'explicit' : (entry.distinctIds.length > 0 ? 'explicit' : 'notes'),
        entry,
        lineIndex: entry.lineIndex,
      });
    } else {
      for (const item of allClaims) excluded.add(item.lineIndex);
      links.set(reportPath, { status: 'ambiguous', via: null, entry: null, lineIndex: null });
    }
  }

  const openReports = descriptors.filter(descriptor => links.get(descriptor.reportPath).status === 'none');
  const openEntries = candidates.filter(candidate => {
    if (excluded.has(candidate.lineIndex) || claimed.has(candidate.lineIndex)) return false;
    if (candidate.kind !== FALLBACK_KIND) return false;
    if (candidate.hasDirect || candidate.mentions.size > 0) return false;
    return true;
  });

  const groups = new Map();
  const addToGroup = (key, kind, item) => {
    if (!key) return;
    if (!groups.has(key)) groups.set(key, { reports: [], entries: [] });
    groups.get(key)[kind].push(item);
  };
  for (const descriptor of openReports) {
    const { date, projectGuess } = descriptor.info;
    if (!date || !projectGuess) continue;
    addToGroup(`${date}|${projectGuess.toLowerCase()}`, 'reports', descriptor);
  }
  for (const candidate of openEntries) {
    const date = calendarDate(candidate.value.ts);
    const project = String(candidate.value.project ?? '').trim().toLowerCase();
    if (!date || !project) continue;
    addToGroup(`${date}|${project}`, 'entries', candidate);
  }
  for (const group of groups.values()) {
    if (group.reports.length === 0 || group.entries.length === 0) continue;
    if (group.reports.length === 1 && group.entries.length === 1) {
      const descriptor = group.reports[0];
      const entry = group.entries[0];
      claimed.add(entry.lineIndex);
      links.set(descriptor.reportPath, {
        status: 'linked',
        via: 'fallback',
        entry,
        lineIndex: entry.lineIndex,
      });
    } else {
      for (const descriptor of group.reports) {
        links.set(descriptor.reportPath, { status: 'ambiguous', via: null, entry: null, lineIndex: null });
      }
    }
  }

  return links;
}

function documentCreationTs(text, fileName) {
  const header = /^[ \t]*- (?:Дата|Date):[ \t]*(.+?)[ \t]*$/m.exec(String(text ?? ''));
  if (header) {
    const raw = header[1].trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(`${raw}T00:00:00Z`))) return raw;
    if (/^\d{4}-\d{2}-\d{2}[T ]/.test(raw) && Number.isFinite(Date.parse(raw))) return raw;
  }
  const info = reportFileInfo(fileName);
  if (info.date) return info.date;
  return new Date().toISOString();
}

function buildHistoryItem(fileName, text, fileStat, link, reportPath) {
  const info = reportFileInfo(fileName);
  const record = link && link.status === 'linked' && link.entry ? link.entry.value : null;
  const derived = deriveAudit(record || {});
  const title = titleFromText(text, fileName);
  const ts = record && asText(record.ts) ? asText(record.ts) : fileStat.mtime.toISOString();
  const date = calendarDate(record && record.ts)
    || info.date
    || localDate(fileStat.mtime);
  return {
    reportPath,
    fileName,
    title,
    project: (record && asText(record.project)) || info.projectGuess || '—',
    topic: (record && asText(record.topic)) || title,
    date,
    ts,
    mentor: derived.mentor,
    mentorBy: derived.mentorBy,
    hasScore: derived.hasScore,
    ordinaryScore: derived.ordinaryScore,
    selfScore: derived.selfScore,
    ratingSource: derived.ratingSource,
    reviewer: derived.reviewer,
    scoreConflict: derived.scoreConflict,
    executor: derived.executor,
    executorLabel: derived.executorLabel,
    executorSource: derived.executorSource,
    channel: derived.channel,
    channelLabel: derived.channelLabel,
    provider: derived.provider,
    model: derived.model,
    providerName: derived.providerName,
    modelName: derived.modelName,
    reasoningEffort: derived.reasoningEffort,
    reasoningEffortName: derived.reasoningEffortName,
    reasoningEffortSource: derived.reasoningEffortSource,
    modelSelectionSource: derived.modelSelectionSource,
    pluginVersion: derived.pluginVersion,
    size: fileStat.size,
    fileCount: parseReportSnapshot(text, reportPath).fileCount,
    hasRecord: Boolean(record),
    linkStatus: link ? link.status : 'none',
    linkVia: link ? link.via : null,
    ...(link && link.reason ? { linkReason: link.reason } : {}),
  };
}

async function resolveWorkspaceLinks(workspacePath, entries) {
  const descriptors = await listReportDescriptors(workspacePath);
  return resolveReportLinks(descriptors, entries);
}

export async function listReportDescriptorsForLinks(workspacePath) {
  return listReportDescriptors(workspacePath);
}

export async function listAuditReports(workspacePath) {
  return withDataLock(workspacePath, async handle => {
    const descriptors = await listReportDescriptors(workspacePath);
    const scores = await readScores(workspacePath);
    const links = resolveReportLinks(descriptors, scores.entries);
    const items = [];
    await Promise.all(descriptors.map(async (descriptor) => {
      const absolute = path.join(workspacePath, descriptor.reportPath);
      try {
        const [text, fileStat] = await Promise.all([
          readFile(absolute, 'utf8'),
          stat(absolute),
        ]);
        const link = links.get(descriptor.reportPath)
          || { status: 'none', via: null, entry: null, lineIndex: null };
        const item = buildHistoryItem(
          descriptor.fileName,
          text,
          fileStat,
          link,
          descriptor.reportPath,
        );
        Object.assign(item, documentRevision(text, link, scores, descriptor.reportPath));
        items.push(item);
      } catch (error) {
        if (!error || error.code !== 'ENOENT') throw error;
      }
    }));
    items.sort((a, b) => instantValue(b.ts) - instantValue(a.ts)
      || b.fileName.localeCompare(a.fileName));
    if (recoveryWarning(handle.recovery)) {
      Object.defineProperty(items, 'recovery', { value: handle.recovery, enumerable: true });
    }
    return items;
  });
}

export async function readAuditReport(workspacePath, reportPath) {
  const normalized = normalizeReportPath(reportPath);
  if (!normalized) throw historyError('invalid-report');
  const absolute = path.join(workspacePath, normalized);
  return withDataLock(workspacePath, async handle => {
    const [text, fileStat, scores] = await Promise.all([
      readFile(absolute, 'utf8'),
      stat(absolute),
      readScores(workspacePath),
    ]);
    const links = await resolveWorkspaceLinks(workspacePath, scores.entries);
    const fileName = normalized.slice('audits/'.length);
    const link = links.get(normalized)
      || { status: 'none', via: null, entry: null, lineIndex: null };
    const revision = documentRevision(text, link, scores, normalized);
    const snapshot = parseReportSnapshot(text, normalized);
    return {
      reportPath: normalized,
      text,
      audit: buildHistoryItem(fileName, text, fileStat, link, normalized),
      snapshot,
      ...(snapshot.evidence ? { evidence: snapshot.evidence } : {}),
      ...(snapshot.evidenceInvalid ? { evidenceInvalid: true } : {}),
      ...revision,
      linkStatus: link.status,
      linkVia: link.via,
      linkReason: link.reason || null,
      ...(recoveryWarning(handle.recovery) ? { recovery: handle.recovery } : {}),
    };
  });
}

function hasOption(options, key) {
  return Boolean(options)
    && Object.prototype.hasOwnProperty.call(options, key)
    && options[key] !== undefined;
}

function isBlankOption(value) {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

/** Apply only whitelisted authorship fields to a stored record. */
function applyProvenanceUpdate(updated, options) {
  const derived = deriveAudit(updated);
  const conflict = field => historyError('provenance-conflict', { field });
  const invalid = field => historyError('invalid-meta', { field });
  if (hasOption(options, 'executor')) {
    const raw = options.executor;
    let value = 'unknown';
    if (!isBlankOption(raw)) {
      const textValue = String(raw).trim();
      const lower = textValue.toLowerCase();
      const unknownAlias = ['unknown', 'не указан', 'неизвестно', 'не указано'].includes(lower);
      if (!unknownAlias && !/^[\p{L}\p{N}][\p{L}\p{N}._-]{0,39}$/u.test(textValue)) {
        throw invalid('executor');
      }
      value = normalizeExecutor(textValue);
    }
    if (derived.executor !== 'unknown') {
      if (value !== derived.executor) throw conflict('executor');
      // Keep the original runtime/manual source and value intact.
    } else {
      updated.executor = value;
      updated.executor_source = value === 'unknown' ? 'unknown' : 'manual';
    }
  }
  if (hasOption(options, 'channel')) {
    let value;
    if (isBlankOption(options.channel)) {
      value = 'unknown';
    } else {
      const lower = String(options.channel).trim().toLowerCase();
      if (!CHANNELS.includes(lower)) throw invalid('channel');
      value = lower;
    }
    if (derived.channel !== 'unknown') {
      if (value !== derived.channel) throw conflict('channel');
    } else {
      updated.channel = value;
    }
  }
  if (hasOption(options, 'provider')) {
    if (isBlankOption(options.provider)) {
      if (derived.provider) throw conflict('provider');
      updated.provider = null;
    }
    else {
      const value = normalizeProvider(options.provider);
      if (!value) throw invalid('provider');
      if (derived.provider) {
        if (derived.provider !== value) throw conflict('provider');
      } else {
        updated.provider = value;
      }
    }
  }
  if (hasOption(options, 'model')) {
    if (isBlankOption(options.model)) {
      if (derived.model) throw conflict('model');
      updated.model = null;
    }
    else {
      const value = normalizeModel(options.model);
      if (!value) throw invalid('model');
      if (derived.model) {
        if (derived.model !== value) throw conflict('model');
      } else {
        updated.model = value;
      }
    }
  }
  if (hasOption(options, 'pluginVersion') || hasOption(options, 'plugin_version')) {
    const raw = hasOption(options, 'pluginVersion') ? options.pluginVersion : options.plugin_version;
    if (isBlankOption(raw)) {
      if (derived.pluginVersion) throw conflict('plugin_version');
      updated.plugin_version = null;
    }
    else {
      const value = normalizePluginVersion(raw);
      if (!value) throw invalid('plugin_version');
      if (derived.pluginVersion) {
        if (derived.pluginVersion !== value) throw conflict('plugin_version');
      } else {
        updated.plugin_version = value;
      }
    }
  }
}

function sanitizeOptionalReviewer(value) {
  if (isBlankOption(value)) return null;
  const reviewer = normalizeReviewer(value);
  if (!reviewer) throw historyError('invalid-reviewer');
  return reviewer;
}

function provenanceResult(updated) {
  const derived = deriveAudit(updated);
  return {
    mentor: derived.mentor,
    mentorBy: derived.mentorBy,
    hasScore: derived.hasScore,
    ordinaryScore: derived.ordinaryScore,
    selfScore: derived.selfScore,
    ratingSource: derived.ratingSource,
    reviewer: derived.reviewer,
    scoreConflict: derived.scoreConflict,
    executor: derived.executor,
    executorSource: derived.executorSource,
    channel: derived.channel,
    provider: derived.provider,
    model: derived.model,
    pluginVersion: derived.pluginVersion,
  };
}

async function applyAuditUpdate(workspacePath, normalized, mutate, options = {}) {
  const absolute = path.join(workspacePath, normalized);
  const result = await withDataLock(workspacePath, async handle => {
    assertRecoveryAllowed(handle);
    // Re-read everything inside the lock: the file must exist and the link must be current.
    const [text, fileStat, scores] = await Promise.all([
      readFile(absolute, 'utf8'),
      stat(absolute),
      readScores(workspacePath),
    ]);
    const links = await resolveWorkspaceLinks(workspacePath, scores.entries);
    const link = links.get(normalized)
      || { status: 'none', via: null, entry: null, lineIndex: null };
    if (link.status === 'ambiguous') throw historyError('ambiguous-link');
    if (link.status === 'conflict') throw historyError('conflict-link');
    const revision = documentRevision(text, link, scores, normalized);
    if (options.requireVersion) {
      if (!options.version) throw historyError('version-required');
      if (options.version !== revision.version) {
        throw historyError('version-conflict', {
          currentVersion: revision.version,
          linkStatus: link.status,
        });
      }
    }
    const fileName = normalized.slice('audits/'.length);
    const info = reportFileInfo(fileName);
    const documentId = reportIdFromText(text);
    const lines = [...scores.lines];
    const existing = link.status === 'linked' && link.entry ? link.entry.value : null;
    const recordCreated = !existing;
    let updated;
    if (existing) {
      updated = { ...existing };
      if (Object.prototype.hasOwnProperty.call(existing, 'reportPath')) updated.reportPath = normalized;
      updated.report_path = normalized;
      if (documentId && !asText(updated.report_id)) updated.report_id = documentId;
    } else {
      updated = {
        ts: documentCreationTs(text, fileName),
        project: info.projectGuess || '—',
        kind: 'audit',
        topic: titleFromText(text, fileName),
        mentor: null,
        mentor_by: null,
        learner: null,
        notes: `Оценка отчёта: ${normalized}`,
        unclear: [],
        verified: [],
        review_next: null,
        report_path: normalized,
        ...(documentId ? { report_id: documentId } : {}),
      };
    }
    mutate(updated, existing || {});
    if (recordCreated) {
      while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
      lines.push(JSON.stringify(updated));
    } else {
      lines[link.lineIndex] = JSON.stringify(updated);
    }
    // Verify the prospective link before writing anything. A first rating next
    // to duplicate report IDs must not turn an unambiguous pair into a conflict.
    const updatedEntries = [];
    lines.forEach((line, lineIndex) => {
      try {
        const value = JSON.parse(line);
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          updatedEntries.push({ value, lineIndex });
        }
      } catch {
        // Unparsed legacy lines stay untouched and are not link evidence.
      }
    });
    const updatedLinks = await resolveWorkspaceLinks(workspacePath, updatedEntries);
    const updatedLink = updatedLinks.get(normalized)
      || { status: 'none', via: null, entry: null, lineIndex: null };
    if (updatedLink.status === 'ambiguous') throw historyError('ambiguous-link');
    const expectedLine = recordCreated ? lines.length - 1 : link.lineIndex;
    if (updatedLink.status !== 'linked' || updatedLink.lineIndex !== expectedLine) throw historyError('conflict-link');
    await writeScores(workspacePath, lines);
    const updatedRevision = documentRevision(
      text,
      updatedLink,
      { lines, entries: updatedEntries },
      normalized,
    );
    return {
      reportPath: normalized,
      ...provenanceResult(updated),
      recordCreated,
      size: fileStat.size,
      linkStatus: updatedLink.status,
      linkVia: updatedLink.via,
      ...updatedRevision,
    };
  });
  const dashboard = await rebuildDashboard(workspacePath);
  return { ...result, dashboard };
}

/**
 * Rate an audit report. The legacy body (mentor without ratingSource) means
 * user_entered for old clients. An explicit source keeps at most one active
 * ordinary rating plus one separately preserved self rating.
 */
export async function rateAuditReport(workspacePath, reportPath, mentor, options = {}) {
  const normalized = normalizeReportPath(reportPath);
  if (!normalized) throw historyError('invalid-report');
  const raw = typeof mentor === 'string' ? mentor.trim() : mentor;
  if (typeof raw !== 'number' && typeof raw !== 'string') {
    throw historyError('invalid-score');
  }
  if (!SCORE_RE.test(String(raw))) {
    throw historyError('invalid-score');
  }
  if (raw === '' || raw === null || raw === undefined || typeof raw === 'boolean') {
    throw historyError('invalid-score');
  }
  const number = Number(raw);
  if (!Number.isFinite(number) || number < 0 || number > 10) {
    throw historyError('invalid-score');
  }
  if (!parseScoreDecimal(number)) throw historyError('invalid-score');
  // Keep every allowed input digit; rounding happens only for display/average.
  const score = number;
  let ratingSource = 'user_entered';
  if (hasOption(options, 'ratingSource') || hasOption(options, 'rating_source')) {
    const supplied = hasOption(options, 'ratingSource') ? options.ratingSource : options.rating_source;
    if (!isBlankOption(supplied)) {
      const parsed = normalizeRatingSource(supplied);
      if (!parsed) throw historyError('invalid-rating-source');
      ratingSource = parsed;
    }
  }
  let reviewerOption;
  if (hasOption(options, 'reviewer')) {
    reviewerOption = sanitizeOptionalReviewer(options.reviewer);
    if (reviewerOption && ratingSource !== 'external_ai') throw historyError('invalid-reviewer');
  }
  return applyAuditUpdate(workspacePath, normalized, (updated, existing) => {
    applyProvenanceUpdate(updated, options);
    if (ratingSource === 'self') {
      const existingSource = deriveAudit(existing).ratingSource;
      if (existingSource && existingSource !== 'self' && deriveAudit(existing).ordinaryScore !== null) {
        // The ordinary rating stays the active one; a self score is preserved separately.
        updated.self_score = score;
        return;
      }
      updated.mentor = score;
      updated.mentor_by = 'self';
      updated.rating_source = 'self';
      delete updated.reviewer;
      return;
    }
    if (ratingSource === 'unknown') {
      // Keep the score visible as an unclassified value: it is never counted in
      // any ordinary average and the previous self score stays separate.
      const existingDerived = deriveAudit(existing);
      if (existingDerived.ratingSource === 'self' && existingDerived.hasScore) {
        updated.self_score = existingDerived.mentor;
      } else if (existingDerived.selfScore !== null && scoreValue(updated.self_score) === null) {
        updated.self_score = existingDerived.selfScore;
      }
      updated.mentor = score;
      updated.mentor_by = null;
      updated.rating_source = 'unknown';
      delete updated.reviewer;
      return;
    }
    // Preserve a previous self score before it is replaced by an ordinary rating.
    const existingDerived = deriveAudit(existing);
    if (existingDerived.ratingSource === 'self' && existingDerived.hasScore) {
      updated.self_score = existingDerived.mentor;
    } else if (existingDerived.selfScore !== null && scoreValue(updated.self_score) === null) {
      updated.self_score = existingDerived.selfScore;
    }
    updated.mentor = score;
    updated.mentor_by = 'user';
    updated.rating_source = ratingSource;
    if (ratingSource === 'external_ai') {
      if (reviewerOption !== undefined) updated.reviewer = reviewerOption;
      else if (!asText(updated.reviewer) && asText(existing.reviewer)) updated.reviewer = existing.reviewer;
    } else {
      delete updated.reviewer;
    }
  }, options);
}

/**
 * Clarify authorship and/or rating source without inventing a score. A score
 * that is already stored is preserved; when no score exists rating_source is
 * not stored (null by contract).
 */
export async function clarifyAuditReport(workspacePath, reportPath, patch = {}, options = {}) {
  const normalized = normalizeReportPath(reportPath);
  if (!normalized) throw historyError('invalid-report');
  const sanitized = sanitizeClarificationPatch(patch);
  if (Object.keys(sanitized).length === 0) throw historyError('invalid-meta', { field: 'empty' });
  return applyAuditUpdate(workspacePath, normalized, (updated, existing) => {
    // Manual clarification may fill only technical fields that are still
    // unknown; known runtime/manual attribution is preserved unchanged.
    applyProvenanceUpdate(updated, sanitized);
    if (Object.prototype.hasOwnProperty.call(sanitized, 'reviewer')) {
      const source = sanitized.rating_source || deriveAudit(updated).ratingSource;
      if (sanitized.reviewer && source !== 'external_ai') throw historyError('invalid-reviewer');
      updated.reviewer = sanitized.reviewer;
    }
    if (Object.prototype.hasOwnProperty.call(sanitized, 'rating_source')) {
      const hasScore = scoreValue(updated.mentor) !== null;
      const current = deriveAudit(updated);
      if (sanitized.rating_source === 'self'
        && hasScore
        && current.ratingSource !== 'self'
        && current.selfScore !== null) {
        // The row already keeps a separate self rating next to an ordinary
        // score. Reclassifying the ordinary score as self would overwrite it.
        throw historyError('self-score-conflict', { field: 'rating_source' });
      }
      if (hasScore) {
        const source = sanitized.rating_source;
        updated.rating_source = source;
        if (source === 'self') {
          updated.mentor_by = 'self';
          delete updated.self_score;
        } else if (source === 'unknown') {
          updated.mentor_by = null;
        } else {
          updated.mentor_by = 'user';
        }
        if (source !== 'external_ai' && sanitized.reviewer === undefined) delete updated.reviewer;
      } else {
        delete updated.rating_source;
        if (sanitized.rating_source === 'self') updated.mentor_by = null;
      }
    }
    if (deriveAudit(updated).ratingSource !== 'external_ai' && sanitized.reviewer && updated.reviewer) {
      throw historyError('invalid-reviewer');
    }
    // Preserve the exact stored score and all unrelated fields.
    void existing;
  }, options);
}

export async function deleteAuditReport(workspacePath, reportPath, deps = {}) {
  const normalized = normalizeReportPath(reportPath);
  if (!normalized) throw historyError('invalid-report');
  const absolute = path.join(workspacePath, normalized);
  const fileName = normalized.slice('audits/'.length);
  const writeScoreLines = deps.writeScores || writeScores;
  const addJournal = deps.addJournalOperation || addJournalOperation;
  const dropJournal = deps.removeJournalOperation || removeJournalOperation;
  const cleanupCoverage = deps.removeCoverage || removeReportCoverageUnlocked;

  const result = await withDataLock(workspacePath, async handle => {
    assertRecoveryAllowed(handle);
    const fileStat = await stat(absolute); // missing report -> ENOENT, nothing changes
    const text = await readFile(absolute, 'utf8');
    const scores = await readScores(workspacePath);
    const links = await resolveWorkspaceLinks(workspacePath, scores.entries);
    const link = links.get(normalized)
      || { status: 'none', via: null, entry: null, lineIndex: null };
    const linked = link.status === 'linked' && link.entry ? link.entry : null;
    const warnings = [];
    if (link.status === 'ambiguous') warnings.push('ambiguous-link');
    if (link.status === 'conflict') warnings.push('conflict-link');
    const revision = documentRevision(text, link, scores, normalized);
    if (deps.requireVersion) {
      if (!deps.version) throw historyError('version-required');
      if (deps.version !== revision.version) {
        throw historyError('version-conflict', {
          currentVersion: revision.version,
          linkStatus: link.status,
        });
      }
    }
    const documentId = reportIdFromText(text);

    const id = newOperationId();
    const trashDir = path.join(workspacePath, 'audits', '.trash');
    await mkdir(trashDir, { recursive: true });
    const trashPathRelative = `audits/.trash/${id}-${fileName}`;
    const trashPath = path.join(workspacePath, trashPathRelative);
    const linkedLineText = linked ? (scores.lines[linked.lineIndex] ?? '') : '';
    const documentHash = sha256(text);
    await addJournal(workspacePath, {
      id,
      ...(documentId ? { schema: 2 } : {}),
      type: 'delete',
      reportPath: normalized,
      trashPath: trashPathRelative,
      documentReportId: documentId,
      documentHash,
      record: linked
        ? {
          ts: linked.value.ts,
          report_path: normalized,
          report_id: documentId || linked.value.report_id || '',
          lineIndex: linked.lineIndex,
          lineText: linkedLineText,
        }
        : null,
      createdAt: new Date().toISOString(),
    });

    try {
      // Creation of the second name is exclusive, including during a race.
      const owner = { reportId: documentId, contentHash: documentHash };
      await publishNoReplace(absolute, trashPath, owner);
      const moved = await discardOwnedCopy(absolute, owner, trashPath);
      if (!moved.removed) throw historyError('recovery-conflict');
    } catch (error) {
      // Keep the intent until recovery proves which names survived.
      if (error.code === 'EEXIST') throw historyError('trash-conflict');
      throw error;
    }
    const trashOwned = await verifyOwnedCopy(trashPath, { reportId: documentId, contentHash: documentHash });
    if (!trashOwned.exists || !trashOwned.owned) {
      throw historyError('recovery-conflict');
    }

    // Rename succeeded; remove the linked score line (commit). On failure restore the file.
    if (linked) {
      try {
        const lines = [...scores.lines];
        lines.splice(linked.lineIndex, 1);
        await writeScoreLines(workspacePath, lines);
      } catch (error) {
        try {
          // Restore A only into a guaranteed free name. A foreign file that
          // appeared at the original path is never replaced.
          await publishNoReplace(trashPath, absolute, { reportId: documentId, contentHash: documentHash });
          const cleanup = await discardOwnedCopy(trashPath, { reportId: documentId, contentHash: documentHash }, absolute);
          if (cleanup.exists) throw historyError('cleanup-pending');
          await dropJournal(workspacePath, id);
        } catch {
          // Leave the journal entry and every copy: recovery/operator resolves
          // the conflict when the score row still exists.
        }
        throw error;
      }
    }

    // The main operation is committed. Cleanup failures must not look like a rollback.
    let cleanupPending = false;
    try {
      const cleanup = await discardOwnedCopy(trashPath, { reportId: documentId, contentHash: documentHash });
      if (cleanup.exists) {
        warnings.push('cleanup-pending');
        cleanupPending = true;
      }
    } catch {
      warnings.push('cleanup-pending');
      cleanupPending = true;
    }
    try {
      await cleanupCoverage(workspacePath, normalized, documentId);
    } catch {
      warnings.push('coverage-cleanup-failed');
      cleanupPending = true;
    }
    if (!cleanupPending) {
      try {
        await dropJournal(workspacePath, id);
      } catch {
        warnings.push('cleanup-pending');
        cleanupPending = true;
      }
    }
    return {
      reportPath: normalized,
      recordDeleted: Boolean(linked),
      linkStatus: link.status,
      ambiguous: link.status === 'ambiguous',
      conflict: link.status === 'conflict',
      ...(documentId ? { reportId: documentId } : {}),
      ...(link.status !== 'linked' ? { disputedScoresPreserved: true } : {}),
      warnings,
      size: fileStat.size,
    };
  });

  const dashboard = await rebuildDashboard(workspacePath);
  return { ...result, dashboard };
}

/**
 * Retry only the recovery/cleanup phase under the shared data lock. Never
 * starts an audit, never removes a foreign document and never forces a delete:
 * journal recovery proves ownership by reportId/content before cleanup.
 */
export async function retryDataCleanup(workspacePath) {
  const recovery = await withDataLock(workspacePath, async handle => {
    assertRecoveryAllowed(handle);
    return handle.recovery || {
      recovered: 0,
      remaining: 0,
      issues: [],
      blocking: false,
      corrupt: false,
    };
  });
  const pending = Array.isArray(recovery.issues) && recovery.issues.some(item => (
    item && !item.blocking
    && (item.action === 'cleanup-pending' || item.action === 'finalize-pending')
  ));
  if (recovery.remaining > 0 || pending) {
    return {
      ok: false,
      error: 'cleanup-pending',
      message: 'Временные файлы ещё не удалены. Повторите очистку.',
      recovery,
    };
  }
  return { ok: true, recovery };
}
