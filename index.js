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
  buildSynthesisUserMessage,
  auditFileChars,
  computeAuditLimits,
  coverageFromBatches,
  MIN_AUDIT_CONTEXT_WINDOW,
  packAuditFiles,
  promptFits,
  synthesisMemoBudget,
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
  MAX_REVIEW_ATTEMPTS,
  MAX_REVIEW_GROUPS,
  applyReviews,
  buildEvidenceSnapshot,
  buildReviewContextPack,
  buildReviewerPrompt,
  formatEvidenceReport,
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
          sendJson(response, 503, {
            error: 'ai-unavailable',
            message: 'Встроенный ИИ недоступен: не найден сервис модели DSH. Открой Code Mentor в чате и повтори запрос там.',
          });
          return;
        }
        let selection;
        try {
          selection = defaultModel.currentSelection();
        } catch {
          selection = undefined;
        }
        if (!selection || typeof selection.provider !== 'string' || typeof selection.model !== 'string') {
          sendJson(response, 503, {
            error: 'model-unavailable',
            message: 'В DSH не выбрана модель по умолчанию. Выбери модель и повтори.',
          });
          return;
        }
        const contextWindow = await resolveContextWindow(llm, selection);

        response.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-store',
          'connection': 'keep-alive',
          'x-accel-buffering': 'no',
        });

        const controller = new AbortController();
        const onClose = () => {
          if (!response.writableEnded) controller.abort();
        };
        if (typeof response.on === 'function') response.on('close', onClose);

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
              ...(contextWindow ? { contextWindow } : {}),
              attempt: 1,
              maxAttempts: 1,
            });
            writeEvent(response, { type: 'error', message: failure });
          } else if (!controller.signal.aborted) {
            writeEvent(response, { type: 'done' });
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
              ...(contextWindow ? { contextWindow } : {}),
              attempt: 1,
              maxAttempts: 1,
            });
            writeEvent(response, { type: 'error', message: friendlyAiError(error, locale) });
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
          const model = resolveModelTools(sctx);
          const contextWindow = model.ok ? await resolveContextWindow(model.llm, model.selection) : undefined;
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
        const model = resolveModelTools(sctx);
        if (!model.ok) {
          respondJson(model.status, { error: model.error, message: model.message });
          return;
        }
        // Freeze the launch identity together with the model choice, before
        // any model call or any later selection change can affect the audit.
        const launchProvenance = buildLaunchProvenance(model.selection, PLUGIN_VERSION);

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

        const contextWindow = await resolveContextWindow(model.llm, model.selection);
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
          if (locale === 'en') {
            system = system.replaceAll('по-русски', 'in English').replaceAll(' вместо ', ' instead of ') +
              '\nWrite all human-readable findings, checks, fixes and reviewer explanations in English. Preserve JSON keys, delimiters, literal code and verbatim evidence.';
          } else if (locale === 'zh') {
            system = system.replaceAll('по-русски', '用简体中文').replaceAll(' вместо ', ' 而非 ') +
              '\n请用简体中文书写所有人类可读的发现、检查、修复和审查员说明。保留 JSON 键、分隔符、字面代码和逐字证据。';
          }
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
          let last = null;
          for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
            let result;
            try {
              result = await runAttempt();
            } catch (error) {
              if (connection.isGone()) throw error;
              const info = aiErrorInfo(error);
              result = {
                text: '',
                failure: friendlyAiError(error, locale),
                failureCode: info.code,
                failureStatus: info.status,
                sawFinish: false,
              };
            }
            last = result;
            if (!result.failure) return result;
            await logFailure(result.failureCode, result.failureStatus, attempt);
            if (!meta.retryable || attempt >= maxAttempts || connection.isGone()
              || !isRetryableAiCode(result.failureCode)) {
              return result;
            }
            if (typeof meta.onRetry === 'function') {
              meta.onRetry({ attempt: attempt + 1, maxAttempts, code: result.failureCode });
            }
            await sleep(retryDelaysMs[attempt - 1] ?? 3000, connection.signal);
            if (connection.isGone()) return result;
          }
          return last;
        };

        const verifyAndFinalize = async ({
          modelText, synthesisText = '', batchMemos = [], processedBatches, allowReview,
        }) => {
          const startedAt = Date.now();
          // One selection, one snapshot. No filesystem reads between calls.
          const snapshot = buildEvidenceSnapshot({
            files: selectedFiles,
            batches,
            projectName,
            projectPath: project.realPath,
            generatedAt: auditTs,
            pluginVersion: PLUGIN_VERSION,
            processedBatches,
          });
          const sources = [];
          batchMemos.forEach((memo, index) => sources.push({ text: memo, batchIndex: index + 1 }));
          if (modelText && batchMemos.length === 0) {
            sources.push({
              text: modelText,
              ...(batches.length === 1 ? { batchIndex: 1 } : {}),
            });
          }
          const prepared = prepareCandidates(sources, snapshot);
          let synthesisCorrupt = null;
          if (synthesisText && batchMemos.length > 0) {
            const synthesisParsed = parseCandidateBlocks(synthesisText);
            if (synthesisParsed.present && synthesisParsed.errors.length > 0
              && synthesisParsed.candidates.length === 0) {
              synthesisCorrupt = synthesisParsed.errors;
            }
          }
          const corruptSource = (prepared.corruptSources || [])[0] || null;
          if (corruptSource || synthesisCorrupt) {
            const failedBatch = corruptSource && corruptSource.batchIndex
              ? corruptSource.batchIndex
              : null;
            const reason = corruptSource
              ? pickLocale(
                locale,
                `Структурированный ответ пакета ${failedBatch ?? '?'} не разобран полностью; итоговый отчёт не сформирован.`,
                `The structured response of batch ${failedBatch ?? '?'} could not be fully parsed; the final report was not produced.`,
                `第 ${failedBatch ?? '?'} 批的结构化响应未能完全解析；未生成最终报告。`,
              )
              : pickLocale(
                locale,
                'Структурированный ответ синтеза не разобран полностью; итоговый отчёт не сформирован.',
                'The structured synthesis response could not be fully parsed; the final report was not produced.',
                '综合阶段的结构化响应未能完全解析；未生成最终报告。',
              );
            return {
              partial: {
                reason,
                failedBatch,
                corruptSource: corruptSource || null,
                synthesisCorrupt: Boolean(synthesisCorrupt),
              },
            };
          }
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
            modelReportPresent: Boolean(String(modelText || '').trim()),
            items,
          });
          summary.items = items;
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

        const SECTION_COUNT = batches.reduce((sum, batch) => (
          sum + (Array.isArray(batch.sections) ? batch.sections.length : 0)
        ), 0);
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
        } : {
          empty: 'пустой ответ',
          missing: 'отсутствует обязательный служебный блок',
          corrupt: 'повреждена структура обязательного служебного блока',
          failure: 'запрос к модели не выполнен',
        };
        const failureReason = (failures, total) => {
          const batchFailures = failures.filter(entry => entry.stage === 'batch');
          const synthesisFailure = failures.find(entry => entry.stage === 'synthesis');
          if (locale === 'zh') {
            if (synthesisFailure) {
              const detail = synthesisFailure.message
                ? synthesisFailure.message
                : `模型在最终综合中返回了${answerKindText[synthesisFailure.kind] || '无效响应'}。`;
              return `丢失了必需的最终综合结构化响应：${detail} 未生成最终报告；下方保留了可用的批次回答。`;
            }
            const list = batchFailures.map(entry => (
              `第 ${entry.index} 批（共 ${total} 批）—— ${entry.message || answerKindText[entry.kind] || '响应未解析'}`
            )).join('；');
            const good = batchFailures.length > 0
              ? Math.max(0, total - (new Set(batchFailures.map(entry => entry.index)).size))
              : 0;
            return `丢失了必需的结构化响应：${list}。未生成最终报告；可用回答：${good} / ${total}。`;
          }
          if (synthesisFailure) {
            const detail = synthesisFailure.message
              ? synthesisFailure.message
              : `Модель вернула ${answerKindText[synthesisFailure.kind] || 'некорректный ответ'} в итоговом синтезе.`;
            return `Потерян обязательный структурированный ответ синтеза: ${detail} Итоговый отчёт не сформирован; пригодные ответы по пакетам сохранены ниже.`;
          }
          const list = batchFailures.map(entry => (
            `пакет ${entry.index} из ${total} — ${entry.message || answerKindText[entry.kind] || 'ответ не разобран'}`
          )).join('; ');
          const good = batchFailures.length > 0
            ? Math.max(0, total - (new Set(batchFailures.map(entry => entry.index)).size))
            : 0;
          return `Потерян обязательный структурированный ответ: ${list}. Итоговый отчёт не сформирован; доступно пригодных ответов: ${good} из ${total}.`;
        };
        let completedMemos = [];
        let partialSent = false;
        const sendPartial = (reason, memos, failedBatch = null, failures = null) => {
          if (connection.isGone() || partialSent) return;
          partialSent = true;
          const list = Array.isArray(memos) ? memos : [];
          const partialSnapshot = buildEvidenceSnapshot({ files: selectedFiles, batches, projectName, projectPath: project.realPath });
          const memoText = memo => {
            const prepared = prepareCandidates([{ text: memo.text, batchIndex: memo.index }], partialSnapshot);
            const lines = locale === 'zh'
              ? [`第 ${memo.index} 批简要摘要。获得假设：${prepared.candidates.length} 个。核查未完成。`]
              : ['Краткая сводка пакета ' + memo.index + '. Получено гипотез: '
                + prepared.candidates.length + '. Проверка не завершена.'];
            for (const candidate of prepared.candidates) {
              const item = publicEvidenceItem(candidate);
              if (!item.evidence.length || item.problems.length) continue;
              const refs = item.evidence.map(ref => ref.path + ':' + ref.from + '–' + ref.to);
              lines.push((locale === 'zh' ? '假设（' : 'Гипотеза (') + refs.join(', ') + (locale === 'zh' ? '）：' : '): ') + item.claim.replace(/\s+/g, ' '));
            }
            return redactSensitiveText(lines.join('\n'));
          };
          const failureList = Array.isArray(failures) ? failures : [];
          const firstFailed = failedBatch || (failureList.length > 0 ? failureList[0].index : null);
          writeEvent(response, {
            type: 'partial',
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
            totalBatches: batches.length,
            total: batches.length,
            files: selectedFiles.map(file => file.path),
            chars: selectedChars,
            snapshot: selectedSnapshot,
            scan: publicScan,
          });

          if (batches.length === 1) {
            writeEvent(response, { type: 'progress', phase: 'report', total: 1, single: true });
            const userText = buildSingleAuditUserMessage({
              projectName, focus, coverage, totalProjectFiles, batch: batches[0], scanStats: scan, locale,
            });
            // Keep unvalidated model output local until the official sections are ready.
            const { text, failure } = await callModel(
              buildAuditSystemPrompt({ projectName, locale }),
              userText,
              null,
              { stage: 'single' },
            );

            if (!connection.isGone()) {
              if (failure) {
                sendPartial(failure, [], 1, [{ index: 1, stage: 'batch', kind: 'failure' }]);
              }
              else {
                const classified = classifyAnswer(text);
                batchCounts.receivedBatches = 1;
                batchCounts.receivedSections = SECTION_COUNT;
                if (classified.kind !== 'valid') {
                  failedBatches.push({ index: 1, stage: 'batch', kind: classified.kind });
                  sendPartial(failureReason(failedBatches, 1), [], 1, failedBatches);
                } else {
                  batchCounts.parsedBatches = 1;
                  batchCounts.usedBatches = 1;
                  batchCounts.parsedSections = SECTION_COUNT;
                  batchCounts.usedSections = SECTION_COUNT;
                const official = await verifyAndFinalize({
                  modelText: text,
                  processedBatches: [1],
                  allowReview: validated.verifySevere,
                });
                if (official.partial) {
                    sendPartial(official.partial.reason, [], 1, failedBatches.length > 0
                      ? failedBatches
                      : [{ index: 1, stage: 'batch', kind: official.partial.corruptSource ? 'corrupt' : 'missing' }]);
                } else {
                  await finishWithReport(official.reportText, official.evidence);
                }
                }
              }
            }
          } else {
            const memoPlan = synthesisMemoBudget({
              contextWindow,
              projectName,
              focus,
              coverage,
              totalProjectFiles,
              scanStats: scan,
              batchCount: batches.length,
              locale,
            });
            const batchSystem = memoPlan.perBatchChars > 0
              ? `${buildBatchSystemPrompt(locale)}\n\n${locale === 'zh'
                ? `中间报告预算：不超过 ${memoPlan.perBatchChars} 个字符。保留所有重要发现和保留说明，但不要整段重述代码。`
                : `Бюджет промежуточного отчёта: не более ${memoPlan.perBatchChars} символов. Сохрани все важные находки и оговорки, но не пересказывай код целиком.`}`
              : buildBatchSystemPrompt(locale);
            const memos = [];
            for (const batch of batches) {
              if (connection.isGone()) break;
              writeEvent(response, {
                type: 'progress',
                phase: 'batch',
                index: batch.index,
                total: batches.length,
                files: batch.files,
              });
              const userText = buildBatchUserMessage({ projectName, focus, batch }, locale);
              const { text, failure } = await callModel(batchSystem, userText, null, {
                stage: 'batch',
                batchIndex: batch.index,
                batchTotal: batches.length,
                retryable: true,
                onRetry: ({ attempt, maxAttempts }) => writeEvent(response, {
                  type: 'progress',
                  phase: 'retry',
                  index: batch.index,
                  total: batches.length,
                  attempt,
                  maxAttempts,
                }),
              });
              if (connection.isGone()) break;
              if (failure) {
                failedBatches.push({ index: batch.index, stage: 'batch', kind: 'failure', message: failure });
                sendPartial(failure, memos, batch.index, failedBatches);
                break;
              }
              const batchSectionCount = Array.isArray(batch.sections) ? batch.sections.length : 0;
              batchCounts.receivedBatches += 1;
              batchCounts.receivedSections += batchSectionCount;
              const classified = classifyAnswer(text);
              if (classified.kind !== 'valid') {
                failedBatches.push({ index: batch.index, stage: 'batch', kind: classified.kind });
                continue;
              }
              batchCounts.parsedBatches += 1;
              batchCounts.usedBatches += 1;
              batchCounts.parsedSections += batchSectionCount;
              batchCounts.usedSections += batchSectionCount;
              memos.push({ index: batch.index, files: batch.files, text });
              completedMemos = memos;
            }
            if (!connection.isGone() && !partialSent && failedBatches.length > 0) {
              sendPartial(failureReason(failedBatches, batches.length), memos, failedBatches[0].index, failedBatches);
            } else if (!connection.isGone() && !partialSent && memos.length === batches.length) {
              const memoTexts = memos.map(memo => memo.text);
              writeEvent(response, {
                type: 'progress',
                phase: 'report',
                total: batches.length,
                single: false,
              });
              const synthesisSystem = buildAuditSystemPrompt({ synthesis: true, projectName, locale });
              const userText = buildSynthesisUserMessage({
                projectName, focus, coverage, totalProjectFiles, batchReports: memoTexts, scanStats: scan, locale,
              });
              const fit = promptFits(synthesisSystem, userText, contextWindow);
              if (!fit.fits) {
                sendPartial(
                  pickLocale(
                    locale,
                    `Итоговый запрос (${fit.chars} символов) не помещается в доступный объём окна модели (${fit.budget} символов с запасом на ответ). Итоговый отчёт не сформирован, но ответы по пакетам сохранены ниже.`,
                    `The final request (${fit.chars} characters) does not fit into the available model window (${fit.budget} characters including the answer reserve). The final report was not produced, but the batch responses are kept below.`,
                    `最终请求（${fit.chars} 个字符）超出了模型窗口的可用空间（${fit.budget} 个字符，含回答预留）。未生成最终报告，但下方保留了各批次的回答。`,
                  ),
                  memos,
                );
              } else {
                try {
                  // Keep unvalidated model output local until the official sections are ready.
                  const { text, failure } = await callModel(
                    synthesisSystem,
                    userText,
                    null,
                    { stage: 'synthesis' },
                  );

                  if (!connection.isGone()) {
                    if (failure) {
                      const synthFailures = [{ index: null, stage: 'synthesis', kind: 'failure', message: failure }];
                      sendPartial(failure, memos, null, synthFailures);
                    } else {
                      const classifiedSynth = classifyAnswer(text);
                      if (classifiedSynth.kind !== 'valid') {
                        const synthFailures = [{ index: null, stage: 'synthesis', kind: classifiedSynth.kind }];
                        sendPartial(failureReason(synthFailures, batches.length), memos, null, synthFailures);
                      } else {
                      const official = await verifyAndFinalize({
                        modelText: text,
                        synthesisText: text,
                        batchMemos: memoTexts,
                        processedBatches: batches.map(batch => batch.index),
                        allowReview: validated.verifySevere,
                      });
                      if (official.partial) {
                        const synthFailures = [...failedBatches, {
                          index: null,
                          stage: 'synthesis',
                          kind: official.partial.corruptSource ? 'corrupt' : 'missing',
                        }];
                        sendPartial(official.partial.reason, memos, official.partial.failedBatch, synthFailures);
                      } else {
                        await finishWithReport(official.reportText, official.evidence);
                      }
                      }
                    }
                  }
                } catch (error) {
                  const message = error instanceof AuditError ? error.message : friendlyAiError(error, locale);
                  sendPartial(message, memos);
                }
              }
            }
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
          sendJson(response, 200, await readAuditReport(workspacePath, reportPath));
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
