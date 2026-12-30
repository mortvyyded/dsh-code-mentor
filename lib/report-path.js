const REPORT_PATH = /^audits\/([^/]+\.md)$/i;
const INVALID_FILE_CHARS = /[<>:"|?*\u0000-\u001f]/;

function asText(value) {
  if (value === null || value === undefined) return '';
  return typeof value === 'string' ? value.trim() : '';
}

export function cleanRef(value) {
  return asText(value).replace(/\\/g, '/').replace(/^\.\//, '');
}

/** Accept only a flat Markdown file inside the audits directory. */
export function normalizeReportPath(value) {
  if (typeof value !== 'string') return null;
  const normalized = cleanRef(value);
  const match = REPORT_PATH.exec(normalized);
  if (!match) return null;
  const fileName = match[1];
  if (!fileName || fileName.startsWith('.') || fileName.startsWith('_')) return null;
  if (fileName.toLowerCase() === 'readme.md') return null;
  if (INVALID_FILE_CHARS.test(fileName)) return null;
  return `audits/${fileName}`;
}
