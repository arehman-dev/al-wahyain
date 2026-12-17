import React, { lazy, Suspense } from 'react';
import { AppMode } from '../../types/quran';
import { StudyPreferencesState } from '../../hooks/useStudyPreferences';
import { QuranDataState } from '../../hooks/useQuranData';
import { StudyAnnotationsState } from '../../hooks/useStudyAnnotations';
import { StudyDialogsState } from '../../hooks/useStudyDialogs';
import { SidebarDrawer } from '../SidebarDrawer';
import { QuickPeekDrawer } from '../QuickPeekDrawer';
import { NoteEditorDrawer } from '../NoteEditorDrawer';

// Lazy-loaded secondary study modals for optimized initial payload
const TafsirSettingsModal = lazy(() =>
  import('../TafsirSettingsModal').then(m => ({ default: m.TafsirSettingsModal }))
);
const RootExplorerModal = lazy(() =>
  import('../RootExplorerModal').then(m => ({ default: m.RootExplorerModal }))
);
const TajweedLegendModal = lazy(() =>
  import('../TajweedLegendModal').then(m => ({ default: m.TajweedLegendModal }))
);
const SourcesAttributionModal = lazy(() =>
  import('../SourcesAttributionModal').then(m => ({ default: m.SourcesAttributionModal }))
);
const StudySuiteModal = lazy(() =>
  import('../StudySuiteModal').then(m => ({ default: m.StudySuiteModal }))
);
const ExportShareModal = lazy(() =>
  import('../ExportShareModal').then(m => ({ default: m.ExportShareModal }))
);
const OmnibarModal = lazy(() =>
  import('../OmnibarModal').then(m => ({ default: m.OmnibarModal }))
);
const SearchModal = lazy(() =>
  import('../SearchModal').then(m => ({ default: m.SearchModal }))
);
const KeyboardShortcutsModal = lazy(() =>
  import('../KeyboardShortcutsModal').then(m => ({ default: m.KeyboardShortcutsModal }))
);

export interface AppModalsHostProps {
  prefs: StudyPreferencesState;
  quran: QuranDataState;
  annotations: StudyAnnotationsState;
  dialogs: StudyDialogsState;
  onOpenAyahInMode: (ayahNumber: number, mode: AppMode) => void;
}

/**
 * Coordinates the slide-out drawers and lazy-loaded secondary study modals.
 */
