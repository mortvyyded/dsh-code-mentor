import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

/** Only projects explicitly listed in code-mentor/projects.md can be read. */
export const PROJECTS_FILE_NAME = 'projects.md';
export const MAX_AUDIT_FILE_BYTES = 400 * 1024;
export const MAX_AUDIT_FILES = 1500;
export const MAX_SCAN_CHARS = 15_000_000;
export const MAX_SCAN_DEPTH = 12;

const SCAN_DIRS = new Set([
  'src', 'source', 'app', 'lib', 'libs', 'packages', 'cmd', 'internal', 'pkg',
  'server', 'client', 'web', 'frontend', 'backend', 'api', 'core', 'tests', 'test',
  'scripts', 'tools', 'measure', 'extensions', 'plugins',
  'extension', 'components', 'modules', 'shared', 'common', 'ui', 'views', 'pages',
  'routes', 'hooks', 'services', 'utils', 'config', 'background', 'content',
  'popup', 'options', 'docs', 'examples', 'sample', 'samples', 'demo', 'demos',
  'include', 'inc', 'native', 'addons', 'lua', 'android', 'ios', 'macos', 'windows',
  'linux',
]);

const IGNORED_DIRS = new Set([
  'node_modules', '.git', '.venv', 'venv', 'env', '__pycache__', '.pytest_cache',
  '.mypy_cache', '.ruff_cache', '.tox', 'dist', 'build', 'out', 'coverage',
  'target', 'bin', 'obj', 'vendor', 'third_party', 'backups', 'backup',
  'review', 'review-archives', 'releases', 'release', 'tmp', 'temp', 'logs', 'log',
  '.next', '.nuxt', 'staticfiles', '.cache',
]);

const CODE_EXTENSIONS = new Set([
  '.py', '.pyw', '.pyi', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.vue', '.svelte',
  '.c', '.h', '.cc', '.cpp', '.cxx', '.hpp', '.hh', '.cs', '.java', '.kt', '.kts',
  '.scala', '.go', '.rs', '.rb', '.php', '.swift', '.m', '.mm', '.sql', '.html', '.htm',
  '.css', '.scss', '.sass', '.less', '.ps1', '.psm1', '.psd1', '.sh', '.bash', '.zsh',
  '.fish', '.bat', '.cmd', '.lua', '.luau',
]);

const ROOT_DOCS = new Set(['README.md', 'AGENTS.md']);

const LANGUAGE_BY_EXT = {
  '.py': 'Python', '.pyw': 'Python', '.pyi': 'Python',
  '.js': 'JavaScript', '.mjs': 'JavaScript', '.cjs': 'JavaScript', '.jsx': 'JavaScript',
  '.ts': 'TypeScript', '.tsx': 'TypeScript', '.vue': 'Vue', '.svelte': 'Svelte',
  '.c': 'C', '.h': 'C', '.cc': 'C++', '.cpp': 'C++', '.cxx': 'C++', '.hpp': 'C++', '.hh': 'C++',
  '.cs': 'C#', '.java': 'Java', '.kt': 'Kotlin', '.kts': 'Kotlin', '.scala': 'Scala',
  '.go': 'Go', '.rs': 'Rust', '.rb': 'Ruby', '.php': 'PHP', '.swift': 'Swift',
  '.sql': 'SQL', '.html': 'HTML', '.htm': 'HTML', '.css': 'CSS', '.scss': 'SCSS',
  '.sass': 'Sass', '.less': 'Less', '.ps1': 'PowerShell', '.psm1': 'PowerShell',
  '.psd1': 'PowerShell', '.sh': 'Shell', '.bash': 'Shell', '.zsh': 'Shell',
  '.fish': 'Shell', '.bat': 'Batch', '.cmd': 'Batch',
  '.lua': 'Lua', '.luau': 'Luau',
};

export function languageForPath(filePath) {
  return LANGUAGE_BY_EXT[path.extname(String(filePath)).toLowerCase()] || 'Text';
}

