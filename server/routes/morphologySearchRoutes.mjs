import {
  parseLexicalQuery,
  executeLexicalSearch,
  getAutocompleteSuggestions
} from '../lexicalSearch.mjs';
import { buildAyahDependencyTree } from '../corpusTreebank.mjs';
import { errorResponse, extractSnippet, jsonResponse } from '../httpUtils.mjs';

const GLOSS_COLUMN_ALLOWLIST = new Set(['translation_ur', 'translation_en']);

/**
 * Compute up to `maxItems` distinct attested word-by-word glosses for `rootKey`
 * from the read-only `words` table without mutating the database.
 */
function getAttestedRootGlosses(corpusDb, rootKey, column, joiner, maxItems = 6) {
  if (!GLOSS_COLUMN_ALLOWLIST.has(column)) {
    throw new Error(`Invalid gloss column: ${column}`);
  }
  const rows = corpusDb
    .prepare(`
      SELECT TRIM(${column}) AS gloss, COUNT(*) AS freq
      FROM words
      WHERE root = ? AND ${column} IS NOT NULL AND TRIM(${column}) != ''
      GROUP BY TRIM(${column})
      ORDER BY freq DESC, LENGTH(TRIM(${column})) ASC
      LIMIT 24
    `)
    .all(rootKey);

  const seen = new Set();
  const glosses = [];
  for (const r of rows) {
    const clean = String(r.gloss || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length > 64) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    glosses.push(clean);
    if (glosses.length >= maxItems) break;
  }
  return glosses.length > 0 ? glosses.join(joiner) : null;
}

function enrichRootWithAttestedGlosses(corpusDb, rootRow, rootQuery, versesCount) {
  const base = rootRow
    ? { ...rootRow }
    : {
        root: rootQuery,
        root_arabic: rootQuery,
        meanings_ur: null,
        meanings_en: null,
        occurrences_count: versesCount
      };

  const needsUr = base.meanings_ur === null || base.meanings_ur === undefined || base.meanings_ur === '';
  const needsEn = base.meanings_en === null || base.meanings_en === undefined || base.meanings_en === '';
  const canonicalRoot = base.root || rootQuery;

  let attestedUr = null;
  let attestedEn = null;
  if (needsUr || needsEn) {
    attestedUr = getAttestedRootGlosses(corpusDb, canonicalRoot, 'translation_ur', ' ، ', 6);
    attestedEn = getAttestedRootGlosses(corpusDb, canonicalRoot, 'translation_en', ', ', 6);
  }

  const usedAttested = (needsUr && Boolean(attestedUr)) || (needsEn && Boolean(attestedEn));
  return {
    ...base,
    attested_meanings_ur: attestedUr,
    attested_meanings_en: attestedEn,
    meanings_ur: needsUr ? attestedUr : base.meanings_ur,
    meanings_en: needsEn ? attestedEn : base.meanings_en,
    meanings_source: usedAttested
      ? 'attested_wbw'
      : rootRow && (rootRow.meanings_ur || rootRow.meanings_en)
        ? 'lexicon'
        : null
  };
}

