import { recoveryWarning } from './data-journal.js';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { homedir } from 'node:os';
import { normalizeReportPath } from './report-path.js';
import { withDataLock } from './locking.js';
import { buildAuditQuality, deriveAudit } from './authorship.js';
import { scoreNumber, averageScores } from './score-number.js';

/** Path to the learning workspace; overridden by the bundle config. */
export const DEFAULT_WORKSPACE_PATH = path.join(homedir(), '.dsh', 'code-mentor');

/** Kinds written by code-mentor/tools/record_score.py. Unknown kinds stay readable. */
export const KINDS = new Set([
  'lesson',
  'quiz',
  'review',
  'code-review',
  'explanation',
  'audit',
  'improvement',
]);

/** Kinds that describe code work rather than a learning session. */
export const CODE_KINDS = new Set(['audit', 'review', 'code-review', 'improvement']);

export function isCodeKind(kind) {
  return CODE_KINDS.has(text(kind).toLowerCase().replace(/_/g, '-'));
}

const UNKNOWN = '—';

function text(value) {
  if (value === null || value === undefined) return '';
  return typeof value === 'string' ? value.trim() : '';
}

export function scoreValue(value) {
  return scoreNumber(value);
}

export function unclearList(value) {
  if (Array.isArray(value)) return value.map(text).filter(Boolean);
  const one = text(value);
  return one ? [one] : [];
}

function isoDate(value) {
  const raw = text(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const instant = new Date(raw);
  if (Number.isFinite(instant.getTime())) return localDate(instant);
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  return match ? match[1] : raw;
}

function instantValue(value) {
  const ms = Date.parse(text(value));
  return Number.isFinite(ms) ? ms : -Infinity;
}

function localDate(date = new Date()) {
  const pad = number => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseScores(source) {
  const rows = [];
  let skippedLines = 0;
  const input = String(source ?? '').replace(/^\uFEFF/, '');
  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    let value;
    try {
      value = JSON.parse(line);
    } catch {
      skippedLines += 1;
      continue;
    }
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      skippedLines += 1;
      continue;
    }
    rows.push(value);
  }
  return { rows, skippedLines };
}

function latestByTopic(rows) {
  const latest = new Map();
  for (const row of rows) {
    const key = `${text(row.project) || UNKNOWN}\u0000${text(row.topic) || UNKNOWN}`;
    latest.set(key, row);
  }
  return [...latest.values()];
}

function topicKey(row) {
  return `${text(row.project) || UNKNOWN}\u0000${text(row.topic) || UNKNOWN}`;
}

function reportPathOf(row) {
  const fields = [];
  for (const key of ['report_path', 'reportPath']) {
    const raw = text(row[key]);
    if (raw) fields.push({ raw, normalized: normalizeReportPath(raw) });
  }
  if (fields.length === 0) return null;
  if (fields.length > 1 && new Set(fields.map(item => item.normalized)).size !== 1) return null;
  return fields.every(item => item.normalized) ? fields[0].normalized : null;
}

function reportLinkInfo(row, rowIndex, rowLinks) {
  const index = typeof row?.__cmRowIndex === 'number' ? row.__cmRowIndex : rowIndex;
  if (Array.isArray(rowLinks) && rowLinks[index]) return rowLinks[index];
  const explicit = reportPathOf(row);
  if (explicit) return { reportPath: explicit, linkStatus: 'linked' };
  return { reportPath: null, linkStatus: 'none' };
}

