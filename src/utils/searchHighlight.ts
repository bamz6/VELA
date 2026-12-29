import { normalizeArabicAndLatin, normalizeWithMap } from './textNormalization';

export interface SpanMatchRange {
  matchIndex: number;
  start: number;
  end: number;
}

export interface MultiSpanMatchResult {
  totalMatches: number;
  /** Map from spanIndex to ordered local character ranges within that span */
  bySpan: Map<number, SpanMatchRange[]>;
}

/**
 * Finds all normalized matches of `query` across a sequence of span strings,
 * accurately handling queries that span multiple PDF.js TextLayer <span> nodes
 * (including justified Latin text and Arabic text with diacritics/tatweel).
 */
export function findMultiSpanMatches(
  spanTexts: string[],
  query: string
): MultiSpanMatchResult {
  const bySpan = new Map<number, SpanMatchRange[]>();
  const normQuery = normalizeArabicAndLatin((query || '').trim());
  if (!normQuery || spanTexts.length === 0) {
    return { totalMatches: 0, bySpan };
  }

  // Concatenate all span texts while recording exact [start, end) offsets per span
  const spanBounds: { spanIndex: number; start: number; end: number }[] = [];
  let concatenated = '';
  for (let i = 0; i < spanTexts.length; i++) {
    const t = spanTexts[i] || '';
    const start = concatenated.length;
    concatenated += t;
    const end = concatenated.length;
    if (end > start) {
      spanBounds.push({ spanIndex: i, start, end });
    }
  }

  if (!concatenated) {
    return { totalMatches: 0, bySpan };
  }

  const { norm, map } = normalizeWithMap(concatenated);
  if (!norm || norm.length < normQuery.length) {
    return { totalMatches: 0, bySpan };
  }

  const globalMatches: { origStart: number; origEnd: number }[] = [];
  let searchIdx = 0;
  while (searchIdx <= norm.length - normQuery.length) {
    const foundIdx = norm.indexOf(normQuery, searchIdx);
    if (foundIdx === -1) break;

    const origStart = map[foundIdx];
    const origEnd = map[foundIdx + normQuery.length - 1] + 1;
    globalMatches.push({ origStart, origEnd });
    searchIdx = foundIdx + Math.max(1, normQuery.length);
  }

  if (globalMatches.length === 0) {
    return { totalMatches: 0, bySpan };
  }

  // Project each global match onto every overlapping span
  let spanCursor = 0;
  for (let matchIndex = 0; matchIndex < globalMatches.length; matchIndex++) {
    const { origStart, origEnd } = globalMatches[matchIndex];

    // Advance cursor past spans that end before origStart
    while (spanCursor < spanBounds.length && spanBounds[spanCursor].end <= origStart) {
      spanCursor++;
    }

    for (let j = spanCursor; j < spanBounds.length; j++) {
      const bound = spanBounds[j];
      if (bound.start >= origEnd) break;

      const localStart = Math.max(0, origStart - bound.start);
      const localEnd = Math.min(bound.end - bound.start, origEnd - bound.start);
      if (localEnd > localStart) {
        let list = bySpan.get(bound.spanIndex);
        if (!list) {
          list = [];
          bySpan.set(bound.spanIndex, list);
        }
        list.push({ matchIndex, start: localStart, end: localEnd });
      }
    }
  }

  return { totalMatches: globalMatches.length, bySpan };
}
