import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeImage,
  Tray,
} from 'electron';
import * as path from 'path';
import {
  getMainWindow,
  getRecentDocuments,
  getTray,
  setTray,
  RecentDocumentEntry,
} from './state';
import { checkFileExists } from './paths';
import { clearRecentDocuments, saveRecentDocsToDisk } from './recentDocs';
import { queueOrSendPdf } from './fileTokens';
import { writeToLog } from './logger';

export async function resolveTrayIcon(): Promise<Electron.NativeImage> {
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

export function showMainWindow(createWindowFn?: () => Promise<void>): void {
  const mainWindow = getMainWindow();
  if (!mainWindow || mainWindow.isDestroyed()) {
    if (createWindowFn) {
      createWindowFn();
    }
  } else {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  }
}

export async function openRecentDocument(
  doc: RecentDocumentEntry,
  createWindowFn?: () => Promise<void>
): Promise<void> {
  try {
    if (!doc.filePath) return;
    if (!(await checkFileExists(doc.filePath))) {
      const mainWindow = getMainWindow();
      if (mainWindow && !mainWindow.isDestroyed()) {
        dialog.showMessageBox(mainWindow, {
          type: 'warning',
          title: 'File Not Found',
          message: `The PDF document "${doc.filename}" could not be found.`,
          detail: doc.filePath,
        });
      }
      const filtered = getRecentDocuments().filter((d) => d.filePath !== doc.filePath);
      await saveRecentDocsToDisk(filtered);
      updateTrayAndDock(createWindowFn);
      return;
    }

    const mainWindow = getMainWindow();
    if (!mainWindow || mainWindow.isDestroyed()) {
      if (createWindowFn) {
        await createWindowFn();
      }
    } else {
      showMainWindow(createWindowFn);
    }
    await queueOrSendPdf(doc.filePath, () => updateTrayAndDock(createWindowFn));
  } catch (err) {
    writeToLog('ERROR', 'Failed to open recent document', err);
  }
}

export async function handleTrayOpenFile(createWindowFn?: () => Promise<void>): Promise<void> {
  showMainWindow(createWindowFn);
  const mainWindow = getMainWindow();
  if (!mainWindow) return;

  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
  });

  if (!result.canceled && result.filePaths.length > 0) {
    for (const filePath of result.filePaths) {
      await queueOrSendPdf(filePath, () => updateTrayAndDock(createWindowFn));
    }
  }
}

export function updateTrayAndDock(createWindowFn?: () => Promise<void>): void {
  const recentDocuments = getRecentDocuments();
  const recentItems: Electron.MenuItemConstructorOptions[] = recentDocuments.length > 0
    ? recentDocuments.map((doc) => {
        const displayLabel = doc.title
          ? (doc.title.length > 38 ? `${doc.title.slice(0, 38)}...` : doc.title)
          : doc.filename;
        return {
          label: displayLabel,
          toolTip: doc.filePath,
          click: () => {
            openRecentDocument(doc, createWindowFn);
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
        clearRecentDocuments(() => updateTrayAndDock(createWindowFn));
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
      click: () => showMainWindow(createWindowFn),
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
      click: () => handleTrayOpenFile(createWindowFn),
    },
    { type: 'separator' },
    {
      label: 'Quit VELA',
      accelerator: 'CmdOrCtrl+Q',
      click: () => app.quit(),
    },
  ];

  const contextMenu = Menu.buildFromTemplate(contextMenuTemplate);
  const tray = getTray();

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
        click: () => handleTrayOpenFile(createWindowFn),
      },
    ];
    app.dock.setMenu(Menu.buildFromTemplate(dockMenuTemplate));
  }
}

export async function initTray(createWindowFn?: () => Promise<void>): Promise<void> {
  if (getTray()) return;
  try {
    const icon = await resolveTrayIcon();
    const trayInstance = new Tray(icon);
    trayInstance.setToolTip('VELA PDF Reader');
    trayInstance.on('click', () => showMainWindow(createWindowFn));
    trayInstance.on('double-click', () => showMainWindow(createWindowFn));
    setTray(trayInstance);
    updateTrayAndDock(createWindowFn);
  } catch (err) {
    writeToLog('WARN', 'Could not initialize system tray', err);
  }
}
