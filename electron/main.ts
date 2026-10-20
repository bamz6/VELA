/**
 * VELA Desktop PDF Reader - Electron Main Process
 * Fully typed, secure production-grade lifecycle & protocol handler
 * All disk operations use non-blocking fs.promises to preserve UI thread responsiveness.
 */

import {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  protocol,
  shell,
  Tray,
  Menu,
  nativeImage,
  screen
} from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { Readable } from 'stream';
import { pathToFileURL } from 'url';

const startupStartTime = performance.now();
const fsPromises = fs.promises;

// Set Windows Application User Model ID for notifications, taskbar grouping, and jump lists
if (process.platform === 'win32') {
  app.setAppUserModelId('com.vela.pdfreader');
}

// Support portable data storage next to the executable if run from portable wrapper
if (process.env.PORTABLE_EXECUTABLE_DIR) {
  const portableDataDir = path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'VELA-data');
  try {
    if (!fs.existsSync(portableDataDir)) {
      fs.mkdirSync(portableDataDir, { recursive: true });
    }
    app.setPath('userData', portableDataDir);
  } catch (err) {
    console.warn('[VELA] Could not configure portable data path:', err);
  }
}

// ==========================================
// Main Process Rotating Error Logging
// ==========================================
function getLogDir(): string {
  const dir = path.join(app.getPath('userData'), 'logs');
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  } catch {}
  return dir;
}

function writeToLog(level: string, message: string, error?: any): void {
  try {
    const logDir = getLogDir();
    const logFile = path.join(logDir, 'vela.log');
    const backupFile = path.join(logDir, 'vela.log.1');

    if (fs.existsSync(logFile)) {
      const stat = fs.statSync(logFile);
      if (stat.size > 1024 * 1024) {
        try {
          if (fs.existsSync(backupFile)) fs.unlinkSync(backupFile);
          fs.renameSync(logFile, backupFile);
        } catch {}
      }
    }

    const timestamp = new Date().toISOString();
    const errStr = error ? ` ${error.stack || error.message || String(error)}` : '';
    const line = `[${timestamp}] [${level}] ${message}${errStr}\n`;
    fs.appendFileSync(logFile, line, 'utf-8');
  } catch {}
}

// Global exception hooks
process.on('uncaughtException', (err) => writeToLog('FATAL', 'uncaughtException', err));
process.on('unhandledRejection', (reason) => writeToLog('ERROR', 'unhandledRejection', reason));

