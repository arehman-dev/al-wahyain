import React, { useEffect, useMemo, useState } from 'react';
import { X, Layers, BookOpen } from 'lucide-react';
import { RootDetail } from '../types/quran';
import { fetchRootDetails } from '../services/api';
import { loadQcfPageFont, getQcfFontFamily } from '../utils/qcfFontLoader';
import { toArabicDigits } from '../utils/juzMapping';

interface RootExplorerModalProps {
  root: string | null;
  onClose: () => void;
  onJumpToAyah: (surahId: number, ayahNumber: number) => void;
}

interface RootOccurrenceGlossItem {
  translation_ur?: string | null;
  translation_en?: string | null;
  word_translation_ur?: string | null;
  word_translation_en?: string | null;
  count?: number;
}

interface RootMetadataShape {
  root?: string;
  root_arabic?: string;
  meanings_ur?: string | null;
  meanings_en?: string | null;
  attested_meanings_ur?: string | null;
  attested_meanings_en?: string | null;
  meanings_source?: 'attested_wbw' | 'lexicon' | null;
  occurrences_count?: number;
}

type RootDetailExtended = Omit<RootDetail, 'root'> & {
  root?: string | RootMetadataShape;
  occurrences?: RootOccurrenceGlossItem[];
  attested_glosses?: RootOccurrenceGlossItem[];
};

interface AttestedGlossPill {
  ur: string;
  en: string;
  freq: number;
}

