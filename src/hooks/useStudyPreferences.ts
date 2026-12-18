import { useState, useEffect, useCallback } from 'react';
import {
  AppMode,
  ScriptMode,
  ReadingTheme,
  TafsirLayoutMode,
  OverallReadingMode,
  WbwLanguage,
  DEFAULT_TAFSIR_ORDER
} from '../types/quran';
import { NavArrowMode, CustomShortcutsMap } from '../types/shortcuts';
import {
  getStoredNavArrowMode,
  setStoredNavArrowMode,
  getStoredCustomShortcuts,
  setStoredCustomShortcuts
} from '../utils/shortcutsHelper';

function buildTafasirToggleMap(value: boolean): Record<string, boolean> {
  return Object.fromEntries(DEFAULT_TAFSIR_ORDER.map(slug => [slug, value]));
}

function parseInitialMode(): AppMode {
  const saved = localStorage.getItem('qs_active_mode');
  if (saved === 'mushaf' || saved === 'quran') return 'quran';
  if (saved === 'translation') return 'translation';
  if (saved === 'morphology' || saved === 'sarf') {
    localStorage.setItem('qs_active_mode', 'tafsir');
    return 'tafsir';
  }
  if (saved === 'tafsir' || saved === 'tafseer') {
    if (saved === 'tafseer') localStorage.setItem('qs_active_mode', 'tafsir');
    return 'tafsir';
  }
  return 'quran';
}

function parseInitialWbwLanguage(): WbwLanguage {
  const saved = localStorage.getItem('qs_wbw_lang');
  if (saved === 'ur' || saved === 'ur2') {
    if (saved === 'ur2') localStorage.setItem('qs_wbw_lang', 'ur');
    return 'ur';
  }
  if (saved === 'en' || saved === 'en2') {
    if (saved === 'en2') localStorage.setItem('qs_wbw_lang', 'en');
    return 'en';
  }
  return 'both';
}

function parseInitialTheme(): ReadingTheme {
  const saved = localStorage.getItem('qs_theme_mode');
  if (saved === 'light' || saved === 'sepia' || saved === 'dark' || saved === 'oled') {
    return saved as ReadingTheme;
  }
  return localStorage.getItem('qs_dark_mode') === 'true' ? 'dark' : 'light';
}

function parseInitialTafsirOrder(): string[] {
  try {
    const saved = localStorage.getItem('qs_tafsir_order');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.includes('saadi') ? parsed : [...parsed, 'saadi'];
      }
    }
  } catch {
    // Fall back to default order when stored JSON is malformed
  }
  return DEFAULT_TAFSIR_ORDER;
}

function parseInitialVisibleTafasir(): Record<string, boolean> {
  try {
    const saved = localStorage.getItem('qs_tafsir_visibility');
    if (saved) {
      const parsed = JSON.parse(saved);
      return { saadi: true, ...parsed };
    }
  } catch {
    // Fall back to all-visible map when stored JSON is malformed
  }
  return buildTafasirToggleMap(true);
}

/**
 * Manages persisted study preferences, theme/COLRv1 HTML class synchronization,
 * font sizing, translation/WBW settings, tafsir layout, and custom keyboard shortcuts.
 */