// Safe asynchronous file existence verification
async function checkFileExists(targetPath: string): Promise<boolean> {
  if (!targetPath || typeof targetPath !== 'string') return false;
  try {
    await fsPromises.access(targetPath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function isValidPdfPath(p: any): boolean {
  if (typeof p !== 'string' || !p.trim() || p.includes('\0') || p.length > 4096) return false;
  return p.toLowerCase().endsWith('.pdf');
}

// ==========================================
// 1. Protocol Registration & Privileges
// Must be registered before app.whenReady()
// ==========================================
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

// ==========================================
// Types & Tokenized File Abstraction
// ==========================================
interface FileTokenResult {
  token: string;
  url: string;
  fileSize: string;
}

interface OpenFilePayload {
  filePath: string;
  filename: string;
  token: string;
  url: string;
  fileSize: string;
}

export interface RecentDocumentEntry {
  id: string;
  title: string;
  filename: string;
  filePath: string;
  totalPages?: number;
  lastOpenedTimestamp?: number;
}

interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized: boolean;
}

const DEFAULT_WINDOW_STATE: WindowState = {
  width: 1400,
  height: 900,
  isMaximized: false,
};

// In-memory Maps: Bi-directional Token <-> Real File Path (protects filesystem privacy & deduplicates)
const tokenToFileMap = new Map<string, string>();
const fileToTokenMap = new Map<string, string>();
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Pending payloads queue for startup CLI / "Open with" file
const pendingOpenPayloads: OpenFilePayload[] = [];
let isRendererReady = false;
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let recentDocuments: RecentDocumentEntry[] = [];

// ==========================================
// Window State Persistence (Async)
// ==========================================
function getWindowStateFilePath(): string {
  try {
    return path.join(app.getPath('userData'), 'window-state.json');
  } catch {
    return path.join(__dirname, 'window-state.json');
  }
}

async function loadWindowState(): Promise<WindowState> {
  try {
    const stateFile = getWindowStateFilePath();
    const exists = await checkFileExists(stateFile);
    if (exists) {
      const raw = await fsPromises.readFile(stateFile, 'utf-8');
      const data = JSON.parse(raw);
      if (data && typeof data.width === 'number' && typeof data.height === 'number') {
        if (typeof data.x === 'number' && typeof data.y === 'number') {
          const displays = screen.getAllDisplays();
          const isVisible = displays.some((display) => {
            const { x, y, width, height } = display.bounds;
            return (
              data.x >= x - 20 &&
              data.y >= y - 20 &&
              data.x + 50 <= x + width &&
              data.y + 50 <= y + height
            );
          });
          if (!isVisible) {
            delete data.x;
            delete data.y;
          }
        }
        return {
          ...DEFAULT_WINDOW_STATE,
          ...data,
          width: Math.max(900, data.width),
          height: Math.max(600, data.height),
        };
      }
    }
  } catch {}
  return { ...DEFAULT_WINDOW_STATE };
}

async function saveWindowState(): Promise<void> {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const isMax = mainWindow.isMaximized();
    let bounds: { x: number; y: number; width: number; height: number };
    if (isMax) {
      bounds = mainWindow.getNormalBounds();
    } else {
      bounds = mainWindow.getBounds();
    }
    const state: WindowState = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized: isMax,
    };
    await fsPromises.writeFile(getWindowStateFilePath(), JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[VELA] Failed to save window state:', err);
  }
}

// ==========================================
// Asynchronous Token Registration & Deduplication
// ==========================================
async function registerFileToken(rawPath: string): Promise<FileTokenResult | null> {
  if (typeof rawPath !== 'string' || !rawPath.trim() || rawPath.includes('\0') || rawPath.length > 4096) {
    return null;
  }
  try {
    const resolvedPath = path.resolve(rawPath);
    if (!resolvedPath.toLowerCase().endsWith('.pdf')) {
      return null;
    }

    // Check if token already exists for this exact path (deduplication)
    const normKey = resolvedPath.toLowerCase();
    const existingToken = fileToTokenMap.get(normKey);
    if (existingToken && tokenToFileMap.has(existingToken)) {
      try {
        const stat = await fsPromises.stat(resolvedPath);
        if (stat.isFile()) {
          const sizeMb = (stat.size / (1024 * 1024)).toFixed(1);
          return {
            token: existingToken,
            url: `vela-file://${existingToken}`,
            fileSize: `${sizeMb} MB`,
          };
        }
      } catch {}
    }

    const stat = await fsPromises.stat(resolvedPath);
    if (!stat.isFile()) {
      return null;
    }
    const token = crypto.randomUUID();
    tokenToFileMap.set(token, resolvedPath);
    fileToTokenMap.set(normKey, token);
    const sizeMb = (stat.size / (1024 * 1024)).toFixed(1);
    return {
      token,
      url: `vela-file://${token}`,
      fileSize: `${sizeMb} MB`,
    };
  } catch {
    return null;
  }
}

/**
 * Searches CLI argument list asynchronously for all valid existing PDF file paths.
 * Supports quotes, spaces, non-ASCII/Arabic characters, and UNC paths.
 */
async function findPdfArgs(args: string[]): Promise<string[]> {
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

async function queueOrSendPdf(filePath: string): Promise<void> {
  try {
    const resolved = path.resolve(filePath);
    const reg = await registerFileToken(resolved);
    if (!reg) return;

    await recordRecentDocument(resolved);

    const payload: OpenFilePayload = {
      filePath: resolved,
      filename: path.basename(resolved),
      token: reg.token,
      url: reg.url,
      fileSize: reg.fileSize,
    };

    if (isRendererReady && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('open-file', payload);
    } else {
      pendingOpenPayloads.push(payload);
    }
  } catch (err) {
    console.error('[VELA] Failed to queue or send PDF:', err);
  }
}

// ==========================================
// Recent Documents & Windows Jump List
// ==========================================
function getRecentDocsFilePath(): string {
  try {
    const userDataPath = app.getPath('userData');
    return path.join(userDataPath, 'vela-recent-docs.json');
  } catch {
    return path.join(__dirname, 'vela-recent-docs.json');
  }
}

async function loadRecentDocsFromDisk(): Promise<RecentDocumentEntry[]> {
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
    console.warn('[VELA] Could not read recent docs from disk:', err);
  }
  return [];
}

async function saveRecentDocsToDisk(docs: RecentDocumentEntry[]): Promise<void> {
  try {
    const p = getRecentDocsFilePath();
    await fsPromises.writeFile(p, JSON.stringify(docs, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[VELA] Could not save recent docs to disk:', err);
  }
}

function setupWindowsJumpList(): void {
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
      console.warn('[VELA] Failed to configure Windows Jump List:', err);
    }
  }
}

async function recordRecentDocument(filePath: string, title?: string): Promise<void> {
  try {
    const resolved = path.resolve(filePath);
    if (!resolved.toLowerCase().endsWith('.pdf')) return;
    if (!(await checkFileExists(resolved))) return;
    const filename = path.basename(resolved);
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
    await saveRecentDocsToDisk(recentDocuments);
    updateTrayAndDock();
    if (app.isReady() && app.addRecentDocument) {
      app.addRecentDocument(resolved);
    }
  } catch (err) {
    console.warn('[VELA] Failed to record recent document:', err);
  }
}

async function clearRecentDocuments(): Promise<void> {
  recentDocuments = [];
  await saveRecentDocsToDisk(recentDocuments);
  updateTrayAndDock();
  if (app.clearRecentDocuments) {
    app.clearRecentDocuments();
  }
}

// ==========================================
// Tray & Dock Icon Resolution (Async & Cached)
// ==========================================
async function resolveTrayIcon(): Promise<Electron.NativeImage> {
  const candidatePaths = [
    path.join(__dirname, '../dist/tray-icon.png'),
    path.join(__dirname, '../public/tray-icon.png'),
    path.join(__dirname, '../build/icon.png'),
    path.join(__dirname, '../dist/favicon.svg'),
    path.join(__dirname, '../public/favicon.svg'),
    path.join(process.resourcesPath, 'app/dist/tray-icon.png'),
    path.join(process.resourcesPath, 'dist/tray-icon.png'),
  ];

  for (const candidate of candidatePaths) {
    if (await checkFileExists(candidate)) {
      try {
        const img = nativeImage.createFromPath(candidate);
        if (!img.isEmpty()) {
          return img.resize({ width: 16, height: 16 });
        }
      } catch {}
    }
  }

  // Pure 16x16 PNG fallback
  return nativeImage.createFromBuffer(
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAZklEQVR42mNkQAO3du7/z8DAwMCIRzE2jKwAWTFWEVwGY5PBFkXoYnAZjE+MVYRuAMw2jE2MVDcglv/IinGag1gXIBuA13y4jUQXYFUA1khUDFUDYl0A04e1gWEXoFj74VOMDYDV/wEA04c3lT7vJ7cAAAAASUVORK5CYII=',
      'base64'
    )
  );
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
  } else {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  }
}

