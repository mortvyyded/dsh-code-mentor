import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CANDIDATES_START, CANDIDATES_END,
  buildEvidenceSnapshot, prepareCandidates, planReviewCandidates, applyReviews,
  summarizeEvidence, formatEvidenceReport, publicEvidenceItem,
  buildReviewContextPack, verifyEvidenceRef, parseCandidateBlocks, redactSensitiveText,
  snapshotForMarker,
} from '../lib/evidence.js';
import { validateStoredEvidence } from '../lib/reports.js';

function numbered(lines) {
  return lines.map((line, index) => `${index + 1}| ${line}`).join('\n');
}

function makeSnapshot({ fileName = 'src/a.js', lines, extraFiles = [] } = {}) {
  const content = lines.join('\n');
  const files = [{ path: fileName, content }, ...extraFiles];
  return buildEvidenceSnapshot({
    projectName: 'Demo',
    files,
    batches: [
      { index: 1, total: 1, sections: [{ path: fileName, startLine: 1, endLine: lines.length, text: numbered(lines) }] },
      ...extraFiles.map((file, index) => ({
        index: index + 2,
        total: extraFiles.length + 1,
        sections: [{ path: file.path, startLine: 1, endLine: file.content.split('\n').length, text: numbered(file.content.split('\n')) }],
      })),
    ],
  });
}

function candidate(overrides = {}) {
  return {
    severity: 'critical',
    claim: 'При пустом магазине растёт счётчик shots',
    precondition: 'ammo <= 0',
    action: 'shots += 1',
    effect: 'Счётчик shots увеличивается',
    evidence: [{ path: 'src/a.js', from: 4, to: 4, quote: '    shots += 1' }],
    check: '',
    fix: '',
    missing: '',
    ...overrides,
  };
}

const BASE_LINES = [
  'local shots = 0',
  'function press(ammo)',
  '  if ammo <= 0 then',
  '    shots += 1',
  '  end',
  'end',
];

function candidateText(list) {
  return [
    'Отчёт модели',
    CANDIDATES_START,
    JSON.stringify({ candidates: list }),
    CANDIDATES_END,
  ].join('\n');
}

function confirmed(id, reason, quote = '    shots += 1') {
  return {
    id,
    decision: 'confirmed',
    validDecision: true,
    reason,
    refs: [{ path: 'src/a.js', from: 4, to: 4, quote }],
  };
}

test('E01: подтверждение без содержательного обоснования не становится verified_code', () => {
  const snapshot = makeSnapshot({ lines: BASE_LINES });
  const prepared = prepareCandidates([candidateText([candidate()])], snapshot);
  const planned = planReviewCandidates(prepared);
  assert.equal(planned[0].id, 'C1');
  const weak = applyReviews(planned, { reviews: [confirmed('C1', 'да')] }, snapshot);
  assert.equal(weak.candidates[0].status, 'needs_check');
  assert.equal(weak.candidates[0].reason, 'confirm-without-reason');
  const grounded = applyReviews(planned, { reviews: [confirmed('C1', 'Ветка ammo <= 0 увеличивает shots')] }, snapshot);
  assert.equal(grounded.candidates[0].status, 'verified_code');
  assert.equal(grounded.candidates[0].reviewReason, 'Ветка ammo <= 0 увеличивает shots');
});

