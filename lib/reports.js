import { DEFAULT_WORKSPACE_PATH } from './summary.js';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  addJournalOperation,
  discardOwnedCopy,
  newOperationId,
  publishNoReplace,
  readJournal,
  removeJournalOperation,
  verifyOwnedCopy,
} from './data-journal.js';
import { coverageLabel, projectCoverageKey } from './coverage.js';
import { withDataLock } from './locking.js';
import { containsSensitiveText, redactSensitiveText, reviewAccounting } from './evidence.js';
import {
  normalizeChannel,
  normalizeDisplayName,
  normalizeExecutor,
  normalizeExecutorSource,
  normalizeModel,
  normalizeModelSelectionSource,
  normalizePluginVersion,
  normalizeProvider,
  normalizeReasoningEffort,
  normalizeReasoningEffortSource,
} from './authorship.js';

const MAX_SLUG_CHARS = 48;
const MAX_TOPIC_CHARS = 120;

/** Calendar day in the local time zone; a date-only value stays unchanged. */
export function localDate(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = number => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function auditSlug(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_CHARS)
    .replace(/-+$/g, '') || 'project';
}

export function auditTopic(projectName, focus, locale = 'ru') {
  const clean = String(focus ?? '').trim().replace(/\s+/g, ' ');
  if (clean) return clean.length > MAX_TOPIC_CHARS ? `${clean.slice(0, MAX_TOPIC_CHARS - 1)}…` : clean;
  if (locale === 'zh') return `项目审计：${projectName}`;
  if (locale === 'en') return `Project audit: ${projectName}`;
  return `Полный аудит проекта «${projectName}»`;
}

