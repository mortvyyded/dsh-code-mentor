/**
 * Authorship and rating-source rules for Code Mentor 0.2.11.
 *
 * This module is pure: it never writes files and never mutates rows. The same
 * rules are mirrored in code-mentor/tools/audit_authorship.py; the acceptance
 * scenarios S01-S15 compare both implementations.
 */
import { scoreNumber, roundHalfUp, averageScores } from './score-number.js';

export const EXECUTORS = Object.freeze(['deepseek', 'codex', 'claude', 'gemini']);
export const CHANNELS = Object.freeze(['plugin', 'dsh_chat', 'external', 'unknown']);
export const RATING_SOURCES = Object.freeze(['human', 'external_ai', 'user_entered', 'self', 'unknown']);
export const ORDINARY_SOURCES = Object.freeze(['human', 'external_ai', 'user_entered']);
export const EXECUTOR_SOURCES = Object.freeze(['runtime', 'manual', 'unknown']);
export const REASONING_EFFORT_SOURCES = Object.freeze(['explicit', 'provider-default', 'unknown', 'unsupported']);
export const MODEL_SELECTION_SOURCES = Object.freeze(['dsh', 'saved', 'once']);

export const EXECUTOR_LABELS = Object.freeze({
  deepseek: 'DeepSeek',
  codex: 'Codex',
  claude: 'Claude',
  gemini: 'Gemini',
  other: 'Другой исполнитель',
  unknown: 'Автор не указан',
});

export const CHANNEL_LABELS = Object.freeze({
  plugin: 'Плагин Code Mentor',
  dsh_chat: 'Чат DSH',
  external: 'Внешняя проверка',
  unknown: 'Не указано',
});

export const RATING_SOURCE_LABELS = Object.freeze({
  human: 'Оценка пользователя',
  external_ai: 'Оценка другого ИИ',
  user_entered: 'Введено пользователем · источник не уточнён',
  self: 'Самооценка исполнителя',
  unknown: 'Источник не указан',
});

export const RATING_SOURCE_SHORT_LABELS = Object.freeze({
  human: 'Оценка пользователя',
  external_ai: 'Оценка другого ИИ',
  user_entered: 'Источник не уточнён',
  self: 'Самооценка',
  unknown: 'Источник не указан',
});

export const NO_SCORE_LABEL = 'Без оценки';

function text(value) {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function safeIdentifier(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw || raw.length > 96) return null;
  // No paths, URLs, account names or whitespace leave the process.
  return /^[A-Za-z0-9][A-Za-z0-9._:+-]{0,95}$/.test(raw) ? raw : null;
}

export function normalizeProvider(value) {
  return safeIdentifier(value);
}

export function normalizeModel(value) {
  return safeIdentifier(value);
}

export function normalizeReasoningEffort(value) {
  return safeIdentifier(value);
}

export function normalizeReasoningEffortSource(value) {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return REASONING_EFFORT_SOURCES.includes(raw) ? raw : null;
}

export function normalizeModelSelectionSource(value) {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return MODEL_SELECTION_SOURCES.includes(raw) ? raw : null;
}

/** Human-readable provider, model and effort labels stay bounded and one-line. */
export function normalizeDisplayName(value, max = 80) {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, max);
}

export function normalizePluginVersion(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw || raw.length > 32) return null;
  return /^[0-9A-Za-z][0-9A-Za-z.+_-]{0,31}$/.test(raw) ? raw : null;
}

export function normalizeReviewer(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return null;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, 80);
}

export function normalizeExecutor(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return 'unknown';
  const lower = raw.toLowerCase();
  if (lower === 'unknown' || lower === 'не указан' || lower === 'неизвестно' || lower === 'не указано') {
    return 'unknown';
  }
  if (EXECUTORS.includes(lower) || lower === 'other') return lower;
  return /^[\p{L}\p{N}][\p{L}\p{N}._-]{0,39}$/u.test(raw) ? raw : 'unknown';
}

