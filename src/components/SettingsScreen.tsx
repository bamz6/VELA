import React, { useState, useEffect, useRef } from 'react';
import { AppSettings, AccentColor, PaperTone } from '../types';
import {
  Palette,
  BookOpen,
  Database,
  RotateCcw,
  Download,
  Info,
  FileText
} from 'lucide-react';
import { VelaLogo } from './VelaLogo';

interface SettingsScreenProps {
  settings: AppSettings;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  onClearHistory: () => void;
  onExportNotes: () => void;
  onExportAllNotes?: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  onUpdateSettings,
  onClearHistory,
  onExportNotes,
  onExportAllNotes
}) => {
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isResetModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsResetModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const timer = setTimeout(() => {
      cancelButtonRef.current?.focus();
    }, 50);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      clearTimeout(timer);
    };
  }, [isResetModalOpen]);

  const accentColors: { id: AccentColor; name: string; hex: string }[] = [
    { id: 'indigo', name: 'Indigo Aura', hex: '#6366f1' },
    { id: 'violet', name: 'Deep Violet', hex: '#8b5cf6' },
    { id: 'sky', name: 'Soft Blue', hex: '#38bdf8' },
    { id: 'emerald', name: 'Emerald', hex: '#10b981' },
    { id: 'amber', name: 'Warm Amber', hex: '#f59e0b' }
  ];

  const paperTones: { id: PaperTone; name: string; desc: string; bg: string; text: string }[] = [
    { id: 'ivory', name: 'Warm Ivory', desc: 'Classic academic warm tone', bg: '#fdfbf7', text: '#1c1917' },
    { id: 'white', name: 'Pristine White', desc: 'Crisp modern paper', bg: '#ffffff', text: '#0f172a' },
    { id: 'sepia', name: 'Vintage Sepia', desc: 'Gentle on eyes for long reading', bg: '#f5eee6', text: '#3b2f2f' },
    { id: 'dark', name: 'Night Inversion', desc: 'Deep low-light dark tone', bg: '#141822', text: '#e2e8f0' }
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-[#0b0e14] p-8 md:p-12 text-slate-200">
      <div className="max-w-3xl mx-auto space-y-10">
        <div>
          <h1 className="text-3xl font-serif font-medium text-white tracking-wide">
            Preferences & Settings
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Customize your digital reading sanctuary and interface layout.
          </p>
        </div>

        {/* Appearance Section */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Palette className="w-4 h-4 text-accent-400" />
            <span>Appearance & Theme</span>
          </div>

          <div className="bg-[#121622] rounded-xl border border-white/[0.06] p-5 space-y-5">
            {/* Accent Color */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Accent Highlight Theme
              </label>
              <div className="flex items-center gap-3">
                {accentColors.map((acc) => (
                  <button
                    key={acc.id}
                    onClick={() => onUpdateSettings({ accentColor: acc.id })}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition-all ${
                      settings.accentColor === acc.id
                        ? 'border-white/40 bg-white/[0.08] text-white shadow-sm'
                        : 'border-white/[0.06] text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: acc.hex }}
                    />
                    <span>{acc.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Paper Tone Selection */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Paper Reading Tone
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {paperTones.map((tone) => (
                  <button
                    key={tone.id}
                    onClick={() => onUpdateSettings({ paperTone: tone.id })}
                    className={`p-3 rounded-lg border text-left flex flex-col justify-between transition-all ${
                      settings.paperTone === tone.id
                        ? 'border-accent-500 ring-1 ring-accent-500 bg-white/[0.06]'
                        : 'border-white/[0.06] bg-[#161c29]/60 hover:bg-white/[0.04]'
                    }`}
                  >
                    <div
                      className="w-full h-8 rounded border mb-2 flex items-center justify-center font-book text-xs font-semibold"
                      style={{ backgroundColor: tone.bg, color: tone.text }}
                    >
                      Aa
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-200">{tone.name}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{tone.desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Reading Experience Section */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <BookOpen className="w-4 h-4 text-accent-400" />
            <span>Reading Behavior</span>
          </div>

          <div className="bg-[#121622] rounded-xl border border-white/[0.06] p-5 space-y-4 text-xs">
            {/* Default Zoom */}
            <div className="flex items-center justify-between py-2 border-b border-white/[0.04]">
              <div>
                <span className="text-slate-200 font-medium block">Default Zoom Level</span>
                <span className="text-slate-500 text-[11px]">Initial zoom applied when opening documents</span>
              </div>
              <select
                value={settings.defaultZoom}
                onChange={(e) => onUpdateSettings({ defaultZoom: Number(e.target.value) })}
                aria-label="Default Zoom Level"
                className="bg-[#161c29] border border-white/[0.1] text-slate-200 rounded px-3 py-1 outline-none text-xs focus:border-accent-500 focus:ring-1 focus:ring-accent-500 cursor-pointer"
              >
                <option className="bg-[#161c29] text-slate-200" value={50}>50%</option>
                <option className="bg-[#161c29] text-slate-200" value={75}>75%</option>
                <option className="bg-[#161c29] text-slate-200" value={100}>100%</option>
                <option className="bg-[#161c29] text-slate-200" value={125}>125% (Recommended)</option>
                <option className="bg-[#161c29] text-slate-200" value={150}>150%</option>
                <option className="bg-[#161c29] text-slate-200" value={175}>175%</option>
                <option className="bg-[#161c29] text-slate-200" value={200}>200%</option>
                <option className="bg-[#161c29] text-slate-200" value={250}>250%</option>
              </select>
            </div>

            {/* Default View Mode */}
            <div className="flex items-center justify-between py-2 border-b border-white/[0.04]">
              <div>
                <span className="text-slate-200 font-medium block">Default View Layout</span>
                <span className="text-slate-500 text-[11px]">Continuous vertical scroll or single book page</span>
              </div>
              <select
                value={settings.defaultViewMode}
                onChange={(e) => onUpdateSettings({ defaultViewMode: e.target.value as any })}
                aria-label="Default View Layout"
                className="bg-[#161c29] border border-white/[0.1] text-slate-200 rounded px-3 py-1 outline-none text-xs focus:border-accent-500 focus:ring-1 focus:ring-accent-500 cursor-pointer"
              >
                <option className="bg-[#161c29] text-slate-200" value="continuous">Continuous Vertical Scroll</option>
                <option className="bg-[#161c29] text-slate-200" value="single">Single Page</option>
                <option className="bg-[#161c29] text-slate-200" value="spread">Two-Page Spread</option>
              </select>
            </div>

            {/* Smooth Scrolling */}
            <div className="flex items-center justify-between py-2 border-b border-white/[0.04]">
              <div>
                <span className="text-slate-200 font-medium block">Smooth Scrolling</span>
                <span className="text-slate-500 text-[11px]">Kinetic animated scroll between pages</span>
              </div>
              <input
                type="checkbox"
                checked={settings.smoothScrolling}
                onChange={(e) => onUpdateSettings({ smoothScrolling: e.target.checked })}
                className="w-4 h-4 accent-accent-500 rounded"
              />
            </div>

            {/* Remember Last Position */}
            <div className="flex items-center justify-between py-2">
              <div>
                <span className="text-slate-200 font-medium block">Remember Last Position</span>
                <span className="text-slate-500 text-[11px]">Auto-restore page and zoom state upon reopening</span>
              </div>
              <input
                type="checkbox"
                checked={settings.rememberLastPosition}
                onChange={(e) => onUpdateSettings({ rememberLastPosition: e.target.checked })}
                className="w-4 h-4 accent-accent-500 rounded"
              />
            </div>
          </div>
        </section>

        {/* Local Storage & Data */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Database className="w-4 h-4 text-accent-400" />
            <span>Local Storage & Notes</span>
          </div>

          <div className="bg-[#121622] rounded-xl border border-white/[0.06] p-5 space-y-4">
            <p className="text-xs text-slate-400">
              VELA stores 100% of your reading bookmarks, highlights, and margin notes strictly offline on this computer. No accounts, telemetry, or remote servers.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {/* Export All Notes as Markdown */}
              <button
                type="button"
                onClick={onExportAllNotes || onExportNotes}
                className="flex items-center gap-2 px-3.5 py-2 bg-accent-600 hover:bg-accent-500 text-white rounded-lg text-xs font-medium transition-colors shadow-lg shadow-accent-600/25"
                title="Export all notes and highlights as Markdown document"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Export All Notes</span>
              </button>

              <button
                type="button"
                onClick={onExportNotes}
                className="flex items-center gap-2 px-3 py-2 bg-white/[0.05] hover:bg-white/[0.08] text-slate-300 border border-white/[0.08] rounded-lg text-xs font-medium transition-colors"
                title="Backup raw annotations data as JSON"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Annotations (.JSON)</span>
              </button>

              <button
                type="button"
                onClick={() => setIsResetModalOpen(true)}
                className="flex items-center gap-2 px-3 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 rounded-lg text-xs font-medium transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Factory Defaults</span>
              </button>
            </div>
          </div>
        </section>

        {/* Reset Confirmation In-App Modal */}
        {isResetModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-modal-title"
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          >
            <div className="bg-[#121622] border border-rose-500/30 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 shrink-0">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="reset-modal-title" className="text-base font-semibold text-white">
                    Reset VELA?
                  </h3>
                  <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                    Reset VELA? This deletes your library, notes, bookmarks, highlights and settings from this computer. This cannot be undone.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  ref={cancelButtonRef}
                  type="button"
                  onClick={() => setIsResetModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-slate-300 text-xs font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsResetModalOpen(false);
                    onClearHistory();
                  }}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium transition-colors shadow-lg shadow-rose-600/30"
                >
                  Reset everything
                </button>
              </div>
            </div>
          </div>
        )}

        {/* About VELA & Brand Identity */}
        <section className="space-y-4 pt-4 border-t border-white/[0.06]">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Info className="w-4 h-4 text-accent-400" />
            <span>About VELA</span>
          </div>

          <div className="bg-gradient-to-br from-[#121624] via-[#0e121c] to-[#0a0d14] rounded-2xl border border-accent-500/20 p-6 flex flex-col sm:flex-row items-center gap-6 shadow-2xl">
            <div className="w-28 h-28 shrink-0 rounded-2xl overflow-hidden shadow-2xl shadow-accent-950/80 border border-accent-500/30 bg-[#090b12] flex items-center justify-center p-1">
              <VelaLogo size={108} variant="full" />
            </div>

            <div className="space-y-2.5 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <span className="text-xl font-bold font-mono tracking-widest text-white">VELA</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-accent-500/15 border border-accent-500/30 text-accent-300 font-mono">v0.1.0</span>
              </div>
              <p className="text-xs text-accent-300 font-semibold tracking-wide">
                Created by Bamz
              </p>
              <div className="text-[12px] text-slate-300 leading-relaxed max-w-lg space-y-1">
                <p>An independent developer and philosophy enthusiast from Algeria.</p>
                <p>I build software driven by curiosity, creativity, and purpose.</p>
                <p>
                  <strong className="text-white font-medium">VELA</strong> is my vision of a distraction-free reading experience.
                </p>
                <p>Designed for readers, researchers, and curious minds.</p>
                <p className="text-slate-400 pt-1.5 flex items-center justify-center sm:justify-start gap-2 flex-wrap text-[11px]">
                  <span>
                    Instagram:{' '}
                    <a
                      href="https://instagram.com/b1ams_"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent-400 hover:text-accent-300 underline underline-offset-2 transition-colors font-mono"
                    >
                      [@b1ams_]
                    </a>
                  </span>
                  <span className="text-slate-600">·</span>
                  <span>
                    GitHub:{' '}
                    <a
                      href="https://github.com/bamz6"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent-400 hover:text-accent-300 underline underline-offset-2 transition-colors font-mono"
                    >
                      [@bamz6]
                    </a>
                  </span>
                </p>
                <p className="text-[11px] text-slate-400 italic pt-0.5">
                  Building ideas into things that matter.
                </p>
              </div>
              <div className="pt-2 flex items-center justify-center sm:justify-start gap-3">
                <a
                  href="/favicon.svg"
                  download="vela-logo.svg"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent-600/20 hover:bg-accent-600/30 text-accent-300 border border-accent-500/30 text-xs font-medium transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Logo (.SVG)</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
