import React from 'react';
import { Ayah, AppMode } from '../../types/quran';
import { StudyPreferencesState } from '../../hooks/useStudyPreferences';
import { QuranDataState } from '../../hooks/useQuranData';
import { StudyAnnotationsState } from '../../hooks/useStudyAnnotations';
import { StudyDialogsState } from '../../hooks/useStudyDialogs';
import { MushafView } from '../MushafView';
import { TranslationView } from '../TranslationView';
import { MorphologyView } from '../MorphologyView';
import { TafsirView } from '../TafsirView';
import { SurahIntroView } from '../SurahIntroView';

const AVAILABLE_FALLBACK_SURAHS = [
  { id: 1, name: '1. الفاتحہ' },
  { id: 2, name: '2. البقرۃ' },
  { id: 3, name: '3. آل عمران' },
  { id: 4, name: '4. النساء' },
  { id: 55, name: '55. الرحمن' },
  { id: 56, name: '56. الواقعہ' },
  { id: 57, name: '57. الحدید' }
];

export interface AppStudyViewsProps {
  prefs: StudyPreferencesState;
  quran: QuranDataState;
  annotations: StudyAnnotationsState;
  dialogs: StudyDialogsState;
  onPlayAyah: (ayah: Ayah) => void;
  onOpenAyahInMode: (ayahNumber: number, mode: AppMode) => void;
}

/**
 * Main workspace study surface switching between Surah Intro, Mushaf, Translation,
 * Morphology, and Comparative Tafsir views with loading and empty-surah states.
 */
