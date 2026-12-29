import { DocumentItem, TabItem, Bookmark, Note, Highlight, AppSettings } from '../types';
import { DEFAULT_DOCUMENTS, DEFAULT_BOOKMARKS, DEFAULT_NOTES, DEFAULT_HIGHLIGHTS } from '../data/defaultDocuments';
import { validatePaperTone } from '../utils/paperTheme';
import { validateRotation, validatePageRotations } from '../utils/rotation';

function sanitizeLoadedTab(raw: any): TabItem {
  return {
    ...raw,
    rotation: validateRotation(raw?.rotation),
    pageRotations: validatePageRotations(raw?.pageRotations),
  };
}

const STORAGE_KEYS = {
  DOCUMENTS: 'vela_documents_v1',
  TABS: 'vela_tabs_v1',
  ACTIVE_TAB: 'vela_active_tab_v1',
  CURRENT_VIEW: 'vela_current_view_v1',
  SCROLL_POSITIONS: 'vela_scroll_positions_v1',
  BOOKMARKS: 'vela_bookmarks_v1',
  NOTES: 'vela_notes_v1',
  HIGHLIGHTS: 'vela_highlights_v1',
  SETTINGS: 'vela_settings_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  accentColor: 'indigo',
  paperTone: 'ivory',
  defaultZoom: 125,
  defaultViewMode: 'continuous',
  smoothScrolling: true,
  rememberLastPosition: true,
};

export function validateSettings(raw: any): AppSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_SETTINGS };
  }

  // 1. accentColor: must be one of 5 canonical accents
  const accentColor = (
    typeof raw.accentColor === 'string' &&
    ['indigo', 'violet', 'sky', 'emerald', 'amber'].includes(raw.accentColor)
  )
    ? raw.accentColor
    : DEFAULT_SETTINGS.accentColor;

  // 2. paperTone: must be one of 4 paper themes (validated with fallback to ivory)
  const paperTone = validatePaperTone(raw.paperTone);

  // 3. defaultZoom: must be finite number within reasonable zoom bounds (25% to 500%)
  const defaultZoom = (
    typeof raw.defaultZoom === 'number' &&
    Number.isFinite(raw.defaultZoom) &&
    raw.defaultZoom >= 25 &&
    raw.defaultZoom <= 500
  )
    ? raw.defaultZoom
    : DEFAULT_SETTINGS.defaultZoom;

  // 4. defaultViewMode: must be one of 'continuous' | 'single' | 'spread'
  const defaultViewMode = (
    typeof raw.defaultViewMode === 'string' &&
    ['continuous', 'single', 'spread'].includes(raw.defaultViewMode)
  )
    ? (raw.defaultViewMode as 'continuous' | 'single' | 'spread')
    : DEFAULT_SETTINGS.defaultViewMode;

  // 5. smoothScrolling: boolean
  const smoothScrolling = typeof raw.smoothScrolling === 'boolean'
    ? raw.smoothScrolling
    : DEFAULT_SETTINGS.smoothScrolling;

  // 6. rememberLastPosition: boolean
  const rememberLastPosition = typeof raw.rememberLastPosition === 'boolean'
    ? raw.rememberLastPosition
    : DEFAULT_SETTINGS.rememberLastPosition;

  // Return strictly validated object, safely ignoring any dead or unknown keys (e.g. distractionFree, uiScale)
  return {
    accentColor,
    paperTone,
    defaultZoom,
    defaultViewMode,
    smoothScrolling,
    rememberLastPosition,
  };
}

export interface VelaStoreData {
  documents: DocumentItem[];
  tabs: TabItem[];
  activeTabId: string;
  currentView?: 'reader' | 'home' | 'library' | 'settings';
  scrollPositions?: Record<string, number>;
  bookmarks: Bookmark[];
  notes: Note[];
  highlights: Highlight[];
  settings: AppSettings;
}