export function normalizeExecutorSource(value, executor = 'unknown') {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (EXECUTOR_SOURCES.includes(raw)) {
    if (raw !== 'unknown' && executor === 'unknown') return 'unknown';
    return raw;
  }
  if (raw) return 'unknown';
  return executor === 'unknown' ? 'unknown' : 'manual';
}

export function normalizeChannel(value) {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return CHANNELS.includes(raw) ? raw : 'unknown';
}

export function normalizeRatingSource(value) {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return RATING_SOURCES.includes(raw) ? raw : null;
}

export function scoreValue(value) {
  return scoreNumber(value);
}

function reportPathOf(row) {
  const fields = [];
  for (const key of ['report_path', 'reportPath']) {
    const raw = typeof row?.[key] === 'string' ? row[key].trim() : '';
    if (!raw) continue;
    fields.push(raw.replace(/\\/g, '/').replace(/^\.\//, ''));
  }
  if (fields.length === 0) return null;
  const unique = new Set(fields.map(item => item.toLowerCase()));
  return unique.size === 1 ? fields[0] : null;
}

/** Derive the effective authorship and rating facts from one stored row. */
export function deriveAudit(row) {
  const sourceRow = row && typeof row === 'object' && !Array.isArray(row) ? row : {};
  const mentor = scoreValue(sourceRow.mentor);
  const savedSelf = scoreValue(sourceRow.self_score);
  const rawBy = typeof sourceRow.mentor_by === 'string' ? sourceRow.mentor_by.trim().toLowerCase() : '';
  const mentorBy = rawBy === 'self' || rawBy === 'user' ? rawBy : null;
  const rawRatingField = sourceRow.rating_source;
  const hasRatingField = typeof rawRatingField === 'string' && rawRatingField.trim() !== '';
  const storedSource = normalizeRatingSource(rawRatingField);
  const executor = normalizeExecutor(sourceRow.executor);
  const executorSource = normalizeExecutorSource(sourceRow.executor_source, executor);
  const channel = normalizeChannel(sourceRow.channel);
  const provider = normalizeProvider(sourceRow.provider);
  const model = normalizeModel(sourceRow.model);
  const providerName = normalizeDisplayName(sourceRow.provider_name ?? sourceRow.providerName);
  const modelName = normalizeDisplayName(sourceRow.model_name ?? sourceRow.modelName);
  const reasoningEffort = normalizeReasoningEffort(sourceRow.reasoning_effort ?? sourceRow.reasoningEffort);
  const reasoningEffortName = normalizeDisplayName(
    sourceRow.reasoning_effort_name ?? sourceRow.reasoningEffortName,
  );
  const reasoningEffortSource = normalizeReasoningEffortSource(
    sourceRow.reasoning_effort_source ?? sourceRow.reasoningEffortSource,
  );
  const modelSelectionSource = normalizeModelSelectionSource(
    sourceRow.model_selection_source ?? sourceRow.modelSelectionSource,
  );
  const pluginVersion = normalizePluginVersion(sourceRow.plugin_version);
  const reviewer = normalizeReviewer(sourceRow.reviewer);

  let effectiveSource = null;
  let scoreConflict = false;
  let ordinaryScore = null;
  let selfScore = null;

  if (mentor !== null) {
    if (!hasRatingField) {
      if (mentorBy === 'self') effectiveSource = 'self';
      else if (mentorBy === 'user') effectiveSource = 'user_entered';
      else effectiveSource = 'unknown';
    } else if (storedSource === null) {
      // A present but invalid source is never silently promoted to a trusted one.
      effectiveSource = 'unknown';
    } else if (storedSource === 'self') {
      if (mentorBy === 'user') {
        scoreConflict = true;
        effectiveSource = 'unknown';
      } else {
        effectiveSource = 'self';
      }
    } else if (storedSource === 'unknown') {
      effectiveSource = 'unknown';
    } else if (mentorBy === 'self') {
      // mentor_by=self contradicts an ordinary rating source.
      scoreConflict = true;
      effectiveSource = 'unknown';
    } else {
      effectiveSource = storedSource;
    }
    if (effectiveSource === 'self') selfScore = mentor;
    else if (savedSelf !== null) selfScore = savedSelf;
    if (!scoreConflict && ORDINARY_SOURCES.includes(effectiveSource)) ordinaryScore = mentor;
  } else if (savedSelf !== null) {
    selfScore = savedSelf;
  }

  return {
    mentor,
    mentorBy,
    hasScore: mentor !== null,
    ordinaryScore,
    selfScore,
    ratingSource: effectiveSource,
    storedRatingSource: storedSource,
    scoreConflict,
    executor,
    executorLabel: EXECUTOR_LABELS[executor] || executor,
    executorSource,
    channel,
    channelLabel: CHANNEL_LABELS[channel] || channel,
    provider,
    model,
    providerName,
    modelName,
    reasoningEffort,
    reasoningEffortName,
    reasoningEffortSource,
    modelSelectionSource,
    pluginVersion,
    reviewer,
  };
}

export function roundHalfUp2(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  return roundHalfUp(value, 2);
}

function averageOf(values) {
  return averageScores(values, 2);
}

function auditRecords(rows, rowLinks) {
  const list = Array.isArray(rows) ? rows : [];
  const seen = new Set();
  const result = [];
  list.forEach((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return;
    if (text(row.kind).toLowerCase() !== 'audit') return;
    const link = Array.isArray(rowLinks) ? rowLinks[index] : null;
    const linkStatus = link && typeof link === 'object' ? (link.linkStatus || link.status) : '';
    if (linkStatus === 'ambiguous' || linkStatus === 'conflict') return;
    let key = '';
    if (link && typeof link.reportPath === 'string' && link.reportPath) key = `report:${link.reportPath.toLowerCase()}`;
    if (!key) {
      const direct = reportPathOf(row);
      if (direct) key = `report:${direct.toLowerCase()}`;
    }
    if (!key) {
      const id = text(row.report_id) || text(row.reportId);
      if (id) key = `id:${id}`;
    }
    if (!key) key = `row:${index}`;
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      row,
      index,
      key,
      derived: deriveAudit(row),
      link: link && typeof link === 'object' ? link : null,
    });
  });
  return result;
}

