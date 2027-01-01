import { DEFAULT_WORKSPACE_PATH, loadSummary } from './lib/summary.js';
import { readFileSync } from 'node:fs';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  aiErrorCode,
  aiErrorInfo,
  buildSystemPrompt,
  buildUserMessage,
  detectLocale,
  friendlyAiError,
  normalizeLocale,
  validateAiRequest,
} from './lib/ai.js';
import {
  buildAuditSystemPrompt,
  buildBatchSystemPrompt,
  buildBatchUserMessage,
  buildSingleAuditUserMessage,
  auditFileChars,
  computeAuditLimits,
  coverageFromBatches,
  MIN_AUDIT_CONTEXT_WINDOW,
  packAuditFiles,
  promptFits,
  validateAuditRequest,
} from './lib/audit.js';
import { loadProjects, publicFile, resolveProjectTarget, scanProject } from './lib/projects.js';
import { rebuildDashboard, saveAuditReport, snapshotFromInput } from './lib/reports.js';
import {
  classifyFileCoverage,
  getProjectCoverage,
  getProjectCoverageStatus,
  recordAuditCoverage,
  summarizeCoverage,
} from './lib/coverage.js';
import {
  clarifyAuditReport,
  deleteAuditReport,
  listAuditReports,
  rateAuditReport,
  readAuditReport,
  retryDataCleanup,
} from './lib/history.js';
import { buildLaunchProvenance } from './lib/authorship.js';
import {
  FRAGMENTS_SCOPE,
  clearScopePreference,
  loadModelCatalog,
  normalizeSelection,
  projectScopeKey,
  readPreferencesStrict,
  resolveEffective,
  saveScopePreference,
  unavailableEffective,
  validateModelSelection,
} from './lib/model-settings.js';
import {
  MAX_REVIEW_ATTEMPTS,
  MAX_REVIEW_GROUPS,
  applyReviews,
  buildEvidenceSnapshot,
  buildReviewContextPack,
  buildReviewerPrompt,
  formatEvidenceReport,
  reviewAccounting,
  groupCandidatesForReview,
  parseCandidateBlocks,
  parseReviewBlocks,
  planReviewCandidates,
  prepareCandidates,
  publicEvidenceItem,
  redactSensitiveText,
  snapshotForMarker,
  stripCandidateBlocks,
  summarizeEvidence,
} from './lib/evidence.js';

const PLUGIN_VERSION = (() => {
  try {
    const parsed = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
    return typeof parsed.version === 'string' ? parsed.version : '';
  } catch {
    return '';
  }
})();

const MAX_BODY_BYTES = 512 * 1024;
const MAX_MODEL_ATTEMPTS = 3;
const MODEL_RETRY_DELAYS_MS = [1500, 3000];
const RETRYABLE_AI_CODES = new Set([
  'EMPTY_RESPONSE', 'MALFORMED_RESPONSE', 'RATE_LIMIT', 'SERVER',
  'STREAM_CLOSED', 'TIMEOUT', 'TRANSPORT',
]);

class BodyTooLargeError extends Error {}
class AuditError extends Error {}

function isRetryableAiCode(code) {
  return RETRYABLE_AI_CODES.has(code) || /^HTTP_5\d\d$/.test(code);
}

