import { useState, useCallback } from 'react';
import { Ayah } from '../types/quran';
import { SidebarTab } from '../components/Header';

/**
 * Coordinates workspace audio playback state and visibility of drawers and modals.
 */
export function useStudyDialogs() {
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activePlayingAyah, setActivePlayingAyah] = useState<number | null>(null);
  const [activePlayingWordIndex, setActivePlayingWordIndex] = useState<number | null>(null);

  const [showSidebar, setShowSidebar] = useState<boolean>(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('about');
  const [showTafsirSettingsModal, setShowTafsirSettingsModal] = useState<boolean>(false);
  const [quickPeekAyah, setQuickPeekAyah] = useState<Ayah | null>(null);
  const [selectedRoot, setSelectedRoot] = useState<string | null>(null);
  const [showTajweedLegend, setShowTajweedLegend] = useState<boolean>(false);
  const [showAttributions, setShowAttributions] = useState<boolean>(false);
  const [showSearchModal, setShowSearchModal] = useState<boolean>(false);
  const [showLexicalSearch, setShowLexicalSearch] = useState<boolean>(false);
  const [lexicalSearchInitialQuery, setLexicalSearchInitialQuery] = useState<string>('');
  const [showStudySuiteModal, setShowStudySuiteModal] = useState<boolean>(false);
  const [showNoteDrawer, setShowNoteDrawer] = useState<boolean>(false);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState<boolean>(false);

  const stopAudio = useCallback(() => setIsPlaying(false), []);
  const startAudio = useCallback(() => setIsPlaying(true), []);

  const openSidebar = useCallback((tab?: SidebarTab) => {
    if (tab) setSidebarTab(tab);
    setShowSidebar(true);
  }, []);

  const openLexicalSearch = useCallback((initialQuery?: string) => {
    setLexicalSearchInitialQuery(initialQuery || '');
    setShowLexicalSearch(true);
  }, []);

  return {
    isPlaying,
    setIsPlaying,
    activePlayingAyah,
    setActivePlayingAyah,
    activePlayingWordIndex,
    setActivePlayingWordIndex,
    stopAudio,
    startAudio,
    showSidebar,
    setShowSidebar,
    sidebarTab,
    setSidebarTab,
    openSidebar,
    showTafsirSettingsModal,
    setShowTafsirSettingsModal,
    quickPeekAyah,
    setQuickPeekAyah,
    selectedRoot,
    setSelectedRoot,
    showTajweedLegend,
    setShowTajweedLegend,
    showAttributions,
    setShowAttributions,
    showSearchModal,
    setShowSearchModal,
    showLexicalSearch,
    setShowLexicalSearch,
    lexicalSearchInitialQuery,
    setLexicalSearchInitialQuery,
    openLexicalSearch,
    showStudySuiteModal,
    setShowStudySuiteModal,
    showNoteDrawer,
    setShowNoteDrawer,
    showExportModal,
    setShowExportModal,
    showShortcutsModal,
    setShowShortcutsModal
  };
}

export type StudyDialogsState = ReturnType<typeof useStudyDialogs>;
