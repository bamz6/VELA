import React, { useState, useEffect } from 'react';
import { TabItem } from '../types';
import { FileText, X, Plus, Minus, Square, Minimize2 } from 'lucide-react';
import { VelaLogo } from './VelaLogo';

interface TitleBarProps {
  tabs: TabItem[];
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string, e: React.MouseEvent) => void;
  onNewTab: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onNewTab,
  isFullscreen,
  onToggleFullscreen
}) => {
  const [isElectronMaximized, setIsElectronMaximized] = useState(false);

  useEffect(() => {
    if (window.electronAPI?.onMaximizeChange) {
      const cleanup = window.electronAPI.onMaximizeChange((maximized) => {
        setIsElectronMaximized(maximized);
      });
      return cleanup;
    }
  }, []);

  const handleMinimize = () => {
    if (window.electronAPI?.minimize) {
      window.electronAPI.minimize();
    }
  };

  const handleMaximize = () => {
    if (window.electronAPI?.maximize) {
      window.electronAPI.maximize();
    } else {
      onToggleFullscreen();
    }
  };

  const handleClose = () => {
    if (window.electronAPI?.close) {
      window.electronAPI.close();
    }
  };

  const isMaximizedState = isElectronMaximized || isFullscreen;

  return (
    <header className="h-11 bg-[#090c10] border-b border-white/[0.07] flex items-center justify-between select-none px-3 relative z-40 text-slate-300 app-drag-region">
      {/* Left: App Logo & Brand */}
      <div className="flex items-center gap-3 min-w-[210px] shrink-0 pr-3 app-no-drag">
        {/* Official VELA Glowing Document Logo */}
        <div className="w-7 h-7 rounded-lg overflow-hidden flex items-center justify-center shadow-md shadow-accent-950/80 border border-accent-500/20">
          <VelaLogo size={28} variant="icon" />
        </div>

        <div className="flex items-baseline gap-2">
          <span className="font-bold tracking-widest text-sm text-slate-100 font-mono">
            VELA
          </span>
          <span className="text-[11px] text-slate-500 font-normal tracking-wide">
            Read deeper.
          </span>
        </div>
      </div>

      {/* Center: Tabs Bar */}
      <div
        role="tablist"
        aria-label="Document tabs"
        className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-4xl px-2 app-no-drag"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onClick={() => onSelectTab(tab.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTab(tab.id);
                }
              }}
              className={`group flex items-center gap-2 h-7 px-3 rounded-md text-xs cursor-pointer transition-all duration-150 border select-none max-w-[240px] app-no-drag focus:outline-none focus:ring-1 focus:ring-accent-400 ${
                isActive
                  ? 'bg-[#161b26] border-white/10 text-slate-100 shadow-sm shadow-black/40'
                  : 'bg-transparent border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-300'
              }`}
              title={tab.filename}
            >
              <div className="w-3.5 h-3.5 rounded flex items-center justify-center bg-rose-500/20 text-rose-400 shrink-0">
                <FileText className="w-2.5 h-2.5" />
              </div>
              <span className="truncate font-medium">{tab.filename}</span>
              <button
                type="button"
                onClick={(e) => onCloseTab(tab.id, e)}
                className="opacity-0 group-hover:opacity-100 hover:bg-white/10 p-0.5 rounded text-slate-400 hover:text-slate-200 transition-opacity ml-1 app-no-drag focus:opacity-100 focus:outline-none focus:ring-1 focus:ring-accent-400"
                title="Close Tab"
                aria-label={`Close tab ${tab.filename}`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={onNewTab}
          className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-white/[0.06] transition-colors app-no-drag focus:outline-none focus:ring-1 focus:ring-accent-400"
          title="New Tab"
          aria-label="New Tab"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Right: Windows Desktop Window Controls */}
      <div className="flex items-center gap-1 shrink-0 ml-2 app-no-drag">
        <button
          type="button"
          onClick={handleMinimize}
          className="w-8 h-7 flex items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-white/[0.06] rounded transition-colors app-no-drag focus:outline-none focus:ring-1 focus:ring-accent-400"
          title="Minimize"
          aria-label="Minimize"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleMaximize}
          className="w-8 h-7 flex items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-white/[0.06] rounded transition-colors app-no-drag focus:outline-none focus:ring-1 focus:ring-accent-400"
          title={isMaximizedState ? 'Restore' : 'Maximize'}
          aria-label={isMaximizedState ? 'Restore' : 'Maximize'}
        >
          {isMaximizedState ? <Minimize2 className="w-3 h-3" /> : <Square className="w-3 h-3" />}
        </button>
        <button
          type="button"
          onClick={handleClose}
          className="w-8 h-7 flex items-center justify-center text-slate-400 hover:text-white hover:bg-rose-600/80 rounded transition-colors app-no-drag focus:outline-none focus:ring-1 focus:ring-rose-500"
          title="Close Window"
          aria-label="Close Window"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