function deriveTopAttestedGlosses(data: RootDetailExtended | null): AttestedGlossPill[] {
  if (!data) return [];

  const candidates: RootOccurrenceGlossItem[] = [];
  if (Array.isArray(data.attested_glosses)) {
    candidates.push(...data.attested_glosses);
  }
  if (Array.isArray(data.occurrences)) {
    candidates.push(...data.occurrences);
  }
  if (candidates.length === 0 && Array.isArray(data.verses)) {
    candidates.push(...(data.verses as unknown as RootOccurrenceGlossItem[]));
  }

  const map = new Map<string, AttestedGlossPill>();
  for (const att of candidates) {
    if (!att) continue;
    const ur = (att.translation_ur ?? att.word_translation_ur ?? '').trim();
    const en = (att.translation_en ?? att.word_translation_en ?? '').trim();
    if (!ur && !en) continue;

    const key = `${ur.toLowerCase()}||${en.toLowerCase()}`;
    const weight = typeof att.count === 'number' && att.count > 0 ? att.count : 1;
    const existing = map.get(key);
    if (existing) {
      existing.freq += weight;
    } else {
      map.set(key, { ur, en, freq: weight });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.freq - a.freq)
    .slice(0, 10);
}

export const RootExplorerModal: React.FC<RootExplorerModalProps> = ({
  root,
  onClose,
  onJumpToAyah
}) => {
  const [data, setData] = useState<RootDetailExtended | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!root) {
      setData(null);
      return;
    }
    let isCancelled = false;
    setLoading(true);
    setData(null);

    fetchRootDetails(root)
      .then(res => {
        if (isCancelled) return;
        const extended = res as unknown as RootDetailExtended;
        setData(extended);
        setLoading(false);
        if (extended?.verses) {
          const uniquePages = new Set<number>();
          for (const v of extended.verses) {
            if (v.page_madani) uniquePages.add(v.page_madani);
          }
          uniquePages.forEach(p => loadQcfPageFont(p, false));
        }
      })
      .catch(err => {
        if (isCancelled) return;
        console.error(err);
        setLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [root]);

  const rootMeta: RootMetadataShape | null = useMemo(() => {
    if (!data) return null;
    if (typeof data.root === 'object' && data.root !== null) {
      return data.root;
    }
    return {
      root: typeof data.root === 'string' ? data.root : undefined,
      root_arabic: data.root_arabic,
      meanings_ur: data.meanings_ur,
      meanings_en: data.meanings_en,
      occurrences_count: data.occurrences_count
    };
  }, [data]);

  const meaningsUr = (
    rootMeta?.meanings_ur ??
    rootMeta?.attested_meanings_ur ??
    data?.meanings_ur ??
    ''
  ).trim();
  const meaningsEn = (
    rootMeta?.meanings_en ??
    rootMeta?.attested_meanings_en ??
    data?.meanings_en ??
    ''
  ).trim();
  const hasExplicitMeanings = meaningsUr.length > 0 || meaningsEn.length > 0;
  const isAttestedFromWbw = rootMeta?.meanings_source === 'attested_wbw';

  const attestedGlosses = useMemo(
    () => (hasExplicitMeanings ? [] : deriveTopAttestedGlosses(data)),
    [hasExplicitMeanings, data]
  );

  const totalOccurrences =
    rootMeta?.occurrences_count ??
    data?.occurrences_count ??
    data?.occurrences?.length ??
    data?.verses?.length ??
    0;

  if (!root) return null;

  return (
    <div
      dir="rtl"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn font-ibm"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden font-ibm"
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-950/40">
          <div className="flex items-center gap-3.5">
            <div className="px-3.5 h-11 rounded-2xl border border-[#2ca4ab]/40 bg-[#2ca4ab]/10 text-[#0e7490] dark:text-[#2ca4ab] flex items-center justify-center font-bold text-lg font-ibm tracking-wide">
              {root.split('').join(' ')}
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2 font-ibm">
                <span>مادہ و جذر الکلمۃ:</span>
                <span className="font-ibm text-[#0e7490] dark:text-[#2ca4ab] text-lg font-bold">
                  {root}
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-ibm mt-0.5">
                قرآن کریم میں اس مادہ کے تمام مشتقات اور آیاتِ مبارکہ
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 font-ibm">
          {loading ? (
            <div className="p-12 text-center text-slate-400 font-ibm animate-pulse">
              قرآنی آیات اور مادہ کی تفصیلات لوڈ کی جا رہی ہیں...
            </div>
          ) : data ? (
            <>
              {/* Summary Stats Card */}
              <div className="p-4 rounded-2xl bg-cyan-50/50 dark:bg-cyan-950/30 border border-[#2ca4ab]/30 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-[#0e7490] dark:text-[#2ca4ab] font-ibm">
                    قرآن پاک میں کل تکرار (Total Occurrences)
                  </div>
                  <div className="text-2xl font-bold text-[#0e7490] dark:text-[#2ca4ab] mt-1 font-ibm">
                    <span className="font-app">{totalOccurrences}</span> مرتبہ
                  </div>
                </div>
                <Layers className="w-8 h-8 text-[#2ca4ab]/40" />
              </div>

              {/* Root Meanings or Top Attested Quranic Glosses (never show empty/broken fields) */}
              {hasExplicitMeanings ? (
                <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                    <BookOpen className="w-4 h-4 text-[#0e7490] dark:text-[#2ca4ab]" />
                    <span>
                      {isAttestedFromWbw
                        ? 'قرآنی معانی / Attested Quranic Glosses'
                        : 'بنیادی معانی (Root Meanings)'}
                    </span>
                  </div>
                  {meaningsUr && (
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
                      {meaningsUr}
                    </p>
                  )}
                  {meaningsEn && (
                    <p dir="ltr" className="text-xs text-slate-600 dark:text-slate-300 font-app text-left">
                      {meaningsEn}
                    </p>
                  )}
                </div>
              ) : attestedGlosses.length > 0 ? (
                <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                    <BookOpen className="w-4 h-4 text-[#0e7490] dark:text-[#2ca4ab]" />
                    <span>قرآنی معانی / Attested Quranic Glosses</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {attestedGlosses.map((g, idx) => (
                      <div
                        key={`${g.ur}-${g.en}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-[#2ca4ab]/30 bg-white dark:bg-slate-900 text-xs shadow-sm"
                      >
                        {g.ur && (
                          <span className="font-semibold text-slate-800 dark:text-slate-100 font-ibm">
                            {g.ur}
                          </span>
                        )}
                        {g.ur && g.en && (
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                        )}
                        {g.en && (
                          <span dir="ltr" className="text-slate-600 dark:text-slate-300 font-app">
                            {g.en}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Verses Concordance List */}
              <div>
                <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-3 font-ibm">
                  آیاتِ مبارکہ جن میں یہ مادہ استعمال ہوا ہے:
                </h4>

                <div className="space-y-3.5">
                  {data.verses && data.verses.length > 0 ? (
                    data.verses.map((v, i) => {
                      const hasQcf = !!v.qcf_v2_text && !!v.page_madani;
                      const pageFont = v.page_madani ? getQcfFontFamily(v.page_madani, false) : undefined;

                      return (
                        <div
                          key={`${v.surah_id}:${v.ayah_number}:${i}`}
                          className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 hover:border-[#2ca4ab]/50 transition-all flex flex-col gap-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold px-2.5 py-1 rounded-xl border border-[#2ca4ab]/30 bg-[#2ca4ab]/10 text-[#0e7490] dark:text-[#2ca4ab] font-ibm">
                                سورۃ {v.surah_name_urdu}{' '}
                                <span className="font-app font-semibold">
                                  ({v.surah_id}:{v.ayah_number})
                                </span>
                              </span>

                              {v.word_code_v2 && v.page_madani ? (
                                <span
                                  className="px-2.5 py-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-[#0e7490] dark:text-[#2ca4ab] text-xl font-qcf"
                                  style={{ fontFamily: pageFont }}
                                  dangerouslySetInnerHTML={{ __html: v.word_code_v2 }}
                                />
                              ) : v.word_text ? (
                                <span
                                  className="px-2.5 py-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-[#0e7490] dark:text-[#2ca4ab] text-sm font-ibm font-bold"
                                >
                                  {v.word_text}
                                </span>
                              ) : null}
                            </div>

                            <button
                              onClick={() => {
                                onJumpToAyah(v.surah_id, v.ayah_number);
                                onClose();
                              }}
                              className="text-xs font-bold text-[#0e7490] dark:text-[#2ca4ab] hover:underline flex items-center gap-1 cursor-pointer font-ibm shrink-0"
                            >
                              <span>آیت پر جائیں ←</span>
                            </button>
                          </div>

                          <div
                            onClick={() => {
                              onJumpToAyah(v.surah_id, v.ayah_number);
                              onClose();
                            }}
                            className="text-right text-2xl leading-[2.45] text-slate-900 dark:text-slate-100 font-qcf cursor-pointer hover:text-[#0e7490] dark:hover:text-[#2ca4ab] transition-colors"
                            style={hasQcf ? { fontFamily: pageFont } : undefined}
                          >
                            {hasQcf ? (
                              <>
                                <span dangerouslySetInnerHTML={{ __html: v.qcf_v2_text! }} />
                                {v.end_code_v2 ? (
                                  <span
                                    className="ayah-end-num select-none mr-1.5 font-qcf inline-block align-middle text-[#0e7490] dark:text-[#2ca4ab]"
                                    style={{ fontFamily: pageFont }}
                                    dangerouslySetInnerHTML={{ __html: v.end_code_v2 }}
                                  />
                                ) : (
                                  <span className="ayah-end-num select-none mr-1.5">
                                    ﴿{toArabicDigits(v.ayah_number)}﴾
                                  </span>
                                )}
                              </>
                            ) : (
                              <span>{v.text_uthmani}</span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-8 text-center text-slate-400 font-ibm">
                      اس مادہ کے دیگر مقامات دستیاب نہیں ہیں۔
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