async function openRecentDocument(doc: RecentDocumentEntry): Promise<void> {
  try {
    if (!doc.filePath) return;
    if (!(await checkFileExists(doc.filePath))) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        dialog.showMessageBox(mainWindow, {
          type: 'warning',
          title: 'File Not Found',
          message: `The PDF document "${doc.filename}" could not be found.`,
          detail: doc.filePath,
        });
      }
      recentDocuments = recentDocuments.filter((d) => d.filePath !== doc.filePath);
      await saveRecentDocsToDisk(recentDocuments);
      updateTrayAndDock();
      return;
    }

    if (!mainWindow || mainWindow.isDestroyed()) {
      await createWindow();
    } else {
      showMainWindow();
    }
    await queueOrSendPdf(doc.filePath);
  } catch (err) {
    console.error('[VELA] Failed to open recent document:', err);
  }
}

async function handleTrayOpenFile(): Promise<void> {
  showMainWindow();
  if (!mainWindow) return;

  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
  });

  if (!result.canceled && result.filePaths.length > 0) {
    for (const filePath of result.filePaths) {
      await queueOrSendPdf(filePath);
    }
  }
}

function updateTrayAndDock(): void {
  const recentItems: Electron.MenuItemConstructorOptions[] = recentDocuments.length > 0
    ? recentDocuments.map((doc) => {
        const displayLabel = doc.title
          ? (doc.title.length > 38 ? `${doc.title.slice(0, 38)}...` : doc.title)
          : doc.filename;
        return {
          label: displayLabel,
          toolTip: doc.filePath,
          click: () => {
            openRecentDocument(doc);
          },
        };
      })
    : [{ label: 'No Recent Files', enabled: false }];

  recentItems.push(
    { type: 'separator' },
    {
      label: 'Clear Recent Files',
      enabled: recentDocuments.length > 0,
      click: () => {
        clearRecentDocuments();
      },
    }
  );

  const contextMenuTemplate: Electron.MenuItemConstructorOptions[] = [
    {
      label: 'VELA PDF Reader',
      enabled: false,
    },
    {
      label: 'Open VELA Window',
      click: () => showMainWindow(),
    },
    { type: 'separator' },
    {
      label: 'Recent Files',
      submenu: recentItems,
    },
    { type: 'separator' },
    {
      label: 'Open PDF...',
      accelerator: 'CmdOrCtrl+O',
      click: () => handleTrayOpenFile(),
    },
    { type: 'separator' },
    {
      label: 'Quit VELA',
      accelerator: 'CmdOrCtrl+Q',
      click: () => app.quit(),
    },
  ];

  const contextMenu = Menu.buildFromTemplate(contextMenuTemplate);

  if (tray) {
    tray.setContextMenu(contextMenu);
  }

  // macOS Dock menu
  if (process.platform === 'darwin' && app.dock) {
    const dockMenuTemplate: Electron.MenuItemConstructorOptions[] = [
      {
        label: 'Recent Files',
        submenu: recentItems,
      },
      {
        label: 'Open PDF...',
        click: () => handleTrayOpenFile(),
      },
    ];
    app.dock.setMenu(Menu.buildFromTemplate(dockMenuTemplate));
  }
}