export function useStudyPreferences() {
  const [currentSurahId, setCurrentSurahId] = useState<number>(
    () => Number(localStorage.getItem('qs_surah_id')) || 1
  );
  const [currentAyahNumber, setCurrentAyahNumber] = useState<number>(
    () => Number(localStorage.getItem('qs_ayah_number')) || 1
  );
  const [activeMode, setActiveMode] = useState<AppMode>(parseInitialMode);
  // Strictly QCF V2 ('madani') everywhere
  const [scriptMode] = useState<ScriptMode>('madani');
  const [showTajweed, setShowTajweed] = useState<boolean>(
    () => localStorage.getItem('qs_show_tajweed') === 'true'
  );
  const [showWordByWord, setShowWordByWord] = useState<boolean>(
    () => localStorage.getItem('qs_show_wbw') === 'true'
  );
  const [selectedTranslationAuthor, setSelectedTranslationAuthor] = useState<string>(
    () => localStorage.getItem('qs_translation_author') || 'taqi_usmani'
  );
  const [secondaryTranslationAuthor, setSecondaryTranslationAuthor] = useState<string | null>(
    () => localStorage.getItem('qs_secondary_translation_author') || null
  );
  const [wbwLanguage, setWbwLanguage] = useState<WbwLanguage>(parseInitialWbwLanguage);
  const [themeMode, setThemeMode] = useState<ReadingTheme>(parseInitialTheme);
  const [tafsirLayoutMode, setTafsirLayoutMode] = useState<TafsirLayoutMode>(() =>
    localStorage.getItem('qs_tafsir_layout') === 'focus' ? 'focus' : 'stacked'
  );
  const [overallReadingMode, setOverallReadingMode] = useState<OverallReadingMode>('standard');
  const [horizontalPadding, setHorizontalPadding] = useState<number>(() => {
    const saved = localStorage.getItem('qs_horizontal_padding');
    if (saved !== null && !isNaN(Number(saved))) {
      return Math.min(24, Math.max(1, Number(saved)));
    }
    return 8;
  });
  const [navArrowMode, setNavArrowMode] = useState<NavArrowMode>(getStoredNavArrowMode);
  const [customShortcuts, setCustomShortcuts] = useState<CustomShortcutsMap>(getStoredCustomShortcuts);
  const [fontSize, setFontSizeState] = useState<number>(
    () => Number(localStorage.getItem('qs_font_size')) || 18
  );
  const [isZenMode, setIsZenMode] = useState<boolean>(false);
  const [tafsirOrder, setTafsirOrder] = useState<string[]>(parseInitialTafsirOrder);
  const [visibleTafasir, setVisibleTafasir] = useState<Record<string, boolean>>(parseInitialVisibleTafasir);
  const [expandedTafasir, setExpandedTafasir] = useState<Record<string, boolean>>(
    () => buildTafasirToggleMap(true)
  );

  // Sync reading atmosphere theme (light, sepia, dark, oled) for Tailwind and COLRv1 @font-palette-values
  useEffect(() => {
    const html = document.documentElement;
    html.classList.remove('dark', 'theme-sepia', 'theme-oled');
    if (themeMode === 'dark') {
      html.classList.add('dark');
    } else if (themeMode === 'oled') {
      html.classList.add('dark', 'theme-oled');
    } else if (themeMode === 'sepia') {
      html.classList.add('theme-sepia');
    }
    localStorage.setItem('qs_theme_mode', themeMode);
    localStorage.setItem('qs_dark_mode', String(themeMode === 'dark' || themeMode === 'oled'));
  }, [themeMode]);

  useEffect(() => {
    localStorage.setItem('qs_tafsir_layout', tafsirLayoutMode);
  }, [tafsirLayoutMode]);

  useEffect(() => {
    localStorage.setItem('qs_reading_mode', overallReadingMode);
  }, [overallReadingMode]);

  useEffect(() => {
    localStorage.setItem('qs_horizontal_padding', String(horizontalPadding));
  }, [horizontalPadding]);

  useEffect(() => {
    localStorage.setItem('qs_surah_id', String(currentSurahId));
    localStorage.setItem('qs_ayah_number', String(currentAyahNumber));
    localStorage.setItem('qs_active_mode', activeMode);
    localStorage.setItem('qs_script_mode', 'madani');
    localStorage.setItem('qs_show_tajweed', String(showTajweed));
    localStorage.setItem('qs_show_wbw', String(showWordByWord));
    localStorage.setItem('qs_font_size', String(fontSize));
  }, [currentSurahId, currentAyahNumber, activeMode, showTajweed, showWordByWord, fontSize]);

  const isMushafMode = activeMode === 'quran' || activeMode === 'mushaf';

  // In Mushaf mode, ensure verse 0 (Surah intro) is never selected
  useEffect(() => {
    if (isMushafMode && currentAyahNumber === 0) {
      setCurrentAyahNumber(1);
    }
  }, [isMushafMode, currentAyahNumber]);

  const setFontSize = useCallback((size: number) => {
    setFontSizeState(size);
    localStorage.setItem('qs_font_size', String(size));
  }, []);

  const handleSelectTranslationAuthor = useCallback((authorId: string) => {
    setSelectedTranslationAuthor(authorId);
    localStorage.setItem('qs_translation_author', authorId);
  }, []);

  const handleSelectSecondaryTranslationAuthor = useCallback((authorId: string | null) => {
    setSecondaryTranslationAuthor(authorId);
    if (authorId) {
      localStorage.setItem('qs_secondary_translation_author', authorId);
    } else {
      localStorage.removeItem('qs_secondary_translation_author');
    }
  }, []);

  const handleSelectWbwLanguage = useCallback((lang: WbwLanguage) => {
    setWbwLanguage(lang);
    localStorage.setItem('qs_wbw_lang', lang);
  }, []);

  const handleChangeNavArrowMode = useCallback((mode: NavArrowMode) => {
    setNavArrowMode(mode);
    setStoredNavArrowMode(mode);
  }, []);

  const handleUpdateShortcut = useCallback((id: string, key: string) => {
    setCustomShortcuts(prev => {
      const next = { ...prev };
      if (!key) {
        delete next[id];
      } else {
        next[id] = key;
      }
      setStoredCustomShortcuts(next);
      return next;
    });
  }, []);

  const handleResetShortcuts = useCallback(() => {
    setCustomShortcuts({});
    setStoredCustomShortcuts({});
  }, []);

  const handleChangeTafsirOrder = useCallback((newOrder: string[]) => {
    setTafsirOrder(newOrder);
    localStorage.setItem('qs_tafsir_order', JSON.stringify(newOrder));
  }, []);

  const handleToggleTafsirVisibility = useCallback((slug: string) => {
    setVisibleTafasir(prev => {
      const updated = { ...prev, [slug]: !prev[slug] };
      localStorage.setItem('qs_tafsir_visibility', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const handleResetTafsirDefaults = useCallback(() => {
    setTafsirOrder(DEFAULT_TAFSIR_ORDER);
    localStorage.setItem('qs_tafsir_order', JSON.stringify(DEFAULT_TAFSIR_ORDER));
    const allVisible = buildTafasirToggleMap(true);
    setVisibleTafasir(allVisible);
    localStorage.setItem('qs_tafsir_visibility', JSON.stringify(allVisible));
  }, []);

  const handleToggleTafsir = useCallback((slug: string) => {
    setExpandedTafasir(prev => ({ ...prev, [slug]: !prev[slug] }));
  }, []);

  const handleExpandAllTafasir = useCallback(() => {
    setExpandedTafasir(buildTafasirToggleMap(true));
  }, []);

  const handleCollapseAllTafasir = useCallback(() => {
    setExpandedTafasir(buildTafasirToggleMap(false));
  }, []);

  return {
    currentSurahId,
    setCurrentSurahId,
    currentAyahNumber,
    setCurrentAyahNumber,
    activeMode,
    setActiveMode,
    scriptMode,
    isMushafMode,
    showTajweed,
    setShowTajweed,
    showWordByWord,
    setShowWordByWord,
    selectedTranslationAuthor,
    handleSelectTranslationAuthor,
    secondaryTranslationAuthor,
    handleSelectSecondaryTranslationAuthor,
    wbwLanguage,
    handleSelectWbwLanguage,
    themeMode,
    setThemeMode,
    tafsirLayoutMode,
    setTafsirLayoutMode,
    overallReadingMode,
    setOverallReadingMode,
    horizontalPadding,
    setHorizontalPadding,
    navArrowMode,
    handleChangeNavArrowMode,
    customShortcuts,
    handleUpdateShortcut,
    handleResetShortcuts,
    fontSize,
    setFontSize,
    isZenMode,
    setIsZenMode,
    tafsirOrder,
    handleChangeTafsirOrder,
    visibleTafasir,
    handleToggleTafsirVisibility,
    handleResetTafsirDefaults,
    expandedTafasir,
    handleToggleTafsir,
    handleExpandAllTafasir,
    handleCollapseAllTafasir
  };
}

export type StudyPreferencesState = ReturnType<typeof useStudyPreferences>;
