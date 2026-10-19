import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Maximize2,
  Minimize2,
  Printer,
  Highlighter,
  Bookmark as BookmarkIcon,
  Columns,
  Square,
  BookOpen,
  PanelRightClose,
  PanelRightOpen,
  ChevronDown
} from 'lucide-react';

interface ReaderToolbarProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  zoom: number;
  onZoomChange: (newZoom: number) => void;
  viewMode: 'continuous' | 'single' | 'spread';
  onViewModeChange: (mode: 'continuous' | 'single' | 'spread') => void;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  onPrint: () => void;
  isRightPanelOpen: boolean;
  onToggleRightPanel: () => void;
  isDistractionFree: boolean;
  onToggleDistractionFree: () => void;
  activeHighlightColor: 'yellow' | 'indigo' | 'emerald' | 'rose';
  onSelectHighlightColor: (color: 'yellow' | 'indigo' | 'emerald' | 'rose') => void;
  isHighlighterActive: boolean;
  onToggleHighlighter: () => void;
}

export const ReaderToolbar: React.FC<ReaderToolbarProps> = ({
  currentPage,
  totalPages,
  onPageChange,
  zoom,
  onZoomChange,
  viewMode,
  onViewModeChange,
  isBookmarked,
  onToggleBookmark,
  onPrint,
  isRightPanelOpen,
  onToggleRightPanel,
  isDistractionFree,
  onToggleDistractionFree,
  activeHighlightColor,
  onSelectHighlightColor,
  isHighlighterActive,
  onToggleHighlighter
}) => {
  const [pageInputValue, setPageInputValue] = useState(currentPage.toString());
  const [isZoomMenuOpen, setIsZoomMenuOpen] = useState(false);
  const [isColorMenuOpen, setIsColorMenuOpen] = useState(false);

  // Sync input value with current page prop
  React.useEffect(() => {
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

  const zoomPresets = [50, 75, 100, 125, 150, 175, 200, 250];

  return (
    <div className="h-12 bg-[#0d111a] border-b border-white/[0.07] px-4 flex items-center justify-between select-none z-20 text-slate-300">
      {/* Left: Page Navigation */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="p-1.5 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          title="Previous Page (Left Arrow)"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <form onSubmit={handlePageInputSubmit} className="flex items-center gap-1.5 text-xs text-slate-300">
          <input
            type="text"
            value={pageInputValue}
            onChange={(e) => setPageInputValue(e.target.value)}
            onBlur={handlePageInputSubmit}
            className="w-10 bg-[#161c29] border border-white/[0.1] rounded px-1.5 py-0.5 text-center text-xs text-slate-100 focus:outline-none focus:border-indigo-500 font-mono"
          />
          <span className="text-slate-500">/</span>
          <span className="text-slate-400 font-mono text-xs">{totalPages}</span>
        </form>

        <button
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          className="p-1.5 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          title="Next Page (Right Arrow)"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Center: Zoom and Display Controls */}
      <div className="flex items-center gap-1.5 bg-[#121622]/80 border border-white/[0.06] px-2 py-1 rounded-lg">
        {/* Zoom Dropdown */}
        <div className="relative">
          <button
            onClick={() => setIsZoomMenuOpen(!isZoomMenuOpen)}
            className="flex items-center gap-1 px-2 py-0.5 text-xs font-mono text-slate-300 hover:text-white rounded hover:bg-white/[0.05] transition-colors"
          >
            <span>{Math.round(zoom)}%</span>
            <ChevronDown className="w-3 h-3 text-slate-500" />
          </button>

          {isZoomMenuOpen && (
            <div className="absolute top-full left-0 mt-1 w-24 bg-[#141924] border border-white/[0.1] rounded-md shadow-xl py-1 z-50 text-xs">
              {zoomPresets.map((pz) => (
                <button
                  key={pz}
                  onClick={() => {
                    onZoomChange(pz);
                    setIsZoomMenuOpen(false);
                  }}
                  className={`w-full px-3 py-1 text-left hover:bg-indigo-600/20 hover:text-white font-mono flex items-center justify-between ${
                    Math.round(zoom) === pz ? 'text-indigo-400 font-semibold' : 'text-slate-300'
                  }`}
                >
                  <span>{pz}%</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="w-[1px] h-3.5 bg-white/[0.08]" />

        <button
          onClick={() => onZoomChange(Math.max(50, zoom - 15))}
          className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors"
          title="Zoom Out (Ctrl -)"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => onZoomChange(Math.min(300, zoom + 15))}
          className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors"
          title="Zoom In (Ctrl +)"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        <div className="w-[1px] h-3.5 bg-white/[0.08]" />

        {/* Fit Width */}
        <button
          onClick={() => onZoomChange(135)}
          className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors"
          title="Fit to Width"
        >
          <Columns className="w-3.5 h-3.5" />
        </button>

        {/* Fit Page */}
        <button
          onClick={() => onZoomChange(100)}
          className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors"
          title="Fit to Page"
        >
          <Square className="w-3.5 h-3.5" />
        </button>

        <div className="w-[1px] h-3.5 bg-white/[0.08]" />

        {/* View Mode Toggle */}
        <button
          onClick={() => {
            const nextMode = viewMode === 'continuous' ? 'single' : viewMode === 'single' ? 'spread' : 'continuous';
            onViewModeChange(nextMode);
          }}
          className={`p-1 rounded transition-colors ${
            viewMode === 'continuous'
              ? 'text-indigo-400 bg-indigo-500/10'
              : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
          }`}
          title={`View Mode: ${viewMode} (Click to toggle)`}
        >
          <BookOpen className="w-3.5 h-3.5" />
        </button>

        <div className="w-[1px] h-3.5 bg-white/[0.08]" />

        {/* Highlighter Tool & Color Picker */}
        <div className="relative flex items-center">
          <button
            onClick={onToggleHighlighter}
            className={`p-1 rounded transition-colors ${
              isHighlighterActive
                ? 'text-indigo-400 bg-indigo-500/20'
                : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
            }`}
            title="Highlighter Tool"
          >
            <Highlighter className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setIsColorMenuOpen(!isColorMenuOpen)}
            className="w-2.5 h-2.5 rounded-full ml-1 border border-white/20"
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
          />

          {isColorMenuOpen && (
            <div className="absolute top-full left-0 mt-2 p-1.5 bg-[#141924] border border-white/[0.1] rounded-lg shadow-xl flex gap-1 z-50">
              {(['yellow', 'indigo', 'emerald', 'rose'] as const).map((col) => (
                <button
                  key={col}
                  onClick={() => {
                    onSelectHighlightColor(col);
                    setIsColorMenuOpen(false);
                  }}
                  className={`w-5 h-5 rounded-full transition-transform hover:scale-110 ${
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
                />
              ))}
            </div>
          )}
        </div>

        {/* Bookmark Current Page */}
        <button
          onClick={onToggleBookmark}
          className={`p-1 rounded transition-colors ${
            isBookmarked
              ? 'text-amber-400 fill-amber-400'
              : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
          }`}
          title={isBookmarked ? 'Remove Bookmark' : 'Bookmark this Page'}
        >
          <BookmarkIcon className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-amber-400' : ''}`} />
        </button>

        {/* Print */}
        <button
          onClick={onPrint}
          className="p-1 rounded hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 transition-colors"
          title="Print Document"
        >
          <Printer className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Right: Distraction Free & Panel Toggle */}
      <div className="flex items-center gap-2">
        <button
          onClick={onToggleDistractionFree}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${
            isDistractionFree
              ? 'bg-indigo-500/20 text-indigo-300 font-medium'
              : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
          }`}
          title="Distraction-Free Reading Mode (F11)"
        >
          {isDistractionFree ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">Focus</span>
        </button>

        <button
          onClick={onToggleRightPanel}
          className={`p-1.5 rounded transition-colors ${
            isRightPanelOpen
              ? 'text-indigo-400 bg-indigo-500/10'
              : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
          }`}
          title={isRightPanelOpen ? 'Hide Right Panel' : 'Show Right Panel'}
        >
          {isRightPanelOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
