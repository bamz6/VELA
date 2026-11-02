import React, { useState, useEffect, useRef } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Search, ChevronUp, ChevronDown, X, Loader2 } from 'lucide-react';
import { SearchMatch } from '../types';
import { normalizeArabicAndLatin, normalizeWithMap } from '../utils/textNormalization';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToMatch: (page: number) => void;
  pdfDoc?: PDFDocumentProxy | null;
  onSearchStateChange?: (query: string, matches: SearchMatch[], currentIndex: number) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  onNavigateToMatch,
  pdfDoc,
  onSearchStateChange
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [matches, setMatches] = useState<SearchMatch[]>([]);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scanRunIdRef = useRef(0);

  // Focus input when opened; clear and cancel scan when closed
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      scanRunIdRef.current++;
      setIsSearching(false);
      onSearchStateChange?.('', [], 0);
    }
  }, [isOpen, onSearchStateChange]);

  // Sync state changes with parent
  useEffect(() => {
    if (isOpen) {
      onSearchStateChange?.(searchTerm, matches, currentMatchIndex);
    }
  }, [isOpen, searchTerm, matches, currentMatchIndex, onSearchStateChange]);

  // Real PDF text search: NO full-page text caching, scan in chunks of 5 pages, capped at 500 matches
  useEffect(() => {
    scanRunIdRef.current++;
    const currentRunId = scanRunIdRef.current;
    const normTerm = normalizeArabicAndLatin(searchTerm.trim());

    if (!normTerm || !pdfDoc) {
      setMatches([]);
      setCurrentMatchIndex(0);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);

    const timeout = setTimeout(async () => {
      const results: SearchMatch[] = [];
      const numPages = pdfDoc.numPages;
      let navigatedFirst = false;

      try {
        for (let chunkStart = 1; chunkStart <= numPages; chunkStart += 5) {
          if (currentRunId !== scanRunIdRef.current) break;
          const chunkEnd = Math.min(numPages, chunkStart + 4);

          for (let p = chunkStart; p <= chunkEnd; p++) {
            if (currentRunId !== scanRunIdRef.current) break;

            const page = await pdfDoc.getPage(p);
            const textContent = await page.getTextContent();
            // Free page immediately to keep RAM low
            page.cleanup();

            const pageText = textContent.items
              .map((item: any) => item.str || '')
              .join(' ');

            const { norm: normPageText, map } = normalizeWithMap(pageText);
            let pos = normPageText.indexOf(normTerm);

            while (pos !== -1 && results.length < 500) {
              const origStart = map[pos] ?? 0;
              const origEnd = (map[pos + normTerm.length - 1] ?? origStart) + 1;
              const start = Math.max(0, origStart - 25);
              const end = Math.min(pageText.length, origEnd + 25);
              const snippet = pageText.slice(start, end).trim();

              results.push({
                page: p,
                snippet,
                index: results.length
              });

              if (!navigatedFirst) {
                navigatedFirst = true;
                onNavigateToMatch(p);
                setMatches([...results]);
                setCurrentMatchIndex(0);
              }

              if (results.length >= 500) break;
              pos = normPageText.indexOf(normTerm, pos + Math.max(1, normTerm.length));
            }

            if (results.length >= 500) break;
          }

          // Progressive UI match updates
          if (currentRunId === scanRunIdRef.current && results.length > 0) {
            setMatches([...results]);
          }

          // Yield cooperatively to browser event loop between chunks
          await new Promise((r) => setTimeout(r, 0));
          if (results.length >= 500) break;
        }

        if (currentRunId === scanRunIdRef.current) {
          setMatches(results);
          setIsSearching(false);
          if (results.length > 0 && !navigatedFirst) {
            onNavigateToMatch(results[0].page);
            setCurrentMatchIndex(0);
          }
        }
      } catch (err) {
        if (currentRunId === scanRunIdRef.current) {
          console.warn('[Search] Scan error:', err);
          setIsSearching(false);
        }
      }
    }, 150);

    return () => {
      clearTimeout(timeout);
      scanRunIdRef.current++;
    };
  }, [searchTerm, pdfDoc, onNavigateToMatch]);

  const handleNext = () => {
    if (matches.length === 0) return;
    const nextIdx = (currentMatchIndex + 1) % matches.length;
    setCurrentMatchIndex(nextIdx);
    onNavigateToMatch(matches[nextIdx].page);
  };

  const handlePrev = () => {
    if (matches.length === 0) return;
    const prevIdx = (currentMatchIndex - 1 + matches.length) % matches.length;
    setCurrentMatchIndex(prevIdx);
    onNavigateToMatch(matches[prevIdx].page);
  };

  const handleClose = () => {
    scanRunIdRef.current++;
    setIsSearching(false);
    onSearchStateChange?.('', [], 0);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      if (e.shiftKey) handlePrev();
      else handleNext();
    } else if (e.key === 'Escape') {
      handleClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search in document"
      className="fixed top-14 right-8 z-50 animate-in fade-in slide-in-from-top-2 duration-150"
    >
      <div className="bg-[#121622] border border-white/20 rounded-xl shadow-2xl p-2.5 flex items-center gap-2 backdrop-blur-md w-80 text-xs text-slate-200">
        {isSearching ? (
          <Loader2 className="w-4 h-4 text-accent-400 shrink-0 ml-1 animate-spin" />
        ) : (
          <Search className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
        )}

        <input
          ref={inputRef}
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Find in document..."
          aria-label="Search term"
          className="bg-transparent border-none outline-none flex-1 text-xs text-white placeholder-slate-500"
        />

        {searchTerm && (
          <span className="text-[11px] text-slate-400 font-mono shrink-0 px-1">
            {isSearching
              ? matches.length > 0 ? `${currentMatchIndex + 1}/${matches.length}+` : 'searching...'
              : matches.length > 0
              ? `${currentMatchIndex + 1}/${matches.length}`
              : '0 results'}
          </span>
        )}

        <div className="flex items-center gap-0.5 border-l border-white/10 pl-1">
          <button
            onClick={handlePrev}
            disabled={matches.length === 0}
            className="p-1 hover:bg-white/10 rounded text-slate-400 hover:text-white disabled:opacity-30"
            title="Previous Match (Shift+Enter)"
            aria-label="Previous match"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleNext}
            disabled={matches.length === 0}
            className="p-1 hover:bg-white/10 rounded text-slate-400 hover:text-white disabled:opacity-30"
            title="Next Match (Enter)"
            aria-label="Next match"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleClose}
            className="p-1 hover:bg-white/10 rounded text-slate-400 hover:text-white ml-0.5"
            title="Close (Esc)"
            aria-label="Close search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