function disputedLinkCount(rows, rowLinks) {
  if (!Array.isArray(rows) || !Array.isArray(rowLinks)) return 0;
  let count = 0;
  rows.forEach((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return;
    if (text(row.kind).toLowerCase() !== 'audit') return;
    const link = rowLinks[index];
    const status = link && typeof link === 'object' ? (link.linkStatus || link.status) : '';
    if (status === 'ambiguous' || status === 'conflict') count += 1;
  });
  return count;
}

function normalizeFilter(value) {
  const raw = text(value);
  if (!raw || raw.toLowerCase() === 'all') return '';
  return raw;
}

/**
 * Build the «Качество аудитов» block. The source filter never changes the
 * audit denominator; it only changes which scores are included.
 */
export function buildAuditQuality(rows, options = {}) {
  const project = normalizeFilter(options.project);
  const executorFilterRaw = normalizeFilter(options.executor);
  const executorFilter = EXECUTORS.includes(executorFilterRaw.toLowerCase()) || executorFilterRaw.toLowerCase() === 'unknown'
    ? executorFilterRaw.toLowerCase()
    : executorFilterRaw;
  const channelFilterRaw = normalizeFilter(options.channel);
  const channelFilter = CHANNELS.includes(channelFilterRaw.toLowerCase())
    ? channelFilterRaw.toLowerCase()
    : channelFilterRaw;
  const modelFilter = normalizeFilter(options.model);
  const sourceRaw = normalizeFilter(options.source).toLowerCase();
  const allowedSourceModes = ['default', 'confirmed', 'all', ...RATING_SOURCES];
  const source = allowedSourceModes.includes(sourceRaw) ? sourceRaw : 'default';

  const auditRows = auditRecords(rows, options.rowLinks);
  const projectRows = project
    ? auditRows.filter(item => text(item.row.project) === project)
    : auditRows;

  const available = {
    executors: [],
    channels: [],
    models: [],
  };
  const addUnique = (list, value) => {
    if (!value || list.includes(value)) return;
    list.push(value);
  };
  for (const item of projectRows) {
    addUnique(available.executors, item.derived.executor);
    addUnique(available.channels, item.derived.channel);
    if (item.derived.model) addUnique(available.models, item.derived.model);
  }

  const matchesExecutor = item => {
    if (!executorFilter) return true;
    const actual = item.derived.executor;
    if (executorFilter.toLowerCase() === 'unknown') return actual === 'unknown';
    return actual.toLowerCase() === executorFilter.toLowerCase();
  };
  const matchesChannel = item => {
    if (!channelFilter) return true;
    if (channelFilter.toLowerCase() === 'unknown') return item.derived.channel === 'unknown';
    return item.derived.channel.toLowerCase() === channelFilter.toLowerCase();
  };
  const matchesModel = item => {
    if (!modelFilter) return true;
    return Boolean(item.derived.model) && item.derived.model.toLowerCase() === modelFilter.toLowerCase();
  };
  const base = projectRows.filter(item => matchesExecutor(item) && matchesChannel(item) && matchesModel(item));

  const scored = base.map(item => item.derived);
  const audits = base.length;
  const unscored = scored.filter(d => !d.hasScore).length;
  const ordinaryTotal = scored.filter(d => d.ordinaryScore !== null).length;
  const selfTotal = scored.filter(d => d.selfScore !== null).length;
  const unknownSourceCount = scored.filter(d => d.ratingSource === 'unknown' && d.mentor !== null).length;
  const confirmedTotal = scored.filter(d => d.ratingSource === 'human' || d.ratingSource === 'external_ai').length;
  const userEnteredTotal = scored.filter(d => d.ratingSource === 'user_entered').length;
  const unknownExecutorCount = scored.filter(d => d.executor === 'unknown').length;
  const conflictCount = scored.filter(d => d.scoreConflict).length;

  const pickValue = (item, sourceMode) => {
    const d = item.derived;
    if (!d.hasScore && sourceMode !== 'self') return null;
    if (sourceMode === 'default' || sourceMode === 'all') return d.ordinaryScore;
    if (sourceMode === 'confirmed') {
      return d.ratingSource === 'human' || d.ratingSource === 'external_ai' ? d.ordinaryScore : null;
    }
    if (sourceMode === 'self') return d.selfScore;
    if (sourceMode === 'unknown') {
      return d.ratingSource === 'unknown' && d.mentor !== null ? d.mentor : null;
    }
    return d.ratingSource === sourceMode ? d.ordinaryScore : null;
  };

  const used = [];
  const values = [];
  for (const item of base) {
    const value = pickValue(item, source);
    if (value !== null) {
      used.push(item.row.id ?? item.key);
      values.push(value);
    }
  }
  const { average, rounded } = source === 'unknown'
    ? { average: null, rounded: null }
    : averageOf(values);

  const authorsMap = new Map();
  for (const item of base) {
    const executor = item.derived.executor;
    if (!authorsMap.has(executor)) {
      authorsMap.set(executor, { executor, items: [] });
    }
    authorsMap.get(executor).items.push(item);
  }
  const authors = [...authorsMap.values()].map(({ executor, items }) => {
    const list = [];
    for (const item of items) {
      const value = pickValue(item, source);
      if (value !== null) list.push(value);
    }
    const stats = source === 'unknown' ? { average: null, rounded: null } : averageOf(list);
    const ders = items.map(item => item.derived);
    return {
      executor,
      label: EXECUTOR_LABELS[executor] || executor,
      audits: items.length,
      count: list.length,
      average: stats.average,
      rounded: stats.rounded,
      values: source === 'unknown' ? list : undefined,
      unscored: ders.filter(d => !d.hasScore).length,
      ordinaryCount: ders.filter(d => d.ordinaryScore !== null).length,
      selfCount: ders.filter(d => d.selfScore !== null).length,
      unknownCount: ders.filter(d => d.ratingSource === 'unknown' && d.mentor !== null).length,
    };
  });

  const byTime = [...base].sort((a, b) => {
    const ta = Date.parse(text(a.row.ts));
    const tb = Date.parse(text(b.row.ts));
    return (Number.isFinite(tb) ? tb : -Infinity) - (Number.isFinite(ta) ? ta : -Infinity)
      || b.index - a.index;
  });
  const recentAudits = byTime.slice(0, 6).map(({ row, derived, key, link }) => ({
    id: row.id ?? key,
    ts: text(row.ts),
    project: text(row.project) || '—',
    topic: text(row.topic) || '—',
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
    mentor: derived.mentor,
    ordinaryScore: derived.ordinaryScore,
    selfScore: derived.selfScore,
    ratingSource: derived.ratingSource,
    ratingSourceLabel: derived.ratingSource ? RATING_SOURCE_LABELS[derived.ratingSource] : NO_SCORE_LABEL,
    ratingSourceShort: derived.ratingSource ? RATING_SOURCE_SHORT_LABELS[derived.ratingSource] : NO_SCORE_LABEL,
    reviewer: derived.reviewer,
    hasScore: derived.hasScore,
    scoreConflict: derived.scoreConflict,
    reportPath: (link && link.reportPath) || reportPathOf(row) || null,
  }));

  return {
    filters: {
      project: project || null,
      executor: executorFilter || null,
      channel: channelFilter || null,
      model: modelFilter || null,
      source,
    },
    audits,
    unscored,
    count: values.length,
    average,
    rounded,
    used,
    values: source === 'unknown' ? values : undefined,
    ordinaryCount: ordinaryTotal,
    confirmedCount: confirmedTotal,
    selfCount: selfTotal,
    userEnteredCount: userEnteredTotal,
    unknownSourceCount,
    unknownExecutorCount,
    conflictCount,
    linkDisputedCount: disputedLinkCount(rows, options.rowLinks),
    authors,
    recentAudits,
    available,
  };
}

