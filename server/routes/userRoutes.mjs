import { errorResponse, jsonResponse, parseBody, parseStrictInt } from '../httpUtils.mjs';

function validateSurahAyah(surahRaw, ayahRaw) {
  const surahId = parseStrictInt(surahRaw);
  const ayahNumber = parseStrictInt(ayahRaw);
  if (
    !Number.isInteger(surahId) ||
    surahId < 1 ||
    surahId > 114 ||
    !Number.isInteger(ayahNumber) ||
    ayahNumber < 0
  ) {
    return null;
  }
  return { surahId, ayahNumber };
}

function formatVerseKey(surahId, ayahNumber, suppliedKey) {
  return suppliedKey || (ayahNumber === 0 ? `${surahId}:0-intro` : `${surahId}:${ayahNumber}`);
}

/**
 * Handle isolated writable `userDb` routes: `/api/bookmarks`, `/api/notes`, `/api/highlights`.
 * Returns `true` if the request was handled.
 */
export async function handleUserRoutes(req, res, { rawPathname, userDb }) {
  // Bookmarks
  if (req.method === 'GET' && rawPathname === '/api/bookmarks') {
    const bookmarks = userDb
      .prepare(`
        SELECT
          b.id,
          b.surah_id,
          s.name_urdu as surah_name_urdu,
          b.ayah_number,
          b.verse_key,
          b.created_at,
          COALESCE(a.text_uthmani, 'مقدمة سورة ' || s.name_arabic) as text_uthmani,
          COALESCE(a.text_indopak, 'مقدمہ سورت ' || s.name_urdu) as text_indopak,
          (SELECT text FROM corpus_db.translations t WHERE t.surah_id = b.surah_id AND t.ayah_number = b.ayah_number AND t.author_id = 'taqi_usmani' LIMIT 1) as translation_text
        FROM bookmarks b
        JOIN corpus_db.surahs s ON b.surah_id = s.id
        LEFT JOIN corpus_db.ayahs a ON (b.surah_id = a.surah_id AND b.ayah_number = a.ayah_number)
        ORDER BY b.id DESC
      `)
      .all();
    jsonResponse(res, bookmarks, 200, req);
    return true;
  }

  if (req.method === 'POST' && rawPathname === '/api/bookmarks') {
    const body = await parseBody(req);
    const parsed = validateSurahAyah(body.surah_id, body.ayah_number);
    if (!parsed) {
      errorResponse(res, 400, 'Valid surah_id (1..114) and ayah_number required', req);
      return true;
    }
    const vk = formatVerseKey(parsed.surahId, parsed.ayahNumber, body.verse_key);
    userDb
      .prepare('INSERT OR IGNORE INTO bookmarks (surah_id, ayah_number, verse_key) VALUES (?, ?, ?)')
      .run(parsed.surahId, parsed.ayahNumber, String(vk));
    jsonResponse(res, { success: true, surah_id: parsed.surahId, ayah_number: parsed.ayahNumber }, 200, req);
    return true;
  }

  const delBmMatch = rawPathname.match(/^\/api\/bookmarks\/(\d+)\/(0-intro|\d+)$/i);
  if (req.method === 'DELETE' && delBmMatch) {
    const sId = parseInt(delBmMatch[1], 10);
    const aNum = delBmMatch[2].toLowerCase() === '0-intro' ? 0 : parseInt(delBmMatch[2], 10);
    if (sId < 1 || sId > 114) {
      errorResponse(res, 400, 'Invalid surah_id (must be 1..114)', req);
      return true;
    }
    userDb.prepare('DELETE FROM bookmarks WHERE surah_id = ? AND ayah_number = ?').run(sId, aNum);
    jsonResponse(res, { success: true }, 200, req);
    return true;
  }

  // Notes
  if (req.method === 'GET' && rawPathname === '/api/notes') {
    const notes = userDb
      .prepare(`
        SELECT
          n.id,
          n.surah_id,
          s.name_urdu as surah_name_urdu,
          n.ayah_number,
          n.verse_key,
          n.note_text,
          n.tags,
          n.updated_at,
          COALESCE(a.text_uthmani, 'مقدمة سورة ' || s.name_arabic) as text_uthmani
        FROM notes n
        JOIN corpus_db.surahs s ON n.surah_id = s.id
        LEFT JOIN corpus_db.ayahs a ON (n.surah_id = a.surah_id AND n.ayah_number = a.ayah_number)
        ORDER BY n.updated_at DESC
      `)
      .all();
    jsonResponse(res, notes, 200, req);
    return true;
  }

  if (req.method === 'POST' && rawPathname === '/api/notes') {
    const body = await parseBody(req);
    const parsed = validateSurahAyah(body.surah_id, body.ayah_number);
    if (!parsed || typeof body.note_text !== 'string') {
      errorResponse(res, 400, 'Valid surah_id (1..114), ayah_number, and note_text required', req);
      return true;
    }
    const vk = formatVerseKey(parsed.surahId, parsed.ayahNumber, body.verse_key);
    userDb
      .prepare(`
        INSERT INTO notes (surah_id, ayah_number, verse_key, note_text, tags, updated_at)
        VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(surah_id, ayah_number) DO UPDATE SET
          note_text = excluded.note_text,
          tags = excluded.tags,
          updated_at = CURRENT_TIMESTAMP
      `)
      .run(
        parsed.surahId,
        parsed.ayahNumber,
        String(vk),
        body.note_text,
        typeof body.tags === 'string' ? body.tags : ''
      );
    jsonResponse(res, { success: true, surah_id: parsed.surahId, ayah_number: parsed.ayahNumber }, 200, req);
    return true;
  }

  const delNoteMatch = rawPathname.match(/^\/api\/notes\/(\d+)\/(0-intro|\d+)$/i);
  if (req.method === 'DELETE' && delNoteMatch) {
    const sId = parseInt(delNoteMatch[1], 10);
    const aNum = delNoteMatch[2].toLowerCase() === '0-intro' ? 0 : parseInt(delNoteMatch[2], 10);
    if (sId < 1 || sId > 114) {
      errorResponse(res, 400, 'Invalid surah_id (must be 1..114)', req);
      return true;
    }
    userDb.prepare('DELETE FROM notes WHERE surah_id = ? AND ayah_number = ?').run(sId, aNum);
    jsonResponse(res, { success: true }, 200, req);
    return true;
  }

  // Highlights
  if (req.method === 'GET' && rawPathname === '/api/highlights') {
    const highlights = userDb
      .prepare(`
        SELECT
          h.id,
          h.surah_id,
          s.name_urdu as surah_name_urdu,
          h.ayah_number,
          h.verse_key,
          h.tafsir_slug,
          h.text,
          h.color,
          h.created_at
        FROM highlights h
        JOIN corpus_db.surahs s ON h.surah_id = s.id
        ORDER BY h.created_at DESC
      `)
      .all();
    jsonResponse(res, highlights, 200, req);
    return true;
  }

  if (req.method === 'POST' && rawPathname === '/api/highlights') {
    const body = await parseBody(req);
    const parsed = validateSurahAyah(body.surah_id, body.ayah_number);
    if (
      typeof body.id !== 'string' ||
      !body.id ||
      !parsed ||
      typeof body.text !== 'string' ||
      !body.text
    ) {
      errorResponse(res, 400, 'id, valid surah_id (1..114), ayah_number, and text required', req);
      return true;
    }
    const vk = formatVerseKey(parsed.surahId, parsed.ayahNumber, body.verse_key);
    userDb
      .prepare(`
        INSERT OR REPLACE INTO highlights (id, surah_id, ayah_number, verse_key, tafsir_slug, text, color, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `)
      .run(
        body.id,
        parsed.surahId,
        parsed.ayahNumber,
        String(vk),
        typeof body.tafsir_slug === 'string' && body.tafsir_slug ? body.tafsir_slug : 'general',
        body.text,
        typeof body.color === 'string' && body.color ? body.color : 'yellow'
      );
    jsonResponse(res, { success: true, id: body.id }, 200, req);
    return true;
  }

  const delHlMatch = rawPathname.match(/^\/api\/highlights\/(.+)$/);
  if (req.method === 'DELETE' && delHlMatch) {
    let hlId;
    try {
      hlId = decodeURIComponent(delHlMatch[1]);
    } catch {
      errorResponse(res, 400, 'Malformed URL encoding', req);
      return true;
    }
    userDb.prepare('DELETE FROM highlights WHERE id = ?').run(hlId);
    jsonResponse(res, { success: true }, 200, req);
    return true;
  }

  return false;
}
