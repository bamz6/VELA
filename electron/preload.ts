/**
 * Electron Preload Script for VELA Desktop PDF Reader
 * Exposes safe, isolated APIs via contextBridge
 */

import { contextBridge, ipcRenderer, webUtils } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  minimize: () => {
    ipcRenderer.send('window-minimize');
  },
  maximize: () => {
    ipcRenderer.send('window-maximize');
  },
  close: () => {
    ipcRenderer.send('window-close');
  },
  fullscreen: () => {
    ipcRenderer.send('window-fullscreen');
  },
  rendererReady: () => {
    ipcRenderer.send('renderer-ready');
  },
  storeRead: () => {
    return ipcRenderer.invoke('store-read');
  },
  storeWrite: (dataStr: string) => {
    return ipcRenderer.invoke('store-write', dataStr);
  },
  backupStore: () => {
    return ipcRenderer.invoke('backup-store');
  },
  printPdf: (token: string) => {
    return ipcRenderer.invoke('print-pdf', token);
  },
  savePdfDialog: (defaultName: string, dataBase64: string) => {
    return ipcRenderer.invoke('dialog-save-pdf', { defaultName, dataBase64 });
  },
  saveTextDialog: (defaultName: string, content: string, filters?: { name: string; extensions: string[] }[]) => {
    return ipcRenderer.invoke('dialog-save-text', { defaultName, content, filters });
  },
  exportAnnotations: (content: string, defaultName?: string) => {
    return ipcRenderer.invoke('export-annotations', { content, defaultName });
  },
  openFileDialog: () => {
    return ipcRenderer.invoke('dialog-open-file');
  },
  openPath: (filePath: string) => {
    return ipcRenderer.invoke('open-path', filePath);
  },
  getPathForFile: (file: File) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  registerFilePath: (filePath: string) => {
    return ipcRenderer.invoke('register-file-path', filePath);
  },
  revokeFileToken: (token: string) => {
    ipcRenderer.send('revoke-file-token', token);
  },
  getAppMetrics: () => {
    return ipcRenderer.invoke('get-app-metrics');
  },
  syncRecentDocuments: (docs: { id: string; title: string; filename: string; filePath?: string; totalPages?: number }[]) => {
    return ipcRenderer.invoke('sync-recent-docs', docs);
  },
  clearRecentDocuments: () => {
    return ipcRenderer.invoke('clear-recent-docs');
  },
  onMaximizeChange: (callback: (isMaximized: boolean) => void) => {
    const listener = (_event: any, isMaximized: boolean) => {
      callback(isMaximized);
    };
    ipcRenderer.on('window-maximize-change', listener);
    return () => {
      ipcRenderer.removeListener('window-maximize-change', listener);
    };
  },
  onFullscreenChange: (callback: (isFullscreen: boolean) => void) => {
    const listener = (_event: any, isFullscreen: boolean) => {
      callback(isFullscreen);
    };
    ipcRenderer.on('window-fullscreen-change', listener);
    return () => {
      ipcRenderer.removeListener('window-fullscreen-change', listener);
    };
  },
  onOpenFile: (callback: (payload: any) => void) => {
    const listener = (_event: any, payload: any) => {
      callback(payload);
    };
    ipcRenderer.on('open-file', listener);
    return () => {
      ipcRenderer.removeListener('open-file', listener);
    };
  },
  onFlushStore: (callback: () => void) => {
    const listener = () => {
      callback();
    };
    ipcRenderer.on('flush-store', listener);
    return () => {
      ipcRenderer.removeListener('flush-store', listener);
    };
  },
  storeFlushed: () => {
    ipcRenderer.send('store-flushed');
  },
});
