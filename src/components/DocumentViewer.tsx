import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { TextLayer } from 'pdfjs-dist';
import { DocumentItem, Highlight, PaperTone, RotationAngle, SearchMatch } from '../types';
import { normalizeArabicAndLatin, normalizeWithMap } from '../utils/textNormalization';
import { PAPER_THEMES, validatePaperTone, PaperThemeDefinition } from '../utils/paperTheme';
import { getScrollBehavior } from '../utils/scrollBehavior';
import {
  getEffectivePageRotation,
  getPdfViewportRotation,
  getRotatedDimensions,
  rotateNormalizedRect,
  inverseRotateNormalizedRect,
} from '../utils/rotation';
import { FileText, Copy, Check, Lock, AlertCircle, FolderOpen, Loader2, Trash2 } from 'lucide-react';

interface DocumentViewerProps {
  document: DocumentItem;
  currentPage: number;
  onPageChange: (page: number) => void;
  zoom: number;
  viewMode: 'continuous' | 'single' | 'spread';
  paperTone: PaperTone;
  highlights: Highlight[];
  onAddHighlight: (
    page: number,
    text: string,
    color: 'yellow' | 'indigo' | 'emerald' | 'rose',
    rects?: { x: number; y: number; width: number; height: number }[]
  ) => void;
  onAddNoteFromSelection: (page: number, text: string) => void;
  activeHighlightColor: 'yellow' | 'indigo' | 'emerald' | 'rose';
  isHighlighterActive: boolean;
  isDistractionFree: boolean;
  pdfDoc?: pdfjsLib.PDFDocumentProxy | null;
  isLoading?: boolean;
  error?: string | null;
  isPasswordRequired?: boolean;
  onPasswordSubmit?: (password: string) => void;
  onOpenFileClick?: () => void;
  searchQuery?: string;
  currentSearchMatch?: SearchMatch | null;
  currentMatchOccurrence?: number;
  isFileNotFound?: boolean;
  onLocateFile?: () => void;
  onRemoveMissingFile?: () => void;
  initialScrollTop?: number;
  onScrollTopChange?: (top: number) => void;
  smoothScrolling?: boolean;
  onFitZoomChange?: (fitWidth: number, fitPage: number) => void;
  rotation?: RotationAngle;
  pageRotations?: Record<number, RotationAngle>;
}