async function initTray(): Promise<void> {
  if (tray) return;
  try {
    const icon = await resolveTrayIcon();
    tray = new Tray(icon);
    tray.setToolTip('VELA PDF Reader');
    tray.on('click', () => showMainWindow());
    tray.on('double-click', () => showMainWindow());
    updateTrayAndDock();
  } catch (err) {
    console.warn('[VELA] Could not initialize system tray:', err);
  }
}

function setupApplicationMenu(): void {
  if (process.platform === 'darwin') {
    const template: Electron.MenuItemConstructorOptions[] = [
      {
        label: app.name || 'VELA',
        submenu: [
          { role: 'about' },
          { type: 'separator' },
          { role: 'services' },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { role: 'quit' },
        ],
      },
      {
        label: 'File',
        submenu: [
          {
            label: 'Open PDF...',
            accelerator: 'CmdOrCtrl+O',
            click: () => handleTrayOpenFile(),
          },
          {
            label: 'Recent Files',
            submenu: recentDocuments.length > 0
              ? recentDocuments.map((doc) => ({
                  label: doc.title || doc.filename,
                  click: () => {
                    openRecentDocument(doc);
                  },
                }))
              : [{ label: 'No Recent Files', enabled: false }],
          },
          { type: 'separator' },
          { role: 'close' },
        ],
      },
      {
        label: 'Edit',
        submenu: [
          { role: 'undo' },
          { role: 'redo' },
          { type: 'separator' },
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'selectAll' },
        ],
      },
      {
        label: 'View',
        submenu: [
          { role: 'reload' },
          { role: 'forceReload' },
          { role: 'toggleDevTools' },
          { type: 'separator' },
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { type: 'separator' },
          { role: 'togglefullscreen' },
        ],
      },
      {
        label: 'Window',
        submenu: [
          { role: 'minimize' },
          { role: 'zoom' },
          { type: 'separator' },
          { role: 'front' },
        ],
      },
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  } else {
    // Frameless window handles custom window controls on Windows & Linux; hide native menu bar
    Menu.setApplicationMenu(null);
  }
}