// In-memory cache loaded once at startup
let inMemoryData: VelaStoreData = {
  documents: DEFAULT_DOCUMENTS,
  tabs: [],
  activeTabId: '',
  currentView: 'home',
  scrollPositions: {},
  bookmarks: DEFAULT_BOOKMARKS,
  notes: DEFAULT_NOTES,
  highlights: DEFAULT_HIGHLIGHTS,
  settings: DEFAULT_SETTINGS,
};

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let isElectron = false;
let isWriteInFlight = false;
let dirty = false;
let inFlightPromise: Promise<any> | null = null;

export function flushNow(): Promise<any> {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (typeof window === 'undefined' || !window.electronAPI?.storeWrite) {
    return Promise.resolve({ success: false, error: 'NO_ELECTRON' });
  }

  if (isWriteInFlight) {
    dirty = true;
    return inFlightPromise || Promise.resolve({ success: true, queued: true });
  }

  isWriteInFlight = true;
  dirty = false;

  const runWrite = async (): Promise<any> => {
    try {
      // Never persist fileUrl or fileData to file
      const cleanDocs = inMemoryData.documents.map((d) => ({
        ...d,
        fileData: undefined,
        fileUrl: undefined,
      }));
      const payload: VelaStoreData = {
        ...inMemoryData,
        documents: cleanDocs,
      };
      const res = await window.electronAPI!.storeWrite(JSON.stringify(payload, null, 2));
      return res;
    } catch (err) {
      console.error('[StorageService] storeWrite failed in flushNow:', err);
      return { success: false, error: String(err) };
    } finally {
      isWriteInFlight = false;
      inFlightPromise = null;
      if (dirty) {
        dirty = false;
        // Run exactly one more flush when the first finishes with the latest state
        return flushNow();
      }
    }
  };

  inFlightPromise = runWrite();
  return inFlightPromise;
}

function scheduleElectronSave(): void {
  if (typeof window === 'undefined' || !window.electronAPI?.storeWrite) return;
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    flushNow();
  }, 300);
}

