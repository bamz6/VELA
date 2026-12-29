import React, { useState, useEffect } from 'react';
import {
  FileText,
  Columns,
  Square,
  BookOpen,
  Maximize2,
  Minimize2,
  Clock
} from 'lucide-react';
import { DocumentItem } from '../types';

interface StatusBarProps {
  document: DocumentItem;
  currentPage: number;
  onPageChange: (page: number) => void;
  zoom: number;
  viewMode: 'continuous' | 'single' | 'spread';
  onViewModeChange: (mode: 'continuous' | 'single' | 'spread') => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = React.memo(({
  document,
  currentPage,
  onPageChange,
  zoom,
  viewMode,
  onViewModeChange,
  isFullscreen,
  onToggleFullscreen
}) => {
  const totalPages = Math.max(1, document.totalPages || 1);
  const clampedCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const percentage = Math.round((clampedCurrentPage / totalPages) * 100);
  const pagesLeft = Math.max(0, totalPages - clampedCurrentPage);

  // Estimated reading time calculation (approx 1.8 minutes per page for standard reader pace)
  const formatReadingTime = (pagesRemaining: number): string => {
    if (pagesRemaining <= 0) return 'Finished';
    const totalMinutes = Math.round(pagesRemaining * 1.8);
    if (totalMinutes < 1) return '< 1 min left';
    if (totalMinutes < 60) return `~${totalMinutes} min left`;
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return mins > 0 ? `~${hours}h ${mins}m left` : `~${hours}h left`;
  };

  const estimatedTimeText = formatReadingTime(pagesLeft);
  const tooltipText = `Page ${clampedCurrentPage} of ${totalPages} (${percentage}%) • ${pagesLeft} page${pagesLeft === 1 ? '' : 's'} remaining • Estimated ${estimatedTimeText}`;

  // Dev memory readout (polled every 5s in dev mode via app.getAppMetrics IPC)
  const [devMetrics, setDevMetrics] = useState<{ totalMb: number; byType: Record<string, number> } | null>(null);

  useEffect(() => {
    if (!import.meta.env.DEV || !window.electronAPI?.getAppMetrics) return;

    const poll = async () => {
      try {
        const metrics = await window.electronAPI?.getAppMetrics();
        if (metrics && typeof metrics.totalMb === 'number') {
          setDevMetrics(metrics);
          console.log(`[RAM Readout] Total: ${metrics.totalMb} MB | Breakdown:`, metrics.byType);
        }
      } catch {}
    };

    poll();
    const interval = setInterval(poll, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const targetPage = parseInt(e.target.value, 10);
    onPageChange(targetPage);
  };

  return (
    <footer className="h-10 bg-[#090c10] border-t border-white/[0.07] px-4 flex items-center justify-between select-none z-20 text-slate-400 text-xs">
      {/* Left: Document info & page count */}
      <div className="flex items-center gap-3 min-w-[220px]">
        <div className="w-5 h-5 rounded flex items-center justify-center bg-accent-500/10 text-accent-400">
          <FileText className="w-3 h-3" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-slate-200 font-medium truncate max-w-[150px]">
            {document.filename}
          </span>
          <span className="text-slate-500 text-[11px] font-mono">
            {viewMode === 'spread'
              ? (clampedCurrentPage % 2 === 1 ? clampedCurrentPage : Math.max(1, clampedCurrentPage - 1)) + 1 <= totalPages
                ? `Pages ${clampedCurrentPage % 2 === 1 ? clampedCurrentPage : Math.max(1, clampedCurrentPage - 1)}–${(clampedCurrentPage % 2 === 1 ? clampedCurrentPage : Math.max(1, clampedCurrentPage - 1)) + 1} of ${totalPages}`
                : `Page ${clampedCurrentPage % 2 === 1 ? clampedCurrentPage : Math.max(1, clampedCurrentPage - 1)} of ${totalPages}`
              : `Page ${currentPage} of ${document.totalPages}`}
          </span>
        </div>
      </div>

      {/* Center: Reading Progress Bar & Scrubber */}
      <div className="flex-1 max-w-lg mx-4 lg:mx-8 flex items-center gap-3">
        <span className="text-[10px] text-slate-500 font-mono w-7 text-right">
          {percentage}%
        </span>

        {/* Visual Progress Bar with Interactive Scrubber and Tooltip */}
        <div
          className="flex-1 relative group flex items-center py-2 cursor-pointer"
          title={tooltipText}
        >
          {/* Track background */}
          <div className="w-full h-1.5 bg-white/[0.08] group-hover:h-2.5 group-hover:bg-white/[0.12] rounded-full overflow-hidden transition-all duration-200 relative">
            {/* Filled visual progress bar */}
            <div
              className="h-full bg-gradient-to-r from-accent-500 via-purple-500 to-accent-400 rounded-full transition-all duration-200 shadow-sm shadow-accent-500/50"
              style={{ width: `${percentage}%` }}
            />
          </div>

          {/* Interactive range slider overlaid */}
          <input
            type="range"
            min={1}
            max={totalPages}
            value={clampedCurrentPage}
            onChange={handleSliderChange}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
            aria-label="Reading progress scrubber"
          />

          {/* Floating Tooltip showing estimated reading time left */}
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:flex flex-col items-center pointer-events-none z-50 transition-opacity duration-150">
            <div className="bg-[#121622] text-slate-200 border border-white/10 rounded-lg px-3 py-1.5 shadow-2xl text-[11px] whitespace-nowrap flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-accent-400 shrink-0" />
              <span className="font-semibold text-white">{estimatedTimeText}</span>
              <span className="text-slate-500">•</span>
              <span className="text-slate-400">{pagesLeft} page{pagesLeft === 1 ? '' : 's'} left</span>
              <span className="text-slate-500">•</span>
              <span className="text-accent-300 font-mono font-medium">{percentage}%</span>
            </div>
            <div className="w-2 h-2 bg-[#121622] border-r border-b border-white/10 rotate-45 -mt-1" />
          </div>
        </div>

        {/* Small Estimated Time Pill Badge */}
        <div
          className="hidden sm:inline-flex items-center gap-1 text-[10px] text-accent-300/90 font-mono bg-accent-500/10 px-2 py-0.5 rounded-full border border-accent-500/20 whitespace-nowrap select-none"
          title={tooltipText}
        >
          <Clock className="w-2.5 h-2.5 text-accent-400 shrink-0" />
          <span>{estimatedTimeText}</span>
        </div>

        <span className="text-[10px] text-slate-400 font-mono w-10 text-left select-none">
          {Math.round(zoom)}%
        </span>
      </div>

      {/* Right: View mode controls, Dev Memory & Fullscreen */}
      <div className="flex items-center gap-1">
        {devMetrics && (
          <span
            className="text-[10px] text-emerald-400/90 font-mono mr-2 px-1.5 py-0.5 bg-emerald-500/10 rounded border border-emerald-500/20"
            title={JSON.stringify(devMetrics.byType)}
          >
            RAM: {devMetrics.totalMb}MB
          </span>
        )}

        <button
          onClick={() => onViewModeChange('continuous')}
          className={`p-1.5 rounded transition-colors ${
            viewMode === 'continuous'
              ? 'text-accent-400 bg-accent-500/15'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'
          }`}
          title="Continuous Scroll"
          aria-label="Continuous scroll"
        >
          <BookOpen className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => onViewModeChange('single')}
          className={`p-1.5 rounded transition-colors ${
            viewMode === 'single'
              ? 'text-accent-400 bg-accent-500/15'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'
          }`}
          title="Single Page Mode"
          aria-label="Single page mode"
        >
          <Square className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => onViewModeChange('spread')}
          className={`p-1.5 rounded transition-colors ${
            viewMode === 'spread'
              ? 'text-accent-400 bg-accent-500/15'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'
          }`}
          title="Two-Page Spread"
          aria-label="Two-page spread"
        >
          <Columns className="w-3.5 h-3.5" />
        </button>

        <div className="w-[1px] h-3 bg-white/[0.1] mx-1" />

        <button
          onClick={onToggleFullscreen}
          className="p-1.5 rounded text-slate-400 hover:text-slate-200 hover:bg-white/[0.05] transition-colors"
          title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      </div>
    </footer>
  );
});
