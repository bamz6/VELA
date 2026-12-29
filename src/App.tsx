import React, { useState, useEffect, useRef, useCallback, useMemo, Suspense, lazy } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  DocumentItem,
  TabItem,
  Bookmark,
  Note,
  Highlight,
  AppSettings,
  OutlineItem,
  SearchMatch
} from './types';
import { StorageService } from './services/storage';
import { PDFManager } from './services/pdfManager';
import { exportCurrentPageWithNotes, exportDocumentToPdf } from './utils/pdfExport';
import { exportAllNotesMarkdown } from './utils/markdownExport';
import { resolveInitialTabState } from './utils/initialTabState';
import { rotateAngle, getEffectivePageRotation } from './utils/rotation';

import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { ReaderToolbar } from './components/ReaderToolbar';
import { ThumbnailsPanel } from './components/ThumbnailsPanel';
import { DocumentViewer } from './components/DocumentViewer';
import { StatusBar } from './components/StatusBar';
import { SearchModal } from './components/SearchModal';
import { ExportToPdfModal } from './components/ExportToPdfModal';
import { VelaLogo } from './components/VelaLogo';
import { UploadCloud } from 'lucide-react';

// Code splitting via React.lazy + Suspense with invisible minimal fallbacks
const HomeScreen = lazy(() => import('./components/HomeScreen').then((m) => ({ default: m.HomeScreen })));
const LibraryScreen = lazy(() => import('./components/LibraryScreen').then((m) => ({ default: m.LibraryScreen })));
const SettingsScreen = lazy(() => import('./components/SettingsScreen').then((m) => ({ default: m.SettingsScreen })));
const RightPanel = lazy(() => import('./components/RightPanel').then((m) => ({ default: m.RightPanel })));

const VALID_ACCENTS = new Set<string>(['indigo', 'violet', 'sky', 'emerald', 'amber']);

function validateAccent(val: any): string {
  return typeof val === 'string' && VALID_ACCENTS.has(val) ? val : 'indigo';
}

// Set once before first paint from stored value to avoid a flash
if (typeof document !== 'undefined') {
  try {
    const raw = localStorage.getItem('vela-store-data');
    if (raw) {
      const parsed = JSON.parse(raw);
      document.documentElement.dataset.accent = validateAccent(parsed?.settings?.accentColor);
    } else {
      document.documentElement.dataset.accent = 'indigo';
    }
  } catch {
    document.documentElement.dataset.accent = 'indigo';
  }
}