/** Parse the markdown table in code-mentor/projects.md. Non-absolute rows are ignored. */
export function parseProjectsMarkdown(markdown) {
  const projects = [];
  const seen = new Set();
  for (const line of String(markdown ?? '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) continue;
    const cells = trimmed.slice(1, -1).split('|').map(cell => cell.trim());
    if (cells.length < 2) continue;
    const name = cells[0].replace(/^[*_`]+|[*_`]+$/g, '').trim();
    if (!name || /^(проект|project)$/i.test(name)) continue;
    if (cells.every(cell => /^:?-{2,}:?$/.test(cell))) continue;
    let rawPath = cells[1].trim();
    const tick = /`([^`]+)`/.exec(rawPath);
    rawPath = (tick ? tick[1] : rawPath.replace(/^[*_]+|[*_]+$/g, '')).trim();
    if (!rawPath || !path.isAbsolute(rawPath)) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    projects.push({
      name,
      path: rawPath,
      description: (cells[2] || '').replace(/[*_`]/g, '').trim(),
    });
  }
  return projects;
}

/** Load projects.md and verify which project directories exist. Missing file is an empty list. */
export async function loadProjects(workspacePath) {
  const projectsFile = path.join(workspacePath, PROJECTS_FILE_NAME);
  let markdown = '';
  try {
    markdown = await readFile(projectsFile, 'utf8');
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
    return { projects: [], missing: false };
  }
  const parsed = parseProjectsMarkdown(markdown);
  const projects = [];
  for (const project of parsed) {
    let exists = false;
    let realPath = null;
    try {
      const info = await stat(project.path);
      exists = info.isDirectory();
      if (exists) realPath = await realpath(project.path);
    } catch {
      exists = false;
    }
    projects.push({ ...project, exists, realPath });
  }
  return { projects, missing: false };
}

export function findProject(projects, name) {
  const wanted = String(name ?? '').trim().toLowerCase();
  if (!wanted) return null;
  return projects.find(project => project.name.toLowerCase() === wanted) || null;
}

/**
 * Resolve the project the audit should read: an explicit absolute directory
 * (DSH workspace or a folder typed by the user) or an entry from projects.md.
 */
export async function resolveProjectTarget(projects, options = {}) {
  const rawPath = typeof options.projectPath === 'string' ? options.projectPath.trim() : '';
  const displayName = String(options.projectName || options.project || '').trim();
  if (rawPath) {
    if (!path.isAbsolute(rawPath) || rawPath.length > 1000 || rawPath.includes('\u0000')) return null;
    let info;
    try {
      info = await stat(rawPath);
    } catch {
      return null;
    }
    if (!info.isDirectory()) return null;
    let realPath;
    try {
      realPath = await realpath(rawPath);
    } catch {
      return null;
    }
    if (realPath === path.parse(realPath).root) return null;
    return {
      name: (displayName || path.basename(realPath) || 'Project').slice(0, 200),
      path: rawPath,
      exists: true,
      realPath,
      source: 'path',
    };
  }
  const project = findProject(projects, displayName);
  if (!project || !project.exists || !project.realPath) return null;
  return { ...project, source: 'book' };
}

function isIgnoredDir(name) {
  if (name.startsWith('.')) return true;
  return IGNORED_DIRS.has(name.toLowerCase());
}

/** A stable, JSON-friendly view of a project file. Never includes file contents. */
export function publicFile(file) {
  return {
    path: file.path,
    chars: file.chars,
    lines: file.lines,
    language: file.language,
  };
}

/**
 * Collect text source files of one project. Directory allowlist keeps huge artifact
 * folders (build output, backups, temp dirs) out without walking them.
 */
