/**
 * Model and Reasoning Effort preferences for Code Mentor.
 *
 * The DSH default selection stays owned by DSH. Code Mentor only stores its
 * own per-project (and per-snippet) overrides and never edits DSH settings.
 */
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  safeDisplayName,
  safeEffortId,
  safeModelId,
  safeProviderId,
} from './model-identity.js';

export const MODEL_PREFERENCES_FILE = 'model-preferences.json';
export const FRAGMENTS_SCOPE = 'fragments';
export const MODEL_SELECTION_MODES = ['inherit', 'saved', 'once'];
export const REASONING_EFFORT_SOURCES = ['explicit', 'provider-default', 'unknown', 'unsupported'];
const PREFERENCES_VERSION = 1;
const CATALOG_TIMEOUT_MS = 6000;
const MAX_TEXT = 200;
const MAX_DESCRIPTION = 500;
const MAX_EFFORT = 128;
const MAX_SCOPES = 500;

const writeQueues = new Map();

function text(value, max = MAX_TEXT) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  return trimmed;
}

function effortId(value) {
  if (value === undefined || value === null) return null;
  return safeEffortId(value, MAX_EFFORT);
}

function timestamp(value) {
  if (typeof value === 'string' && value.trim() && !Number.isNaN(Date.parse(value))) {
    return new Date(value).toISOString();
  }
  return new Date().toISOString();
}

/** Normalize an LLM selection ({ provider, model, reasoningEffort? }). */
export function normalizeSelection(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const provider = safeProviderId(raw.provider);
  const model = safeModelId(raw.model);
  if (!provider || !model) return null;
  const reasoningEffort = effortId(raw.reasoningEffort);
  return {
    provider,
    model,
    ...(reasoningEffort === null ? {} : { reasoningEffort }),
  };
}

function normalizeReasoning(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const efforts = [];
  const seen = new Set();
  if (Array.isArray(raw.efforts)) {
    for (const effort of raw.efforts) {
      if (!effort || typeof effort !== 'object') continue;
      const id = safeEffortId(effort.id, MAX_EFFORT);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const description = text(effort.description, MAX_DESCRIPTION);
      efforts.push({
        id,
        name: safeDisplayName(effort.name) || id,
        ...(description ? { description } : {}),
      });
    }
  }
  const defaultEffort = safeEffortId(raw.defaultEffort, MAX_EFFORT);
  return {
    efforts,
    ...(defaultEffort ? { defaultEffort } : {}),
  };
}

function normalizeModel(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = safeModelId(raw.id);
  if (!id) return null;
  const description = text(raw.description, MAX_DESCRIPTION);
  const badge = text(raw.badge, 80);
  // Presence of the reasoning object means the provider advertises effort
  // selection; its absence means the model does not support reasoning effort.
  const reasoning = raw.reasoning && typeof raw.reasoning === 'object'
    ? normalizeReasoning(raw.reasoning)
    : null;
  return {
    id,
    name: safeDisplayName(raw.name) || id,
    ...(description ? { description } : {}),
    ...(badge ? { badge } : {}),
    ...(reasoning ? { reasoning } : {}),
  };
}

