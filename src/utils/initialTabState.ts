import { AppSettings, DocumentItem, RotationAngle } from '../types';
import { validateRotation, validatePageRotations } from './rotation';

export interface SavedTabState {
  currentPage?: number;
  zoom?: number;
  viewMode?: 'continuous' | 'single' | 'spread';
  scrollTop?: number;
  rotation?: RotationAngle;
  pageRotations?: Record<number, RotationAngle>;
}

export interface ResolvedTabState {
  currentPage: number;
  zoom: number;
  viewMode: 'continuous' | 'single' | 'spread';
  scrollTop: number;
  rotation: RotationAngle;
  pageRotations: Record<number, RotationAngle>;
}

/**
 * Resolves initial tab state according to settings.rememberLastPosition:
 * - When ON (default): restores page, scroll position, zoom, and rotation per document/saved state.
 * - When OFF: resets to page 1, default zoom, default viewMode layout, 0 scroll, and 0 rotation.
 */
export function resolveInitialTabState(
  settings:
    | Pick<AppSettings, 'rememberLastPosition' | 'defaultZoom' | 'defaultViewMode'>
    | {
        rememberLastPosition?: boolean;
        defaultZoom?: number;
        defaultViewMode?: 'continuous' | 'single' | 'spread';
      }
    | null
    | undefined,
  doc?: Pick<DocumentItem, 'currentPage'> | null,
  savedState?: SavedTabState | null
): ResolvedTabState {
  const remember = settings?.rememberLastPosition ?? true;
  const defaultZoom = settings?.defaultZoom ?? 125;
  const defaultViewMode = settings?.defaultViewMode ?? 'continuous';

  if (!remember) {
    return {
      currentPage: 1,
      zoom: defaultZoom,
      viewMode: defaultViewMode,
      scrollTop: 0,
      rotation: 0,
      pageRotations: {},
    };
  }

  const page = savedState?.currentPage ?? doc?.currentPage ?? 1;
  const zoom = savedState?.zoom ?? defaultZoom;
  const viewMode = savedState?.viewMode ?? defaultViewMode;
  const scrollTop = savedState?.scrollTop ?? 0;
  const rotation = validateRotation(savedState?.rotation);
  const pageRotations = validatePageRotations(savedState?.pageRotations);

  return {
    currentPage: Math.max(1, page),
    zoom,
    viewMode,
    scrollTop: Math.max(0, scrollTop),
    rotation,
    pageRotations,
  };
}