function sleep(ms, signal) {
  return new Promise(resolve => {
    let timer = null;
    const finish = () => {
      if (timer) clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    timer = setTimeout(finish, ms);
    signal.addEventListener('abort', finish, { once: true });
    if (signal.aborted) finish();
  });
}

/**
 * Append a safe diagnostics entry for a failed model call. Only error codes,
 * stage, model identity and counters are stored: no prompts, file names,
 * file contents, credentials or raw provider messages.
 */
async function appendAiErrorLog(workspacePath, entry) {
  try {
    const file = join(workspacePath, 'progress', 'ai-errors.jsonl');
    await mkdir(join(workspacePath, 'progress'), { recursive: true });
    await appendFile(file, `${JSON.stringify({ ts: new Date().toISOString(), ...entry })}\n`, 'utf8');
  } catch {
    // Diagnostics must never break the request or replace its real error.
  }
}

const SSE_HEADERS = {
  'content-type': 'text/event-stream; charset=utf-8',
  'cache-control': 'no-store',
  'connection': 'keep-alive',
  'x-accel-buffering': 'no',
};

const englishErrors = {
  'invalid-report': 'Choose a valid audit report.',
  'invalid-score': 'Enter a score from 0 to 10.',
  'invalid-rating-source': 'Choose a valid rating source.',
  'invalid-reviewer': 'Choose a valid reviewer.',
  'invalid-meta': 'Invalid report details.',
  'provenance-conflict': 'This attribution was already recorded.',
  'report-not-found': 'Report not found.',
  'version-required': 'Refresh the report list and try again.',
  'version-conflict': 'The report or score changed. Refresh the list and try again.',
  'self-score-conflict': 'A separate self-rating already exists.',
  'ai-unavailable': 'The DSH model service is unavailable.',
  'model-unavailable': 'Choose a default model in DSH.',
  'invalid-model-settings': 'Invalid model settings request.',
  'invalid-model-selection': 'Choose a provider, model and reasoning effort from the list.',
  'selection-preference-missing': 'No model is saved for this scope. Choose a model or inherit the DSH default.',
  'selection-catalog-unavailable': 'The DSH model catalog is unavailable. Try again or inherit the DSH default.',
  'selection-provider-unavailable': 'The selected provider is no longer available in DSH. Choose another provider or inherit the DSH default.',
  'selection-model-unavailable': 'The selected model is no longer available in DSH. Choose another model or inherit the DSH default.',
  'selection-effort-unsupported': 'The selected model does not support reasoning effort. Clear the effort or choose another model.',
  'selection-effort-unavailable': 'The selected reasoning effort is no longer available for this model. Choose another effort.',
  'model-selection-changed': 'The model settings changed before launch. Review the selected model and try again.',
  'model-preference-invalid': 'The saved model preference is damaged. Choose a model again or reset it to inherit the DSH default.',
  'model-preferences-unavailable': 'Could not read or save model settings. Check access to the plugin data folder and try again.',
  'summary-unavailable': 'Could not load progress.',
  'projects-unavailable': 'Could not load the project list.',
  'project-not-found': 'Project folder not found.',
  'file-not-found': 'A selected file is unavailable. Refresh the list.',
  'project-files-unavailable': 'Could not list project files.',
  'context-too-small': 'The context window is too small. Choose another model.',
  'audit-too-large': 'Choose fewer files to fit the review budget.',
  'no-content': 'Select at least one non-empty file.',
  'audit-too-many-batches': 'Too many batches. Choose fewer files.',
  'audits-unavailable': 'Could not load audit history.',
  'report-unavailable': 'Could not open the report.',
  'audit-rate-failed': 'Could not save this rating.',
  'audit-delete-failed': 'Could not delete this report.',
  'dashboard-failed': 'Could not rebuild the dashboard.',
  'cleanup-retry-failed': 'Could not complete cleanup.',
  'invalid-json': 'Malformed JSON request.',
  'body-too-large': 'Reduce the size of this request.',
  'unsupported-media-type': 'Expected a JSON request.',
};

const chineseErrors = {
  'invalid-report': '请选择有效的审计报告。',
  'invalid-score': '请输入 0 到 10 之间的评分。',
  'invalid-rating-source': '请选择有效的评分来源。',
  'invalid-reviewer': '请选择有效的评审者。',
  'invalid-meta': '报告详情无效。',
  'provenance-conflict': '该归属信息已经记录过。',
  'report-not-found': '未找到报告。',
  'version-required': '请刷新报告列表后重试。',
  'version-conflict': '报告或评分已更改。请刷新列表后重试。',
  'self-score-conflict': '已存在单独的自评。',
  'ai-unavailable': 'DSH 模型服务不可用。',
  'model-unavailable': '请在 DSH 中选择默认模型。',
  'invalid-model-settings': '模型设置请求无效。',
  'invalid-model-selection': '请从列表中选择提供商、模型和推理强度。',
  'selection-preference-missing': '此范围未保存模型。请选择模型或继承 DSH 默认设置。',
  'selection-catalog-unavailable': 'DSH 模型目录不可用。请重试或继承 DSH 默认设置。',
  'selection-provider-unavailable': '所选提供商在 DSH 中已不可用。请选择其他提供商或继承 DSH 默认设置。',
  'selection-model-unavailable': '所选模型在 DSH 中已不可用。请选择其他模型或继承 DSH 默认设置。',
  'selection-effort-unsupported': '所选模型不支持推理强度。请清除该选项或选择其他模型。',
  'selection-effort-unavailable': '此模型已不再提供所选推理强度。请选择其他强度。',
  'model-selection-changed': '启动前模型设置已更改。请检查所选模型后重试。',
  'model-preference-invalid': '已保存的模型设置已损坏。请重新选择模型或重置为继承 DSH 默认设置。',
  'model-preferences-unavailable': '无法读取或保存模型设置。请检查插件数据文件夹的访问权限后重试。',
  'summary-unavailable': '无法加载进度。',
  'projects-unavailable': '无法加载项目列表。',
  'project-not-found': '未找到项目文件夹。',
  'file-not-found': '所选文件不可用。请刷新列表。',
  'project-files-unavailable': '无法列出项目文件。',
  'context-too-small': '上下文窗口过小。请选择其他模型。',
  'audit-too-large': '请选择更少的文件以符合审计预算。',
  'no-content': '请至少选择一个非空文件。',
  'audit-too-many-batches': '批次过多。请选择更少的文件。',
  'audits-unavailable': '无法加载审计历史。',
  'report-unavailable': '无法打开报告。',
  'audit-rate-failed': '无法保存此评分。',
  'audit-delete-failed': '无法删除此报告。',
  'dashboard-failed': '无法重建仪表板。',
  'cleanup-retry-failed': '无法完成清理。',
  'invalid-json': 'JSON 请求格式错误。',
  'body-too-large': '请减小请求体积。',
  'unsupported-media-type': '需要 JSON 请求。',
};

/** Pick a user-visible string for the request locale (ru by default). */
function pickLocale(locale, ru, en, zh) {
  const l = normalizeLocale(locale);
  return l === 'zh' ? zh : l === 'en' ? en : ru;
}

const russianModelErrors = Object.freeze({
  'invalid-model-settings': 'Некорректный запрос настроек модели.',
  'invalid-model-selection': 'Выбери провайдера, модель и Reasoning Effort из списка.',
  'selection-preference-missing': 'Для этой области не сохранена модель. Выбери модель или наследуй настройку DSH по умолчанию.',
  'selection-catalog-unavailable': 'Каталог моделей DSH сейчас недоступен. Повтори попытку или наследуй настройку DSH по умолчанию.',
  'selection-provider-unavailable': 'Выбранный провайдер больше недоступен в DSH. Выбери другого провайдера или наследуй настройку DSH по умолчанию.',
  'selection-model-unavailable': 'Выбранная модель больше недоступна в DSH. Выбери другую модель или наследуй настройку DSH по умолчанию.',
  'selection-effort-unsupported': 'Выбранная модель не поддерживает Reasoning Effort. Сбрось этот параметр или выбери другую модель.',
  'selection-effort-unavailable': 'Выбранный Reasoning Effort больше недоступен для этой модели. Выбери другое значение.',
  'model-selection-changed': 'Настройки модели изменились до запуска. Проверь выбранную модель и повтори.',
  'model-preference-invalid': 'Сохранённая настройка модели повреждена. Выбери модель заново или сбрось настройку до наследования DSH.',
  'model-preferences-unavailable': 'Не удалось прочитать или сохранить настройки модели. Проверь доступ к папке данных плагина и повтори.',
  'model-unavailable': 'В DSH не выбрана модель по умолчанию. Выбери модель и повтори.',
  'ai-unavailable': 'Встроенный ИИ недоступен: не найден сервис модели DSH. Открой Code Mentor в чате и повтори запрос там.',
});

function localizedModelError(error, locale) {
  const ru = russianModelErrors[error] || 'Не удалось применить настройки модели.';
  return pickLocale(locale, ru, englishErrors[error] || ru, chineseErrors[error] || ru);
}

function sendJson(response, status, payload) {
  if (status >= 400) {
    const locale = detectLocale(response.req?.headers?.['accept-language']);
    const table = locale === 'zh' ? chineseErrors : locale === 'en' ? englishErrors : null;
    if (table && Object.hasOwn(table, payload?.error)) {
      // English errors keep their existing generic mapping. Chinese dynamic
      // messages produced by the route itself are kept as is.
      const isRussian = !payload?.message || /[а-яё]/i.test(String(payload.message));
      if (locale === 'en' || isRussian) {
        payload = { ...payload, message: table[payload.error] };
      }
    }
  }
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
  if (!request || typeof request[Symbol.asyncIterator] !== 'function') {
    throw new Error('body-unavailable');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new BodyTooLargeError();
    chunks.push(buffer);
  }
  if (size === 0) throw new Error('empty-body');
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function isJsonContentType(value) {
  return typeof value === 'string' && value.split(';')[0].trim().toLowerCase() === 'application/json';
}

// Desktop forwards this stream through fetch. Silent model calls can outlast
// the proxy's idle timeout. SSE comments keep the transport alive without
// generating progress events or modifying the report.
function startAuditHeartbeat(response, signal) {
  const timer = setInterval(() => {
    if (signal.aborted || response.destroyed || response.writableEnded ||
        response.writableNeedDrain) return;
    response.write(': keep-alive\n\n');
  }, 15_000);
  timer.unref?.();
  const stop = () => clearInterval(timer);
  signal.addEventListener('abort', stop, { once: true });
  return () => {
    stop();
    signal.removeEventListener('abort', stop);
  };
}

function writeEvent(response, payload) {
  if (response.writableEnded || response.destroyed) return;
  response.write(`data: ${JSON.stringify(payload)}\n\n`);
}

/**
 * Follow the browser connection from the first long operation until the
 * response ends. A close before response.end() aborts the model signal.
 */
function createResponseGuard(response) {
  const controller = new AbortController();
  let closed = Boolean(response.destroyed);
  const onClose = () => {
    if (!response.writableEnded) {
      closed = true;
      controller.abort();
    }
  };
  if (typeof response.on === 'function') response.on('close', onClose);
  if (closed) controller.abort();
  return {
    controller,
    signal: controller.signal,
    isGone: () => closed || controller.signal.aborted || Boolean(response.destroyed),
    dispose: () => {
      if (typeof response.off === 'function') response.off('close', onClose);
    },
  };
}

function rejectNonMethod(request, response, allowed) {
  if (request.method === allowed) return false;
  response.writeHead(405, {
    allow: allowed,
    'content-type': 'application/json; charset=utf-8',
  });
  response.end(JSON.stringify({ error: 'method-not-allowed' }));
  return true;
}

async function readJsonRequest(request, response, tooLargeMessage) {
  if (!isJsonContentType(request.headers && request.headers['content-type'])) {
    sendJson(response, 415, {
      error: 'unsupported-media-type',
      message: 'Ожидается JSON-запрос.',
    });
    return { ok: false };
  }
  try {
    return { ok: true, body: await readJsonBody(request) };
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      sendJson(response, 413, {
        error: 'body-too-large',
        message: tooLargeMessage,
      });
    } else {
      sendJson(response, 400, {
        error: 'invalid-json',
        message: 'Не удалось прочитать запрос.',
      });
    }
    return { ok: false };
  }
}

function rejectHistoryError(response, error) {
  const code = error && error.code;
  if (code === 'invalid-report') {
    sendJson(response, 400, {
      error: 'invalid-report',
      message: 'Некорректный путь отчёта.',
    });
    return true;
  }
  if (code === 'invalid-score') {
    sendJson(response, 400, {
      error: 'invalid-score',
      message: 'Оценка должна быть числом от 0 до 10.',
    });
    return true;
  }
  if (code === 'invalid-rating-source') {
    sendJson(response, 400, {
      error: 'invalid-rating-source',
      message: 'Неизвестный источник оценки.',
    });
    return true;
  }
  if (code === 'invalid-reviewer') {
    sendJson(response, 400, {
      error: 'invalid-reviewer',
      message: 'Имя ревьюера указывается только для оценки другого ИИ.',
    });
    return true;
  }
  if (code === 'invalid-meta') {
    sendJson(response, 400, {
      error: 'invalid-meta',
      message: 'Некорректные данные авторства или атрибуции.',
    });
    return true;
  }
  if (code === 'provenance-conflict') {
    sendJson(response, 400, {
      error: 'provenance-conflict',
      message: 'Поле уже известно из запуска или ручного уточнения и не перезаписывается.',
    });
    return true;
  }
  if (code === 'ENOENT' || code === 'not-found') {
    sendJson(response, 404, {
      error: 'report-not-found',
      message: 'Отчёт аудита не найден.',
    });
    return true;
  }
  if (code === 'version-required') {
    sendJson(response, 409, {
      error: 'version-required',
      message: 'Обновите список отчётов и подтвердите действие заново.',
    });
    return true;
  }
  if (code === 'version-conflict') {
    sendJson(response, 409, {
      error: 'version-conflict',
      message: 'Документ или связанная оценка изменились. Обновите список и подтвердите действие заново.',
      ...(error.currentVersion ? { currentVersion: error.currentVersion } : {}),
      ...(error.linkStatus ? { linkStatus: error.linkStatus } : {}),
    });
    return true;
  }
  if (code === 'ambiguous-link' || code === 'conflict-link') {
    sendJson(response, 409, {
      error: code,
      message: code === 'conflict-link'
        ? 'Связь отчёта с оценкой противоречива. Измените операцию после разбора истории.'
        : 'Связь отчёта с оценкой неоднозначна. Измените операцию после разбора истории.',
    });
    return true;
  }
  if (code === 'self-score-conflict') {
    sendJson(response, 409, {
      error: 'self-score-conflict',
      message: 'У отчёта уже есть отдельная самооценка. Нельзя заменить её переклассификацией другой оценки.',
    });
    return true;
  }
  if (code === 'data-lock-busy' || code === 'recovery-conflict') {
    sendJson(response, 503, {
      error: code,
      message: code === 'data-lock-busy'
        ? 'Данные Code Mentor временно заняты другим процессом. Повторите действие.'
        : 'Восстановление данных требует внимания: состояние не подтверждено. Проверьте историю.',
      ...(error.reason ? { reason: error.reason } : {}),
      ...(error.recovery ? { recovery: error.recovery } : {}),
    });
    return true;
  }
  return false;
}

function resolveModelTools(sctx) {
  let llm;
  let defaultModel;
  try {
    llm = sctx.get('llm');
    defaultModel = sctx.get('agentDefaultModel');
  } catch {
    llm = undefined;
    defaultModel = undefined;
  }
  if (!llm || typeof llm.stream !== 'function'
    || !defaultModel || typeof defaultModel.currentSelection !== 'function') {
    return {
      ok: false,
      status: 503,
      error: 'ai-unavailable',
      message: 'Встроенный ИИ недоступен: не найден сервис модели DSH. Открой Code Mentor в чате и повтори запрос там.',
    };
  }
  let selection;
  try {
    selection = defaultModel.currentSelection();
  } catch {
    selection = undefined;
  }
  if (!selection || typeof selection.provider !== 'string' || typeof selection.model !== 'string') {
    return {
      ok: false,
      status: 503,
      error: 'model-unavailable',
      message: 'В DSH не выбрана модель по умолчанию. Выбери модель и повтори.',
    };
  }
  return { ok: true, llm, selection };
}

async function resolveContextWindow(llm, selection) {
  if (!llm || typeof llm.resolveModelInfo !== 'function' || !selection) return undefined;
  let timer;
  try {
    const info = await Promise.race([
      Promise.resolve().then(() => llm.resolveModelInfo(selection.provider, selection.model)),
      new Promise(resolve => {
        timer = setTimeout(() => resolve(null), 3500);
        if (typeof timer.unref === 'function') timer.unref();
      }),
    ]);
    if (info && info.context && Number.isFinite(info.context.contextWindow)) {
      return info.context.contextWindow;
    }
  } catch {
    // Unknown context window: the conservative default is used.
  } finally {
    if (timer) clearTimeout(timer);
  }
  return undefined;
}

function modelServices(sctx) {
  let llm;
  let defaultModel;
  let modelController;
  try { llm = sctx.get('llm'); } catch { llm = undefined; }
  try { defaultModel = sctx.get('agentDefaultModel'); } catch { defaultModel = undefined; }
  try { modelController = sctx.get('modelController'); } catch { modelController = undefined; }
  return { llm, defaultModel, modelController };
}

function readDshSelection(defaultModel) {
  if (!defaultModel || typeof defaultModel.currentSelection !== 'function') {
    return { ok: false, status: 503, error: 'ai-unavailable' };
  }
  let selection;
  try {
    selection = defaultModel.currentSelection();
  } catch {
    selection = undefined;
  }
  const normalized = normalizeSelection(selection);
  if (!normalized) return { ok: false, status: 503, error: 'model-unavailable' };
  return { ok: true, selection: normalized };
}

async function resolveModelForScope({ sctx, workspacePath, scope, request }) {
  const validated = validateModelSelection(request);
  if (!validated.ok) {
    return { ok: false, status: 400, error: 'invalid-model-selection' };
  }
  const services = modelServices(sctx);
  if (!services.llm || typeof services.llm.stream !== 'function') {
    return { ok: false, status: 503, error: 'ai-unavailable' };
  }
  const dshRead = readDshSelection(services.defaultModel);
  const requestSelection = validated.selection;
  const hasExpectation = requestSelection.provider !== undefined
    || requestSelection.model !== undefined
    || requestSelection.reasoningEffort !== undefined;
  let preferenceState = { scopes: {}, invalidScopes: [] };
  if ((requestSelection.mode === 'inherit' || requestSelection.mode === 'saved') && scope) {
    try {
      preferenceState = await readPreferencesStrict(workspacePath);
    } catch {
      return { ok: false, status: 503, error: 'model-preferences-unavailable' };
    }
    if (scope && preferenceState.invalidScopes.includes(scope)) {
      return { ok: false, status: 409, error: 'model-preference-invalid' };
    }
  }
  if (requestSelection.mode === 'inherit') {
    if (!dshRead.ok) {
      return { ok: false, status: dshRead.status, error: dshRead.error };
    }
    // A saved preference that appeared after the client loaded its settings must
    // not silently change the model that the user confirmed.
    if (scope && hasExpectation && preferenceState.scopes[scope]) {
      return { ok: false, status: 409, error: 'model-selection-changed' };
    }
    // The catalog is optional for inheritance: it only resolves display names
    // and the provider-default Reasoning Effort. A catalog failure must never
    // block a check that is valid from the DSH default selection alone.
    const catalog = await loadModelCatalog({
      llm: services.llm,
      modelController: services.modelController,
      defaultSelection: dshRead.selection,
    });
    const inherited = resolveEffective({
      dsh: dshRead.selection,
      catalog,
      saved: null,
      request: requestSelection,
    });
    if (!inherited.ok) {
      return { ok: false, status: inherited.status, error: inherited.error };
    }
    const contextWindow = await resolveContextWindow(services.llm, inherited.llmSelection);
    return {
      ok: true,
      llm: services.llm,
      selection: inherited.llmSelection,
      effective: inherited.effective,
      contextWindow,
    };
  }
  let saved = null;
  if (requestSelection.mode === 'saved') {
    saved = scope ? preferenceState.scopes[scope] || null : null;
    if (!saved) {
      return {
        ok: false,
        status: 409,
        error: hasExpectation ? 'model-selection-changed' : 'selection-preference-missing',
      };
    }
  }
  const catalog = await loadModelCatalog({
    llm: services.llm,
    modelController: services.modelController,
    defaultSelection: dshRead.ok ? dshRead.selection : null,
  });
  const resolved = resolveEffective({
    dsh: dshRead.ok ? dshRead.selection : null,
    catalog,
    saved,
    request: requestSelection,
  });
  if (!resolved.ok) {
    return {
      ok: false,
      status: resolved.status,
      error: resolved.error,
      ...(requestSelection.mode === 'saved'
        ? { effective: unavailableEffective({ saved, catalog, error: resolved.error }) }
        : {}),
    };
  }
  const contextWindow = await resolveContextWindow(services.llm, resolved.llmSelection);
  return {
    ok: true,
    llm: services.llm,
    selection: resolved.llmSelection,
    effective: resolved.effective,
    contextWindow,
  };
}

async function buildModelSettingsPayload({ sctx, workspacePath, scope }) {
  const services = modelServices(sctx);
  const dshRead = readDshSelection(services.defaultModel);
  const preferences = scope
    ? await readPreferencesStrict(workspacePath)
    : { version: 1, scopes: {}, invalidScopes: [], rawScopes: {} };
  const invalidPreference = Boolean(scope && preferences.invalidScopes.includes(scope));
  const saved = scope ? preferences.scopes[scope] || null : null;
  const catalog = await loadModelCatalog({
    llm: services.llm,
    modelController: services.modelController,
    defaultSelection: dshRead.ok ? dshRead.selection : null,
  });
  const resolved = resolveEffective({
    dsh: dshRead.ok ? dshRead.selection : null,
    catalog,
    saved,
    request: saved ? { mode: 'saved' } : { mode: 'inherit' },
  });
  let effective;
  if (invalidPreference) {
    effective = {
      status: 'unavailable',
      source: 'saved',
      provider: null,
      providerName: null,
      model: null,
      modelName: null,
      reasoningEffort: null,
      reasoningEffortName: null,
      reasoningEffortSource: 'unknown',
      issue: 'model-preference-invalid',
    };
  } else if (resolved.ok) {
    effective = resolved.effective;
  } else if (saved) {
    effective = unavailableEffective({ saved, catalog, error: resolved.error });
  } else {
    effective = {
      status: 'unavailable',
      source: 'dsh',
      provider: null,
      providerName: null,
      model: null,
      modelName: null,
      reasoningEffort: null,
      reasoningEffortName: null,
      reasoningEffortSource: 'unknown',
      issue: dshRead.ok ? resolved.error : dshRead.error,
    };
  }
  return {
    catalog: {
      available: catalog.available === true,
      providers: catalog.providers || [],
      failures: catalog.failures || [],
      routableProviders: catalog.routableProviders || [],
      default: catalog.default ?? null,
      fetchedAt: catalog.fetchedAt,
      ...(catalog.source ? { source: catalog.source } : {}),
    },
    dsh: {
      available: dshRead.ok,
      selection: dshRead.ok ? dshRead.selection : null,
      ...(dshRead.ok ? {} : { issue: dshRead.error }),
    },
    scopeKind: scope === FRAGMENTS_SCOPE ? 'fragments' : 'project',
    preference: saved ? {
      provider: saved.provider,
      model: saved.model,
      reasoningEffort: saved.reasoningEffort ?? null,
      updatedAt: saved.updatedAt,
    } : null,
    preferenceError: invalidPreference ? 'model-preference-invalid' : null,
    effective,
  };
}

async function resolveSettingsScope({ workspacePath, projectName, projectPath }) {
  if (!projectName && !projectPath) return { ok: true, scope: FRAGMENTS_SCOPE };
  try {
    const { projects } = await loadProjects(workspacePath);
    const project = await resolveProjectTarget(projects, {
      project: projectName, projectName, projectPath,
    });
    if (!project) {
      return {
        ok: false,
        status: 404,
        error: 'project-not-found',
        message: projectPath ? 'Папка проекта не найдена.' : 'Проект не найден в projects.md.',
      };
    }
    const scope = projectScopeKey(project.realPath);
    if (!scope) {
      return {
        ok: false,
        status: 500,
        error: 'model-preferences-unavailable',
        message: 'Не удалось определить область настроек модели.',
      };
    }
    return { ok: true, scope };
  } catch {
    return {
      ok: false,
      status: 500,
      error: 'projects-unavailable',
      message: 'Не удалось прочитать список проектов Code Mentor.',
    };
  }
}

/**
 * Host half of Code Mentor: one read-only summary route.
 * The route is registered only while DSH has a web server.
 */
export function apply(ctx, config = {}) {
  const configured = typeof config.workspacePath === 'string' ? config.workspacePath.trim() : '';
  const workspacePath = configured || DEFAULT_WORKSPACE_PATH;
  const retryDelaysMs = Array.isArray(config.retryDelaysMs)
    && config.retryDelaysMs.length > 0
    && config.retryDelaysMs.every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0)
    ? config.retryDelaysMs
    : MODEL_RETRY_DELAYS_MS;

  ctx.inject(['webServer'], sctx => {
    const webServer = sctx.get('webServer');
    if (!webServer) return;
    sctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/api/code-mentor/summary',
      auth: 'required',
      handler: async (request, response) => {
        if (request.method !== 'GET') {
          response.writeHead(405, {
            allow: 'GET',
            'content-type': 'application/json; charset=utf-8',
          });
          response.end(JSON.stringify({ error: 'method-not-allowed' }));
          return;
        }
        try {
          const url = new URL(request.url ?? '/', 'http://localhost');
          const project = (url.searchParams.get('project') ?? '').trim();
          const auditQuality = {};
          let hasQualityFilter = false;
          const qualityProject = url.searchParams.get('aqProject');
          if (qualityProject !== null) {
            auditQuality.project = qualityProject === 'all' ? '' : qualityProject;
            hasQualityFilter = true;
          }
          for (const [param, key] of [
            ['aqExecutor', 'executor'],
            ['aqChannel', 'channel'],
            ['aqModel', 'model'],
            ['aqSource', 'source'],
          ]) {
            const value = url.searchParams.get(param);
            if (value === null) continue;
            auditQuality[key] = value;
            hasQualityFilter = true;
          }
          const summary = await loadSummary({
            workspacePath,
            project: project || undefined,
            ...(hasQualityFilter ? { auditQuality } : {}),
          });
          sendJson(response, 200, { ...summary, workspacePath });
        } catch (error) {
          if (rejectHistoryError(response, error)) return;
          sendJson(response, 500, {
            error: 'summary-unavailable',
            message: 'Не удалось прочитать данные Code Mentor.',
          });
        }
      },
    }), 'code-mentor: summary route');

    sctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/api/code-mentor/model-settings',
      auth: 'required',
      handler: async (request, response) => {
        if (request.method !== 'GET' && request.method !== 'POST') {
          response.writeHead(405, {
            allow: 'GET, POST',
            'content-type': 'application/json; charset=utf-8',
          });
          response.end(JSON.stringify({ error: 'method-not-allowed' }));
          return;
        }
        const locale = detectLocale(request.headers?.['accept-language']);
        let projectName = '';
        let projectPath = '';
        let body;
        if (request.method === 'POST') {
          if (!isJsonContentType(request.headers && request.headers['content-type'])) {
            sendJson(response, 415, {
              error: 'unsupported-media-type',
              message: 'Ожидается JSON-запрос.',
            });
            return;
          }
          try {
            body = await readJsonBody(request);
          } catch (error) {
            if (error instanceof BodyTooLargeError) {
              sendJson(response, 413, {
                error: 'body-too-large',
                message: pickLocale(locale, 'Слишком большой запрос.', 'The request is too large.', '请求过大。'),
              });
            } else {
              sendJson(response, 400, {
                error: 'invalid-json',
                message: 'Не удалось прочитать запрос.',
              });
            }
            return;
          }
          if (body && typeof body === 'object' && !Array.isArray(body)) {
            projectName = typeof body.projectName === 'string' ? body.projectName.trim()
              : typeof body.project === 'string' ? body.project.trim() : '';
            projectPath = typeof body.projectPath === 'string' ? body.projectPath.trim() : '';
          } else {
            body = undefined;
          }
        } else {
          const url = new URL(request.url ?? '/', 'http://localhost');
          projectName = (url.searchParams.get('project') ?? '').trim();
          projectPath = (url.searchParams.get('projectPath') ?? '').trim();
        }
        const scopeResult = await resolveSettingsScope({ workspacePath, projectName, projectPath });
        if (!scopeResult.ok) {
          sendJson(response, scopeResult.status, {
            error: scopeResult.error,
            message: scopeResult.message,
          });
          return;
        }
        const scope = scopeResult.scope;
        const readPayload = async () => {
          try {
            return { ok: true, payload: await buildModelSettingsPayload({ sctx, workspacePath, scope }) };
          } catch {
            return { ok: false };
          }
        };
        if (request.method === 'GET') {
          const read = await readPayload();
          if (!read.ok) {
            sendJson(response, 500, {
              error: 'model-settings-unavailable',
              message: pickLocale(
                locale,
                'Не удалось прочитать настройки модели.',
                'Could not read model settings.',
                '无法读取模型设置。',
              ),
            });
            return;
          }
          sendJson(response, 200, read.payload);
          return;
        }
        const action = body && typeof body.action === 'string' ? body.action.trim() : 'save';
        if (action === 'clear') {
          try {
            await clearScopePreference(workspacePath, scope);
          } catch {
            sendJson(response, 500, {
              error: 'model-preferences-unavailable',
              message: localizedModelError('model-preferences-unavailable', locale),
            });
            return;
          }
          const read = await readPayload();
          if (!read.ok) {
            sendJson(response, 500, {
              error: 'model-settings-unavailable',
              message: pickLocale(
                locale,
                'Не удалось прочитать настройки модели.',
                'Could not read model settings.',
                '无法读取模型设置。',
              ),
            });
            return;
          }
          sendJson(response, 200, { ...read.payload, cleared: true });
          return;
        }
        if (action !== 'save') {
          sendJson(response, 400, {
            error: 'invalid-model-settings',
            message: localizedModelError('invalid-model-settings', locale),
          });
          return;
        }
        const validatedSelection = validateModelSelection(body && body.selection);
        if (!validatedSelection.ok || validatedSelection.selection.mode !== 'once') {
          sendJson(response, 400, {
            error: 'invalid-model-selection',
            message: localizedModelError('invalid-model-selection', locale),
          });
          return;
        }
        const candidate = validatedSelection.selection;
        const checked = await resolveModelForScope({
          sctx,
          workspacePath,
          scope,
          request: candidate,
        });
        if (!checked.ok) {
          sendJson(response, checked.status || 409, {
            error: checked.error || 'invalid-model-selection',
            message: localizedModelError(checked.error || 'invalid-model-selection', locale),
          });
          return;
        }
        try {
          await saveScopePreference(workspacePath, scope, {
            provider: candidate.provider,
            model: candidate.model,
            ...(candidate.reasoningEffort === null ? {} : { reasoningEffort: candidate.reasoningEffort }),
          });
        } catch {
          sendJson(response, 500, {
            error: 'model-preferences-unavailable',
            message: localizedModelError('model-preferences-unavailable', locale),
          });
          return;
        }
        const read = await readPayload();
        if (!read.ok) {
          sendJson(response, 500, {
            error: 'model-settings-unavailable',
            message: pickLocale(
              locale,
              'Не удалось прочитать настройки модели.',
              'Could not read model settings.',
              '无法读取模型设置。',
            ),
          });
          return;
        }
        sendJson(response, 200, read.payload);
      },
    }), 'code-mentor: model settings route');

    sctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/api/code-mentor/ai',
      auth: 'required',
      handler: async (request, response) => {
        if (request.method !== 'POST') {
          response.writeHead(405, {
            allow: 'POST',
            'content-type': 'application/json; charset=utf-8',
          });
          response.end(JSON.stringify({ error: 'method-not-allowed' }));
          return;
        }
        if (!isJsonContentType(request.headers && request.headers['content-type'])) {
          sendJson(response, 415, {
            error: 'unsupported-media-type',
            message: 'Ожидается JSON-запрос.',
          });
          return;
        }
        const controller = new AbortController();
        const onClose = () => {
          if (!response.writableEnded) controller.abort();
        };
        if (typeof response.on === 'function') response.on('close', onClose);
        let body;
        try {
          body = await readJsonBody(request);
        } catch (error) {
          if (error instanceof BodyTooLargeError) {
            sendJson(response, 413, {
              error: 'body-too-large',
              message: 'Слишком большой запрос. Уменьши фрагмент кода.',
            });
          } else {
            sendJson(response, 400, {
              error: 'invalid-json',
              message: 'Не удалось прочитать запрос.',
            });
          }
          return;
        }
        const locale = detectLocale(request.headers?.['accept-language']);
        const validated = validateAiRequest(body, locale);
        if (!validated.ok) {
          sendJson(response, validated.status, {
            error: validated.error,
            message: validated.message,
          });
          return;
        }
        if (controller.signal.aborted) return;

        const model = await resolveModelForScope({
          sctx,
          workspacePath,
          scope: FRAGMENTS_SCOPE,
          request: body && Object.prototype.hasOwnProperty.call(body, 'modelSelection')
            ? body.modelSelection
            : { mode: 'inherit' },
        });
        if (!model.ok) {
          sendJson(response, model.status, {
            error: model.error,
            message: localizedModelError(model.error, locale),
            ...(model.effective ? { effectiveModel: model.effective } : {}),
          });
          return;
        }
        if (controller.signal.aborted) return;
        const llm = model.llm;
        const selection = model.selection;
        const contextWindow = model.contextWindow;

        response.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-store',
          'connection': 'keep-alive',
          'x-accel-buffering': 'no',
        });
        writeEvent(response, { type: 'start', model: model.effective });

        let failure = null;
        let failureCode = '';
        let failureStatus;
        let hasText = false;
        try {
          const messages = [{
            role: 'user',
            content: [{ type: 'text', text: buildUserMessage(validated, locale) }],
          }];
          const options = {
            provider: selection.provider,
            model: selection.model,
            ...(selection.reasoningEffort ? { reasoningEffort: selection.reasoningEffort } : {}),
            system: buildSystemPrompt(validated.action, validated.language, locale),
            messages,
            signal: controller.signal,
          };
          let sawFinish = false;
          for await (const chunk of llm.stream(options)) {
            if (controller.signal.aborted) break;
            if (!chunk || typeof chunk !== 'object') continue;
            if (chunk.type === 'text-delta' && typeof chunk.text === 'string' && chunk.text) {
              if (/\S/.test(chunk.text)) hasText = true;
              writeEvent(response, { type: 'delta', text: chunk.text });
            } else if (chunk.type === 'finish') {
              sawFinish = true;
              const reason = chunk.reason || {};
              if (reason.kind === 'max-tokens') {
                failureCode = 'MAX_TOKENS';
                failure = pickLocale(
                  locale,
                  'Модель достигла лимита длины ответа. Код может быть обрезан — уменьши фрагмент или повтори.',
                  'The response reached the token limit. The code may be truncated — reduce the snippet or retry.',
                  '模型达到了回答长度上限。代码可能被截断——请减少片段或重试。',
                );
              } else if (reason.kind === 'error') {
                const info = aiErrorInfo(reason.failure);
                failureCode = info.code;
                failureStatus = info.status;
                failure = friendlyAiError(reason.failure, locale);
              } else if (reason.kind === 'aborted') {
                failureCode = 'ABORTED';
                failure = pickLocale(
                  locale,
                  'Генерация была остановлена до завершения ответа. Повтори запрос.',
                  'Generation stopped before completion. Retry the request.',
                  '生成在回答完成前被停止。请重试请求。',
                );
              } else if (reason.kind !== 'stop') {
                failureCode = 'UNEXPECTED_FINISH';
                failure = pickLocale(
                  locale,
                  'Модель завершила ответ необычным способом. Попробуй ещё раз.',
                  'The response ended unexpectedly. Retry the request.',
                  '模型以异常方式结束了回答。请再试一次。',
                );
              }
            }
          }
          if (!failure && !sawFinish) {
            failureCode = 'NO_FINISH';
            failure = pickLocale(
              locale,
              'Модель не подтвердила завершение ответа. Повтори запрос.',
              'The model did not confirm completion. Retry the request.',
              '模型没有确认回答已完成。请重试请求。',
            );
          }
          if (!failure && sawFinish && !hasText) {
            failureCode = 'EMPTY_RESPONSE';
            failure = friendlyAiError({ code: 'EMPTY_RESPONSE' }, locale);
          }
          if (failure && !controller.signal.aborted) {
            await appendAiErrorLog(workspacePath, {
              route: 'ai',
              stage: validated.action,
              code: failureCode || 'UNKNOWN',
              ...(typeof failureStatus === 'number' ? { status: failureStatus } : {}),
              provider: selection.provider,
              model: selection.model,
              reasoningEffort: model.effective.reasoningEffort ?? null,
              ...(contextWindow ? { contextWindow } : {}),
              attempt: 1,
              maxAttempts: 1,
            });
            writeEvent(response, { type: 'error', message: failure, model: model.effective });
          } else if (!controller.signal.aborted) {
            writeEvent(response, { type: 'done', model: model.effective });
          }
        } catch (error) {
          if (!controller.signal.aborted) {
            const info = aiErrorInfo(error);
            await appendAiErrorLog(workspacePath, {
              route: 'ai',
              stage: validated.action,
              code: info.code || 'UNKNOWN',
              ...(typeof info.status === 'number' ? { status: info.status } : {}),
              provider: selection.provider,
              model: selection.model,
              reasoningEffort: model.effective.reasoningEffort ?? null,
              ...(contextWindow ? { contextWindow } : {}),
              attempt: 1,
              maxAttempts: 1,
            });
            writeEvent(response, { type: 'error', message: friendlyAiError(error, locale), model: model.effective });
          }
        } finally {
          if (typeof response.off === 'function') response.off('close', onClose);
          if (!response.writableEnded && !response.destroyed) response.end();
        }
      },
    }), 'code-mentor: ai route');

    sctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/api/code-mentor/projects',
      auth: 'required',
      handler: async (request, response) => {
        if (rejectNonMethod(request, response, 'GET')) return;
        try {
          const { projects } = await loadProjects(workspacePath);
          const model = resolveModelTools(sctx);
          const contextWindow = model.ok ? await resolveContextWindow(model.llm, model.selection) : undefined;
          sendJson(response, 200, {
            projects: projects.map(({ name, description, exists, path: projectPath }) => ({
              name, description, exists, path: projectPath,
            })),
            limits: computeAuditLimits(contextWindow),
            aiAvailable: model.ok,
          });
        } catch {
          sendJson(response, 500, {
            error: 'projects-unavailable',
            message: 'Не удалось прочитать список проектов Code Mentor.',
          });
        }
      },
    }), 'code-mentor: projects route');

    sctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/api/code-mentor/project-files',
      auth: 'required',
      handler: async (request, response) => {
        if (rejectNonMethod(request, response, 'GET')) return;
        try {
          const url = new URL(request.url ?? '/', 'http://localhost');
          const projectName = (url.searchParams.get('project') ?? '').trim();
          const projectPath = (url.searchParams.get('projectPath') ?? '').trim();
          const { projects } = await loadProjects(workspacePath);
          const project = await resolveProjectTarget(projects, {
            project: projectName, projectName, projectPath,
          });
          if (!project) {
            sendJson(response, 404, {
              error: 'project-not-found',
              message: projectPath ? 'Папка проекта не найдена.' : 'Проект не найден в projects.md.',
            });
            return;
          }
          const scan = await scanProject(project.realPath, { withContent: true });
          const scope = projectScopeKey(project.realPath);
          const locale = detectLocale(request.headers?.['accept-language']);
          const rawSelection = url.searchParams.get('modelSelection');
          let requestSelection;
          if (rawSelection !== null) {
            try {
              requestSelection = JSON.parse(rawSelection);
            } catch {
              sendJson(response, 400, {
                error: 'invalid-model-selection',
                message: localizedModelError('invalid-model-selection', locale),
              });
              return;
            }
          } else {
            let saved = null;
            try {
              const preferences = scope
                ? await readPreferencesStrict(workspacePath)
                : { version: 1, scopes: {}, invalidScopes: [] };
              if (scope && preferences.invalidScopes.includes(scope)) {
                sendJson(response, 409, {
                  error: 'model-preference-invalid',
                  message: localizedModelError('model-preference-invalid', locale),
                });
                return;
              }
              saved = scope ? preferences.scopes[scope] || null : null;
            } catch {
              sendJson(response, 503, {
                error: 'model-preferences-unavailable',
                message: localizedModelError('model-preferences-unavailable', locale),
              });
              return;
            }
            requestSelection = saved ? { mode: 'saved' } : { mode: 'inherit' };
          }
          const checkedSelection = validateModelSelection(requestSelection);
          if (!checkedSelection.ok) {
            sendJson(response, 400, {
              error: 'invalid-model-selection',
              message: localizedModelError('invalid-model-selection', locale),
            });
            return;
          }
          const model = await resolveModelForScope({
            sctx,
            workspacePath,
            scope,
            request: checkedSelection.selection,
          });
          if (!model.ok) {
            sendJson(response, model.status || 409, {
              error: model.error,
              message: localizedModelError(model.error, locale),
              ...(model.effective ? { effectiveModel: model.effective } : {}),
            });
            return;
          }
          const contextWindow = model.contextWindow;
          const limits = computeAuditLimits(contextWindow);
          let coverageMap = {};
          let coverageUnavailable = false;
          let coverageRecovered = false;
          let coverageCorrupt = false;
          let coverageReason = '';
          try {
            const status = await getProjectCoverageStatus(workspacePath, project.realPath);
            coverageMap = status.files;
            if (status.unavailable || status.trusted === false) coverageUnavailable = true;
            if (status.recovered) coverageRecovered = true;
            if (status.corrupt) coverageCorrupt = true;
            if (status.reason) coverageReason = status.reason;
          } catch {
            coverageUnavailable = true;
            coverageReason = 'coverage-failed';
          }
          const files = scan.files.map(file => ({
            ...publicFile(file),
            chars: auditFileChars(file, limits.batchChars),
            ...(coverageUnavailable ? {} : classifyFileCoverage(file, coverageMap[file.path]?.audits)),
          }));
          sendJson(response, 200, {
            project: project.name,
            files,
            ...(coverageUnavailable ? {} : { coverage: summarizeCoverage(files) }),
            ...(coverageUnavailable ? { coverageUnavailable: true } : {}),
            ...(coverageRecovered ? { coverageRecovered: true } : {}),
            ...(coverageCorrupt ? { coverageCorrupt: true } : {}),
            ...(coverageReason ? { coverageReason } : {}),
            totalChars: scan.totalChars,
            truncated: scan.truncated,
            skippedLarge: scan.skippedLarge,
            skippedUnreadable: scan.skippedUnreadable,
            skippedUnreadableFiles: scan.skippedUnreadableFiles,
            skippedBinary: scan.skippedBinary,
            skippedEmpty: scan.skippedEmpty,
            skippedDirs: scan.skippedDirs,
            depthLimitDirs: scan.depthLimitDirs,
            readErrors: scan.readErrors,
            depthLimit: scan.depthLimit,
            fileLimit: scan.fileLimit,
            charLimit: scan.charLimit,
            limits,
            model: model.effective,
          });
        } catch {
          sendJson(response, 500, {
            error: 'project-files-unavailable',
            message: 'Не удалось прочитать файлы проекта.',
          });
        }
      },
    }), 'code-mentor: project files route');

    sctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/api/code-mentor/audit',
      auth: 'required',
      handler: async (request, response) => {
        if (rejectNonMethod(request, response, 'POST')) return;
        if (!isJsonContentType(request.headers && request.headers['content-type'])) {
          sendJson(response, 415, {
            error: 'unsupported-media-type',
            message: 'Ожидается JSON-запрос.',
          });
          return;
        }
        let body;
        try {
          body = await readJsonBody(request);
        } catch (error) {
          if (error instanceof BodyTooLargeError) {
            sendJson(response, 413, {
              error: 'body-too-large',
              message: 'Слишком большой запрос: выбери меньше файлов.',
            });
          } else {
            sendJson(response, 400, {
              error: 'invalid-json',
              message: 'Не удалось прочитать запрос.',
            });
          }
          return;
        }
        const locale = detectLocale(request.headers?.['accept-language']);
        const validated = validateAuditRequest(body, locale);
        if (!validated.ok) {
          sendJson(response, validated.status, {
            error: validated.error,
            message: validated.message,
          });
          return;
        }
        const modelSelectionRequest = body && Object.prototype.hasOwnProperty.call(body, 'modelSelection')
          ? body.modelSelection
          : { mode: 'inherit' };
        const checkedModelSelection = validateModelSelection(modelSelectionRequest);
        if (!checkedModelSelection.ok) {
          sendJson(response, 400, {
            error: 'invalid-model-selection',
            message: localizedModelError('invalid-model-selection', locale),
          });
          return;
        }
        // Follow the connection before the first long operation, so a browser
        // that left during scanning or model lookup cannot start a model call.
        const connection = createResponseGuard(response);
        const respondJson = (status, payload) => {
          if (!connection.isGone()) sendJson(response, status, payload);
          connection.dispose();
        };
        if (connection.isGone()) {
          connection.dispose();
          return;
        }

        let project;
        let scan;
        let selectedFiles;
        try {
          const { projects } = await loadProjects(workspacePath);
          if (connection.isGone()) {
            connection.dispose();
            return;
          }
          project = await resolveProjectTarget(projects, {
            project: validated.project,
            projectName: validated.project,
            projectPath: validated.projectPath,
          });
          if (connection.isGone()) {
            connection.dispose();
            return;
          }
          if (!project) {
            respondJson(404, {
              error: 'project-not-found',
              message: validated.projectPath
                ? pickLocale(locale, 'Папка проекта не найдена.', 'Project folder not found.', '未找到项目文件夹。')
                : pickLocale(locale, 'Проект не найден в projects.md.', 'Project not found in projects.md.', '在 projects.md 中未找到项目。'),
            });
            return;
          }
          scan = await scanProject(project.realPath, { withContent: true });
          if (connection.isGone()) {
            connection.dispose();
            return;
          }
          const byPath = new Map(scan.files.map(file => [file.path, file]));
          selectedFiles = [];
          for (const relative of validated.files) {
            const file = byPath.get(relative);
            if (!file) {
              respondJson(400, {
                error: 'file-not-found',
                message: pickLocale(
                  locale,
                  `Файл «${relative}» не найден среди исходных файлов проекта. Обнови список файлов.`,
                  `File "${relative}" was not found among the project source files. Refresh the file list.`,
                  `在项目源文件中未找到文件「${relative}」。请刷新文件列表。`,
                ),
              });
              return;
            }
            selectedFiles.push(file);
          }
        } catch {
          respondJson(500, {
            error: 'project-files-unavailable',
            message: 'Не удалось прочитать файлы проекта.',
          });
          return;
        }

        const model = await resolveModelForScope({
          sctx,
          workspacePath,
          scope: projectScopeKey(project.realPath),
          request: modelSelectionRequest,
        });
        if (connection.isGone()) {
          connection.dispose();
          return;
        }
        if (!model.ok) {
          respondJson(model.status, {
            error: model.error,
            message: localizedModelError(model.error, locale),
            ...(model.effective ? { effectiveModel: model.effective } : {}),
          });
          return;
        }
        // Freeze the launch identity together with the model choice, before
        // any model call or any later selection change can affect the audit.
        const launchProvenance = buildLaunchProvenance(model.selection, PLUGIN_VERSION, model.effective);
        const contextWindow = model.contextWindow;
        if (connection.isGone()) {
          connection.dispose();
          return;
        }
        const limits = computeAuditLimits(contextWindow);
        if (!limits.supported) {
          respondJson(422, {
            error: 'context-too-small',
            message: pickLocale(
              locale,
              `Окно выбранной модели (${limits.contextWindow} токенов) слишком маленькое для полного аудита. Нужно не меньше ${MIN_AUDIT_CONTEXT_WINDOW} токенов.`,
              `The selected model context window (${limits.contextWindow} tokens) is too small for a full audit. At least ${MIN_AUDIT_CONTEXT_WINDOW} tokens are required.`,
              `所选模型的上下文窗口（${limits.contextWindow} token）太小，无法进行完整审计。至少需要 ${MIN_AUDIT_CONTEXT_WINDOW} 个 token。`,
            ),
          });
          return;
        }
        const selectedChars = selectedFiles.reduce(
          (sum, file) => sum + auditFileChars(file, limits.batchChars), 0,
        );
        if (selectedChars > limits.maxTotalChars) {
          respondJson(413, {
            error: 'audit-too-large',
            message: pickLocale(
              locale,
              `Выбранные файлы занимают ${selectedChars} символов с учётом разметки, а лимит для этой модели — ${limits.maxTotalChars} (до ${limits.maxBatches} пакетов). Сними часть файлов и повтори.`,
              `The selected files take ${selectedChars} characters with markup, while the limit for this model is ${limits.maxTotalChars} (up to ${limits.maxBatches} batches). Deselect some files and retry.`,
              `所选文件连同标记共占 ${selectedChars} 个字符，而此模型的限制为 ${limits.maxTotalChars}（最多 ${limits.maxBatches} 批）。请取消部分文件后重试。`,
            ),
          });
          return;
        }
        const batches = packAuditFiles(selectedFiles, limits.batchChars);
        if (batches.length === 0) {
          respondJson(400, {
            error: 'no-content',
            message: pickLocale(locale, 'В выбранных файлах нет текста для аудита.', 'The selected files contain no text for the audit.', '所选文件中没有可供审计的文本。'),
          });
          return;
        }
        if (batches.length > limits.maxBatches) {
          respondJson(413, {
            error: 'audit-too-many-batches',
            message: pickLocale(
              locale,
              `Выбранные файлы требуют ${batches.length} пакетов, а для этой модели доступно ${limits.maxBatches}. Сними часть файлов и повтори.`,
              `The selected files require ${batches.length} batches, but only ${limits.maxBatches} are available for this model. Deselect some files and retry.`,
              `所选文件需要 ${batches.length} 个批次，而此模型仅支持 ${limits.maxBatches} 个。请取消部分文件后重试。`,
            ),
          });
          return;
        }

        const coverage = coverageFromBatches(batches);
        const totalProjectFiles = scan.files.length;
        const focus = validated.question;
        const projectName = redactSensitiveText(project.name);
        const auditTs = new Date().toISOString();
        const selectedSnapshot = snapshotFromInput({
          projectName,
          projectPath: redactSensitiveText(project.realPath),
          generatedAt: auditTs,
          coverage,
          files: selectedFiles.map(file => ({ path: file.path, hash: file.hash })),
        });
        const publicScan = {
          totalChars: scan.totalChars,
          truncated: scan.truncated,
          skippedLarge: scan.skippedLarge,
          skippedUnreadable: scan.skippedUnreadable,
          skippedUnreadableFiles: scan.skippedUnreadableFiles,
          skippedBinary: scan.skippedBinary,
          skippedEmpty: scan.skippedEmpty,
          skippedDirs: scan.skippedDirs,
          depthLimitDirs: scan.depthLimitDirs,
          readErrors: scan.readErrors,
          depthLimit: scan.depthLimit,
          fileLimit: scan.fileLimit,
          charLimit: scan.charLimit,
          totalFiles: scan.files.length,
        };
        const finishWithReport = async (reportText, evidence = null) => {
          if (connection.isGone()) return;
          let saved = null;
          let saveError = '';
          let coverageError = '';
          let dashboard = null;
          try {
            saved = await saveAuditReport(workspacePath, {
              locale,
              projectName,
              projectPath: project.realPath,
              focus,
              files: selectedFiles.map(file => ({ path: file.path, hash: file.hash })),
              coverage,
              report: reportText,
              generatedAt: auditTs,
              provenance: launchProvenance,
              ...(evidence ? { evidence } : {}),
            });
            // Saving is committed: finish the derived map and HTML even if the
            // client has disconnected meanwhile.
            dashboard = await rebuildDashboard(workspacePath);
            try {
              const coverage = saved.documentReady && await recordAuditCoverage(workspacePath, {
                projectPath: project.realPath,
                reportPath: saved.reportPath,
                reportId: saved.reportId,
                auditedAt: saved.ts,
                files: selectedFiles.map(file => ({ path: file.path, hash: file.hash })),
              });
              if (coverage?.pending) saved.documentReady = false;
            } catch (error) {
              if (error.code === 'coverage-identity-mismatch') saved.documentReady = false;
              else {
                coverageError = pickLocale(
                  locale,
                  'Отчёт сохранён, но не удалось обновить карту проверенных файлов.',
                  'The report was saved, but the checked-file map could not be updated.',
                  '报告已保存，但无法更新已检查文件地图。',
                );
              }
            }
          } catch {
            saveError = pickLocale(
              locale,
              'Отчёт готов, но не удалось сохранить его в историю Code Mentor.',
              'The report is ready, but it could not be saved to Code Mentor history.',
              '报告已生成，但无法保存到 Code Mentor 历史记录。',
            );
          }
          if (connection.isGone()) return;
          const snapshot = saved?.snapshot || selectedSnapshot;
          const finalEvidence = saved?.snapshot?.evidence || evidence;
          const warnings = [];
          if (saveError) warnings.push('saveError');
          if (saved?.warning) warnings.push(saved.warning);
          if (coverageError) warnings.push('coverageError');
          if (dashboard && !dashboard.ok) warnings.push('dashboardError');
          if (saved?.documentReady === false) warnings.push('document-pending');
          writeEvent(response, {
            type: 'done',
            model: model.effective,
            ...(saved ? { saved } : {}),
            ...(saveError ? { saveError } : {}),
            ...(coverageError ? { coverageError } : {}),
            ...(dashboard && !dashboard.ok ? { dashboard } : {}),
            snapshot,
            scan: publicScan,
            warnings,
            reportPath: saved?.reportPath || null,
            reportId: saved?.reportId || null,
            generatedAt: auditTs,
            documentReady: saved ? saved.documentReady !== false : false,
            ...(finalEvidence ? { evidence: finalEvidence, finalReport: reportText } : {}),
          });
        };

        if (connection.isGone()) {
          connection.dispose();
          return;
        }
        response.writeHead(200, SSE_HEADERS);

        const callModel = async (system, userText, onDelta, meta = {}) => {
          const fit = promptFits(system, userText, contextWindow);
          if (!fit.fits) {
            throw new AuditError(pickLocale(
              locale,
              `Собранный запрос к модели (${fit.chars} символов) не помещается в доступный объём окна выбранной модели (${fit.budget} символов с запасом на ответ). Выбери меньше файлов и повтори аудит.`,
              `The assembled model request (${fit.chars} characters) does not fit into the selected model window (${fit.budget} characters including the answer reserve). Choose fewer files and retry the audit.`,
              `组装好的模型请求（${fit.chars} 个字符）超出了所选模型窗口的可用空间（${fit.budget} 个字符，含回答预留）。请选择更少的文件并重试审计。`,
            ));
          }
          const maxAttempts = meta.retryable ? MAX_MODEL_ATTEMPTS : 1;
          const logFailure = (code, status, attempt) => appendAiErrorLog(workspacePath, {
              route: 'audit',
              stage: meta.stage || 'unknown',
              ...(Number.isInteger(meta.batchIndex) ? { batchIndex: meta.batchIndex } : {}),
              ...(Number.isInteger(meta.batchTotal) ? { batchTotal: meta.batchTotal } : {}),
              code: code || 'UNKNOWN',
              ...(typeof status === 'number' ? { status } : {}),
              provider: model.selection.provider,
              model: model.selection.model,
              reasoningEffort: model.effective.reasoningEffort ?? null,
              ...(contextWindow ? { contextWindow } : {}),
              attempt,
              maxAttempts,
            });
          const runAttempt = async () => {
            let text = '';
            let failure = null;
            let failureCode = '';
            let failureStatus;
            let sawFinish = false;
            let usage = null;
            const absorbUsage = value => {
              if (!value || typeof value !== 'object') return;
              const input = Number(value.inputTokens ?? value.promptTokens ?? value.input_tokens ?? value.prompt_tokens);
              const output = Number(value.outputTokens ?? value.completionTokens ?? value.output_tokens ?? value.completion_tokens);
              const total = Number(value.totalTokens ?? value.total_tokens);
              const inputOk = Number.isFinite(input);
              const outputOk = Number.isFinite(output);
              const totalOk = Number.isFinite(total);
              if (!inputOk && !outputOk && !totalOk) return;
              usage = {
                input: inputOk ? input : 0,
                output: outputOk ? output : 0,
                total: totalOk ? total : (inputOk || outputOk ? (inputOk ? input : 0) + (outputOk ? output : 0) : 0),
              };
            };
            const options = {
              provider: model.selection.provider,
              model: model.selection.model,
              ...(model.selection.reasoningEffort ? { reasoningEffort: model.selection.reasoningEffort } : {}),
              system,
              messages: [{ role: 'user', content: [{ type: 'text', text: userText }] }],
              signal: connection.signal,
            };
            if (connection.isGone()) return { text: '', failure: 'cancelled' };
            const sent = meta.stage === 'single' ? 1 : meta.stage === 'batch' ? meta.batchIndex : null;
            if (sent && !sentIds.has(sent)) {
              sentIds.add(sent);
              batchCounts.sentBatches++;
              batchCounts.sentSections += batches[sent - 1].sections.length;
            }
            for await (const chunk of model.llm.stream(options)) {
              if (connection.isGone()) break;
              if (!chunk || typeof chunk !== 'object') continue;
              absorbUsage(chunk.usage);
              absorbUsage(chunk.reason && chunk.reason.usage);
              if (chunk.type === 'usage') absorbUsage(chunk);
              if (chunk.type === 'text-delta' && typeof chunk.text === 'string' && chunk.text) {
                text += chunk.text;
                if (onDelta) onDelta(chunk.text);
              } else if (chunk.type === 'finish') {
                sawFinish = true;
                const reason = chunk.reason || {};
                if (reason.kind === 'stop') {
                  // Normal completion: the only successful reason.
                } else if (reason.kind === 'max-tokens') {
                  failureCode = 'MAX_TOKENS';
                  failure = pickLocale(
                    locale,
                    'Модель достигла лимита длины ответа. Выбери меньше файлов или повтори.',
                    'The response reached the token limit. Choose fewer files or retry.',
                    '模型达到了回答长度上限。请选择更少的文件或重试。',
                  );
                } else if (reason.kind === 'error') {
                const info = aiErrorInfo(reason.failure);
                failureCode = info.code;
                failureStatus = info.status;
                failure = friendlyAiError(reason.failure, locale);
                } else if (reason.kind === 'aborted') {
                  failureCode = 'ABORTED';
                  failure = pickLocale(
                    locale,
                    'Генерация была остановлена до завершения ответа. Повтори аудит.',
                    'Generation stopped before completion. Retry the audit.',
                    '生成在回答完成前被停止。请重试审计。',
                  );
                } else {
                  failureCode = 'UNEXPECTED_FINISH';
                  failure = pickLocale(
                    locale,
                    'Модель завершила ответ необычным способом. Попробуй ещё раз.',
                    'The response ended unexpectedly. Try again.',
                    '模型以异常方式结束了回答。请再试一次。',
                  );
                }
              }
            }
            if (!failure && !sawFinish && !connection.isGone()) {
              failureCode = 'NO_FINISH';
              failure = pickLocale(
                locale,
                'Модель не подтвердила завершение ответа. Повтори аудит.',
                'The model did not confirm completion. Retry the audit.',
                '模型没有确认回答已完成。请重试审计。',
              );
            }
            if (!failure && sawFinish && !connection.isGone() && !text.trim()) {
              failureCode = 'EMPTY_RESPONSE';
              failure = friendlyAiError({ code: 'EMPTY_RESPONSE' }, locale);
            }
            return {
              text, failure, failureCode, failureStatus, sawFinish,
              tokens: usage && Number.isFinite(usage.total) ? usage.total : null,
            };
          };
          let result;
          try {
            result = await runAttempt();
          } catch (error) {
            if (connection.isGone()) throw error;
            const info = aiErrorInfo(error);
            result = { text: '', failure: friendlyAiError(error, locale), failureCode: info.code, failureStatus: info.status };
          }
          if (result.failure && !connection.isGone()) {
            await logFailure(result.failureCode, result.failureStatus, meta.attempt || 1);
          }
          return result;
        };

        const verifyAndFinalize = async (sources) => {
          const allowReview = validated.verifySevere;
          const startedAt = Date.now();
          // One selection, one snapshot. No filesystem reads between calls.
          const snapshot = buildEvidenceSnapshot({
            files: selectedFiles,
            batches,
            projectName,
            projectPath: project.realPath,
            generatedAt: auditTs,
            pluginVersion: PLUGIN_VERSION,
            processedBatches: sources.map(source => source.batchIndex),
          });
          const prepared = prepareCandidates(sources, snapshot);
          const corruptSource = prepared.corruptSources?.[0];
          if (corruptSource) return { failedBatch: corruptSource.batchIndex };
          let candidates = planReviewCandidates(prepared);
          const verification = {
            mode: allowReview ? 'review' : 'programmatic',
            status: 'skipped',
            attempts: 0,
            groups: 0,
            processed: 0,
            remaining: 0,
            skippedReason: '',
            elapsedMs: 0,
            inputChars: 0,
            tokens: null,
          };
          const reviewable = candidates.filter(candidate => candidate.needsReview);
          if (prepared.present || allowReview) {
            writeEvent(response, { type: 'progress', phase: 'verify', stage: 'links', total: candidates.length });
          }
          if (!prepared.present) {
            verification.skippedReason = prepared.parseErrors.length > 0 ? 'extraction-error' : 'no-candidates';
          } else if (reviewable.length === 0) {
            verification.skippedReason = prepared.parseErrors.length > 0
              ? 'extraction-error'
              : 'no-valid-severe-candidates';
          } else if (!allowReview) {
            verification.skippedReason = 'not-enabled';
            verification.remaining = reviewable.length;
          } else {
            const groups = groupCandidatesForReview(candidates);
            verification.groups = groups.length;
            const attemptedIds = new Set();
            let reviewErrors = [];
            let failedGroups = 0;
            for (let groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
              const group = groups[groupIndex];
              const groupIds = new Set(group.map(candidate => candidate.id));
              if (connection.isGone()) {
                verification.skippedReason = 'stopped';
                break;
              }
              if (verification.attempts >= MAX_REVIEW_ATTEMPTS) {
                verification.skippedReason = 'attempt-limit';
                for (const candidate of candidates) {
                  if (groupIds.has(candidate.id) && candidate.needsReview) {
                    candidate.status = 'needs_check';
                    candidate.reason = 'review-limit';
                  }
                }
                continue;
              }
              let pack = null;
              let prompt = null;
              let fit = null;
              let sentGroup = [];
              for (const contextLimit of [50000, 20000, 8000, 0]) {
                pack = buildReviewContextPack(snapshot, group, contextLimit, locale);
                sentGroup = [];
                for (const candidate of group) {
                  const requiredRefs = [...(candidate.evidence || []), ...(candidate._contextRefs || [])];
                  const covered = requiredRefs.every(ref => pack.ranges.some(range => (
                    range.path === ref.path && ref.from >= range.from && ref.to <= range.to
                  )));
                  if (!covered) break;
                  sentGroup.push(candidate);
                }
                if (sentGroup.length === 0) {
                  fit = null;
                  continue;
                }
                prompt = buildReviewerPrompt({
                  projectName,
                  candidates: sentGroup,
                  contextText: pack.text,
                  locale,
                });
                fit = promptFits(prompt.system, prompt.user, contextWindow);
                if (fit.fits) break;
              }
              const sentIds = new Set(sentGroup.map(candidate => candidate.id));
              if (!fit || !fit.fits || sentGroup.length === 0) {
                if (!verification.skippedReason) verification.skippedReason = 'budget';
                for (const candidate of candidates) {
                  if (groupIds.has(candidate.id) && candidate.needsReview) {
                    candidate.status = 'needs_check';
                    candidate.reason = 'review-budget';
                  }
                }
                continue;
              }
              for (const candidate of candidates) {
                if (groupIds.has(candidate.id) && candidate.needsReview && !sentIds.has(candidate.id)) {
                  candidate.status = 'needs_check';
                  candidate.reason = 'review-budget';
                }
              }
              if (sentGroup.length < group.filter(candidate => candidate.needsReview).length
                && !verification.skippedReason) {
                verification.skippedReason = 'budget';
              }
              verification.attempts += 1;
              verification.inputChars += prompt.system.length + prompt.user.length;
              for (const id of sentIds) attemptedIds.add(id);
              writeEvent(response, {
                type: 'progress',
                phase: 'verify',
                stage: 'review',
                index: verification.attempts,
                total: MAX_REVIEW_ATTEMPTS,
                group: groupIndex + 1,
                groups: groups.length,
                candidates: sentGroup.length,
              });
              let result;
              try {
                result = await callModel(prompt.system, prompt.user, null, {
                  stage: 'review',
                  retryable: false,
                });
              } catch {
                result = {
                  text: '',
                  failure: pickLocale(
                    locale,
                    'Модель не ответила на перепроверку.',
                    'The model did not answer the re-verification request.',
                    '模型未回答复核请求。',
                  ),
                  failureCode: 'REVIEW_FAILED',
                };
              }
              if (connection.isGone()) {
                verification.skippedReason = 'stopped';
                break;
              }
              if (result && Number.isFinite(result.tokens)) {
                verification.tokens = (verification.tokens || 0) + result.tokens;
              }
              const parsedReview = parseReviewBlocks(result && result.text ? result.text : '');
              if (!result || result.failure || !parsedReview.present) {
                failedGroups += 1;
                verification.status = 'partial';
                verification.skippedReason = 'review-failed';
                for (const candidate of candidates) {
                  if (sentIds.has(candidate.id) && candidate.needsReview) {
                    candidate.status = 'needs_check';
                    candidate.reason = 'review-failed';
                  }
                }
                continue;
              }
              const applied = applyReviews(candidates, parsedReview, snapshot, {
                transmitted: pack.ranges,
                allowedIds: [...sentIds],
              });
              candidates = applied.candidates;
              reviewErrors = reviewErrors.concat(parsedReview.errors || [], applied.errors || []);
              let missingInGroup = 0;
              for (const candidate of candidates) {
                if (candidate.needsReview && groupIds.has(candidate.id) && candidate.reason === 'review-not-run') {
                  candidate.reason = 'review-missing';
                  missingInGroup += 1;
                }
              }
              if (missingInGroup > 0 || (parsedReview.errors && parsedReview.errors.length > 0)
                || (applied.errors && applied.errors.length > 0)) {
                verification.status = 'partial';
                if (!verification.skippedReason) verification.skippedReason = 'review-parse-partial';
              }
            }
            for (const candidate of candidates) {
              if (candidate.needsReview && !attemptedIds.has(candidate.id)
                && candidate.reason === 'review-not-run') {
                candidate.status = 'needs_check';
                candidate.reason = verification.skippedReason === 'attempt-limit'
                  ? 'review-limit'
                  : (verification.skippedReason === 'stopped' ? 'review-stopped' : 'review-not-attempted');
              }
            }
            const leftover = candidates.filter(candidate => candidate.needsReview
              && !['review-confirmed', 'review-refuted', 'review-needs-check', 'review-missing-context']
                .includes(candidate.reason));
            verification.remaining = leftover.length;
            verification.processed = Math.max(0, reviewable.length - leftover.length);
            if (verification.status !== 'partial') {
              if (verification.attempts === 0) {
                verification.status = 'skipped';
                if (!verification.skippedReason) verification.skippedReason = 'no-candidates';
              } else if (leftover.length > 0 || failedGroups > 0) {
                verification.status = 'partial';
              } else {
                verification.status = 'complete';
              }
            }
            verification.errors = reviewErrors.slice(0, 20);
          }
          verification.elapsedMs = Date.now() - startedAt;
          const items = candidates.map(publicEvidenceItem);
          const summary = summarizeEvidence({
            candidates,
            duplicateCount: prepared.duplicates,
            parseErrors: prepared.parseErrors,
            snapshot,
            verification,
            modelReportPresent: sources.length > 0,
            items,
          });
          summary.items = items;
          summary.verification = reviewAccounting(summary);
          summary.snapshot = snapshotForMarker(snapshot);
          summary.structuredStatus = prepared.structuredStatus;
          summary.emptyList = Boolean(prepared.emptyList);
          if (prepared.present || allowReview) {
            writeEvent(response, {
              type: 'progress',
              phase: 'verify',
              stage: 'done',
              attempts: verification.attempts,
              status: verification.status,
            });
          }
          const officialSection = formatEvidenceReport(summary, locale);
          // The official report is built only from server-accepted sections.
          // Free-form model prose is never appended as an official verdict or
          // finding section; if the model returned no structured hypotheses,
          // the evidence section already states that explicitly.
          return { reportText: redactSensitiveText(officialSection), evidence: summary };
        };

        const SECTION_COUNT = coverage.length;
        const sentIds = new Set();
        const batchCounts = {
          plannedBatches: batches.length,
          sentBatches: 0,
          receivedBatches: 0,
          parsedBatches: 0,
          usedBatches: 0,
          plannedSections: SECTION_COUNT,
          sentSections: 0,
          receivedSections: 0,
          parsedSections: 0,
          usedSections: 0,
        };
        const failedBatches = [];
        const classifyAnswer = (raw) => {
          const source = typeof raw === 'string' ? raw : '';
          const parsed = parseCandidateBlocks(source);
          if (!source.trim()) {
            return { kind: 'empty', errors: [], candidates: [] };
          }
          if (!parsed.present) {
            return { kind: 'missing', errors: parsed.errors || [], candidates: parsed.candidates || [] };
          }
          if (Array.isArray(parsed.errors) && parsed.errors.length > 0) {
            return { kind: 'corrupt', errors: parsed.errors, candidates: parsed.candidates || [] };
          }
          return {
            kind: 'valid',
            errors: [],
            candidates: parsed.candidates || [],
            emptyList: Boolean(parsed.emptyList),
          };
        };
        const answerKindText = locale === 'zh' ? {
          empty: '空响应',
          missing: '缺少必需的服务块',
          corrupt: '必需的服务块结构损坏',
          failure: '模型请求未执行',
        } : locale === 'en' ? {
          empty: 'empty response',
          missing: 'required block missing',
          corrupt: 'damaged structured response',
          failure: 'model request failed',
        } : {
          empty: 'пустой ответ',
          missing: 'отсутствует обязательный служебный блок',
          corrupt: 'повреждена структура обязательного служебного блока',
          failure: 'запрос к модели не выполнен',
        };
        const completedMemos = [];
        const failureReason = () => {
          const total = batches.length;
          const good = completedMemos.length;
          const list = failedBatches.map(({ index, kind, message }) => {
            const detail = message || answerKindText[kind];
            return pickLocale(locale, `пакет ${index} из ${total} — ${detail}`,
              `batch ${index} of ${total} — ${detail}`, `第 ${index} 批（共 ${total} 批）—— ${detail}`);
          }).join('; ');
          return pickLocale(locale,
            `Потерян обязательный структурированный ответ: ${list}. Итоговый отчёт не сформирован. Пригодных ответов: ${good} из ${total}.`,
            `Missing structured response: ${list}. No final report. Usable replies: ${good} of ${total}.`,
            `丢失了必需的结构化响应：${list}。未生成最终报告。可用回答：${good} / ${total}。`);
        };
        let partialSent = false;
        const sendPartial = (reason, memos, failedBatch = null, failures = null) => {
          if (connection.isGone() || partialSent) return;
          partialSent = true;
          const list = Array.isArray(memos) ? memos : [];
          const partialSnapshot = buildEvidenceSnapshot({ files: selectedFiles, batches, projectName, projectPath: project.realPath });
          const memoText = memo => {
            const prepared = prepareCandidates([{ text: memo.text, batchIndex: memo.index }], partialSnapshot);
            const count = prepared.candidates.length;
            const lines = [pickLocale(locale,
              'Краткая сводка пакета ' + memo.index + '. Получено гипотез: ' + count + '. Проверка не завершена.',
              'Batch ' + memo.index + ' summary. Findings: ' + count + '. Review incomplete.',
              '第 ' + memo.index + ' 批简要摘要。获得假设：' + count + ' 个。核查未完成。')];
            for (const candidate of prepared.candidates) {
              const item = publicEvidenceItem(candidate);
              if (!item.evidence.length || item.problems.length) continue;
              const refs = item.evidence.map(ref => ref.path + ':' + ref.from + '–' + ref.to);
              lines.push(pickLocale(locale, 'Гипотеза (', 'Finding (', '假设（') + refs.join(', ') + (locale === 'zh' ? '）：' : '): ') + item.claim.replace(/\s+/g, ' '));
            }
            return redactSensitiveText(lines.join('\n'));
          };
          const failureList = Array.isArray(failures) ? failures : [];
          const firstFailed = failedBatch || (failureList.length > 0 ? failureList[0].index : null);
          writeEvent(response, {
            type: 'partial',
            model: model.effective,
            reason,
            completedBatches: list.length,
            totalBatches: batches.length,
            failedBatch: firstFailed,
            failedBatches: failureList,
            receivedBatches: batchCounts.receivedBatches,
            parsedBatches: batchCounts.parsedBatches,
            usedBatches: batchCounts.usedBatches,
            receivedSections: batchCounts.receivedSections,
            parsedSections: batchCounts.parsedSections,
            usedSections: batchCounts.usedSections,
            counts: { ...batchCounts, completedBatches: list.length, totalBatches: batches.length },
            memos: list.map((memo, index) => ({
              index: memo.index || index + 1,
              total: batches.length,
              files: Array.isArray(memo.files)
                ? memo.files
                : (batches[index] ? batches[index].files : []),
              text: memoText(memo),
            })),
          });
        };
        const stopHeartbeat = startAuditHeartbeat(response, connection.signal);
        try {
          writeEvent(response, {
            type: 'progress',
            phase: 'preparing',
            model: model.effective,
            totalBatches: batches.length,
            total: batches.length,
            files: selectedFiles.map(file => file.path),
            chars: selectedChars,
            snapshot: selectedSnapshot,
            scan: publicScan,
          });

          const single = batches.length === 1;
          const system = single ? buildAuditSystemPrompt({ projectName, locale }) : buildBatchSystemPrompt(locale);
          let serial = false;
          const runBatch = async (batch, attempt = 1) => {
            if (connection.isGone()) return null;
            if (attempt === 1) writeEvent(response, single
              ? { type: 'progress', phase: 'report', total: 1, single: true }
              : { type: 'progress', phase: 'batch', index: batch.index, total: batches.length, files: batch.files });
            const userText = single
              ? buildSingleAuditUserMessage({ projectName, focus, coverage, totalProjectFiles, batch, scanStats: scan, locale })
              : buildBatchUserMessage({ projectName, focus, batch }, locale);
            try {
              return await callModel(system, userText, null, {
                stage: single ? 'single' : 'batch',
                batchIndex: batch.index,
                batchTotal: batches.length,
                retryable: !single,
                attempt,
              });
            } catch (error) {
              return { failure: error instanceof AuditError ? error.message : friendlyAiError(error, locale) };
            }
          };
          // Probe the provider once. Bound in-flight work and stop scheduling
          // after a terminal provider error. Commit each pair in source order.
          for (let i = 0; i < batches.length && !connection.isGone();) {
            const group = batches.slice(i, i + (i === 0 || serial || batches.length <= 3 ? 1 : 2));
            const replies = await Promise.all(group.map(batch => runBatch(batch)));
            if (connection.isGone()) return;
            // Wait for both first attempts before retrying. A permanent
            // failure in either prevents any further paid requests.
            let stop = replies.some(r => r.failure && (single || !isRetryableAiCode(r.failureCode)));
            for (const [j, batch] of group.entries()) {
              for (let attempt = 2; !stop && replies[j].failure && attempt <= MAX_MODEL_ATTEMPTS; attempt++) {
                serial = true;
                writeEvent(response, {
                  type: 'progress', phase: 'retry', index: batch.index, total: batches.length,
                  attempt, maxAttempts: MAX_MODEL_ATTEMPTS,
                });
                await sleep(retryDelaysMs[attempt - 2] ?? 3000, connection.signal);
                if (connection.isGone()) return;
                replies[j] = await runBatch(batch, attempt);
                if (connection.isGone()) return;
                if (replies[j].failure && !isRetryableAiCode(replies[j].failureCode)) stop = true;
              }
              const { text, failure } = replies[j];
              if (failure) {
                failedBatches.push({ index: batch.index, stage: 'batch', kind: 'failure', message: failure });
                stop = true;
                continue;
              }
              batchCounts.receivedBatches++;
              batchCounts.receivedSections += batch.sections.length;
              const { kind } = classifyAnswer(text);
              if (kind !== 'valid') {
                failedBatches.push({ index: batch.index, stage: 'batch', kind });
                continue;
              }
              batchCounts.parsedBatches++;
              batchCounts.usedBatches++;
              batchCounts.parsedSections += batch.sections.length;
              batchCounts.usedSections += batch.sections.length;
              completedMemos.push({ index: batch.index, files: batch.files, text });
            }
            if (stop) break;
            i += group.length;
          }
          if (connection.isGone()) return;
          if (failedBatches.length) {
            sendPartial(failureReason(), completedMemos, failedBatches[0].index, failedBatches);
            return;
          }
          // The server already deduplicates and verifies every batch. A second
          // model-generated copy cannot add evidence or veto valid originals.
          if (!single) writeEvent(response, { type: 'progress', phase: 'report', total: batches.length, single });
          const official = await verifyAndFinalize(completedMemos.map(({ index, text }) => ({ batchIndex: index, text })));
          if (official.failedBatch) {
            failedBatches.push({ index: official.failedBatch, stage: 'batch', kind: 'corrupt' });
            sendPartial(failureReason(), completedMemos, official.failedBatch, failedBatches);
          } else {
            await finishWithReport(official.reportText, official.evidence);
          }
        } catch (error) {
          if (!connection.isGone()) {
            const message = error instanceof AuditError ? error.message : friendlyAiError(error, locale);
            sendPartial(message, completedMemos);
          }
        } finally {
          stopHeartbeat();
          connection.dispose();
          if (!response.writableEnded && !response.destroyed) response.end();
        }
      },
    }), 'code-mentor: project audit route');

    sctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/api/code-mentor/audits',
      auth: 'required',
      handler: async (request, response) => {
        if (rejectNonMethod(request, response, 'GET')) return;
        try {
          const audits = await listAuditReports(workspacePath);
          const recovery = audits.recovery;
          sendJson(response, 200, { audits, ...(recovery ? { recovery } : {}) });
        } catch (error) {
          if (rejectHistoryError(response, error)) return;
          sendJson(response, 500, {
            error: 'audits-unavailable',
            message: 'Не удалось прочитать историю аудитов.',
          });
        }
      },
    }), 'code-mentor: audit history route');

    sctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/api/code-mentor/audit-file',
      auth: 'required',
      handler: async (request, response) => {
        if (rejectNonMethod(request, response, 'GET')) return;
        try {
          const url = new URL(request.url ?? '/', 'http://localhost');
          const reportPath = url.searchParams.get('report') ?? '';
          const saved = await readAuditReport(workspacePath, reportPath);
          if (saved.evidence) {
            const title = saved.text.split(/\r?\n/, 5).find(line => line.startsWith('# ')) || '';
            const locale = title.startsWith('# Аудит проекта') ? 'ru' : title.startsWith('# 项目审计') ? 'zh'
              : title.startsWith('# Project audit') ? 'en' : detectLocale(request.headers?.['accept-language']);
            saved.evidence.verification = reviewAccounting(saved.evidence);
            saved.evidenceMarkdown = redactSensitiveText(formatEvidenceReport(saved.evidence, locale));
          }
          sendJson(response, 200, saved);
        } catch (error) {
          if (rejectHistoryError(response, error)) return;
          sendJson(response, 500, {
            error: 'report-unavailable',
            message: 'Не удалось открыть отчёт аудита.',
          });
        }
      },
    }), 'code-mentor: saved audit report route');

    sctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/api/code-mentor/audit-rate',
      auth: 'required',
      handler: async (request, response) => {
        if (rejectNonMethod(request, response, 'POST')) return;
        const parsed = await readJsonRequest(request, response, 'Слишком большой запрос.');
        if (!parsed.ok) return;
        const body = parsed.body && typeof parsed.body === 'object' ? parsed.body : {};
        try {
          const hasOwn = key => Object.prototype.hasOwnProperty.call(body, key);
          const meaningful = key => hasOwn(key)
            && body[key] !== null && body[key] !== undefined
            && (typeof body[key] !== 'string' || body[key].trim() !== '');
          const ratingKeys = ['ratingSource', 'rating_source', 'reviewer', 'executor', 'channel', 'provider', 'model'];
          const hasMeta = ratingKeys.some(meaningful);
          // Presence of the key is checked separately from its validity: an
          // explicit null/blank/out-of-range score is an error, never a silent
          // switch to metadata clarification.
          const hasMentor = hasOwn('mentor') && body.mentor !== undefined;
          const options = {
            requireVersion: true,
            version: body.version ?? body.expectedVersion,
          };
          for (const key of ratingKeys) {
            if (meaningful(key)) options[key] = body[key];
          }
          let result;
          if (hasMentor) {
            result = await rateAuditReport(workspacePath, body.reportPath, body.mentor, options);
          } else if (hasMeta) {
            const patch = {};
            for (const key of ['ratingSource', 'rating_source', 'reviewer', 'executor', 'channel', 'provider', 'model']) {
              if (meaningful(key)) patch[key] = body[key];
            }
            result = await clarifyAuditReport(workspacePath, body.reportPath, patch, options);
          } else {
            result = await rateAuditReport(workspacePath, body.reportPath, body.mentor, options);
          }
          sendJson(response, 200, result);
        } catch (error) {
          if (rejectHistoryError(response, error)) return;
          sendJson(response, 500, {
            error: 'audit-rate-failed',
            message: 'Не удалось сохранить оценку аудита.',
          });
        }
      },
    }), 'code-mentor: audit rating route');

    sctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/api/code-mentor/audit-delete',
      auth: 'required',
      handler: async (request, response) => {
        if (rejectNonMethod(request, response, 'POST')) return;
        const parsed = await readJsonRequest(request, response, 'Слишком большой запрос.');
        if (!parsed.ok) return;
        const body = parsed.body && typeof parsed.body === 'object' ? parsed.body : {};
        try {
          const result = await deleteAuditReport(workspacePath, body.reportPath, {
            requireVersion: true,
            version: body.version ?? body.expectedVersion,
          });
          sendJson(response, 200, result);
        } catch (error) {
          if (rejectHistoryError(response, error)) return;
          sendJson(response, 500, {
            error: 'audit-delete-failed',
            message: 'Не удалось удалить отчёт аудита.',
          });
        }
      },
    }), 'code-mentor: audit delete route');

    sctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/api/code-mentor/rebuild-dashboard',
      auth: 'required',
      handler: async (request, response) => {
        if (rejectNonMethod(request, response, 'POST')) return;
        try {
          const detail = await rebuildDashboard(workspacePath);
          sendJson(response, detail.ok ? 200 : 503, {
            ok: detail.ok,
            ...(detail.error ? { error: detail.error } : {}),
            ...(detail.message ? { message: detail.message } : {}),
            ...(detail.detail ? { detail: detail.detail } : {}),
          });
        } catch {
          sendJson(response, 503, {
            error: 'dashboard-failed',
            message: 'Не удалось пересобрать dashboard.html.',
          });
        }
      },
    }), 'code-mentor: dashboard rebuild route');

    sctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/api/code-mentor/retry-cleanup',
      auth: 'required',
      handler: async (request, response) => {
        if (rejectNonMethod(request, response, 'POST')) return;
        try {
          const result = await retryDataCleanup(workspacePath);
          if (!result.ok) {
            sendJson(response, 503, {
              error: result.error,
              message: result.message,
              recovery: result.recovery,
            });
            return;
          }
          sendJson(response, 200, result);
        } catch (error) {
          if (rejectHistoryError(response, error)) return;
          sendJson(response, 500, {
            error: 'cleanup-retry-failed',
            message: 'Не удалось завершить очистку временных файлов.',
          });
        }
      },
    }), 'code-mentor: cleanup retry route');
  });
}