/** Convert the raw DSH catalog (or direct registry projection) to the public shape. */
export function normalizeCatalog(raw) {
  const providers = [];
  const seenProviders = new Set();
  if (Array.isArray(raw?.groups)) {
    for (const group of raw.groups) {
      if (!group || typeof group !== 'object') continue;
      const id = safeProviderId(group.id);
      if (!id || seenProviders.has(id)) continue;
      const models = [];
      const seenModels = new Set();
      if (Array.isArray(group.models)) {
        for (const model of group.models) {
          const normalized = normalizeModel(model);
          if (!normalized || seenModels.has(normalized.id)) continue;
          seenModels.add(normalized.id);
          models.push(normalized);
        }
      }
      if (models.length === 0) continue;
      seenProviders.add(id);
      providers.push({ id, name: safeDisplayName(group.name) || id, models });
    }
  }
  const failures = [];
  const seenFailures = new Set();
  if (Array.isArray(raw?.failures)) {
    for (const failure of raw.failures) {
      if (!failure || typeof failure !== 'object') continue;
      const id = safeProviderId(failure.id);
      if (!id || seenFailures.has(id)) continue;
      seenFailures.add(id);
      // Provider error text can include endpoints or credentials: never expose it.
      failures.push({ id, name: safeDisplayName(failure.name) || id });
    }
  }
  const defaultSelection = normalizeSelection(raw?.default);
  const routableProviders = Array.isArray(raw?.routableProviders)
    ? [...new Set(raw.routableProviders.map(id => safeProviderId(id)).filter(Boolean))]
    : [];
  return {
    available: true,
    providers,
    failures,
    routableProviders,
    default: defaultSelection,
    fetchedAt: new Date().toISOString(),
  };
}

function withTimeout(promise, ms, code = 'timeout') {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(code)), ms);
      if (typeof timer.unref === 'function') timer.unref();
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function catalogFromLlm(llm, defaultSelection) {
  if (!llm || typeof llm.listModels !== 'function' || typeof llm.resolveModelInfo !== 'function') {
    throw new Error('catalog-unavailable');
  }
  const providers = typeof llm.listProviders === 'function'
    ? llm.listProviders()
    : defaultSelection?.provider
      ? [{ id: defaultSelection.provider, name: defaultSelection.provider }]
      : [];
  if (!Array.isArray(providers)) throw new Error('catalog-unavailable');
  const groups = [];
  const failures = [];
  for (const provider of providers) {
    if (!provider || typeof provider.id !== 'string') continue;
    try {
      const models = await llm.listModels(provider.id);
      if (!Array.isArray(models)) throw new Error('models-unavailable');
      const entries = [];
      for (const model of models) {
        if (!model || typeof model.id !== 'string') continue;
        const resolved = await llm.resolveModelInfo(provider.id, model.id);
        let reasoning;
        if (resolved && resolved.reasoning !== undefined && resolved.reasoning !== null) {
          reasoning = {
            efforts: Array.isArray(resolved.reasoning.efforts)
              ? resolved.reasoning.efforts.map(effort => ({
                  id: effort.id,
                  name: effort.name,
                  ...(effort.description === undefined ? {} : { description: effort.description }),
                }))
              : [],
            ...(resolved.reasoning.defaultEffort === undefined
              ? {}
              : { defaultEffort: resolved.reasoning.defaultEffort }),
          };
        }
        entries.push({
          id: model.id,
          name: model.name,
          ...(model.description === undefined ? {} : { description: model.description }),
          ...(model.badge === undefined ? {} : { badge: model.badge }),
          ...(reasoning === undefined ? {} : { reasoning }),
        });
      }
      if (entries.length > 0) {
        groups.push({ id: provider.id, name: provider.name, models: entries });
      }
    } catch {
      failures.push({ id: provider.id, name: provider.name || provider.id });
    }
  }
  return {
    default: defaultSelection || undefined,
    routableProviders: groups.map(group => group.id),
    groups,
    failures,
  };
}

/**
 * Read the live catalog from DSH. `modelController.catalog()` is the same
 * projection the DSH UI uses; the direct LLM registry is a fallback for hosts
 * where the settings controller is not reachable from this plugin.
 * A catalog failure is reported as data, never thrown.
 */
