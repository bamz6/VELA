import React from 'react';
import { DocumentItem } from '../types';
import { BookOpen, Clock, ChevronRight, FileText, ArrowRight, FolderOpen } from 'lucide-react';
import { VelaLogo } from './VelaLogo';

interface HomeScreenProps {
  currentDocument?: DocumentItem;
  recentDocuments: DocumentItem[];
  onOpenDocument: (docId: string) => void;
  onNavigateToLibrary: () => void;
  onOpenFilePicker: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  currentDocument,
  recentDocuments,
  onOpenDocument,
  onNavigateToLibrary,
  onOpenFilePicker
}) => {
  const currentProgress = currentDocument
    ? Math.round((currentDocument.currentPage / Math.max(1, currentDocument.totalPages)) * 100)
    : 0;

  return (
    <div className="flex-1 overflow-y-auto bg-[#0b0e14] p-8 md:p-12 text-slate-200">
      <div className="max-w-5xl mx-auto space-y-12">
        {/* Welcome Header with Official VELA Logo */}
        <div className="flex items-center gap-6">
          <div className="w-20 h-20 rounded-2xl overflow-hidden shadow-2xl shadow-indigo-950/80 border border-indigo-500/25 shrink-0 hidden sm:flex items-center justify-center bg-[#090c12]">
            <VelaLogo size={80} variant="icon" />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs uppercase tracking-widest text-indigo-400 font-mono flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
              <span>Digital Reading Sanctuary</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-serif font-medium text-white tracking-wide">
              Welcome back to your library.
            </h1>
            <p className="text-slate-400 text-sm max-w-xl">
              Pick up right where you left off or explore recent philosophical and scientific manuscripts.
            </p>
          </div>
        </div>

        {/* Hero: Continue Reading Card or Empty State */}
        {currentDocument ? (
          <div className="relative group overflow-hidden rounded-2xl bg-gradient-to-r from-[#141926] via-[#10141f] to-[#0c0f17] border border-white/[0.08] p-8 shadow-2xl transition-all duration-300 hover:border-indigo-500/30">
            <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-mono text-indigo-400 uppercase tracking-wider">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Continue Reading</span>
                </div>

                <div>
                  <h2 className="text-2xl sm:text-3xl font-serif font-semibold text-white tracking-wide">
                    {currentDocument.title}
                  </h2>
                  <p className="text-slate-400 text-sm font-book italic mt-0.5">
                    by {currentDocument.author}
                  </p>
                </div>

                <div className="flex items-center gap-4 text-xs text-slate-400 pt-2 font-mono">
                  <span>Page {currentDocument.currentPage} of {currentDocument.totalPages}</span>
                  <span>•</span>
                  <span>{currentProgress}% Completed</span>
                </div>

                {/* Progress bar */}
                <div className="w-64 h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-300"
                    style={{ width: `${currentProgress}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => onOpenDocument(currentDocument.id)}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm transition-all shadow-lg shadow-indigo-600/25 group-hover:scale-105"
                >
                  <span>Resume Reading</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative group overflow-hidden rounded-2xl bg-gradient-to-r from-[#141926] via-[#10141f] to-[#0c0f17] border border-white/[0.08] p-8 shadow-2xl transition-all duration-300">
            <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />
            <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-mono text-indigo-400 uppercase tracking-wider">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Reading Sanctuary</span>
                </div>
                <div>
                  <h2 className="text-2xl sm:text-3xl font-serif font-semibold text-white tracking-wide">
                    No documents open
                  </h2>
                  <p className="text-slate-400 text-sm font-book mt-0.5">
                    Open any PDF file to start reading with continuous scroll, notes, and outlines.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={onOpenFilePicker}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm transition-all shadow-lg shadow-indigo-600/25 hover:scale-105"
                >
                  <FolderOpen className="w-4 h-4" />
                  <span>Open PDF</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Recent Documents Grid */}
        {recentDocuments.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-400" />
                <span>Recent Documents</span>
              </h3>
            <button
              onClick={onNavigateToLibrary}
              className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-medium transition-colors"
            >
              <span>View All</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {recentDocuments.slice(0, 6).map((doc) => {
              const prog = Math.round((doc.currentPage / doc.totalPages) * 100);
              return (
                <div
                  key={doc.id}
                  onClick={() => onOpenDocument(doc.id)}
                  className="p-5 rounded-xl bg-[#111520] border border-white/[0.06] hover:border-indigo-500/30 hover:bg-[#141926] cursor-pointer transition-all duration-200 group flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-medium text-slate-200 text-sm group-hover:text-white transition-colors truncate">
                        {doc.title}
                      </h4>
                      <p className="text-xs text-slate-500 italic mt-0.5 truncate">
                        {doc.author}
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-white/[0.05] flex items-center justify-between text-xs text-slate-400">
                    <span className="font-mono text-[11px]">{doc.lastOpened}</span>
                    <span className="font-mono text-indigo-400 text-[11px]">{prog}% read</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        )}

        {/* Quick Actions / Library collections */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
          <div
            onClick={onOpenFilePicker}
            className="p-6 rounded-xl border border-dashed border-white/[0.12] hover:border-indigo-500/50 bg-white/[0.01] hover:bg-indigo-500/[0.03] cursor-pointer transition-all flex items-center gap-4"
          >
            <div className="w-10 h-10 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-medium text-white">Import Local PDF</h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Open any PDF document from your system into VELA.
              </p>
            </div>
          </div>

          <div
            onClick={onNavigateToLibrary}
            className="p-6 rounded-xl border border-white/[0.06] bg-[#111520] hover:bg-[#141926] cursor-pointer transition-all flex items-center gap-4"
          >
            <div className="w-10 h-10 rounded-lg bg-purple-500/20 text-purple-400 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-medium text-white">Browse Library</h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Organize, search, and manage your full PDF bookshelf.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
