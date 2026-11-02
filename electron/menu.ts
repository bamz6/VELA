import { app, Menu } from 'electron';
import { getRecentDocuments, RecentDocumentEntry } from './state';

export function setupApplicationMenu(
  onOpenFile?: () => Promise<void>,
  onOpenRecent?: (doc: RecentDocumentEntry) => Promise<void>
): void {
  if (process.platform === 'darwin') {
    const recentDocuments = getRecentDocuments();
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
            click: () => {
              if (onOpenFile) onOpenFile();
            },
          },
          {
            label: 'Recent Files',
            submenu: recentDocuments.length > 0
              ? recentDocuments.map((doc) => ({
                  label: doc.title || doc.filename,
                  click: () => {
                    if (onOpenRecent) onOpenRecent(doc);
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