export async function loadModelCatalog({ llm, modelController, defaultSelection } = {}) {
  let raw = null;
  let source = 'none';
  if (modelController && typeof modelController.catalog === 'function') {
    try {
      raw = await withTimeout(Promise.resolve().then(() => modelController.catalog()), CATALOG_TIMEOUT_MS);
      if (raw && typeof raw === 'object' && Array.isArray(raw.groups)) {
        source = 'controller';
      } else {
        raw = null;
      }
    } catch {
      raw = null;
    }
  }
  if (!raw) {
    try {
      raw = await withTimeout(catalogFromLlm(llm, defaultSelection), CATALOG_TIMEOUT_MS);
      source = 'llm';
    } catch {
      raw = null;
    }
  }
  if (!raw) {
    return {
      available: false,
      providers: [],
      failures: [],
      routableProviders: [],
      default: defaultSelection || null,
      fetchedAt: new Date().toISOString(),
      error: 'catalog-unavailable',
    };
  }
  const catalog = normalizeCatalog(raw);
  catalog.source = source;
  if (!catalog.default && defaultSelection) catalog.default = defaultSelection;
  return catalog;
}

/** Validate the optional modelSelection payload accepted by checks and audits. */
export function validateModelSelection(raw) {
  if (raw === undefined || raw === null) {
    return { ok: true, selection: { mode: 'inherit' } };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'invalid-model-selection' };
  }
  const mode = raw.mode;
  if (mode === 'inherit' || mode === 'saved') {
    const selection = { mode };
    if (raw.provider !== undefined) {
      const provider = safeProviderId(raw.provider);
      if (!provider) return { ok: false, error: 'invalid-model-selection' };
      selection.provider = provider;
    }
    if (raw.model !== undefined) {
      const model = safeModelId(raw.model);
      if (!model) return { ok: false, error: 'invalid-model-selection' };
      selection.model = model;
    }
    if (raw.reasoningEffort !== undefined) {
      if (raw.reasoningEffort === null || raw.reasoningEffort === '') {
        selection.reasoningEffort = null;
      } else if (typeof raw.reasoningEffort !== 'string') {
        return { ok: false, error: 'invalid-model-selection' };
      } else {
        const effort = safeEffortId(raw.reasoningEffort, MAX_EFFORT);
        if (!effort) return { ok: false, error: 'invalid-model-selection' };
        selection.reasoningEffort = effort;
      }
    }
    return { ok: true, selection };
  }
  if (mode !== 'once') {
    return { ok: false, error: 'invalid-model-selection' };
  }
  const provider = safeProviderId(raw.provider);
  const model = safeModelId(raw.model);
  if (!provider || !model) {
    return { ok: false, error: 'invalid-model-selection' };
  }
  if (raw.reasoningEffort !== undefined && raw.reasoningEffort !== null
    && typeof raw.reasoningEffort !== 'string') {
    return { ok: false, error: 'invalid-model-selection' };
  }
  const effort = effortId(raw.reasoningEffort);
  if (raw.reasoningEffort !== undefined && raw.reasoningEffort !== null
    && raw.reasoningEffort !== '' && effort === null) {
    return { ok: false, error: 'invalid-model-selection' };
  }
  return {
    ok: true,
    selection: {
      mode: 'once',
      provider,
      model,
      reasoningEffort: effort,
    },
  };
}

/** Compare a client's expected selection with the server's live selection. */
export function expectationMatches(selection, actual) {
  if (!selection || !actual) return false;
  const effort = actual.reasoningEffort === undefined || actual.reasoningEffort === null
    ? null
    : actual.reasoningEffort;
  if (selection.provider !== undefined && selection.provider !== actual.provider) return false;
  if (selection.model !== undefined && selection.model !== actual.model) return false;
  if (selection.reasoningEffort !== undefined) {
    const expected = selection.reasoningEffort === null ? null : selection.reasoningEffort;
    if (expected !== effort) return false;
  }
  return true;
}

function effortDescription(model, effort) {
  if (effort === null) {
    if (!model?.reasoning) {
      return { effort: null, name: null, source: 'unknown' };
    }
    const preferred = model.reasoning.efforts.find(item => item.id === model.reasoning.defaultEffort);
    return { effort: null, name: preferred ? preferred.name : null, source: 'provider-default' };
  }
  const match = model?.reasoning?.efforts.find(item => item.id === effort);
  return { effort, name: match ? match.name : effort, source: 'explicit' };
}

