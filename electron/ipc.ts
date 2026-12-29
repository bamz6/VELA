import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  shell,
} from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { pathToFileURL } from 'url';
import {
  getFileToTokenMap,
  getIsRendererReady,
  getMainWindow,
  getPendingOpenPayloads,
  getRecentDocuments,
  getTokenToFileMap,
  setIsRendererReady,
  shiftPendingOpenPayload,
  OpenFilePayload,
  UUID_REGEX,
} from './state';
import { isAuthorizedSender } from './security';
import { checkFileExists, isValidPdfPath } from './paths';
import { registerFileToken } from './fileTokens';
import {
  clearRecentDocuments,
  recordRecentDocument,
  saveRecentDocsToDisk,
} from './recentDocs';
import { updateTrayAndDock } from './tray';
import { writeToLog } from './logger';
import { queueStoreWrite, readStore, doWrite, backupStoreFile } from './store';

const fsPromises = fs.promises;

let storeFlushedResolver: (() => void) | null = null;

export function notifyStoreFlushed(): void {
  if (storeFlushedResolver) {
    storeFlushedResolver();
    storeFlushedResolver = null;
  }
}

export function waitForStoreFlushed(timeoutMs = 1500): Promise<void> {
  return new Promise((resolve) => {
    storeFlushedResolver = resolve;
    setTimeout(() => {
      if (storeFlushedResolver) {
        storeFlushedResolver = null;
        resolve();
      }
    }, timeoutMs);
  });
}

