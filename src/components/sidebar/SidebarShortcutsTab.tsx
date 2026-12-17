import React from 'react';
import {
  Keyboard,
  ArrowLeftRight,
  RotateCcw,
  Edit3,
  Check
} from 'lucide-react';
import { NavArrowMode, CustomShortcutsMap } from '../../types/shortcuts';
import {
  SHORTCUT_DEFINITIONS,
  getEffectiveShortcut,
  formatKeyForDisplay
} from '../../utils/shortcutsHelper';

export interface SidebarShortcutsTabProps {
  navArrowMode: NavArrowMode;
  onChangeNavArrowMode: (mode: NavArrowMode) => void;
  customShortcuts: CustomShortcutsMap;
  onUpdateShortcut: (id: string, key: string) => void;
  onResetShortcuts: () => void;
  recordingShortcutId: string | null;
  onSetRecordingShortcutId: (id: string | null) => void;
}

/**
 * Arrow navigation orientation selector and interactive keyboard shortcut customizer.
 */
export const SidebarShortcutsTab: React.FC<SidebarShortcutsTabProps> = ({
  navArrowMode,
  onChangeNavArrowMode,
  customShortcuts,
  onUpdateShortcut,
  onResetShortcuts,
  recordingShortcutId,
  onSetRecordingShortcutId
}) => {
  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/50 dark:bg-slate-800/20 border border-slate-200/80 dark:border-slate-800 space-y-5">
      <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
        <h2 className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-200 flex items-center gap-2">
          <Keyboard className="w-4 h-4 text-[#2ca4ab]" />
          <span>4. سمتِ رُخ اور کی بورڈ شارٹ کٹس (Navigation & Shortcuts)</span>
        </h2>
        {Object.keys(customShortcuts).length > 0 && (
          <button
            onClick={onResetShortcuts}
            className="flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>تمام شارٹ کٹس ڈیفالٹ پر لائیں</span>
          </button>
        )}
      </div>

      {/* Sub-section A: Arrow Navigation Direction */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-bold text-xs text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#2ca4ab]" />
              <span>تیر کی سمت کا رخ (Arrow Navigation Orientation)</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              کی بورڈ پر بائیں (←) اور دائیں (→) تیر کے ذریعے آیات آگے یا پیچھے کرنے کا اصول
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* RTL Quranic Reading Mode */}
          <div
            onClick={() => onChangeNavArrowMode('rtl')}
            className={`p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
              navArrowMode === 'rtl'
                ? 'border-[#2ca4ab] bg-[#2ca4ab]/10 dark:bg-cyan-950/20 shadow-xs'
                : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>قرآنی سمت (RTL Reading Flow)</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-cyan-100 dark:bg-cyan-900/60 text-[#0e7490] dark:text-[#2ca4ab] font-bold">
                  تجویز کردہ
                </span>
              </span>
              {navArrowMode === 'rtl' && <Check className="w-4 h-4 text-[#2ca4ab] shrink-0" />}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              عربی رسم الخط دائیں سے بائیں پڑھا جاتا ہے؛ لہٰذا آگے بڑھنے کے لیے بائیں طرف (←) اور پیچھے لوٹنے کے لیے دائیں طرف (→) ہوگا۔
            </p>
            <div className="flex flex-wrap items-center gap-1.5 pt-1 font-mono text-[10px]" dir="ltr">
              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-bold text-slate-800 dark:text-slate-200">
                ← Next Ayah
              </span>
              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-bold text-slate-800 dark:text-slate-200">
                → Prev Ayah
              </span>
              <span className="text-slate-400">|</span>
              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-bold text-[#0e7490] dark:text-[#2ca4ab]">
                Shift+← Next Surah
              </span>
              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-bold text-[#0e7490] dark:text-[#2ca4ab]">
                Shift+→ Prev Surah
              </span>
            </div>
          </div>

          {/* LTR Media Standard Mode */}
          <div
            onClick={() => onChangeNavArrowMode('ltr')}
            className={`p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
              navArrowMode === 'ltr'
                ? 'border-[#2ca4ab] bg-[#2ca4ab]/10 dark:bg-cyan-950/20 shadow-xs'
                : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white">
                معیاری سمت (LTR Media Flow)
              </span>
              {navArrowMode === 'ltr' && <Check className="w-4 h-4 text-[#2ca4ab] shrink-0" />}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              عمومی میڈیا پلیئرز کے مطابق؛ دائیں تیر (→) اگلی آیت (Next) اور بائیں تیر (←) پچھلی آیت (Prev) پر لے جائے گا۔
            </p>
            <div className="flex flex-wrap items-center gap-1.5 pt-1 font-mono text-[10px]" dir="ltr">
              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-bold text-slate-800 dark:text-slate-200">
                ← Prev Ayah
              </span>
              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-bold text-slate-800 dark:text-slate-200">
                → Next Ayah
              </span>
              <span className="text-slate-400">|</span>
              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-bold text-[#0e7490] dark:text-[#2ca4ab]">
                Shift+← Prev Surah
              </span>
              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-bold text-[#0e7490] dark:text-[#2ca4ab]">
                Shift+→ Next Surah
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-section B: Shortcut Key Editor */}
      <div className="space-y-3 pt-3 border-t border-slate-200/60 dark:border-slate-800/60">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-bold text-xs text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Edit3 className="w-3.5 h-3.5 text-[#2ca4ab]" />
              <span>شارٹ کٹس میں ترمیم و تخصیص (Custom Shortcuts)</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              کسی بھی کی کو اپنی سہولت کے مطابق تبدیل کرنے کے لیے &apos;تبدیل کریں&apos; دبائیں اور مطلوبہ بٹن پریس کریں۔
            </p>
          </div>
        </div>

        <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
          {SHORTCUT_DEFINITIONS.map((def) => {
            const effectiveKey = getEffectiveShortcut(def.id, customShortcuts, navArrowMode);
            const isCustomized = Boolean(customShortcuts[def.id]);
            const isRecording = recordingShortcutId === def.id;

            return (
              <div
                key={def.id}
                className={`flex items-center justify-between p-2.5 rounded-xl border text-xs transition-all ${
                  isRecording
                    ? 'border-amber-500 bg-amber-500/10 ring-2 ring-amber-500/30'
                    : 'border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">{def.nameUrdu}</span>
                    <span className="text-[10px] text-slate-400 font-mono">({def.nameEn})</span>
                    {isCustomized && (
                      <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-cyan-100 dark:bg-cyan-950/80 text-[#0e7490] dark:text-[#2ca4ab] font-bold">
                        تخصیص شدہ
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{def.descriptionUrdu}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isRecording ? (
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-1 bg-amber-500 text-slate-950 rounded-lg text-xs font-bold animate-pulse">
                        کوئی بھی کی دبائیں...
                      </span>
                      <button
                        onClick={() => onSetRecordingShortcutId(null)}
                        className="px-2 py-1 text-[11px] rounded-lg border border-slate-300 dark:border-slate-600 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        منسوخ (Esc)
                      </button>
                    </div>
                  ) : (
                    <>
                      <kbd className="px-2 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg font-mono text-[11px] font-bold shadow-xs" dir="ltr">
                        {formatKeyForDisplay(effectiveKey)}
                      </kbd>
                      <button
                        onClick={() => onSetRecordingShortcutId(def.id)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#2ca4ab] hover:text-[#2ca4ab] text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        تبدیل کریں
                      </button>
                      {isCustomized && (
                        <button
                          onClick={() => onUpdateShortcut(def.id, '')}
                          title="ڈیفالٹ پر بحال کریں"
                          className="p-1 text-slate-400 hover:text-amber-500 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
