import React from 'react';
import {
  SlidersHorizontal,
  Sun,
  Coffee,
  Moon,
  Eye,
  Palette,
  MoveHorizontal,
  Type,
  Minus,
  Plus,
  Layers
} from 'lucide-react';
import { ReadingTheme, WbwLanguage } from '../../types/quran';
import type { SidebarDrawerProps } from '../SidebarDrawer';
import { SidebarAudioOfflineTab } from './SidebarAudioOfflineTab';
import { SidebarShortcutsTab } from './SidebarShortcutsTab';

const TRANSLATOR_OPTIONS = [
  { value: 'taqi_usmani', primary: 'Mufti Muhammad Taqi Usmani', secondary: '+ Mufti Muhammad Taqi Usmani (UR)' },
  { value: 'maududi', primary: "Sayyid Abul A'la Maududi", secondary: "+ Sayyid Abul A'la Maududi (UR)" },
  { value: 'junagarhi', primary: 'Maulana Muhammad Junagarhi', secondary: '+ Maulana Muhammad Junagarhi (UR)' },
  { value: 'mahmud_hasan', primary: 'Shaikh-ul-Hind Mahmud Hasan', secondary: '+ Shaikh-ul-Hind Mahmud Hasan (UR)' },
  { value: 'israr_ahmad', primary: 'Dr. Israr Ahmad', secondary: '+ Dr. Israr Ahmad (UR)' },
  { value: 'jalandhari', primary: 'Fateh Muhammad Jalandhari', secondary: '+ Fateh Muhammad Jalandhari (UR)' },
  { value: 'sahih_intl', primary: 'Saheeh International (EN)', secondary: '+ Saheeh International (EN)' },
  { value: 'taqi_usmani_en', primary: 'Mufti Taqi Usmani (EN)', secondary: '+ Mufti Taqi Usmani (EN)' },
  { value: 'abdel_haleem', primary: 'Abdel Haleem Oxford (EN)', secondary: '+ Abdel Haleem Oxford (EN)' }
] as const;

const THEME_OPTIONS: { id: ReadingTheme; label: string; icon: React.ReactNode }[] = [
  { id: 'light', label: 'Day (Light)', icon: <Sun className="w-3.5 h-3.5 text-amber-500" /> },
  { id: 'sepia', label: 'Sepia (Warm)', icon: <Coffee className="w-3.5 h-3.5 text-amber-700" /> },
  { id: 'dark', label: 'Night (Dark)', icon: <Moon className="w-3.5 h-3.5 text-indigo-400" /> },
  { id: 'oled', label: 'Midnight (OLED)', icon: <Eye className="w-3.5 h-3.5 text-[#2ca4ab]" /> }
];

export interface SidebarSettingsTabProps extends SidebarDrawerProps {
  recordingShortcutId: string | null;
  onSetRecordingShortcutId: (id: string | null) => void;
}

/**
 * Preferences tab coordinating display atmosphere, typography, translations, offline audio, and shortcuts.
 */