export default function App() {
  // Persistence state
  const [isStorageReady, setIsStorageReady] = useState(false);
  const [documents, setDocuments] = useState<DocumentItem[]>(() => StorageService.getDocuments());
  const [tabs, setTabs] = useState<TabItem[]>(() => StorageService.getTabs());
  const [activeTabId, setActiveTabId] = useState<string>(() => StorageService.getActiveTabId());
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() => StorageService.getBookmarks());
  const [notes, setNotes] = useState<Note[]>(() => StorageService.getNotes());
  const [highlights, setHighlights] = useState<Highlight[]>(() => StorageService.getHighlights());
  const [settings, setSettings] = useState<AppSettings>(() => StorageService.getSettings());

  // Apply accent color theme to documentElement
  useEffect(() => {
    document.documentElement.dataset.accent = validateAccent(settings.accentColor);
  }, [settings.accentColor]);

  // Load storage once at startup before first render
  useEffect(() => {
    let isMounted = true;
    StorageService.init().then(() => {
      if (!isMounted) return;
      const loadedSettings = StorageService.getSettings();
      setSettings(loadedSettings);
      const loadedDocs = StorageService.getDocuments();
      setDocuments(loadedDocs);
      let loadedTabs = StorageService.getTabs();
      let loadedScroll = StorageService.getScrollPositions();

      if (loadedSettings.rememberLastPosition === false) {
        const docMap = new Map(loadedDocs.map((d) => [d.id, d]));
        loadedTabs = loadedTabs.map((t) => {
          const doc = docMap.get(t.documentId);
          const resolved = resolveInitialTabState(loadedSettings, doc, t);
          return {
            ...t,
            currentPage: resolved.currentPage,
            zoom: resolved.zoom,
            viewMode: resolved.viewMode,
            scrollTop: resolved.scrollTop,
            rotation: resolved.rotation,
            pageRotations: resolved.pageRotations,
          };
        });
        loadedScroll = {};
      }

      setTabs(loadedTabs);
      const loadedActiveTabId = StorageService.getActiveTabId();
      setActiveTabId(loadedActiveTabId);
      tabScrollPositionsRef.current = loadedScroll;
      const loadedView = StorageService.getCurrentView();
      setCurrentView(loadedView);
      setBookmarks(StorageService.getBookmarks());
      setNotes(StorageService.getNotes());
      setHighlights(StorageService.getHighlights());
      setIsStorageReady(true);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Sync recent documents list to Electron Tray / Dock menu
  useEffect(() => {
    if (!isStorageReady || !window.electronAPI?.syncRecentDocuments) return;
    const syncPayload = documents
      .filter((d) => Boolean(d.filePath))
      .map((d) => ({
        id: d.id,
        title: d.title,
        filename: d.filename,
        filePath: d.filePath,
        totalPages: d.totalPages,
        lastOpenedTimestamp: d.lastOpenedTimestamp,
      }));
    if (syncPayload.length > 0) {
      window.electronAPI.syncRecentDocuments(syncPayload).catch(() => {});
    }
  }, [documents, isStorageReady]);

  // Real PDF State
  const [currentPdfDoc, setCurrentPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [isPasswordRequired, setIsPasswordRequired] = useState(false);
  const [passwordCallback, setPasswordCallback] = useState<((password: string) => void) | null>(null);
  const [documentOutlines, setDocumentOutlines] = useState<Record<string, OutlineItem[]>>({});
  const [missingFileDocId, setMissingFileDocId] = useState<string | null>(null);

  // Search state & highlights across text layers
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  // Count how many matches before currentMatchIndex in searchMatches have the same page
  const currentMatchOccurrence = useMemo(() => {
    const curMatch = searchMatches[currentMatchIndex];
    if (!curMatch) return 0;
    return searchMatches.slice(0, currentMatchIndex).filter((m) => m.page === curMatch.page).length;
  }, [searchMatches, currentMatchIndex]);

  // Scroll positions by tabId
  const tabScrollPositionsRef = useRef<Record<string, number>>({});
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const manuallyChangedZoomTabsRef = useRef<Set<string>>(new Set());
  const manuallyChangedViewModeTabsRef = useRef<Set<string>>(new Set());

  // UI state
  const [currentView, setCurrentView] = useState<'reader' | 'home' | 'library' | 'settings'>(() => StorageService.getCurrentView());
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(true);
  const [isDistractionFree, setIsDistractionFree] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Annotations tool state
  const [activeHighlightColor, setActiveHighlightColor] = useState<'yellow' | 'indigo' | 'emerald' | 'rose'>('indigo');
  const [isHighlighterActive, setIsHighlighterActive] = useState(false);

  // File input ref & relocate tracking
  const fileInputRef = useRef<HTMLInputElement>(null);
  const locatingDocIdRef = useRef<string | null>(null);
  const openFilePickerRef = useRef<() => void>(() => {});

  // Current active tab & document
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activeDocument = documents.find((d) => d.id === activeTab?.documentId) || documents[0];

  // Sync state to storage once loaded
  useEffect(() => {
    if (isStorageReady) {
      StorageService.saveDocuments(documents);
    }
  }, [documents, isStorageReady]);

  useEffect(() => {
    if (isStorageReady) {
      StorageService.saveTabs(tabs);
    }
  }, [tabs, isStorageReady]);

  useEffect(() => {
    if (isStorageReady) {
      StorageService.saveActiveTabId(activeTabId);
    }
  }, [activeTabId, isStorageReady]);

  useEffect(() => {
    if (isStorageReady) {
      StorageService.saveBookmarks(bookmarks);
    }
  }, [bookmarks, isStorageReady]);

  useEffect(() => {
    if (isStorageReady) {
      StorageService.saveNotes(notes);
    }
  }, [notes, isStorageReady]);

  useEffect(() => {
    if (isStorageReady) {
      StorageService.saveHighlights(highlights);
    }
  }, [highlights, isStorageReady]);

  useEffect(() => {
    if (isStorageReady) {
      StorageService.saveSettings(settings);
    }
  }, [settings, isStorageReady]);

  // Sync current view to storage
  useEffect(() => {
    if (isStorageReady) {
      StorageService.saveCurrentView(currentView);
    }
  }, [currentView, isStorageReady]);

  // Auto-save every 30 seconds: persists current view, scroll position, and active tab state to localStorage
  useEffect(() => {
    if (!isStorageReady) return;

    const performAutoSave = () => {
      const remember = settings.rememberLastPosition !== false;
      const currentScrollTop = activeTabId && remember ? (tabScrollPositionsRef.current[activeTabId] ?? 0) : 0;

      setTabs((prevTabs) => {
        const updatedTabs = prevTabs.map((t) =>
          t.id === activeTabId
            ? { ...t, scrollTop: currentScrollTop }
            : t
        );

        const tabsToSave = remember
          ? updatedTabs
          : updatedTabs.map((t) => ({ ...t, scrollTop: 0 }));

        const scrollPositionsToSave = remember
          ? {
              ...tabScrollPositionsRef.current,
              ...(activeTabId ? { [activeTabId]: currentScrollTop } : {}),
            }
          : {};

        StorageService.autoSave({
          currentView,
          activeTabId,
          tabs: tabsToSave,
          scrollPositions: scrollPositionsToSave,
        });

        return updatedTabs;
      });
    };

    const intervalId = window.setInterval(performAutoSave, 30000);

    const handleBeforeUnload = () => {
      performAutoSave();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        performAutoSave();
        StorageService.flushNow();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let unlistenFlushStore: (() => void) | undefined;
    if (window.electronAPI?.onFlushStore) {
      unlistenFlushStore = window.electronAPI.onFlushStore(async () => {
        performAutoSave();
        await StorageService.flushNow();
        window.electronAPI?.storeFlushed?.();
      });
    }

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (unlistenFlushStore) unlistenFlushStore();
    };
  }, [isStorageReady, currentView, activeTabId]);

  // Handle incoming open-file from Electron CLI or system "Open with"
  useEffect(() => {
    if (!isStorageReady) return;
    if (window.electronAPI?.onOpenFile) {
      const cleanup = window.electronAPI.onOpenFile(async (payload) => {
        const filePath = typeof payload === 'string' ? payload : payload.filePath;
        let fileUrl = typeof payload === 'object' && payload.url ? payload.url : undefined;
        const filename = typeof payload === 'object' && payload.filename
          ? payload.filename
          : filePath.split(/[/\\]/).pop() || 'Document.pdf';
        let fileSize = typeof payload === 'object' && payload.fileSize ? payload.fileSize : 'Standard';

        if (!fileUrl && window.electronAPI?.registerFilePath) {
          const reg = await window.electronAPI.registerFilePath(filePath);
          if (reg) {
            fileUrl = reg.url;
            fileSize = reg.fileSize;
          }
        }

        if (fileUrl) {
          const newDocId = `doc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
          try {
            const pdfDoc = await PDFManager.open(newDocId, fileUrl);
            let title = filename.replace(/\.[^/.]+$/, '');
            let author = 'Unknown Author';
            try {
              const metadata = await pdfDoc.getMetadata();
              const info = metadata?.info as any;
              if (info?.Title) title = info.Title;
              if (info?.Author) author = info.Author;
            } catch {}

            let outline: OutlineItem[] = [];
            try {
              const rawOutline = await pdfDoc.getOutline();
              if (rawOutline && rawOutline.length > 0) {
                outline = await PDFManager.parseOutline(rawOutline, pdfDoc);
              }
            } catch {}

            setDocumentOutlines((prev) => ({ ...prev, [newDocId]: outline }));

            const newDoc: DocumentItem = {
              id: newDocId,
              title,
              filename,
              author,
              totalPages: pdfDoc.numPages,
              currentPage: 1,
              lastOpened: 'Just now',
              lastOpenedTimestamp: Date.now(),
              fileSize,
              coverColor: '#1e1b4b',
              filePath,
              fileUrl,
              isUserUploaded: true,
            };

            setDocuments((prev) => [newDoc, ...prev]);

            const currentDefaults = settingsRef.current;
            const newTab: TabItem = {
              id: `tab-${newDocId}`,
              documentId: newDocId,
              title: newDoc.title,
              filename: newDoc.filename,
              currentPage: 1,
              zoom: currentDefaults.defaultZoom,
              viewMode: currentDefaults.defaultViewMode,
            };
            setTabs((prev) => [...prev, newTab]);
            setActiveTabId(newTab.id);
            setCurrentView('reader');
          } catch (e) {
            console.error('[App] Failed to open incoming file:', e);
          }
        }
      });
      // Notify main process that renderer has mounted and attached onOpenFile listener
      window.electronAPI.rendererReady?.();
      return cleanup;
    }
  }, [isStorageReady]);

  // Subscribe to Electron window-fullscreen-change events
  useEffect(() => {
    if (window.electronAPI?.onFullscreenChange) {
      const cleanup = window.electronAPI.onFullscreenChange((fullscreenState) => {
        setIsFullscreen(fullscreenState);
      });
      return cleanup;
    }
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (window.electronAPI?.fullscreen) {
      window.electronAPI.fullscreen();
    } else {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
        setIsFullscreen(true);
      } else {
        document.exitFullscreen().catch(() => {});
        setIsFullscreen(false);
      }
    }
  }, []);

  // Handle print: use native Electron print-pdf (with fallback), or window.print() in browser
  const handlePrint = useCallback(async () => {
    if (window.electronAPI?.printPdf && activeDocument) {
      let token = '';
      if (activeDocument.fileUrl?.startsWith('vela-file://')) {
        const parts = activeDocument.fileUrl.replace('vela-file://', '').split('/');
        token = parts[0];
      }
      if (!token && activeDocument.filePath && window.electronAPI.openPath) {
        const res = await window.electronAPI.openPath(activeDocument.filePath);
        if (res?.token) {
          token = res.token;
        }
      }
      if (token) {
        const printRes = await window.electronAPI.printPdf(token);
        if (printRes?.success) {
          return;
        }
        // If print was unsuccessful and we have a filePath, re-register token and retry
        if (activeDocument.filePath && window.electronAPI.openPath) {
          const freshRes = await window.electronAPI.openPath(activeDocument.filePath);
          if (freshRes?.token) {
            const retryRes = await window.electronAPI.printPdf(freshRes.token);
            if (retryRes?.success) {
              return;
            }
          }
        }
      }
    }
    window.print();
  }, [activeDocument]);

  // Export to PDF Modal & execution
  const [exportNotification, setExportNotification] = useState<string | null>(null);
  const [isExportPdfModalOpen, setIsExportPdfModalOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportPdfProgress, setExportPdfProgress] = useState<{ current: number; total: number } | null>(null);

  const handleOpenExportModal = useCallback(() => {
    if (!currentPdfDoc || !activeDocument || !activeTab) return;
    setIsExportPdfModalOpen(true);
  }, [currentPdfDoc, activeDocument, activeTab]);

  const handleExecuteExportPdf = useCallback(
    async (options: {
      pageRange: 'all' | 'current';
      includeNotes: boolean;
      includeHighlights: boolean;
    }) => {
      if (!currentPdfDoc || !activeDocument || !activeTab) return;
      setIsExportingPdf(true);
      setExportPdfProgress({
        current: 0,
        total: options.pageRange === 'current' ? 1 : activeDocument.totalPages,
      });

      try {
        const res = await exportDocumentToPdf({
          pdfDoc: currentPdfDoc,
          documentTitle: activeDocument.title || activeDocument.filename,
          notes: notes.filter((n) => n.documentId === activeDocument.id),
          highlights: highlights.filter((h) => h.documentId === activeDocument.id),
          pageRange: options.pageRange,
          currentPage: activeTab.currentPage,
          includeNotes: options.includeNotes,
          includeHighlights: options.includeHighlights,
          rotation: activeTab.rotation ?? 0,
          pageRotations: activeTab.pageRotations ?? {},
          onProgress: (current, total) => setExportPdfProgress({ current, total }),
        });

        setIsExportPdfModalOpen(false);

        if (res.canceled) {
          return;
        }

        if (res.success) {
          setExportNotification('Document exported to PDF successfully!');
          setTimeout(() => setExportNotification(null), 3500);
        } else {
          setExportNotification(`Export failed: ${res.error || 'Unknown error'}`);
          setTimeout(() => setExportNotification(null), 4000);
        }
      } catch (err: any) {
        setIsExportPdfModalOpen(false);
        setExportNotification(`Export failed: ${err?.message || String(err)}`);
        setTimeout(() => setExportNotification(null), 4000);
      } finally {
        setIsExportingPdf(false);
        setExportPdfProgress(null);
      }
    },
    [currentPdfDoc, activeDocument, activeTab, notes, highlights]
  );



  // Open PDF document lazily when active tab / document changes, and prune inactive documents
  useEffect(() => {
    let isCancelled = false;

    if (!activeDocument) {
      setCurrentPdfDoc(null);
      setPdfLoading(false);
      setPdfError(null);
      return;
    }

    // Check if instance is already cached in PDFManager
    const cachedDoc = PDFManager.get(activeDocument.id);
    if (cachedDoc) {
      PDFManager.pruneInactive(activeDocument.id);
      setCurrentPdfDoc(cachedDoc);
      setPdfLoading(false);
      setPdfError(null);
      return;
    }

    // New active document not yet cached: clear currentPdfDoc before pruning
    setCurrentPdfDoc(null);
    PDFManager.pruneInactive(activeDocument.id);

    const loadDocument = async () => {
      let source: any = activeDocument.fileUrl || activeDocument.fileData;

      // If doc has filePath in Electron environment, call openPath first to get fresh URL
      if (activeDocument.filePath && window.electronAPI?.openPath) {
        try {
          const res = await window.electronAPI.openPath(activeDocument.filePath);
          if (isCancelled) return;
          if (res?.error === 'FILE_NOT_FOUND') {
            setMissingFileDocId(activeDocument.id);
            setPdfLoading(false);
            setPdfError(null);
            return;
          }
          if (res?.url) {
            source = res.url;
            setDocuments((prev) =>
              prev.map((d) =>
                d.id === activeDocument.id
                  ? {
                      ...d,
                      fileUrl: res.url,
                      fileSize: res.fileSize || d.fileSize
                    }
                  : d
              )
            );
          }
        } catch (e) {
          console.warn('[App] openPath verification error:', e);
        }
      }

      // If document has no source, prompt user to open it
      if (!source) {
        if (!isCancelled) {
          setCurrentPdfDoc(null);
          setPdfLoading(false);
          setPdfError(null);
        }
        return;
      }

      if (isCancelled) return;
      setPdfLoading(true);
      setPdfError(null);
      setIsPasswordRequired(false);

      PDFManager.open(
        activeDocument.id,
        source,
        (updatePassword) => {
          if (!isCancelled) {
            setIsPasswordRequired(true);
            setPasswordCallback(() => (pw: string) => {
              setIsPasswordRequired(false);
              updatePassword(pw);
            });
          }
        }
      )
        .then(async (doc) => {
          if (isCancelled) return;
          setCurrentPdfDoc(doc);
          setPdfLoading(false);

          // Update total pages if needed
          if (doc.numPages !== activeDocument.totalPages) {
            setDocuments((prev) =>
              prev.map((d) => (d.id === activeDocument.id ? { ...d, totalPages: doc.numPages } : d))
            );
          }

          // Extract real outline if not already in state
          if (!documentOutlines[activeDocument.id]) {
            try {
              const rawOutline = await doc.getOutline();
              if (rawOutline && rawOutline.length > 0) {
                const parsed = await PDFManager.parseOutline(rawOutline, doc);
                setDocumentOutlines((prev) => ({ ...prev, [activeDocument.id]: parsed }));
              } else {
                setDocumentOutlines((prev) => ({ ...prev, [activeDocument.id]: [] }));
              }
            } catch {
              setDocumentOutlines((prev) => ({ ...prev, [activeDocument.id]: [] }));
            }
          }
        })
        .catch((err) => {
          if (isCancelled) return;
          console.warn('[App] Failed to load PDF:', err);
          setCurrentPdfDoc(null);
          setPdfLoading(false);
          const errMsg = err?.message || '';
          if (
            errMsg.includes('FILE_NOT_FOUND') ||
            errMsg.includes('Unexpected server response (0)') ||
            errMsg.includes('Missing PDF') ||
            errMsg.includes('Failed to fetch') ||
            errMsg.includes('Cannot find')
          ) {
            setMissingFileDocId(activeDocument.id);
            setPdfError(null);
          } else {
            setPdfError(err?.message || 'Failed to load PDF document.');
          }
        });
    };

    loadDocument();

    return () => {
      isCancelled = true;
    };
  }, [activeDocument?.id, activeDocument?.filePath, activeDocument?.fileUrl, activeDocument?.fileData]);

  // Handle Tab navigation & scroll position persistence
  const handleSelectTab = useCallback((tabId: string) => {
    if (tabId === activeTabId) {
      setCurrentView('reader');
      return;
    }

    if (settings.rememberLastPosition !== false) {
      // Save current scroll position of the old tab
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTabId
            ? {
                ...t,
                scrollTop: tabScrollPositionsRef.current[activeTabId] || 0,
              }
            : t
        )
      );
    }

    setActiveTabId(tabId);
    setCurrentView('reader');
  }, [activeTabId, settings.rememberLastPosition]);

  const handleScrollTopChange = useCallback((top: number) => {
    if (activeTabId && settings.rememberLastPosition !== false) {
      tabScrollPositionsRef.current[activeTabId] = top;
    }
  }, [activeTabId, settings.rememberLastPosition]);

  const handleCloseTab = useCallback((tabId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const tabToClose = tabs.find((t) => t.id === tabId);
    if (tabs.length === 1) {
      if (tabToClose) {
        PDFManager.close(tabToClose.documentId);
      }
      setTabs([]);
      setActiveTabId('');
      setCurrentView('home');
      StorageService.saveTabs([]);
      StorageService.saveActiveTabId('');
      StorageService.flushNow();
      return;
    }

    const remaining = tabs.filter((t) => t.id !== tabId);
    setTabs(remaining);

    if (activeTabId === tabId) {
      setActiveTabId(remaining[0].id);
    }

    // Clean up memory if no other tab uses this document
    if (tabToClose) {
      const isStillOpen = remaining.some((t) => t.documentId === tabToClose.documentId);
      if (!isStillOpen) {
        PDFManager.close(tabToClose.documentId);
      }
    }
  }, [tabs, activeTabId]);

  const handleNewTab = useCallback(() => {
    if (currentView === 'library' || documents.length === 0) {
      openFilePickerRef.current?.();
    } else {
      setCurrentView('library');
    }
  }, [currentView, documents.length]);

  // Helper to activate or create tab
  const activateDocumentTab = useCallback((doc: DocumentItem, targetPage?: number) => {
    // Update last opened
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === doc.id
          ? {
              ...d,
              lastOpened: 'Just now',
              lastOpenedTimestamp: Date.now()
            }
          : d
      )
    );

    const existingTab = tabs.find((t) => t.documentId === doc.id);
    if (existingTab) {
      handleSelectTab(existingTab.id);
      if (typeof targetPage === 'number' && targetPage >= 1) {
        setTabs((prev) =>
          prev.map((t) => (t.id === existingTab.id ? { ...t, currentPage: targetPage, scrollTop: 0 } : t))
        );
        tabScrollPositionsRef.current[existingTab.id] = 0;
        setDocuments((prev) =>
          prev.map((d) => (d.id === doc.id ? { ...d, currentPage: targetPage } : d))
        );
      } else if (settings.rememberLastPosition === false) {
        // Reopen at page 1, default zoom, default layout, 0 scroll when rememberLastPosition is false
        const resolved = resolveInitialTabState(settings, doc, null);
        setTabs((prev) =>
          prev.map((t) =>
            t.id === existingTab.id
              ? {
                  ...t,
                  currentPage: resolved.currentPage,
                  zoom: resolved.zoom,
                  viewMode: resolved.viewMode,
                  scrollTop: resolved.scrollTop
                }
              : t
          )
        );
        tabScrollPositionsRef.current[existingTab.id] = 0;
      }
    } else {
      const explicitState = typeof targetPage === 'number' && targetPage >= 1 ? { currentPage: targetPage, scrollTop: 0 } : null;
      const resolved = resolveInitialTabState(settings, doc, explicitState);
      const newTab: TabItem = {
        id: `tab-${doc.id}-${Date.now()}`,
        documentId: doc.id,
        title: doc.title,
        filename: doc.filename,
        currentPage: resolved.currentPage,
        zoom: resolved.zoom,
        viewMode: resolved.viewMode,
        scrollTop: explicitState ? 0 : resolved.scrollTop,
        rotation: resolved.rotation,
        pageRotations: resolved.pageRotations
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      if (explicitState || resolved.scrollTop === 0) {
        tabScrollPositionsRef.current[newTab.id] = 0;
      }
    }
    setCurrentView('reader');
  }, [tabs, settings, handleSelectTab]);

  // Open a specific document (verifies path in main process if filePath exists)
  const handleOpenDocument = useCallback(async (docId: string, targetPage?: number) => {
    const doc = documents.find((d) => d.id === docId);
    if (!doc) return;

    setMissingFileDocId(null);

    // If doc has filePath in Electron: verify path exists via main process
    if (doc.filePath && window.electronAPI?.openPath) {
      const res = await window.electronAPI.openPath(doc.filePath);
      if (res && res.error === 'FILE_NOT_FOUND') {
        setMissingFileDocId(doc.id);
        activateDocumentTab(doc, targetPage);
        return;
      }
      if (res && res.url) {
        setDocuments((prev) =>
          prev.map((d) =>
            d.id === doc.id
              ? {
                  ...d,
                  fileUrl: res.url,
                  fileSize: res.fileSize || d.fileSize
                }
              : d
          )
        );
      }
    }

    activateDocumentTab(doc, targetPage);
  }, [documents, activateDocumentTab]);

  // Locate missing file through file picker
  const handleLocateMissingFile = useCallback(async (docId: string) => {
    if (window.electronAPI?.openFileDialog) {
      const res = await window.electronAPI.openFileDialog();
      if (!res) return;

      setDocuments((prev) =>
        prev.map((d) =>
          d.id === docId
            ? {
                ...d,
                filePath: res.filePath,
                fileUrl: res.url,
                fileSize: res.fileSize,
                filename: res.filename,
                title: res.filename.replace(/\.[^/.]+$/, '')
              }
            : d
        )
      );

      setTabs((prev) =>
        prev.map((t) =>
          t.documentId === docId
            ? {
                ...t,
                filename: res.filename,
                title: res.filename.replace(/\.[^/.]+$/, '')
              }
            : t
        )
      );

      setMissingFileDocId(null);
      return;
    }

    // Web browser fallback: prompt user to pick the file
    locatingDocIdRef.current = docId;
    fileInputRef.current?.click();
  }, []);

  // Page change handler
  const handlePageChange = useCallback((newPage: number) => {
    if (!activeDocument) return;
    const clampedPage = Math.max(1, Math.min(activeDocument.totalPages, newPage));

    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTabId ? { ...t, currentPage: clampedPage } : t
      )
    );

    setDocuments((prev) =>
      prev.map((d) =>
        d.id === activeDocument.id ? { ...d, currentPage: clampedPage } : d
      )
    );
  }, [activeDocument, activeTabId]);

  // Zoom change handler
  const handleZoomChange = useCallback((newZoom: number) => {
    if (activeTabId) {
      manuallyChangedZoomTabsRef.current.add(activeTabId);
    }
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTabId ? { ...t, zoom: newZoom } : t))
    );
  }, [activeTabId]);

  // View mode handler
  const handleViewModeChange = useCallback((mode: 'continuous' | 'single' | 'spread') => {
    if (activeTabId) {
      manuallyChangedViewModeTabsRef.current.add(activeTabId);
    }
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTabId ? { ...t, viewMode: mode } : t))
    );
  }, [activeTabId]);

  // Document & per-page rotation handlers (persisted immediately per tab)
  const handleRotateDocument = useCallback((delta: 90 | -90) => {
    if (!activeTabId) return;
    setTabs((prev) => {
      const next = prev.map((t) =>
        t.id === activeTabId ? { ...t, rotation: rotateAngle(t.rotation, delta) } : t
      );
      StorageService.saveTabs(next);
      StorageService.flushNow();
      return next;
    });
  }, [activeTabId]);

  const handleRotatePage = useCallback((delta: 90 | -90) => {
    if (!activeTabId) return;
    setTabs((prev) => {
      const next = prev.map((t) => {
        if (t.id !== activeTabId) return t;
        const pageNum = t.currentPage;
        const prevPageRotations = { ...(t.pageRotations || {}) };
        const updated = rotateAngle(prevPageRotations[pageNum], delta);
        if (updated === 0) {
          delete prevPageRotations[pageNum];
        } else {
          prevPageRotations[pageNum] = updated;
        }
        return { ...t, pageRotations: prevPageRotations };
      });
      StorageService.saveTabs(next);
      StorageService.flushNow();
      return next;
    });
  }, [activeTabId]);

  const handleResetDocumentRotation = useCallback(() => {
    if (!activeTabId) return;
    setTabs((prev) => {
      const next = prev.map((t) =>
        t.id === activeTabId ? { ...t, rotation: 0 as const, pageRotations: {} } : t
      );
      StorageService.saveTabs(next);
      StorageService.flushNow();
      return next;
    });
  }, [activeTabId]);

  const handleResetPageRotation = useCallback(() => {
    if (!activeTabId) return;
    setTabs((prev) => {
      const next = prev.map((t) => {
        if (t.id !== activeTabId) return t;
        const prevPageRotations = { ...(t.pageRotations || {}) };
        delete prevPageRotations[t.currentPage];
        return { ...t, pageRotations: prevPageRotations };
      });
      StorageService.saveTabs(next);
      StorageService.flushNow();
      return next;
    });
  }, [activeTabId]);

  // Measured Fit-to-Width and Fit-to-Page zooms
  const [fitWidthZoom, setFitWidthZoom] = useState<number>(100);
  const [fitPageZoom, setFitPageZoom] = useState<number>(100);

  const handleFitZoomChange = useCallback((fw: number, fp: number) => {
    setFitWidthZoom(fw);
    setFitPageZoom(fp);
  }, []);

  const handleFitWidth = useCallback(() => {
    handleZoomChange(fitWidthZoom);
  }, [handleZoomChange, fitWidthZoom]);

  const handleFitPage = useCallback(() => {
    handleZoomChange(fitPageZoom);
  }, [handleZoomChange, fitPageZoom]);

  // Keyboard shortcuts listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl + F / Cmd + F for Search
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
      // Ctrl + E / Cmd + E for Export to PDF
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        handleOpenExportModal();
      }
      // F11 for Fullscreen
      if (e.key === 'F11') {
        e.preventDefault();
        handleToggleFullscreen();
      }
      // Zoom shortcuts: Ctrl/Cmd + '=', '+', '-', '_', '0'
      if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        if (activeTab) {
          handleZoomChange(Math.min(300, (activeTab.zoom || 100) + 15));
        }
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === '-' || e.key === '_')) {
        e.preventDefault();
        if (activeTab) {
          handleZoomChange(Math.max(50, (activeTab.zoom || 100) - 15));
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        if (activeTab) {
          handleZoomChange(settings.defaultZoom || 100);
        }
      }
      // Rotation shortcuts: Ctrl/Cmd + Shift + R (CW) / L (CCW)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && currentView === 'reader' && activeTab) {
        const lower = e.key.toLowerCase();
        if (lower === 'r') {
          e.preventDefault();
          handleRotateDocument(90);
        } else if (lower === 'l') {
          e.preventDefault();
          handleRotateDocument(-90);
        }
      }
      // Escape to exit distraction-free mode
      if (e.key === 'Escape' && isDistractionFree) {
        e.preventDefault();
        setIsDistractionFree(false);
      }
      // Arrow keys for page navigation if not in an input
      if (
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        currentView === 'reader' &&
        activeDocument &&
        activeTab
      ) {
        if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          if (activeTab.viewMode === 'spread') {
            const left = activeTab.currentPage % 2 === 1 ? activeTab.currentPage : Math.max(1, activeTab.currentPage - 1);
            handlePageChange(Math.max(1, left - 2));
          } else {
            handlePageChange(activeTab.currentPage - 1);
          }
        } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
          e.preventDefault();
          if (activeTab.viewMode === 'spread') {
            const left = activeTab.currentPage % 2 === 1 ? activeTab.currentPage : Math.max(1, activeTab.currentPage - 1);
            handlePageChange(Math.min(activeDocument.totalPages, left + 2));
          } else {
            handlePageChange(activeTab.currentPage + 1);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentView,
    activeTab,
    activeDocument,
    handleToggleFullscreen,
    handleZoomChange,
    handlePageChange,
    handleRotateDocument,
    handleOpenExportModal,
    isDistractionFree,
    settings.defaultZoom
  ]);

  // Settings update handler that immediately syncs settings, persists, and at most updates active tab if not manually changed
  const handleUpdateSettings = useCallback((newVals: Partial<AppSettings>) => {
    let prevZoom: number | undefined;
    let prevViewMode: 'continuous' | 'single' | 'spread' | undefined;

    setSettings((prev) => {
      prevZoom = prev.defaultZoom;
      prevViewMode = prev.defaultViewMode;
      const nextSettings = { ...prev, ...newVals };
      StorageService.saveSettings(nextSettings);
      StorageService.flushNow();
      return nextSettings;
    });

    // Update at most the active tab if it has never been changed manually and still has the previous default
    setTabs((prevTabs) => {
      const active = prevTabs.find((t) => t.id === activeTabId);
      if (!active) return prevTabs;

      let newZoom = active.zoom;
      if (
        typeof newVals.defaultZoom === 'number' &&
        !manuallyChangedZoomTabsRef.current.has(active.id) &&
        active.zoom === prevZoom
      ) {
        newZoom = newVals.defaultZoom;
      }

      let newMode = active.viewMode;
      if (
        newVals.defaultViewMode &&
        !manuallyChangedViewModeTabsRef.current.has(active.id) &&
        active.viewMode === prevViewMode
      ) {
        newMode = newVals.defaultViewMode;
      }

      if (newZoom === active.zoom && newMode === active.viewMode) {
        return prevTabs;
      }

      return prevTabs.map((t) =>
        t.id === activeTabId ? { ...t, zoom: newZoom, viewMode: newMode } : t
      );
    });
  }, [activeTabId]);

  // Bookmark toggle
  const isCurrentPageBookmarked = bookmarks.some(
    (b) => b.documentId === activeDocument?.id && b.page === activeTab?.currentPage
  );

  const handleToggleBookmark = useCallback(() => {
    if (!activeDocument || !activeTab) return;
    if (isCurrentPageBookmarked) {
      setBookmarks((prev) => {
        const next = prev.filter(
          (b) =>
            !(
              b.documentId === activeDocument.id &&
              b.page === activeTab.currentPage
            )
        );
        StorageService.saveBookmarks(next);
        StorageService.flushNow();
        return next;
      });
    } else {
      const newBookmark: Bookmark = {
        id: `bm-${Date.now()}`,
        documentId: activeDocument.id,
        title: `${activeDocument.title} — Page ${activeTab.currentPage}`,
        page: activeTab.currentPage,
        createdAt: new Date().toLocaleDateString()
      };
      setBookmarks((prev) => {
        const next = [newBookmark, ...prev];
        StorageService.saveBookmarks(next);
        StorageService.flushNow();
        return next;
      });
    }
  }, [activeDocument, activeTab, isCurrentPageBookmarked]);

  const handleSelectBookmark = useCallback((bm: Bookmark) => {
    handleOpenDocument(bm.documentId, bm.page);
  }, [handleOpenDocument]);

  // Notes
  const handleAddNote = useCallback((
    page: number,
    content: string,
    color: 'indigo' | 'amber' | 'emerald' | 'rose' | 'purple'
  ) => {
    if (!activeDocument) return;
    const now = new Date();
    const newNote: Note = {
      id: `note-${Date.now()}`,
      documentId: activeDocument.id,
      page,
      content,
      color,
      createdAt: 'Today',
      timestamp: `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`
    };
    setNotes((prev) => {
      const next = [newNote, ...prev];
      StorageService.saveNotes(next);
      StorageService.flushNow();
      return next;
    });
  }, [activeDocument]);

  const handleDeleteNote = useCallback((noteId: string) => {
    setNotes((prev) => {
      const next = prev.filter((n) => n.id !== noteId);
      StorageService.saveNotes(next);
      StorageService.flushNow();
      return next;
    });
  }, []);

  // Highlights
  const handleAddHighlight = useCallback((
    page: number,
    text: string,
    color: 'yellow' | 'indigo' | 'emerald' | 'rose',
    rects?: { x: number; y: number; width: number; height: number }[]
  ) => {
    if (!activeDocument) return;
    const newHl: Highlight = {
      id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      documentId: activeDocument.id,
      page,
      text,
      color,
      createdAt: new Date().toISOString(),
      rects
    };
    setHighlights((prev) => {
      const next = [newHl, ...prev];
      StorageService.saveHighlights(next);
      StorageService.flushNow();
      return next;
    });
  }, [activeDocument]);

  const handleDeleteHighlight = useCallback((hlId: string) => {
    setHighlights((prev) => {
      const next = prev.filter((h) => h.id !== hlId);
      StorageService.saveHighlights(next);
      StorageService.flushNow();
      return next;
    });
  }, []);

  // Search state sync handler
  const handleSearchStateChange = useCallback((query: string, matches: SearchMatch[], idx: number) => {
    setSearchQuery(query);
    setSearchMatches(matches);
    setCurrentMatchIndex(idx);
  }, []);

  // Helper to open registered PDF in state
  const openRegisteredPdf = useCallback(async (res: { filePath: string; filename: string; token: string; url: string; fileSize?: string }) => {
    const newDocId = `doc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    try {
      const pdfDoc = await PDFManager.open(newDocId, res.url);
      let title = res.filename.replace(/\.[^/.]+$/, '');
      let author = 'Unknown Author';
      try {
        const metadata = await pdfDoc.getMetadata();
        const info = metadata?.info as any;
        if (info?.Title) title = info.Title;
        if (info?.Author) author = info.Author;
      } catch {}

      let outline: OutlineItem[] = [];
      try {
        const rawOutline = await pdfDoc.getOutline();
        if (rawOutline && rawOutline.length > 0) {
          outline = await PDFManager.parseOutline(rawOutline, pdfDoc);
        }
      } catch {}

      setDocumentOutlines((prev) => ({ ...prev, [newDocId]: outline }));

      const newDoc: DocumentItem = {
        id: newDocId,
        title,
        filename: res.filename,
        author,
        totalPages: pdfDoc.numPages,
        currentPage: 1,
        lastOpened: 'Just now',
        lastOpenedTimestamp: Date.now(),
        fileSize: res.fileSize || 'Standard',
        coverColor: '#1e1b4b',
        filePath: res.filePath,
        fileUrl: res.url,
        isUserUploaded: true,
      };

      // Set active currentPdfDoc immediately to eliminate race conditions
      PDFManager.pruneInactive(newDocId);
      setCurrentPdfDoc(pdfDoc);
      setPdfLoading(false);
      setPdfError(null);

      setDocuments((prev) => [newDoc, ...prev]);

      const newTab: TabItem = {
        id: `tab-${newDocId}`,
        documentId: newDocId,
        title: newDoc.title,
        filename: newDoc.filename,
        currentPage: 1,
        zoom: settings.defaultZoom,
        viewMode: settings.defaultViewMode,
        scrollTop: 0
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      setCurrentView('reader');
    } catch (e) {
      console.error('[App] Failed to open registered PDF:', e);
    }
  }, [settings.defaultZoom, settings.defaultViewMode]);

  // Native Open File Picker or input fallback
  const handleOpenFilePicker = useCallback(async () => {
    if (window.electronAPI?.openFileDialog) {
      try {
        const res = await window.electronAPI.openFileDialog();
        if (!res) return;
        await openRegisteredPdf(res);
        return;
      } catch (err) {
        console.warn('[App] openFileDialog fallback:', err);
      }
    }
    fileInputRef.current?.click();
  }, [openRegisteredPdf]);
  openFilePickerRef.current = handleOpenFilePicker;

  // File loading (Stream from disk if Electron; Direct bytes if browser)
  const processUploadedFile = useCallback(async (file: File) => {
    try {
      const newDocId = `doc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      let source: string | ArrayBuffer;
      let filePath: string | undefined;

      let nativePath = '';
      if (window.electronAPI?.getPathForFile) {
        nativePath = window.electronAPI.getPathForFile(file);
      }
      if (!nativePath) {
        nativePath = (file as any).path || '';
      }

      if (nativePath && window.electronAPI?.openPath) {
        const res = await window.electronAPI.openPath(nativePath);
        if (res && !res.error && res.url && res.filePath && res.filename && res.token) {
          await openRegisteredPdf(res as { filePath: string; filename: string; token: string; url: string; fileSize?: string });
          return;
        }
      }

      // Read file bytes directly as ArrayBuffer for reliable rendering without blob fetch failures
      const fileBytes = await file.arrayBuffer();
      source = fileBytes;
      const objectUrl = URL.createObjectURL(file);

      // Open through PDFManager to stream Range chunks or load byte buffer
      const pdfDoc = await PDFManager.open(newDocId, source);

      let title = file.name.replace(/\.[^/.]+$/, '');
      let author = 'Unknown Author';
      try {
        const metadata = await pdfDoc.getMetadata();
        const info = metadata?.info as any;
        if (info?.Title) title = info.Title;
        if (info?.Author) author = info.Author;
      } catch {}

      let outline: OutlineItem[] = [];
      try {
        const rawOutline = await pdfDoc.getOutline();
        if (rawOutline && rawOutline.length > 0) {
          outline = await PDFManager.parseOutline(rawOutline, pdfDoc);
        }
      } catch {}

      setDocumentOutlines((prev) => ({ ...prev, [newDocId]: outline }));

      const newDoc: DocumentItem = {
        id: newDocId,
        title,
        filename: file.name,
        author,
        totalPages: pdfDoc.numPages,
        currentPage: 1,
        lastOpened: 'Just now',
        lastOpenedTimestamp: Date.now(),
        fileSize: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        coverColor: '#1e1b4b',
        filePath,
        fileUrl: objectUrl,
        fileData: fileBytes,
        isUserUploaded: true
      };

      // Set active currentPdfDoc immediately to eliminate race conditions
      PDFManager.pruneInactive(newDocId);
      setCurrentPdfDoc(pdfDoc);
      setPdfLoading(false);
      setPdfError(null);

      setDocuments((prev) => [newDoc, ...prev]);

      const newTab: TabItem = {
        id: `tab-${newDocId}`,
        documentId: newDocId,
        title: newDoc.title,
        filename: newDoc.filename,
        currentPage: 1,
        zoom: settings.defaultZoom,
        viewMode: settings.defaultViewMode,
        scrollTop: 0
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      setCurrentView('reader');
    } catch (err: any) {
      console.error('[App] Error parsing PDF:', err);
      setPdfError(err?.message || 'Unable to open this PDF document.');
      setCurrentView('reader');
    }
  }, [openRegisteredPdf, settings.defaultZoom, settings.defaultViewMode]);

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const relocateDocId = locatingDocIdRef.current;
      locatingDocIdRef.current = null;
      if (relocateDocId) {
        try {
          const source = URL.createObjectURL(file);
          const pdfDoc = await PDFManager.open(relocateDocId, source);
          setDocuments((prev) =>
            prev.map((d) =>
              d.id === relocateDocId
                ? {
                    ...d,
                    filename: file.name,
                    title: file.name.replace(/\.[^/.]+$/, ''),
                    fileUrl: source,
                    totalPages: pdfDoc.numPages,
                    fileSize: `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                  }
                : d
            )
          );
          setTabs((prev) =>
            prev.map((t) =>
              t.documentId === relocateDocId
                ? {
                    ...t,
                    filename: file.name,
                    title: file.name.replace(/\.[^/.]+$/, '')
                  }
                : t
            )
          );
          setMissingFileDocId(null);
          setCurrentPdfDoc(pdfDoc);
          setPdfError(null);
        } catch (err: any) {
          console.warn('[App] Relocate failed:', err);
        }
      } else {
        await processUploadedFile(file);
      }
      e.target.value = '';
    }
  };

  // Drag and drop handlers: NO file bytes through IPC (uses getPathForFile + openPath)
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    let nativePath = '';
    if (window.electronAPI?.getPathForFile) {
      nativePath = window.electronAPI.getPathForFile(file);
    }
    if (!nativePath) {
      nativePath = (file as any).path || '';
    }

    if (nativePath && window.electronAPI?.openPath) {
      const res = await window.electronAPI.openPath(nativePath);
      if (res && !res.error && res.url && res.filePath && res.filename && res.token) {
        await openRegisteredPdf(res as { filePath: string; filename: string; token: string; url: string; fileSize?: string });
        return;
      }
    }

    if (file.name.toLowerCase().endsWith('.pdf')) {
      await processUploadedFile(file);
    }
  }, [openRegisteredPdf, processUploadedFile]);

  const handleRemoveDocument = useCallback((docId: string) => {
    const docToRemove = documents.find((d) => d.id === docId);
    if (docToRemove?.fileUrl?.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(docToRemove.fileUrl);
      } catch {}
    }
    PDFManager.close(docId);

    setDocuments((prev) => {
      const nextDocs = prev.filter((d) => d.id !== docId);
      StorageService.saveDocuments(nextDocs);
      return nextDocs;
    });

    setTabs((prevTabs) => {
      const remainingTabs = prevTabs.filter((t) => t.documentId !== docId);
      StorageService.saveTabs(remainingTabs);

      if (activeTabId && prevTabs.find((t) => t.id === activeTabId)?.documentId === docId) {
        if (remainingTabs.length > 0) {
          setActiveTabId(remainingTabs[0].id);
          StorageService.saveActiveTabId(remainingTabs[0].id);
        } else {
          setActiveTabId('');
          StorageService.saveActiveTabId('');
          setCurrentView('home');
        }
      }
      return remainingTabs;
    });

    if (missingFileDocId === docId) {
      setMissingFileDocId(null);
    }
    StorageService.flushNow();
  }, [documents, activeTabId, missingFileDocId]);

  const handleClearHistory = async () => {
    try {
      if (window.electronAPI?.backupStore) {
        await window.electronAPI.backupStore();
      }
    } catch (e) {
      console.warn('[App] backupStore failed before reset:', e);
    }
    PDFManager.closeAll();
    StorageService.resetAll();
    window.electronAPI?.clearRecentDocuments?.();
    window.location.reload();
  };

  const handleExportNotes = async () => {
    const exportData = {
      app: 'VELA PDF Reader',
      exportedAt: new Date().toISOString(),
      documents: documents.map((d) => ({ id: d.id, title: d.title, author: d.author })),
      bookmarks,
      notes,
      highlights
    };
    const jsonString = JSON.stringify(exportData, null, 2);
    const today = new Date().toISOString().slice(0, 10);
    const defaultName = `vela-reading-notes-${today}.json`;

    if (window.electronAPI?.exportAnnotations) {
      try {
        const res = await window.electronAPI.exportAnnotations(jsonString, defaultName);
        if (res.canceled) {
          return;
        }
        if (res.ok) {
          setExportNotification('Annotations exported successfully!');
          setTimeout(() => setExportNotification(null), 3500);
        } else {
          setExportNotification(`Export failed: ${res.error || 'Unknown error'}`);
          setTimeout(() => setExportNotification(null), 3500);
        }
      } catch (err: any) {
        setExportNotification(`Export failed: ${err?.message || 'Unknown error'}`);
        setTimeout(() => setExportNotification(null), 3500);
      }
      return;
    }

    // Web browser fallback: Blob + <a download>
    try {
      const blob = new Blob([jsonString], {
        type: 'application/json'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = defaultName;
      a.click();
      URL.revokeObjectURL(url);
      setExportNotification('Annotations exported successfully!');
      setTimeout(() => setExportNotification(null), 3500);
    } catch (err: any) {
      setExportNotification(`Export failed: ${err?.message || 'Unknown error'}`);
      setTimeout(() => setExportNotification(null), 3500);
    }
  };

  const handleExportAllNotesMarkdown = useCallback(async () => {
    setExportNotification('Exporting all notes to Markdown...');
    const res = await exportAllNotesMarkdown(documents, notes, highlights);
    if (res.canceled) {
      setExportNotification(null);
      return;
    }
    if (res.success) {
      setExportNotification('All notes & highlights exported to Markdown successfully!');
      setTimeout(() => setExportNotification(null), 3500);
    } else {
      setExportNotification(`Export failed: ${res.error || 'Unknown error'}`);
      setTimeout(() => setExportNotification(null), 4000);
    }
  }, [documents, notes, highlights]);

  if (!isStorageReady) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#0b0e14] text-[#94a3b8]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-2xl overflow-hidden shadow-2xl shadow-accent-950 border border-accent-500/30 flex items-center justify-center bg-[#090b12]">
            <VelaLogo size={64} variant="icon" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-accent-500 border-t-transparent" />
            <span className="text-xs font-mono tracking-widest uppercase text-slate-400">Loading VELA...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="flex flex-col h-screen w-screen overflow-hidden bg-[#0b0e14] text-slate-100 font-sans"
    >
      {/* Hidden PDF file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Drag & Drop Visual State */}
      {isDraggingFile && (
        <div className="absolute inset-0 z-50 bg-[#090d16]/90 backdrop-blur-md flex flex-col items-center justify-center border-4 border-dashed border-accent-500 m-4 rounded-2xl animate-in fade-in duration-150">
          <div className="w-16 h-16 rounded-full bg-accent-600/20 text-accent-400 flex items-center justify-center mb-4 ring-8 ring-accent-500/10">
            <UploadCloud className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-serif font-medium text-white">
            Drop PDF to open in VELA
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Instant distraction-free rendering and offline reading
          </p>
        </div>
      )}

      {/* Custom Windows Title Bar */}
      <TitleBar
        tabs={tabs}
        activeTabId={activeTabId}
        onSelectTab={handleSelectTab}
        onCloseTab={handleCloseTab}
        onNewTab={handleNewTab}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
      />

      {/* Main Workspace Frame */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Persistent Navigation Sidebar (hidden in distraction-free mode) */}
        {!isDistractionFree && (
          <Sidebar
            currentView={currentView}
            onNavigate={(view) => {
              if (view === 'reader' && tabs.length === 0) {
                if (documents.length > 0) {
                  activateDocumentTab(documents[0]);
                } else {
                  setCurrentView('home');
                }
                return;
              }
              setCurrentView(view);
            }}
            onOpenFileClick={handleOpenFilePicker}
            onOpenSearch={() => setIsSearchOpen(true)}
            recentDocuments={documents}
            activeDocumentId={activeDocument?.id}
            onSelectDocument={handleOpenDocument}
            bookmarks={bookmarks}
            onSelectBookmark={handleSelectBookmark}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          />
        )}

        {/* View Switcher Container with Suspense boundaries */}
        {currentView === 'home' && (
          <Suspense fallback={<div className="flex-1 bg-[#0b0e14]" />}>
            <HomeScreen
              currentDocument={activeDocument}
              recentDocuments={documents}
              onOpenDocument={handleOpenDocument}
              onNavigateToLibrary={() => setCurrentView('library')}
              onOpenFilePicker={handleOpenFilePicker}
            />
          </Suspense>
        )}

        {currentView === 'library' && (
          <Suspense fallback={<div className="flex-1 bg-[#0b0e14]" />}>
            <LibraryScreen
              documents={documents}
              notes={notes}
              highlights={highlights}
              onOpenDocument={handleOpenDocument}
              onRemoveDocument={handleRemoveDocument}
              onImportClick={handleOpenFilePicker}
            />
          </Suspense>
        )}

        {currentView === 'settings' && (
          <Suspense fallback={<div className="flex-1 bg-[#0b0e14]" />}>
            <SettingsScreen
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onClearHistory={handleClearHistory}
              onExportNotes={handleExportNotes}
              onExportAllNotes={handleExportAllNotesMarkdown}
            />
          </Suspense>
        )}

        {currentView === 'reader' && activeDocument && activeTab && (
          <main className="flex-1 flex flex-col overflow-hidden relative">
            {/* Top Reader Toolbar */}
            <ReaderToolbar
              currentPage={activeTab.currentPage}
              totalPages={activeDocument.totalPages}
              onPageChange={handlePageChange}
              zoom={activeTab.zoom}
              onZoomChange={handleZoomChange}
              onFitWidth={handleFitWidth}
              onFitPage={handleFitPage}
              viewMode={activeTab.viewMode}
              onViewModeChange={handleViewModeChange}
              isBookmarked={isCurrentPageBookmarked}
              onToggleBookmark={handleToggleBookmark}
              onPrint={handlePrint}
              onExportWithNotes={handleOpenExportModal}
              isRightPanelOpen={isRightPanelOpen}
              onToggleRightPanel={() => setIsRightPanelOpen(!isRightPanelOpen)}
              isDistractionFree={isDistractionFree}
              onToggleDistractionFree={() => setIsDistractionFree(!isDistractionFree)}
              activeHighlightColor={activeHighlightColor}
              onSelectHighlightColor={setActiveHighlightColor}
              isHighlighterActive={isHighlighterActive}
              onToggleHighlighter={() => setIsHighlighterActive(!isHighlighterActive)}
              rotation={activeTab.rotation ?? 0}
              currentPageRotation={getEffectivePageRotation(
                activeTab.rotation,
                activeTab.pageRotations,
                activeTab.currentPage
              )}
              onRotateDocument={handleRotateDocument}
              onRotatePage={handleRotatePage}
              onResetDocumentRotation={handleResetDocumentRotation}
              onResetPageRotation={handleResetPageRotation}
            />

            {/* Reader Center Layout: Thumbnails | DocumentViewer | RightPanel */}
            <div className="flex-1 flex overflow-hidden relative">
              {/* Left Thumbnails Column (hidden in distraction-free mode) */}
              {!isDistractionFree && (
                <ThumbnailsPanel
                  document={activeDocument}
                  currentPage={activeTab.currentPage}
                  onSelectPage={handlePageChange}
                  pdfDoc={currentPdfDoc}
                  paperTone={settings.paperTone}
                  smoothScrolling={settings.smoothScrolling}
                  rotation={activeTab.rotation ?? 0}
                  pageRotations={activeTab.pageRotations ?? {}}
                />
              )}

              {/* Center Document Canvas Viewer */}
              <DocumentViewer
                key={activeDocument.id}
                document={activeDocument}
                currentPage={activeTab.currentPage}
                onPageChange={handlePageChange}
                zoom={activeTab.zoom}
                onFitZoomChange={handleFitZoomChange}
                viewMode={activeTab.viewMode}
                paperTone={settings.paperTone}
                smoothScrolling={settings.smoothScrolling}
                highlights={highlights.filter((h) => h.documentId === activeDocument.id)}
                onAddHighlight={handleAddHighlight}
                onAddNoteFromSelection={(page, text) => {
                  handleAddNote(page, `"${text}"`, 'indigo');
                  setIsRightPanelOpen(true);
                  setExportNotification('Note created from selection');
                  setTimeout(() => setExportNotification(null), 3000);
                }}
                activeHighlightColor={activeHighlightColor}
                isHighlighterActive={isHighlighterActive}
                isDistractionFree={isDistractionFree}
                pdfDoc={currentPdfDoc}
                isLoading={pdfLoading}
                error={pdfError}
                isPasswordRequired={isPasswordRequired}
                onPasswordSubmit={(pw) => passwordCallback?.(pw)}
                onOpenFileClick={handleOpenFilePicker}
                searchQuery={searchQuery}
                currentSearchMatch={searchMatches[currentMatchIndex] || null}
                currentMatchOccurrence={currentMatchOccurrence}
                isFileNotFound={missingFileDocId === activeDocument.id}
                onLocateFile={() => handleLocateMissingFile(activeDocument.id)}
                onRemoveMissingFile={() => handleRemoveDocument(activeDocument.id)}
                initialScrollTop={activeTab.scrollTop ?? tabScrollPositionsRef.current[activeTab.id] ?? 0}
                onScrollTopChange={handleScrollTopChange}
                rotation={activeTab.rotation ?? 0}
                pageRotations={activeTab.pageRotations ?? {}}
              />

              {/* Right Document Info / Outline / Notes / Highlights Panel */}
              {!isDistractionFree && isRightPanelOpen && (
                <Suspense fallback={<div className="w-80 bg-[#0d1017] border-l border-white/[0.07]" />}>
                  <RightPanel
                    document={activeDocument}
                    outline={documentOutlines[activeDocument.id] || []}
                    notes={notes.filter((n) => n.documentId === activeDocument.id)}
                    highlights={highlights.filter((h) => h.documentId === activeDocument.id)}
                    currentPage={activeTab.currentPage}
                    onNavigateToPage={handlePageChange}
                    onAddNote={handleAddNote}
                    onDeleteNote={handleDeleteNote}
                    onDeleteHighlight={handleDeleteHighlight}
                    onExportWithNotes={handleOpenExportModal}
                  />
                </Suspense>
              )}
            </div>

            {/* Bottom Status Bar */}
            <StatusBar
              document={activeDocument}
              currentPage={activeTab.currentPage}
              onPageChange={handlePageChange}
              zoom={activeTab.zoom}
              viewMode={activeTab.viewMode}
              onViewModeChange={handleViewModeChange}
              isFullscreen={isFullscreen}
              onToggleFullscreen={handleToggleFullscreen}
            />
          </main>
        )}
      </div>

      {/* Export Notification Toast */}
      {exportNotification && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-12 right-6 z-50 px-3.5 py-2 rounded-lg bg-[#141924] border border-accent-500/40 text-slate-200 text-xs shadow-2xl flex items-center gap-2 pointer-events-none"
        >
          <div className="w-2 h-2 rounded-full bg-accent-400 animate-pulse" />
          <span>{exportNotification}</span>
        </div>
      )}

      {/* Ctrl + F Search Modal with Real PDF In-Document Text Search */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onNavigateToMatch={(p) => {
          if (tabs.length === 0 && documents.length > 0) {
            activateDocumentTab(documents[0], p);
            return;
          }
          setCurrentView('reader');
          handlePageChange(p);
        }}
        pdfDoc={currentPdfDoc}
        onSearchStateChange={handleSearchStateChange}
      />

      {/* Export to PDF Modal */}
      {activeDocument && (
        <ExportToPdfModal
          isOpen={isExportPdfModalOpen}
          onClose={() => setIsExportPdfModalOpen(false)}
          documentTitle={activeDocument.title || activeDocument.filename}
          currentPage={activeTab?.currentPage || 1}
          totalPages={activeDocument.totalPages}
          notesCount={notes.filter((n) => n.documentId === activeDocument.id).length}
          highlightsCount={highlights.filter((h) => h.documentId === activeDocument.id).length}
          onExport={handleExecuteExportPdf}
          isExporting={isExportingPdf}
          progress={exportPdfProgress}
        />
      )}
    </div>
  );
}
