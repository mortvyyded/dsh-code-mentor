/**
 * Exact decimal helpers for scores. Scores keep their decimal digits in JSONL
 * (up to six fractional places); averages and rounding are computed on the
 * decimal values themselves so binary floating point cannot move a half.
 */
export const SCORE_RE = /^(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/;

function decimalParts(text) {
  const normalized = text.startsWith('.') ? `0${text}` : text;
  const [integerPart, fraction = ''] = normalized.split('.');
  const digits = `${integerPart.replace(/^0+(?=\d)/, '')}${fraction}`;
  return { scaled: BigInt(digits || '0'), scale: fraction.length };
}

export function parseScoreDecimal(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > 10) return null;
    const text = String(value);
    if (SCORE_RE.test(text)) return decimalParts(text);
    // Old numeric rows can exceed today's input limit. Keep their digits
    // until the final division instead of rounding each row in advance.
    const [mantissa, exponent] = text.split('e-');
    const parts = decimalParts(mantissa);
    return { scaled: parts.scaled, scale: parts.scale + Number(exponent || 0) };
  }
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!SCORE_RE.test(raw)) return null;
  const number = Number(raw);
  if (!Number.isFinite(number) || number < 0 || number > 10) return null;
  return decimalParts(raw);
}

export function scoreNumber(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 && value <= 10 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!SCORE_RE.test(raw)) return null;
  const number = Number(raw);
  return Number.isFinite(number) && number >= 0 && number <= 10 ? number : null;
}

export function roundHalfUp(value, digits = 2) {
  const parsed = parseScoreDecimal(value);
  if (!parsed) return null;
  const factor = 10n ** BigInt(digits);
  const denominator = 10n ** BigInt(parsed.scale);
  const rounded = (2n * parsed.scaled * factor + denominator) / (2n * denominator);
  return Number(rounded) / 10 ** digits;
}

export function averageScores(values, digits = 2) {
  const list = Array.isArray(values) ? values : [];
  const parsed = list.map(parseScoreDecimal).filter(Boolean);
  if (parsed.length === 0) return { average: null, rounded: null };
  const maxScale = Math.max(...parsed.map(item => item.scale));
  let total = 0n;
  for (const item of parsed) {
    total += item.scaled * (10n ** BigInt(maxScale - item.scale));
  }
  const count = BigInt(parsed.length);
  const average = Number(total) / (Number(count) * (10 ** maxScale));
  const denominator = count * (10n ** BigInt(maxScale));
  const factor = 10n ** BigInt(digits);
  const roundedHundredths = (2n * total * factor + denominator) / (2n * denominator);
  const rounded = Number(roundedHundredths) / (10 ** digits);
  return { average, rounded };
}
