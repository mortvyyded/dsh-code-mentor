import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemPrompt, buildUserMessage, friendlyAiError, detectLocale } from '../lib/ai.js';
import { buildAuditMarkdown } from '../lib/reports.js';
import { formatEvidenceReport } from '../lib/evidence.js';

test('English editor instructions preserve protocol boundaries and code', () => {
  const source = 'print("Привет")';
  for (const action of ['review', 'fix', 'improve', 'explain']) {
    const prompt = buildSystemPrompt(action, 'Python', 'en');
    assert.match(prompt, /English/);
    assert.doesNotMatch(prompt, /[а-яё]/iu);
    if (['fix', 'improve'].includes(action)) assert.match(prompt, /<<<CODE_MENTOR_FIXED/);
    assert.ok(buildUserMessage({action, language: 'Python', code: source}, 'en').endsWith(source));
  }
  assert.match(friendlyAiError({code:'TIMEOUT'}, 'en'), /timed out/);
  assert.match(buildSystemPrompt('fix', 'Python', 'ru'), /русски/);
});

test('English evidence and report exports keep user content intact', () => {
  const payload = {items: [], structuredStatus:'empty', uniqueCandidates:0, duplicates:0};
  const evidence = formatEvidenceReport(payload, 'en');
  const report = buildAuditMarkdown({locale:'en', projectName:'Demo', report:evidence});
  assert.match(report, /Project audit: Demo/);
  assert.match(report, /Evidence verification/);
  assert.doesNotMatch(report, /[а-яё]/iu);
  assert.match(formatEvidenceReport(payload, 'ru'), /Проверка доказательств/);
  const claim = 'Файл example';
  const included = formatEvidenceReport({...payload, items:[{status:'needs_check',claim}]}, 'en');
  assert.ok(included.includes(claim));
  assert.doesNotMatch(included.replace(claim,''), /[а-яё]/iu);
});

test('Simplified Chinese instructions, errors and reports keep protocol boundaries', () => {
  const source = 'print("你好")';
  for (const action of ['review', 'fix', 'improve', 'explain']) {
    const prompt = buildSystemPrompt(action, 'Python', 'zh');
    assert.match(prompt, /简体中文/);
    assert.doesNotMatch(prompt, /[а-яё]/iu);
    if (['fix', 'improve'].includes(action)) assert.match(prompt, /<<<CODE_MENTOR_FIXED/);
    const userMessage = buildUserMessage({ action, language: 'Python', code: source }, 'zh');
    assert.match(userMessage, /<<<CODE_MENTOR_INPUT/);
    assert.ok(userMessage.includes(source));
    assert.doesNotMatch(userMessage, /[а-яё]/iu);
  }
  assert.match(friendlyAiError({ code: 'TIMEOUT' }, 'zh'), /未能及时回答/);
  assert.doesNotMatch(friendlyAiError({ code: 'TRANSPORT' }, 'zh'), /[а-яё]/iu);

  const payload = { items: [], structuredStatus: 'empty', uniqueCandidates: 0, duplicates: 0 };
  const evidence = formatEvidenceReport(payload, 'zh');
  assert.match(evidence, /## 证据核验/);
  assert.doesNotMatch(evidence, /[а-яё]/iu);
  const report = buildAuditMarkdown({ locale: 'zh', projectName: 'Demo', report: evidence });
  assert.match(report, /# 项目审计：「Demo」/);
  assert.match(report, /## 提交审查的文件/);
  assert.doesNotMatch(report, /[а-яё]/iu);
  const claim = '文件 example 第 3 行';
  const included = formatEvidenceReport({ ...payload, items: [{ status: 'needs_check', claim }] }, 'zh');
  assert.ok(included.includes(claim));
});

test('Accept-Language detection supports ru, en and zh variants', () => {
  assert.equal(detectLocale('zh'), 'zh');
  assert.equal(detectLocale('zh-CN,zh;q=0.9,en;q=0.8'), 'zh');
  assert.equal(detectLocale('zh-TW'), 'zh');
  assert.equal(detectLocale('zh-Hans'), 'zh');
  assert.equal(detectLocale('en;q=0.5, zh-CN;q=0.9, ru;q=0.8'), 'zh');
  assert.equal(detectLocale('ru-RU,ru;q=0.9,en;q=0.5'), 'ru');
  assert.equal(detectLocale('en-US,en;q=0.9'), 'en');
  assert.equal(detectLocale('de-DE,fr;q=0.8'), 'ru');
  assert.equal(detectLocale(''), 'ru');
  assert.equal(detectLocale(undefined), 'ru');
});
