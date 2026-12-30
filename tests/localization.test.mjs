import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemPrompt, buildUserMessage, friendlyAiError } from '../lib/ai.js';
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
