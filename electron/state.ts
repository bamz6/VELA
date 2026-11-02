import type { BrowserWindow, Tray } from 'electron';

export interface FileTokenResult {
  token: string;
  url: string;
  fileSize: string;
}

export interface OpenFilePayload {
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

export interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized: boolean;
}

export const DEFAULT_WINDOW_STATE: WindowState = {
  width: 1400,
  height: 900,
  isMaximized: false,
};

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Shared mutable state (encapsulated)
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isRendererReady = false;
const pendingOpenPayloads: OpenFilePayload[] = [];
let recentDocuments: RecentDocumentEntry[] = [];
const tokenToFileMap = new Map<string, string>();
const fileToTokenMap = new Map<string, string>();
const startupStartTime = performance.now();

export function getMainWindow(): BrowserWindow | null {
  return mainWindow;
}

export function setMainWindow(win: BrowserWindow | null): void {
  mainWindow = win;
}

export function getTray(): Tray | null {
  return tray;
}

export function setTray(t: Tray | null): void {
  tray = t;
}

export function getIsRendererReady(): boolean {
  return isRendererReady;
}

export function setIsRendererReady(ready: boolean): void {
  isRendererReady = ready;
}

export function getPendingOpenPayloads(): OpenFilePayload[] {
  return pendingOpenPayloads;
}

export function pushPendingOpenPayload(payload: OpenFilePayload): void {
  pendingOpenPayloads.push(payload);
}

export function shiftPendingOpenPayload(): OpenFilePayload | undefined {
  return pendingOpenPayloads.shift();
}

export function getRecentDocuments(): RecentDocumentEntry[] {
  return recentDocuments;
}

export function setRecentDocuments(docs: RecentDocumentEntry[]): void {
  recentDocuments = docs;
}

export function getTokenToFileMap(): Map<string, string> {
  return tokenToFileMap;
}

export function getFileToTokenMap(): Map<string, string> {
  return fileToTokenMap;
}

export function getStartupStartTime(): number {
  return startupStartTime;
}