/** Sanitize plugin launch metadata captured together with the model selection. */
const PROVIDER_EXECUTORS = Object.freeze({
  deepseek: 'deepseek',
  'deepseek-account': 'deepseek',
  codex: 'codex',
  anthropic: 'claude',
  claude: 'claude',
  google: 'gemini',
  gemini: 'gemini',
});

export function resolveExecutorFromSelection(selection) {
  if (!selection || typeof selection !== 'object') return 'unknown';
  const provider = typeof selection.provider === 'string' ? selection.provider.trim().toLowerCase() : '';
  // Only an exact known provider is evidence of the executor. Model names are
  // user- or proxy-selected strings; a prefix such as "deepseek-fake" never
  // proves which runtime actually produced the answer.
  if (Object.hasOwn(PROVIDER_EXECUTORS, provider)) return PROVIDER_EXECUTORS[provider];
  return 'unknown';
}

export function buildLaunchProvenance(selection, pluginVersion = '', modelMeta = null) {
  const provider = normalizeProvider(selection?.provider);
  const model = normalizeModel(selection?.model);
  const executor = resolveExecutorFromSelection(selection);
  const provenance = {
    executor,
    channel: 'plugin',
    provider,
    model,
    plugin_version: normalizePluginVersion(pluginVersion),
    executor_source: executor === 'unknown' ? 'unknown' : 'runtime',
  };
  if (modelMeta && typeof modelMeta === 'object' && !Array.isArray(modelMeta)) {
    const providerName = normalizeDisplayName(modelMeta.providerName);
    const modelName = normalizeDisplayName(modelMeta.modelName);
    const reasoningEffort = normalizeReasoningEffort(modelMeta.reasoningEffort);
    const reasoningEffortName = normalizeDisplayName(modelMeta.reasoningEffortName);
    const reasoningEffortSource = normalizeReasoningEffortSource(modelMeta.reasoningEffortSource);
    const modelSelectionSource = normalizeModelSelectionSource(
      modelMeta.source ?? modelMeta.modelSelectionSource,
    );
    if (providerName) provenance.provider_name = providerName;
    if (modelName) provenance.model_name = modelName;
    if (reasoningEffort) provenance.reasoning_effort = reasoningEffort;
    if (reasoningEffortName) provenance.reasoning_effort_name = reasoningEffortName;
    if (reasoningEffortSource) provenance.reasoning_effort_source = reasoningEffortSource;
    if (modelSelectionSource) provenance.model_selection_source = modelSelectionSource;
  }
  return provenance;
}

