import React, { useState, useMemo } from 'react';
import { DocumentItem, Note, Highlight } from '../types';
import { normalizeArabicAndLatin } from '../utils/textNormalization';
import {
  Search,
  LayoutGrid,
  List,
  Plus,
  BookOpen,
  Trash2,
  FileText,
  Highlighter,
  MessageSquare,
  ArrowRight,
  Filter,
  X,
} from 'lucide-react';

interface LibraryScreenProps {
  documents: DocumentItem[];
  notes?: Note[];
  highlights?: Highlight[];
  onOpenDocument: (docId: string, page?: number) => void;
  onRemoveDocument: (docId: string) => void;
  onImportClick: () => void;
}

export const LibraryScreen: React.FC<LibraryScreenProps> = ({
  documents,
  notes = [],
  highlights = [],
  onOpenDocument,
  onRemoveDocument,
  onImportClick
}) => {
  const [libraryTab, setLibraryTab] = useState<'documents' | 'annotations'>('documents');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'progress'>('recent');

  // Annotation filters
  const [annotationTypeFilter, setAnnotationTypeFilter] = useState<'all' | 'notes' | 'highlights'>('all');
  const [selectedDocFilter, setSelectedDocFilter] = useState<string>('all');
  const [colorFilter, setColorFilter] = useState<string>('all');

  // Normalized search query
  const normalizedQuery = useMemo(() => normalizeArabicAndLatin(searchQuery.trim()), [searchQuery]);

  // Documents filtering
  const filteredDocs = useMemo(() => {
    return documents
      .filter((d) => {
        if (!normalizedQuery) return true;
        const normTitle = normalizeArabicAndLatin(d.title);
        const normAuthor = normalizeArabicAndLatin(d.author);
        const normFilename = normalizeArabicAndLatin(d.filename);
        return (
          normTitle.includes(normalizedQuery) ||
          normAuthor.includes(normalizedQuery) ||
          normFilename.includes(normalizedQuery)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        if (sortBy === 'progress') {
          const progA = a.currentPage / a.totalPages;
          const progB = b.currentPage / b.totalPages;
          return progB - progA;
        }
        return (b.lastOpenedTimestamp || 0) - (a.lastOpenedTimestamp || 0);
      });
  }, [documents, normalizedQuery, sortBy]);

  // Lookup map for document by ID
  const docMap = useMemo(() => {
    const map = new Map<string, DocumentItem>();
    for (const d of documents) {
      map.set(d.id, d);
    }
    return map;
  }, [documents]);

  // Unified annotations list (notes + highlights)
  interface AnnotationItem {
    id: string;
    type: 'note' | 'highlight';
    documentId: string;
    docTitle: string;
    page: number;
    text: string;
    color: string;
    timestamp: string;
    createdAtTimestamp: number;
  }

  const allAnnotations = useMemo(() => {
    const list: AnnotationItem[] = [];

    for (const n of notes) {
      const doc = docMap.get(n.documentId);
      list.push({
        id: n.id,
        type: 'note',
        documentId: n.documentId,
        docTitle: doc ? doc.title : 'Document',
        page: n.page,
        text: n.content,
        color: n.color,
        timestamp: n.timestamp || n.createdAt || '',
        createdAtTimestamp: n.createdAt ? new Date(n.createdAt).getTime() || 0 : 0
      });
    }

    for (const h of highlights) {
      const doc = docMap.get(h.documentId);
      list.push({
        id: h.id,
        type: 'highlight',
        documentId: h.documentId,
        docTitle: doc ? doc.title : 'Document',
        page: h.page,
        text: h.text,
        color: h.color,
        timestamp: h.createdAt ? new Date(h.createdAt).toLocaleDateString() : '',
        createdAtTimestamp: h.createdAt ? new Date(h.createdAt).getTime() || 0 : 0
      });
    }

    return list;
  }, [notes, highlights, docMap]);

  // Filtered annotations based on search, type, document, and color
  const filteredAnnotations = useMemo(() => {
    return allAnnotations
      .filter((item) => {
        // Type filter
        if (annotationTypeFilter === 'notes' && item.type !== 'note') return false;
        if (annotationTypeFilter === 'highlights' && item.type !== 'highlight') return false;

        // Document filter
        if (selectedDocFilter !== 'all' && item.documentId !== selectedDocFilter) return false;

        // Color filter
        if (colorFilter !== 'all' && item.color !== colorFilter) return false;

        // Text search (Arabic + Latin normalized)
        if (normalizedQuery) {
          const normText = normalizeArabicAndLatin(item.text);
          const normTitle = normalizeArabicAndLatin(item.docTitle);
          return normText.includes(normalizedQuery) || normTitle.includes(normalizedQuery);
        }

        return true;
      })
      .sort((a, b) => b.createdAtTimestamp - a.createdAtTimestamp);
  }, [allAnnotations, annotationTypeFilter, selectedDocFilter, colorFilter, normalizedQuery]);

  // Total matching count for banner in documents tab
  const matchingAnnotationsCount = useMemo(() => {
    if (!normalizedQuery) return 0;
    return allAnnotations.filter((item) => {
      const normText = normalizeArabicAndLatin(item.text);
      const normTitle = normalizeArabicAndLatin(item.docTitle);
      return normText.includes(normalizedQuery) || normTitle.includes(normalizedQuery);
    }).length;
  }, [allAnnotations, normalizedQuery]);

  const totalAnnotationsCount = notes.length + highlights.length;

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
              {documents.length} volumes in your collection • {totalAnnotationsCount} notes & highlights
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onImportClick}
              className="flex items-center gap-2 px-4 py-2 bg-accent-600 hover:bg-accent-500 text-white rounded-lg text-xs font-medium transition-colors shadow-lg shadow-accent-600/20"
            >
              <Plus className="w-4 h-4" />
              <span>Import PDF</span>
            </button>
          </div>
        </div>

        {/* View Segment Switcher: Documents vs Notes & Highlights */}
        <div className="flex items-center gap-2 border-b border-white/[0.08] pb-1">
          <button
            onClick={() => setLibraryTab('documents')}
            className={`flex items-center gap-2 px-4 py-2 rounded-t-lg text-xs font-medium transition-colors border-b-2 -mb-[3px] ${
              libraryTab === 'documents'
                ? 'border-accent-500 text-white bg-white/[0.04]'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.02]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-accent-400" />
            <span>Documents ({documents.length})</span>
          </button>

          <button
            onClick={() => setLibraryTab('annotations')}
            className={`flex items-center gap-2 px-4 py-2 rounded-t-lg text-xs font-medium transition-colors border-b-2 -mb-[3px] ${
              libraryTab === 'annotations'
                ? 'border-accent-500 text-white bg-white/[0.04]'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.02]'
            }`}
          >
            <Highlighter className="w-3.5 h-3.5 text-amber-400" />
            <span>Notes & Highlights ({totalAnnotationsCount})</span>
          </button>
        </div>

        {/* Toolbar: Search & Contextual Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111520] p-3 rounded-xl border border-white/[0.06]">
          {/* Search Input */}
          <div className="flex items-center gap-2 bg-[#161c29] px-3 py-1.5 rounded-lg border border-white/[0.08] w-72 md:w-80 text-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                libraryTab === 'documents'
                  ? 'Filter documents by title, author...'
                  : 'Search through notes & highlights...'
              }
              className="bg-transparent border-none outline-none text-slate-200 placeholder-slate-500 w-full"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="text-slate-500 hover:text-slate-300"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Conditional Toolbar Controls based on active Tab */}
          {libraryTab === 'documents' ? (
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
                    viewMode === 'grid' ? 'bg-accent-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Grid View"
                  aria-label="Grid view"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 rounded ${
                    viewMode === 'list' ? 'bg-accent-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                  title="List View"
                  aria-label="List view"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* Type Filter Buttons */}
              <div className="flex items-center bg-[#161c29] p-0.5 rounded-lg border border-white/[0.08]">
                <button
                  onClick={() => setAnnotationTypeFilter('all')}
                  className={`px-2.5 py-1 rounded text-xs transition-colors ${
                    annotationTypeFilter === 'all'
                      ? 'bg-accent-600 text-white font-medium'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  All ({allAnnotations.length})
                </button>
                <button
                  onClick={() => setAnnotationTypeFilter('notes')}
                  className={`px-2.5 py-1 rounded text-xs transition-colors ${
                    annotationTypeFilter === 'notes'
                      ? 'bg-accent-600 text-white font-medium'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Notes ({notes.length})
                </button>
                <button
                  onClick={() => setAnnotationTypeFilter('highlights')}
                  className={`px-2.5 py-1 rounded text-xs transition-colors ${
                    annotationTypeFilter === 'highlights'
                      ? 'bg-accent-600 text-white font-medium'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Highlights ({highlights.length})
                </button>
              </div>

              {/* Document Filter Dropdown */}
              {documents.length > 1 && (
                <select
                  value={selectedDocFilter}
                  onChange={(e) => setSelectedDocFilter(e.target.value)}
                  className="bg-[#161c29] border border-white/[0.08] text-slate-200 rounded px-2 py-1 outline-none text-xs max-w-[160px] truncate"
                >
                  <option value="all">All Documents</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              )}

              {/* Color Filter */}
              <select
                value={colorFilter}
                onChange={(e) => setColorFilter(e.target.value)}
                className="bg-[#161c29] border border-white/[0.08] text-slate-200 rounded px-2 py-1 outline-none text-xs"
              >
                <option value="all">All Colors</option>
                <option value="yellow">Yellow</option>
                <option value="indigo">Indigo</option>
                <option value="emerald">Emerald</option>
                <option value="rose">Rose</option>
                <option value="purple">Purple</option>
              </select>
            </div>
          )}
        </div>

        {/* Informational cross-link banner when searching in documents tab */}
        {libraryTab === 'documents' && searchQuery && matchingAnnotationsCount > 0 && (
          <div
            onClick={() => setLibraryTab('annotations')}
            className="p-3 bg-accent-950/40 border border-accent-500/30 rounded-xl flex items-center justify-between cursor-pointer hover:bg-accent-950/60 transition-colors group text-xs text-accent-200"
          >
            <div className="flex items-center gap-2">
              <Highlighter className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Found <strong>{matchingAnnotationsCount}</strong> notes & highlights matching &ldquo;{searchQuery}&rdquo;
              </span>
            </div>
            <div className="flex items-center gap-1 font-medium text-accent-300 group-hover:text-white">
              <span>View in Notes & Highlights</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>
        )}

        {/* TAB 1: Documents View */}
        {libraryTab === 'documents' && (
          <>
            {viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                {filteredDocs.map((doc) => {
                  const prog = Math.round((doc.currentPage / doc.totalPages) * 100);
                  return (
                    <div
                      key={doc.id}
                      onClick={() => onOpenDocument(doc.id)}
                      className="group bg-[#121622] rounded-xl border border-white/[0.06] hover:border-accent-500/40 p-4 flex flex-col justify-between cursor-pointer transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-accent-950/30"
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
                            className="h-full bg-accent-500 rounded-full"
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
                            aria-label={`Remove ${doc.title} from library`}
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
                            <FileText className="w-4 h-4 text-accent-400 shrink-0" />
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
                                  className="h-full bg-accent-500 rounded-full"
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
                              aria-label={`Remove ${doc.title} from library`}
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
          </>
        )}

        {/* TAB 2: Notes & Highlights Searchable Feed */}
        {libraryTab === 'annotations' && (
          <div className="space-y-4">
            {filteredAnnotations.length === 0 ? (
              <div className="p-12 text-center bg-[#121622] rounded-xl border border-white/[0.06] text-slate-400 space-y-2">
                <Highlighter className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <h3 className="text-sm font-medium text-slate-300">
                  {searchQuery ? 'No matching notes or highlights found' : 'No notes or highlights yet'}
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {searchQuery
                    ? `No annotations matched your query "${searchQuery}". Try different keywords or reset filters.`
                    : 'Notes and highlights you create while reading will be indexed here across all documents.'}
                </p>
                {searchQuery && (
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setAnnotationTypeFilter('all');
                      setSelectedDocFilter('all');
                      setColorFilter('all');
                    }}
                    className="mt-3 px-3 py-1.5 bg-white/[0.06] hover:bg-white/[0.1] text-xs text-accent-300 rounded-lg transition-colors"
                  >
                    Clear Search & Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredAnnotations.map((item) => {
                  const isNote = item.type === 'note';
                  const colorMap: Record<string, string> = {
                    yellow: '#fef08a',
                    indigo: '#818cf8',
                    emerald: '#34d399',
                    rose: '#fb7185',
                    purple: '#c084fc',
                    amber: '#f59e0b'
                  };
                  const accentColor = colorMap[item.color] || '#818cf8';

                  return (
                    <div
                      key={item.id}
                      onClick={() => onOpenDocument(item.documentId, item.page)}
                      className="group bg-[#121622] hover:bg-[#151a28] border border-white/[0.06] hover:border-accent-500/40 rounded-xl p-4 flex flex-col justify-between cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-accent-950/20"
                    >
                      <div>
                        {/* Header: Type, Document Title, Page */}
                        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: accentColor }}
                            />
                            <span className="font-semibold text-slate-300 capitalize text-xs">
                              {item.type}
                            </span>
                            <span className="text-slate-600">·</span>
                            <span className="truncate text-slate-400 font-medium max-w-[150px]">
                              {item.docTitle}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono bg-white/[0.06] px-1.5 py-0.5 rounded text-[10px] text-accent-300">
                              Page {item.page}
                            </span>
                          </div>
                        </div>

                        {/* Content text */}
                        {isNote ? (
                          <p className="text-slate-200 text-xs leading-relaxed font-sans line-clamp-4">
                            {item.text}
                          </p>
                        ) : (
                          <blockquote className="text-slate-300 text-xs leading-relaxed font-serif italic border-l-2 pl-2.5 my-1 line-clamp-4 border-amber-400/60 bg-amber-400/[0.04] py-1 rounded-r">
                            &ldquo;{item.text}&rdquo;
                          </blockquote>
                        )}
                      </div>

                      {/* Footer: Date and Jump Action */}
                      <div className="flex items-center justify-between pt-3 mt-3 border-t border-white/[0.04] text-[11px] text-slate-500">
                        <span>{item.timestamp}</span>
                        <div className="flex items-center gap-1 text-accent-400 group-hover:text-accent-300 font-medium">
                          <span>Jump to Page {item.page}</span>
                          <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
