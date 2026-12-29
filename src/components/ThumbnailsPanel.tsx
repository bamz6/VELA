import React, { useRef, useEffect, useState, useCallback } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { DocumentItem, PaperTone, RotationAngle } from '../types';
import { PAPER_THEMES, validatePaperTone, PaperThemeDefinition } from '../utils/paperTheme';
import { getScrollBehavior } from '../utils/scrollBehavior';
import { getEffectivePageRotation, getPdfViewportRotation } from '../utils/rotation';

interface ThumbnailsPanelProps {
  document: DocumentItem;
  currentPage: number;
  onSelectPage: (page: number) => void;
  pdfDoc?: PDFDocumentProxy | null;
  paperTone?: PaperTone;
  smoothScrolling?: boolean;
  rotation?: RotationAngle;
  pageRotations?: Record<number, RotationAngle>;
}

export const THUMBNAIL_CARD_HEIGHT = 148; // 128px card + 20px page number
export const THUMBNAIL_GAP = 16;          // 16px gap between rows
export const ITEM_HEIGHT = THUMBNAIL_CARD_HEIGHT + THUMBNAIL_GAP; // Exactly 164px total row height

// LRU Cache with strict cap of 30 thumbnails to keep RAM low
class ThumbnailLruCache {
  private max: number;
  private cache = new Map<string, string>();

  constructor(max = 30) {
    this.max = max;
  }

  get(key: string): string | undefined {
    const val = this.cache.get(key);
    if (val !== undefined) {
      // Refresh order
      this.cache.delete(key);
      this.cache.set(key, val);
    }
    return val;
  }

  set(key: string, val: string): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.max) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) {
        const oldVal = this.cache.get(oldestKey);
        if (oldVal && oldVal.startsWith('blob:')) {
          URL.revokeObjectURL(oldVal);
        }
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, val);
  }

  clear(): void {
    for (const val of this.cache.values()) {
      if (val.startsWith('blob:')) {
        URL.revokeObjectURL(val);
      }
    }
    this.cache.clear();
  }
}

const globalThumbnailCache = new ThumbnailLruCache(30);

// Global concurrency limiter: max 2 simultaneous thumbnail renders
class ThumbnailRenderQueue {
  private active = 0;
  private maxConcurrent = 2;
  private queue: Array<() => Promise<void>> = [];

  enqueue(task: () => Promise<void>): () => void {
    let cancelled = false;

    const runner = async () => {
      if (cancelled) return;
      this.active++;
      try {
        await task();
      } finally {
        this.active--;
        this.runNext();
      }
    };

    if (this.active < this.maxConcurrent) {
      runner();
    } else {
      this.queue.push(runner);
    }

    return () => {
      cancelled = true;
      const idx = this.queue.indexOf(runner);
      if (idx !== -1) {
        this.queue.splice(idx, 1);
      }
    };
  }

  private runNext() {
    if (this.queue.length > 0 && this.active < this.maxConcurrent) {
      const next = this.queue.shift();
      next?.();
    }
  }
}

const renderQueue = new ThumbnailRenderQueue();

export const ThumbnailsPanel: React.FC<ThumbnailsPanelProps> = React.memo(({
  document,
  currentPage,
  onSelectPage,
  pdfDoc,
  paperTone,
  smoothScrolling,
  rotation = 0,
  pageRotations = {}
}) => {
  const validatedTone = validatePaperTone(paperTone);
  const paperTheme = PAPER_THEMES[validatedTone];
  const containerRef = useRef<HTMLDivElement>(null);
  const smoothScrollingRef = useRef(smoothScrolling);
  smoothScrollingRef.current = smoothScrolling;
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(600);

  const total = pdfDoc ? pdfDoc.numPages : document.totalPages;

  // Track container height
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    setContainerHeight(el.clientHeight || 600);
    const observer = new ResizeObserver((entries) => {
      if (entries[0]) {
        setContainerHeight(entries[0].contentRect.height);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Update scrollTop on scroll
  const handleScroll = useCallback(() => {
    if (containerRef.current) {
      setScrollTop(containerRef.current.scrollTop);
    }
  }, []);

  // Auto-scroll active thumbnail into view
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const targetTop = (currentPage - 1) * ITEM_HEIGHT;
    const isVisible = targetTop >= container.scrollTop && targetTop + ITEM_HEIGHT <= container.scrollTop + container.clientHeight;

    if (!isVisible) {
      const behavior = getScrollBehavior({ smoothScrolling: smoothScrollingRef.current });
      container.scrollTo({
        top: Math.max(0, targetTop - container.clientHeight / 2 + ITEM_HEIGHT / 2),
        behavior
      });
    }
  }, [currentPage]);

  // True virtualization: only ~6-10 rows exist in the DOM at any time
  const startIndex = Math.max(0, Math.floor(scrollTop / ITEM_HEIGHT) - 1);
  const endIndex = Math.min(total, Math.ceil((scrollTop + containerHeight) / ITEM_HEIGHT) + 1);

  const visiblePages: number[] = [];
  for (let i = startIndex + 1; i <= endIndex; i++) {
    visiblePages.push(i);
  }

  const topPadding = startIndex * ITEM_HEIGHT;
  const bottomPadding = Math.max(0, (total - endIndex) * ITEM_HEIGHT);

  return (
    <div className="w-40 bg-[#0a0d14] border-r border-white/[0.07] flex flex-col select-none shrink-0 z-10">
      <div className="h-10 px-3 flex items-center justify-between border-b border-white/[0.05] text-[11px] font-medium text-slate-400">
        <span>Thumbnails</span>
        <span className="text-[10px] text-slate-500 font-mono">{total}p</span>
      </div>

      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-3 py-4"
      >
        {/* Top spacer for virtualization */}
        {topPadding > 0 && <div style={{ height: `${topPadding}px` }} />}

        {/* Only visible rows exist in DOM (~8-10 max) */}
        <div className="flex flex-col items-center">
          {visiblePages.map((pageNum) => {
            const isActive = pageNum === currentPage;
            return (
              <div
                key={pageNum}
                role="button"
                tabIndex={0}
                aria-label={`Go to page ${pageNum}`}
                onClick={() => onSelectPage(pageNum)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectPage(pageNum);
                  }
                }}
                className="flex flex-col items-center gap-1.5 cursor-pointer group focus:outline-none focus:ring-1 focus:ring-accent-500 rounded"
                style={{ height: `${THUMBNAIL_CARD_HEIGHT}px`, marginBottom: `${THUMBNAIL_GAP}px` }}
              >
                {/* Miniature Page Card */}
                <div
                  className={`w-24 h-32 rounded transition-all duration-150 overflow-hidden relative flex items-center justify-center border ${paperTheme.border} ${
                    isActive
                      ? 'ring-2 ring-accent-500 shadow-lg shadow-accent-500/25'
                      : 'opacity-80 group-hover:opacity-100 shadow-sm'
                  }`}
                  style={{
                    backgroundColor: paperTheme.bg,
                    color: paperTheme.text
                  }}
                >
                  <ThumbnailCanvas
                    pdfDoc={pdfDoc}
                    pageNumber={pageNum}
                    paperTheme={paperTheme}
                    pageRotation={getEffectivePageRotation(rotation, pageRotations, pageNum)}
                  />
                </div>

                <span
                  className={`text-[11px] font-mono transition-colors ${
                    isActive ? 'text-accent-400 font-semibold' : 'text-slate-500 group-hover:text-slate-300'
                  }`}
                >
                  {pageNum}
                </span>
              </div>
            );
          })}
        </div>

        {/* Bottom spacer for virtualization */}
        {bottomPadding > 0 && <div style={{ height: `${bottomPadding}px` }} />}
      </div>
    </div>
  );
});

