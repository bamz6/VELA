export interface DocumentItem {
  id: string;
  title: string;
  filename: string;
  author: string;
  totalPages: number;
  currentPage: number;
  lastOpened: string;
  lastOpenedTimestamp: number;
  fileSize?: string;
  coverColor?: string;
  filePath?: string;
  fileUrl?: string; // Streaming URL (e.g. vela-file:// token or blob: URL)
  fileData?: ArrayBuffer | Uint8Array; // Fallback for pure browser demo
  isUserUploaded?: boolean;
}

export type RotationAngle = 0 | 90 | 180 | 270;

export interface TabItem {
  id: string;
  documentId: string;
  title: string;
  filename: string;
  currentPage: number;
  zoom: number;
  viewMode: 'continuous' | 'single' | 'spread';
  scrollTop?: number;
  rotation?: RotationAngle;
  pageRotations?: Record<number, RotationAngle>;
}

export interface SearchMatch {
  page: number;
  snippet: string;
  index: number;
}

export interface OutlineItem {
  id: string;
  title: string;
  page: number;
  level: number;
  children?: OutlineItem[];
}

export interface Bookmark {
  id: string;
  documentId: string;
  title: string;
  page: number;
  createdAt: string;
}

export interface Note {
  id: string;
  documentId: string;
  page: number;
  content: string;
  color: 'indigo' | 'amber' | 'emerald' | 'rose' | 'purple';
  createdAt: string;
  timestamp: string;
}

export interface Highlight {
  id: string;
  documentId: string;
  page: number;
  text: string;
  color: 'yellow' | 'indigo' | 'emerald' | 'rose';
  createdAt: string;
  rects?: { x: number; y: number; width: number; height: number }[];
}

export type PaperTone = 'ivory' | 'white' | 'sepia' | 'dark';
export type AccentColor = 'indigo' | 'violet' | 'sky' | 'emerald' | 'amber';

export interface AppSettings {
  accentColor: AccentColor;
  paperTone: PaperTone;
  defaultZoom: number;
  defaultViewMode: 'continuous' | 'single' | 'spread';
  smoothScrolling: boolean;
  rememberLastPosition: boolean;
}
