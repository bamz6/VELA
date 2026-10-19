import React from 'react';
import {
  Search,
  Home,
  BookOpen,
  FolderOpen,
  FileText,
  Star,
  Settings,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { DocumentItem, Bookmark } from '../types';

interface SidebarProps {
  currentView: 'reader' | 'home' | 'library' | 'settings';
  onNavigate: (view: 'reader' | 'home' | 'library' | 'settings') => void;
  onOpenFileClick: () => void;
  onOpenSearch: () => void;
  recentDocuments: DocumentItem[];
  activeDocumentId: string;
  onSelectDocument: (docId: string) => void;
  bookmarks: Bookmark[];
  onSelectBookmark: (bookmark: Bookmark) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = React.memo(({
  currentView,
  onNavigate,
  onOpenFileClick,
  onOpenSearch,
  recentDocuments,
  activeDocumentId,
  onSelectDocument,
  bookmarks,
  onSelectBookmark,
  isCollapsed,
  onToggleCollapse
}) => {
  if (isCollapsed) {
    return (
      <aside className="w-14 bg-[#090c10] border-r border-white/[0.07] flex flex-col items-center py-3 select-none z-30 transition-all duration-200 justify-between shrink-0">
        <div className="flex flex-col items-center gap-3">
          <button
            onClick={onToggleCollapse}
            className="p-2 text-slate-400 hover:text-slate-200 hover:bg-white/[0.06] rounded-lg transition-colors"
            title="Expand Sidebar"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
          <div className="w-7 h-[1px] bg-white/[0.06] my-1" />
          <button
            onClick={() => onNavigate('home')}
            className={`p-2 rounded-lg transition-colors ${currentView === 'home' ? 'text-indigo-400 bg-indigo-500/10' : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'}`}
            title="Home"
          >
            <Home className="w-4 h-4" />
          </button>
          <button
            onClick={() => onNavigate('library')}
            className={`p-2 rounded-lg transition-colors ${currentView === 'library' ? 'text-indigo-400 bg-indigo-500/10' : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'}`}
            title="Library"
          >
            <BookOpen className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenFileClick}
            className="p-2 text-slate-400 hover:text-slate-200 hover:bg-white/[0.05] rounded-lg transition-colors"
            title="Open File"
          >
            <FolderOpen className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenSearch}
            className="p-2 text-slate-400 hover:text-slate-200 hover:bg-white/[0.05] rounded-lg transition-colors"
            title="Search (Ctrl + F)"
          >
            <Search className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={() => onNavigate('settings')}
          className={`p-2 rounded-lg transition-colors ${currentView === 'settings' ? 'text-indigo-400 bg-indigo-500/10' : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'}`}
          title="Settings"
        >
          <Settings className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside className="w-64 bg-[#090c10] border-r border-white/[0.07] flex flex-col justify-between py-3 px-3 select-none z-30 transition-all duration-200 shrink-0 text-slate-300">
      <div className="flex flex-col gap-4 overflow-y-auto pr-0.5">
        {/* Search Input Bar */}
        <div
          onClick={onOpenSearch}
          className="flex items-center justify-between px-3 py-1.5 bg-[#121620] hover:bg-[#161c29] border border-white/[0.08] rounded-lg cursor-pointer transition-colors group text-xs text-slate-400"
        >
          <div className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-300 transition-colors" />
            <span className="text-slate-400">Search...</span>
          </div>
          <span className="text-[10px] bg-white/[0.06] text-slate-400 px-1.5 py-0.5 rounded border border-white/[0.05] font-mono">
            Ctrl + F
          </span>
        </div>

        {/* Primary Navigation */}
        <nav className="flex flex-col gap-0.5 text-xs">
          <button
            onClick={() => onNavigate('home')}
            className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-left ${
              currentView === 'home'
                ? 'bg-indigo-500/15 text-indigo-300 font-medium border border-indigo-500/20'
                : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'
            }`}
          >
            <Home className="w-4 h-4 text-slate-400" />
            <span>Home</span>
          </button>

          <button
            onClick={() => onNavigate('library')}
            className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-left ${
              currentView === 'library'
                ? 'bg-indigo-500/15 text-indigo-300 font-medium border border-indigo-500/20'
                : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'
            }`}
          >
            <BookOpen className="w-4 h-4 text-slate-400" />
            <span>Library</span>
          </button>

          <button
            onClick={onOpenFileClick}
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-slate-300 hover:bg-white/[0.04] hover:text-white transition-colors text-left"
          >
            <FolderOpen className="w-4 h-4 text-slate-400" />
            <span>Open File</span>
          </button>
        </nav>

        {/* Recent Documents */}
        <div className="flex flex-col gap-1.5 mt-1">
          <div className="flex items-center justify-between px-2 text-[11px] font-medium tracking-wide text-slate-500">
            <span className="flex items-center gap-1">
              Recent <ChevronRight className="w-3 h-3 inline rotate-[-45deg]" />
            </span>
          </div>

          <div className="flex flex-col gap-1">
            {recentDocuments.slice(0, 5).map((doc) => {
              const isActive = currentView === 'reader' && doc.id === activeDocumentId;
              return (
                <div
                  key={doc.id}
                  onClick={() => onSelectDocument(doc.id)}
                  className={`flex items-start gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer transition-all border text-left ${
                    isActive
                      ? 'bg-[#151a26] border-indigo-500/40 text-slate-100 shadow-sm shadow-indigo-950/40'
                      : 'bg-transparent border-transparent text-slate-400 hover:bg-white/[0.03] hover:text-slate-300'
                  }`}
                >
                  <div className="w-6 h-6 rounded flex items-center justify-center bg-rose-500/15 text-rose-400 shrink-0 mt-0.5 border border-rose-500/20">
                    <FileText className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-slate-200 truncate">
                      {doc.filename}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                      {doc.lastOpened}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bookmarks Section */}
        <div className="flex flex-col gap-1.5 mt-2">
          <div className="flex items-center justify-between px-2 text-[11px] font-medium tracking-wide text-slate-500">
            <span>Bookmarks</span>
            <span
              onClick={() => onNavigate('reader')}
              className="text-[10px] text-indigo-400 hover:text-indigo-300 cursor-pointer"
            >
              View all
            </span>
          </div>

          <div className="flex flex-col gap-1">
            {bookmarks.slice(0, 4).map((bm) => (
              <div
                key={bm.id}
                onClick={() => onSelectBookmark(bm)}
                className="flex items-start gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/[0.04] cursor-pointer transition-colors group text-left"
              >
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400/80 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-slate-300 group-hover:text-slate-100 truncate">
                    {bm.title}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Page {bm.page}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer: Settings & Collapse */}
      <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
        <button
          onClick={() => onNavigate('settings')}
          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
            currentView === 'settings'
              ? 'bg-indigo-500/15 text-indigo-300'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Settings</span>
        </button>

        <button
          onClick={onToggleCollapse}
          className="p-1.5 text-slate-500 hover:text-slate-300 hover:bg-white/[0.04] rounded-lg transition-colors"
          title="Collapse Sidebar"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
});
