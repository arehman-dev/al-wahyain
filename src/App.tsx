import React, { useCallback } from 'react';
import { Header } from './components/Header';
import { SubHeaderToolbar } from './components/SubHeaderToolbar';
import { BottomDock } from './components/BottomDock';
import { ZenModeHUD } from './components/ZenModeHUD';
import { AppStudyViews } from './components/app/AppStudyViews';
import { AppModalsHost } from './components/app/AppModalsHost';
import { useStudyPreferences } from './hooks/useStudyPreferences';
import { useQuranData } from './hooks/useQuranData';
import { useStudyAnnotations } from './hooks/useStudyAnnotations';
import { useStudyDialogs } from './hooks/useStudyDialogs';
import { useKeyboardNavigation } from './hooks/useKeyboardNavigation';
import { Ayah, AppMode } from './types/quran';

export const App: React.FC = () => {
  const prefs = useStudyPreferences();
  const dialogs = useStudyDialogs();

  const { setCurrentAyahNumber, setActiveMode } = prefs;
  const { setActivePlayingAyah, setIsPlaying } = dialogs;

  const quran = useQuranData({
    currentSurahId: prefs.currentSurahId,
    setCurrentSurahId: prefs.setCurrentSurahId,
    currentAyahNumber: prefs.currentAyahNumber,
    setCurrentAyahNumber: prefs.setCurrentAyahNumber,
    isQuranOrSarf: prefs.isQuranOrSarf,
    onStopAudio: dialogs.stopAudio
  });

  const annotations = useStudyAnnotations({
    currentSurahId: prefs.currentSurahId,
    currentAyahNumber: prefs.currentAyahNumber,
    currentAyah: quran.currentAyah
  });

  useKeyboardNavigation({
    customShortcuts: prefs.customShortcuts,
    navArrowMode: prefs.navArrowMode,
    currentAyahNumber: prefs.currentAyahNumber,
    setCurrentAyahNumber: prefs.setCurrentAyahNumber,
    onNextAyah: quran.handleNextAyah,
    onPrevAyah: quran.handlePrevAyah,
    onNextSurah: quran.handleNextSurah,
    onPrevSurah: quran.handlePrevSurah,
    onStepPage: quran.handleStepPage,
    onToggleBookmark: annotations.handleToggleBookmark,
    setIsPlaying: dialogs.setIsPlaying,
    setIsZenMode: prefs.setIsZenMode,
    setActiveMode: prefs.setActiveMode,
    setShowSearchModal: dialogs.setShowSearchModal,
    setShowLexicalSearch: dialogs.setShowLexicalSearch,
    setLexicalSearchInitialQuery: dialogs.setLexicalSearchInitialQuery,
    setShowNoteDrawer: dialogs.setShowNoteDrawer,
    setShowShortcutsModal: dialogs.setShowShortcutsModal
  });

  const handlePlayAyah = useCallback(
    (ayah: Ayah) => {
      setCurrentAyahNumber(ayah.ayah_number);
      setActivePlayingAyah(ayah.ayah_number);
      setIsPlaying(true);
    },
    [setCurrentAyahNumber, setActivePlayingAyah, setIsPlaying]
  );

  const handleOpenAyahInMode = useCallback(
    (ayahNumber: number, mode: AppMode) => {
      setCurrentAyahNumber(ayahNumber);
      setActiveMode(mode);
    },
    [setCurrentAyahNumber, setActiveMode]
  );

  return (
    <div className="min-h-screen bg-slate-100/80 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors selection:bg-[#2ca4ab]/25 selection:text-cyan-950 dark:selection:bg-[#2ca4ab]/35 dark:selection:text-cyan-100 font-app">
      {!prefs.isZenMode && (
        <Header
          activeMode={prefs.activeMode}
          onChangeMode={prefs.setActiveMode}
          onOpenSidebar={dialogs.openSidebar}
          onOpenSearch={() => dialogs.setShowSearchModal(true)}
          onOpenLexicalSearch={() => dialogs.openLexicalSearch('')}
          onOpenStudySuite={() => dialogs.setShowStudySuiteModal(true)}
          onOpenShortcuts={() => dialogs.setShowShortcutsModal(true)}
          isZenMode={prefs.isZenMode}
          onToggleZenMode={() => prefs.setIsZenMode(prev => !prev)}
          bookmarksCount={annotations.bookmarks.length}
          themeMode={prefs.themeMode}
          onChangeThemeMode={prefs.setThemeMode}
        />
      )}

      {!prefs.isZenMode && (
        <SubHeaderToolbar
          surahs={quran.surahs}
          currentSurahId={prefs.currentSurahId}
          currentAyahNumber={prefs.currentAyahNumber}
          onSelectSurah={quran.handleSelectSurah}
          onSelectAyah={quran.handleSelectAyah}
          onPrevSurah={quran.handlePrevSurah}
          onNextSurah={quran.handleNextSurah}
          onPrevAyah={quran.handlePrevAyah}
          onNextAyah={quran.handleNextAyah}
          activeMode={prefs.activeMode}
          navArrowMode={prefs.navArrowMode}
          isBookmarked={annotations.isCurrentAyahBookmarked}
          onToggleBookmark={annotations.handleToggleBookmark}
          hasNote={annotations.hasCurrentAyahNote}
          onOpenNoteDrawer={() => dialogs.setShowNoteDrawer(true)}
          activePage={quran.activeMushafPage}
          onPrevPage={() => quran.handleStepPage(-1)}
          onNextPage={() => quran.handleStepPage(1)}
          onPageSelect={quran.handleSelectPage}
          showTajweed={prefs.showTajweed}
          onToggleTajweed={() => prefs.setShowTajweed(prev => !prev)}
          onOpenTajweedLegend={() => dialogs.setShowTajweedLegend(true)}
          showWordByWord={prefs.showWordByWord}
          onToggleWordByWord={() => prefs.setShowWordByWord(prev => !prev)}
          selectedTranslationAuthor={prefs.selectedTranslationAuthor}
          onSelectTranslationAuthor={prefs.handleSelectTranslationAuthor}
          secondaryTranslationAuthor={prefs.secondaryTranslationAuthor}
          onSelectSecondaryTranslationAuthor={prefs.handleSelectSecondaryTranslationAuthor}
          wbwLanguage={prefs.wbwLanguage}
          onSelectWbwLanguage={prefs.handleSelectWbwLanguage}
          onOpenTafsirSettings={() => dialogs.setShowTafsirSettingsModal(true)}
          fontSize={prefs.fontSize}
          onFontSizeChange={prefs.setFontSize}
          tafsirLayoutMode={prefs.tafsirLayoutMode}
          onSelectTafsirLayoutMode={prefs.setTafsirLayoutMode}
          onExpandAllTafasir={prefs.handleExpandAllTafasir}
          onCollapseAllTafasir={prefs.handleCollapseAllTafasir}
        />
      )}

      {prefs.isZenMode && (
        <ZenModeHUD
          currentSurah={quran.currentSurah}
          currentAyah={quran.currentAyah}
          activePage={quran.activeMushafPage}
          isPlaying={dialogs.isPlaying}
          onPlay={dialogs.startAudio}
          onPause={dialogs.stopAudio}
          onPrevAyah={quran.handlePrevAyah}
          onNextAyah={quran.handleNextAyah}
          navArrowMode={prefs.navArrowMode}
          themeMode={prefs.themeMode}
          onChangeThemeMode={prefs.setThemeMode}
          readingMode={prefs.overallReadingMode}
          onChangeReadingMode={prefs.setOverallReadingMode}
          fontSize={prefs.fontSize}
          onFontSizeChange={prefs.setFontSize}
          onExitZenMode={() => prefs.setIsZenMode(false)}
        />
      )}

      <AppStudyViews
        prefs={prefs}
        quran={quran}
        annotations={annotations}
        dialogs={dialogs}
        onPlayAyah={handlePlayAyah}
        onOpenAyahInMode={handleOpenAyahInMode}
      />

      {!prefs.isZenMode && (
        <BottomDock
          currentSurah={quran.currentSurah}
          currentAyah={quran.currentAyah}
          isPlaying={dialogs.isPlaying}
          onPlay={dialogs.startAudio}
          onPause={dialogs.stopAudio}
          onNextAyah={quran.handleNextAyah}
          onPrevAyah={quran.handlePrevAyah}
          navArrowMode={prefs.navArrowMode}
          onWordTimeUpdate={dialogs.setActivePlayingWordIndex}
          onOpenExportModal={() => dialogs.setShowExportModal(true)}
          onOpenSearch={() => dialogs.setShowSearchModal(true)}
          isZenMode={prefs.isZenMode}
          onToggleZenMode={() => prefs.setIsZenMode(prev => !prev)}
          horizontalPadding={prefs.horizontalPadding}
          onChangeHorizontalPadding={prefs.setHorizontalPadding}
        />
      )}

      <AppModalsHost
        prefs={prefs}
        quran={quran}
        annotations={annotations}
        dialogs={dialogs}
        onOpenAyahInMode={handleOpenAyahInMode}
      />
    </div>
  );
};
