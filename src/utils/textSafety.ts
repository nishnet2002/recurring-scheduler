/**
 * Shared Unicode, grapheme-cluster, and primary-key safety utilities.
 *
 * Human-facing display fields (task names, notes, checklists, category names,
 * blackout labels, pack names/descriptions) preserve full Unicode including
 * astral emojis, ZWJ sequences, flags, skin-tone modifiers, and variation
 * selectors while normalizing to NFC and stripping lone surrogates / control chars.
 *
 * Machine identifiers (task IDs, category codes, occurrence ID delimiters,
 * downloaded filenames) stay strictly ASCII-safe so composite keys like
 * `${taskId}__${date}__${index}` and external integrations never break.
 */

const VALID_TASK_CODE_RE = /^[A-Z0-9][A-Z0-9_-]{0,15}$/;

/**
 * Removes unpaired UTF-16 surrogates (which produce invalid JSON/IndexedDB/UTF-8
 * sequences) and disallowed C0/DEL control characters while preserving valid
 * emoji surrogate pairs, ZWJ sequences, variation selectors, and combining marks.
 */
export function stripLoneSurrogatesAndControlChars(
  raw: string,
  allowMultiline = false,
): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);

    // Handle UTF-16 surrogate pairs
    if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 < raw.length) {
        const next = raw.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          out += raw[i] + raw[i + 1];
          i++;
          continue;
        }
      }
      // Drop lone high surrogate
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) {
      // Drop lone low surrogate
      continue;
    }

    // Filter C0 / DEL control characters
    if (code === 0x7f) continue;
    if (code < 0x20) {
      if (allowMultiline && (code === 0x09 || code === 0x0a || code === 0x0d)) {
        out += raw[i];
      }
      continue;
    }

    out += raw[i];
  }
  return out;
}

export function sanitizeDisplayText(
  raw: string,
  options?: { multiline?: boolean; trim?: boolean },
): string {
  const multiline = options?.multiline ?? false;
  const shouldTrim = options?.trim ?? true;
  const cleaned = stripLoneSurrogatesAndControlChars(raw, multiline).normalize('NFC');
  return shouldTrim ? cleaned.trim() : cleaned;
}

/**
 * Canonical key for case-insensitive, NFC-normalized deduplication and search.
 * Preserves emojis and variation selectors while folding composed/decomposed forms.
 */
export function normalizeCompareKey(raw: string): string {
  return sanitizeDisplayText(raw).toLowerCase();
}

const graphemeSegmenter: Intl.Segmenter | null =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

export function segmentGraphemes(str: string): string[] {
  if (!str) return [];
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(str), (part) => part.segment);
  }
  return Array.from(str);
}

export function graphemeLength(str: string): number {
  return segmentGraphemes(str).length;
}

export function sliceGraphemes(str: string, maxGraphemes: number): string {
  if (maxGraphemes <= 0) return '';
  return segmentGraphemes(str).slice(0, maxGraphemes).join('');
}

/**
 * Validates that a user-entered task short code (primary key) is ASCII-safe,
 * <= 16 chars, and does not contain the `__` occurrenceId delimiter.
 */
export function isValidTaskCode(raw: string): boolean {
  const trimmed = raw.trim().toUpperCase();
  return VALID_TASK_CODE_RE.test(trimmed) && !trimmed.includes('__');
}

export function normalizeTaskCode(raw: string, fallback = 'T1'): string {
  const cleanOne = (value: string): string =>
    stripLoneSurrogatesAndControlChars(value)
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '_')
      .replace(/[^A-Z0-9_-]/g, '')
      .replace(/_{2,}/g, '_')
      .replace(/^[_-]+|[_-]+$/g, '')
      .slice(0, 16)
      .replace(/[_-]+$/g, '');

  const normalized = cleanOne(raw);
  if (normalized) return normalized;
  return cleanOne(fallback) || 'T1';
}

export function safeFilenamePart(raw: string, fallback = 'schedule'): string {
  const slug = stripLoneSurrogatesAndControlChars(raw)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 48)
    .replace(/[_-]+$/g, '');
  return slug || fallback;
}

export function createUniqueItemId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}
