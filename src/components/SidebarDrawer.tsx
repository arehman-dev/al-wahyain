import React from 'react';
import {
  X,
  BookOpen,
  SlidersHorizontal,
  ShieldCheck,
  Info,
  Library,
  Database,
  Code2
} from 'lucide-react';
import { ReadingTheme, TafsirLayoutMode, OverallReadingMode, WbwLanguage } from '../types/quran';
import { SidebarTab } from './Header';
import { NavArrowMode, CustomShortcutsMap } from '../types/shortcuts';
import { captureKeyFromEvent } from '../utils/shortcutsHelper';
import { SidebarAboutSourcesTab } from './sidebar/SidebarAboutSourcesTab';
import { SidebarVerificationTab } from './sidebar/SidebarVerificationTab';
import { SidebarSettingsTab } from './sidebar/SidebarSettingsTab';
import { SidebarDocsTab } from './sidebar/SidebarDocsTab';

export interface SidebarDrawerProps {
  isOpen: boolean;
  activeTab: SidebarTab;
  onSelectTab: (tab: SidebarTab) => void;
  onClose: () => void;

  // Preferences State & Handlers
  themeMode: ReadingTheme;
  onChangeThemeMode: (theme: ReadingTheme) => void;
  horizontalPadding: number;
  onChangeHorizontalPadding: (val: number) => void;
  fontSize: number;
  onFontSizeChange: (size: number) => void;
  showTajweed: boolean;
  onToggleTajweed: () => void;
  onOpenTajweedLegend?: () => void;
  showWordByWord: boolean;
  onToggleWordByWord: () => void;
  wbwLanguage: WbwLanguage;
  onSelectWbwLanguage: (lang: WbwLanguage) => void;
  selectedTranslationAuthor: string;
  onSelectTranslationAuthor: (authorId: string) => void;
  secondaryTranslationAuthor: string | null;
  onSelectSecondaryTranslationAuthor: (authorId: string | null) => void;
  tafsirLayoutMode: TafsirLayoutMode;
  onSelectTafsirLayoutMode: (mode: TafsirLayoutMode) => void;
  overallReadingMode: OverallReadingMode;
  onChangeReadingMode: (mode: OverallReadingMode) => void;
  onOpenTafsirSettings: () => void;

  // Navigation & Shortcuts
  navArrowMode: NavArrowMode;
  onChangeNavArrowMode: (mode: NavArrowMode) => void;
  customShortcuts: CustomShortcutsMap;
  onUpdateShortcut: (id: string, key: string) => void;
  onResetShortcuts: () => void;
}

