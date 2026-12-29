import { AppSettings } from '../types';

/**
 * Returns 'smooth' or 'auto' based on user settings and prefers-reduced-motion media query.
 * If smoothScrolling is disabled or the user prefers reduced motion, returns 'auto'.
 */
export function getScrollBehavior(
  settings?: Pick<AppSettings, 'smoothScrolling'> | { smoothScrolling?: boolean } | null
): 'smooth' | 'auto' {
  if (!settings || settings.smoothScrolling === false) {
    return 'auto';
  }

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReducedMotion) {
        return 'auto';
      }
    } catch {
      // Safe fallback on environments where matchMedia is mocked or throws
    }
  }

  return 'smooth';
}