/** Accept only the whitelisted manual clarification fields from a request. */
export function sanitizeClarificationPatch(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const patch = {};
  const has = key => Object.prototype.hasOwnProperty.call(source, key)
    && source[key] !== undefined && source[key] !== null && String(source[key]).trim() !== '';
  if (has('executor')) {
    const rawExecutor = String(source.executor).trim();
    const lower = rawExecutor.toLowerCase();
    const unknownAlias = ['unknown', 'не указан', 'неизвестно', 'не указано'].includes(lower);
    if (!unknownAlias && !/^[\p{L}\p{N}][\p{L}\p{N}._-]{0,39}$/u.test(rawExecutor)) {
      const error = new Error('invalid-meta');
      error.code = 'invalid-meta';
      error.field = 'executor';
      throw error;
    }
    patch.executor = normalizeExecutor(rawExecutor);
    patch.executor_source = patch.executor === 'unknown' ? 'unknown' : 'manual';
  } else if (has('executorSource') || has('executor_source')) {
    // A manual clarification can never claim a runtime origin.
    patch.executor_source = 'manual';
  }
  if (has('channel')) {
    const rawChannel = String(source.channel).trim().toLowerCase();
    if (!CHANNELS.includes(rawChannel)) {
      const error = new Error('invalid-meta');
      error.code = 'invalid-meta';
      error.field = 'channel';
      throw error;
    }
    patch.channel = rawChannel;
  }
  if (has('provider')) {
    const value = normalizeProvider(source.provider);
    if (!value) {
      const error = new Error('invalid-meta');
      error.code = 'invalid-meta';
      error.field = 'provider';
      throw error;
    }
    patch.provider = value;
  }
  if (has('model')) {
    const value = normalizeModel(source.model);
    if (!value) {
      const error = new Error('invalid-meta');
      error.code = 'invalid-meta';
      error.field = 'model';
      throw error;
    }
    patch.model = value;
  }
  if (Object.prototype.hasOwnProperty.call(source, 'pluginVersion') || Object.prototype.hasOwnProperty.call(source, 'plugin_version')) {
    const raw = source.pluginVersion ?? source.plugin_version;
    if (raw === null || raw === '') {
      patch.plugin_version = null;
    } else {
      const value = normalizePluginVersion(raw);
      if (!value) {
        const error = new Error('invalid-meta');
        error.code = 'invalid-meta';
        error.field = 'plugin_version';
        throw error;
      }
      patch.plugin_version = value;
    }
  }
  if (Object.prototype.hasOwnProperty.call(source, 'reviewer')) {
    patch.reviewer = source.reviewer === null || source.reviewer === '' ? null : normalizeReviewer(source.reviewer);
  }
  if (has('ratingSource') || has('rating_source')) {
    const raw = source.ratingSource ?? source.rating_source;
    const normalized = normalizeRatingSource(raw);
    if (!normalized) {
      const error = new Error('invalid-rating-source');
      error.code = 'invalid-rating-source';
      throw error;
    }
    patch.rating_source = normalized;
  }
  return patch;
}