// Helper to validate that IPC events originate from the authorized main window
function isAuthorizedSender(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (event.sender.id !== mainWindow.webContents.id) return false;
  const frameUrl = event.senderFrame?.url || '';
  const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000';
  return frameUrl.startsWith(devServerUrl) || frameUrl.startsWith('file://');
}

async function resolveWindowIcon(): Promise<string | undefined> {
  const candidatePaths = [
    path.join(__dirname, '../build/icon.ico'),
    path.join(__dirname, '../build/icon.png'),
    path.join(process.resourcesPath, 'build/icon.ico'),
    path.join(process.resourcesPath, 'build/icon.png'),
    path.join(process.resourcesPath, 'app/build/icon.ico'),
    path.join(process.resourcesPath, 'app/build/icon.png'),
  ];
  for (const candidate of candidatePaths) {
    if (await checkFileExists(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

// ==========================================
// Window Creation (Async State Loading)
// ==========================================
async function createWindow(): Promise<void> {
  const state = await loadWindowState();
  const windowIcon = await resolveWindowIcon();

  mainWindow = new BrowserWindow({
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

  if (state.isMaximized) {
    mainWindow.maximize();
  }

  // Display smoothly once rendered without white flash
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    const elapsed = Math.round(performance.now() - startupStartTime);
    writeToLog('INFO', `Window ready-to-show in ${elapsed}ms`);
  });

  // Window state debounced persistence
  let saveTimer: NodeJS.Timeout | null = null;
  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveWindowState, 500);
  };
  mainWindow.on('resize', scheduleSave);
  mainWindow.on('move', scheduleSave);
  mainWindow.on('close', saveWindowState);

  // Maximize / unmaximize change events
  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window-maximize-change', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window-maximize-change', false);
  });

  // Fullscreen change events
  mainWindow.on('enter-full-screen', () => {
    mainWindow?.webContents.send('window-fullscreen-change', true);
  });

  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents.send('window-fullscreen-change', false);
  });

  // Block any attempts to open popup windows or secondary windows; open valid web links in OS browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
        shell.openExternal(url);
      }
    } catch {}
    return { action: 'deny' };
  });

  // Navigation guard: allow only dev server origin in dev; in production allow only the exact URL of dist/index.html
  mainWindow.webContents.on('will-navigate', (event, navigationUrl) => {
    if (process.env.VITE_DEV_SERVER_URL) {
      try {
        const navOrigin = new URL(navigationUrl).origin;
        const devOrigin = new URL(process.env.VITE_DEV_SERVER_URL).origin;
        if (navOrigin === devOrigin) {
          return;
        }
      } catch {}
      event.preventDefault();
      return;
    }

    // In production, allow ONLY the exact URL of dist/index.html
    const exactProdUrl = pathToFileURL(path.resolve(__dirname, '../dist/index.html')).href;
    if (navigationUrl === exactProdUrl) {
      return;
    }

    // Block every other URL, including any other file:// URLs (e.g. dropped PDF files)
    event.preventDefault();
  });

  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  // Set isRendererReady = false on did-start-loading and navigation so queued files wait for renderer-ready
  mainWindow.webContents.on('did-start-loading', () => {
    isRendererReady = false;
  });

  // Deny all unnecessary permissions (camera, microphone, geolocation, etc.)
  const ses = mainWindow.webContents.session;
  ses.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  ses.setPermissionCheckHandler(() => false);

  // In production builds, disable developer shortcuts (F12, Ctrl+Shift+I)
  if (app.isPackaged) {
    mainWindow.webContents.on('before-input-event', (event, input) => {
      if (
        input.key === 'F12' ||
        (input.control && input.shift && (input.key.toLowerCase() === 'i' || input.key.toLowerCase() === 'r'))
      ) {
        event.preventDefault();
      }
    });
  }

  // Crash and responsiveness handlers
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    isRendererReady = false;
    writeToLog('CRASH', `render-process-gone: reason=${details.reason}, exitCode=${details.exitCode}`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      dialog
        .showMessageBox(mainWindow, {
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
            isRendererReady = false;
            mainWindow?.reload();
          } else {
            app.quit();
          }
        });
    }
  });

  mainWindow.on('unresponsive', () => {
    writeToLog('WARN', 'mainWindow became unresponsive');
  });

  // Load dev server or production built assets
  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
    app.quit();
  });
}