export const DocumentViewer: React.FC<DocumentViewerProps> = React.memo(({
  document: currentDocument,
  currentPage,
  onPageChange,
  zoom,
  viewMode,
  paperTone,
  highlights,
  onAddHighlight,
  onAddNoteFromSelection,
  activeHighlightColor,
  isHighlighterActive,
  isDistractionFree,
  pdfDoc,
  isLoading,
  error,
  isPasswordRequired,
  onPasswordSubmit,
  onOpenFileClick,
  searchQuery = '',
  currentSearchMatch = null,
  currentMatchOccurrence = 0,
  isFileNotFound = false,
  onLocateFile,
  onRemoveMissingFile,
  initialScrollTop = 0,
  onScrollTopChange,
  smoothScrolling = true,
  onFitZoomChange,
  rotation = 0,
  pageRotations = {}
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const smoothScrollingRef = useRef(smoothScrolling);
  smoothScrollingRef.current = smoothScrolling;
  const isProgrammaticScrollRef = useRef(false);
  const scrollTimeoutRef = useRef<number | null>(null);
  const lastScrollReportedPageRef = useRef<number | null>(null);
  const hasRestoredInitialScrollRef = useRef(false);
  const prevPageRef = useRef(currentPage);
  const prevViewModeRef = useRef(viewMode);

  const viewerReady = Boolean(pdfDoc && !isLoading);

  // Virtualization scroll and container viewport tracking
  const [scrollTop, setScrollTop] = useState(initialScrollTop || 0);
  const [containerHeight, setContainerHeight] = useState(800);
  const [containerWidth, setContainerWidth] = useState(800);

  useEffect(() => {
    hasRestoredInitialScrollRef.current = false;
    prevPageRef.current = currentPage;
    prevViewModeRef.current = viewMode;
  }, [currentDocument.id]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    setContainerHeight(el.clientHeight || 800);
    setContainerWidth(el.clientWidth || 800);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.height > 0) {
          setContainerHeight(entry.contentRect.height);
        }
        if (entry.contentRect.width > 0) {
          setContainerWidth(entry.contentRect.width);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewerReady]);

  // Password input state
  const [passwordInput, setPasswordInput] = useState('');

  // Default page dimension estimate (based on page 1)
  const [basePageSize, setBasePageSize] = useState<{ width: number; height: number }>({
    width: 612,
    height: 792
  });
  const [customPageSizes, setCustomPageSizes] = useState<Record<number, { width: number; height: number }>>({});

  // Handle measured unscaled page sizes with stable callback and round equality guard
  const handleMeasuredSize = useCallback((pageNum: number, w: number, h: number) => {
    const roundedW = Math.round(w);
    const roundedH = Math.round(h);
    setCustomPageSizes((prev) => {
      const existing = prev[pageNum];
      if (existing && Math.round(existing.width) === roundedW && Math.round(existing.height) === roundedH) {
        return prev;
      }
      return { ...prev, [pageNum]: { width: roundedW, height: roundedH } };
    });
  }, []);

  // Visible pages in continuous mode
  const [visiblePages, setVisiblePages] = useState<Set<number>>(new Set([currentPage]));

  // Text selection popover state
  const [selectionPopover, setSelectionPopover] = useState<{
    x: number;
    y: number;
    page: number;
    text: string;
    rects: { x: number; y: number; width: number; height: number }[];
  } | null>(null);
  const [copied, setCopied] = useState(false);

  // Debounced zoom for canvas re-rendering
  const [renderZoom, setRenderZoom] = useState(zoom);
  useEffect(() => {
    const timer = setTimeout(() => {
      setRenderZoom(zoom);
    }, 150);
    return () => clearTimeout(timer);
  }, [zoom]);

  // Read base page dimensions from page 1 when pdfDoc loads
  useEffect(() => {
    let active = true;
    if (pdfDoc) {
      pdfDoc
        .getPage(1)
        .then((p) => {
          if (!active) return;
          const vp = p.getViewport({ scale: 1, rotation: p.rotate });
          setBasePageSize({ width: vp.width, height: vp.height });
          p.cleanup();
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [pdfDoc]);

  // Paper styling validated to canonical 4 palettes
  const validatedTone = validatePaperTone(paperTone);
  const currentPaperTheme = PAPER_THEMES[validatedTone];

  // Colors for highlights tuned for paper reading tone contrast
  const getHighlightColor = useCallback(
    (c: 'yellow' | 'indigo' | 'emerald' | 'rose') => {
      if (validatedTone === 'dark') {
        switch (c) {
          case 'yellow':
            return 'rgba(253, 224, 71, 0.45)';
          case 'indigo':
            return 'rgba(165, 180, 252, 0.45)';
          case 'emerald':
            return 'rgba(110, 231, 183, 0.45)';
          case 'rose':
            return 'rgba(253, 164, 175, 0.45)';
        }
      }
      switch (c) {
        case 'yellow':
          return 'rgba(250, 204, 21, 0.4)';
        case 'indigo':
          return 'rgba(129, 140, 248, 0.4)';
        case 'emerald':
          return 'rgba(52, 211, 153, 0.4)';
        case 'rose':
          return 'rgba(251, 113, 133, 0.4)';
      }
    },
    [validatedTone]
  );

  // Total pages and layout measurements
  const totalPages = pdfDoc ? pdfDoc.numPages : currentDocument.totalPages;
  const PAGE_MARGIN = 32; // 16px top + 16px bottom from my-4

  const getPageUserRotation = useCallback(
    (pageNum: number): RotationAngle =>
      getEffectivePageRotation(rotation, pageRotations, pageNum),
    [rotation, pageRotations]
  );

  const getPageHeight = useCallback((pageNum: number): number => {
    const rawDims = customPageSizes[pageNum] || basePageSize;
    const dims = getRotatedDimensions(rawDims.width, rawDims.height, getPageUserRotation(pageNum));
    const h = Math.floor((dims.height * zoom) / 100);
    return h + PAGE_MARGIN;
  }, [customPageSizes, basePageSize, zoom, getPageUserRotation]);

  // Cumulative offsets for exact virtualization and scroll position calculation
  const cumulativeOffsets = useMemo(() => {
    const offsets = new Float64Array(totalPages + 1);
    offsets[0] = 0;
    for (let p = 1; p <= totalPages; p++) {
      offsets[p] = offsets[p - 1] + getPageHeight(p);
    }
    return offsets;
  }, [totalPages, getPageHeight]);

  // Virtualized page bounds: mount only pages within viewport +/- 1.5 screens
  const { startIndex, endIndex, topSpacerHeight, bottomSpacerHeight } = useMemo(() => {
    if (viewMode !== 'continuous' || totalPages <= 0) {
      return {
        startIndex: 1,
        endIndex: totalPages,
        topSpacerHeight: 0,
        bottomSpacerHeight: 0,
      };
    }

    const buffer = 1.5 * containerHeight;
    const minY = Math.max(0, scrollTop - buffer);
    const maxY = scrollTop + containerHeight + buffer;

    let start = 1;
    let end = totalPages;
    let foundStart = false;

    for (let p = 1; p <= totalPages; p++) {
      const pageTop = cumulativeOffsets[p - 1];
      const pageH = getPageHeight(p);
      const pageBottom = pageTop + pageH;

      if (!foundStart && pageBottom >= minY) {
        start = p;
        foundStart = true;
      }
      if (foundStart) {
        if (pageTop <= maxY) {
          end = p;
        } else {
          break;
        }
      }
    }

    const topHeight = start > 1 ? cumulativeOffsets[start - 1] : 0;
    const totalHeight = cumulativeOffsets[totalPages] || 0;
    const bottomHeight = end < totalPages ? totalHeight - cumulativeOffsets[end] : 0;

    return {
      startIndex: start,
      endIndex: end,
      topSpacerHeight: topHeight,
      bottomSpacerHeight: bottomHeight,
    };
  }, [viewMode, totalPages, containerHeight, scrollTop, cumulativeOffsets, getPageHeight]);

  // Initial scroll and page restoration once viewer mounts and is ready
  useEffect(() => {
    if (!viewerReady || !containerRef.current || totalPages <= 0) return;
    if (hasRestoredInitialScrollRef.current) return;

    hasRestoredInitialScrollRef.current = true;
    prevPageRef.current = currentPage;
    prevViewModeRef.current = viewMode;

    if (initialScrollTop > 0) {
      isProgrammaticScrollRef.current = true;
      containerRef.current.scrollTop = initialScrollTop;
      setScrollTop(initialScrollTop);
      if (scrollTimeoutRef.current) window.clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = window.setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 150);
    } else if (currentPage > 1) {
      const targetTop = cumulativeOffsets[Math.max(0, currentPage - 1)];
      isProgrammaticScrollRef.current = true;
      containerRef.current.scrollTop = targetTop;
      setScrollTop(targetTop);
      if (scrollTimeoutRef.current) window.clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = window.setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 150);
    }
  }, [viewerReady, totalPages, cumulativeOffsets, currentPage, initialScrollTop, viewMode]);

  // Measure container and page sizes to compute actual Fit-to-Width and Fit-to-Page zooms
  useEffect(() => {
    if (!onFitZoomChange || !containerRef.current) return;
    const container = containerRef.current;
    const paddingX = isDistractionFree ? 16 : 32;
    const availableW = Math.max(200, container.clientWidth - paddingX - 16);
    const availableH = Math.max(200, container.clientHeight - 48);
    const rawDims = customPageSizes[currentPage] || basePageSize;
    const dims = getRotatedDimensions(rawDims.width, rawDims.height, getPageUserRotation(currentPage));
    if (!dims.width || !dims.height) return;

    let calculatedFitWidth = Math.round((availableW / dims.width) * 100);
    if (viewMode === 'spread') {
      calculatedFitWidth = Math.round(((availableW - 24) / (2 * dims.width)) * 100);
    }
    const calculatedFitPage = Math.round((availableH / dims.height) * 100);

    const clampedFitWidth = Math.min(300, Math.max(50, calculatedFitWidth));
    const clampedFitPage = Math.min(300, Math.max(50, calculatedFitPage));

    onFitZoomChange(clampedFitWidth, clampedFitPage);
  }, [
    onFitZoomChange,
    currentPage,
    customPageSizes,
    basePageSize,
    viewMode,
    isDistractionFree,
    containerHeight,
    containerWidth,
    viewerReady,
    getPageUserRotation
  ]);

  // Scroll to active page when changed from outside (e.g. keyboard, thumbnails, toolbar)
  useEffect(() => {
    const pageChanged = prevPageRef.current !== currentPage;
    const viewModeChanged = prevViewModeRef.current !== viewMode;
    prevPageRef.current = currentPage;
    prevViewModeRef.current = viewMode;

    if (!hasRestoredInitialScrollRef.current) return;
    if (!pageChanged && !viewModeChanged) return;

    if (lastScrollReportedPageRef.current === currentPage) {
      lastScrollReportedPageRef.current = null;
      return;
    }
    lastScrollReportedPageRef.current = null;

    if (viewMode === 'continuous' && containerRef.current && totalPages > 0) {
      const targetTop = cumulativeOffsets[Math.max(0, currentPage - 1)];
      isProgrammaticScrollRef.current = true;
      const behavior = getScrollBehavior({ smoothScrolling: smoothScrollingRef.current });
      containerRef.current.scrollTo({ top: targetTop, behavior });
      if (scrollTimeoutRef.current) window.clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = window.setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, behavior === 'smooth' ? 500 : 50);
    }
  }, [currentPage, viewMode, cumulativeOffsets, totalPages]);

  // Handle container scroll in continuous mode to update currentPage without DOM querying
  const handleScroll = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const containerTop = container.scrollTop;
    setScrollTop(containerTop);
    onScrollTopChange?.(containerTop);

    if (!hasRestoredInitialScrollRef.current || isProgrammaticScrollRef.current || viewMode !== 'continuous' || totalPages <= 0) return;

    window.requestAnimationFrame(() => {
      const targetY = containerTop + 40;
      let closestPage = 1;
      let minDistance = Infinity;

      for (let p = 1; p <= totalPages; p++) {
        const pageTop = cumulativeOffsets[p - 1];
        const distance = Math.abs(pageTop - targetY);
        if (distance < minDistance) {
          minDistance = distance;
          closestPage = p;
        }
        if (pageTop > targetY && distance > minDistance) {
          break;
        }
      }

      if (closestPage !== currentPage) {
        lastScrollReportedPageRef.current = closestPage;
        onPageChange(closestPage);
      }
    });
  }, [totalPages, cumulativeOffsets, currentPage, onPageChange, viewMode, onScrollTopChange]);

  // Selection detection on mouse up
  const handleMouseUp = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) {
      setSelectionPopover(null);
      return;
    }

    const text = selection.toString().trim();
    if (!text) {
      setSelectionPopover(null);
      return;
    }

    try {
      const range = selection.getRangeAt(0);
      const startNode = range.startContainer;
      const element = startNode.nodeType === Node.ELEMENT_NODE
        ? (startNode as HTMLElement)
        : startNode.parentElement;

      const pageEl = element?.closest('[data-page-number]') as HTMLElement | null;
      if (!pageEl) return;

      const pageNum = parseInt(pageEl.dataset.pageNumber || '1', 10);
      const pageRect = pageEl.getBoundingClientRect();
      const clientRects = Array.from(range.getClientRects());

      if (clientRects.length === 0) return;

      // Calculate normalized rects (0..1 relative to canonical 0° page dimensions)
      const pageUserRot = getPageUserRotation(pageNum);
      const rects = clientRects.map((r) =>
        inverseRotateNormalizedRect(
          {
            x: Math.max(0, (r.left - pageRect.left) / pageRect.width),
            y: Math.max(0, (r.top - pageRect.top) / pageRect.height),
            width: Math.min(1, r.width / pageRect.width),
            height: Math.min(1, r.height / pageRect.height)
          },
          pageUserRot
        )
      );

      // If highlighter tool is currently toggled active on toolbar: apply immediately!
      if (isHighlighterActive) {
        onAddHighlight(pageNum, text, activeHighlightColor, rects);
        selection.removeAllRanges();
        setSelectionPopover(null);
        return;
      }

      // Otherwise show popover above selection
      const firstRect = clientRects[0];
      setSelectionPopover({
        x: firstRect.left + firstRect.width / 2,
        y: firstRect.top - 12,
        page: pageNum,
        text,
        rects
      });
    } catch {
      setSelectionPopover(null);
    }
  }, [isHighlighterActive, activeHighlightColor, onAddHighlight, getPageUserRotation]);

  const handleApplyHighlight = (color: 'yellow' | 'indigo' | 'emerald' | 'rose') => {
    if (selectionPopover) {
      onAddHighlight(selectionPopover.page, selectionPopover.text, color, selectionPopover.rects);
      window.getSelection()?.removeAllRanges();
      setSelectionPopover(null);
    }
  };

  const handleCopy = () => {
    if (selectionPopover) {
      navigator.clipboard.writeText(selectionPopover.text);
      window.getSelection()?.removeAllRanges();
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setSelectionPopover(null);
      }, 1200);
    }
  };

  const handleCreateNote = () => {
    if (selectionPopover) {
      onAddNoteFromSelection(selectionPopover.page, selectionPopover.text);
      window.getSelection()?.removeAllRanges();
      setSelectionPopover(null);
    }
  };

  const pagesToRender = useMemo(() => {
    if (viewMode === 'single') {
      return [currentPage];
    }
    if (viewMode === 'spread') {
      const left = currentPage % 2 === 1 ? currentPage : Math.max(1, currentPage - 1);
      const right = left + 1;
      return right <= totalPages ? [left, right] : [left];
    }
    // Continuous mode: virtualized slice within viewport +/- 1.5 screens
    const count = endIndex - startIndex + 1;
    return Array.from({ length: Math.max(0, count) }, (_, i) => startIndex + i);
  }, [viewMode, currentPage, totalPages, startIndex, endIndex]);

  // If password required
  if (isPasswordRequired) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#0b0e14] p-6 text-slate-200">
        <div className="w-full max-w-md bg-[#121622] border border-white/[0.08] p-8 rounded-2xl shadow-2xl space-y-5 text-center">
          <div className="w-12 h-12 rounded-xl bg-accent-500/15 text-accent-400 mx-auto flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-serif font-medium text-white">Protected Document</h3>
            <p className="text-xs text-slate-400 mt-1">
              This PDF is encrypted. Enter password to unlock.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onPasswordSubmit?.(passwordInput);
            }}
            className="space-y-4"
          >
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Enter password..."
              className="w-full bg-[#161c29] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-accent-500 font-mono"
              autoFocus
            />
            <button
              type="submit"
              className="w-full py-2.5 bg-accent-600 hover:bg-accent-500 text-white rounded-lg text-xs font-medium transition-colors shadow-lg shadow-accent-600/20"
            >
              Unlock Document
            </button>
          </form>
        </div>
      </div>
    );
  }

  // If missing file state (file was moved or deleted)
  if (isFileNotFound) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#0b0e14] p-6 text-slate-200">
        <div className="w-full max-w-md bg-[#121622] border border-amber-500/30 p-8 rounded-2xl shadow-2xl space-y-5 text-center">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 text-amber-400 mx-auto flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-serif font-medium text-white">File not found</h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              <span className="font-semibold text-slate-300">{currentDocument.filename}</span> could not be found at its saved location. It may have been moved, renamed, or deleted.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              onClick={onLocateFile}
              className="inline-flex items-center gap-2 px-4 py-2 bg-accent-600 hover:bg-accent-500 text-white rounded-lg text-xs font-medium transition-colors shadow-lg shadow-accent-600/20"
            >
              <FolderOpen className="w-4 h-4" />
              <span>Locate File</span>
            </button>
            <button
              onClick={onRemoveMissingFile}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 rounded-lg text-xs font-medium transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // If error state
  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#0b0e14] p-6 text-slate-200">
        <div className="w-full max-w-md bg-[#121622] border border-rose-500/30 p-8 rounded-2xl shadow-2xl space-y-4 text-center">
          <div className="w-12 h-12 rounded-xl bg-rose-500/15 text-rose-400 mx-auto flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-serif font-medium text-white">Unable to Load PDF</h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              {error}
            </p>
          </div>
          <button
            onClick={onOpenFileClick}
            className="inline-flex items-center gap-2 px-4 py-2 bg-accent-600 hover:bg-accent-500 text-white rounded-lg text-xs font-medium transition-colors shadow-lg shadow-accent-600/20"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Open Another File</span>
          </button>
        </div>
      </div>
    );
  }

  // If loading
  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#0b0e14] p-6 text-slate-200 gap-3">
        <Loader2 className="w-8 h-8 text-accent-400 animate-spin" />
        <span className="text-xs text-slate-400 font-mono">Rendering PDF pages...</span>
      </div>
    );
  }

  // If no pdfDoc (e.g. initial demo books without fileData or need re-opening)
  if (!pdfDoc) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#0b0e14] p-6 text-slate-200">
        <div className="w-full max-w-md bg-[#121622] border border-white/[0.08] p-8 rounded-2xl shadow-2xl space-y-5 text-center">
          <div className="w-12 h-12 rounded-xl bg-accent-500/10 text-accent-400 mx-auto flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-serif font-medium text-white">Open this file again to read it</h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Select or drop a real PDF from your computer to begin reading with full text selection, outlines, and notes.
            </p>
          </div>
          <button
            onClick={onOpenFileClick}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-accent-600 hover:bg-accent-500 text-white rounded-lg text-xs font-medium transition-colors shadow-lg shadow-accent-600/25"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Open PDF File</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      onMouseUp={handleMouseUp}
      className={`flex-1 overflow-y-auto bg-[#0b0e14] relative transition-all duration-200 select-text ${
        isDistractionFree ? 'p-2' : 'p-4'
      }`}
    >
      {/* Background ambient lighting */}
      <div className="absolute inset-0 bg-gradient-to-b from-accent-950/10 via-transparent to-black/40 pointer-events-none" />

      {/* Pages Canvas Container */}
      <div
        className={`relative z-10 flex ${
          viewMode === 'spread' ? 'flex-row justify-center gap-6' : 'flex-col items-center'
        } min-h-full py-6`}
      >
        {viewMode === 'continuous' && topSpacerHeight > 0 && (
          <div
            style={{ height: `${topSpacerHeight}px`, width: '100%', flexShrink: 0 }}
            aria-hidden="true"
          />
        )}

        {pagesToRender.map((pageNum) => {
          const pageUserRot = getPageUserRotation(pageNum);
          const rawDims = customPageSizes[pageNum] || basePageSize;
          const dims = getRotatedDimensions(rawDims.width, rawDims.height, pageUserRot);
          const displayWidth = Math.floor((dims.width * zoom) / 100);
          const displayHeight = Math.floor((dims.height * zoom) / 100);

          return (
            <SinglePDFPage
              key={`${currentDocument.id}-p${pageNum}`}
              pdfDoc={pdfDoc}
              pageNumber={pageNum}
              zoom={renderZoom}
              pageRotation={pageUserRot}
              displayWidth={displayWidth}
              displayHeight={displayHeight}
              paperTheme={currentPaperTheme}
              paperTone={paperTone}
              highlights={highlights.filter((h) => h.page === pageNum)}
              getHighlightColor={getHighlightColor}
              containerElement={containerRef.current}
              onMeasuredSize={handleMeasuredSize}
              viewMode={viewMode}
              searchQuery={searchQuery}
              currentSearchMatch={currentSearchMatch}
              currentMatchOccurrence={currentMatchOccurrence}
              smoothScrolling={smoothScrolling}
            />
          );
        })}

        {viewMode === 'continuous' && bottomSpacerHeight > 0 && (
          <div
            style={{ height: `${bottomSpacerHeight}px`, width: '100%', flexShrink: 0 }}
            aria-hidden="true"
          />
        )}
      </div>

      {/* Floating Text Selection Popover */}
      {selectionPopover && (
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onMouseUp={(e) => {
            e.stopPropagation();
          }}
          style={{
            position: 'fixed',
            left: `${selectionPopover.x}px`,
            top: `${selectionPopover.y}px`,
            transform: 'translate(-50%, -100%)'
          }}
          className="z-50 bg-[#161b26] border border-white/20 rounded-lg shadow-2xl p-1.5 flex items-center gap-1.5 backdrop-blur-md text-xs select-none animate-in fade-in zoom-in-95 duration-150"
        >
          {/* Highlight Colors */}
          <div className="flex items-center gap-1 pr-1 border-r border-white/10">
            {(['yellow', 'indigo', 'emerald', 'rose'] as const).map((color) => (
              <button
                key={color}
                onClick={() => handleApplyHighlight(color)}
                className="w-5 h-5 rounded-full hover:scale-110 transition-transform"
                style={{
                  backgroundColor:
                    color === 'yellow'
                      ? '#fde047'
                      : color === 'indigo'
                      ? '#818cf8'
                      : color === 'emerald'
                      ? '#34d399'
                      : '#fb7185'
                }}
                title={`Highlight in ${color}`}
                aria-label={`Highlight in ${color}`}
              />
            ))}
          </div>

          <button
            onClick={handleCreateNote}
            className="flex items-center gap-1 px-2 py-1 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-accent-400" />
            <span>Note</span>
          </button>

          <button
            onClick={handleCopy}
            className="flex items-center gap-1 px-2 py-1 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      )}
    </div>
  );
});