function failure(status, error) {
  return { ok: false, status, error };
}

/**
 * Resolve the model actually used for one check.
 * @param {object} input
 * @param {object|null} input.dsh normalized DSH default selection
 * @param {object} input.catalog normalized live catalog
 * @param {object|null} input.saved stored preference for the scope (optional for modes other than saved)
 * @param {object} input.request selection validated by validateModelSelection
 */
export function resolveEffective({ dsh, catalog, saved = null, request = { mode: 'inherit' } }) {
  const mode = request?.mode || 'inherit';
  let base;
  let source;
  if (mode === 'inherit') {
    base = normalizeSelection(dsh);
    source = 'dsh';
    if (!base) return failure(503, 'model-unavailable');
  } else if (mode === 'saved') {
    base = normalizeSelection(saved);
    source = 'saved';
    if (!base) return failure(409, 'selection-preference-missing');
  } else if (mode === 'once') {
    base = normalizeSelection(request);
    source = 'once';
    if (!base) return failure(400, 'invalid-model-selection');
  } else {
    return failure(400, 'invalid-model-selection');
  }
  if ((mode === 'inherit' || mode === 'saved')
    && (request.provider !== undefined || request.model !== undefined || request.reasoningEffort !== undefined)
    && !expectationMatches(request, base)) {
    return failure(409, 'model-selection-changed');
  }

  const custom = mode !== 'inherit';
  const catalogAvailable = catalog?.available === true;
  if (custom && !catalogAvailable) {
    return failure(503, 'selection-catalog-unavailable');
  }

  const providerEntry = catalogAvailable
    ? catalog.providers.find(provider => provider.id === base.provider)
    : null;
  const modelEntry = providerEntry
    ? providerEntry.models.find(model => model.id === base.model)
    : null;

  if (custom) {
    if (!catalogAvailable || !providerEntry) return failure(409, 'selection-provider-unavailable');
    if (!modelEntry) return failure(409, 'selection-model-unavailable');
    if (base.reasoningEffort !== undefined) {
      if (!modelEntry.reasoning) return failure(409, 'selection-effort-unsupported');
      if (!modelEntry.reasoning.efforts.some(effort => effort.id === base.reasoningEffort)) {
        return failure(409, 'selection-effort-unavailable');
      }
    }
  }

  const explicit = base.reasoningEffort !== undefined;
  let reasoning;
  if (custom) {
    reasoning = modelEntry.reasoning
      ? effortDescription(modelEntry, base.reasoningEffort ?? null)
      : { effort: null, name: null, source: 'unsupported' };
  } else if (explicit) {
    reasoning = effortDescription(modelEntry, base.reasoningEffort);
  } else if (!catalogAvailable) {
    reasoning = { effort: null, name: null, source: 'unknown' };
  } else if (!modelEntry) {
    reasoning = { effort: null, name: null, source: 'unknown' };
  } else if (modelEntry.reasoning) {
    reasoning = effortDescription(modelEntry, null);
  } else {
    reasoning = { effort: null, name: null, source: 'unsupported' };
  }

  const providerName = providerEntry ? providerEntry.name : (safeDisplayName(base.provider) || base.provider);
  const modelName = modelEntry ? modelEntry.name : (safeDisplayName(base.model) || base.model);
  const effective = {
    status: 'ready',
    source,
    provider: base.provider,
    providerName,
    model: base.model,
    modelName,
    reasoningEffort: reasoning.effort,
    reasoningEffortName: reasoning.name,
    reasoningEffortSource: reasoning.source,
    issue: null,
  };
  const llmSelection = {
    provider: base.provider,
    model: base.model,
    ...(base.reasoningEffort === undefined ? {} : { reasoningEffort: base.reasoningEffort }),
  };
  return { ok: true, effective, llmSelection };
}

/**
 * Public view of a stored selection that is no longer available in the live
 * catalog. It keeps the saved values visible so the user can choose a
 * replacement or return to inheritance instead of silently switching models.
 */
