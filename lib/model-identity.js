/**
 * Path-safe identifiers for model metadata.
 *
 * Model and provider IDs reach reports, history and exported Markdown. They
 * must keep legitimate composite IDs (for example `organization/model`) while
 * refusing local paths, file URIs and other filesystem-shaped strings.
 */
const CONTROL = /[\u0000-\u001f\u007f]/;
const MAX_SEGMENTS = 8;
const PATH_ROOTS = new Set([
  'users', 'home', 'tmp', 'var', 'etc', 'mnt', 'volumes', 'private',
  'opt', 'root', 'usr', 'proc', 'sys', 'dev', 'windows', 'program',
  'programdata',
]);

function isEncodedPath(value) {
  return /%(?:2f|5c|3a|252f|255c|253a)/i.test(value);
}

/**
 * True when a value looks like an absolute/relative filesystem path or URI
 * rather than a model identifier or display name.
 */
export function looksLikePath(value) {
  if (typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (CONTROL.test(trimmed)) return true;
  if (trimmed.startsWith('/') || trimmed.startsWith('\\') || trimmed.startsWith('~')) return true;
  if (/^[A-Za-z]:/.test(trimmed)) return true;
  if (trimmed.includes('\\')) return true;
  if (trimmed.includes('://') || /^file:/i.test(trimmed)) return true;
  if (isEncodedPath(trimmed)) return true;
  const parts = trimmed.split('/');
  if (parts.some(part => part === '' || part === '.' || part === '..')) return true;
  if (parts.length > 1 && PATH_ROOTS.has(parts[0].toLowerCase())) return true;
  return false;
}

function pathSafety(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 160) return null;
  if (/[\s\u0000-\u001f\u007f]/.test(trimmed)) return null;
  if (looksLikePath(trimmed)) return null;
  if (trimmed.includes('%')) return null;
  return trimmed;
}

/** Model IDs may contain one composite prefix (`org/model`). */
export function safeModelId(value, max = 160) {
  const trimmed = pathSafety(value);
  if (!trimmed || trimmed.length > max) return null;
  const parts = trimmed.split('/');
  if (parts.length > MAX_SEGMENTS) return null;
  for (const part of parts) {
    if (part === '.' || part === '..' || part === '') return null;
    if (/^[A-Za-z]:/.test(part)) return null;
    if (!/^[A-Za-z0-9@][A-Za-z0-9._@:+-]*$/.test(part)) return null;
  }
  return trimmed;
}

/** Provider IDs are a single token; path separators and drive letters are refused. */
export function safeProviderId(value, max = 96) {
  const trimmed = pathSafety(value);
  if (!trimmed || trimmed.length > max) return null;
  if (trimmed.includes('/')) return null;
  if (/^[A-Za-z]:/.test(trimmed)) return null;
  if (!/^[A-Za-z0-9@][A-Za-z0-9._@:+-]*$/.test(trimmed)) return null;
  return trimmed;
}

/** Reasoning Effort IDs are short tokens, never paths. */
export function safeEffortId(value, max = 128) {
  const trimmed = pathSafety(value);
  if (!trimmed || trimmed.length > max) return null;
  if (trimmed.includes('/')) return null;
  if (/^[A-Za-z]:/.test(trimmed)) return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9._:+-]*$/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Display names may contain spaces and punctuation. They are kept only when
 * they are not path-shaped; a slash is allowed only for a valid ID-like name
 * such as `org/model`.
 */
export function safeDisplayName(value, max = 80) {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned.length > max) return null;
  if (looksLikePath(cleaned)) return null;
  if (cleaned.includes('/') && !safeModelId(cleaned)) return null;
  if (CONTROL.test(cleaned)) return null;
  return cleaned;
}