export const AppModalsHost: React.FC<AppModalsHostProps> = ({
  prefs,
  quran,
  annotations,
  dialogs,
  onOpenAyahInMode
}) => {
  return (
    <>
      <SidebarDrawer
        isOpen={dialogs.showSidebar}
        onClose={() => dialogs.setShowSidebar(false)}
        activeTab={dialogs.sidebarTab}
        onSelectTab={dialogs.setSidebarTab}
        themeMode={prefs.themeMode}
        onChangeThemeMode={prefs.setThemeMode}
        navArrowMode={prefs.navArrowMode}
        onChangeNavArrowMode={prefs.handleChangeNavArrowMode}
        customShortcuts={prefs.customShortcuts}
        onUpdateShortcut={prefs.handleUpdateShortcut}
        onResetShortcuts={prefs.handleResetShortcuts}
        showTajweed={prefs.showTajweed}
        onToggleTajweed={() => prefs.setShowTajweed(prev => !prev)}
        onOpenTajweedLegend={() => dialogs.setShowTajweedLegend(true)}
        showWordByWord={prefs.showWordByWord}
        onToggleWordByWord={() => prefs.setShowWordByWord(prev => !prev)}
        fontSize={prefs.fontSize}
        onFontSizeChange={prefs.setFontSize}
        horizontalPadding={prefs.horizontalPadding}
        onChangeHorizontalPadding={prefs.setHorizontalPadding}
        selectedTranslationAuthor={prefs.selectedTranslationAuthor}
        onSelectTranslationAuthor={prefs.handleSelectTranslationAuthor}
        secondaryTranslationAuthor={prefs.secondaryTranslationAuthor}
        onSelectSecondaryTranslationAuthor={prefs.handleSelectSecondaryTranslationAuthor}
        wbwLanguage={prefs.wbwLanguage}
        onSelectWbwLanguage={prefs.handleSelectWbwLanguage}
        tafsirLayoutMode={prefs.tafsirLayoutMode}
        onSelectTafsirLayoutMode={prefs.setTafsirLayoutMode}
        overallReadingMode={prefs.overallReadingMode}
        onChangeReadingMode={prefs.setOverallReadingMode}
        onOpenTafsirSettings={() => dialogs.setShowTafsirSettingsModal(true)}
      />

      <Suspense fallback={null}>
        {dialogs.showTafsirSettingsModal && (
          <TafsirSettingsModal
            isOpen={dialogs.showTafsirSettingsModal}
            onClose={() => dialogs.setShowTafsirSettingsModal(false)}
            tafsirOrder={prefs.tafsirOrder}
            onChangeOrder={prefs.handleChangeTafsirOrder}
            visibleTafasir={prefs.visibleTafasir}
            onToggleVisibility={prefs.handleToggleTafsirVisibility}
            onResetDefaults={prefs.handleResetTafsirDefaults}
          />
        )}

        {dialogs.selectedRoot && (
          <RootExplorerModal
            root={dialogs.selectedRoot}
            onClose={() => dialogs.setSelectedRoot(null)}
            onJumpToAyah={(surahId, ayahNumber) => {
              quran.handleNavigateToVerse(surahId, ayahNumber);
              dialogs.setSelectedRoot(null);
            }}
          />
        )}

        {dialogs.showTajweedLegend && (
          <TajweedLegendModal
            isOpen={dialogs.showTajweedLegend}
            onClose={() => dialogs.setShowTajweedLegend(false)}
          />
        )}

        {dialogs.showAttributions && (
          <SourcesAttributionModal
            isOpen={dialogs.showAttributions}
            onClose={() => dialogs.setShowAttributions(false)}
          />
        )}

        {dialogs.showStudySuiteModal && (
          <StudySuiteModal
            isOpen={dialogs.showStudySuiteModal}
            onClose={() => dialogs.setShowStudySuiteModal(false)}
            onDataChanged={annotations.reloadStudyData}
            onJumpToAyah={(surahId, ayahNumber) => {
              quran.handleNavigateToVerse(surahId, ayahNumber);
              dialogs.setShowStudySuiteModal(false);
            }}
          />
        )}

        {dialogs.showExportModal && quran.effectiveAyah && (
          <ExportShareModal
            isOpen={dialogs.showExportModal}
            onClose={() => dialogs.setShowExportModal(false)}
            ayah={quran.effectiveAyah}
            tafasir={quran.tafasir}
          />
        )}

        {dialogs.showSearchModal && (
          <OmnibarModal
            isOpen={dialogs.showSearchModal}
            onClose={() => dialogs.setShowSearchModal(false)}
            surahs={quran.surahs}
            onSelectSurahAyah={(surahId, ayahNumber) => quran.handleSelectAyah(ayahNumber, surahId)}
            onSelectPage={quran.handleSelectPage}
            onChangeMode={prefs.setActiveMode}
            onChangeTheme={prefs.setThemeMode}
            onToggleZenMode={() => prefs.setIsZenMode(prev => !prev)}
            onToggleTajweed={() => prefs.setShowTajweed(prev => !prev)}
            onOpenTajweedLegend={() => dialogs.setShowTajweedLegend(true)}
            onOpenAdvancedSearch={dialogs.openLexicalSearch}
            onToggleScript={() => {}}
            onSelectReadingMode={prefs.setOverallReadingMode}
          />
        )}

        {dialogs.showLexicalSearch && (
          <SearchModal
            isOpen={dialogs.showLexicalSearch}
            onClose={() => dialogs.setShowLexicalSearch(false)}
            initialQuery={dialogs.lexicalSearchInitialQuery}
            onSelectResult={(surahId, ayahNumber) => {
              quran.handleSelectAyah(ayahNumber, surahId);
              dialogs.setShowLexicalSearch(false);
            }}
          />
        )}

        {dialogs.showShortcutsModal && (
          <KeyboardShortcutsModal
            isOpen={dialogs.showShortcutsModal}
            onClose={() => dialogs.setShowShortcutsModal(false)}
            navArrowMode={prefs.navArrowMode}
            customShortcuts={prefs.customShortcuts}
            onOpenPreferences={() => dialogs.openSidebar('preferences')}
          />
        )}
      </Suspense>

      <QuickPeekDrawer
        ayah={dialogs.quickPeekAyah}
        tafasir={quran.tafasir}
        onClose={() => dialogs.setQuickPeekAyah(null)}
        onOpenFullTafsir={() => {
          if (dialogs.quickPeekAyah) onOpenAyahInMode(dialogs.quickPeekAyah.ayah_number, 'tafseer');
          dialogs.setQuickPeekAyah(null);
        }}
        onOpenFullMorphology={() => {
          if (dialogs.quickPeekAyah) onOpenAyahInMode(dialogs.quickPeekAyah.ayah_number, 'sarf');
          dialogs.setQuickPeekAyah(null);
        }}
      />

      {quran.effectiveAyah && (
        <NoteEditorDrawer
          isOpen={dialogs.showNoteDrawer}
          onClose={() => dialogs.setShowNoteDrawer(false)}
          ayah={quran.effectiveAyah}
          onNoteSaved={annotations.reloadStudyData}
        />
      )}
    </>
  );
};