const NAV_TABS: {
  id: SidebarTab;
  label: string;
  icon: React.ReactNode;
  badge?: string;
}[] = [
  { id: 'about', label: 'About', icon: <Info className="w-3.5 h-3.5 shrink-0" /> },
  {
    id: 'verification',
    label: 'Text Verification',
    icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#2ca4ab]" />,
    badge: 'Verified'
  },
  { id: 'preferences', label: 'Preferences', icon: <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" /> },
  { id: 'references', label: 'References', icon: <Library className="w-3.5 h-3.5 shrink-0" /> },
  { id: 'docs', label: 'Documentation', icon: <Code2 className="w-3.5 h-3.5 shrink-0" /> }
];

/**
 * Right-anchored slide-out workstation drawer coordinating navigation, keyboard capture, and tab panels.
 */
export const SidebarDrawer: React.FC<SidebarDrawerProps> = (props) => {
  const { isOpen, activeTab, onSelectTab, onClose, onUpdateShortcut } = props;
  const [recordingShortcutId, setRecordingShortcutId] = React.useState<string | null>(null);

  // Shortcut Recording Keydown Listener
  React.useEffect(() => {
    if (!recordingShortcutId) return;

    const handleKeyCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setRecordingShortcutId(null);
        return;
      }

      const captured = captureKeyFromEvent(e);
      if (captured) {
        onUpdateShortcut(recordingShortcutId, captured);
        setRecordingShortcutId(null);
      }
    };

    window.addEventListener('keydown', handleKeyCapture, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyCapture, { capture: true });
  }, [recordingShortcutId, onUpdateShortcut]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (recordingShortcutId) return;
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, recordingShortcutId]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end animate-fadeIn" dir="ltr">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
      />

      {/* Slide-out Sidebar Panel (Right-Anchored, LTR Content) */}
      <aside className="relative z-10 w-full max-w-4xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col md:flex-row h-full overflow-hidden font-sans">
        {/* Top-Right Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-30 p-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-800/60 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-600 transition-colors cursor-pointer"
          title="Close (Esc)"
          aria-label="Close Sidebar"
        >
          <X className="w-4 h-4" />
        </button>

        {/* SIDEBAR NAVIGATION RAIL */}
        <div className="w-full md:w-64 bg-slate-50 dark:bg-slate-950/90 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between shrink-0 select-none">
          <div className="space-y-4">
            {/* Brand Header */}
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="w-7 h-7 rounded-md border border-[#2ca4ab]/40 text-[#2ca4ab] bg-[#2ca4ab]/10 flex items-center justify-center">
                <BookOpen className="w-3.5 h-3.5" />
              </div>
              <div>
                <h2 className="font-bold text-sm text-slate-900 dark:text-white leading-tight">
                  Al-Wahyain
                </h2>
                <p className="text-[10px] text-[#2ca4ab] font-mono font-bold">
                  v1.2.5 • Local-First
                </p>
              </div>
            </div>

            {/* Navigation Tabs */}
            <nav className="flex md:flex-col gap-1 overflow-x-auto">
              {NAV_TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => onSelectTab(tab.id)}
                  className={`flex items-center ${tab.badge ? 'justify-between' : 'gap-2'} px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
                    activeTab === tab.id
                      ? 'border-[#2ca4ab] text-[#0e7490] dark:text-[#2ca4ab] bg-[#2ca4ab]/10 font-bold'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {tab.icon}
                    <span>{tab.label}</span>
                  </div>
                  {tab.badge && (
                    <span className="text-[10px] px-1.5 py-0.2 rounded border border-[#2ca4ab]/30 bg-cyan-100 dark:bg-cyan-950/80 text-[#0e7490] dark:text-[#2ca4ab] font-mono font-semibold">
                      {tab.badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </div>

          {/* Bottom Offline Database Status & Developer Quick Links */}
          <div className="hidden md:block pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 space-y-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[#0e7490] dark:text-[#2ca4ab] font-semibold text-xs">
                <Database className="w-3.5 h-3.5" />
                <span>Offline Engine Active</span>
              </div>
              <p className="leading-relaxed text-[11px] font-mono">
                604 Pages • 6,236 Ayahs • 6 Tafasir
              </p>
            </div>

            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 text-[10px]">
              <div className="text-slate-700 dark:text-slate-300 font-semibold">
                Abdul Rehman (<a href="https://github.com/arehman-dev" target="_blank" rel="noopener noreferrer" className="text-[#0e7490] dark:text-[#2ca4ab] hover:underline">@arehman-dev</a>)
              </div>
              <div className="flex items-center gap-2 text-slate-400 pt-0.5 font-sans" dir="ltr">
                <a href="https://arehman-dev.github.io/" target="_blank" rel="noopener noreferrer" className="hover:text-[#2ca4ab]">Portfolio</a>
                <span>•</span>
                <a href="https://github.com/arehman-dev/al-wahyain" target="_blank" rel="noopener noreferrer" className="hover:text-[#2ca4ab]">Repo</a>
                <span>•</span>
                <a href="https://x.com/arehman_dev" target="_blank" rel="noopener noreferrer" className="hover:text-[#2ca4ab]">X</a>
              </div>
            </div>
          </div>
        </div>

        {/* MAIN CONTENT AREA */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6">
          {(activeTab === 'about' || activeTab === 'references') && (
            <SidebarAboutSourcesTab mode={activeTab} onSelectTab={onSelectTab} />
          )}

          {activeTab === 'verification' && <SidebarVerificationTab />}

          {activeTab === 'preferences' && (
            <SidebarSettingsTab
              {...props}
              recordingShortcutId={recordingShortcutId}
              onSetRecordingShortcutId={setRecordingShortcutId}
            />
          )}

          {activeTab === 'docs' && <SidebarDocsTab />}
        </div>
      </aside>
    </div>
  );
};