export async function scanProject(root, options = {}) {
  const withContent = Boolean(options.withContent);
  const readdirImpl = typeof options.readdir === 'function' ? options.readdir : readdir;
  const realRoot = await realpath(root);
  const rootInfo = await stat(realRoot);
  if (!rootInfo.isDirectory()) throw new Error('not-a-directory');

  const files = [];
  const seen = new Set();
  const stats = {
    skippedLarge: 0,
    skippedUnreadable: 0,
    skippedUnreadableFiles: [],
    skippedBinary: 0,
    skippedEmpty: 0,
    skippedDirs: [],
    depthLimitDirs: [],
    readErrors: [],
    truncated: false,
  };
  let totalChars = 0;

  const toRelative = absolute => {
    const relative = path.relative(realRoot, absolute);
    return relative ? relative.split(path.sep).join('/') : '.';
  };

  const addFile = async (absolute, relative) => {
    let info;
    try {
      info = await lstat(absolute);
    } catch {
      return;
    }
    if (!info.isFile() || info.isSymbolicLink()) return;
    if (seen.has(absolute)) return;
    seen.add(absolute);
    if (info.size > MAX_AUDIT_FILE_BYTES) {
      stats.skippedLarge += 1;
      return;
    }
    const lower = path.basename(absolute).toLowerCase();
    if (lower.startsWith('.') || /\.min\.(js|css)$/i.test(lower) || /(?:^|[._-])lock\.json$/.test(lower)) return;

    let content;
    try {
      content = await readFile(absolute, 'utf8');
    } catch {
      stats.skippedUnreadable += 1;
      stats.skippedUnreadableFiles.push(relative.split(path.sep).join('/'));
      return;
    }
    if (content.includes('\u0000')) {
      stats.skippedBinary += 1;
      return;
    }
    if (content.trim() === '') {
      stats.skippedEmpty += 1;
      return;
    }
    if (totalChars + content.length > MAX_SCAN_CHARS) {
      stats.truncated = true;
      return;
    }
    // The file limit applies only to an additional unique suitable file:
    // duplicates and files skipped above must not set truncated.
    if (files.length >= MAX_AUDIT_FILES) {
      stats.truncated = true;
      return;
    }
    totalChars += content.length;
    const rel = relative.split(path.sep).join('/');
    const lineCount = content.split(/\r?\n/).length - (content.endsWith('\n') ? 1 : 0);
    files.push({
      path: rel,
      chars: content.length,
      lines: Math.max(1, lineCount),
      language: languageForPath(rel),
      hash: createHash('sha256').update(content, 'utf8').digest('hex'),
      mtimeMs: info.mtimeMs,
      ...(withContent ? { content } : {}),
    });
  };

  const walk = async (directory, depth) => {
    if (depth > MAX_SCAN_DEPTH) {
      stats.depthLimitDirs.push(toRelative(directory));
      return;
    }
    let entries;
    try {
      entries = await readdirImpl(directory, { withFileTypes: true });
    } catch (error) {
      stats.readErrors.push({
        path: toRelative(directory),
        code: typeof error?.code === 'string' ? error.code : 'UNKNOWN',
      });
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (isIgnoredDir(entry.name)) continue;
        await walk(absolute, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      if (entry.name.startsWith('.')) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!CODE_EXTENSIONS.has(ext)) continue;
      const relative = path.relative(realRoot, absolute);
      if (relative.startsWith('..')) continue;
      await addFile(absolute, relative);
    }
  };

  const topEntries = await readdirImpl(realRoot, { withFileTypes: true });
  let hasScannedDirs = false;
  const unlistedDirs = [];
  for (const entry of topEntries) {
    if (entry.isSymbolicLink()) continue;
    const absolute = path.join(realRoot, entry.name);
    if (entry.isDirectory()) {
      const lower = entry.name.toLowerCase();
      if (entry.name.startsWith('.')) continue;
      if (!SCAN_DIRS.has(lower)) {
        if (!isIgnoredDir(entry.name)) unlistedDirs.push(entry.name);
        continue;
      }
      hasScannedDirs = true;
      await walk(absolute, 0);
      continue;
    }
    if (!entry.isFile()) continue;
    if (ROOT_DOCS.has(entry.name)) {
      await addFile(absolute, entry.name);
      continue;
    }
    const ext = path.extname(entry.name).toLowerCase();
    if (CODE_EXTENSIONS.has(ext) && !entry.name.startsWith('.')) {
      await addFile(absolute, entry.name);
    }
  }

  // Projects without a conventional source folder: fall back to a bounded walk of
  // the whole root. It must not depend on whether the root already has README/AGENTS.
  if (!hasScannedDirs) {
    await walk(realRoot, 0);
  } else {
    stats.skippedDirs = unlistedDirs.sort((a, b) => a.localeCompare(b));
  }

  stats.depthLimitDirs.sort((a, b) => a.localeCompare(b));
  stats.readErrors.sort((a, b) => a.path.localeCompare(b.path));
  stats.skippedUnreadableFiles.sort((a, b) => a.localeCompare(b));
  files.sort((a, b) => a.path.localeCompare(b.path));
  return {
    root: realRoot,
    files,
    totalChars,
    truncated: stats.truncated,
    skippedLarge: stats.skippedLarge,
    skippedUnreadable: stats.skippedUnreadable,
    skippedUnreadableFiles: stats.skippedUnreadableFiles,
    skippedBinary: stats.skippedBinary,
    skippedEmpty: stats.skippedEmpty,
    skippedDirs: stats.skippedDirs,
    depthLimitDirs: stats.depthLimitDirs,
    readErrors: stats.readErrors,
    depthLimit: MAX_SCAN_DEPTH,
    fileLimit: MAX_AUDIT_FILES,
    charLimit: MAX_SCAN_CHARS,
  };
}