export function unavailableEffective({ saved, catalog, error }) {
  const base = normalizeSelection(saved);
  let providerName = base ? (safeDisplayName(base.provider) || base.provider) : null;
  let modelName = base ? (safeDisplayName(base.model) || base.model) : null;
  let reasoningEffortName = base?.reasoningEffort !== undefined ? base.reasoningEffort : null;
  if (base && catalog?.available) {
    const provider = catalog.providers.find(item => item.id === base.provider);
    const model = provider?.models.find(item => item.id === base.model);
    if (provider) providerName = provider.name;
    if (model) {
      modelName = model.name;
      if (base.reasoningEffort !== undefined) {
        reasoningEffortName = model.reasoning?.efforts.find(item => item.id === base.reasoningEffort)?.name
          ?? base.reasoningEffort;
      }
    }
  }
  return {
    status: 'unavailable',
    source: 'saved',
    provider: base?.provider ?? null,
    providerName,
    model: base?.model ?? null,
    modelName,
    reasoningEffort: base?.reasoningEffort ?? null,
    reasoningEffortName,
    reasoningEffortSource: base?.reasoningEffort === undefined ? 'unknown' : 'explicit',
    issue: error,
  };
}

/** Stable scope key for a project; the path itself is never stored in preferences. */
export function projectScopeKey(realPath) {
  const path = text(realPath, 4096);
  if (!path) return null;
  let normalized = resolve(path);
  if (process.platform === 'win32') normalized = normalized.toLowerCase();
  return `project:${createHash('sha256').update(normalized).digest('hex')}`;
}

function preferenceScope(scope) {
  if (scope === FRAGMENTS_SCOPE) return FRAGMENTS_SCOPE;
  return typeof scope === 'string' && scope.startsWith('project:') && scope.length === 72 ? scope : null;
}

export function preferenceFilePath(workspacePath) {
  return join(workspacePath, 'progress', MODEL_PREFERENCES_FILE);
}

function parsePreferenceEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (typeof raw.provider !== 'string' || typeof raw.model !== 'string') return null;
  const provider = safeProviderId(raw.provider);
  const model = safeModelId(raw.model);
  if (!provider || !model) return null;
  let reasoningEffort = null;
  if (raw.reasoningEffort !== undefined && raw.reasoningEffort !== null) {
    if (typeof raw.reasoningEffort !== 'string') return null;
    reasoningEffort = safeEffortId(raw.reasoningEffort, MAX_EFFORT);
    if (!reasoningEffort) return null;
  }
  let updatedAt = new Date().toISOString();
  if (raw.updatedAt !== undefined) {
    if (typeof raw.updatedAt !== 'string' || Number.isNaN(Date.parse(raw.updatedAt))) return null;
    updatedAt = new Date(raw.updatedAt).toISOString();
  }
  return { provider, model, reasoningEffort, updatedAt };
}

function parsePreferences(raw) {
  const rawScopes = raw && typeof raw === 'object' && !Array.isArray(raw)
    && raw.scopes && typeof raw.scopes === 'object' && !Array.isArray(raw.scopes)
    ? raw.scopes
    : {};
  const scopes = {};
  const invalidScopes = [];
  for (const [key, value] of Object.entries(rawScopes)) {
    const scope = preferenceScope(key);
    if (!scope) continue;
    const preference = parsePreferenceEntry(value);
    if (preference) scopes[scope] = preference;
    else if (!invalidScopes.includes(scope)) invalidScopes.push(scope);
  }
  return { version: PREFERENCES_VERSION, scopes, invalidScopes, rawScopes };
}

function sanitizePreferences(raw) {
  const state = parsePreferences(raw);
  return { version: PREFERENCES_VERSION, scopes: state.scopes };
}

/** Read local preferences. Missing or damaged files behave like an empty store. */
export async function readPreferences(workspacePath) {
  try {
    const source = await readFile(preferenceFilePath(workspacePath), 'utf8');
    return sanitizePreferences(JSON.parse(source));
  } catch {
    return { version: PREFERENCES_VERSION, scopes: {} };
  }
}

