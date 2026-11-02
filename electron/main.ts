/**
 * VELA Desktop PDF Reader - Electron Main Process Entry
 * Orchestrates application lifecycle, window management, and single-instance locks.
 */

import { app, BrowserWindow, dialog, protocol } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { getMainWindow, setMainWindow, setIsRendererReady, setRecentDocuments, getStartupStartTime } from './state';
import { setupGlobalErrorHandlers, writeToLog } from './logger';
import { checkFileExists, findPdfArgs, isValidPdfPath } from './paths';
import { loadWindowState, saveWindowState } from './windowState';
import { queueOrSendPdf, registerVelaProtocolHandler } from './fileTokens';
import { loadRecentDocsFromDisk, setupWindowsJumpList } from './recentDocs';
import { handleTrayOpenFile, initTray, openRecentDocument, updateTrayAndDock } from './tray';
import { setupApplicationMenu } from './menu';
import { setupSecurityGuards } from './security';
import { registerIpcHandlers, waitForStoreFlushed } from './ipc';

// 1. App Identity & Windows User Model ID
if (process.platform === 'win32') {
  app.setAppUserModelId('com.vela.pdfreader');
}

// 2. Global Error Handlers & Portable Data Configuration
setupGlobalErrorHandlers();
if (process.env.PORTABLE_EXECUTABLE_DIR) {
  const portableDataDir = path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'VELA-data');
  try {
    if (!fs.existsSync(portableDataDir)) {
      fs.mkdirSync(portableDataDir, { recursive: true });
    }
    app.setPath('userData', portableDataDir);
  } catch (err) {
    writeToLog('WARN', 'Could not configure portable data path', err);
  }
}

// 3. Register Privileged Scheme (Must run before app.whenReady)
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'vela-file',
    privileges: {
      standard: true,
      secure: true,
      stream: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

async function resolveWindowIcon(): Promise<string | undefined> {
  const candidatePaths = [
    path.join(__dirname, '../build/icon.ico'),
    path.join(__dirname, '../build/icon.png'),
    path.join(process.resourcesPath, 'build/icon.ico'),
    path.join(process.resourcesPath, 'build/icon.png'),
  ];
  for (const candidate of candidatePaths) {
    if (await checkFileExists(candidate)) return candidate;
  }
  return undefined;
}

export async function createWindow(): Promise<void> {
  const state = await loadWindowState();
  const windowIcon = await resolveWindowIcon();

  const win = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0b0e14',
    frame: false,
    titleBarStyle: 'hidden',
    title: 'VELA',
    icon: windowIcon,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
    },
  });

  setMainWindow(win);

  if (state.isMaximized) {
    win.maximize();
  }

  win.once('ready-to-show', () => {
    win.show();
    const elapsed = Math.round(performance.now() - getStartupStartTime());
    writeToLog('INFO', `Window ready-to-show in ${elapsed}ms`);
  });

  // Window State Persistence
  let saveTimer: NodeJS.Timeout | null = null;
  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveWindowState, 500);
  };
  win.on('resize', scheduleSave);
  win.on('move', scheduleSave);
  win.on('close', async (event) => {
    if (!isStoreFlushed) {
      event.preventDefault();
      await flushRendererStoreAndProceed(win);
      win.close();
    }
  });

  // State Change Notification to Renderer
  win.on('maximize', () => win.webContents.send('window-maximize-change', true));
  win.on('unmaximize', () => win.webContents.send('window-maximize-change', false));
  win.on('enter-full-screen', () => win.webContents.send('window-fullscreen-change', true));
  win.on('leave-full-screen', () => win.webContents.send('window-fullscreen-change', false));

  // Security Guards & Permissions
  setupSecurityGuards(win);

  // Lifecycle & Crash Handlers
  win.webContents.on('did-start-loading', () => setIsRendererReady(false));
  win.webContents.on('render-process-gone', (_event, details) => {
    setIsRendererReady(false);
    writeToLog('CRASH', `render-process-gone: reason=${details.reason}, exitCode=${details.exitCode}`);
    if (!win.isDestroyed()) {
      dialog
        .showMessageBox(win, {
          type: 'error',
          title: 'VELA Error',
          message: 'VELA closed unexpectedly',
          detail: `The reading view encountered an error (${details.reason}).`,
          buttons: ['Reload', 'Quit'],
          defaultId: 0,
          cancelId: 1,
        })
        .then(({ response }) => {
          if (response === 0) {
            setIsRendererReady(false);
            win.reload();
          } else {
            app.quit();
          }
        });
    }
  });

  win.on('unresponsive', () => writeToLog('WARN', 'mainWindow became unresponsive'));

  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(path.join(__dirname, '../dist/index.html'));

  win.on('closed', () => {
    setMainWindow(null);
    app.quit();
  });
}

let isStoreFlushed = false;

async function flushRendererStoreAndProceed(targetWin?: BrowserWindow | null): Promise<void> {
  if (isStoreFlushed) return;
  isStoreFlushed = true;

  if (targetWin && !targetWin.isDestroyed()) {
    try {
      targetWin.webContents.send('flush-store');
      await waitForStoreFlushed(1500);
    } catch (err) {
      writeToLog('WARN', 'Error flushing renderer store', err);
    }
  }

  try {
    await saveWindowState();
  } catch (err) {
    writeToLog('WARN', 'Error saving window state on flush', err);
  }
}

// Child process gone logging
app.on('child-process-gone', (_event, details) => {
  writeToLog('WARN', `child-process-gone: type=${details.type}, reason=${details.reason}`);
});

app.on('before-quit', async (event) => {
  if (!isStoreFlushed) {
    event.preventDefault();
    const mainWindow = getMainWindow();
    await flushRendererStoreAndProceed(mainWindow);
    app.quit();
  }
});

// Single-Instance Lock
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('open-file', async (event, filePath) => {
    event.preventDefault();
    if (isValidPdfPath(filePath)) {
      await queueOrSendPdf(filePath, () => updateTrayAndDock(createWindow));
    }
  });

  app.on('second-instance', async (_event, commandLine) => {
    const mainWindow = getMainWindow();
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();

      if (commandLine.includes('--open-dialog')) {
        handleTrayOpenFile(createWindow);
        return;
      }

      const secondPdfPaths = await findPdfArgs(commandLine);
      for (const p of secondPdfPaths) {
        await queueOrSendPdf(p, () => updateTrayAndDock(createWindow));
      }
    }
  });

  app.whenReady().then(async () => {
    setupApplicationMenu(
      () => handleTrayOpenFile(createWindow),
      (doc) => openRecentDocument(doc, createWindow)
    );
    setupWindowsJumpList();

    // Load recent documents and parse startup arguments
    const diskDocs = await loadRecentDocsFromDisk();
    setRecentDocuments(diskDocs);

    const initialPdfPaths = await findPdfArgs(process.argv);
    for (const p of initialPdfPaths) {
      await queueOrSendPdf(p, () => updateTrayAndDock(createWindow));
    }

    if (process.argv.includes('--open-dialog')) {
      setTimeout(() => handleTrayOpenFile(createWindow), 400);
    }

    registerVelaProtocolHandler();
    registerIpcHandlers({ createWindow, handleTrayOpenFile: () => handleTrayOpenFile(createWindow) });

    await createWindow();
    await initTray(createWindow);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      } else {
        const mainWindow = getMainWindow();
        mainWindow?.show();
        mainWindow?.focus();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
