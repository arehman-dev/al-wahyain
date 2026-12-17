import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Ayah, Surah, ScriptMode, PageData, Word } from '../types/quran';
import { toArabicDigits, getJuzForPage, JUZ_NAMES_AR } from '../utils/juzMapping';
import {
  RUKU_END_AYAHS,
  QUARTER_AYAHS,
  SAJDAH_AYAHS,
  SURAH_NAMES_AR,
  SURAH_AYAH_COUNTS,
  getManzilForSurah
} from '../utils/mushafLayout';
import { InteractiveWord } from './WordTooltip';
import { fetchPageData } from '../services/api';
import { loadQcfPageFont, getQcfFontFamily } from '../utils/qcfFontLoader';

interface MushafSinglePageProps {
  pageNumber: number;
  pageVerses: Ayah[];
  currentSurah?: Surah;
  currentAyahNumber: number;
  scriptMode?: ScriptMode;
  showTajweed: boolean;
  isPlaying: boolean;
  activePlayingAyah: number | null;
  activePlayingWordIndex: number | null;
  onSelectAyah: (num: number, surahId?: number) => void;
  onSelectWordRoot?: (root: string) => void;
  onSyncPageVerse?: (surahId: number, ayahNumber: number) => void;
  fontSize?: number;
}

type AyahWithSurahName = Ayah & { surah_name_arabic?: string };

interface LineVerseSegment {
  surahId: number;
  ayahNumber: number;
  verseKey: string;
  words: Word[];
}

function getSurahArabicName(surahId: number, candidateName?: string, currentSurah?: Surah): string {
  if (candidateName) return candidateName;
  if (SURAH_NAMES_AR[surahId]) return SURAH_NAMES_AR[surahId];
  if (currentSurah?.id === surahId && currentSurah.name_arabic) return currentSurah.name_arabic;
  return `سورة ${toArabicDigits(surahId)}`;
}

function getVerseHighlightClass(
  isSelected: boolean,
  isAyahPlaying: boolean,
  showTajweed: boolean,
  hasSajdah: boolean
): string {
  const selectionClass = isSelected
    ? showTajweed
      ? 'qcf-tajweed-verse-selected'
      : 'text-[#0e7490] dark:text-[#2ca4ab]'
    : isAyahPlaying
    ? 'text-amber-600 dark:text-amber-400'
    : '';
  const sajdahClass = hasSajdah
    ? 'underline decoration-purple-500 decoration-2 underline-offset-8'
    : '';
  return `cursor-pointer transition-colors duration-150 inline ${selectionClass} ${sajdahClass}`;
}

