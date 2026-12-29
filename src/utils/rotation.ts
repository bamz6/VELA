import type { RotationAngle } from '../types';

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const VALID_ROTATIONS = new Set<number>([0, 90, 180, 270]);

/**
 * Normalizes any angle in degrees to one of the canonical right angles: 0, 90, 180, or 270.
 */
export function normalizeRotation(deg: number): RotationAngle {
  if (!Number.isFinite(deg)) return 0;
  const snapped = Math.round(deg / 90) * 90;
  const mod = ((snapped % 360) + 360) % 360;
  return (VALID_ROTATIONS.has(mod) ? mod : 0) as RotationAngle;
}

/**
 * Safely validates a potentially untrusted rotation value read from storage.
 */
export function validateRotation(value: unknown): RotationAngle {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return normalizeRotation(value);
}

/**
 * Safely validates a pageRotations record read from storage, dropping zero/invalid entries.
 */
export function validatePageRotations(value: unknown): Record<number, RotationAngle> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: Record<number, RotationAngle> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const pageNum = Number(key);
    if (!Number.isInteger(pageNum) || pageNum < 1) continue;
    const angle = validateRotation(val);
    if (angle !== 0) {
      result[pageNum] = angle;
    }
  }
  return result;
}

/**
 * Applies a +90 (CW) or -90 (CCW) step to an existing rotation angle.
 */
export function rotateAngle(
  current: RotationAngle | undefined,
  delta: 90 | -90
): RotationAngle {
  return normalizeRotation((current ?? 0) + delta);
}

/**
 * Returns the combined user rotation (document rotation + per-page override) for a page.
 */
export function getEffectivePageRotation(
  documentRotation: RotationAngle | undefined,
  pageRotations: Record<number, RotationAngle> | undefined,
  pageNumber: number
): RotationAngle {
  const docRot = validateRotation(documentRotation);
  const pageRot = validateRotation(pageRotations?.[pageNumber]);
  return normalizeRotation(docRot + pageRot);
}

/**
 * Combines the PDF page's inherent /Rotate value with the user's rotation angle for PDF.js getViewport.
 */
export function getPdfViewportRotation(
  nativePageRotate: number,
  userRotation: RotationAngle
): number {
  return normalizeRotation((nativePageRotate || 0) + userRotation);
}

/**
 * Returns viewport width & height after applying a user rotation to canonical 0° dimensions.
 * Swaps width and height for 90° and 270°.
 */
export function getRotatedDimensions(
  width: number,
  height: number,
  userRotation: RotationAngle
): { width: number; height: number } {
  const rot = normalizeRotation(userRotation);
  if (rot === 90 || rot === 270) {
    return { width: height, height: width };
  }
  return { width, height };
}

/**
 * Transforms a normalized (0..1) annotation rect from canonical 0° page coordinates
 * into the displayed coordinates of a page rotated clockwise by `userRotation`.
 */
export function rotateNormalizedRect(
  rect: NormalizedRect,
  userRotation: RotationAngle
): NormalizedRect {
  const rot = normalizeRotation(userRotation);
  const clamp = (v: number) => Math.max(0, Math.min(1, v));

  switch (rot) {
    case 90:
      return {
        x: clamp(1 - (rect.y + rect.height)),
        y: clamp(rect.x),
        width: clamp(rect.height),
        height: clamp(rect.width),
      };
    case 180:
      return {
        x: clamp(1 - (rect.x + rect.width)),
        y: clamp(1 - (rect.y + rect.height)),
        width: clamp(rect.width),
        height: clamp(rect.height),
      };
    case 270:
      return {
        x: clamp(rect.y),
        y: clamp(1 - (rect.x + rect.width)),
        width: clamp(rect.height),
        height: clamp(rect.width),
      };
    default:
      return {
        x: clamp(rect.x),
        y: clamp(rect.y),
        width: clamp(rect.width),
        height: clamp(rect.height),
      };
  }
}

/**
 * Inverse-transforms a normalized (0..1) rect captured on a rotated page back into
 * canonical 0° page coordinates for persistent storage.
 */
export function inverseRotateNormalizedRect(
  rect: NormalizedRect,
  userRotation: RotationAngle
): NormalizedRect {
  return rotateNormalizedRect(rect, normalizeRotation(-userRotation));
}
