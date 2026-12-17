import React, { useEffect } from 'react';
import { AppMode } from '../types/quran';
import { CustomShortcutsMap, NavArrowMode } from '../types/shortcuts';
import { getEffectiveShortcut, eventMatchesShortcut } from '../utils/shortcutsHelper';

interface UseKeyboardNavigationOptions {
  customShortcuts: CustomShortcutsMap;
  navArrowMode: NavArrowMode;
  currentAyahNumber: number;
  setCurrentAyahNumber: React.Dispatch<React.SetStateAction<number>>;
  onNextAyah: () => void;
  onPrevAyah: () => void;
  onNextSurah: () => void;
  onPrevSurah: () => void;
  onStepPage: (delta: number) => void;
  onToggleBookmark: () => void;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  setIsZenMode: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveMode: React.Dispatch<React.SetStateAction<AppMode>>;
  setShowSearchModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowLexicalSearch: React.Dispatch<React.SetStateAction<boolean>>;
  setLexicalSearchInitialQuery: React.Dispatch<React.SetStateAction<string>>;
  setShowNoteDrawer: React.Dispatch<React.SetStateAction<boolean>>;
  setShowShortcutsModal: React.Dispatch<React.SetStateAction<boolean>>;
}

/**
 * Registers global keyboard shortcuts and RTL/LTR-aware ayah, surah, and Mushaf page navigation.
 */
export function useKeyboardNavigation({
  customShortcuts,
  navArrowMode,
  currentAyahNumber,
  setCurrentAyahNumber,
  onNextAyah,
  onPrevAyah,
  onNextSurah,
  onPrevSurah,
  onStepPage,
  onToggleBookmark,
  setIsPlaying,
  setIsZenMode,
  setActiveMode,
  setShowSearchModal,
  setShowLexicalSearch,
  setLexicalSearchInitialQuery,
  setShowNoteDrawer,
  setShowShortcutsModal
}: UseKeyboardNavigationOptions) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      const nextSurahKey = getEffectiveShortcut('nav_next_surah', customShortcuts, navArrowMode);
      if (
        eventMatchesShortcut(e, nextSurahKey) ||
        (!customShortcuts['nav_next_surah'] && (navArrowMode === 'rtl' ? e.key === '{' : e.key === '}'))
      ) {
        e.preventDefault();
        onNextSurah();
        return;
      }

      const prevSurahKey = getEffectiveShortcut('nav_prev_surah', customShortcuts, navArrowMode);
      if (
        eventMatchesShortcut(e, prevSurahKey) ||
        (!customShortcuts['nav_prev_surah'] && (navArrowMode === 'rtl' ? e.key === '}' : e.key === '{'))
      ) {
        e.preventDefault();
        onPrevSurah();
        return;
      }

      const nextKey = getEffectiveShortcut('nav_next_ayah', customShortcuts, navArrowMode);
      if (
        eventMatchesShortcut(e, nextKey) ||
        (!customShortcuts['nav_next_ayah'] &&
          (navArrowMode === 'rtl'
            ? e.key.toLowerCase() === 'j'
            : e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'l'))
      ) {
        onNextAyah();
        return;
      }

      const prevKey = getEffectiveShortcut('nav_prev_ayah', customShortcuts, navArrowMode);
      if (
        eventMatchesShortcut(e, prevKey) ||
        (!customShortcuts['nav_prev_ayah'] &&
          (navArrowMode === 'rtl'
            ? e.key.toLowerCase() === 'k'
            : e.key.toLowerCase() === 'j' || e.key.toLowerCase() === 'h'))
      ) {
        onPrevAyah();
        return;
      }

      const lexicalSearchKey = getEffectiveShortcut('search_lexical', customShortcuts, navArrowMode);
      if (
        eventMatchesShortcut(e, lexicalSearchKey) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f')
      ) {
        e.preventDefault();
        setShowSearchModal(false);
        setLexicalSearchInitialQuery('');
        setShowLexicalSearch(prev => !prev);
        return;
      }

      const searchKey = getEffectiveShortcut('search_omnibar', customShortcuts, navArrowMode);
      if (
        eventMatchesShortcut(e, searchKey) ||
        ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k')
      ) {
        e.preventDefault();
        setShowLexicalSearch(false);
        setShowSearchModal(prev => !prev);
        return;
      }

      const audioKey = getEffectiveShortcut('audio_play_pause', customShortcuts, navArrowMode);
      if (eventMatchesShortcut(e, audioKey)) {
        e.preventDefault();
        if (currentAyahNumber === 0) {
          setCurrentAyahNumber(1);
          setIsPlaying(true);
        } else {
          setIsPlaying(prev => !prev);
        }
        return;
      }

      const nextPageKey = getEffectiveShortcut('nav_next_page', customShortcuts, navArrowMode);
      if (eventMatchesShortcut(e, nextPageKey) || e.key === ']') {
        onStepPage(1);
        return;
      }

      const prevPageKey = getEffectiveShortcut('nav_prev_page', customShortcuts, navArrowMode);
      if (eventMatchesShortcut(e, prevPageKey) || e.key === '[') {
        onStepPage(-1);
        return;
      }

      const bookmarkKey = getEffectiveShortcut('study_bookmark', customShortcuts, navArrowMode);
      if (eventMatchesShortcut(e, bookmarkKey)) {
        e.preventDefault();
        onToggleBookmark();
        return;
      }

      const noteKey = getEffectiveShortcut('study_note', customShortcuts, navArrowMode);
      if (eventMatchesShortcut(e, noteKey)) {
        e.preventDefault();
        setShowNoteDrawer(prev => !prev);
        return;
      }

      const zenKey = getEffectiveShortcut('view_zen', customShortcuts, navArrowMode);
      if (eventMatchesShortcut(e, zenKey)) {
        e.preventDefault();
        setIsZenMode(prev => !prev);
        return;
      }

      const helpKey = getEffectiveShortcut('help_shortcuts', customShortcuts, navArrowMode);
      if (eventMatchesShortcut(e, helpKey)) {
        e.preventDefault();
        setShowShortcutsModal(prev => !prev);
        return;
      }

      const modeMap: [string, AppMode][] = [
        ['mode_mushaf', 'quran'],
        ['mode_translation', 'translation'],
        ['mode_sarf', 'sarf'],
        ['mode_tafsir', 'tafseer']
      ];
      for (const [shortcutId, targetMode] of modeMap) {
        if (eventMatchesShortcut(e, getEffectiveShortcut(shortcutId, customShortcuts, navArrowMode))) {
          e.preventDefault();
          setActiveMode(targetMode);
          return;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    customShortcuts,
    navArrowMode,
    currentAyahNumber,
    setCurrentAyahNumber,
    onNextAyah,
    onPrevAyah,
    onNextSurah,
    onPrevSurah,
    onStepPage,
    onToggleBookmark,
    setIsPlaying,
    setIsZenMode,
    setActiveMode,
    setShowSearchModal,
    setShowLexicalSearch,
    setLexicalSearchInitialQuery,
    setShowNoteDrawer,
    setShowShortcutsModal
  ]);
}