export const SidebarSettingsTab: React.FC<SidebarSettingsTabProps> = ({
  onClose,
  themeMode,
  onChangeThemeMode,
  horizontalPadding,
  onChangeHorizontalPadding,
  fontSize,
  onFontSizeChange,
  showTajweed,
  onToggleTajweed,
  onOpenTajweedLegend,
  showWordByWord,
  onToggleWordByWord,
  wbwLanguage,
  onSelectWbwLanguage,
  selectedTranslationAuthor,
  onSelectTranslationAuthor,
  secondaryTranslationAuthor,
  onSelectSecondaryTranslationAuthor,
  tafsirLayoutMode,
  onSelectTafsirLayoutMode,
  onOpenTafsirSettings,
  navArrowMode,
  onChangeNavArrowMode,
  customShortcuts,
  onUpdateShortcut,
  onResetShortcuts,
  recordingShortcutId,
  onSetRecordingShortcutId
}) => {
  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="pb-3 border-b border-slate-200 dark:border-slate-800 pr-10">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <SlidersHorizontal className="w-5 h-5 text-[#2ca4ab]" />
          <span>Reading &amp; Rendering Preferences</span>
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Configure layout atmosphere, margin padding, typography scaling, translation pairs, and offline recitation storage.
        </p>
      </div>

      {/* Group 1: Display & Atmosphere (Theme, Padding, Font Size) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/50 dark:bg-slate-800/20 border border-slate-200/80 dark:border-slate-800 space-y-5">
        <h2 className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-200 flex items-center gap-2 pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
          <Sun className="w-4 h-4 text-amber-500" />
          <span>1. Atmosphere, Layout &amp; Typography</span>
        </h2>

        {/* Theme Selector */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
            Reading Theme Atmosphere
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {THEME_OPTIONS.map((t) => (
              <button
                key={t.id}
                onClick={() => onChangeThemeMode(t.id)}
                className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border font-bold transition-all cursor-pointer ${
                  themeMode === t.id
                    ? 'border-[#2ca4ab] text-[#0e7490] dark:text-[#2ca4ab] bg-[#2ca4ab]/10 shadow-xs'
                    : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Padding Slider */}
        <div className="space-y-2 pt-1 border-t border-slate-200/40 dark:border-slate-800/40">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <MoveHorizontal className="w-3.5 h-3.5 text-[#2ca4ab]" />
              <span>Content Margins (Horizontal Padding)</span>
            </span>
            <span className="font-bold text-[#0e7490] dark:text-[#2ca4ab] font-mono">
              {horizontalPadding}%
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[10px] text-[#2ca4ab] font-bold shrink-0 font-mono">1% (Wide)</span>
            <input
              type="range"
              min={1}
              max={24}
              step={1}
              value={horizontalPadding}
              onChange={(e) => onChangeHorizontalPadding(Number(e.target.value))}
              className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-[#2ca4ab]"
            />
            <span className="text-[10px] text-slate-400 font-bold shrink-0 font-mono">24% (Column)</span>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {[
              { val: 2, label: 'Wide (2%)' },
              { val: 6, label: 'Balanced (6%)' },
              { val: 12, label: 'Default (12%)' },
              { val: 18, label: 'Book (18%)' }
            ].map((p) => (
              <button
                key={p.val}
                onClick={() => onChangeHorizontalPadding(p.val)}
                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                  horizontalPadding === p.val
                    ? 'border-[#2ca4ab] text-[#0e7490] dark:text-[#2ca4ab] bg-[#2ca4ab]/10 font-bold'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Font Size Control */}
        <div className="space-y-2 pt-1 border-t border-slate-200/40 dark:border-slate-800/40">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-[#2ca4ab]" />
              <span>Typography Scaling (Prose &amp; Script)</span>
            </span>
            <span className="font-bold text-[#0e7490] dark:text-[#2ca4ab] font-mono">
              {fontSize}px (Quranic Script: {Math.round(fontSize * 1.65)}px)
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => onFontSizeChange(Math.max(14, fontSize - 1))}
              disabled={fontSize <= 14}
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#2ca4ab] disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={14}
              max={28}
              step={1}
              value={fontSize}
              onChange={(e) => onFontSizeChange(Number(e.target.value))}
              className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-[#2ca4ab]"
            />
            <button
              onClick={() => onFontSizeChange(Math.min(28, fontSize + 1))}
              disabled={fontSize >= 28}
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#2ca4ab] disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {[
              { val: 15, label: 'Compact (15px)' },
              { val: 18, label: 'Standard (18px)' },
              { val: 21, label: 'Large (21px)' },
              { val: 25, label: 'Display (25px)' }
            ].map((preset) => (
              <button
                key={preset.val}
                onClick={() => onFontSizeChange(preset.val)}
                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                  fontSize === preset.val
                    ? 'border-[#2ca4ab] text-[#0e7490] dark:text-[#2ca4ab] bg-[#2ca4ab]/10 font-bold'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Group 2: Mushaf, Tajweed & Translations */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/50 dark:bg-slate-800/20 border border-slate-200/80 dark:border-slate-800 space-y-4">
        <h2 className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-200 flex items-center gap-2 pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
          <Palette className="w-4 h-4 text-[#2ca4ab]" />
          <span>2. Typography &amp; Comparative Translations</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* Tajweed Switch */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80">
            <div>
              <div className="font-bold text-slate-800 dark:text-slate-200">COLRv1 Tajweed Coloring</div>
              <div className="text-[11px] text-slate-400">Multi-palette vector glyphs</div>
            </div>
            <div className="flex items-center gap-1.5">
              {onOpenTajweedLegend && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenTajweedLegend();
                  }}
                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#2ca4ab] hover:text-[#0e7490] dark:hover:text-[#2ca4ab] font-semibold transition-colors cursor-pointer"
                >
                  Color Key
                </button>
              )}
              <button
                onClick={onToggleTajweed}
                className={`px-3 py-1 rounded-lg border font-bold transition-colors cursor-pointer ${
                  showTajweed
                    ? 'border-[#2ca4ab] text-[#0e7490] dark:text-[#2ca4ab] bg-[#2ca4ab]/10'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {showTajweed ? 'Active' : 'Disabled'}
              </button>
            </div>
          </div>

          {/* Focus Mode Switch */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80">
            <div>
              <div className="font-bold text-slate-800 dark:text-slate-200">Tafsir Focus Layout</div>
              <div className="text-[11px] text-slate-400">Single commentary focus vs. stacked view</div>
            </div>
            <button
              onClick={() => onSelectTafsirLayoutMode(tafsirLayoutMode === 'focus' ? 'stacked' : 'focus')}
              className={`px-3 py-1 rounded-lg border font-bold transition-colors cursor-pointer ${
                tafsirLayoutMode === 'focus'
                  ? 'border-[#2ca4ab] text-[#0e7490] dark:text-[#2ca4ab] bg-[#2ca4ab]/10'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {tafsirLayoutMode === 'focus' ? 'Focus View' : 'Stacked All'}
            </button>
          </div>

          {/* Primary Translator */}
          <div className="space-y-1">
            <label className="font-semibold text-slate-700 dark:text-slate-300 block">Primary Scholarly Translator</label>
            <select
              value={selectedTranslationAuthor}
              onChange={(e) => onSelectTranslationAuthor(e.target.value)}
              className="w-full h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 px-2.5 font-semibold text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
            >
              {TRANSLATOR_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>{t.primary}</option>
              ))}
            </select>
          </div>

          {/* Secondary Comparative Translator */}
          <div className="space-y-1">
            <label className="font-semibold text-slate-700 dark:text-slate-300 block">Secondary Comparative Translator</label>
            <select
              value={secondaryTranslationAuthor || 'none'}
              onChange={(e) => onSelectSecondaryTranslationAuthor(e.target.value === 'none' ? null : e.target.value)}
              className="w-full h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 px-2.5 font-semibold text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
            >
              <option value="none">None (Disabled)</option>
              {TRANSLATOR_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>{t.secondary}</option>
              ))}
            </select>
          </div>

          {/* Word by word */}
          <div className="space-y-1">
            <label className="font-semibold text-slate-700 dark:text-slate-300 block">Interlinear Word-by-Word Gloss</label>
            <div className="flex items-center gap-2">
              <button
                onClick={onToggleWordByWord}
                className={`px-3 h-9 rounded-xl border font-bold cursor-pointer shrink-0 ${
                  showWordByWord
                    ? 'border-[#2ca4ab] text-[#0e7490] dark:text-[#2ca4ab] bg-[#2ca4ab]/10'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                }`}
              >
                {showWordByWord ? 'Active' : 'Disabled'}
              </button>
              <select
                value={wbwLanguage}
                onChange={(e) => onSelectWbwLanguage(e.target.value as WbwLanguage)}
                className="flex-1 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 px-2.5 font-semibold text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
              >
                <option value="both">Urdu + English</option>
                <option value="ur">Hafiz Nazar Ahmad (Urdu WBW)</option>
                <option value="en">English Word-by-Word Gloss</option>
              </select>
            </div>
          </div>

          {/* Tafsir Order Modal Trigger */}
          <div className="space-y-1">
            <label className="font-semibold text-slate-700 dark:text-slate-300 block">Commentary Order &amp; Visibility</label>
            <button
              onClick={() => {
                onClose();
                onOpenTafsirSettings();
              }}
              className="w-full h-9 rounded-xl border border-[#2ca4ab]/60 text-[#0e7490] dark:text-[#2ca4ab] bg-[#2ca4ab]/10 hover:bg-[#2ca4ab]/20 font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Configure Active Commentaries &amp; Order</span>
            </button>
          </div>
        </div>
      </div>

      {/* Group 3: Offline Recitation Cache */}
      <SidebarAudioOfflineTab />

      {/* Group 4: Navigation Direction & Keyboard Shortcuts */}
      <SidebarShortcutsTab
        navArrowMode={navArrowMode}
        onChangeNavArrowMode={onChangeNavArrowMode}
        customShortcuts={customShortcuts}
        onUpdateShortcut={onUpdateShortcut}
        onResetShortcuts={onResetShortcuts}
        recordingShortcutId={recordingShortcutId}
        onSetRecordingShortcutId={onSetRecordingShortcutId}
      />
    </div>
  );
};