export function registerIpcHandlers(deps?: {
  createWindow?: () => Promise<void>;
  handleTrayOpenFile?: () => Promise<void>;
}): void {
  // Store flush confirmation from renderer
  ipcMain.on('store-flushed', (event) => {
    if (!isAuthorizedSender(event)) return;
    notifyStoreFlushed();
  });

  // Window controls
  ipcMain.on('window-minimize', (event) => {
    if (!isAuthorizedSender(event)) return;
    const win = BrowserWindow.fromWebContents(event.sender);
    win?.minimize();
  });

  ipcMain.on('window-maximize', (event) => {
    if (!isAuthorizedSender(event)) return;
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
  });

  ipcMain.on('window-close', (event) => {
    if (!isAuthorizedSender(event)) return;
    const win = BrowserWindow.fromWebContents(event.sender);
    win?.close();
  });

  ipcMain.on('window-fullscreen', (event) => {
    if (!isAuthorizedSender(event)) return;
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    win.setFullScreen(!win.isFullScreen());
  });

  // Signal from React app that components are mounted and listeners are registered
  ipcMain.on('renderer-ready', (event) => {
    if (!isAuthorizedSender(event)) return;
    setIsRendererReady(true);
    const mainWindow = getMainWindow();
    const pendingOpenPayloads = getPendingOpenPayloads();
    while (pendingOpenPayloads.length > 0) {
      const payload = shiftPendingOpenPayload();
      if (payload && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('open-file', payload);
      }
    }
  });

  // Revoke token and clean bi-directional lookup maps
  ipcMain.on('revoke-file-token', (event, token: string) => {
    if (!isAuthorizedSender(event)) return;
    const tokenToFileMap = getTokenToFileMap();
    const fileToTokenMap = getFileToTokenMap();
    if (typeof token === 'string' && UUID_REGEX.test(token) && tokenToFileMap.has(token)) {
      const filePath = tokenToFileMap.get(token);
      if (filePath) {
        fileToTokenMap.delete(filePath.toLowerCase());
      }
      tokenToFileMap.delete(token);
    }
  });

  // RAM telemetry readout (app.getAppMetrics())
  ipcMain.handle('get-app-metrics', (event) => {
    if (!isAuthorizedSender(event)) return { byType: {}, totalMb: 0 };
    try {
      const metrics = app.getAppMetrics();
      const byType: Record<string, number> = {};
      let totalKb = 0;

      for (const m of metrics) {
        const memKb = m.memory ? (m.memory.workingSetSize || 0) : 0;
        totalKb += memKb;
        byType[m.type] = (byType[m.type] || 0) + Math.round(memKb / 1024);
      }

      const totalMb = Math.round(totalKb / 1024);
      return { byType, totalMb };
    } catch {
      return { byType: {}, totalMb: 0 };
    }
  });

  // Asynchronous Persistent Store (vela-data.json)
  ipcMain.handle('store-read', async (event) => {
    if (!isAuthorizedSender(event)) return null;
    try {
      const userDataPath = app.getPath('userData');
      return await readStore(userDataPath, writeToLog);
    } catch {
      return null;
    }
  });

  ipcMain.handle('store-write', async (event, dataStr: string) => {
    if (!isAuthorizedSender(event)) return { success: false, error: 'UNAUTHORIZED' };
    if (typeof dataStr !== 'string' || dataStr.length > 50 * 1024 * 1024) {
      return { success: false, error: 'INVALID_DATA' };
    }
    try {
      const userDataPath = app.getPath('userData');
      return await queueStoreWrite(userDataPath, dataStr, writeToLog);
    } catch (err: any) {
      writeToLog('ERROR', 'store-write failed', err);
      return { success: false, error: err?.message || String(err) };
    }
  });

  // Backup store before factory reset
  ipcMain.handle('backup-store', async (event): Promise<{ ok: boolean; path?: string; error?: string }> => {
    if (!isAuthorizedSender(event)) return { ok: false, error: 'UNAUTHORIZED' };
    try {
      const userDataPath = app.getPath('userData');
      return await backupStoreFile(userDataPath, writeToLog);
    } catch (err: any) {
      writeToLog('ERROR', 'backup-store failed', err);
      return { ok: false, error: err?.message || String(err) };
    }
  });

  // Native Open File Dialog
  ipcMain.handle('dialog-open-file', async (event): Promise<OpenFilePayload | null> => {
    if (!isAuthorizedSender(event)) return null;
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return null;

    const result = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    const filePath = result.filePaths[0];
    const reg = await registerFileToken(filePath);
    if (!reg) return null;

    await recordRecentDocument(filePath, undefined, () => updateTrayAndDock(deps?.createWindow));

    return {
      filePath,
      filename: path.basename(filePath),
      token: reg.token,
      url: reg.url,
      fileSize: reg.fileSize,
    };
  });

  // Open specific file path with asynchronous validation
  ipcMain.handle('open-path', async (event, filePath: string) => {
    if (!isAuthorizedSender(event)) {
      return { error: 'UNAUTHORIZED' };
    }
    if (!isValidPdfPath(filePath)) {
      return { error: 'INVALID_PATH' };
    }
    try {
      const resolved = path.resolve(filePath);
      if (!(await checkFileExists(resolved))) {
        return { error: 'FILE_NOT_FOUND', filePath };
      }
      const stat = await fsPromises.stat(resolved);
      if (!stat.isFile()) {
        return { error: 'INVALID_FILE_TYPE', filePath };
      }
      const reg = await registerFileToken(resolved);
      if (!reg) {
        return { error: 'INVALID_FILE_TYPE', filePath };
      }
      await recordRecentDocument(resolved, undefined, () => updateTrayAndDock(deps?.createWindow));
      return {
        filePath: resolved,
        filename: path.basename(resolved),
        token: reg.token,
        url: reg.url,
        fileSize: reg.fileSize,
      };
    } catch {
      return { error: 'INVALID_PATH' };
    }
  });

  // Synchronize recent documents from UI (Async)
  ipcMain.handle('sync-recent-docs', async (event, docs: any[]) => {
    if (!isAuthorizedSender(event)) return { success: false, count: 0 };
    if (Array.isArray(docs)) {
      let recentDocuments = getRecentDocuments();
      for (const d of docs) {
        if (d && typeof d.filePath === 'string' && isValidPdfPath(d.filePath)) {
          const resolved = path.resolve(d.filePath);
          if (await checkFileExists(resolved)) {
            const existingIdx = recentDocuments.findIndex(
              (r) => path.resolve(r.filePath).toLowerCase() === resolved.toLowerCase()
            );
            if (existingIdx >= 0) {
              if (d.title) recentDocuments[existingIdx].title = d.title;
              if (d.totalPages) recentDocuments[existingIdx].totalPages = d.totalPages;
              if (d.lastOpenedTimestamp) recentDocuments[existingIdx].lastOpenedTimestamp = d.lastOpenedTimestamp;
            } else {
              recentDocuments.push({
                id: d.id || crypto.randomUUID(),
                title: d.title || path.basename(resolved, '.pdf'),
                filename: d.filename || path.basename(resolved),
                filePath: resolved,
                totalPages: d.totalPages,
                lastOpenedTimestamp: d.lastOpenedTimestamp || Date.now(),
              });
            }
          }
        }
      }
      recentDocuments.sort((a, b) => (b.lastOpenedTimestamp || 0) - (a.lastOpenedTimestamp || 0));
      if (recentDocuments.length > 12) {
        recentDocuments = recentDocuments.slice(0, 12);
      }
      await saveRecentDocsToDisk(recentDocuments);
      updateTrayAndDock(deps?.createWindow);
      return { success: true, count: recentDocuments.length };
    }
    return { success: false, count: getRecentDocuments().length };
  });

  // Clear recent documents (Async)
  ipcMain.handle('clear-recent-docs', async (event) => {
    if (!isAuthorizedSender(event)) return { success: false };
    await clearRecentDocuments(() => updateTrayAndDock(deps?.createWindow));
    return { success: true };
  });

  // Register an opened file path (drag-and-drop or recent library selection)
  ipcMain.handle('register-file-path', async (event, filePath: string): Promise<OpenFilePayload | null> => {
    if (!isAuthorizedSender(event)) return null;
    if (!isValidPdfPath(filePath)) {
      return null;
    }
    const reg = await registerFileToken(filePath);
    if (!reg) return null;
    await recordRecentDocument(filePath, undefined, () => updateTrayAndDock(deps?.createWindow));
    return {
      filePath: path.resolve(filePath),
      filename: path.basename(filePath),
      token: reg.token,
      url: reg.url,
      fileSize: reg.fileSize,
    };
  });

  // Print PDF Dialog & System Fallback
  ipcMain.handle(
    'print-pdf',
    async (event, token: string): Promise<{ success: boolean; error?: string; fallback?: boolean }> => {
      if (!isAuthorizedSender(event)) return { success: false, error: 'UNAUTHORIZED' };
      if (!UUID_REGEX.test(token)) {
        return { success: false, error: 'INVALID_TOKEN' };
      }

      const tokenToFileMap = getTokenToFileMap();
      const filePath = tokenToFileMap.get(token);
      if (!filePath || !(await checkFileExists(filePath))) {
        return { success: false, error: 'FILE_NOT_FOUND' };
      }

      return new Promise((resolve) => {
        const fallbackToSystemViewer = async () => {
          try {
            await shell.openPath(filePath);
            resolve({ success: true, fallback: true });
          } catch (err: any) {
            resolve({ success: false, error: err?.message || String(err) });
          }
        };

        try {
          const printWin = new BrowserWindow({
            show: false,
            webPreferences: {
              nodeIntegration: false,
              contextIsolation: true,
              sandbox: true,
            },
          });

          let isSettled = false;
          const timeoutGuard = setTimeout(() => {
            if (!isSettled) {
              isSettled = true;
              try {
                if (!printWin.isDestroyed()) printWin.destroy();
              } catch {}
              fallbackToSystemViewer();
            }
          }, 10000);

          printWin.webContents.on('did-finish-load', () => {
            printWin.webContents.print({ silent: false, printBackground: true }, (success, failureReason) => {
              clearTimeout(timeoutGuard);
              if (!isSettled) {
                isSettled = true;
                try {
                  if (!printWin.isDestroyed()) printWin.destroy();
                } catch {}
                if (!success && failureReason && failureReason !== 'cancelled') {
                  fallbackToSystemViewer();
                } else {
                  resolve({ success });
                }
              }
            });
          });

          printWin.webContents.on('did-fail-load', () => {
            clearTimeout(timeoutGuard);
            if (!isSettled) {
              isSettled = true;
              try {
                if (!printWin.isDestroyed()) printWin.destroy();
              } catch {}
              fallbackToSystemViewer();
            }
          });

          const fileUrl = pathToFileURL(filePath).href;
          printWin.loadURL(fileUrl).catch(() => {
            clearTimeout(timeoutGuard);
            if (!isSettled) {
              isSettled = true;
              try {
                if (!printWin.isDestroyed()) printWin.destroy();
              } catch {}
              fallbackToSystemViewer();
            }
          });
        } catch {
          fallbackToSystemViewer();
        }
      });
    }
  );

  // Native Save File Dialog for PDF exports (e.g. Export with Notes)
  ipcMain.handle(
    'dialog-save-pdf',
    async (
      event,
      payload: { defaultName: string; dataBase64: string }
    ): Promise<{ success: boolean; filePath?: string; canceled?: boolean; error?: string }> => {
      if (!isAuthorizedSender(event)) return { success: false, error: 'UNAUTHORIZED' };
      const win = BrowserWindow.fromWebContents(event.sender);
      if (!win) return { success: false, error: 'NO_WINDOW' };

      const { defaultName, dataBase64 } = payload;
      if (!dataBase64 || typeof dataBase64 !== 'string') {
        return { success: false, error: 'INVALID_DATA' };
      }

      const result = await dialog.showSaveDialog(win, {
        title: 'Export with Notes',
        defaultPath: defaultName || 'page-with-notes.pdf',
        filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
      });

      if (result.canceled || !result.filePath) {
        return { success: false, canceled: true };
      }

      try {
        const buffer = Buffer.from(dataBase64, 'base64');
        await fsPromises.writeFile(result.filePath, buffer);
        return { success: true, filePath: result.filePath };
      } catch (err: any) {
        writeToLog('ERROR', 'dialog-save-pdf write failed', err);
        return { success: false, error: err?.message || String(err) };
      }
    }
  );

  // Native Save File Dialog for Text / Markdown exports
  ipcMain.handle(
    'dialog-save-text',
    async (
      event,
      payload: { defaultName: string; content: string; filters?: { name: string; extensions: string[] }[] }
    ): Promise<{ success: boolean; filePath?: string; canceled?: boolean; error?: string }> => {
      if (!isAuthorizedSender(event)) return { success: false, error: 'UNAUTHORIZED' };
      const win = BrowserWindow.fromWebContents(event.sender);
      if (!win) return { success: false, error: 'NO_WINDOW' };

      const { defaultName, content, filters } = payload;
      if (typeof content !== 'string') {
        return { success: false, error: 'INVALID_DATA' };
      }

      const result = await dialog.showSaveDialog(win, {
        title: 'Export Notes & Highlights',
        defaultPath: defaultName || 'VELA-Notes-Export.md',
        filters: filters || [{ name: 'Markdown Document', extensions: ['md', 'markdown'] }],
      });

      if (result.canceled || !result.filePath) {
        return { success: false, canceled: true };
      }

      try {
        await fsPromises.writeFile(result.filePath, content, 'utf-8');
        return { success: true, filePath: result.filePath };
      } catch (err: any) {
        writeToLog('ERROR', 'dialog-save-text write failed', err);
        return { success: false, error: err?.message || String(err) };
      }
    }
  );

  // Native Save File Dialog for Annotations JSON Export
  ipcMain.handle(
    'export-annotations',
    async (
      event,
      payload: { defaultName?: string; content: string }
    ): Promise<{ ok: boolean; path?: string; canceled?: boolean; error?: string }> => {
      if (!isAuthorizedSender(event)) return { ok: false, error: 'UNAUTHORIZED' };
      const win = BrowserWindow.fromWebContents(event.sender);
      if (!win) return { ok: false, error: 'NO_WINDOW' };

      const { defaultName, content } = payload || {};
      if (typeof content !== 'string' || content.length > 50 * 1024 * 1024) {
        return { ok: false, error: 'INVALID_DATA' };
      }

      const today = new Date().toISOString().slice(0, 10);
      const filename = defaultName || `vela-reading-notes-${today}.json`;

      const result = await dialog.showSaveDialog(win, {
        title: 'Export Annotations',
        defaultPath: filename,
        filters: [{ name: 'JSON Document', extensions: ['json'] }],
      });

      if (result.canceled || !result.filePath) {
        return { ok: false, canceled: true };
      }

      try {
        await fsPromises.writeFile(result.filePath, content, 'utf-8');
        return { ok: true, path: result.filePath };
      } catch (err: any) {
        writeToLog('ERROR', 'export-annotations write failed', err);
        return { ok: false, error: err?.message || String(err) };
      }
    }
  );
}