function handleQuranSearch(req, res, parsedUrl, corpusDb) {
  const q = (parsedUrl.searchParams.get('q') || '').trim();
  if (!q || q.length < 2) {
    jsonResponse(res, [], 200, req);
    return;
  }

  try {
    const safeQuery = `"${q.replace(/"/g, '')}"`;
    const ftsRows = corpusDb
      .prepare(`
        SELECT
          f.surah_id,
          s.name_urdu as surah_name_urdu,
          s.name_arabic as surah_name_arabic,
          s.name_simple as surah_name_simple,
          f.ayah_number,
          f.verse_key,
          f.text_uthmani,
          f.text_indopak,
          f.translations_text
        FROM ayahs_fts f
        JOIN surahs s ON f.surah_id = s.id
        WHERE ayahs_fts MATCH ?
        ORDER BY rank
        LIMIT 60
      `)
      .all(safeQuery);

    if (ftsRows.length > 0) {
      const results = ftsRows.map((r) => {
        let translationText = '';
        if (r.translations_text) {
          const parts = r.translations_text.split(/(?<=[۔.])/g);
          translationText =
            parts.find((p) => p.toLowerCase().includes(q.toLowerCase())) ||
            parts[0] ||
            r.translations_text.slice(0, 160);
        }
        return {
          surah_id: r.surah_id,
          surah_name_urdu: r.surah_name_urdu,
          surah_name_arabic: r.surah_name_arabic,
          surah_name_simple: r.surah_name_simple,
          ayah_number: r.ayah_number,
          verse_key: r.verse_key,
          text_uthmani: r.text_uthmani,
          text_indopak: r.text_indopak,
          translation_text: translationText.trim(),
          author_name: 'FTS5'
        };
      });
      jsonResponse(res, results, 200, req);
      return;
    }
  } catch (err) {
    console.warn('FTS ayah search fallback to LIKE:', err.message);
  }

  const pattern = `%${q}%`;
  const results = corpusDb
    .prepare(`
      SELECT
        t.surah_id,
        s.name_urdu as surah_name_urdu,
        s.name_arabic as surah_name_arabic,
        s.name_simple as surah_name_simple,
        t.ayah_number,
        a.verse_key,
        a.text_uthmani,
        a.text_indopak,
        t.text as translation_text,
        t.author_name
      FROM translations t
      JOIN surahs s ON t.surah_id = s.id
      JOIN ayahs a ON (t.surah_id = a.surah_id AND t.ayah_number = a.ayah_number)
      WHERE t.text LIKE ? OR a.text_uthmani LIKE ? OR a.text_indopak LIKE ?
      GROUP BY t.surah_id, t.ayah_number
      LIMIT 60
    `)
    .all(pattern, pattern, pattern);

  jsonResponse(res, results, 200, req);
}

function handleTafsirSearch(req, res, parsedUrl, corpusDb) {
  const q = (parsedUrl.searchParams.get('q') || '').trim();
  if (!q || q.length < 2) {
    jsonResponse(res, [], 200, req);
    return;
  }

  try {
    const safeQuery = `"${q.replace(/"/g, '')}"`;
    const ftsRows = corpusDb
      .prepare(`
        SELECT
          f.rowid as id,
          f.surah_id,
          s.name_urdu as surah_name_urdu,
          f.ayah_from,
          f.ayah_to,
          f.tafsir_slug,
          f.tafsir_name,
          f.author_name,
          snippet(tafasir_fts, 6, '<b>', '</b>', '...', 25) as snippet
        FROM tafasir_fts f
        JOIN surahs s ON f.surah_id = s.id
        WHERE tafasir_fts MATCH ?
        ORDER BY rank
        LIMIT 50
      `)
      .all(safeQuery);

    if (ftsRows.length > 0) {
      jsonResponse(res, ftsRows, 200, req);
      return;
    }
  } catch (err) {
    console.warn('FTS tafsir search fallback to LIKE:', err.message);
  }

  const pattern = `%${q}%`;
  const rows = corpusDb
    .prepare(`
      SELECT
        tf.id,
        tf.surah_id,
        s.name_urdu as surah_name_urdu,
        tf.ayah_from,
        tf.ayah_to,
        tf.tafsir_slug,
        tf.tafsir_name,
        tf.author_name,
        tf.content_html
      FROM tafasir tf
      JOIN surahs s ON tf.surah_id = s.id
      WHERE tf.content_html LIKE ?
      LIMIT 50
    `)
    .all(pattern);

  const results = rows.map((r) => ({
    id: r.id,
    surah_id: r.surah_id,
    surah_name_urdu: r.surah_name_urdu,
    ayah_from: r.ayah_from,
    ayah_to: r.ayah_to,
    tafsir_slug: r.tafsir_slug,
    tafsir_name: r.tafsir_name,
    author_name: r.author_name,
    snippet: extractSnippet(r.content_html, q, 220)
  }));
  jsonResponse(res, results, 200, req);
}

/**
 * Handle root explorer, corpus treebank, lexical search, autocomplete/suggest, and FTS5 search.
 * Returns `true` if the request was handled.
 */