interface SinglePDFPageProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  pageRotation: RotationAngle;
  displayWidth: number;
  displayHeight: number;
  paperTheme: PaperThemeDefinition;
  paperTone: PaperTone;
  highlights: Highlight[];
  getHighlightColor: (c: 'yellow' | 'indigo' | 'emerald' | 'rose') => string;
  containerElement: HTMLDivElement | null;
  onMeasuredSize: (pageNum: number, w: number, h: number) => void;
  viewMode: 'continuous' | 'single' | 'spread';
  searchQuery?: string;
  currentSearchMatch?: SearchMatch | null;
  currentMatchOccurrence?: number;
  smoothScrolling?: boolean;
}

const SinglePDFPage: React.FC<SinglePDFPageProps> = React.memo(({
  pdfDoc,
  pageNumber,
  zoom,
  pageRotation,
  displayWidth,
  displayHeight,
  paperTheme,
  paperTone,
  highlights,
  getHighlightColor,
  containerElement,
  onMeasuredSize,
  viewMode,
  searchQuery = '',
  currentSearchMatch = null,
  currentMatchOccurrence = 0,
  smoothScrolling = true
}) => {
  const pageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const renderTaskRef = useRef<any>(null);
  const isRenderedRef = useRef(false);
  const [isRendered, setIsRendered] = useState(false);
  const smoothScrollingRef = useRef(smoothScrolling);
  smoothScrollingRef.current = smoothScrolling;

  // Keep latest search props in refs so render effect does not recreate on query/match changes
  const searchQueryRef = useRef(searchQuery);
  searchQueryRef.current = searchQuery;
  const currentSearchMatchRef = useRef(currentSearchMatch);
  currentSearchMatchRef.current = currentSearchMatch;
  const currentMatchOccurrenceRef = useRef(currentMatchOccurrence);
  currentMatchOccurrenceRef.current = currentMatchOccurrence;

  // Apply search highlights onto text layer spans
  const applySearchHighlights = useCallback(() => {
    const textLayerContainer = textLayerRef.current;
    if (!textLayerContainer) return;

    // Clean old marks with replaceWith + normalize
    const oldMarks = textLayerContainer.querySelectorAll('.vela-search-highlight');
    oldMarks.forEach((mark) => {
      mark.replaceWith(document.createTextNode(mark.textContent || ''));
    });
    textLayerContainer.normalize();

    const query = searchQueryRef.current;
    if (!query || !query.trim()) return;
    const normQuery = normalizeArabicAndLatin(query.trim());
    if (!normQuery) return;

    const currentMatch = currentSearchMatchRef.current;
    const matchOccurrence = currentMatchOccurrenceRef.current ?? 0;
    const isCurrentMatchPage = currentMatch?.page === pageNumber;

    const spans = textLayerContainer.querySelectorAll('span');
    let pageMatchIdx = 0;

    spans.forEach((span) => {
      const text = span.textContent || '';
      if (!text) return;

      const { norm, map } = normalizeWithMap(text);
      if (!norm || norm.length < normQuery.length) return;

      // Find ALL match occurrences inside this span using mapped indices
      const matchRanges: { origStart: number; origEnd: number }[] = [];
      let searchIdx = 0;
      while (searchIdx <= norm.length - normQuery.length) {
        const foundIdx = norm.indexOf(normQuery, searchIdx);
        if (foundIdx === -1) break;

        const origStart = map[foundIdx];
        const origEnd = map[foundIdx + normQuery.length - 1] + 1;
        matchRanges.push({ origStart, origEnd });
        searchIdx = foundIdx + normQuery.length;
      }

      if (matchRanges.length === 0) return;

      const fragment = document.createDocumentFragment();
      let lastIndex = 0;

      for (const range of matchRanges) {
        if (range.origStart > lastIndex) {
          fragment.appendChild(document.createTextNode(text.slice(lastIndex, range.origStart)));
        }

        const isCurrent = isCurrentMatchPage && pageMatchIdx === matchOccurrence;
        pageMatchIdx++;

        const isDark = paperTone === 'dark';
        const mark = document.createElement('mark');
        mark.className = `vela-search-highlight ${
          isCurrent
            ? 'bg-amber-500 text-black font-semibold ring-2 ring-amber-400'
            : isDark
            ? 'bg-amber-400/50 text-white font-medium'
            : 'bg-amber-400/40 text-inherit'
        } rounded-xs px-0.5 pointer-events-auto transition-all`;
        mark.textContent = text.slice(range.origStart, range.origEnd);
        fragment.appendChild(mark);

        if (isCurrent) {
          const behavior = getScrollBehavior({ smoothScrolling: smoothScrollingRef.current });
          mark.scrollIntoView({ block: 'center', behavior });
        }

        lastIndex = range.origEnd;
      }

      if (lastIndex < text.length) {
        fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
      }

      span.innerHTML = '';
      span.appendChild(fragment);
    });
  }, [pageNumber]);

  // Re-apply highlights when search props change
  useEffect(() => {
    applySearchHighlights();
  }, [searchQuery, currentSearchMatch, currentMatchOccurrence, applySearchHighlights]);

  // Canvas memory release ONLY when component truly unmounts from DOM
  useEffect(() => {
    return () => {
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
    };
  }, []);

  // Render canvas & textLayer when mounted within virtualized viewport window
  useEffect(() => {
    let isCancelled = false;

    const renderPage = async () => {
      try {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {}
          renderTaskRef.current = null;
        }

        const page = await pdfDoc.getPage(pageNumber);
        if (isCancelled) {
          page.cleanup();
          return;
        }

        // Inform parent of canonical unrotated page dimensions without interrupting current render
        const baseVp = page.getViewport({ scale: 1, rotation: page.rotate });
        window.requestAnimationFrame(() => {
          onMeasuredSize(pageNumber, baseVp.width, baseVp.height);
        });

        const canvas = canvasRef.current;
        if (!canvas) {
          page.cleanup();
          return;
        }

        const pdfRotation = getPdfViewportRotation(page.rotate, pageRotation);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        let scale = (zoom / 100) * dpr;
        let viewport = page.getViewport({ scale, rotation: pdfRotation });

        // Cap at 8 megapixels for RAM safety
        const megapixels = (viewport.width * viewport.height) / 1_000_000;
        if (megapixels > 8) {
          scale *= Math.sqrt(8 / megapixels);
          viewport = page.getViewport({ scale, rotation: pdfRotation });
        }

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${displayWidth}px`;
        canvas.style.height = `${displayHeight}px`;

        // Apply dark tone filter directly to canvas bitmap
        canvas.style.filter = paperTheme.filter;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          page.cleanup();
          return;
        }

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport
        };

        const renderTask = page.render(renderContext as any);
        renderTaskRef.current = renderTask;

        await renderTask.promise;
        renderTaskRef.current = null;

        if (isCancelled) {
          page.cleanup();
          return;
        }

        // Render PDF.js Text Layer on top of the canvas
        const textLayerContainer = textLayerRef.current;
        if (textLayerContainer) {
          textLayerContainer.replaceChildren();
          const textContent = await page.getTextContent();
          if (isCancelled) {
            page.cleanup();
            return;
          }

          const textViewport = page.getViewport({ scale: zoom / 100, rotation: pdfRotation });
          textLayerContainer.style.setProperty('--total-scale-factor', `${textViewport.scale}`);
          textLayerContainer.style.setProperty('--scale-round-x', '1px');
          textLayerContainer.style.setProperty('--scale-round-y', '1px');
          const textLayer = new TextLayer({
            textContentSource: textContent,
            container: textLayerContainer,
            viewport: textViewport
          });

          await textLayer.render();
          applySearchHighlights();
        }

        isRenderedRef.current = true;
        setIsRendered(true);
        page.cleanup();
      } catch (err: any) {
        if (err?.name !== 'RenderingCancelledException') {
          console.warn(`[DocumentViewer] Page ${pageNumber} render warning:`, err);
        }
      }
    };

    renderPage();

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
        renderTaskRef.current = null;
      }
      if (textLayerRef.current) {
        textLayerRef.current.replaceChildren();
        textLayerRef.current.removeAttribute('data-main-rotation');
      }
      isRenderedRef.current = false;
      setIsRendered(false);
    };
  }, [pdfDoc, pageNumber, zoom, pageRotation, displayWidth, displayHeight, paperTheme.filter, onMeasuredSize, applySearchHighlights]);

  return (
    <div
      ref={pageRef}
      data-page-number={pageNumber}
      style={{
        width: `${displayWidth}px`,
        height: `${displayHeight}px`,
        minHeight: `${displayHeight}px`,
        backgroundColor: paperTheme.bg,
        color: paperTheme.text
      }}
      className={`relative shadow-2xl rounded-sm my-4 transition-shadow border ${paperTheme.border} select-text overflow-hidden`}
    >
      {/* Page Loading Placeholder (honoring paper reading tone) */}
      {!isRendered && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none z-0"
          style={{ backgroundColor: paperTheme.bg, color: paperTheme.text }}
        >
          <span className="text-xs font-mono opacity-40">Page {pageNumber}</span>
        </div>
      )}

      {/* Canvas Layer */}
      <canvas ref={canvasRef} className="block absolute inset-0 z-0" />

      {/* PDF.js Text Layer for real text selection & copying */}
      <div
        ref={textLayerRef}
        style={{
          position: 'absolute',
          inset: 0,
          ['--total-scale-factor' as any]: `${zoom / 100}`,
          ['--scale-round-x' as any]: '1px',
          ['--scale-round-y' as any]: '1px'
        }}
        className="textLayer z-10"
      />

      {/* Highlights Overlay (Normalized rects aligned with text) */}
      <div className="absolute inset-0 pointer-events-none z-[5]">
        {highlights.map((hl) => (
          <React.Fragment key={hl.id}>
            {hl.rects?.map((r, i) => {
              const rotated = rotateNormalizedRect(r, pageRotation);
              return (
                <div
                  key={i}
                  style={{
                    position: 'absolute',
                    left: `${rotated.x * 100}%`,
                    top: `${rotated.y * 100}%`,
                    width: `${rotated.width * 100}%`,
                    height: `${rotated.height * 100}%`,
                    backgroundColor: getHighlightColor(hl.color),
                    mixBlendMode: paperTone === 'dark' ? 'screen' : 'multiply',
                    borderRadius: '1px'
                  }}
                />
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
});