export function uniqueRanges(coverage, files) {
  const byPath = new Map();
  for (const file of Array.isArray(files) ? files : []) {
    const filePath = typeof file === 'string' ? file : file && file.path;
    if (typeof filePath === 'string' && !byPath.has(filePath)) byPath.set(filePath, new Set());
  }
  for (const item of Array.isArray(coverage) ? coverage : []) {
    if (!item || typeof item.path !== 'string') continue;
    if (!byPath.has(item.path)) byPath.set(item.path, new Set());
    byPath.get(item.path).add(`${item.startLine}–${item.endLine}`);
  }
  return [...byPath.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export function snapshotFromInput({
  projectName, projectPath = '', generatedAt, coverage = [], files = [], reportPath = null, reportId = '',
}) {
  const ranges = uniqueRanges(coverage, files);
  return {
    project: String(projectName ?? ''),
    projectPath: String(projectPath ?? ''),
    generatedAt: generatedAt || '',
    reportPath,
    reportId: reportId || '',
    fileCount: ranges.length,
    files: ranges.map(([filePath, set]) => ({
      path: filePath,
      ranges: [...set],
    })),
  };
}

const EVIDENCE_STATUSES = new Set([
  'verified_code', 'reproduced', 'needs_check', 'missing_context', 'refuted', 'invalid_evidence', 'suggestion',
]);
const EVIDENCE_SEVERITIES = new Set(['critical', 'major', 'minor', 'suggestion']);
const EVIDENCE_VERIFICATION_STATUSES = new Set(['not-run', 'skipped', 'partial', 'complete', 'stopped']);

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isNonNegativeInt(value) {
  return Number.isInteger(value) && value >= 0;
}

function validStoredRef(ref, { requested = false } = {}) {
  if (!isRecord(ref)) return false;
  if (typeof ref.path !== 'string') return false;
  if (!requested && !ref.path) return false;
  if (requested && ref.path && ref.path.length > 500) return false;
  if (ref.pathHidden !== undefined && typeof ref.pathHidden !== 'boolean') return false;
  if (ref.pathHash !== undefined && (typeof ref.pathHash !== 'string' || !/^[0-9a-f]{16}$/.test(ref.pathHash))) return false;
  if (ref.pathHidden === true && ref.path !== '') return false;
  if (ref.pathHidden !== true && (ref.pathHash !== undefined || (requested && !ref.path))) return false;
  const validLine = value => Number.isInteger(value) && value >= 1;
  if (requested) {
    if (ref.from !== null && !validLine(ref.from)) return false;
    if (ref.to !== null && !validLine(ref.to)) return false;
    if (validLine(ref.from) && validLine(ref.to) && ref.to < ref.from) return false;
    return true;
  }
  if (!validLine(ref.from) || !validLine(ref.to) || ref.to < ref.from) return false;
  if (ref.from > 100000000 || ref.to > 100000000) return false;
  if (ref.batch !== undefined && !validLine(ref.batch)) return false;
  if (ref.quote !== undefined && typeof ref.quote !== 'string') return false;
  if (ref.truncated !== undefined && typeof ref.truncated !== 'boolean') return false;
  if (ref.hidden !== undefined && typeof ref.hidden !== 'boolean') return false;
  if (ref.hash !== undefined && typeof ref.hash !== 'string') return false;
  if (ref.problem !== undefined && typeof ref.problem !== 'string') return false;
  return true;
}

function validStoredSnapshot(snapshot, markerReportId) {
  if (!isRecord(snapshot)) return false;
  if (snapshot.schemaVersion !== 1) return false;
  if (snapshot.reportId !== undefined && typeof snapshot.reportId !== 'string') return false;
  if (markerReportId && snapshot.reportId && snapshot.reportId !== markerReportId) return false;
  if (markerReportId && !snapshot.reportId) return false;
  if (typeof snapshot.project !== 'string' || typeof snapshot.generatedAt !== 'string'
    || typeof snapshot.pluginVersion !== 'string') return false;
  if (containsSensitiveText(snapshot.project) || containsSensitiveText(snapshot.generatedAt)
    || containsSensitiveText(snapshot.pluginVersion)) return false;
  if (typeof snapshot.projectPath === 'string' && containsSensitiveText(snapshot.projectPath)) return false;
  if (!Array.isArray(snapshot.files) || !Array.isArray(snapshot.batches)) return false;
  for (const file of snapshot.files) {
    if (!isRecord(file) || typeof file.path !== 'string' || !file.path) return false;
    if (typeof file.hash !== 'string' || !/^[0-9a-f]{64}$/i.test(file.hash)) return false;
    if (!isNonNegativeInt(file.lineCount)) return false;
    if (!Array.isArray(file.sections)) return false;
    for (const section of file.sections) {
      if (!isRecord(section) || !Number.isInteger(section.from) || !Number.isInteger(section.to)
        || section.from < 1 || section.to < section.from || section.to > file.lineCount) return false;
      if (!Number.isInteger(section.batch) || section.batch < 1) return false;
    }
  }
  for (const batch of snapshot.batches) {
    if (!isRecord(batch) || !Number.isInteger(batch.index) || batch.index < 1) return false;
    if (!Number.isInteger(batch.total) || batch.total < 1) return false;
    if (batch.chars !== undefined && !isNonNegativeInt(batch.chars)) return false;
    if (!Array.isArray(batch.files) || batch.files.some(item => typeof item !== 'string')) return false;
    if (!Array.isArray(batch.sections)) return false;
    for (const section of batch.sections) {
      if (!isRecord(section) || typeof section.path !== 'string' || !section.path) return false;
      if (!Number.isInteger(section.from) || !Number.isInteger(section.to)
        || section.from < 1 || section.to < section.from) return false;
    }
  }
  const byPath = new Map(snapshot.files.map(file => [file.path, file]));
  if (byPath.size !== snapshot.files.length) return false;
  const sectionKey = (path, batch, { from, to }) => JSON.stringify([path, batch, from, to]);
  const expected = snapshot.files.flatMap(file => file.sections.map(s => sectionKey(file.path, s.batch, s)));
  const actual = [];
  const sent = new Set();
  for (const [i, batch] of snapshot.batches.entries()) {
    if (batch.index !== i + 1 || batch.total !== snapshot.batches.length || !batch.sections.length) return false;
    const paths = new Set(batch.sections.map(s => s.path));
    if (batch.files.some(path => !paths.has(path)) || paths.size !== new Set(batch.files).size) return false;
    for (const section of batch.sections) {
      if (!byPath.has(section.path) || section.to > byPath.get(section.path).lineCount) return false;
      sent.add(section.path);
      actual.push(sectionKey(section.path, batch.index, section));
    }
  }
  if (JSON.stringify(actual.sort()) !== JSON.stringify(expected.sort())) return false;
  const coverage = snapshot.coverage;
  if (!isRecord(coverage)) return false;
  for (const key of ['plannedFiles', 'sentFiles', 'totalSections', 'sentSections', 'processedFiles', 'processedSections']) {
    if (!(key in coverage)) return false;
    const value = coverage[key];
    if (value === null) {
      if (!['processedFiles', 'processedSections'].includes(key)) return false;
    } else if (!isNonNegativeInt(value)) {
      return false;
    }
  }
  if (coverage.plannedFiles !== byPath.size || coverage.sentFiles !== sent.size
    || coverage.sentSections !== actual.length || coverage.totalSections !== actual.length) return false;
  if (coverage.processedFiles !== null && coverage.processedFiles > coverage.sentFiles) return false;
  if (coverage.processedSections !== null && coverage.processedSections > coverage.sentSections) return false;
  return coverage.complete === (coverage.processedFiles === coverage.plannedFiles
    && coverage.processedSections === coverage.totalSections);
}

/**
 * Validate the stored evidence card before it reaches the client. A saved
 * report is untrusted JSON in Markdown: a broken card is hidden as a whole
 * instead of crashing the panel or showing unverified statuses.
 */
export function validateStoredEvidence(evidence, markerReportId = '') {
  if (!isRecord(evidence)) return false;
  if (evidence.schemaVersion !== 1) return false;
  if (!isRecord(evidence.snapshot) || !validStoredSnapshot(evidence.snapshot, markerReportId)) return false;
  const snapshotFiles = new Map(evidence.snapshot.files.map(file => [file.path, file]));
  const verifiedRef = (ref, requireRange = true) => {
    if (!snapshotFiles.has(ref.path)) return false;
    const lineCount = snapshotFiles.get(ref.path).lineCount;
    if (!requireRange) return true;
    if (ref.to > lineCount || !Number.isInteger(ref.batch) || typeof ref.quote !== 'string' || !ref.quote) return false;
    return snapshotFiles.get(ref.path).sections.some(section =>
      section.batch === ref.batch && section.from <= ref.from && section.to >= ref.to);
  };
  const cleanText = value => typeof value === 'string' && !containsSensitiveText(value);
  if (!Array.isArray(evidence.items)) return false;
  const seenIds = new Set();
  const statusCounts = new Map();
  let severe = 0;
  let verifiedSevere = 0;
  for (const item of evidence.items) {
    if (!isRecord(item)) return false;
    if (typeof item.id !== 'string' || !/^C(0|[1-9][0-9]*)$/.test(item.id) || seenIds.has(item.id)) return false;
    seenIds.add(item.id);
    if (!EVIDENCE_SEVERITIES.has(item.severity) || !EVIDENCE_STATUSES.has(item.status)) return false;
    if (item.status === 'suggestion' && item.severity !== 'suggestion') return false;
    if (typeof item.claim !== 'string' || !cleanText(item.claim)) return false;
    for (const key of ['evidence', 'requested', 'problems', 'reviewRefs']) {
      if (key in item && !Array.isArray(item[key])) return false;
    }
    for (const ref of item.evidence || []) {
      if (!validStoredRef(ref) || !verifiedRef(ref)) return false;
      if (ref.quote !== undefined && containsSensitiveText(ref.quote)) return false;
    }
    for (const ref of item.reviewRefs || []) {
      if (!validStoredRef(ref) || !verifiedRef(ref)) return false;
      if (ref.quote !== undefined && containsSensitiveText(ref.quote)) return false;
    }
    for (const ref of item.requested || []) {
      if (!validStoredRef(ref, { requested: true })) return false;
      if (ref.pathHidden !== true && !verifiedRef(ref, false)) return false;
    }
    for (const problem of item.problems || []) {
      if (!isRecord(problem)) return false;
      for (const key of ['code', 'message', 'path', 'actual', 'offered', 'pathHash']) {
        if (problem[key] !== undefined && typeof problem[key] !== 'string') return false;
      }
      for (const key of ['hidden', 'pathHidden']) {
        if (problem[key] !== undefined && typeof problem[key] !== 'boolean') return false;
      }
      if (problem.pathHash !== undefined && !/^[0-9a-f]{16}$/.test(problem.pathHash)) return false;
      if (problem.pathHidden === true && problem.path !== undefined && problem.path !== '') return false;
      if (problem.path !== undefined && problem.path !== '' && !verifiedRef(problem, false)) return false;
      if (problem.pathHidden !== true && problem.pathHash !== undefined) return false;
      for (const key of ['message', 'actual', 'offered']) {
        if (problem[key] !== undefined && !cleanText(problem[key])) return false;
      }
    }
    for (const key of ['reason', 'reviewReason', 'reviewMissing', 'precondition', 'action', 'effect', 'check', 'fix', 'missing']) {
      if (item[key] !== undefined && (typeof item[key] !== 'string' || !cleanText(item[key]))) return false;
    }
    if (item.duplicates !== undefined && !isNonNegativeInt(item.duplicates)) return false;
    if (['verified_code', 'reproduced', 'refuted'].includes(item.status)) {
      if (!Array.isArray(item.reviewRefs) || item.reviewRefs.length === 0) return false;
    }
    if (item.batch !== undefined && item.batch !== item.evidence?.[0]?.batch) return false;
    // Schema 1 has no trusted execution record for a reproduction.
    if (item.status === 'reproduced' || (item.status === 'verified_code' && item.missing)) return false;
    if (['verified_code', 'refuted'].includes(item.status) && item.reviewMissing) return false;
    statusCounts.set(item.status, (statusCounts.get(item.status) || 0) + 1);
    if (item.severity === 'critical' || item.severity === 'major') {
      severe += 1;
      if (item.status === 'verified_code' || item.status === 'reproduced') verifiedSevere += 1;
    }
  }
  if (!isNonNegativeInt(evidence.uniqueCandidates) || evidence.uniqueCandidates !== evidence.items.length) return false;
  if (!isNonNegativeInt(evidence.duplicates)) return false;
  if (evidence.totalCandidates !== evidence.uniqueCandidates + evidence.duplicates) return false;
  if (!isNonNegativeInt(evidence.severeHypotheses) || evidence.severeHypotheses !== severe) return false;
  if (!isNonNegativeInt(evidence.verifiedSevere) || evidence.verifiedSevere !== verifiedSevere) return false;
  if (!isRecord(evidence.counts)) return false;
  for (const status of EVIDENCE_STATUSES) {
    if (status === 'suggestion' && !(status in evidence.counts) && !statusCounts.has(status)) continue;
    const value = evidence.counts[status];
    if (!isNonNegativeInt(value)) return false;
    if (value !== (statusCounts.get(status) || 0)) return false;
  }
  if (Object.keys(evidence.counts).some(key => !EVIDENCE_STATUSES.has(key) && !(evidence.counts[key] === 0))) return false;
  if (!Array.isArray(evidence.parseErrors)) return false;
  for (const entry of evidence.parseErrors) {
    if (isRecord(entry) && Object.values(entry).some(value => !['string', 'number', 'boolean'].includes(typeof value))) return false;
    if (entry === null || (typeof entry !== 'string' && !isRecord(entry))) return false;
    if (typeof entry === 'string' && !cleanText(entry)) return false;
    if (isRecord(entry) && Object.values(entry).some(value => typeof value === 'string' && !cleanText(value))) return false;
  }
  if (typeof evidence.modelReportPresent !== 'boolean') return false;
  const coverage = evidence.coverage;
  if (!isRecord(coverage)) return false;
  for (const key of ['plannedFiles', 'sentFiles', 'totalSections', 'sentSections']) {
    if (!isNonNegativeInt(coverage[key])) return false;
  }
  for (const key of ['processedFiles', 'processedSections']) {
    if (!(key in coverage) || (coverage[key] !== null && !isNonNegativeInt(coverage[key]))) return false;
  }
  if (typeof coverage.complete !== 'boolean') return false;
  if (coverage.sentFiles > coverage.plannedFiles) return false;
  if (coverage.sentSections > coverage.totalSections) return false;
  if (coverage.processedFiles !== null && coverage.processedFiles > coverage.sentFiles) return false;
  if (coverage.processedSections !== null && coverage.processedSections > coverage.sentSections) return false;
  const snapshotCoverage = evidence.snapshot.coverage;
  for (const key of ['plannedFiles', 'sentFiles', 'totalSections', 'sentSections', 'processedFiles', 'processedSections', 'complete']) {
    if (coverage[key] !== snapshotCoverage[key]) return false;
  }
  if (coverage.plannedFiles !== evidence.snapshot.files.length) return false;
  const verification = evidence.verification;
  if (!isRecord(verification)) return false;
  if (!EVIDENCE_VERIFICATION_STATUSES.has(verification.status)) return false;
  if (verification.mode !== undefined && verification.mode !== 'programmatic' && verification.mode !== 'review') return false;
  for (const key of ['attempts', 'groups', 'processed', 'remaining', 'elapsedMs', 'inputChars']) {
    if (!isNonNegativeInt(verification[key])) return false;
  }
  const accounting = reviewAccounting(evidence);
  for (const key of ['answered', 'rejected', 'unanswered']) {
    if (verification[key] !== undefined && (!isNonNegativeInt(verification[key])
      || verification.mode !== 'review' || verification[key] !== accounting[key])) return false;
  }
  if (verification.tokens !== null && verification.tokens !== undefined && !isNonNegativeInt(verification.tokens)) return false;
  if (verification.processed > severe || verification.remaining > severe) return false;
  const decisions = evidence.counts.verified_code + evidence.counts.refuted;
  if (decisions && (verification.mode !== 'review' || !verification.attempts || !verification.groups
    || verification.processed < decisions || !['complete', 'partial'].includes(verification.status))) return false;
  if (verification.processed + verification.remaining > severe) return false;
  if (verification.attempts > Math.max(verification.groups, verification.processed)) return false;
  if (verification.errors !== undefined && !Array.isArray(verification.errors)) return false;
  if (Array.isArray(verification.errors)) {
    for (const entry of verification.errors) {
      if (typeof entry !== 'string' && !isRecord(entry)) return false;
      if (isRecord(entry) && Object.values(entry).some(value => !['string','number','boolean'].includes(typeof value))) return false;
      if (typeof entry === 'string' && !cleanText(entry)) return false;
      if (isRecord(entry) && Object.values(entry).some(value => typeof value === 'string' && !cleanText(value))) return false;
    }
  }
  return true;
}

export function parseReportSnapshot(text, reportPath = null) {
  const source = String(text ?? '').replace(/^\uFEFF/, '');
  const lines = source.split(/\r?\n/);
  let marker = null;
  const separatorIndex = lines.findIndex(line => line.trim() === '---');
  const headerLines = lines.slice(0, separatorIndex === -1 ? Math.min(lines.length, 40) : separatorIndex);
  const titleLine = headerLines.find(line => /^\s*#\s+Аудит проекта «[^»]+»\.?\s*$/.test(line));
  const titleMatch = /^\s*#\s+Аудит проекта «([^»]+)»\.?\s*$/.exec(titleLine || '');
  const project = titleMatch ? titleMatch[1].trim() : '';
  const parseServiceList = () => {
    const files = [];
    const seen = new Set();
    let headerSeen = false;
    let inList = false;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!inList) {
        if (/^-\s+(Файлов передано на проверку|Режим):/.test(line)) headerSeen = true;
        if (headerSeen && /^##\s+Файлы, переданные на проверку\s*$/.test(line)) inList = true;
        continue;
      }
      if (!line) continue;
      if (/^(---|##\s+|```)/.test(line)) break;
      const match = /^- `([^`]+)`(?:\s+\(строки ([^)]*)\))?\s*$/.exec(line);
      if (!match) break;
      const filePath = match[1];
      if (seen.has(filePath)) continue;
      seen.add(filePath);
      files.push({
        path: filePath,
        ranges: match[2]
          ? match[2].split(/,\s*/).map(item => item.trim()).filter(Boolean)
          : [],
      });
    }
    return files;
  };
  for (let index = 0; index < Math.min(lines.length, 5); index += 1) {
    const line = lines[index].trim();
    if (!line) continue;
    const match = /^<!--\s*code-mentor-audit:\s*(\{[^\r\n]*\})\s*-->$/.exec(line);
    if (match) {
      try {
        marker = JSON.parse(match[1]);
      } catch {
        marker = null;
      }
    }
    break;
  }
  if (marker && marker.version === 2 && Array.isArray(marker.files)) {
    const markerFiles = [];
    const seen = new Set();
    for (const item of marker.files) {
      if (!item || typeof item !== 'object' || typeof item.path !== 'string') continue;
      if (seen.has(item.path)) continue;
      seen.add(item.path);
      markerFiles.push({
        path: item.path,
        ranges: Array.isArray(item.ranges) ? item.ranges.map(String) : [],
        ...(typeof item.hash === 'string' ? { hash: item.hash } : {}),
      });
    }
    const service = parseServiceList();
    if (markerFiles.length > 0) {
      for (const file of markerFiles) {
        if (file.ranges.length > 0) continue;
        const legacyFile = service.find(item => item.path === file.path);
        if (legacyFile) file.ranges = legacyFile.ranges;
      }
    }
    const markerReportId = typeof marker.reportId === 'string' ? marker.reportId : '';
    let evidence = null;
    let evidenceInvalid = marker.evidenceLocation !== undefined
      && (marker.evidenceLocation !== 'footer' || marker.evidence !== undefined);
    // Keep the report atomic. Older snapshots store evidence in the header.
    if (marker.evidenceLocation === 'footer') {
      const footer = /^<!-- code-mentor-evidence: (\{[^\r\n]*\}) -->$/.exec(source.trimEnd().split('\n').pop());
      try {
        marker.evidence = footer && JSON.parse(footer[1]);
        if (!marker.evidence) evidenceInvalid = true;
      } catch {
        evidenceInvalid = true;
      }
    }
    if (!evidenceInvalid && marker.evidence !== undefined && marker.evidence !== null) {
      const hashes = new Map(markerFiles.map(file => [file.path, file.hash]));
      if (validateStoredEvidence(marker.evidence, markerReportId)
        && marker.evidence.snapshot.files.length === hashes.size
        && marker.evidence.snapshot.files.every(file => hashes.get(file.path) === file.hash)) evidence = marker.evidence;
      else evidenceInvalid = true;
    }
    return {
      project,
      projectPath: typeof marker.projectPath === 'string' ? marker.projectPath : '',
      generatedAt: typeof marker.auditedAt === 'string' ? marker.auditedAt : '',
      reportPath,
      reportId: markerReportId,
      fileCount: markerFiles.length,
      files: markerFiles,
      ...(evidence ? { evidence } : {}),
      ...(evidenceInvalid ? { evidenceInvalid: true } : {}),
    };
  }
  const headerText = headerLines.join('\n');
  const dateMatch = /^[ \t]*- Дата:[ \t]*(.+?)[ \t]*$/m.exec(headerText);
  let projectPath = '';
  const pathMatch = /^[ \t]*- Папка проекта:[ \t]*`([^`]+)`[ \t]*$/m.exec(headerText)
    || /^[ \t]*- Папка проекта:[ \t]*(.+?)[ \t]*$/m.exec(headerText);
  if (pathMatch) projectPath = pathMatch[1].trim();
  const generatedAt = marker && typeof marker.auditedAt === 'string' && marker.auditedAt
    ? marker.auditedAt
    : (dateMatch ? dateMatch[1].trim() : '');
  const reportId = marker && typeof marker.reportId === 'string' ? marker.reportId : '';
  const files = parseServiceList();
  return {
    project,
    projectPath,
    generatedAt,
    reportPath,
    reportId,
    fileCount: files.length,
    files,
  };
}

/** Build the whitelisted provenance fields stored in a new audit record. */
export function provenanceRecordFields(provenance) {
  if (!provenance || typeof provenance !== 'object' || Array.isArray(provenance)) return {};
  const executor = normalizeExecutor(provenance.executor);
  const provider = normalizeProvider(provenance.provider);
  const model = normalizeModel(provenance.model);
  const pluginVersion = normalizePluginVersion(provenance.plugin_version ?? provenance.pluginVersion);
  const executorSource = normalizeExecutorSource(
    provenance.executor_source ?? provenance.executorSource,
    executor,
  );
  const fields = {
    executor,
    channel: normalizeChannel(provenance.channel),
    provider,
    model,
    plugin_version: pluginVersion,
    executor_source: executorSource,
  };
  const extendedKeys = [
    'provider_name', 'providerName',
    'model_name', 'modelName',
    'reasoning_effort', 'reasoningEffort',
    'reasoning_effort_name', 'reasoningEffortName',
    'reasoning_effort_source', 'reasoningEffortSource',
    'model_selection_source', 'modelSelectionSource',
  ];
  if (extendedKeys.some(key => Object.hasOwn(provenance, key))) {
    fields.provider_name = normalizeDisplayName(provenance.provider_name ?? provenance.providerName);
    fields.model_name = normalizeDisplayName(provenance.model_name ?? provenance.modelName);
    fields.reasoning_effort = normalizeReasoningEffort(provenance.reasoning_effort ?? provenance.reasoningEffort);
    fields.reasoning_effort_name = normalizeDisplayName(
      provenance.reasoning_effort_name ?? provenance.reasoningEffortName,
    );
    fields.reasoning_effort_source = normalizeReasoningEffortSource(
      provenance.reasoning_effort_source ?? provenance.reasoningEffortSource,
    );
    fields.model_selection_source = normalizeModelSelectionSource(
      provenance.model_selection_source ?? provenance.modelSelectionSource,
    );
  }
  return fields;
}

function labeledValue(name, id) {
  if (!id) return '';
  return name && name !== id ? `${name} (${id})` : id;
}

/** Human-readable launch model facts for the saved report header. */
function provenanceHeaderLines(locale, provenance) {
  if (!provenance || typeof provenance !== 'object') return [];
  const fields = provenanceRecordFields(provenance);
  const lines = [];
  if (fields.provider || fields.model) {
    const providerLabel = labeledValue(fields.provider_name, fields.provider);
    const modelLabel = labeledValue(fields.model_name, fields.model);
    if (locale === 'zh') lines.push(`- 模型：${modelLabel} · 提供商 ${providerLabel}`);
    else if (locale === 'en') lines.push(`- Model: ${modelLabel} · provider ${providerLabel}`);
    else lines.push(`- Модель: ${modelLabel} · провайдер ${providerLabel}`);
  }
  const source = fields.reasoning_effort_source;
  if (source) {
    let effortLabel = '';
    if (source === 'explicit' && fields.reasoning_effort) {
      effortLabel = labeledValue(fields.reasoning_effort_name, fields.reasoning_effort);
    } else if (source === 'provider-default') {
      effortLabel = locale === 'zh'
        ? `提供商默认${fields.reasoning_effort_name ? `（${fields.reasoning_effort_name}）` : ''}`
        : locale === 'en'
          ? `provider default${fields.reasoning_effort_name ? ` (${fields.reasoning_effort_name})` : ''}`
          : `по умолчанию провайдера${fields.reasoning_effort_name ? ` (${fields.reasoning_effort_name})` : ''}`;
    } else if (source === 'unsupported') {
      effortLabel = locale === 'zh' ? '不支持' : locale === 'en' ? 'not supported' : 'не поддерживается';
    } else {
      effortLabel = locale === 'zh' ? '未确定' : locale === 'en' ? 'not determined' : 'не определён';
    }
    if (locale === 'zh') lines.push(`- 推理强度：${effortLabel}`);
    else if (locale === 'en') lines.push(`- Reasoning effort: ${effortLabel}`);
    else lines.push(`- Reasoning Effort: ${effortLabel}`);
  }
  const selectionSource = fields.model_selection_source;
  if (selectionSource) {
    const label = selectionSource === 'dsh'
      ? (locale === 'zh' ? 'DSH 默认设置' : locale === 'en' ? 'DSH default settings' : 'настройки DSH по умолчанию')
      : selectionSource === 'saved'
        ? (locale === 'zh' ? 'Code Mentor 保存的项目设置' : locale === 'en' ? 'saved Code Mentor settings' : 'сохранённая настройка Code Mentor')
        : (locale === 'zh' ? '启动时的一次性选择' : locale === 'en' ? 'one-time launch choice' : 'разовый выбор при запуске');
    if (locale === 'zh') lines.push(`- 模型选择来源：${label}`);
    else if (locale === 'en') lines.push(`- Model selection source: ${label}`);
    else lines.push(`- Источник выбора модели: ${label}`);
  }
  return lines;
}

function markerJson(value) {
  return JSON.stringify(value).replace(/[<>\u2028\u2029]/g, ch =>
    '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
}

export function buildAuditMarkdown({
  locale = 'ru', projectName, projectPath = '', focus = '', files = [], coverage = [], report = '', generatedAt,
  reportId = '', provenance = null, evidence = null,
}) {
  const ts = generatedAt || new Date().toISOString();
  const ranges = uniqueRanges(coverage, files);
  const snapshotFiles = [];
  const seen = new Set();
  const hashByPath = new Map();
  for (const file of Array.isArray(files) ? files : []) {
    if (!file) continue;
    const filePath = typeof file === 'string' ? file : file.path;
    if (typeof filePath !== 'string') continue;
    const normalized = filePath.replace(/\\/g, '/');
    if (typeof file === 'object' && typeof file.hash === 'string' && /^[0-9a-f]{64}$/i.test(file.hash)) {
      hashByPath.set(normalized, file.hash.toLowerCase());
    }
  }
  for (const [entryPath, set] of ranges) {
    if (seen.has(entryPath)) continue;
    seen.add(entryPath);
    const hash = hashByPath.get(entryPath.replace(/\\/g, '/')) || hashByPath.get(entryPath) || '';
    snapshotFiles.push({ path: entryPath, hash });
  }
  const markerEvidence = evidence && typeof evidence === 'object' && !Array.isArray(evidence)
    ? {
      ...evidence,
      ...(evidence.snapshot && typeof evidence.snapshot === 'object'
        ? { snapshot: { ...evidence.snapshot, reportId } }
        : {}),
    }
    : null;
  const projectNameSafe = redactSensitiveText(String(projectName ?? ''));
  const projectKey = projectPath ? projectCoverageKey(projectPath) : '';
  const projectPathSafe = coverageLabel(String(projectPath ?? ''), projectKey);
  const focusSafe = redactSensitiveText(String(focus ?? '').trim()).replace(/[\r\n]+/g, ' ').replace(/<!--/g, '&lt;!--');
  const modelLines = provenanceHeaderLines(locale, provenance);
  const marker = {
    version: 2,
    reportId,
    projectPath: projectPathSafe,
    ...(projectKey && projectKey.startsWith('sha256:') ? { projectKey } : {}),
    auditedAt: ts,
    ...(provenance ? { provenance: provenanceRecordFields(provenance) } : {}),
    ...(markerEvidence ? { evidenceLocation: 'footer' } : {}),
    files: snapshotFiles.map((item, index) => ({
      path: item.path,
      hash: item.hash,
      ranges: [...(ranges[index]?.[1] || [])],
    })),
  };
  const lines = [
    ...(reportId ? [`<!-- code-mentor-audit: ${markerJson(marker)} -->`, ''] : []),
    locale === 'zh'
      ? (`# 项目审计：「${projectNameSafe}」`)
      : locale === 'en' ? (`# Project audit: ${projectNameSafe}`) : (`# Аудит проекта «${projectNameSafe}»`),
    '',
    locale === 'zh' ? (`- 日期：${ts}`) : locale === 'en' ? (`- Date: ${ts}`) : (`- Дата: ${ts}`),
    locale === 'zh'
      ? (projectPathSafe ? `- 项目文件夹：\`${projectPathSafe}\`` : null)
      : locale === 'en' ? (projectPathSafe ? `- Project folder: \`${projectPathSafe}\`` : null) : (projectPathSafe ? `- Папка проекта: \`${projectPathSafe}\`` : null),
    locale === 'zh'
      ? (`- 关注点：${focusSafe || '完整审计，无额外关注点'}`)
      : locale === 'en' ? (`- Focus: ${focusSafe || 'full audit'}`) : (`- Фокус: ${focusSafe || 'полный аудит без дополнительного фокуса'}`),
    locale === 'zh'
      ? (`- 提交审查的文件数：${ranges.length}`)
      : locale === 'en' ? (`- Files submitted: ${ranges.length}`) : (`- Файлов передано на проверку: ${ranges.length}`),
    ...modelLines,
    locale === 'zh'
      ? ('- 模式：只读——项目文件未被修改。')
      : locale === 'en' ? ('- Read-only review. No project files were changed.') : ('- Режим: только чтение — файлы проекта не изменялись.'),
    '',
    locale === 'zh'
      ? ('## 提交审查的文件')
      : locale === 'en' ? ('## Files submitted for review') : ('## Файлы, переданные на проверку'),
    '',
    ...ranges.map(([filePath, set]) => {
      const text = [...set].join(', ');
      return text
        ? `- \`${filePath}\` (${locale === 'zh' ? `第 ${text} 行` : locale === 'en' ? `lines ${text}` : `строки ${text}`})`
        : `- \`${filePath}\``;
    }),
    '',
    '---',
    '',
    String(report ?? '').trim(),
    ...(reportId && markerEvidence ? ['', `<!-- code-mentor-evidence: ${markerJson(markerEvidence)} -->`] : []),
    '',
  ].filter(line => line !== null);
  return lines.join('\n');
}

async function readScoresSource(scoresPath) {
  try {
    return await readFile(scoresPath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return '';
    throw error;
  }
}

function sha256Text(value) {
  return createHash('sha256').update(String(value ?? ''), 'utf8').digest('hex');
}

async function documentOwnedBy(filePath, reportId, expectedHash = '') {
  if (!reportId) return false;
  try {
    const raw = await readFile(filePath);
    const text = raw.toString('utf8');
    if (parseReportSnapshot(text, null).reportId !== reportId) return false;
    if (expectedHash && createHash('sha256').update(raw).digest('hex') !== expectedHash) return false;
    return true;
  } catch {
    return false;
  }
}

/** Append one record atomically (whole file is rewritten under the data lock). */
async function appendScoreRecord(workspacePath, record) {
  const progressDir = path.join(workspacePath, 'progress');
  await mkdir(progressDir, { recursive: true });
  const target = path.join(progressDir, 'scores.jsonl');
  let source = await readScoresSource(target);
  if (source && !source.endsWith('\n')) source += '\n';
  const content = `${source}${JSON.stringify(record)}\n`;
  const temporary = path.join(
    progressDir,
    `.scores.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`,
  );
  await writeFile(temporary, content, 'utf8');
  await rename(temporary, target);
}

function nextReportName(auditsDir, base, reserved = new Set()) {
  for (let index = 1; index <= 500; index += 1) {
    const candidate = index === 1 ? `${base}.md` : `${base}-${index}.md`;
    if (!existsSync(path.join(auditsDir, candidate)) && !reserved.has(`audits/${candidate}`)) return candidate;
  }
  return '';
}

/**
 * Save a finished project audit to code-mentor/audits and append a score record.
 *
 * Commit protocol (see data-journal.js):
 *   1. markdown is written into audits/.staging/<id>.md (outside the report list);
 *   2. a journal entry is written;
 *   3. the score row is appended atomically — this is the commit point;
 *   4. the staged document is renamed into audits/;
 *   5. the journal entry and staging copy are removed.
 * A failure before step 3 removes the staged document and the journal entry, so
 * neither the report nor the score row exists. A failure after step 3 leaves a
 * journal entry; the next lock holder finishes the rename (recoverPending).
 */
export async function saveAuditReport(workspacePath, {
  locale = 'ru', projectName, projectPath = '', focus = '', files = [], coverage = [], report = '', generatedAt,
  provenance = null, evidence = null,
}, deps = {}) {
  const ts = generatedAt || new Date().toISOString();
  const date = localDate(ts) || localDate(new Date());
  const safeProjectName = redactSensitiveText(String(projectName ?? ''));
  const safeFocus = redactSensitiveText(String(focus ?? ''));
  const topic = auditTopic(safeProjectName, safeFocus, locale);
  const base = `${date}-${auditSlug(safeProjectName)}-audit`;
  const reportId = `audit-${Date.now().toString(36)}-${randomBytes(5).toString('hex')}`;
  const operationId = newOperationId();
  const auditsDir = path.join(workspacePath, 'audits');
  const progressDir = path.join(workspacePath, 'progress');
  const stagingRelative = `audits/.staging/${operationId}.md`;
  const stagingAbsolute = path.join(workspacePath, stagingRelative);

  const writeStaging = deps.writeStaging || ((target, content) => writeFile(target, content, { encoding: 'utf8', flag: 'wx' }));
  const appendRecord = deps.appendRecord || ((record) => appendScoreRecord(workspacePath, record));
  const publishFinal = deps.publishFinal || publishNoReplace;
  const beforePublish = deps.beforePublish || null;
  const removeStaging = deps.removeStaging || unlink;
  const writeJournal = deps.addJournalOperation || addJournalOperation;
  const dropJournal = deps.removeJournalOperation || removeJournalOperation;

  const markdown = buildAuditMarkdown({
    locale, projectName: safeProjectName, projectPath, focus: safeFocus, files, coverage, report, generatedAt: ts, reportId, provenance, evidence,
  });
  const markdownHash = sha256Text(markdown);

  return withDataLock(workspacePath, async handle => {
    if (handle.recovery?.blocking) {
      const error = new Error('recovery-conflict');
      error.code = 'recovery-conflict';
      error.recovery = handle.recovery;
      throw error;
    }
    await mkdir(auditsDir, { recursive: true });
    await mkdir(path.join(auditsDir, '.staging'), { recursive: true });
    await mkdir(progressDir, { recursive: true });
    const journal = await readJournal(workspacePath);
    const reserved = new Set(
      journal.operations
        .filter(operation => operation && operation.reportPath)
        .map(operation => operation.reportPath),
    );
    const fileName = nextReportName(auditsDir, base, reserved);
    if (!fileName) throw new Error('audit-file-limit');
    const reportPath = `audits/${fileName}`;
    const finalAbsolute = path.join(auditsDir, fileName);

    const record = {
      ts,
      project: safeProjectName.trim(),
      kind: 'audit',
      topic,
      mentor: null,
      mentor_by: null,
      ...(provenance ? provenanceRecordFields(provenance) : {}),
      learner: null,
      notes: locale === 'zh'
        ? `Code Mentor 内置审计；报告：${reportPath}；文件数：${uniqueRanges(coverage, files).length}`
        : `Встроенный аудит Code Mentor; отчёт: ${reportPath}; файлов: ${uniqueRanges(coverage, files).length}`,
      unclear: [],
      verified: [],
      review_next: null,
      report_path: reportPath,
      report_id: reportId,
    };

    // 1. stage the document
    try {
      await writeStaging(stagingAbsolute, markdown);
    } catch (error) {
      if (error?.code === 'EEXIST') throw error;
      await discardOwnedCopy(stagingAbsolute, { reportId, contentHash: markdownHash }).catch(() => {});
      throw error;
    }

    // 2. journal entry
    try {
      await writeJournal(workspacePath, {
        id: operationId,
        schema: 2,
        type: 'create',
        reportPath,
        reportId,
        contentHash: markdownHash,
        coverage: Boolean(projectPath && files.length),
        stagingPath: stagingRelative,
        record: { ts, report_path: reportPath, report_id: reportId },
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      await discardOwnedCopy(stagingAbsolute, { reportId, contentHash: markdownHash }).catch(() => {});
      throw error;
    }

    // 3. commit: append score row atomically. On failure roll back before commit.
    try {
      await appendRecord(record);
    } catch (error) {
      let keepJournal = false;
      try {
        keepJournal = (await discardOwnedCopy(stagingAbsolute, { reportId, contentHash: markdownHash })).exists;
      } catch {
        keepJournal = true;
      }
      if (!keepJournal) await dropJournal(workspacePath, operationId).catch(() => {});
      throw error;
    }

    // 4. commit succeeded: move the document into place. Post-commit failures
    // are repaired by recovery and never roll the committed record back.
    let committed = true;
    let warning = '';
    let recovery = null;
    try {
      if (beforePublish) {
        await beforePublish({
          stagingPath: stagingAbsolute,
          finalPath: finalAbsolute,
          reportId,
          contentHash: markdownHash,
        });
      }
      await publishFinal(stagingAbsolute, finalAbsolute, { reportId, contentHash: markdownHash });
    } catch (error) {
      warning = 'finalize-pending';
      // Recovery result must be inspected explicitly: a foreign file with the
      // same name is not our document. If ownership or cleanup is unresolved,
      // keep the journal and staging copy intact for the next recovery.
      try {
        const { recoverPending } = await import('./data-journal.js');
        recovery = await recoverPending(workspacePath);
      } catch (recoveryError) {
        recovery = {
          recovered: 0,
          remaining: 1,
          blocking: true,
          issues: [{
            id: operationId,
            type: 'create',
            action: 'recovery-error',
            blocking: true,
            error: String(recoveryError?.message || recoveryError),
          }],
        };
      }
      const owned = await documentOwnedBy(finalAbsolute, reportId, markdownHash);
      if (!owned || recovery.blocking || recovery.remaining > 0) {
          const blockingIssue = Array.isArray(recovery.issues)
          ? recovery.issues.find(item => item && item.blocking)
          : null;
        warning = blockingIssue?.action || 'finalize-pending';
        return {
          reportPath, project: record.project, topic, ts, scoreRecorded: true,
          reportId, committed, warning, recovery, dashboard: null, documentReady: false,
          ...(provenance ? { provenance: provenanceRecordFields(provenance) } : {}),
          ...(evidence ? { evidence } : {}),
          snapshot: parseReportSnapshot(markdown, reportPath),
        };
      }
    }

    let documentReady = await documentOwnedBy(finalAbsolute, reportId, markdownHash);
    if (!documentReady) {
      return {
        reportPath, project: record.project, topic, ts, scoreRecorded: true,
        reportId, committed, warning: 'conflict-final', dashboard: null,
        documentReady: false,
        ...(provenance ? { provenance: provenanceRecordFields(provenance) } : {}),
        ...(evidence ? { evidence } : {}),
        ...(recovery ? { recovery } : {}),
        snapshot: parseReportSnapshot(markdown, reportPath),
      };
    }

    // 5. cleanup
    let cleanupPending = false;
    const stagingInfo = await verifyOwnedCopy(stagingAbsolute, { reportId, contentHash: markdownHash });
    if (stagingInfo.exists && !stagingInfo.safe) {
      warning = warning || 'cleanup-pending';
      cleanupPending = true;
    } else if (stagingInfo.exists && !stagingInfo.owned) {
      // A foreign file at the staging name is preserved; the committed
      // document is already verified, so only the warning remains.
      warning = warning || 'conflict-staging';
      cleanupPending = true;
    } else if (stagingInfo.exists) {
      try {
        const cleanup = await discardOwnedCopy(stagingAbsolute, { reportId, contentHash: markdownHash }, finalAbsolute);
        if (cleanup.exists) {
          warning = warning || 'conflict-staging';
          cleanupPending = true;
        }
      } catch {
        warning = warning || 'cleanup-pending';
        cleanupPending = true;
      }
    }
    await rmdir(path.join(auditsDir, '.staging')).catch(() => {});
    documentReady = await documentOwnedBy(finalAbsolute, reportId, markdownHash);
    if (!documentReady) {
      warning = 'finalize-pending';
      cleanupPending = true;
    }
    if (!cleanupPending) {
      try {
        await dropJournal(workspacePath, operationId);
      } catch {
        warning = warning || 'cleanup-pending';
        cleanupPending = true;
      }
    }
    let versionFields = {};
    try {
      const history = await import('./history.js');
      const [scores, descriptors, finalText] = await Promise.all([
        history.readScores(workspacePath),
        history.listReportDescriptorsForLinks(workspacePath),
        readFile(finalAbsolute, 'utf8'),
      ]);
      const links = history.resolveReportLinks(descriptors, scores.entries);
      const link = links.get(reportPath)
        || { status: 'none', via: null, entry: null, lineIndex: null };
      if (link.status === 'linked') {
        versionFields = history.documentRevision(finalText, link, scores, reportPath);
      }
    } catch {
      // A ready document without a verified link revision must not present
      // an invented version; the client will require an explicit refresh.
      versionFields = {};
    }
    return {
      reportPath, project: record.project, topic, ts, scoreRecorded: true,
      reportId, committed, ...(warning ? { warning } : {}), dashboard: null,
      documentReady,
      ...(provenance ? { provenance: provenanceRecordFields(provenance) } : {}),
      ...(evidence ? { evidence } : {}),
      ...versionFields,
      ...(recovery ? { recovery } : {}),
      snapshot: parseReportSnapshot(markdown, reportPath),
    };
  });
}

/** Run build_dashboard.py; returns diagnostics instead of throwing. */
function runDashboardBuild(workspacePath, options = {}) {
  return new Promise(resolve => {
    try {
      const local = path.join(workspacePath, 'tools', 'build_dashboard.py');
      const bundled = fileURLToPath(new URL('../tools/build_dashboard.py', import.meta.url));
      const script = path.resolve(workspacePath) === DEFAULT_WORKSPACE_PATH ? bundled : local;
      if (!existsSync(script)) {
        resolve({ ok: false, error: 'dashboard-script-missing', message: 'Не найден tools/build_dashboard.py.' });
        return;
      }
      const timeout = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : 15000;
      const env = { ...process.env };
      if (options.lockHeld) env.CODE_MENTOR_LOCK_HELD = '1';
      execFile('python', [script, '--scores', path.join(workspacePath, 'progress', 'scores.jsonl'), '--output', path.join(workspacePath, 'dashboard.html')], { cwd: workspacePath, timeout, windowsHide: true, env }, (error, stdout, stderr) => {
        if (error) {
          const timedOut = Boolean(error.killed || error.signal);
          resolve({
            ok: false,
            error: timedOut ? 'dashboard-timeout' : 'dashboard-failed',
            message: timedOut
              ? 'Сборка dashboard.html превысила время ожидания.'
              : 'Не удалось пересобрать dashboard.html.',
            detail: String(stderr || error.message || '').trim().slice(0, 300),
          });
          return;
        }
        resolve({ ok: true, output: String(stdout || '').trim().slice(0, 300) });
      });
    } catch (error) {
      resolve({ ok: false, error: 'dashboard-failed', message: String(error?.message || error) });
    }
  });
}

/**
 * Rebuild dashboard.html while holding the shared data lock, so an earlier
 * build can never replace a newer dashboard. Returns diagnostics.
 */
export async function rebuildDashboard(workspacePath, options = {}) {
  if (options.locked) return runDashboardBuild(workspacePath, { ...options, lockHeld: true });
  try {
    return await withDataLock(workspacePath, (handle) => {
      const recovery = handle && handle.recovery;
      if (recovery && (recovery.corrupt || recovery.blocking
        || recovery.remaining === null || recovery.remaining > 0
        || (Array.isArray(recovery.issues) && recovery.issues.some(item => item && item.blocking)))) {
        return {
          ok: false,
          error: 'recovery-conflict',
          message: 'Восстановление данных не завершено: сводка не пересобрана.',
          recovery,
        };
      }
      return runDashboardBuild(workspacePath, { ...options, lockHeld: true });
    }, {
      timeoutMs: options.lockTimeoutMs,
    });
  } catch (error) {
    const busy = error && error.code === 'data-lock-busy';
    return {
      ok: false,
      error: busy ? 'data-lock-busy' : 'dashboard-failed',
      message: busy
        ? 'Данные заняты другим процессом: сводка не пересобрана.'
        : 'Не удалось пересобрать dashboard.html.',
      detail: String(error?.message || error).slice(0, 300),
    };
  }
}