export const MushafSinglePage: React.FC<MushafSinglePageProps> = ({
  pageNumber,
  pageVerses,
  currentSurah,
  currentAyahNumber,
  showTajweed,
  isPlaying,
  activePlayingAyah,
  activePlayingWordIndex,
  onSelectAyah,
  onSelectWordRoot,
  onSyncPageVerse,
  fontSize = 18
}) => {
  const [pageData, setPageData] = useState<PageData | null>(null);
  const syncedPageRef = useRef<number | null>(null);
  const onSyncPageVerseRef = useRef(onSyncPageVerse);
  onSyncPageVerseRef.current = onSyncPageVerse;

  // Dynamic QCF V2 / V4 Tajweed Font Loader for active and adjacent pages
  useEffect(() => {
    loadQcfPageFont(pageNumber, showTajweed);
  }, [pageNumber, showTajweed]);

  // Fetch page verses whenever pageNumber changes so multi-surah pages work seamlessly
  useEffect(() => {
    let isCancelled = false;
    fetchPageData(pageNumber)
      .then(res => {
        if (!isCancelled) {
          setPageData(res);
        }
      })
      .catch(err => {
        console.error('Error fetching page data:', err);
      });

    return () => {
      isCancelled = true;
    };
  }, [pageNumber]);

  const activePageData = pageData && pageData.page_number === pageNumber ? pageData : null;

  // Sync App's active (surahId, ayahNumber) when flipping pages if current verse is not on this page
  useEffect(() => {
    if (!onSyncPageVerseRef.current) return;
    if (!activePageData || !activePageData.verses || activePageData.verses.length === 0) return;
    if (syncedPageRef.current === pageNumber) return;
    syncedPageRef.current = pageNumber;

    const isCurrentVerseOnPage =
      currentSurah !== undefined &&
      activePageData.verses.some(
        v => v.surah_id === currentSurah.id && v.ayah_number === currentAyahNumber
      );

    if (!isCurrentVerseOnPage) {
      const firstVerse = activePageData.verses[0];
      onSyncPageVerseRef.current(firstVerse.surah_id, firstVerse.ayah_number);
    }
  }, [activePageData, pageNumber]);

  // Prefer activePageData.verses (which includes all Surahs on this physical page with their words),
  // falling back to pageVerses only while pageData for this page is loading
  const activeVerses: Ayah[] =
    activePageData?.verses && activePageData.verses.length > 0
      ? activePageData.verses
      : pageVerses;

  const activeJuzNum = getJuzForPage(pageNumber);
  const activeJuzName = JUZ_NAMES_AR[activeJuzNum] || `الجزء ${toArabicDigits(activeJuzNum)}`;
  const manzilSurahId = activeVerses[0]?.surah_id || currentSurah?.id || 1;
  const manzil = getManzilForSurah(manzilSurahId);

  // Derive top center Surah name(s) directly from activeVerses on this physical page
  const pageSurahs = useMemo(() => {
    const seen = new Map<number, string>();
    for (const v of activeVerses as AyahWithSurahName[]) {
      if (!seen.has(v.surah_id)) {
        const candidateName = v.surah_name_arabic || v.words?.[0]?.surah_name_arabic;
        seen.set(v.surah_id, getSurahArabicName(v.surah_id, candidateName, currentSurah));
      }
    }
    return Array.from(seen.entries()).map(([id, name]) => ({ id, name }));
  }, [activeVerses, currentSurah]);

  const headerSurahTitle =
    pageSurahs.length > 0
      ? pageSurahs.map(s => s.name).join(' • ')
      : currentSurah && pageNumber >= currentSurah.page_start && pageNumber <= currentSurah.page_end
      ? currentSurah.name_arabic
      : 'القرآن الكريم';

  // Margin ornaments on this page
  const pageRukus = activeVerses
    .map(a => {
      const key = `${a.surah_id}:${a.ayah_number}`;
      const ruku = RUKU_END_AYAHS[key];
      return ruku ? { ayah: a, ruku } : null;
    })
    .filter(Boolean);

  const pageQuarters = activeVerses
    .map(a => {
      const key = `${a.surah_id}:${a.ayah_number}`;
      const q = QUARTER_AYAHS[key];
      return q ? { ayah: a, quarter: q } : null;
    })
    .filter(Boolean);

  const pageSajdahs = activeVerses
    .map(a => {
      const key = `${a.surah_id}:${a.ayah_number}`;
      const s = SAJDAH_AYAHS[key];
      return s ? { ayah: a, sajdah: s } : null;
    })
    .filter(Boolean);

  // Precompute line-level lookup structures when authentic 15-line pageData.lines is available
  const lineLayoutMeta = useMemo(() => {
    const lines = activePageData?.lines;
    if (!lines || Object.keys(lines).length === 0) return null;

    const ayahByKey = new Map<string, Ayah>();
    for (const v of activePageData.verses || []) {
      ayahByKey.set(`${v.surah_id}:${v.ayah_number}`, v);
    }

    const lastWordPosOnPageByVerse = new Map<string, number>();
    const surahStartAtLine = new Map<number, { surahId: number; surahName: string }>();
    const populatedLineNumbers: number[] = [];

    for (const [lineKey, words] of Object.entries(lines)) {
      const lineNum = Number(lineKey);
      if (!Number.isFinite(lineNum) || !words || words.length === 0) continue;
      populatedLineNumbers.push(lineNum);

      for (const w of words) {
        const vk = `${w.surah_id}:${w.ayah_number}`;
        const prevMax = lastWordPosOnPageByVerse.get(vk) ?? 0;
        if (w.position > prevMax) {
          lastWordPosOnPageByVerse.set(vk, w.position);
        }
        if (w.ayah_number === 1 && w.position === 1 && !surahStartAtLine.has(lineNum)) {
          const ayahMeta = ayahByKey.get(vk) as AyahWithSurahName | undefined;
          const surahName = getSurahArabicName(
            w.surah_id,
            w.surah_name_arabic || ayahMeta?.surah_name_arabic,
            currentSurah
          );
          surahStartAtLine.set(lineNum, { surahId: w.surah_id, surahName });
        }
      }
    }

    populatedLineNumbers.sort((a, b) => a - b);

    return {
      lines,
      ayahByKey,
      lastWordPosOnPageByVerse,
      surahStartAtLine,
      populatedLineNumbers
    };
  }, [activePageData, currentSurah]);

  const pageFontFamily = getQcfFontFamily(pageNumber, showTajweed);
  const qcfFontSizePx = `${Math.round(fontSize * 1.65)}px`;

  const renderSurahBanner = (surahId: number, surahNameArabic: string, key: string) => (
    <div key={key} className="my-2.5 select-none text-center block w-full font-ibm">
      <div className="mx-auto max-w-sm border-2 border-[#2ca4ab]/50 dark:border-[#2ca4ab]/40 rounded-2xl py-1.5 px-4 bg-cyan-50/70 dark:bg-cyan-950/40 shadow-xs">
        <div className="font-bold text-base sm:text-lg text-cyan-950 dark:text-[#2ca4ab] leading-snug">
          سُورَةُ {surahNameArabic}
        </div>
      </div>

      {surahId !== 1 && surahId !== 9 && (
        <div className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-200 mt-1.5 mb-1 font-qcf leading-normal">
          بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
        </div>
      )}
    </div>
  );

  const renderAyahEndOrnament = (
    surahId: number,
    ayahNumber: number,
    endCodeV2: string | undefined,
    isSelected: boolean
  ) => {
    const vk = `${surahId}:${ayahNumber}`;
    const hasRukuEnd = !!RUKU_END_AYAHS[vk];
    const hasSajdah = !!SAJDAH_AYAHS[vk];

    return (
      <>
        <span className="ayah-end-num cursor-pointer select-none mx-0.5">
          {endCodeV2 ? (
            <span
              style={{ fontFamily: pageFontFamily }}
              className={`text-xl sm:text-2xl transition-colors ${
                isSelected
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-[#2ca4ab] dark:text-[#2ca4ab] hover:text-[#258c91]'
              }`}
              dangerouslySetInnerHTML={{ __html: endCodeV2 }}
            />
          ) : (
            <span>﴿{toArabicDigits(ayahNumber)}﴾</span>
          )}
        </span>

        {hasRukuEnd && (
          <span className="inline-flex items-center justify-center w-5 h-5 mx-0.5 rounded-full bg-cyan-100 dark:bg-cyan-950 text-[10px] text-[#0e7490] dark:text-[#2ca4ab] font-bold border border-[#2ca4ab]/40 select-none align-middle font-ibm">
            ع
          </span>
        )}

        {hasSajdah && (
          <span className="inline-flex items-center justify-center px-1.5 mx-0.5 rounded bg-purple-100 dark:bg-purple-950 text-[10px] text-purple-800 dark:text-purple-300 font-bold border border-purple-500/40 select-none align-middle font-ibm">
            ۩ سجدہ
          </span>
        )}
      </>
    );
  };

  const renderAuthenticLines = () => {
    if (!lineLayoutMeta) return null;

    const {
      lines,
      ayahByKey,
      lastWordPosOnPageByVerse,
      surahStartAtLine,
      populatedLineNumbers
    } = lineLayoutMeta;

    const isOpeningSpread = pageNumber <= 2;
    const lineSequence = isOpeningSpread
      ? populatedLineNumbers
      : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

    return (
      <div
        className={`mx-auto w-full text-slate-900 dark:text-slate-100 ${
          isOpeningSpread ? 'max-w-xl py-4 space-y-1.5' : 'max-w-[780px] space-y-0.5'
        }`}
        style={{
          fontFamily: pageFontFamily,
          fontSize: qcfFontSizePx
        }}
      >
        {lineSequence.map(lineNum => {
          const lineWords = lines[String(lineNum)] || [];

          if (lineWords.length === 0) {
            // Empty lines immediately preceding a Surah start are occupied by its Banner/Bismillah
            if (surahStartAtLine.has(lineNum + 1) || surahStartAtLine.has(lineNum + 2)) {
              return null;
            }
            return (
              <div
                key={`empty-line-${lineNum}`}
                className="leading-[2.35] sm:leading-[2.45] select-none"
                aria-hidden="true"
              >
                &nbsp;
              </div>
            );
          }

          const surahStart = surahStartAtLine.get(lineNum);

          // Group consecutive words on this line by verse so ayah click/highlight spans work naturally
          const segments: LineVerseSegment[] = [];
          for (const w of lineWords) {
            const vk = `${w.surah_id}:${w.ayah_number}`;
            const lastSeg = segments[segments.length - 1];
            if (lastSeg && lastSeg.verseKey === vk) {
              lastSeg.words.push(w);
            } else {
              segments.push({
                surahId: w.surah_id,
                ayahNumber: w.ayah_number,
                verseKey: vk,
                words: [w]
              });
            }
          }

          // Determine if this line ends a Surah with a short line (<= 5 words) -> center authentically
          const endsSurahOnLine = lineWords.some(w => {
            const vk = `${w.surah_id}:${w.ayah_number}`;
            const lastPosOnPage = lastWordPosOnPageByVerse.get(vk);
            const ayahTotalCount = SURAH_AYAH_COUNTS[w.surah_id];
            return (
              w.position === lastPosOnPage &&
              ayahTotalCount !== undefined &&
              w.ayah_number === ayahTotalCount
            );
          });
          const shouldCenterLine = isOpeningSpread || (endsSurahOnLine && lineWords.length <= 5);

          return (
            <React.Fragment key={`line-group-${lineNum}`}>
              {surahStart &&
                renderSurahBanner(
                  surahStart.surahId,
                  surahStart.surahName,
                  `surah-banner-${surahStart.surahId}-l${lineNum}`
                )}

              <div
                dir="rtl"
                className={`w-full leading-[2.35] sm:leading-[2.45] ${
                  shouldCenterLine
                    ? 'text-center [text-align-last:center]'
                    : 'text-justify [text-align-last:right] md:[text-align-last:justify]'
                }`}
                style={shouldCenterLine ? undefined : { textJustify: 'inter-word' }}
              >
                {segments.map((seg, segIdx) => {
                  const ayahMeta = ayahByKey.get(seg.verseKey);
                  const isSelected =
                    currentAyahNumber === seg.ayahNumber &&
                    (!currentSurah || currentSurah.id === seg.surahId);
                  const isAyahPlaying =
                    isPlaying &&
                    activePlayingAyah === seg.ayahNumber &&
                    (!currentSurah || currentSurah.id === seg.surahId);
                  const hasSajdah = !!SAJDAH_AYAHS[seg.verseKey];
                  const lastPosOnPage = lastWordPosOnPageByVerse.get(seg.verseKey);
                  const ayahTotalWords = ayahMeta?.words?.length || 0;

                  return (
                    <React.Fragment key={`${seg.verseKey}-l${lineNum}-${segIdx}`}>
                      <span
                        onClick={() => onSelectAyah(seg.ayahNumber, seg.surahId)}
                        className={getVerseHighlightClass(
                          isSelected,
                          isAyahPlaying,
                          showTajweed,
                          hasSajdah
                        )}
                      >
                        {seg.words.map((w, wIdx) => {
                          const isWordActive =
                            isAyahPlaying && activePlayingWordIndex === w.position - 1;
                          const isFinalWordOnPage = w.position === lastPosOnPage;
                          const isTrueVerseEnd =
                            isFinalWordOnPage &&
                            (Boolean(w.end_code_v2) ||
                              ayahTotalWords === 0 ||
                              w.position === ayahTotalWords);
                          const endCode = w.end_code_v2 || ayahMeta?.end_code_v2;

                          return (
                            <React.Fragment key={w.id || `${seg.verseKey}:${w.position}:${wIdx}`}>
                              <InteractiveWord
                                word={w}
                                showTajweed={showTajweed}
                                onSelectRoot={onSelectWordRoot}
                                isActive={isWordActive}
                                isVerseSelected={isSelected || isAyahPlaying}
                              />
                              {isTrueVerseEnd && (
                                <>
                                  {' '}
                                  {renderAyahEndOrnament(
                                    seg.surahId,
                                    seg.ayahNumber,
                                    endCode,
                                    isSelected
                                  )}
                                </>
                              )}
                              {' '}
                            </React.Fragment>
                          );
                        })}
                      </span>
                    </React.Fragment>
                  );
                })}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  const renderLoadingFallback = () => {
    if (activeVerses.length === 0) {
      return (
        <div className="flex items-center justify-center min-h-[460px] text-slate-400 dark:text-slate-500 font-ibm text-sm animate-pulse">
          صفحہ <span className="font-app mx-1 font-bold">{pageNumber}</span> لوڈ ہو رہا ہے...
        </div>
      );
    }

    return (
      <div
        className="mx-auto w-full max-w-[780px] text-justify leading-[2.85] sm:leading-[3.1] text-slate-900 dark:text-slate-100 cursor-pointer"
        style={{
          textJustify: 'inter-word',
          fontFamily: pageFontFamily,
          fontSize: qcfFontSizePx
        }}
      >
        {activeVerses.map((ayah: AyahWithSurahName) => {
          const isSelected =
            currentAyahNumber === ayah.ayah_number &&
            (!currentSurah || currentSurah.id === ayah.surah_id);
          const isAyahPlaying =
            isPlaying &&
            activePlayingAyah === ayah.ayah_number &&
            (!currentSurah || currentSurah.id === ayah.surah_id);
          const hasSajdah = !!SAJDAH_AYAHS[`${ayah.surah_id}:${ayah.ayah_number}`];
          const isSurahStart = ayah.ayah_number === 1;
          const surahName = getSurahArabicName(
            ayah.surah_id,
            ayah.surah_name_arabic || ayah.words?.[0]?.surah_name_arabic,
            currentSurah
          );

          return (
            <React.Fragment key={`${ayah.surah_id}:${ayah.ayah_number}`}>
              {isSurahStart &&
                renderSurahBanner(
                  ayah.surah_id,
                  surahName,
                  `fallback-banner-${ayah.surah_id}`
                )}

              <span
                onClick={() => onSelectAyah(ayah.ayah_number, ayah.surah_id)}
                className={getVerseHighlightClass(
                  isSelected,
                  isAyahPlaying,
                  showTajweed,
                  hasSajdah
                )}
              >
                {ayah.words && ayah.words.length > 0 ? (
                  ayah.words.map((w: Word, wIdx: number) => {
                    const isWordActive = isAyahPlaying && activePlayingWordIndex === wIdx;
                    return (
                      <React.Fragment key={w.id || `${ayah.verse_key}:${wIdx}`}>
                        <InteractiveWord
                          word={w}
                          showTajweed={showTajweed}
                          onSelectRoot={onSelectWordRoot}
                          isActive={isWordActive}
                          isVerseSelected={isSelected || isAyahPlaying}
                        />{' '}
                      </React.Fragment>
                    );
                  })
                ) : (
                  <span className="cursor-pointer hover:text-[#2ca4ab]">{ayah.text_uthmani}</span>
                )}

                {renderAyahEndOrnament(
                  ayah.surah_id,
                  ayah.ayah_number,
                  ayah.end_code_v2,
                  isSelected
                )}{' '}
              </span>
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  return (
    <div
      dir="rtl"
      className="relative flex flex-col justify-between bg-[#fdfbf7] dark:bg-[#0b1329] border-[5px] border-[#2ca4ab]/25 dark:border-[#2ca4ab]/25 rounded-3xl p-5 sm:p-8 shadow-xl transition-all select-none min-h-[680px]"
    >
      {/* Decorative Traditional Islamic Corner Accents */}
      <div className="absolute top-2.5 right-2.5 w-4 h-4 border-t-2 border-r-2 border-[#2ca4ab]/40 dark:border-[#2ca4ab]/40 pointer-events-none" />
      <div className="absolute top-2.5 left-2.5 w-4 h-4 border-t-2 border-l-2 border-[#2ca4ab]/40 dark:border-[#2ca4ab]/40 pointer-events-none" />
      <div className="absolute bottom-2.5 right-2.5 w-4 h-4 border-b-2 border-r-2 border-[#2ca4ab]/40 dark:border-[#2ca4ab]/40 pointer-events-none" />
      <div className="absolute bottom-2.5 left-2.5 w-4 h-4 border-b-2 border-l-2 border-[#2ca4ab]/40 dark:border-[#2ca4ab]/40 pointer-events-none" />

      {/* 1. TOP HEADER FRAME: Juz Banner (Right), Surah Name(s) (Center), Page Number (Left) */}
      <div className="pb-3 mb-4 border-b-2 border-[#2ca4ab]/20 dark:border-[#2ca4ab]/20 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 font-ibm">
        <span className="text-[#0e7490] dark:text-[#2ca4ab] font-bold text-xs sm:text-sm shrink-0">
          {activeJuzName}
        </span>
        <span className="text-sm sm:text-lg text-[#0e7490] dark:text-[#2ca4ab] font-extrabold tracking-wide text-center">
          ۞ {headerSurahTitle} ۞
        </span>
        <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-ibm font-bold shrink-0">
          صفحہ <span className="font-app font-bold">{pageNumber}</span>
        </span>
      </div>

      {/* 2. AUTHENTIC 15-LINE MADANI MUSHAF CANVAS WITH QCF V2 / V4 TAJWEED GLYPHS */}
      <div className="relative flex-1 my-2">
        {/* Margin Ornaments Floating Column (Right Margin) */}
        {(pageRukus.length > 0 || pageQuarters.length > 0 || pageSajdahs.length > 0) && (
          <div className="hidden lg:flex flex-col gap-2.5 absolute top-0 -right-14 z-20">
            {pageRukus.map((item: any, idx) => (
              <div
                key={`ruku-${idx}`}
                className="w-10 h-10 rounded-full bg-cyan-100/70 dark:bg-cyan-950/90 border-2 border-[#2ca4ab] flex flex-col items-center justify-center text-[#0e7490] dark:text-[#2ca4ab] shadow-md cursor-help"
              >
                <span className="text-[8px] font-mono font-bold leading-none -mb-0.5">
                  {toArabicDigits(item.ruku.surahRuku)}
                </span>
                <span className="text-xs font-bold leading-none font-ibm">
                  ع
                </span>
                <span className="text-[8px] font-mono leading-none -mt-0.5 opacity-80">
                  {toArabicDigits(item.ruku.count)}
                </span>
              </div>
            ))}

            {pageQuarters.map((item: any, idx) => (
              <div
                key={`quarter-${idx}`}
                className="px-2 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/80 border border-amber-500 text-amber-900 dark:text-amber-200 text-[10px] font-bold text-center shadow-xs flex items-center gap-1 font-ibm"
              >
                <span>۞</span>
                <span>{item.quarter.labelUrdu.split(':')[0]}</span>
              </div>
            ))}

            {pageSajdahs.map((item: any, idx) => (
              <div
                key={`sajdah-${idx}`}
                className="px-2 py-1 rounded-xl bg-purple-100 dark:bg-purple-950/80 border border-purple-500 text-purple-900 dark:text-purple-200 text-[10px] font-bold text-center shadow-xs flex items-center gap-1 font-ibm"
              >
                <span>۩</span>
                <span>سجدہ</span>
              </div>
            ))}
          </div>
        )}

        {lineLayoutMeta ? renderAuthenticLines() : renderLoadingFallback()}
      </div>

      {/* 3. BOTTOM FOOTER FRAME: Manzil & Page Number (RTL) */}
      <div className="pt-3 mt-4 border-t-2 border-[#2ca4ab]/20 dark:border-[#2ca4ab]/20 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 select-none font-ibm">
        <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-semibold">
          {manzil.label}
        </span>
        <span className="px-3.5 py-1 rounded-full bg-[#2ca4ab]/10 text-sm sm:text-base text-slate-800 dark:text-slate-100 font-app font-bold tracking-wide">
          {pageNumber}
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400 font-ibm font-semibold">
          صفحہ <span className="font-app font-bold">{pageNumber}</span> از <span className="font-app">604</span>
        </span>
      </div>
    </div>
  );
};
