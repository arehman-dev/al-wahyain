import { errorResponse, getLocalAudioUrl, jsonResponse, safeJsonParse } from '../httpUtils.mjs';

/**
 * Handle Quran surah, ayah, Mushaf page, tafsir, and Urdu I'rab endpoints.
 * Returns `true` if the request was handled.
 */
export function handleQuranContentRoutes(req, res, { rawPathname, parsedUrl, corpusDb }) {
  if (req.method !== 'GET') return false;

  if (rawPathname === '/api/surahs') {
    const rows = corpusDb.prepare('SELECT * FROM surahs ORDER BY id ASC').all();
    jsonResponse(res, rows, 200, req);
    return true;
  }

  const surahMatch = rawPathname.match(/^\/api\/surah\/(\d+)$/);
  if (surahMatch) {
    const surahId = parseInt(surahMatch[1], 10);
    const row = corpusDb.prepare('SELECT * FROM surahs WHERE id = ?').get(surahId);
    if (!row) errorResponse(res, 404, 'Surah not found', req);
    else jsonResponse(res, row, 200, req);
    return true;
  }

  const surahIntroMatch = rawPathname.match(/^\/api\/surah\/(\d+)\/intro$/);
  if (surahIntroMatch) {
    const surahId = parseInt(surahIntroMatch[1], 10);
    const surah = corpusDb.prepare('SELECT * FROM surahs WHERE id = ?').get(surahId);
    if (!surah) {
      errorResponse(res, 404, 'Surah not found', req);
      return true;
    }
    const intro = corpusDb.prepare('SELECT * FROM surah_introductions WHERE surah_id = ?').get(surahId);
    jsonResponse(res, { surah, intro: intro || null }, 200, req);
    return true;
  }

  if (rawPathname === '/api/ayahs') {
    const surahId = parseInt(parsedUrl.searchParams.get('surah') || '1', 10);
    const ayahs = corpusDb
      .prepare('SELECT * FROM ayahs WHERE surah_id = ? ORDER BY ayah_number ASC')
      .all(surahId);
    const allWords = corpusDb
      .prepare('SELECT * FROM words WHERE surah_id = ? ORDER BY ayah_number, position ASC')
      .all(surahId);
    const allTrans = corpusDb
      .prepare('SELECT * FROM translations WHERE surah_id = ? ORDER BY ayah_number, id ASC')
      .all(surahId);

    const wordsByAyah = {};
    for (const w of allWords) {
      (wordsByAyah[w.ayah_number] ||= []).push(w);
    }
    const transByAyah = {};
    for (const t of allTrans) {
      (transByAyah[t.ayah_number] ||= []).push(t);
    }

    const fullAyahs = ayahs.map((a) => ({
      ...a,
      audio_url: getLocalAudioUrl(a.surah_id, a.ayah_number),
      audio_segments: safeJsonParse(a.audio_segments, []),
      words: wordsByAyah[a.ayah_number] || [],
      translations: transByAyah[a.ayah_number] || []
    }));
    jsonResponse(res, fullAyahs, 200, req);
    return true;
  }

  const ayahMatch = rawPathname.match(/^\/api\/ayah\/(\d+)\/(\d+)$/);
  if (ayahMatch) {
    const surahId = parseInt(ayahMatch[1], 10);
    const ayahNumber = parseInt(ayahMatch[2], 10);
    const ayah = corpusDb
      .prepare('SELECT * FROM ayahs WHERE surah_id = ? AND ayah_number = ?')
      .get(surahId, ayahNumber);
    if (!ayah) {
      errorResponse(res, 404, 'Ayah not found', req);
      return true;
    }
    const words = corpusDb
      .prepare('SELECT * FROM words WHERE surah_id = ? AND ayah_number = ? ORDER BY position ASC')
      .all(surahId, ayahNumber);
    const translations = corpusDb
      .prepare('SELECT * FROM translations WHERE surah_id = ? AND ayah_number = ?')
      .all(surahId, ayahNumber);

    jsonResponse(
      res,
      {
        ...ayah,
        audio_url: getLocalAudioUrl(ayah.surah_id, ayah.ayah_number),
        audio_segments: safeJsonParse(ayah.audio_segments, []),
        words,
        translations
      },
      200,
      req
    );
    return true;
  }

  const pageMatch = rawPathname.match(/^\/api\/page\/(\d+)$/);
  if (pageMatch) {
    const pageNumber = parseInt(pageMatch[1], 10);
    const words = corpusDb
      .prepare(`
        SELECT w.*, s.name_arabic as surah_name_arabic, s.name_urdu as surah_name_urdu
        FROM words w
        JOIN surahs s ON w.surah_id = s.id
        WHERE w.page_number = ?
        ORDER BY w.line_number ASC, w.surah_id ASC, w.ayah_number ASC, w.position ASC
      `)
      .all(pageNumber);

    const lines = {};
    const wordsByVerseKey = {};
    for (const w of words) {
      (lines[w.line_number] ||= []).push(w);
      (wordsByVerseKey[`${w.surah_id}:${w.ayah_number}`] ||= []).push(w);
    }

    const rawVerses = corpusDb
      .prepare(`
        SELECT a.*, s.name_arabic as surah_name_arabic, s.name_urdu as surah_name_urdu
        FROM ayahs a
        JOIN surahs s ON a.surah_id = s.id
        WHERE a.page_madani = ?
        ORDER BY a.surah_id ASC, a.ayah_number ASC
      `)
      .all(pageNumber);

    const verses = rawVerses.map((v) => ({
      ...v,
      audio_url: getLocalAudioUrl(v.surah_id, v.ayah_number),
      words: wordsByVerseKey[`${v.surah_id}:${v.ayah_number}`] || []
    }));

    jsonResponse(res, { page_number: pageNumber, lines, verses, words_count: words.length }, 200, req);
    return true;
  }

  const tafsirMatch = rawPathname.match(/^\/api\/tafasir\/(\d+)\/(0-intro|\d+)$/i);
  if (tafsirMatch) {
    const surahId = parseInt(tafsirMatch[1], 10);
    const ayahNumber = tafsirMatch[2].toLowerCase() === '0-intro' ? 0 : parseInt(tafsirMatch[2], 10);
    const rows = corpusDb
      .prepare(`
        SELECT * FROM tafasir
        WHERE surah_id = ? AND ayah_from <= ? AND ayah_to >= ?
        ORDER BY id ASC
      `)
      .all(surahId, ayahNumber, ayahNumber);
    jsonResponse(res, rows, 200, req);
    return true;
  }

  const irabMatch = rawPathname.match(/^\/api\/irab\/(\d+)\/(\d+)$/);
  if (irabMatch) {
    const surahId = parseInt(irabMatch[1], 10);
    const ayahNumber = parseInt(irabMatch[2], 10);
    const row = corpusDb
      .prepare(`
        SELECT id, surah_id, ayah_start, ayah_end, title_ur, url, content_html
        FROM urdu_irab_ahmedyar
        WHERE surah_id = ? AND ? >= ayah_start AND ? <= ayah_end
        ORDER BY (ayah_end - ayah_start) ASC
        LIMIT 1
      `)
      .get(surahId, ayahNumber, ayahNumber);
    jsonResponse(res, { surah_id: surahId, ayah_number: ayahNumber, has_entry: !!row, entry: row || null }, 200, req);
    return true;
  }

  return false;
}
