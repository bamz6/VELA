import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Maximize2,
  Minimize2,
  Printer,
  FileDown,
  Highlighter,
  Bookmark as BookmarkIcon,
  Columns,
  Square,
  BookOpen,
  PanelRightClose,
  PanelRightOpen,
  ChevronDown,
  RotateCcw,
  RotateCw
} from 'lucide-react';
import { RotationAngle } from '../types';

interface ReaderToolbarProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  zoom: number;
  onZoomChange: (newZoom: number) => void;
  onFitWidth?: () => void;
  onFitPage?: () => void;
  viewMode: 'continuous' | 'single' | 'spread';
  onViewModeChange: (mode: 'continuous' | 'single' | 'spread') => void;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  onPrint: () => void;
  onExportWithNotes?: () => void;
  isRightPanelOpen: boolean;
  onToggleRightPanel: () => void;
  isDistractionFree: boolean;
  onToggleDistractionFree: () => void;
  activeHighlightColor: 'yellow' | 'indigo' | 'emerald' | 'rose';
  onSelectHighlightColor: (color: 'yellow' | 'indigo' | 'emerald' | 'rose') => void;
  isHighlighterActive: boolean;
  onToggleHighlighter: () => void;
  rotation?: RotationAngle;
  currentPageRotation?: RotationAngle;
  onRotateDocument?: (delta: 90 | -90) => void;
  onRotatePage?: (delta: 90 | -90) => void;
  onResetDocumentRotation?: () => void;
  onResetPageRotation?: () => void;
}