export const StorageService = {
  async init(): Promise<void> {
    if (typeof window === 'undefined') return;
    isElectron = Boolean(window.electronAPI?.storeRead && window.electronAPI?.storeWrite);

    if (isElectron) {
      try {
        const fileData = await window.electronAPI!.storeRead();
        if (fileData && typeof fileData === 'object') {
          // File exists: load into memory
          if (Array.isArray(fileData.documents)) {
            inMemoryData.documents = fileData.documents.map((d: any) => ({
              ...d,
              fileData: undefined,
              fileUrl: undefined,
            }));
          }
          if (Array.isArray(fileData.tabs)) {
            inMemoryData.tabs = fileData.tabs
              .filter((t: any) => Boolean(t && typeof t === 'object' && typeof t.id === 'string' && typeof t.documentId === 'string'))
              .map(sanitizeLoadedTab);
          }
          if (typeof fileData.activeTabId === 'string') {
            inMemoryData.activeTabId = fileData.activeTabId;
          }
          if (Array.isArray(fileData.bookmarks)) {
            inMemoryData.bookmarks = fileData.bookmarks;
          }
          if (Array.isArray(fileData.notes)) {
            inMemoryData.notes = fileData.notes;
          }
          if (Array.isArray(fileData.highlights)) {
            inMemoryData.highlights = fileData.highlights;
          }
          if (fileData.settings && typeof fileData.settings === 'object') {
            inMemoryData.settings = validateSettings(fileData.settings);
          }
          if (typeof fileData.currentView === 'string' && ['reader', 'home', 'library', 'settings'].includes(fileData.currentView)) {
            inMemoryData.currentView = fileData.currentView as any;
          }
          if (fileData.scrollPositions && typeof fileData.scrollPositions === 'object' && !Array.isArray(fileData.scrollPositions)) {
            inMemoryData.scrollPositions = fileData.scrollPositions;
          }
        } else {
          // File does not exist: one-time migration from localStorage if present
          let hasLocalStorageVela = false;
          for (const key of Object.values(STORAGE_KEYS)) {
            if (localStorage.getItem(key) !== null) {
              hasLocalStorageVela = true;
              break;
            }
          }

          if (hasLocalStorageVela) {
            inMemoryData.documents = StorageService.readFromLocalStorageDocuments();
            inMemoryData.tabs = StorageService.readFromLocalStorageTabs();
            inMemoryData.activeTabId = localStorage.getItem(STORAGE_KEYS.ACTIVE_TAB) || (inMemoryData.tabs[0]?.id || '');
            inMemoryData.bookmarks = StorageService.readFromLocalStorageBookmarks();
            inMemoryData.notes = StorageService.readFromLocalStorageNotes();
            inMemoryData.highlights = StorageService.readFromLocalStorageHighlights();
            inMemoryData.settings = StorageService.readFromLocalStorageSettings();

            const savedView = localStorage.getItem(STORAGE_KEYS.CURRENT_VIEW);
            if (savedView && ['reader', 'home', 'library', 'settings'].includes(savedView)) {
              inMemoryData.currentView = savedView as any;
            }
            try {
              const savedScroll = localStorage.getItem(STORAGE_KEYS.SCROLL_POSITIONS);
              if (savedScroll) {
                inMemoryData.scrollPositions = JSON.parse(savedScroll);
              }
            } catch {}

            // Write the file and leave localStorage untouched
            const cleanDocs = inMemoryData.documents.map(d => ({
              ...d,
              fileData: undefined,
              fileUrl: undefined,
            }));
            const payload: VelaStoreData = {
              ...inMemoryData,
              documents: cleanDocs,
            };
            await window.electronAPI!.storeWrite(JSON.stringify(payload, null, 2));
          } else {
            // Fresh start: write initial file
            const cleanDocs = inMemoryData.documents.map(d => ({
              ...d,
              fileData: undefined,
              fileUrl: undefined,
            }));
            const payload: VelaStoreData = {
              ...inMemoryData,
              documents: cleanDocs,
            };
            await window.electronAPI!.storeWrite(JSON.stringify(payload, null, 2));
          }
        }
      } catch (err) {
        console.error('[StorageService] Error loading electron store:', err);
      }
    } else {
      // Browser build: load from localStorage
      inMemoryData.documents = StorageService.readFromLocalStorageDocuments();
      inMemoryData.tabs = StorageService.readFromLocalStorageTabs();
      inMemoryData.activeTabId = localStorage.getItem(STORAGE_KEYS.ACTIVE_TAB) || (inMemoryData.tabs[0]?.id || '');
      inMemoryData.bookmarks = StorageService.readFromLocalStorageBookmarks();
      inMemoryData.notes = StorageService.readFromLocalStorageNotes();
      inMemoryData.highlights = StorageService.readFromLocalStorageHighlights();
      inMemoryData.settings = StorageService.readFromLocalStorageSettings();

      const savedView = localStorage.getItem(STORAGE_KEYS.CURRENT_VIEW);
      if (savedView && ['reader', 'home', 'library', 'settings'].includes(savedView)) {
        inMemoryData.currentView = savedView as any;
      }
      try {
        const savedScroll = localStorage.getItem(STORAGE_KEYS.SCROLL_POSITIONS);
        if (savedScroll) {
          inMemoryData.scrollPositions = JSON.parse(savedScroll);
        }
      } catch {}
    }
  },

  readFromLocalStorageDocuments(): DocumentItem[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.DOCUMENTS);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          const validated = parsed.filter(
            (d): d is DocumentItem =>
              Boolean(d && typeof d === 'object' && typeof d.id === 'string' && typeof d.title === 'string')
          );
          if (validated.length > 0) return validated;
        }
      }
    } catch {}
    return DEFAULT_DOCUMENTS;
  },

  readFromLocalStorageTabs(): TabItem[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.TABS);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          const validated = parsed
            .filter(
              (t): t is TabItem =>
                Boolean(t && typeof t === 'object' && typeof t.id === 'string' && typeof t.documentId === 'string')
            )
            .map(sanitizeLoadedTab);
          if (validated.length > 0) return validated;
        }
      }
    } catch {}
    return [];
  },

  readFromLocalStorageBookmarks(): Bookmark[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.BOOKMARKS);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (b): b is Bookmark =>
              Boolean(b && typeof b === 'object' && typeof b.id === 'string' && typeof b.documentId === 'string' && typeof b.page === 'number')
          );
        }
      }
    } catch {}
    return DEFAULT_BOOKMARKS;
  },

  readFromLocalStorageNotes(): Note[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.NOTES);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (n): n is Note =>
              Boolean(n && typeof n === 'object' && typeof n.id === 'string' && typeof n.documentId === 'string' && typeof n.page === 'number' && typeof n.content === 'string')
          );
        }
      }
    } catch {}
    return DEFAULT_NOTES;
  },

  readFromLocalStorageHighlights(): Highlight[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.HIGHLIGHTS);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (h): h is Highlight =>
              Boolean(h && typeof h === 'object' && typeof h.id === 'string' && typeof h.documentId === 'string' && typeof h.page === 'number' && typeof h.text === 'string')
          );
        }
      }
    } catch {}
    return DEFAULT_HIGHLIGHTS;
  },

  readFromLocalStorageSettings(): AppSettings {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (stored) {
        const parsed = JSON.parse(stored);
        return validateSettings(parsed);
      }
    } catch {}
    return DEFAULT_SETTINGS;
  },

  getDocuments(): DocumentItem[] {
    return inMemoryData.documents;
  },

  saveDocuments(docs: DocumentItem[]): void {
    inMemoryData.documents = docs;
    if (isElectron) {
      scheduleElectronSave();
    } else {
      try {
        const storable = docs.map(d => ({
          ...d,
          fileData: undefined,
          fileUrl: undefined,
        }));
        localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(storable));
      } catch (e) {
        console.warn('Failed to save documents to localStorage', e);
      }
    }
  },

  getTabs(): TabItem[] {
    return inMemoryData.tabs;
  },

  saveTabs(tabs: TabItem[]): void {
    inMemoryData.tabs = tabs;
    if (isElectron) {
      scheduleElectronSave();
    } else {
      try {
        localStorage.setItem(STORAGE_KEYS.TABS, JSON.stringify(tabs));
      } catch (e) {
        console.warn('Failed to save tabs', e);
      }
    }
  },

  getActiveTabId(): string {
    return inMemoryData.activeTabId;
  },

  saveActiveTabId(id: string): void {
    inMemoryData.activeTabId = id;
    if (isElectron) {
      scheduleElectronSave();
    } else {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_TAB, id);
    }
  },

  getBookmarks(): Bookmark[] {
    return inMemoryData.bookmarks;
  },

  saveBookmarks(bookmarks: Bookmark[]): void {
    inMemoryData.bookmarks = bookmarks;
    if (isElectron) {
      scheduleElectronSave();
    } else {
      try {
        localStorage.setItem(STORAGE_KEYS.BOOKMARKS, JSON.stringify(bookmarks));
      } catch (e) {
        console.warn('Failed to save bookmarks', e);
      }
    }
  },

  getNotes(): Note[] {
    return inMemoryData.notes;
  },

  saveNotes(notes: Note[]): void {
    inMemoryData.notes = notes;
    if (isElectron) {
      scheduleElectronSave();
    } else {
      try {
        localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notes));
      } catch (e) {
        console.warn('Failed to save notes', e);
      }
    }
  },

  getHighlights(): Highlight[] {
    return inMemoryData.highlights;
  },

  saveHighlights(highlights: Highlight[]): void {
    inMemoryData.highlights = highlights;
    if (isElectron) {
      scheduleElectronSave();
    } else {
      try {
        localStorage.setItem(STORAGE_KEYS.HIGHLIGHTS, JSON.stringify(highlights));
      } catch (e) {
        console.warn('Failed to save highlights', e);
      }
    }
  },

  getSettings(): AppSettings {
    return inMemoryData.settings;
  },

  saveSettings(settings: AppSettings): void {
    const validated = validateSettings(settings);
    inMemoryData.settings = validated;
    if (isElectron) {
      scheduleElectronSave();
    } else {
      try {
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(validated));
      } catch (e) {
        console.warn('Failed to save settings', e);
      }
    }
  },

  getCurrentView(): 'reader' | 'home' | 'library' | 'settings' {
    if (inMemoryData.currentView) return inMemoryData.currentView;
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.CURRENT_VIEW);
      if (stored && ['reader', 'home', 'library', 'settings'].includes(stored)) {
        return stored as any;
      }
    } catch {}
    return inMemoryData.documents.length > 0 ? 'reader' : 'home';
  },

  saveCurrentView(view: 'reader' | 'home' | 'library' | 'settings'): void {
    inMemoryData.currentView = view;
    try {
      localStorage.setItem(STORAGE_KEYS.CURRENT_VIEW, view);
    } catch {}
    if (isElectron) {
      scheduleElectronSave();
    }
  },

  getScrollPositions(): Record<string, number> {
    if (inMemoryData.scrollPositions && Object.keys(inMemoryData.scrollPositions).length > 0) {
      return { ...inMemoryData.scrollPositions };
    }
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.SCROLL_POSITIONS);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch {}
    const map: Record<string, number> = {};
    for (const t of inMemoryData.tabs) {
      if (typeof t.scrollTop === 'number') {
        map[t.id] = t.scrollTop;
      }
    }
    return map;
  },

  saveScrollPositions(positions: Record<string, number>): void {
    inMemoryData.scrollPositions = { ...positions };
    try {
      localStorage.setItem(STORAGE_KEYS.SCROLL_POSITIONS, JSON.stringify(positions));
    } catch {}
    if (isElectron) {
      scheduleElectronSave();
    }
  },

  /**
   * Persists the current view, scroll position, and active tab state to localStorage & Electron storage
   */
  autoSave(state: {
    currentView: 'reader' | 'home' | 'library' | 'settings';
    activeTabId: string;
    tabs: TabItem[];
    scrollPositions?: Record<string, number>;
  }): void {
    inMemoryData.currentView = state.currentView;
    inMemoryData.activeTabId = state.activeTabId;
    inMemoryData.tabs = state.tabs;
    if (state.scrollPositions) {
      inMemoryData.scrollPositions = { ...state.scrollPositions };
    }

    try {
      localStorage.setItem(STORAGE_KEYS.CURRENT_VIEW, state.currentView);
      localStorage.setItem(STORAGE_KEYS.ACTIVE_TAB, state.activeTabId);
      localStorage.setItem(STORAGE_KEYS.TABS, JSON.stringify(state.tabs));
      if (state.scrollPositions) {
        localStorage.setItem(STORAGE_KEYS.SCROLL_POSITIONS, JSON.stringify(state.scrollPositions));
      }
    } catch (e) {
      console.warn('Auto-save to localStorage failed', e);
    }

    if (isElectron) {
      scheduleElectronSave();
    }
  },

  resetAll(): void {
    inMemoryData = {
      documents: [],
      tabs: [],
      activeTabId: '',
      currentView: 'home',
      scrollPositions: {},
      bookmarks: [],
      notes: [],
      highlights: [],
      settings: DEFAULT_SETTINGS,
    };
    if (isElectron) {
      scheduleElectronSave();
    } else {
      Object.values(STORAGE_KEYS).forEach((key) => {
        try {
          localStorage.removeItem(key);
        } catch {}
      });
    }
  },

  flushNow,
};