export const AppStudyViews: React.FC<AppStudyViewsProps> = ({
  prefs,
  quran,
  annotations,
  dialogs,
  onPlayAyah,
  onOpenAyahInMode
}) => {
  const { activeMode, currentAyahNumber, isQuranOrSarf } = prefs;
  const { ayahs, currentSurah, currentAyah } = quran;

  return (
    <main
      className={`flex-1 transition-all duration-150 ${prefs.isZenMode ? 'pt-3 pb-24' : 'pt-3 pb-16'}`}
      style={{
        paddingLeft: `${prefs.horizontalPadding}%`,
        paddingRight: `${prefs.horizontalPadding}%`
      }}
    >
      {quran.loading ? (
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center space-y-3 font-ibm">
            <div className="w-12 h-12 rounded-full border-4 border-[#2ca4ab] border-t-transparent animate-spin mx-auto" />
            <p className="text-slate-500 font-semibold">متن اور تفاسیر لوڈ کی جا رہی ہیں...</p>
          </div>
        </div>
      ) : ayahs.length === 0 ? (
        <div
          dir="rtl"
          className="max-w-2xl mx-auto my-14 p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl space-y-4 shadow-sm font-ibm"
        >
          <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto text-2xl">
            📖
          </div>
          <h3 className="font-bold text-lg text-slate-800 dark:text-slate-100">
            اس سورت کا ڈیٹا لوڈ نہیں ہے
          </h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            فی الوقت درج ذیل سورتیں مکمل متن اور تمام تفاسیر کے ساتھ دستیاب ہیں:
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {AVAILABLE_FALLBACK_SURAHS.map(s => (
              <button
                key={s.id}
                onClick={() => quran.handleSelectSurah(s.id)}
                className="px-3.5 py-2 bg-[#2ca4ab] hover:bg-[#258c91] text-white rounded-xl text-xs font-bold transition-all shadow-sm"
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
      ) : currentAyahNumber === 0 && currentSurah && !isQuranOrSarf ? (
        <SurahIntroView
          currentSurah={currentSurah}
          tafasir={quran.tafasir}
          expandedTafasir={prefs.expandedTafasir}
          onToggleTafsir={prefs.handleToggleTafsir}
          tafsirOrder={prefs.tafsirOrder}
          visibleTafasir={prefs.visibleTafasir}
          tafsirLayoutMode={prefs.tafsirLayoutMode}
          fontSize={prefs.fontSize}
          highlights={annotations.highlights}
          onAddHighlight={annotations.handleAddHighlight}
          onDeleteHighlight={annotations.handleDeleteHighlight}
          onNavigateToVerse={quran.handleNavigateToVerse}
        />
      ) : (
        <>
          {(activeMode === 'quran' || activeMode === 'mushaf') && (
            <MushafView
              ayahs={ayahs}
              currentSurah={currentSurah}
              currentAyahNumber={currentAyahNumber}
              scriptMode={prefs.scriptMode}
              showTajweed={prefs.showTajweed}
              onSelectAyah={quran.handleSelectAyah}
              onOpenMorphology={num => onOpenAyahInMode(num, 'sarf')}
              onOpenTafsir={num => onOpenAyahInMode(num, 'tafseer')}
              isPlaying={dialogs.isPlaying}
              activePlayingAyah={dialogs.activePlayingAyah}
              activePlayingWordIndex={dialogs.activePlayingWordIndex}
              onPlayAyah={onPlayAyah}
              onPauseAyah={dialogs.stopAudio}
              onSelectWordRoot={dialogs.setSelectedRoot}
              activePage={quran.activeMushafPage}
              onPageChange={quran.handleMushafPageChange}
              onSyncPageVerse={quran.handleSyncPageVerse}
              fontSize={prefs.fontSize}
            />
          )}

          {activeMode === 'translation' && (
            <TranslationView
              ayahs={ayahs}
              currentSurah={currentSurah}
              currentAyahNumber={currentAyahNumber}
              scriptMode={prefs.scriptMode}
              showTajweed={prefs.showTajweed}
              showWordByWord={prefs.showWordByWord}
              selectedTranslationAuthor={prefs.selectedTranslationAuthor}
              secondaryTranslationAuthor={prefs.secondaryTranslationAuthor}
              wbwLanguage={prefs.wbwLanguage}
              fontSize={prefs.fontSize}
              onSelectAyah={quran.handleSelectAyah}
              onOpenMorphology={num => onOpenAyahInMode(num, 'sarf')}
              onOpenTafsir={num => onOpenAyahInMode(num, 'tafseer')}
              isPlaying={dialogs.isPlaying}
              activePlayingAyah={dialogs.activePlayingAyah}
              activePlayingWordIndex={dialogs.activePlayingWordIndex}
              onPlayAyah={onPlayAyah}
              onPauseAyah={dialogs.stopAudio}
              isAyahBookmarked={annotations.isAyahBookmarked}
              onToggleBookmark={annotations.handleToggleAyahBookmark}
              onSelectWordRoot={dialogs.setSelectedRoot}
            />
          )}

          {(activeMode === 'sarf' || activeMode === 'morphology') && currentAyah && (
            <MorphologyView
              currentAyah={currentAyah}
              scriptMode={prefs.scriptMode}
              showTajweed={prefs.showTajweed}
              fontSize={prefs.fontSize}
              onPrevAyah={quran.handlePrevAyah}
              onNextAyah={quran.handleNextAyah}
              onSelectWordRoot={dialogs.setSelectedRoot}
              isPlaying={dialogs.isPlaying && dialogs.activePlayingAyah === currentAyah.ayah_number}
              activePlayingWordIndex={dialogs.activePlayingWordIndex}
              onPlayAyah={onPlayAyah}
              onPauseAyah={dialogs.stopAudio}
              onOpenTafsir={num => onOpenAyahInMode(num, 'tafseer')}
            />
          )}

          {(activeMode === 'tafseer' || activeMode === 'tafsir') && currentAyah && (
            <TafsirView
              currentAyah={currentAyah}
              tafasir={quran.tafasir}
              scriptMode={prefs.scriptMode}
              showTajweed={prefs.showTajweed}
              onPrevAyah={quran.handlePrevAyah}
              onNextAyah={quran.handleNextAyah}
              expandedTafasir={prefs.expandedTafasir}
              onToggleTafsir={prefs.handleToggleTafsir}
              isBookmarked={annotations.isCurrentAyahBookmarked}
              onToggleBookmark={annotations.handleToggleBookmark}
              hasNote={annotations.hasCurrentAyahNote}
              onOpenNoteDrawer={() => dialogs.setShowNoteDrawer(true)}
              onOpenExportModal={() => dialogs.setShowExportModal(true)}
              totalVersesInSurah={currentSurah?.verses_count || ayahs.length}
              fontSize={prefs.fontSize}
              highlights={annotations.highlights}
              onAddHighlight={annotations.handleAddHighlight}
              onDeleteHighlight={annotations.handleDeleteHighlight}
              onNavigateToVerse={quran.handleNavigateToVerse}
              onSelectWordRoot={dialogs.setSelectedRoot}
              tafsirOrder={prefs.tafsirOrder}
              visibleTafasir={prefs.visibleTafasir}
              tafsirLayoutMode={prefs.tafsirLayoutMode}
            />
          )}
        </>
      )}
    </main>
  );
};
