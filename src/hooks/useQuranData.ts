import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Surah, Ayah, TafsirEntry } from '../types/quran';
import { fetchSurahs, fetchAyahs, fetchTafasir } from '../services/api';

interface UseQuranDataOptions {
  currentSurahId: number;
  setCurrentSurahId: React.Dispatch<React.SetStateAction<number>>;
  currentAyahNumber: number;
  setCurrentAyahNumber: React.Dispatch<React.SetStateAction<number>>;
  isQuranOrSarf: boolean;
  onStopAudio: () => void;
}

/**
 * Loads surah metadata, active surah ayahs and tafasir, and coordinates verse/surah
 * navigation alongside bidirectional Mushaf page-to-verse synchronization.
 */
export function useQuranData({
  currentSurahId,
  setCurrentSurahId,
  currentAyahNumber,
  setCurrentAyahNumber,
  isQuranOrSarf,
  onStopAudio
}: UseQuranDataOptions) {
  const [surahs, setSurahs] = useState<Surah[]>([]);
  const [ayahs, setAyahs] = useState<Ayah[]>([]);
  const [tafasir, setTafasir] = useState<TafsirEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeMushafPage, setActiveMushafPage] = useState<number>(1);

  // Prevents page-flip -> verse sync from overwriting activeMushafPage back in a loop
  const pageSyncOriginRef = useRef<string | null>(null);
  const pendingManualPageRef = useRef<number | null>(null);

  useEffect(() => {
    fetchSurahs().then(setSurahs).catch(console.error);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchAyahs(currentSurahId)
      .then(res => {
        if (!cancelled) {
          setAyahs(res);
          setLoading(false);
        }
      })
      .catch(err => {
        console.error(err);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentSurahId]);

  useEffect(() => {
    let cancelled = false;
    fetchTafasir(currentSurahId, currentAyahNumber)
      .then(res => {
        if (!cancelled) setTafasir(res);
      })
      .catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [currentSurahId, currentAyahNumber]);

  const currentSurah = surahs.find(s => s.id === currentSurahId);

  // Filter strictly by currentSurahId so stale ayahs from a previous surah never trigger a false page snap
  const currentAyah: Ayah | null =
    ayahs.find(a => a.surah_id === currentSurahId && a.ayah_number === currentAyahNumber) ||
    (currentAyahNumber === 0 ? null : ayahs.find(a => a.surah_id === currentSurahId) || null);

  const effectiveAyah: Ayah | null =
    currentAyah ||
    (currentAyahNumber === 0 && currentSurah
      ? {
          id: 0,
          surah_id: currentSurahId,
          ayah_number: 0,
          verse_key: `${currentSurahId}:0-intro`,
          text_uthmani: `مقدمة سورة ${currentSurah.name_arabic}`,
          text_indopak: `مقدمہ سورت ${currentSurah.name_urdu}`,
          text_tajweed: '',
          page_madani: 1,
          page_indopak: 1,
          translations: [],
          words: []
        }
      : null);

  // Sync active Mushaf page when currentAyah changes via verse/surah navigation (not page flip)
  useEffect(() => {
    if (!currentAyah?.page_madani || currentAyah.surah_id !== currentSurahId) return;
    if (pendingManualPageRef.current !== null) return;

    const verseKey = `${currentAyah.surah_id}:${currentAyah.ayah_number}`;
    if (pageSyncOriginRef.current === verseKey) {
      pageSyncOriginRef.current = null;
      return;
    }

    pageSyncOriginRef.current = null;
    setActiveMushafPage(currentAyah.page_madani);
  }, [currentAyah, currentSurahId]);

  const clearPageFlipGuards = useCallback(() => {
    pageSyncOriginRef.current = null;
    pendingManualPageRef.current = null;
  }, []);

  const handleNavigateToVerse = useCallback(
    (surahId: number, ayahNumber: number) => {
      clearPageFlipGuards();
      if (surahId !== currentSurahId) {
        onStopAudio();
        setCurrentSurahId(surahId);
      }
      setCurrentAyahNumber(ayahNumber);
      if (surahId === currentSurahId && ayahNumber === currentAyahNumber && currentAyah?.page_madani) {
        setActiveMushafPage(currentAyah.page_madani);
      }
    },
    [
      clearPageFlipGuards,
      currentSurahId,
      currentAyahNumber,
      currentAyah?.page_madani,
      onStopAudio,
      setCurrentSurahId,
      setCurrentAyahNumber
    ]
  );

  const handleSelectSurah = useCallback(
    (id: number) => {
      clearPageFlipGuards();
      setCurrentSurahId(id);
      setCurrentAyahNumber(1);
      onStopAudio();
    },
    [clearPageFlipGuards, onStopAudio, setCurrentSurahId, setCurrentAyahNumber]
  );

  const handleSelectAyah = useCallback(
    (num: number, surahId?: number) => {
      clearPageFlipGuards();
      if (surahId !== undefined && surahId !== currentSurahId) {
        onStopAudio();
        setCurrentSurahId(surahId);
      }
      const nextNum = isQuranOrSarf && num === 0 ? 1 : num;
      setCurrentAyahNumber(nextNum);
      if (
        (surahId === undefined || surahId === currentSurahId) &&
        nextNum === currentAyahNumber &&
        currentAyah?.page_madani
      ) {
        setActiveMushafPage(currentAyah.page_madani);
      }
    },
    [
      clearPageFlipGuards,
      currentSurahId,
      currentAyahNumber,
      currentAyah?.page_madani,
      isQuranOrSarf,
      onStopAudio,
      setCurrentSurahId,
      setCurrentAyahNumber
    ]
  );

  const handleNextAyah = useCallback(() => {
    if (!currentSurah) return;
    clearPageFlipGuards();
    if (currentAyahNumber < currentSurah.verses_count) {
      setCurrentAyahNumber(prev => prev + 1);
    } else if (currentSurahId < 114) {
      setCurrentSurahId(prev => prev + 1);
      setCurrentAyahNumber(isQuranOrSarf ? 1 : 0);
    }
  }, [
    clearPageFlipGuards,
    currentSurah,
    currentAyahNumber,
    currentSurahId,
    isQuranOrSarf,
    setCurrentSurahId,
    setCurrentAyahNumber
  ]);

  const handlePrevAyah = useCallback(() => {
    clearPageFlipGuards();
    const minAyah = isQuranOrSarf ? 1 : 0;
    if (currentAyahNumber > minAyah) {
      setCurrentAyahNumber(prev => prev - 1);
    } else if (currentSurahId > 1) {
      const prevSurah = surahs.find(s => s.id === currentSurahId - 1);
      if (prevSurah) {
        setCurrentSurahId(prevSurah.id);
        setCurrentAyahNumber(prevSurah.verses_count);
      }
    }
  }, [
    clearPageFlipGuards,
    currentAyahNumber,
    currentSurahId,
    surahs,
    isQuranOrSarf,
    setCurrentSurahId,
    setCurrentAyahNumber
  ]);

  const handlePrevSurah = useCallback(() => {
    if (currentSurahId > 1) {
      clearPageFlipGuards();
      setCurrentSurahId(prev => prev - 1);
      setCurrentAyahNumber(1);
      onStopAudio();
    }
  }, [clearPageFlipGuards, currentSurahId, onStopAudio, setCurrentSurahId, setCurrentAyahNumber]);

  const handleNextSurah = useCallback(() => {
    if (currentSurahId < 114) {
      clearPageFlipGuards();
      setCurrentSurahId(prev => prev + 1);
      setCurrentAyahNumber(1);
      onStopAudio();
    }
  }, [clearPageFlipGuards, currentSurahId, onStopAudio, setCurrentSurahId, setCurrentAyahNumber]);

  const handleSyncPageVerse = useCallback(
    (sId: number, aNum: number) => {
      pendingManualPageRef.current = null;
      pageSyncOriginRef.current = `${sId}:${aNum}`;
      setCurrentSurahId(prev => (prev !== sId ? sId : prev));
      setCurrentAyahNumber(aNum);
    },
    [setCurrentSurahId, setCurrentAyahNumber]
  );

  const handleMushafPageChange = useCallback((newPage: number) => {
    if (pendingManualPageRef.current !== null && newPage !== pendingManualPageRef.current) {
      return;
    }
    setActiveMushafPage(newPage);
  }, []);

  const handleSelectPage = useCallback(
    (page: number) => {
      const clamped = Math.min(604, Math.max(1, page));
      setActiveMushafPage(prev => {
        if (prev === clamped) return prev;
        if (currentAyah?.page_madani !== clamped) {
          pendingManualPageRef.current = clamped;
        }
        return clamped;
      });
    },
    [currentAyah?.page_madani]
  );

  const handleStepPage = useCallback((delta: number) => {
    pendingManualPageRef.current = null;
    setActiveMushafPage(prev => Math.min(604, Math.max(1, prev + delta)));
  }, []);

  return {
    surahs,
    ayahs,
    tafasir,
    loading,
    activeMushafPage,
    handleMushafPageChange,
    handleSelectPage,
    handleStepPage,
    handleSyncPageVerse,
    currentSurah,
    currentAyah,
    effectiveAyah,
    handleNavigateToVerse,
    handleSelectSurah,
    handleSelectAyah,
    handleNextAyah,
    handlePrevAyah,
    handlePrevSurah,
    handleNextSurah
  };
}

export type QuranDataState = ReturnType<typeof useQuranData>;