export const ReaderToolbar: React.FC<ReaderToolbarProps> = ({
  currentPage,
  totalPages,
  onPageChange,
  zoom,
  onZoomChange,
  onFitWidth,
  onFitPage,
  viewMode,
  onViewModeChange,
  isBookmarked,
  onToggleBookmark,
  onPrint,
  onExportWithNotes,
  isRightPanelOpen,
  onToggleRightPanel,
  isDistractionFree,
  onToggleDistractionFree,
  activeHighlightColor,
  onSelectHighlightColor,
  isHighlighterActive,
  onToggleHighlighter,
  rotation = 0,
  currentPageRotation = 0,
  onRotateDocument,
  onRotatePage,
  onResetDocumentRotation,
  onResetPageRotation
}) => {
  const [pageInputValue, setPageInputValue] = useState(currentPage.toString());
  const [isZoomMenuOpen, setIsZoomMenuOpen] = useState(false);
  const [isColorMenuOpen, setIsColorMenuOpen] = useState(false);
  const [isRotateMenuOpen, setIsRotateMenuOpen] = useState(false);

  const zoomMenuRef = useRef<HTMLDivElement>(null);
  const colorMenuRef = useRef<HTMLDivElement>(null);
  const rotateMenuRef = useRef<HTMLDivElement>(null);

  // Close menus on outside click or Escape
  useEffect(() => {
    if (!isZoomMenuOpen && !isColorMenuOpen && !isRotateMenuOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (isZoomMenuOpen && zoomMenuRef.current && !zoomMenuRef.current.contains(target)) {
        setIsZoomMenuOpen(false);
      }
      if (isColorMenuOpen && colorMenuRef.current && !colorMenuRef.current.contains(target)) {
        setIsColorMenuOpen(false);
      }
      if (isRotateMenuOpen && rotateMenuRef.current && !rotateMenuRef.current.contains(target)) {
        setIsRotateMenuOpen(false);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsZoomMenuOpen(false);
        setIsColorMenuOpen(false);
        setIsRotateMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isZoomMenuOpen, isColorMenuOpen, isRotateMenuOpen]);

  // Sync input value with current page prop
  useEffect(() => {
    setPageInputValue(currentPage.toString());
  }, [currentPage]);

  const handlePageInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseInt(pageInputValue, 10);
    if (!isNaN(p) && p >= 1 && p <= totalPages) {
      onPageChange(p);
    } else {
      setPageInputValue(currentPage.toString());
    }
  };

  // Spread mode page calculation
  const isSpread = viewMode === 'spread';
  const leftPage = isSpread ? (currentPage % 2 === 1 ? currentPage : Math.max(1, currentPage - 1)) : currentPage;
  const rightPage = leftPage + 1;
  const isPrevDisabled = currentPage <= 1;
  const isNextDisabled = isSpread ? (rightPage >= totalPages || leftPage >= totalPages) : currentPage >= totalPages;

  const handlePrevPage = () => {
    if (isSpread) {
      onPageChange(Math.max(1, leftPage - 2));
    } else {
      onPageChange(currentPage - 1);
    }
  };

  const handleNextPage = () => {
    if (isSpread) {
      onPageChange(Math.min(totalPages, leftPage + 2));
    } else {
      onPageChange(currentPage + 1);
    }
  };

  const zoomPresets = [50, 75, 100, 125, 150, 175, 200, 250];

  return (
    <div className="h-12 bg-[#0d111a] border-b border-white/[0.07] px-4 flex items-center justify-between select-none z-20 text-slate-300">
      {/* Left: Page Navigation */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handlePrevPage}
          disabled={isPrevDisabled}
          className="p-1.5 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 disabled:opacity-30 disabled:hover:bg-transparent transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
          title="Previous Page (Left Arrow)"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <form onSubmit={handlePageInputSubmit} className="flex items-center gap-1.5 text-xs text-slate-300">
          <input
            type="text"
            value={pageInputValue}
            onChange={(e) => setPageInputValue(e.target.value)}
            onBlur={handlePageInputSubmit}
            aria-label="Current page number"
            className="w-10 bg-[#161c29] border border-white/[0.1] rounded px-1.5 py-0.5 text-center text-xs text-slate-100 focus:outline-none focus:border-accent-500 font-mono"
          />
          <span className="text-slate-500">/</span>
          <span className="text-slate-400 font-mono text-xs">{totalPages}</span>
        </form>

        <button
          type="button"
          onClick={handleNextPage}
          disabled={isNextDisabled}
          className="p-1.5 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 disabled:opacity-30 disabled:hover:bg-transparent transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
          title="Next Page (Right Arrow)"
          aria-label="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Center: Zoom and Display Controls */}
      <div className="flex items-center gap-1.5 bg-[#121622]/80 border border-white/[0.06] px-2 py-1 rounded-lg">
        {/* Zoom Dropdown */}
        <div className="relative" ref={zoomMenuRef}>
          <button
            type="button"
            onClick={() => setIsZoomMenuOpen(!isZoomMenuOpen)}
            className="flex items-center gap-1 px-2 py-0.5 text-xs font-mono text-slate-300 hover:text-white rounded hover:bg-white/[0.05] transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
            aria-label={`Zoom level, currently ${Math.round(zoom)}%`}
            aria-haspopup="listbox"
            aria-expanded={isZoomMenuOpen}
          >
            <span>{Math.round(zoom)}%</span>
            <ChevronDown className="w-3 h-3 text-slate-500" />
          </button>

          {isZoomMenuOpen && (
            <div
              role="listbox"
              aria-label="Zoom presets"
              className="absolute top-full left-0 mt-1 w-24 bg-[#141924] border border-white/[0.1] rounded-md shadow-xl py-1 z-50 text-xs"
            >
              {zoomPresets.map((pz) => (
                <button
                  key={pz}
                  type="button"
                  role="option"
                  aria-selected={Math.round(zoom) === pz}
                  onClick={() => {
                    onZoomChange(pz);
                    setIsZoomMenuOpen(false);
                  }}
                  className={`w-full px-3 py-1 text-left hover:bg-accent-600/20 hover:text-white font-mono flex items-center justify-between focus:outline-none focus:bg-accent-600/30 ${
                    Math.round(zoom) === pz ? 'text-accent-400 font-semibold' : 'text-slate-300'
                  }`}
                  aria-label={`${pz}%`}
                >
                  <span>{pz}%</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="w-[1px] h-3.5 bg-white/[0.08]" />

        <button
          type="button"
          onClick={() => onZoomChange(Math.max(50, zoom - 15))}
          className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
          title="Zoom Out (Ctrl -)"
          aria-label="Zoom out"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onZoomChange(Math.min(300, zoom + 15))}
          className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
          title="Zoom In (Ctrl +)"
          aria-label="Zoom in"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        <div className="w-[1px] h-3.5 bg-white/[0.08]" />

        {/* Fit Width */}
        <button
          type="button"
          onClick={onFitWidth ? onFitWidth : () => onZoomChange(135)}
          className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
          title="Fit to Width"
          aria-label="Fit to width"
        >
          <Columns className="w-3.5 h-3.5" />
        </button>

        {/* Fit Page */}
        <button
          type="button"
          onClick={onFitPage ? onFitPage : () => onZoomChange(100)}
          className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
          title="Fit to Page"
          aria-label="Fit to page"
        >
          <Square className="w-3.5 h-3.5" />
        </button>

        <div className="w-[1px] h-3.5 bg-white/[0.08]" />

        {/* View Mode Toggle */}
        <button
          type="button"
          onClick={() => {
            const nextMode = viewMode === 'continuous' ? 'single' : viewMode === 'single' ? 'spread' : 'continuous';
            onViewModeChange(nextMode);
          }}
          className={`p-1 rounded transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400 ${
            viewMode === 'continuous'
              ? 'text-accent-400 bg-accent-500/10'
              : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
          }`}
          title={`View Mode: ${viewMode} (Click to toggle)`}
          aria-label={`View mode: ${viewMode}. Click to switch view mode.`}
        >
          <BookOpen className="w-3.5 h-3.5" />
        </button>

        {/* Rotation Controls (Document & Per-Page) */}
        {(onRotateDocument || onRotatePage) && (
          <>
            <div className="w-[1px] h-3.5 bg-white/[0.08]" />
            <div className="relative flex items-center gap-0.5" ref={rotateMenuRef}>
              <button
                type="button"
                onClick={() => onRotateDocument?.(-90)}
                className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
                title="Rotate Document 90° CCW (Ctrl+Shift+L)"
                aria-label="Rotate document counter-clockwise"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onRotateDocument?.(90)}
                className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
                title="Rotate Document 90° CW (Ctrl+Shift+R)"
                aria-label="Rotate document clockwise"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsRotateMenuOpen(!isRotateMenuOpen)}
                className={`p-0.5 rounded transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400 ${
                  rotation !== 0 || currentPageRotation !== 0
                    ? 'text-accent-400 bg-accent-500/10'
                    : 'text-slate-500 hover:bg-white/[0.06] hover:text-slate-200'
                }`}
                title="Rotation Options (Current Page or All Pages)"
                aria-label="Rotation options"
                aria-haspopup="menu"
                aria-expanded={isRotateMenuOpen}
              >
                <ChevronDown className="w-3 h-3" />
              </button>

              {isRotateMenuOpen && (
                <div
                  role="menu"
                  aria-label="Rotation options"
                  className="absolute top-full right-0 mt-1.5 w-48 bg-[#141924] border border-white/[0.1] rounded-md shadow-xl py-1 z-50 text-xs"
                >
                  {onRotatePage && (
                    <>
                      <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between">
                        <span>Page {currentPage}</span>
                        {currentPageRotation !== 0 && (
                          <span className="text-accent-400">{currentPageRotation}°</span>
                        )}
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onRotatePage(-90);
                          setIsRotateMenuOpen(false);
                        }}
                        className="w-full px-2.5 py-1.5 text-left text-slate-300 hover:bg-accent-600/20 hover:text-white flex items-center gap-2 focus:outline-none focus:bg-accent-600/30"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                        <span>Rotate Page CCW</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onRotatePage(90);
                          setIsRotateMenuOpen(false);
                        }}
                        className="w-full px-2.5 py-1.5 text-left text-slate-300 hover:bg-accent-600/20 hover:text-white flex items-center gap-2 focus:outline-none focus:bg-accent-600/30"
                      >
                        <RotateCw className="w-3.5 h-3.5 text-slate-400" />
                        <span>Rotate Page CW</span>
                      </button>
                      {onResetPageRotation && currentPageRotation !== 0 && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onResetPageRotation();
                            setIsRotateMenuOpen(false);
                          }}
                          className="w-full px-2.5 py-1 text-left text-slate-400 hover:bg-white/[0.06] hover:text-slate-200 focus:outline-none focus:bg-white/[0.06]"
                        >
                          Reset Page Rotation
                        </button>
                      )}
                      <div className="my-1 border-t border-white/[0.07]" />
                    </>
                  )}
                  {onRotateDocument && (
                    <>
                      <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between">
                        <span>Document</span>
                        {rotation !== 0 && (
                          <span className="text-accent-400">{rotation}°</span>
                        )}
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onRotateDocument(-90);
                          setIsRotateMenuOpen(false);
                        }}
                        className="w-full px-2.5 py-1.5 text-left text-slate-300 hover:bg-accent-600/20 hover:text-white flex items-center gap-2 focus:outline-none focus:bg-accent-600/30"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                        <span>Rotate All CCW</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onRotateDocument(90);
                          setIsRotateMenuOpen(false);
                        }}
                        className="w-full px-2.5 py-1.5 text-left text-slate-300 hover:bg-accent-600/20 hover:text-white flex items-center gap-2 focus:outline-none focus:bg-accent-600/30"
                      >
                        <RotateCw className="w-3.5 h-3.5 text-slate-400" />
                        <span>Rotate All CW</span>
                      </button>
                      {onResetDocumentRotation && (rotation !== 0 || currentPageRotation !== 0) && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onResetDocumentRotation();
                            setIsRotateMenuOpen(false);
                          }}
                          className="w-full px-2.5 py-1 text-left text-slate-400 hover:bg-white/[0.06] hover:text-slate-200 focus:outline-none focus:bg-white/[0.06]"
                        >
                          Reset All Rotations
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        <div className="w-[1px] h-3.5 bg-white/[0.08]" />

        {/* Highlighter Tool & Color Picker */}
        <div className="relative flex items-center" ref={colorMenuRef}>
          <button
            type="button"
            onClick={onToggleHighlighter}
            className={`p-1 rounded transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400 ${
              isHighlighterActive
                ? 'text-accent-400 bg-accent-500/20'
                : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
            }`}
            title="Highlighter Tool"
            aria-label="Toggle highlighter"
            aria-pressed={isHighlighterActive}
          >
            <Highlighter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsColorMenuOpen(!isColorMenuOpen)}
            className="w-2.5 h-2.5 rounded-full ml-1 border border-white/20 focus:outline-none focus:ring-1 focus:ring-accent-400"
            style={{
              backgroundColor:
                activeHighlightColor === 'yellow'
                  ? '#fef08a'
                  : activeHighlightColor === 'indigo'
                  ? '#818cf8'
                  : activeHighlightColor === 'emerald'
                  ? '#34d399'
                  : '#fb7185'
            }}
            title="Choose Highlight Color"
            aria-label="Choose highlight color"
            aria-haspopup="true"
            aria-expanded={isColorMenuOpen}
          />

          {isColorMenuOpen && (
            <div
              role="menu"
              aria-label="Highlight colors"
              className="absolute top-full left-0 mt-2 p-1.5 bg-[#141924] border border-white/[0.1] rounded-lg shadow-xl flex gap-1 z-50"
            >
              {(['yellow', 'indigo', 'emerald', 'rose'] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSelectHighlightColor(col);
                    setIsColorMenuOpen(false);
                  }}
                  className={`w-5 h-5 rounded-full transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-white ${
                    activeHighlightColor === col ? 'ring-2 ring-white ring-offset-1 ring-offset-slate-900' : ''
                  }`}
                  style={{
                    backgroundColor:
                      col === 'yellow'
                        ? '#fef08a'
                        : col === 'indigo'
                        ? '#818cf8'
                        : col === 'emerald'
                        ? '#34d399'
                        : '#fb7185'
                  }}
                  aria-label={`Highlight color ${col}${activeHighlightColor === col ? ' (selected)' : ''}`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Bookmark Current Page */}
        <button
          type="button"
          onClick={onToggleBookmark}
          className={`p-1 rounded transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400 ${
            isBookmarked
              ? 'text-amber-400 fill-amber-400'
              : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
          }`}
          title={isBookmarked ? 'Remove Bookmark' : 'Bookmark this Page'}
          aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
          aria-pressed={isBookmarked}
        >
          <BookmarkIcon className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-amber-400' : ''}`} />
        </button>

        {/* Print */}
        <button
          type="button"
          onClick={onPrint}
          className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
          title="Print Document"
          aria-label="Print document"
        >
          <Printer className="w-3.5 h-3.5" />
        </button>

        {/* Export with Notes */}
        {onExportWithNotes && (
          <button
            type="button"
            onClick={onExportWithNotes}
            className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
            title="Export to PDF (with highlights & notes)"
            aria-label="Export to PDF"
          >
            <FileDown className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Right: Distraction Free & Panel Toggle */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleDistractionFree}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400 ${
            isDistractionFree
              ? 'bg-accent-500/20 text-accent-300 font-medium'
              : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
          }`}
          title="Distraction-Free Reading Mode (F11)"
          aria-label={isDistractionFree ? 'Exit distraction-free mode' : 'Enter distraction-free mode'}
          aria-pressed={isDistractionFree}
        >
          {isDistractionFree ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">Focus</span>
        </button>

        <button
          type="button"
          onClick={onToggleRightPanel}
          className={`p-1.5 rounded transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400 ${
            isRightPanelOpen
              ? 'text-accent-400 bg-accent-500/10'
              : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
          }`}
          title={isRightPanelOpen ? 'Hide Right Panel' : 'Show Right Panel'}
          aria-label={isRightPanelOpen ? 'Hide right panel' : 'Show right panel'}
          aria-expanded={isRightPanelOpen}
        >
          {isRightPanelOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
