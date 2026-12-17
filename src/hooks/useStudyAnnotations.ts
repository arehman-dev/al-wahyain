import { useState, useEffect, useCallback } from 'react';
import {
  Ayah,
  Bookmark,
  AyahNote,
  TafsirHighlight,
  HighlightColor
} from '../types/quran';
import {
  fetchBookmarks,
  addBookmark,
  removeBookmark,
  fetchNotes,
  fetchHighlights,
  saveHighlight,
  deleteHighlight
} from '../services/api';

interface UseStudyAnnotationsOptions {
  currentSurahId: number;
  currentAyahNumber: number;
  currentAyah: Ayah | null;
}

/**
 * Manages user study annotations (bookmarks, notes presence, and tafsir highlights)
 * backed by the local user SQLite database.
 */
export function useStudyAnnotations({
  currentSurahId,
  currentAyahNumber,
  currentAyah
}: UseStudyAnnotationsOptions) {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [notes, setNotes] = useState<AyahNote[]>([]);
  const [highlights, setHighlights] = useState<TafsirHighlight[]>([]);

  const reloadStudyData = useCallback(() => {
    fetchBookmarks().then(setBookmarks).catch(console.error);
    fetchNotes().then(setNotes).catch(console.error);
    fetchHighlights().then(setHighlights).catch(console.error);
  }, []);

  useEffect(() => {
    reloadStudyData();
  }, [reloadStudyData]);

  const isAyahBookmarked = useCallback(
    (num: number) => bookmarks.some(b => b.surah_id === currentSurahId && b.ayah_number === num),
    [bookmarks, currentSurahId]
  );

  const isCurrentAyahBookmarked = isAyahBookmarked(currentAyahNumber);
  const hasCurrentAyahNote = notes.some(
    n => n.surah_id === currentSurahId && n.ayah_number === currentAyahNumber
  );

  const toggleBookmarkForVerse = useCallback(
    async (surahId: number, ayahNumber: number, verseKey: string) => {
      const exists = bookmarks.some(
        b => b.surah_id === surahId && b.ayah_number === ayahNumber
      );
      try {
        if (exists) {
          await removeBookmark(surahId, ayahNumber);
          setBookmarks(prev =>
            prev.filter(b => !(b.surah_id === surahId && b.ayah_number === ayahNumber))
          );
        } else {
          await addBookmark(surahId, ayahNumber, verseKey);
          reloadStudyData();
        }
      } catch (err) {
        console.error(err);
      }
    },
    [bookmarks, reloadStudyData]
  );

  const handleToggleBookmark = useCallback(async () => {
    if (!currentAyah && currentAyahNumber !== 0) return;
    const verseKey =
      currentAyahNumber === 0
        ? `${currentSurahId}:0-intro`
        : currentAyah?.verse_key || `${currentSurahId}:${currentAyahNumber}`;
    await toggleBookmarkForVerse(currentSurahId, currentAyahNumber, verseKey);
  }, [currentAyah, currentAyahNumber, currentSurahId, toggleBookmarkForVerse]);

  const handleToggleAyahBookmark = useCallback(
    async (ayah: Ayah) => {
      await toggleBookmarkForVerse(currentSurahId, ayah.ayah_number, ayah.verse_key);
    },
    [currentSurahId, toggleBookmarkForVerse]
  );

  const handleAddHighlight = useCallback(
    async (text: string, color: HighlightColor, tafsirSlug: string = 'general') => {
      if (!currentAyah && currentAyahNumber !== 0) return;
      const newHl: Omit<TafsirHighlight, 'created_at'> = {
        id: `hl_${Date.now()}`,
        surah_id: currentSurahId,
        ayah_number: currentAyahNumber,
        verse_key:
          currentAyahNumber === 0
            ? `${currentSurahId}:0-intro`
            : currentAyah?.verse_key || `${currentSurahId}:${currentAyahNumber}`,
        tafsir_slug: tafsirSlug,
        text: text.trim(),
        color
      };
      try {
        await saveHighlight(newHl);
        reloadStudyData();
      } catch (err) {
        console.error(err);
      }
    },
    [currentAyah, currentAyahNumber, currentSurahId, reloadStudyData]
  );

  const handleDeleteHighlight = useCallback(async (id: string) => {
    try {
      await deleteHighlight(id);
      setHighlights(prev => prev.filter(h => h.id !== id));
    } catch (err) {
      console.error(err);
    }
  }, []);

  return {
    bookmarks,
    notes,
    highlights,
    reloadStudyData,
    isAyahBookmarked,
    isCurrentAyahBookmarked,
    hasCurrentAyahNote,
    handleToggleBookmark,
    handleToggleAyahBookmark,
    handleAddHighlight,
    handleDeleteHighlight
  };
}

export type StudyAnnotationsState = ReturnType<typeof useStudyAnnotations>;