interface ThumbnailCanvasProps {
  pdfDoc?: PDFDocumentProxy | null;
  pageNumber: number;
  paperTheme: PaperThemeDefinition;
  pageRotation: RotationAngle;
}

const ThumbnailCanvas: React.FC<ThumbnailCanvasProps> = React.memo(({ pdfDoc, pageNumber, paperTheme, pageRotation }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cacheKey = pdfDoc
    ? `${(pdfDoc as any)._fingerprint || pdfDoc.numPages}-${pageNumber}-r${pageRotation}`
    : '';

  const [imageSrc, setImageSrc] = useState<string | null>(() => {
    return cacheKey ? globalThumbnailCache.get(cacheKey) || null : null;
  });

  useEffect(() => {
    if (!pdfDoc || !cacheKey) return;

    const cached = globalThumbnailCache.get(cacheKey);
    if (cached) {
      setImageSrc(cached);
      return;
    }

    let isCancelled = false;
    let renderTask: any = null;

    // Queue render with max 2 concurrent workers; cancel if row scrolls away
    const cancelQueue = renderQueue.enqueue(async () => {
      if (isCancelled) return;

      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (isCancelled) {
          page.cleanup();
          return;
        }

        const canvas = canvasRef.current;
        if (!canvas) {
          page.cleanup();
          return;
        }

        const pdfRotation = getPdfViewportRotation(page.rotate, pageRotation);
        const baseVp = page.getViewport({ scale: 1, rotation: pdfRotation });
        const scale = Math.min(96 / baseVp.width, 128 / baseVp.height);
        const vp = page.getViewport({ scale, rotation: pdfRotation });

        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          page.cleanup();
          return;
        }

        renderTask = page.render({ canvasContext: ctx, viewport: vp } as any);
        await renderTask.promise;

        if (!isCancelled) {
          try {
            const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
            globalThumbnailCache.set(cacheKey, dataUrl);
            setImageSrc(dataUrl);
          } catch {
            // fallback
          }
        }
        page.cleanup();
      } catch (err: any) {
        if (err?.name !== 'RenderingCancelledException') {
          // ignore error
        }
      }
    });

    return () => {
      isCancelled = true;
      cancelQueue();
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {}
      }
    };
  }, [pdfDoc, pageNumber, cacheKey, pageRotation]);

  return (
    <>
      {imageSrc ? (
        <img
          src={imageSrc}
          alt={`Page ${pageNumber}`}
          style={{ filter: paperTheme.filter }}
          className={`w-full h-full ${pageRotation === 90 || pageRotation === 270 ? 'object-contain' : 'object-cover'} transition-opacity duration-150`}
        />
      ) : (
        <>
          <canvas
            ref={canvasRef}
            style={{ filter: paperTheme.filter }}
            className={`w-full h-full ${pageRotation === 90 || pageRotation === 270 ? 'object-contain' : 'object-cover'} opacity-0`}
          />
          <div
            className="absolute inset-0 flex items-center justify-center text-[10px] font-mono"
            style={{ color: paperTheme.text }}
          >
            {pageNumber}
          </div>
        </>
      )}
    </>
  );
});
