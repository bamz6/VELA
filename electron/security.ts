import { app, BrowserWindow, shell } from 'electron';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { getMainWindow } from './state';

export function isAuthorizedSender(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean {
  const mainWindow = getMainWindow();
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (event.sender.id !== mainWindow.webContents.id) return false;
  const frameUrl = event.senderFrame?.url || '';
  const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000';
  return frameUrl.startsWith(devServerUrl) || frameUrl.startsWith('file://');
}

export function setupSecurityGuards(window: BrowserWindow): void {
  // Block any attempts to open popup windows or secondary windows; open valid web links in OS browser
  window.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
        shell.openExternal(url);
      }
    } catch {}
    return { action: 'deny' };
  });

  // Navigation guard: allow only dev server origin in dev; in production allow only the exact URL of dist/index.html
  window.webContents.on('will-navigate', (event, navigationUrl) => {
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

  window.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  // Deny all unnecessary permissions (camera, microphone, geolocation, etc.)
  const ses = window.webContents.session;
  ses.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  ses.setPermissionCheckHandler(() => false);

  // In production builds, disable developer shortcuts (F12, Ctrl+Shift+I)
  if (app.isPackaged) {
    window.webContents.on('before-input-event', (event, input) => {
      if (
        input.key === 'F12' ||
        (input.control && input.shift && (input.key.toLowerCase() === 'i' || input.key.toLowerCase() === 'r'))
      ) {
        event.preventDefault();
      }
    });
  }
}
