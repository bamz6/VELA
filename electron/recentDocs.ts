import { app } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import {
  getRecentDocuments,
  setRecentDocuments,
  RecentDocumentEntry,
} from './state';
import { checkFileExists } from './paths';
import { writeToLog } from './logger';

const fsPromises = fs.promises;

export function getRecentDocsFilePath(): string {
  try {
    const userDataPath = app.getPath('userData');
    return path.join(userDataPath, 'vela-recent-docs.json');
  } catch {
    return path.join(__dirname, 'vela-recent-docs.json');
  }
}

export async function loadRecentDocsFromDisk(): Promise<RecentDocumentEntry[]> {
  try {
    const p = getRecentDocsFilePath();
    const exists = await checkFileExists(p);
    if (exists) {
      const raw = await fsPromises.readFile(p, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const validated: RecentDocumentEntry[] = [];
        for (const d of parsed) {
          if (d && typeof d.filePath === 'string' && (await checkFileExists(d.filePath))) {
            validated.push(d);
          }
        }
        return validated;
      }
    }
  } catch (err) {
    writeToLog('WARN', 'Could not read recent docs from disk', err);
  }
  return [];
}

export async function saveRecentDocsToDisk(docs: RecentDocumentEntry[]): Promise<void> {
  try {
    const p = getRecentDocsFilePath();
    await fsPromises.writeFile(p, JSON.stringify(docs, null, 2), 'utf-8');
  } catch (err) {
    writeToLog('WARN', 'Could not save recent docs to disk', err);
  }
}

export function setupWindowsJumpList(): void {
  if (process.platform === 'win32') {
    try {
      app.setJumpList([
        {
          type: 'tasks',
          items: [
            {
              type: 'task',
              title: 'Open PDF...',
              program: process.execPath,
              args: '--open-dialog',
              iconPath: process.execPath,
              iconIndex: 0,
              description: 'Open a PDF file in VELA',
            },
          ],
        },
        {
          type: 'recent',
        },
      ]);
    } catch (err) {
      writeToLog('WARN', 'Failed to configure Windows Jump List', err);
    }
  }
}

export async function recordRecentDocument(
  filePath: string,
  title?: string,
  updateUiCallback?: () => void
): Promise<void> {
  try {
    const resolved = path.resolve(filePath);
    if (!resolved.toLowerCase().endsWith('.pdf')) return;
    if (!(await checkFileExists(resolved))) return;
    const filename = path.basename(resolved);
    let recentDocuments = getRecentDocuments();
    const existingIndex = recentDocuments.findIndex(
      (d) => path.resolve(d.filePath).toLowerCase() === resolved.toLowerCase()
    );
    const entry: RecentDocumentEntry = {
      id: existingIndex >= 0 ? recentDocuments[existingIndex].id : crypto.randomUUID(),
      title: title || (existingIndex >= 0 ? recentDocuments[existingIndex].title : filename.replace(/\.pdf$/i, '')),
      filename,
      filePath: resolved,
      lastOpenedTimestamp: Date.now(),
    };
    if (existingIndex >= 0) {
      recentDocuments.splice(existingIndex, 1);
    }
    recentDocuments.unshift(entry);
    if (recentDocuments.length > 12) {
      recentDocuments = recentDocuments.slice(0, 12);
    }
    setRecentDocuments(recentDocuments);
    await saveRecentDocsToDisk(recentDocuments);
    if (updateUiCallback) {
      updateUiCallback();
    }
    if (app.isReady() && app.addRecentDocument) {
      app.addRecentDocument(resolved);
    }
  } catch (err) {
    writeToLog('WARN', 'Failed to record recent document', err);
  }
}

export async function clearRecentDocuments(updateUiCallback?: () => void): Promise<void> {
  setRecentDocuments([]);
  await saveRecentDocsToDisk([]);
  if (updateUiCallback) {
    updateUiCallback();
  }
  if (app.clearRecentDocuments) {
    app.clearRecentDocuments();
  }
}