export function buildSummary(rows, options = {}) {
  const today = isoDate(options.today) || localDate();
  const generatedAt = options.generatedAt || new Date().toISOString();
  const projectFilter = text(options.project);

  const sorted = [...rows].sort((a, b) => instantValue(a.ts) - instantValue(b.ts));
  const projects = [...new Set(sorted.map(row => text(row.project)).filter(Boolean))].sort();
  const scoped = projectFilter
    ? sorted.filter(row => text(row.project) === projectFilter)
    : sorted;

  const totals = { mentor: { values: [] }, learner: { values: [] } };
  const learning = { mentor: { values: [] }, learner: { values: [] } };
  for (const row of scoped) {
    const mentor = scoreValue(row.mentor);
    const learner = scoreValue(row.learner);
    if (mentor !== null) totals.mentor.values.push(mentor);
    if (learner !== null) totals.learner.values.push(learner);
    if (!isCodeKind(row.kind)) {
      if (mentor !== null) learning.mentor.values.push(mentor);
      if (learner !== null) learning.learner.values.push(learner);
    }
  }
  const average = slot => (slot.values.length === 0 ? null : averageScores(slot.values, 1).rounded);

  const latest = latestByTopic(scoped);
  const due = [];
  const weak = [];
  for (const row of latest) {
    const reviewNext = isoDate(row.review_next);
    const learner = scoreValue(row.learner);
    if (!isCodeKind(row.kind) && reviewNext && reviewNext <= today) {
      due.push({
        project: text(row.project) || UNKNOWN,
        topic: text(row.topic) || UNKNOWN,
        learner,
        reviewNext,
      });
    }
    if (learner !== null && learner < 7) {
      weak.push({
        project: text(row.project) || UNKNOWN,
        topic: text(row.topic) || UNKNOWN,
        learner,
      });
    }
  }
  due.sort((a, b) => a.reviewNext.localeCompare(b.reviewNext)
    || a.topic.localeCompare(b.topic, 'ru')
    || a.project.localeCompare(b.project, 'ru'));
  weak.sort((a, b) => a.learner - b.learner
    || a.topic.localeCompare(b.topic, 'ru')
    || a.project.localeCompare(b.project, 'ru'));

  const trend = scoped.slice(-7).map(row => ({
    date: isoDate(row.ts),
    ts: String(row.ts ?? ''),
    project: text(row.project) || UNKNOWN,
    mentor: scoreValue(row.mentor),
    mentorBy: text(row.mentor_by) || null,
    learner: scoreValue(row.learner),
    topic: text(row.topic) || UNKNOWN,
  }));

  let next = null;
  const latestState = new Map();
  for (const row of scoped) latestState.set(topicKey(row), row);
  const unclearRow = [...scoped].reverse().find(row => latestState.get(topicKey(row)) === row
    && unclearList(row.unclear).length > 0);
  if (unclearRow) {
    const codeWork = isCodeKind(unclearRow.kind);
    const linkInfo = codeWork ? reportLinkInfo(unclearRow, scoped.indexOf(unclearRow), options.rowLinks) : null;
    next = {
      reason: codeWork ? 'limitations' : 'unclear',
      project: text(unclearRow.project) || UNKNOWN,
      topic: text(unclearRow.topic) || UNKNOWN,
      kind: text(unclearRow.kind),
      date: isoDate(unclearRow.ts),
      unclear: unclearList(unclearRow.unclear).join('; '),
      ...(codeWork ? {
        reportPath: linkInfo.reportPath || null,
        reportLinkStatus: linkInfo.linkStatus || 'none',
        ...(linkInfo.version ? { reportVersion: linkInfo.version } : {}),
        ...(linkInfo.linkReason ? { reportLinkReason: linkInfo.linkReason } : {}),
      } : {}),
    };
  } else if (due.length > 0) {
    const item = due[0];
    const dueRow = latest.find(row => (text(row.project) || UNKNOWN) === item.project
      && (text(row.topic) || UNKNOWN) === item.topic);
    next = {
      reason: 'due',
      project: item.project,
      topic: item.topic,
      kind: text(dueRow?.kind),
      date: item.reviewNext,
    };
  } else if (scoped.length > 0) {
    const row = scoped[scoped.length - 1];
    if (isCodeKind(row.kind)) {
      const linkInfo = reportLinkInfo(row, scoped.indexOf(row), options.rowLinks);
      next = {
        reason: 'audit',
        project: text(row.project) || UNKNOWN,
        topic: text(row.topic) || UNKNOWN,
        kind: text(row.kind),
        date: isoDate(row.ts),
        reportPath: linkInfo.reportPath || null,
        reportLinkStatus: linkInfo.linkStatus || 'none',
        ...(linkInfo.version ? { reportVersion: linkInfo.version } : {}),
        ...(linkInfo.linkReason ? { reportLinkReason: linkInfo.linkReason } : {}),
      };
    } else {
      next = {
        reason: 'recent',
        project: text(row.project) || UNKNOWN,
        topic: text(row.topic) || UNKNOWN,
        kind: text(row.kind),
        date: isoDate(row.ts),
      };
    }
  }

  const recent = [...scoped].reverse().map(row => {
    const linkInfo = isCodeKind(row.kind)
      ? reportLinkInfo(row, scoped.indexOf(row), options.rowLinks)
      : { reportPath: null, linkStatus: 'none' };
    const derived = deriveAudit(row);
    return {
      ts: String(row.ts ?? ''),
      project: text(row.project) || UNKNOWN,
      kind: text(row.kind),
      topic: text(row.topic) || UNKNOWN,
      mentor: derived.mentor,
      mentorBy: derived.mentorBy,
      ratingSource: derived.ratingSource,
      reviewer: derived.reviewer,
      selfScore: derived.selfScore,
      ordinaryScore: derived.ordinaryScore,
      scoreConflict: derived.scoreConflict,
      executor: derived.executor,
      channel: derived.channel,
      provider: derived.provider,
      model: derived.model,
      providerName: derived.providerName,
      modelName: derived.modelName,
      reasoningEffort: derived.reasoningEffort,
      reasoningEffortName: derived.reasoningEffortName,
      reasoningEffortSource: derived.reasoningEffortSource,
      modelSelectionSource: derived.modelSelectionSource,
      pluginVersion: derived.pluginVersion,
      executorSource: derived.executorSource,
      learner: scoreValue(row.learner),
      unclear: unclearList(row.unclear),
      codeWork: isCodeKind(row.kind),
      ...(linkInfo.reportPath ? { reportPath: linkInfo.reportPath } : {}),
      ...(isCodeKind(row.kind) ? {
        reportLinkStatus: linkInfo.linkStatus || 'none',
        ...(linkInfo.version ? { reportVersion: linkInfo.version } : {}),
        ...(linkInfo.linkReason ? { reportLinkReason: linkInfo.linkReason } : {}),
      } : {}),
      reviewNext: isoDate(row.review_next) || null,
    };
  });

  const qualityOptions = { ...(options.auditQuality && typeof options.auditQuality === 'object' ? options.auditQuality : {}) };
  if (!Object.prototype.hasOwnProperty.call(qualityOptions, 'project')) qualityOptions.project = projectFilter;
  qualityOptions.rowLinks = options.rowLinks;
  return {
    generatedAt,
    today,
    hasData: scoped.length > 0,
    sessions: scoped.length,
    skippedLines: options.skippedLines ?? 0,
    learningAverages: {
      mentor: average(learning.mentor),
      learner: average(learning.learner),
    },
    averages: {
      mentor: average(totals.mentor),
      learner: average(totals.learner),
    },
    counts: {
      sessions: scoped.length,
    mentor: totals.mentor.values.length,
    learner: totals.learner.values.length,
    },
    dueCount: due.length,
    overdueCount: due.filter(item => item.reviewNext < today).length,
    next,
    due,
    weak,
    trend,
    recent,
    projects,
    auditQuality: buildAuditQuality(rows, qualityOptions),
  };
}

