import { PaperTone } from '../types';

export interface PaperThemeDefinition {
  bg: string;
  text: string;
  border: string;
  filter: string;
}

export const VALID_PAPER_TONES: readonly PaperTone[] = ['ivory', 'white', 'sepia', 'dark'] as const;

export function isValidPaperTone(tone: unknown): tone is PaperTone {
  return typeof tone === 'string' && (VALID_PAPER_TONES as readonly string[]).includes(tone);
}

export function validatePaperTone(tone: unknown): PaperTone {
  return isValidPaperTone(tone) ? tone : 'ivory';
}

export const PAPER_THEMES: Record<PaperTone, PaperThemeDefinition> = {
  ivory: {
    bg: '#fcfbf7',
    text: '#1c1917',
    border: 'border-stone-200/40',
    filter: 'none'
  },
  white: {
    bg: '#ffffff',
    text: '#0f172a',
    border: 'border-slate-200/80',
    filter: 'none'
  },
  sepia: {
    bg: '#f7f1e5',
    text: '#3b2f2f',
    border: 'border-amber-900/10',
    filter: 'none'
  },
  dark: {
    bg: '#141822',
    text: '#e2e8f0',
    border: 'border-white/10',
    filter: 'invert(0.88) hue-rotate(180deg) brightness(0.95) contrast(0.92)'
  }
};
