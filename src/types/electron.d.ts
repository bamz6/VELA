export interface OpenFileTokenResult {
  filePath: string;
  filename: string;
  token: string;
  url: string;
  fileSize: string;
}

export interface ElectronAPI {
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  fullscreen: () => void;
  rendererReady: () => void;
  storeRead: () => Promise<any | null>;
  storeWrite: (dataStr: string) => Promise<{ success: boolean; error?: string }>;
  backupStore?: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  printPdf: (token: string) => Promise<{ success: boolean; error?: string; fallback?: boolean }>;
  savePdfDialog: (defaultName: string, dataBase64: string) => Promise<{ success: boolean; filePath?: string; canceled?: boolean; error?: string }>;
  saveTextDialog: (
    defaultName: string,
    content: string,
    filters?: { name: string; extensions: string[] }[]
  ) => Promise<{ success: boolean; filePath?: string; canceled?: boolean; error?: string }>;
  exportAnnotations?: (
    content: string,
    defaultName?: string
  ) => Promise<{ ok: boolean; path?: string; canceled?: boolean; error?: string }>;
  openFileDialog: () => Promise<OpenFileTokenResult | null>;
  openPath: (filePath: string) => Promise<{ filePath?: string; filename?: string; token?: string; url?: string; fileSize?: string; error?: string } | null>;
  getPathForFile: (file: File) => string;
  registerFilePath: (filePath: string) => Promise<OpenFileTokenResult | null>;
  revokeFileToken: (token: string) => void;
  getAppMetrics: () => Promise<{ byType: Record<string, number>; totalMb: number }>;
  syncRecentDocuments?: (
    docs: { id: string; title: string; filename: string; filePath?: string; totalPages?: number }[]
  ) => Promise<{ success: boolean; count: number }>;
  clearRecentDocuments?: () => Promise<{ success: boolean }>;
  onMaximizeChange: (callback: (isMaximized: boolean) => void) => () => void;
  onFullscreenChange: (callback: (isFullscreen: boolean) => void) => () => void;
  onOpenFile: (
    callback: (payload: { filePath: string; filename?: string; url?: string; fileSize?: string } | string) => void
  ) => () => void;
  onFlushStore?: (callback: () => void) => () => void;
  storeFlushed?: () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
