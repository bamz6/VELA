import React, { useState } from 'react';
import { DocumentItem } from '../types';
import {
  Search,
  LayoutGrid,
  List,
  Plus,
  BookOpen,
  Trash2,
  FileText
} from 'lucide-react';

interface LibraryScreenProps {
  documents: DocumentItem[];
  onOpenDocument: (docId: string) => void;
  onRemoveDocument: (docId: string) => void;
  onImportClick: () => void;
}

export const LibraryScreen: React.FC<LibraryScreenProps> = ({
  documents,
  onOpenDocument,
  onRemoveDocument,
  onImportClick
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'progress'>('recent');

  const filteredDocs = documents
    .filter(
      (d) =>
        d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.filename.toLowerCase().includes(searchQuery.toLowerCase())
    )
    .sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'progress') {
        const progA = a.currentPage / a.totalPages;
        const progB = b.currentPage / b.totalPages;
        return progB - progA;
      }
      return (b.lastOpenedTimestamp || 0) - (a.lastOpenedTimestamp || 0);
    });

  return (
    <div className="flex-1 overflow-y-auto bg-[#0b0e14] p-8 md:p-12 text-slate-200">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header & Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-serif font-medium text-white tracking-wide">
              Document Library
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              {documents.length} volumes in your personal reading collection
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onImportClick}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium transition-colors shadow-lg shadow-indigo-600/20"
            >
              <Plus className="w-4 h-4" />
              <span>Import PDF</span>
            </button>
          </div>
        </div>

        {/* Toolbar: Search, Sort, View Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111520] p-3 rounded-xl border border-white/[0.06]">
          {/* Search */}
          <div className="flex items-center gap-2 bg-[#161c29] px-3 py-1.5 rounded-lg border border-white/[0.08] w-72 text-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by title, author..."
              className="bg-transparent border-none outline-none text-slate-200 placeholder-slate-500 w-full"
            />
          </div>

          <div className="flex items-center gap-3">
            {/* Sort */}
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span>Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-[#161c29] border border-white/[0.08] text-slate-200 rounded px-2 py-1 outline-none text-xs"
              >
                <option value="recent">Recently Opened</option>
                <option value="title">Title (A-Z)</option>
                <option value="progress">Reading Progress</option>
              </select>
            </div>

            {/* Layout switch */}
            <div className="flex items-center bg-[#161c29] p-0.5 rounded-lg border border-white/[0.08]">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded ${
                  viewMode === 'grid' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="Grid View"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded ${
                  viewMode === 'list' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="List View"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Documents Content */}
        {viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {filteredDocs.map((doc) => {
              const prog = Math.round((doc.currentPage / doc.totalPages) * 100);
              return (
                <div
                  key={doc.id}
                  onClick={() => onOpenDocument(doc.id)}
                  className="group bg-[#121622] rounded-xl border border-white/[0.06] hover:border-indigo-500/40 p-4 flex flex-col justify-between cursor-pointer transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-indigo-950/30"
                >
                  {/* Book Cover simulation */}
                  <div
                    className="w-full h-48 rounded-lg mb-4 p-4 flex flex-col justify-between relative overflow-hidden transition-transform group-hover:scale-[1.02]"
                    style={{
                      background: `linear-gradient(135deg, ${doc.coverColor || '#1e1b4b'} 0%, #0b0e14 100%)`,
                      border: '1px solid rgba(255, 255, 255, 0.08)'
                    }}
                  >
                    <div className="w-6 h-6 rounded bg-white/10 flex items-center justify-center text-white/80">
                      <BookOpen className="w-3.5 h-3.5" />
                    </div>

                    <div>
                      <h4 className="font-serif text-lg font-medium text-white line-clamp-2">
                        {doc.title}
                      </h4>
                      <p className="text-xs text-white/60 font-book italic mt-1 truncate">
                        {doc.author}
                      </p>
                    </div>

                    <div className="text-[10px] text-white/40 font-mono">
                      {doc.totalPages} pages
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
                      <span>{prog}% read</span>
                      <span>Page {doc.currentPage}</span>
                    </div>

                    <div className="w-full h-1 bg-white/[0.06] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-500 rounded-full"
                        style={{ width: `${prog}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-white/[0.05] text-[11px] text-slate-500">
                      <span>{doc.lastOpened}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveDocument(doc.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 hover:text-rose-400 p-1 transition-opacity"
                        title="Remove from Library"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-[#121622] rounded-xl border border-white/[0.06] overflow-hidden">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-[#161c29] border-b border-white/[0.08] text-slate-400 uppercase text-[10px] font-mono">
                <tr>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Author</th>
                  <th className="py-3 px-4">Pages</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-4">Last Opened</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {filteredDocs.map((doc) => {
                  const prog = Math.round((doc.currentPage / doc.totalPages) * 100);
                  return (
                    <tr
                      key={doc.id}
                      onClick={() => onOpenDocument(doc.id)}
                      className="hover:bg-white/[0.03] cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 font-medium text-white flex items-center gap-3">
                        <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                        <span className="truncate max-w-xs">{doc.title}</span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-400 italic font-book">
                        {doc.author}
                      </td>
                      <td className="py-3.5 px-4 font-mono">{doc.totalPages}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <span>{prog}%</span>
                          <div className="w-16 h-1 bg-white/[0.1] rounded-full">
                            <div
                              className="h-full bg-indigo-500 rounded-full"
                              style={{ width: `${prog}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-400">{doc.lastOpened}</td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveDocument(doc.id);
                          }}
                          className="hover:text-rose-400 p-1 text-slate-500 transition-colors"
                          title="Remove"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
