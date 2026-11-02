import * as path from 'path';
import * as fs from 'fs';

const fsPromises = fs.promises;

export async function checkFileExists(targetPath: string): Promise<boolean> {
  if (!targetPath || typeof targetPath !== 'string') return false;
  try {
    await fsPromises.access(targetPath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function isValidPdfPath(p: any): boolean {
  if (typeof p !== 'string' || !p.trim() || p.includes('\0') || p.length > 4096) return false;
  return p.toLowerCase().endsWith('.pdf');
}

/**
 * Searches CLI argument list asynchronously for all valid existing PDF file paths.
 * Supports quotes, spaces, non-ASCII/Arabic characters, and UNC paths.
 */
export async function findPdfArgs(args: string[]): Promise<string[]> {
  const found: string[] = [];
  for (const rawArg of args) {
    if (!rawArg || typeof rawArg !== 'string') continue;
    const trimmed = rawArg.trim().replace(/^["']|["']$/g, '');
    if (trimmed.toLowerCase().endsWith('.pdf')) {
      try {
        const resolved = path.resolve(trimmed);
        if (await checkFileExists(resolved)) {
          if (!found.includes(resolved)) {
            found.push(resolved);
          }
        }
      } catch {
        // Skip path resolution errors and continue
      }
    }
  }
  return found;
}
