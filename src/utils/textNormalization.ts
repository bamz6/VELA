/**
 * Text normalization utilities for search and indexing in VELA.
 * Normalizes Arabic diacritics, tatweel, letter variants, and Latin case.
 */

export function normalizeArabicAndLatin(text: string): string {
  if (!text) return '';
  return text
    // Remove Arabic tashkeel / harakat / diacritics:
    // Fathatan (064B), Dammatan (064C), Kasratan (064D), Fatha (064E), Damma (064F),
    // Kasra (0650), Shadda (0651), Sukun (0652), Maddah (0653-0655), Superscript Alef (0670)
    .replace(/[\u064B-\u065F\u0670]/g, '')
    // Remove Arabic Tatweel / Kashida (\u0640)
    .replace(/\u0640/g, '')
    // Unify all Alef variants (أ إ آ ٱ) to bare Alef (ا)
    .replace(/[أإآٱ]/g, 'ا')
    // Unify Alef Maksura (ى) to Ya (ي)
    .replace(/ى/g, 'ي')
    // Unify Ta Marbuta (ة) to Ha (ه)
    .replace(/ة/g, 'ه')
    // Case-insensitive comparison
    .toLowerCase();
}

/**
 * Normalizes text while returning a character index map.
 * map[i] points to the character index in the original text corresponding to normalized character i.
 * Diacritics and tatweel characters are skipped without mapping, preserving exact slice indices.
 */
export function normalizeWithMap(text: string): { norm: string; map: number[] } {
  if (!text) return { norm: '', map: [] };

  let norm = '';
  const map: number[] = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    // Skip Arabic diacritics / tashkeel and tatweel (\u0640)
    if (/[\u064B-\u065F\u0670\u0640]/.test(ch)) {
      continue;
    }

    let normalizedChar = ch;
    if (/[أإآٱ]/.test(ch)) {
      normalizedChar = 'ا';
    } else if (ch === 'ى') {
      normalizedChar = 'ي';
    } else if (ch === 'ة') {
      normalizedChar = 'ه';
    } else {
      normalizedChar = ch.toLowerCase();
    }

    for (let c = 0; c < normalizedChar.length; c++) {
      norm += normalizedChar[c];
      map.push(i);
    }
  }

  return { norm, map };
}
