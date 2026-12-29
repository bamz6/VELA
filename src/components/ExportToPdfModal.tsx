import React, { useState, useEffect } from 'react';
import { FileDown, X, Check, Loader2, BookOpen, Highlighter, MessageSquare } from 'lucide-react';

interface ExportToPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentTitle: string;
  currentPage: number;
  totalPages: number;
  notesCount: number;
  highlightsCount: number;
  onExport: (options: {
    pageRange: 'all' | 'current';
    includeNotes: boolean;
    includeHighlights: boolean;
  }) => Promise<void>;
  isExporting: boolean;
  progress: { current: number; total: number } | null;
}

export const ExportToPdfModal: React.FC<ExportToPdfModalProps> = ({
  isOpen,
  onClose,
  documentTitle,
  currentPage,
  totalPages,
  notesCount,
  highlightsCount,
  onExport,
  isExporting,
  progress,
}) => {
  const [pageRange, setPageRange] = useState<'all' | 'current'>('all');
  const [includeHighlights, setIncludeHighlights] = useState(true);
  const [includeNotes, setIncludeNotes] = useState(true);

  // Close on Escape key (if not currently exporting)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExporting, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isExporting) return;
    await onExport({
      pageRange,
      includeNotes,
      includeHighlights,
    });
  };

  const progressPercent = progress && progress.total > 0
    ? Math.round((progress.current / progress.total) * 100)
    : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-pdf-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isExporting) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md bg-[#111520] border border-white/[0.08] rounded-2xl shadow-2xl overflow-hidden flex flex-col text-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-white/[0.06] bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-accent-500/15 border border-accent-500/30 flex items-center justify-center text-accent-400">
              <FileDown className="w-5 h-5" />
            </div>
            <div>
              <h2 id="export-pdf-title" className="text-sm font-semibold text-white">
                Export to PDF
              </h2>
              <p className="text-[11px] text-slate-400">
                Save an annotated document using native save dialog
              </p>
            </div>
          </div>
          {!isExporting && (
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
              aria-label="Close export dialog"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-5 space-y-5 text-xs">
          {/* Document Preview */}
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-white/[0.03] border border-white/[0.05]">
            <BookOpen className="w-4 h-4 text-accent-400 shrink-0" />
            <span className="truncate font-medium text-slate-300" title={documentTitle}>
              {documentTitle}
            </span>
          </div>

          {/* Export Range */}
          <div>
            <label className="block text-slate-400 text-[11px] font-medium uppercase tracking-wider mb-2 font-mono">
              Page Range
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setPageRange('all')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all ${
                  pageRange === 'all'
                    ? 'border-accent-500 bg-accent-500/10 text-white'
                    : 'border-white/[0.06] bg-white/[0.02] text-slate-400 hover:bg-white/[0.04]'
                }`}
              >
                <span className="font-semibold text-xs">Entire Document</span>
                <span className="text-[10px] text-slate-500 mt-1">{totalPages} {totalPages === 1 ? 'page' : 'pages'}</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => setPageRange('current')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all ${
                  pageRange === 'current'
                    ? 'border-accent-500 bg-accent-500/10 text-white'
                    : 'border-white/[0.06] bg-white/[0.02] text-slate-400 hover:bg-white/[0.04]'
                }`}
              >
                <span className="font-semibold text-xs">Current Page Only</span>
                <span className="text-[10px] text-slate-500 mt-1">Page {currentPage} of {totalPages}</span>
              </button>
            </div>
          </div>

          {/* Inclusions */}
          <div>
            <label className="block text-slate-400 text-[11px] font-medium uppercase tracking-wider mb-2 font-mono">
              Include Annotations
            </label>
            <div className="space-y-2">
              <label className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05] cursor-pointer hover:bg-white/[0.04] transition-colors">
                <div className="flex items-center gap-2">
                  <Highlighter className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-slate-300 font-medium">Text Highlights</span>
                  <span className="text-[10px] text-slate-500">({highlightsCount})</span>
                </div>
                <input
                  type="checkbox"
                  disabled={isExporting}
                  checked={includeHighlights}
                  onChange={(e) => setIncludeHighlights(e.target.checked)}
                  className="w-4 h-4 accent-accent-500 rounded"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05] cursor-pointer hover:bg-white/[0.04] transition-colors">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-3.5 h-3.5 text-accent-400" />
                  <span className="text-slate-300 font-medium">Notes & Comments</span>
                  <span className="text-[10px] text-slate-500">({notesCount})</span>
                </div>
                <input
                  type="checkbox"
                  disabled={isExporting}
                  checked={includeNotes}
                  onChange={(e) => setIncludeNotes(e.target.checked)}
                  className="w-4 h-4 accent-accent-500 rounded"
                />
              </label>
            </div>
          </div>

          {/* Export Progress Status */}
          {isExporting && progress && (
            <div className="p-3 bg-white/[0.03] border border-accent-500/30 rounded-xl space-y-2 animate-fade-in">
              <div className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-2 text-accent-300 font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Rendering page {progress.current} of {progress.total}...</span>
                </div>
                <span className="font-mono text-slate-400">{progressPercent}%</span>
              </div>
              <div className="w-full h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent-500 rounded-full transition-all duration-150"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              disabled={isExporting}
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isExporting}
              className="flex items-center gap-2 px-4 py-2 bg-accent-600 hover:bg-accent-500 text-white rounded-lg font-medium transition-colors shadow-lg shadow-accent-600/20 disabled:opacity-60 focus:outline-none focus:ring-1 focus:ring-accent-400"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Exporting...</span>
                </>
              ) : (
                <>
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Export to PDF</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
