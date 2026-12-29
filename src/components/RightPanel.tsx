import React, { useState } from 'react';
import {
  ListTree,
  FileText,
  Highlighter,
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  Copy,
  Check,
  FileDown
} from 'lucide-react';
import { OutlineItem, Note, Highlight, DocumentItem } from '../types';

interface RightPanelProps {
  document: DocumentItem;
  outline: OutlineItem[];
  notes: Note[];
  highlights: Highlight[];
  currentPage: number;
  onNavigateToPage: (page: number) => void;
  onAddNote: (page: number, content: string, color: 'indigo' | 'amber' | 'emerald' | 'rose' | 'purple') => void;
  onDeleteNote: (noteId: string) => void;
  onDeleteHighlight: (highlightId: string) => void;
  onExportWithNotes?: () => void;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  document,
  outline,
  notes,
  highlights,
  currentPage,
  onNavigateToPage,
  onAddNote,
  onDeleteNote,
  onDeleteHighlight,
  onExportWithNotes
}) => {
  const [activeTab, setActiveTab] = useState<'outline' | 'notes' | 'highlights' | 'info'>('outline');
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    'book-1': true,
    'book-2': true,
    'book-3': true
  });
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [newNoteContent, setNewNoteContent] = useState('');
  const [newNoteColor, setNewNoteColor] = useState<'indigo' | 'amber' | 'emerald' | 'rose' | 'purple'>('indigo');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const toggleSection = (id: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const handleCreateNote = () => {
    if (!newNoteContent.trim()) return;
    onAddNote(currentPage, newNoteContent.trim(), newNoteColor);
    setNewNoteContent('');
    setIsAddingNote(false);
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <aside className="w-80 bg-[#090c10] border-l border-white/[0.07] flex flex-col select-none shrink-0 z-10 text-slate-300">
      {/* Top Tab Bar */}
      <div className="h-11 px-2 border-b border-white/[0.07] flex items-center justify-between text-xs font-medium">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveTab('outline')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors ${
              activeTab === 'outline'
                ? 'bg-accent-500/15 text-accent-300 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
            }`}
          >
            <ListTree className="w-3.5 h-3.5" />
            <span>Outline</span>
          </button>

          <button
            onClick={() => setActiveTab('notes')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors ${
              activeTab === 'notes'
                ? 'bg-accent-500/15 text-accent-300 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Notes</span>
            <span className="text-[10px] px-1 bg-white/[0.08] rounded-full">{notes.length}</span>
          </button>

          <button
            onClick={() => setActiveTab('highlights')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors ${
              activeTab === 'highlights'
                ? 'bg-accent-500/15 text-accent-300 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
            }`}
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span>Highlights</span>
            <span className="text-[10px] px-1 bg-white/[0.08] rounded-full">{highlights.length}</span>
          </button>
        </div>

        <button
          onClick={() => setActiveTab(activeTab === 'info' ? 'outline' : 'info')}
          className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-white/[0.05] rounded-md transition-colors focus:outline-none focus:ring-1 focus:ring-accent-400"
          title="Document Info"
          aria-label="Document info"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </div>

      {/* Main Content Zone */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col justify-between">
        {activeTab === 'outline' && (
          <div className="flex flex-col gap-4">
            {/* Outline Document Header */}
            <div className="flex items-center gap-2 px-1 text-xs font-medium text-slate-300">
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span className="truncate">{document.title}</span>
            </div>

            {/* Tree Navigation */}
            <div className="flex flex-col gap-1 text-xs">
              {outline.length === 0 ? (
                <div className="text-slate-500 text-xs px-2 py-4 italic">
                  No internal outline found in this document.
                </div>
              ) : (
                outline.map((item) => (
                  <div key={item.id} className="flex flex-col">
                    <div
                      onClick={() => {
                        toggleSection(item.id);
                        onNavigateToPage(item.page);
                      }}
                      className="flex items-center justify-between py-1.5 px-2 rounded-md hover:bg-white/[0.04] cursor-pointer group text-slate-300 hover:text-white"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {item.children ? (
                          expandedSections[item.id] ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                          )
                        ) : (
                          <span className="w-3.5" />
                        )}
                        <span className="font-medium truncate">{item.title}</span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono ml-2">
                        {item.page}
                      </span>
                    </div>

                    {/* Sub items */}
                    {item.children && expandedSections[item.id] && (
                      <div className="ml-4 pl-1 border-l border-white/[0.07] flex flex-col gap-0.5 mt-0.5">
                        {item.children.map((sub) => {
                          const isCurrent = currentPage === sub.page;
                          return (
                            <div
                              key={sub.id}
                              onClick={() => onNavigateToPage(sub.page)}
                              className={`flex items-center justify-between py-1.5 px-2 rounded-md cursor-pointer transition-colors ${
                                isCurrent
                                  ? 'bg-accent-500/20 text-accent-300 font-semibold border border-accent-500/30'
                                  : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 truncate">
                                <span className="text-slate-500 text-[10px]">›</span>
                                <span className="truncate">{sub.title}</span>
                              </div>
                              <span className="text-[10px] font-mono opacity-60 ml-2">
                                {sub.page}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Quick Notes Card (as seen in screenshot) */}
            <div className="mt-4 pt-3 border-t border-white/[0.07] flex flex-col gap-2">
              <div className="flex items-center justify-between px-1 text-xs font-semibold text-slate-300">
                <div className="flex items-center gap-1.5">
                  <div className="w-4 h-4 rounded flex items-center justify-center bg-accent-500/20 text-accent-400">
                    <FileText className="w-2.5 h-2.5" />
                  </div>
                  <span>Quick Notes</span>
                </div>
                <button
                  onClick={() => setIsAddingNote(true)}
                  className="p-1 hover:bg-white/[0.06] rounded text-slate-400 hover:text-white"
                  title="Add Note"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Note Cards */}
              <div className="flex flex-col gap-2">
                {notes.slice(0, 3).map((n) => (
                  <div
                    key={n.id}
                    onClick={() => onNavigateToPage(n.page)}
                    className="p-2.5 bg-[#121622] border border-white/[0.06] hover:border-accent-500/30 rounded-lg cursor-pointer transition-all text-xs group"
                  >
                    <div className="flex items-center justify-between mb-1 text-[11px] text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{
                            backgroundColor:
                              n.color === 'amber'
                                ? '#f59e0b'
                                : n.color === 'emerald'
                                ? '#10b981'
                                : n.color === 'rose'
                                ? '#f43f5e'
                                : n.color === 'purple'
                                ? '#c084fc'
                                : '#818cf8'
                          }}
                        />
                        <span className="font-mono text-slate-300">Page {n.page}</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-500">{n.timestamp}</span>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteNote(n.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 hover:text-rose-400 p-0.5 rounded transition-opacity focus:opacity-100"
                        title="Delete note"
                        aria-label="Delete note"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <p className="text-slate-300 leading-relaxed font-sans text-[11px] line-clamp-3">
                      {n.content}
                    </p>
                  </div>
                ))}

                {isAddingNote ? (
                  <div className="p-2.5 bg-[#141926] border border-accent-500/40 rounded-lg flex flex-col gap-2">
                    <div className="text-[11px] text-slate-400 flex items-center justify-between">
                      <span>Add Note for Page {currentPage}</span>
                      <div className="flex gap-1">
                        {(['indigo', 'amber', 'emerald', 'rose', 'purple'] as const).map((c) => (
                          <button
                            key={c}
                            onClick={() => setNewNoteColor(c)}
                            aria-label={`Note color ${c}`}
                            className={`w-3 h-3 rounded-full ${
                              newNoteColor === c ? 'ring-2 ring-white ring-offset-1 ring-offset-slate-900' : ''
                            }`}
                            style={{
                              backgroundColor:
                                c === 'amber'
                                  ? '#f59e0b'
                                  : c === 'emerald'
                                  ? '#10b981'
                                  : c === 'rose'
                                  ? '#f43f5e'
                                  : c === 'purple'
                                  ? '#c084fc'
                                  : '#818cf8'
                            }}
                          />
                        ))}
                      </div>
                    </div>
                    <textarea
                      value={newNoteContent}
                      onChange={(e) => setNewNoteContent(e.target.value)}
                      placeholder="Write your observation..."
                      rows={3}
                      className="w-full bg-[#0d1017] border border-white/[0.08] rounded p-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-accent-500 resize-none font-sans"
                      autoFocus
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => setIsAddingNote(false)}
                        className="px-2 py-1 text-slate-400 hover:text-white rounded text-[11px]"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleCreateNote}
                        className="px-3 py-1 bg-accent-600 hover:bg-accent-500 text-white rounded text-[11px] font-medium transition-colors"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setIsAddingNote(true)}
                    className="w-full py-2 border border-dashed border-white/[0.1] hover:border-accent-500/40 rounded-lg text-slate-400 hover:text-accent-300 text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Note</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'notes' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">All Notes ({notes.length})</span>
              <div className="flex items-center gap-1.5">
                {onExportWithNotes && (
                  <button
                    onClick={onExportWithNotes}
                    className="flex items-center gap-1 px-2 py-1 bg-white/[0.06] hover:bg-white/[0.1] text-slate-300 hover:text-white rounded text-xs transition-colors"
                    title="Export to PDF (with highlights & notes)"
                    aria-label="Export to PDF"
                  >
                    <FileDown className="w-3 h-3 text-accent-400" />
                    <span>Export</span>
                  </button>
                )}
                <button
                  onClick={() => setIsAddingNote(true)}
                  className="flex items-center gap-1 px-2.5 py-1 bg-accent-600 hover:bg-accent-500 text-white rounded text-xs transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>New Note</span>
                </button>
              </div>
            </div>

            {isAddingNote && (
              <div className="p-3 bg-[#141926] border border-accent-500/40 rounded-lg flex flex-col gap-2">
                <div className="text-[11px] text-slate-400 flex items-center justify-between">
                  <span>Note for Page {currentPage}</span>
                  <div className="flex gap-1">
                    {(['indigo', 'amber', 'emerald', 'rose', 'purple'] as const).map((c) => (
                      <button
                        key={c}
                        onClick={() => setNewNoteColor(c)}
                        aria-label={`Note color ${c}`}
                        className={`w-3.5 h-3.5 rounded-full ${
                          newNoteColor === c ? 'ring-2 ring-white ring-offset-1 ring-offset-slate-900' : ''
                        }`}
                        style={{
                          backgroundColor:
                            c === 'amber'
                              ? '#f59e0b'
                              : c === 'emerald'
                              ? '#10b981'
                              : c === 'rose'
                              ? '#f43f5e'
                              : c === 'purple'
                              ? '#c084fc'
                              : '#818cf8'
                        }}
                      />
                    ))}
                  </div>
                </div>
                <textarea
                  value={newNoteContent}
                  onChange={(e) => setNewNoteContent(e.target.value)}
                  placeholder="Record note or annotation..."
                  rows={3}
                  className="w-full bg-[#0d1017] border border-white/[0.08] rounded p-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-accent-500 resize-none font-sans"
                  autoFocus
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={() => setIsAddingNote(false)}
                    className="px-2 py-1 text-slate-400 hover:text-white rounded text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleCreateNote}
                    className="px-3 py-1 bg-accent-600 hover:bg-accent-500 text-white rounded text-xs font-medium"
                  >
                    Save Note
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2">
              {notes.map((n) => (
                <div
                  key={n.id}
                  onClick={() => onNavigateToPage(n.page)}
                  className="p-3 bg-[#121622] border border-white/[0.06] hover:border-accent-500/30 rounded-lg cursor-pointer transition-all text-xs group"
                >
                  <div className="flex items-center justify-between mb-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{
                          backgroundColor:
                            n.color === 'amber'
                              ? '#f59e0b'
                              : n.color === 'emerald'
                              ? '#10b981'
                              : n.color === 'rose'
                              ? '#f43f5e'
                              : n.color === 'purple'
                              ? '#c084fc'
                              : '#818cf8'
                        }}
                      />
                      <span className="font-mono text-slate-300">Page {n.page}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-500">{n.timestamp}</span>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteNote(n.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 hover:text-rose-400 p-0.5 rounded transition-opacity focus:opacity-100"
                      title="Delete note"
                      aria-label="Delete note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-slate-200 leading-relaxed font-sans">{n.content}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'highlights' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                Highlights ({highlights.length})
              </span>
              {onExportWithNotes && (
                <button
                  onClick={onExportWithNotes}
                  className="flex items-center gap-1 px-2 py-1 bg-white/[0.06] hover:bg-white/[0.1] text-slate-300 hover:text-white rounded text-xs transition-colors"
                  title="Export to PDF (with highlights & notes)"
                  aria-label="Export to PDF"
                >
                  <FileDown className="w-3 h-3 text-accent-400" />
                  <span>Export</span>
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2">
              {highlights.length === 0 ? (
                <div className="text-slate-500 text-xs italic py-6 text-center">
                  Select text in the reader and click highlight to capture passages.
                </div>
              ) : (
                highlights.map((hl) => (
                  <div
                    key={hl.id}
                    onClick={() => onNavigateToPage(hl.page)}
                    className="p-3 bg-[#121622] border border-white/[0.06] hover:border-accent-500/30 rounded-lg cursor-pointer transition-all text-xs group"
                  >
                    <div className="flex items-center justify-between mb-1 text-[11px] text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              hl.color === 'yellow'
                                ? '#facc15'
                                : hl.color === 'emerald'
                                ? '#10b981'
                                : hl.color === 'rose'
                                ? '#f43f5e'
                                : '#818cf8'
                          }}
                        />
                        <span className="font-mono text-slate-300">Page {hl.page}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            copyToClipboard(hl.text, hl.id);
                          }}
                          className="opacity-0 group-hover:opacity-100 hover:text-slate-200 p-0.5 rounded transition-opacity focus:opacity-100"
                          title="Copy text"
                          aria-label="Copy highlighted text"
                        >
                          {copiedId === hl.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteHighlight(hl.id);
                          }}
                          className="opacity-0 group-hover:opacity-100 hover:text-rose-400 p-0.5 rounded transition-opacity focus:opacity-100"
                          title="Delete highlight"
                          aria-label="Delete highlight"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <blockquote className="border-l-2 border-accent-400/50 pl-2 text-slate-300 italic font-book text-[13px] leading-relaxed">
                      "{hl.text}"
                    </blockquote>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'info' && (
          <div className="flex flex-col gap-4 text-xs">
            <h4 className="font-semibold text-slate-200">Document Information</h4>
            <div className="space-y-3 bg-[#121622] p-3 rounded-lg border border-white/[0.06]">
              <div>
                <span className="text-slate-500 block text-[11px]">Title</span>
                <span className="text-slate-200 font-medium">{document.title}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">Author</span>
                <span className="text-slate-200 font-medium">{document.author || 'Unknown'}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">Filename</span>
                <span className="text-slate-300 font-mono text-[11px] truncate block">{document.filename}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">Total Pages</span>
                <span className="text-slate-200 font-mono">{document.totalPages}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">File Size</span>
                <span className="text-slate-200 font-mono">{document.fileSize || 'Standard'}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">Last Accessed</span>
                <span className="text-slate-300">{document.lastOpened}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