/**
 * Strict variant for routes and writes: a damaged preference file must be
 * reported instead of silently turning into "no preference".
 */
export async function readPreferencesStrict(workspacePath) {
  let source;
  try {
    source = await readFile(preferenceFilePath(workspacePath), 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return { version: PREFERENCES_VERSION, scopes: {}, invalidScopes: [], rawScopes: {} };
    }
    throw new Error('model-preferences-unavailable');
  }
  let parsed;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new Error('model-preferences-unavailable');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)
    || parsed.version !== PREFERENCES_VERSION
    || !parsed.scopes || typeof parsed.scopes !== 'object' || Array.isArray(parsed.scopes)) {
    throw new Error('model-preferences-unavailable');
  }
  return parsePreferences(parsed);
}

function enqueueWrite(workspacePath, task) {
  const key = resolve(workspacePath);
  const previous = writeQueues.get(key) || Promise.resolve();
  const run = previous.catch(() => {}).then(task);
  const tail = run.catch(() => {});
  writeQueues.set(key, tail);
  tail.finally(() => {
    if (writeQueues.get(key) === tail) writeQueues.delete(key);
  });
  return run;
}

async function writePreferences(workspacePath, preferences) {
  const file = preferenceFilePath(workspacePath);
  await mkdir(join(workspacePath, 'progress'), { recursive: true });
  const temp = `${file}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
  await writeFile(temp, `${JSON.stringify(preferences, null, 2)}\n`, 'utf8');
  try {
    await rename(temp, file);
  } catch (error) {
    try { await unlink(temp); } catch {}
    throw error;
  }
}

function preferenceEntryTime(entry) {
  const value = entry && typeof entry === 'object' && !Array.isArray(entry) ? entry.updatedAt : '';
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) return '';
  return new Date(value).toISOString();
}

function prunePreferences(preferences) {
  const entries = Object.entries(preferences.scopes);
  if (entries.length <= MAX_SCOPES) return preferences;
  entries.sort((a, b) => preferenceEntryTime(b[1]).localeCompare(preferenceEntryTime(a[1]))
    || a[0].localeCompare(b[0]));
  return {
    version: PREFERENCES_VERSION,
    scopes: Object.fromEntries(entries.slice(0, MAX_SCOPES)),
  };
}

/**
 * Store a selection for a scope. The caller validates availability against the
 * catalog first; this function only enforces the stored shape.
 */
export async function saveScopePreference(workspacePath, scope, selection, now = new Date().toISOString()) {
  const key = preferenceScope(scope);
  const normalized = normalizeSelection(selection);
  if (!key || !normalized) throw new Error('invalid-model-preference');
  return enqueueWrite(workspacePath, async () => {
    const preferences = await readPreferencesStrict(workspacePath);
    const entry = {
      provider: normalized.provider,
      model: normalized.model,
      reasoningEffort: normalized.reasoningEffort ?? null,
      updatedAt: timestamp(now),
    };
    const scopes = { ...preferences.rawScopes, [key]: entry };
    await writePreferences(workspacePath, prunePreferences({ version: PREFERENCES_VERSION, scopes }));
    return entry;
  });
}

/** Remove a stored selection for a scope. Removing an absent entry is a no-op. */
export async function clearScopePreference(workspacePath, scope) {
  const key = preferenceScope(scope);
  if (!key) throw new Error('invalid-model-preference');
  return enqueueWrite(workspacePath, async () => {
    const preferences = await readPreferencesStrict(workspacePath);
    const scopes = { ...preferences.rawScopes };
    if (Object.hasOwn(scopes, key)) {
      delete scopes[key];
      await writePreferences(workspacePath, prunePreferences({ version: PREFERENCES_VERSION, scopes }));
    }
    return parsePreferences({ version: PREFERENCES_VERSION, scopes });
  });
}