export function buildSummaryFromText(source, options = {}) {
  const { rows, skippedLines } = parseScores(source);
  return buildSummary(rows, { ...options, skippedLines });
}

export async function loadSummary(options = {}) {
  const workspacePath = text(options.workspacePath) || DEFAULT_WORKSPACE_PATH;
  const scoresPath = path.join(workspacePath, 'progress', 'scores.jsonl');
  try {
    const info = await stat(workspacePath);
    if (!info.isDirectory()) return buildSummaryFromText('', options);
  } catch {
    // A missing/unmounted workspace is an empty summary, never a write attempt.
    return buildSummaryFromText('', options);
  }
  return withDataLock(workspacePath, async handle => {
    let source = '';
    try {
      source = await readFile(scoresPath, 'utf8');
    } catch (error) {
      if (!error || error.code !== 'ENOENT') throw error;
    }
    const { rows, skippedLines } = parseScores(source);
    const rowLinks = [];
    try {
      const history = await import('./history.js');
      const descriptors = await history.listReportDescriptorsForLinks(workspacePath);
      const scores = await history.readScores(workspacePath);
      const links = history.resolveReportLinks(descriptors, scores.entries);
      const parsedByPhysical = new Map();
      const rawLines = source ? source.replace(/^\uFEFF/, '').split(/\r?\n/) : [];
      rawLines.forEach((line, physicalIndex) => {
        const raw = line.trim();
        if (!raw) return;
        try {
          const value = JSON.parse(raw);
          if (value && typeof value === 'object' && !Array.isArray(value)) {
            parsedByPhysical.set(physicalIndex, value);
          }
        } catch {
          // Broken lines were already counted by parseScores.
        }
      });
      const parsedIndexByPhysical = new Map();
      let parsedIndex = 0;
      rawLines.forEach((line, physicalIndex) => {
        if (parsedByPhysical.has(physicalIndex)) {
          parsedIndexByPhysical.set(physicalIndex, parsedIndex);
          parsedIndex += 1;
        }
      });
      const byRow = new Map();
      const descriptorsById = new Map();
      for (const descriptor of descriptors) {
        if (!descriptor || !descriptor.reportId) continue;
        if (!descriptorsById.has(descriptor.reportId)) descriptorsById.set(descriptor.reportId, []);
        descriptorsById.get(descriptor.reportId).push(descriptor);
      }
      for (const [reportPath, link] of links.entries()) {
        if (link.status === 'linked' && link.entry) {
          const summaryIndex = parsedIndexByPhysical.get(link.entry.lineIndex);
          if (summaryIndex === undefined) continue;
          try {
            const documentText = await readFile(path.join(workspacePath, reportPath), 'utf8');
            const revision = history.documentRevision(documentText, link, scores, reportPath);
            byRow.set(summaryIndex, {
              reportPath,
              linkStatus: 'linked',
              linkVia: link.via,
              ...revision,
            });
          } catch {
            byRow.set(summaryIndex, {
              reportPath: null,
              linkStatus: 'unavailable',
              linkReason: 'unreadable',
            });
          }
        }
      }
      rows.forEach((row, index) => {
        Object.defineProperty(row, '__cmRowIndex', { value: index, enumerable: false, configurable: true });
        if (!isCodeKind(row.kind)) {
          rowLinks[index] = { reportPath: null, linkStatus: 'none' };
          return;
        }
        const explicit = reportPathOf(row);
        if (byRow.has(index)) {
          rowLinks[index] = byRow.get(index);
          return;
        }
        const pathRaw = [];
        let pathMalformed = false;
        for (const key of ['report_path', 'reportPath']) {
          if (!Object.prototype.hasOwnProperty.call(row, key) || row[key] === null || row[key] === undefined) continue;
          if (typeof row[key] !== 'string') {
            pathMalformed = true;
            continue;
          }
          const value = row[key].trim();
          if (value) pathRaw.push(value.replace(/\\/g, '/').replace(/^\.\//, ''));
        }
        const pathConflict = pathMalformed || new Set(pathRaw.map(value => value.toLowerCase())).size > 1;
        const idRaw = [];
        let idMalformed = false;
        for (const key of ['report_id', 'reportId']) {
          if (!Object.prototype.hasOwnProperty.call(row, key) || row[key] === null || row[key] === undefined) continue;
          if (typeof row[key] !== 'string') {
            idMalformed = true;
            continue;
          }
          const value = row[key].trim();
          if (value) idRaw.push(value);
        }
        const idConflict = idMalformed || new Set(idRaw).size > 1;
        const hasExplicitFields = pathRaw.length > 0 || pathMalformed;
        const hasDirectId = idRaw.length > 0 || idMalformed;
        const validFlatPath = Boolean(explicit) && /^audits\/[^/\\]+\.md$/i.test(explicit);
        const explicitLink = validFlatPath ? links.get(explicit) : null;
        const disputedByLink = explicitLink
          && (explicitLink.status === 'ambiguous' || explicitLink.status === 'conflict');
        let idDisputed = null;
        for (const id of idRaw) {
          for (const descriptor of descriptorsById.get(id) || []) {
            const idLink = links.get(descriptor.reportPath);
            if (idLink && (idLink.status === 'ambiguous' || idLink.status === 'conflict')) {
              idDisputed = idLink;
            }
          }
        }
        if (pathConflict || idConflict || (hasExplicitFields && !validFlatPath) || disputedByLink || idDisputed) {
          const disputedLink = disputedByLink ? explicitLink : idDisputed;
          const disputedStatus = disputedLink ? disputedLink.status : 'conflict';
          rowLinks[index] = {
            reportPath: null,
            linkStatus: disputedStatus,
            linkReason: (disputedLink && disputedLink.reason) || 'explicit-conflict',
          };
          return;
        }
        rowLinks[index] = hasExplicitFields || hasDirectId
          ? { reportPath: null, linkStatus: 'none', linkReason: 'missing' }
          : { reportPath: null, linkStatus: 'none', linkReason: 'no-explicit-link' };
      });
    } catch {
      // If the filesystem cannot be inspected, never promise an unverified link.
      rows.forEach((row, index) => {
        rowLinks[index] = { reportPath: null, linkStatus: 'none', linkReason: 'unavailable' };
      });
    }
    const summary = buildSummary(rows, { ...options, skippedLines, rowLinks });
    if (recoveryWarning(handle.recovery)) {
      summary.recovery = handle.recovery;
    }
    return summary;
  });
}