// Child process gone logging
app.on('child-process-gone', (_event, details) => {
  writeToLog('WARN', `child-process-gone: type=${details.type}, reason=${details.reason}`);
});

// Crash-safe shutdown: flush window state on before-quit
app.on('before-quit', async () => {
  try {
    await saveWindowState();
  } catch {}
});

// ==========================================
// Single-Instance Lock & Second-Instance
// ==========================================
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  // macOS / OS Open-With file association event
  app.on('open-file', async (event, filePath) => {
    event.preventDefault();
    if (isValidPdfPath(filePath)) {
      await queueOrSendPdf(filePath);
    }
  });

  app.on('second-instance', async (_event, commandLine) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.show();
      mainWindow.focus();

      if (commandLine.includes('--open-dialog')) {
        handleTrayOpenFile();
        return;
      }

      const secondPdfPaths = await findPdfArgs(commandLine);
      for (const p of secondPdfPaths) {
        await queueOrSendPdf(p);
      }
    }
  });

  // ==========================================
  // IPC Handlers: Window Controls & State
  // ==========================================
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
    isRendererReady = true;
    while (pendingOpenPayloads.length > 0) {
      const payload = pendingOpenPayloads.shift();
      if (payload && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('open-file', payload);
      }
    }
  });

  // Revoke token and clean bi-directional lookup maps
  ipcMain.on('revoke-file-token', (event, token: string) => {
    if (!isAuthorizedSender(event)) return;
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

  // ==========================================
  // Asynchronous Persistent Store (vela-data.json)
  // ==========================================
  ipcMain.handle('store-read', async (event) => {
    if (!isAuthorizedSender(event)) return null;
    try {
      const userDataPath = app.getPath('userData');
      const filePath = path.join(userDataPath, 'vela-data.json');
      if (!(await checkFileExists(filePath))) {
        return null;
      }
      const raw = await fsPromises.readFile(filePath, 'utf-8');
      return JSON.parse(raw);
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
      const filePath = path.join(userDataPath, 'vela-data.json');
      const tmpPath = path.join(userDataPath, 'vela-data.json.tmp');
      await fsPromises.writeFile(tmpPath, dataStr, 'utf-8');
      await fsPromises.rename(tmpPath, filePath);
      return { success: true };
    } catch (err: any) {
      writeToLog('ERROR', 'store-write failed', err);
      return { success: false, error: err?.message || String(err) };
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

    await recordRecentDocument(filePath);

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
      await recordRecentDocument(resolved);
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
      updateTrayAndDock();
      return { success: true, count: recentDocuments.length };
    }
    return { success: false, count: recentDocuments.length };
  });

  // Clear recent documents (Async)
  ipcMain.handle('clear-recent-docs', async (event) => {
    if (!isAuthorizedSender(event)) return { success: false };
    await clearRecentDocuments();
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
    await recordRecentDocument(filePath);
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

  // ==========================================
  // App Lifecycle & Protocol Setup
  // ==========================================
  app.whenReady().then(async () => {
    setupApplicationMenu();
    setupWindowsJumpList();

    // Asynchronously load recent documents and parse initial CLI args
    recentDocuments = await loadRecentDocsFromDisk();
    const initialPdfPaths = await findPdfArgs(process.argv);
    for (const p of initialPdfPaths) {
      await queueOrSendPdf(p);
    }

    if (process.argv.includes('--open-dialog')) {
      setTimeout(() => handleTrayOpenFile(), 400);
    }

    // 3. HTTP 206 Streaming Protocol Handler (vela-file://)
    protocol.handle('vela-file', async (request) => {
      try {
        const url = new URL(request.url);
        const rawToken = url.host || url.pathname.replace(/^\/+/, '');
        const token = rawToken.split('/')[0].split('?')[0];
        const filePath = tokenToFileMap.get(token);

        if (!filePath) {
          return new Response('File Not Found', { status: 404 });
        }

        if (!(await checkFileExists(filePath))) {
          return new Response('File Not Found', { status: 404 });
        }

        const stat = await fsPromises.stat(filePath);
        const fileSize = stat.size;

        if (fileSize === 0) {
          return new Response('Empty PDF File', { status: 400 });
        }

        if (request.method === 'HEAD') {
          return new Response(null, {
            status: 200,
            headers: {
              'Content-Type': 'application/pdf',
              'Content-Length': String(fileSize),
              'Accept-Ranges': 'bytes',
            },
          });
        }

        const rangeHeader = request.headers.get('range');
        if (rangeHeader) {
          const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
          if (match) {
            let start: number;
            let end: number;

            if (match[1] === '' && match[2] !== '') {
              const suffixLen = parseInt(match[2], 10);
              if (isNaN(suffixLen) || suffixLen <= 0) {
                return new Response('Range Not Satisfiable', {
                  status: 416,
                  headers: { 'Content-Range': `bytes */${fileSize}` },
                });
              }
              start = Math.max(0, fileSize - suffixLen);
              end = fileSize - 1;
            } else if (match[1] !== '' && match[2] === '') {
              start = parseInt(match[1], 10);
              end = fileSize - 1;
            } else if (match[1] !== '' && match[2] !== '') {
              start = parseInt(match[1], 10);
              end = parseInt(match[2], 10);
            } else {
              return new Response('Range Not Satisfiable', {
                status: 416,
                headers: { 'Content-Range': `bytes */${fileSize}` },
              });
            }

            if (
              isNaN(start) ||
              isNaN(end) ||
              start < 0 ||
              start >= fileSize ||
              end >= fileSize ||
              start > end
            ) {
              return new Response('Range Not Satisfiable', {
                status: 416,
                headers: { 'Content-Range': `bytes */${fileSize}` },
              });
            }

            const chunkSize = end - start + 1;
            const stream = fs.createReadStream(filePath, { start, end });
            const webStream = Readable.toWeb(stream) as ReadableStream<Uint8Array>;

            return new Response(webStream, {
              status: 206,
              statusText: 'Partial Content',
              headers: {
                'Content-Type': 'application/pdf',
                'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': String(chunkSize),
              },
            });
          }

          return new Response('Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${fileSize}` },
          });
        }

        const stream = fs.createReadStream(filePath);
        const webStream = Readable.toWeb(stream) as ReadableStream<Uint8Array>;

        return new Response(webStream, {
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Length': String(fileSize),
            'Accept-Ranges': 'bytes',
          },
        });
      } catch (err) {
        console.error('[vela-file] Streaming error:', err);
        return new Response('Internal Server Error', { status: 500 });
      }
    });

    await createWindow();
    await initTray();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      } else {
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