export function handleMorphologySearchRoutes(req, res, { rawPathname, parsedUrl, corpusDb }) {
  if (req.method !== 'GET') return false;

  const rootMatch = rawPathname.match(/^\/api\/roots\/(.+)$/);
  if (rootMatch) {
    let rootQuery;
    try {
      rootQuery = decodeURIComponent(rootMatch[1]);
    } catch {
      errorResponse(res, 400, 'Malformed URL encoding', req);
      return true;
    }
    const rootRow = corpusDb
      .prepare('SELECT * FROM roots WHERE root = ? OR root_arabic = ?')
      .get(rootQuery, rootQuery);

    const verses = corpusDb
      .prepare(`
        SELECT
          w.surah_id,
          s.name_urdu as surah_name_urdu,
          w.ayah_number,
          a.text_uthmani,
          w.text_uthmani as word_text,
          a.page_madani,
          a.end_code_v2,
          w.code_v2 as word_code_v2,
          (
            SELECT GROUP_CONCAT(code_v2, ' ')
            FROM (
              SELECT code_v2
              FROM words w2
              WHERE w2.surah_id = w.surah_id AND w2.ayah_number = w.ayah_number
              ORDER BY w2.position ASC
            )
          ) as qcf_v2_text
        FROM words w
        JOIN surahs s ON w.surah_id = s.id
        JOIN ayahs a ON (w.surah_id = a.surah_id AND w.ayah_number = a.ayah_number)
        WHERE w.root = ?
        GROUP BY w.surah_id, w.ayah_number
        ORDER BY w.surah_id, w.ayah_number ASC
        LIMIT 50
      `)
      .all(rootQuery);

    const enrichedRoot = enrichRootWithAttestedGlosses(corpusDb, rootRow, rootQuery, verses.length);
    jsonResponse(res, { root: enrichedRoot, verses }, 200, req);
    return true;
  }

  const treebankMatch = rawPathname.match(/^\/api\/treebank\/(\d+)\/(\d+)$/);
  if (treebankMatch) {
    const surahId = parseInt(treebankMatch[1], 10);
    const ayahNumber = parseInt(treebankMatch[2], 10);
    const words = corpusDb
      .prepare(`
        SELECT surah_id, ayah_number, position, text_uthmani, root, lemma, pos_tag, grammar_details, translation_ur, translation_en
        FROM words
        WHERE surah_id = ? AND ayah_number = ?
        ORDER BY position ASC
      `)
      .all(surahId, ayahNumber);
    const tree = buildAyahDependencyTree(words, { db: corpusDb, surahId, ayahNumber });
    jsonResponse(res, { surah_id: surahId, ayah_number: ayahNumber, ...tree }, 200, req);
    return true;
  }

  if (rawPathname === '/api/search/lexical' || rawPathname === '/api/lexical-search') {
    const q = (parsedUrl.searchParams.get('q') || '').trim();
    const strict = parsedUrl.searchParams.get('strict') === '1';
    const rawLimit = parseInt(parsedUrl.searchParams.get('limit') || '60', 10);
    const rawOffset = parseInt(parsedUrl.searchParams.get('offset') || '0', 10);
    const limit = Math.min(100, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 60));
    const offset = Math.max(0, Number.isFinite(rawOffset) ? rawOffset : 0);

    if (!q) {
      jsonResponse(res, { total: 0, results: [], dispersion: [] }, 200, req);
      return true;
    }
    const parsedSpec = parseLexicalQuery(q, strict);
    const searchResult = executeLexicalSearch(corpusDb, parsedSpec, limit, offset);
    jsonResponse(res, { query: q, spec: parsedSpec, ...searchResult }, 200, req);
    return true;
  }

  if (rawPathname === '/api/search/autocomplete' || rawPathname === '/api/search/suggest') {
    const q = (parsedUrl.searchParams.get('q') || '').trim();
    if (!q) {
      jsonResponse(res, { surahs: [], roots: [], words: [] }, 200, req);
      return true;
    }
    jsonResponse(res, getAutocompleteSuggestions(corpusDb, q, 8), 200, req);
    return true;
  }

  if (rawPathname === '/api/search/quran') {
    handleQuranSearch(req, res, parsedUrl, corpusDb);
    return true;
  }

  if (rawPathname === '/api/search/tafsir') {
    handleTafsirSearch(req, res, parsedUrl, corpusDb);
    return true;
  }

  return false;
}