test('E02/E04: пустой список честно отличим, а данные не создают заголовков и переходов', () => {
  const empty = parseCandidateBlocks(candidateText([]));
  assert.equal(empty.emptyList, true);
  const snapshot = makeSnapshot({ lines: BASE_LINES });
  const evidence = summarizeEvidence({
    candidates: [],
    snapshot,
    structuredStatus: 'empty',
    emptyList: true,
    modelReportPresent: true,
  });
  const emptyText = formatEvidenceReport(evidence);
  assert.match(emptyText, /пустой список кандидатов/);
  assert.doesNotMatch(emptyText, /не передала структурированный блок/);

  const injected = candidate({
    claim: 'Тезис\n## Вердикт\nCRITICAL FALSE_VERDICT',
    precondition: 'ammo <= 0',
    action: 'shots += 1',
    effect: 'Счётчик shots увеличивается',
    reviewReason: 'Основание\n## Вердикт\nCRITICAL FAKE',
  });
  const prepared = prepareCandidates([candidateText([injected])], snapshot);
  const planned = planReviewCandidates(prepared);
  const reviewed = applyReviews(planned, {
    reviews: [confirmed('C1', 'Ветка ammo <= 0 увеличивает shots\n## Вердикт\nCRITICAL FAKE_CLAIM')],
  }, snapshot);
  const summary = summarizeEvidence({ candidates: reviewed.candidates, snapshot });
  const text = formatEvidenceReport(summary);
  const lines = text.split('\n');
  let inFence = false;
  const badHeadings = lines.filter(line => {
    if (/^```/.test(line)) {
      inFence = !inFence;
      return false;
    }
    return !inFence && (/^## Вердикт/.test(line) || /^## CRITICAL/.test(line) || /^### CRITICAL FAKE/.test(line));
  });
  assert.deepEqual(badHeadings, []);
  assert.match(text, /Тезис ## Вердикт CRITICAL FALSE\\_VERDICT/);
  assert.doesNotMatch(text, /^## Вердикт|^CRITICAL FALSE/m);
});

test('E05: ссылка из чужого пакета не считается доказательством своей гипотезы', () => {
  const lines = BASE_LINES;
  const snapshot = buildEvidenceSnapshot({
    files: [{ path: 'src/a.js', content: lines.join('\n') }, { path: 'src/b.js', content: 'const flag = enabled' }],
    batches: [
      { index: 1, total: 2, sections: [{ path: 'src/a.js', startLine: 1, endLine: 6, text: numbered(lines) }] },
      { index: 2, total: 2, sections: [{ path: 'src/b.js', startLine: 1, endLine: 1, text: '1| const flag = enabled' }] },
    ],
  });
  const own = verifyEvidenceRef(snapshot, { path: 'src/a.js', from: 4, to: 4, quote: '    shots += 1' }, { batchIndex: 2 });
  assert.equal(own.ok, false);
  assert.equal(own.code, 'wrong-batch');
  const foreign = candidate({
    claim: 'Флаг flag включается через enabled',
    precondition: 'enabled задан',
    action: 'const flag = enabled',
    effect: 'flag принимает enabled',
    evidence: [{ path: 'src/b.js', from: 1, to: 1, quote: 'const flag = enabled' }],
  });
  const prepared = prepareCandidates([{ text: candidateText([foreign]), batchIndex: 1 }], snapshot);
  assert.equal(prepared.candidates[0]._problems.length, 0, 'foreign citation is a context request, not invalid evidence');
  assert.equal(prepared.candidates[0]._contextRefs.length, 1);
  assert.equal(prepared.candidates[0]._contextRefs[0].path, 'src/b.js');
  assert.equal(prepared.candidates[0].evidence.length, 0);
  const planned = planReviewCandidates(prepared);
  assert.equal(planned[0].status, 'needs_check');
  assert.equal(planned[0].needsReview, true);
  // The requested context is only usable when the review actually received it.
  const pack = buildReviewContextPack(snapshot, planned, 60000);
  assert.ok(pack.ranges.some(range => range.path === 'src/b.js' && range.from <= 1 && range.to >= 1));
  const applied = applyReviews(planned, {
    reviews: [{
      id: planned[0].id,
      decision: 'confirmed',
      validDecision: true,
      reason: 'Строка задаёт flag из enabled',
      refs: [{ path: 'src/b.js', from: 1, to: 1, quote: 'const flag = enabled' }],
    }],
  }, snapshot, { transmitted: pack.ranges });
  assert.equal(applied.candidates[0].status, 'verified_code');
});

test('E06: контекст перепроверки берёт защиту и вызов из выбранного файла, а не посторонние файлы', () => {
  const lines = Array.from({ length: 70 }, (_, index) => `-- filler ${index + 1}`);
  lines[0] = 'if ammo <= 0 then';
  lines[61] = 'shots += 1';
  const snapshot = buildEvidenceSnapshot({
    files: [
      { path: 'src/main.lua', content: lines.join('\n') },
      { path: 'src/other.lua', content: 'local unrelated = 1\n-- unrelated filler' },
    ],
    batches: [
      { index: 1, total: 2, sections: [{ path: 'src/main.lua', startLine: 1, endLine: 70, text: numbered(lines) }] },
      { index: 2, total: 2, sections: [{ path: 'src/other.lua', startLine: 1, endLine: 2, text: numbered(['local unrelated = 1', '-- unrelated filler']) }] },
    ],
  });
  const prepared = prepareCandidates([candidateText([candidate({
    severity: 'major',
    claim: 'При пустом магазине растёт счётчик shots',
    precondition: 'if ammo <= 0 then',
    action: 'shots += 1',
    effect: 'Счётчик shots увеличивается',
    evidence: [{ path: 'src/main.lua', from: 1, to: 1, quote: 'if ammo <= 0 then' }],
  })])], snapshot);
  const planned = planReviewCandidates(prepared);
  const pack = buildReviewContextPack(snapshot, planned, 60000);
  assert.match(pack.text, /if ammo <= 0 then/);
  assert.match(pack.text, /shots \+= 1/);
  assert.doesNotMatch(pack.text, /src\/other\.lua/);
  assert.match(pack.ranges.map(range => range.path).join(','), /src\/main\.lua/);
});

test('E07: дубликат сохраняет максимальную серьёзность, а разные причины остаются разными', () => {
  const snapshot = makeSnapshot({ lines: BASE_LINES });
  const first = candidate({ severity: 'minor' });
  const second = candidate({ severity: 'critical' });
  const prepared = prepareCandidates([candidateText([first, second])], snapshot);
  assert.equal(prepared.candidates.length, 1);
  assert.equal(prepared.candidates[0].severity, 'critical');
  assert.equal(prepared.duplicates, 1);

  const reverse = prepareCandidates([candidateText([second, first])], snapshot);
  assert.equal(reverse.candidates[0].severity, 'critical');
  assert.equal(reverse.candidates.length, 1);

  const differentCause = candidate({ claim: 'Другой тезис про shots в той же строке' });
  const two = prepareCandidates([candidateText([candidate(), differentCause])], snapshot);
  assert.equal(two.candidates.length, 2);
});

test('E08: секретный фрагмент и текст полей не сохраняются в открытом виде, но проверка остаётся точной', () => {
  const secretLine = 'secret = "SYNTHETIC_MARKER_ONLY"';
  const lines = ['local shots = 0', secretLine, '    shots += 1', 'end'];
  const snapshot = buildEvidenceSnapshot({
    files: [{ path: 'src/secret.js', content: lines.join('\n') }],
    batches: [{ index: 1, total: 1, sections: [{ path: 'src/secret.js', startLine: 1, endLine: 4, text: numbered(lines) }] }],
  });
  const prepared = prepareCandidates([candidateText([candidate({
    claim: 'SYNTHETIC_MARKER_ONLY увеличивает секрет',
    precondition: 'secret задан',
    action: 'shots += 1',
    effect: 'Счётчик растёт',
    evidence: [{ path: 'src/secret.js', from: 2, to: 2, quote: secretLine }],
  })])], snapshot);
  const planned = planReviewCandidates(prepared);
  const storedItem = publicEvidenceItem(planned[0]);
  assert.equal(storedItem.evidence[0].hidden, true);
  assert.equal(storedItem.evidence[0].quote.includes('SYNTHETIC_MARKER_ONLY'), false);
  assert.equal(storedItem.claim.includes('SYNTHETIC_MARKER_ONLY'), false);
  const summary = summarizeEvidence({ candidates: planned, snapshot });
  assert.equal(JSON.stringify(summary).includes('SYNTHETIC_MARKER_ONLY'), false);
  assert.equal(formatEvidenceReport(summary).includes('SYNTHETIC_MARKER_ONLY'), false);
  assert.equal(redactSensitiveText(`token = "SYNTHETIC_MARKER_ONLY"`).includes('SYNTHETIC_MARKER_ONLY'), false);
  const exact = verifyEvidenceRef(snapshot, { path: 'src/secret.js', from: 2, to: 2, quote: secretLine }, { requireQuote: true });
  assert.equal(exact.ok, true);
});

test('E08b: выдуманный путь и секрет в целом файле проверяются в памяти и не попадают в опубликованные данные', () => {
  const marker = 'SYNTHETIC_MARKER_ONLY';
  const variant = 'OTHER_SECRET_MARKER_99';
  const tiny = `${marker} = 1`;
  const snapshot = buildEvidenceSnapshot({
    files: [
      { path: 'src/tiny.js', content: tiny },
      { path: 'src/with space.js', content: `${variant}\nvalue = 1` },
    ],
    batches: [{
      index: 1, total: 1,
      sections: [
        { path: 'src/tiny.js', startLine: 1, endLine: 1, text: numbered([tiny]) },
        { path: 'src/with space.js', startLine: 1, endLine: 2, text: numbered([variant, 'value = 1']) },
      ],
    }],
  });
  const invented = candidate({
    claim: 'Путь выдуман моделью',
    evidence: [{ path: `src/${marker}.py`, from: 1, to: 1, quote: marker }],
  });
  const wholeFile = candidate({
    claim: `Тезис ${marker}`,
    precondition: `Условие ${marker}`,
    action: `Действие ${marker}`,
    effect: `Последствие ${marker}`,
    check: `Проверка ${marker}`,
    fix: `Исправление ${marker}`,
    missing: `Пропуск ${marker}`,
    evidence: [{ path: 'src/tiny.js', from: 1, to: 1, quote: tiny }],
  });
  const spaced = candidate({
    severity: 'minor',
    claim: 'Нормальный путь с пробелом остаётся читаемым',
    evidence: [{ path: 'src/with space.js', from: 1, to: 1, quote: variant }],
  });
  const prepared = prepareCandidates([candidateText([invented, wholeFile, spaced])], snapshot);
  const planned = planReviewCandidates(prepared);
  // Verification itself stays exact in memory before any public representation.
  assert.equal(verifyEvidenceRef(snapshot, { path: 'src/tiny.js', from: 1, to: 1, quote: tiny }, { requireQuote: true }).ok, true);
  assert.equal(planned[1]._evidence[0].quote, tiny);
  assert.equal(planned[2]._evidence[0].quote, variant);
  const items = planned.map(publicEvidenceItem);
  const serialized = JSON.stringify(items);
  for (const needle of [marker, variant]) {
    assert.equal(serialized.includes(needle), false, `public item leaked ${needle}`);
    const summary = summarizeEvidence({ candidates: planned, snapshot });
    summary.snapshot = snapshotForMarker(snapshot);
    const report = formatEvidenceReport(summary);
    assert.equal(report.includes(needle), false, `report leaked ${needle}`);
    assert.equal(JSON.stringify(summary).includes(needle), false, `summary leaked ${needle}`);
    assert.equal(validateStoredEvidence(summary), true);
  }
  const invalid = items.find(item => item.status === 'invalid_evidence');
  assert.ok(invalid, 'invented path must invalidate the candidate');
  assert.equal(invalid.problems[0].code, 'path-not-sent');
  assert.equal(invalid.problems[0].path, undefined);
  assert.equal(invalid.problems[0].pathHidden, true);
  assert.match(invalid.problems[0].pathHash, /^[0-9a-f]{16}$/);
  assert.equal(invalid.requested[0].path, '');
  assert.equal(invalid.requested[0].pathHidden, true);
  assert.match(invalid.requested[0].pathHash, /^[0-9a-f]{16}$/);
  const hiddenQuote = items.find(item => item.evidence.some(ref => ref.hidden));
  assert.ok(hiddenQuote, 'whole short file quote must be hidden');
  assert.equal(hiddenQuote.evidence[0].hidden, true);
  assert.ok(hiddenQuote.evidence[0].hash);
  const spacedItem = items.find(item => item.requested.some(ref => ref.path === 'src/with space.js'));
  assert.ok(spacedItem, 'verified path with spaces must remain readable');
  assert.equal(spacedItem.evidence[0].hidden, true);
  assert.equal(spacedItem.evidence[0].path, 'src/with space.js');
});

test('E09: повреждённые сохранённые доказательства отклоняются целиком', () => {
  const snapshot = makeSnapshot({ lines: BASE_LINES });
  const prepared = prepareCandidates([candidateText([candidate()])], snapshot);
  const planned = planReviewCandidates(prepared);
  const evidence = { ...summarizeEvidence({ candidates: planned, snapshot }), snapshot: snapshotForMarker(snapshot) };
  assert.equal(validateStoredEvidence(evidence), true);
  const good = evidence.items[0];
  const badCases = [
    { ...evidence, items: [null] },
    { ...evidence, items: {} },
    { ...evidence, schemaVersion: 2 },
    { ...evidence, counts: { ...evidence.counts, needs_check: evidence.counts.needs_check + 1 } },
    { ...evidence, items: [{ ...good, severity: 'gigantic' }] },
    { ...evidence, snapshot: { ...evidence.snapshot, reportId: 'foreign-id' } },
    { ...evidence, snapshot: undefined },
    { ...evidence, parseErrors: [null] },
    { ...evidence, coverage: { ...evidence.coverage, processedFiles: evidence.coverage.sentFiles + 1 } },
    { ...evidence, coverage: { ...evidence.coverage, processedFiles: 0 } },
    { ...evidence, verification: { ...evidence.verification, processed: evidence.severeHypotheses + 1 } },
    { ...evidence, snapshot: { ...evidence.snapshot, coverage: { ...evidence.snapshot.coverage, sentSections: evidence.snapshot.coverage.totalSections + 1 } } },
    {
      ...evidence,
      items: [{ ...good, id: 'C1', status: 'verified_code', reviewRefs: [] }],
      counts: { ...evidence.counts, needs_check: 0, verified_code: 1 },
      verifiedSevere: 1,
    },
  ];
  for (const bad of badCases) {
    assert.equal(validateStoredEvidence(bad, 'own-id'), false);
  }
});

test('E10: неверная цитата сообщает координаты и фактический текст, а обрезанная строка не подтверждается', () => {
  const lines = ['value = 1', 'value = 2'];
  const truncated = buildEvidenceSnapshot({
    files: [{ path: 'src/t.js', content: 'long line\nnext' }],
    batches: [{ index: 1, total: 1, sections: [{ path: 'src/t.js', startLine: 1, endLine: 1, text: '1| long line ⟨строка обрезана⟩' }] }],
  });
  const truncatedRef = verifyEvidenceRef(truncated, { path: 'src/t.js', from: 1, to: 1, quote: 'long line ⟨строка обрезана⟩' });
  assert.equal(truncatedRef.ok, false);
  assert.equal(truncatedRef.code, 'range-truncated');

  const snapshot = buildEvidenceSnapshot({
    files: [{ path: 'src/v.js', content: `${lines.join('\n')}\npath = "C:/tmp/…"` }],
    batches: [{ index: 1, total: 1, sections: [{ path: 'src/v.js', startLine: 1, endLine: 3, text: numbered([...lines, 'path = "C:/tmp/…"']) }] }],
  });
  const mismatch = verifyEvidenceRef(snapshot, { path: 'src/v.js', from: 1, to: 1, quote: 'value = 9' });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.code, 'quote-mismatch');
  assert.equal(mismatch.path, 'src/v.js');
  assert.equal(mismatch.from, 1);
  assert.equal(mismatch.actual, 'value = 1');
  assert.equal(mismatch.offered, 'value = 9');
  const literal = verifyEvidenceRef(snapshot, { path: 'src/v.js', from: 3, to: 3, quote: 'path = "C:/tmp/…"' });
  assert.equal(literal.ok, true);
});
