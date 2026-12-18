import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT_DIR = path.join(__dirname, '..');

const CANONICAL_EDITION = 'tanzil-uthmani-v1.1';
const EXPECTED_AYAH_COUNT = 6236;
const PINNED_TANZIL_CANONICAL_SHA256 =
  'a0d9cd3755df1570c14a3a2c226b401ede4e4d12df44655f5873c0e1924bdd38';

// Known mapping from pinned Tanzil raw file SHA-256 (with Tanzil copyright header/footer)
// to the stripped 6,236-line `${surah}|${ayah}|${text}\n` canonical payload SHA-256,
// used only when running in a packaged desktop distribution without `raw/` on disk.
const PINNED_RAW_TO_CANONICAL_SHA256 = new Map([
  [
    'bf4f57b968d03f4131c070b1e285da9be0e0a108a21c910e872801ca273312c8',
    PINNED_TANZIL_CANONICAL_SHA256
  ]
]);

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function parseTanzilCanonicalPayload(fileContent) {
  const cleaned = fileContent.replace(/^\uFEFF/, '');
  const lines = cleaned.split('\n');
  let payload = '';
  let lineCount = 0;
  const parseErrors = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].replace(/\r$/, '');
    if (!trimmed.trim() || trimmed.startsWith('#')) {
      continue;
    }
    const firstPipe = trimmed.indexOf('|');
    const secondPipe = firstPipe !== -1 ? trimmed.indexOf('|', firstPipe + 1) : -1;
    if (firstPipe === -1 || secondPipe === -1) {
      parseErrors.push(`Malformed Tanzil line ${i + 1}`);
      continue;
    }
    const s = Number(trimmed.slice(0, firstPipe).trim());
    const a = Number(trimmed.slice(firstPipe + 1, secondPipe).trim());
    const text = trimmed.slice(secondPipe + 1);
    if (!Number.isInteger(s) || !Number.isInteger(a) || s < 1 || s > 114 || a < 1 || !text) {
      parseErrors.push(`Invalid Tanzil verse record at line ${i + 1}`);
      continue;
    }
    payload += `${s}|${a}|${text}\n`;
    lineCount++;
  }

  return {
    payload,
    lineCount,
    sha256: sha256Hex(Buffer.from(payload, 'utf8')),
    parseErrors
  };
}

function hasTable(db, tableName) {
  try {
    const row = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(tableName);
    return Boolean(row);
  } catch {
    return false;
  }
}

function getTableColumns(db, tableName) {
  try {
    if (!/^[a-zA-Z0-9_]+$/.test(tableName)) return new Set();
    const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
    return new Set(cols.map((c) => c.name));
  } catch {
    return new Set();
  }
}

/**
 * Startup & Gate G2 Fixity Verifier (Proposal 1 §9).
 * Verifies every file listed in `manifests/raw.sha256` byte-for-byte,
 * parses the canonical Tanzil Uthmani source, and compares its SHA-256
 * against all 6,236 rows of `ayahs.text_tanzil_uthmani` in SQLite.
 * Never mutates the database.
 */
export function verifySacredTextIntegrity(db, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const checkedAt = new Date().toISOString();
  const errors = [];
  let rawFilesChecked = 0;
  let ayahCount = 0;
  let canonicalSha256 = null;

  const rawBaseDir = path.resolve(opts.rawBaseDir || DEFAULT_ROOT_DIR);
  const rawDirExists = fs.existsSync(path.join(rawBaseDir, 'raw'));
  const explicitManifest = opts.manifestPath || process.env.SACRED_MANIFEST_PATH;
  const manifestPath = path.resolve(
    explicitManifest ||
      (opts.rawBaseDir
        ? fs.existsSync(path.join(rawBaseDir, 'manifests', 'raw.sha256')) || !rawDirExists
          ? path.join(rawBaseDir, 'manifests', 'raw.sha256')
          : path.join(DEFAULT_ROOT_DIR, 'manifests', 'raw.sha256')
        : path.join(DEFAULT_ROOT_DIR, 'manifests', 'raw.sha256'))
  );

  let expectedCanonicalSha256 = null;
  const manifestExists = fs.existsSync(manifestPath);

  if (manifestExists) {
    let manifestContent = '';
    let manifestReadOk = false;
    try {
      manifestContent = fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, '');
      manifestReadOk = true;
    } catch (err) {
      errors.push(`Failed to read manifest at ${manifestPath}: ${err.message}`);
    }

    const entries = [];
    if (manifestReadOk) {
      const lines = manifestContent.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].replace(/\r$/, '').trim();
        if (!line || line.startsWith('#')) continue;
        const match = /^([a-fA-F0-9]{64})\s+\*?(.+)$/.exec(line);
        if (!match) {
          errors.push(`Malformed manifest entry at line ${i + 1}: ${line}`);
          continue;
        }
        entries.push({
          expectedSha256: match[1].toLowerCase(),
          relPath: match[2].trim()
        });
      }

      if (entries.length === 0) {
        errors.push(`Manifest ${manifestPath} contains no file checksums`);
      }
    }

    let tanzilFilePath = null;

    for (const entry of entries) {
      const targetPath = path.resolve(rawBaseDir, entry.relPath);
      if (targetPath !== rawBaseDir && !targetPath.startsWith(rawBaseDir + path.sep)) {
        errors.push(`Manifest path escapes rawBaseDir: ${entry.relPath}`);
        continue;
      }

      const normRelPath = entry.relPath.replace(/\\/g, '/');
      if (!fs.existsSync(targetPath)) {
        if (
          normRelPath.startsWith('raw/translations/') ||
          normRelPath.startsWith('raw/local-snapshots/')
        ) {
          continue;
        }
        errors.push(`Missing raw corpus file listed in manifest: ${entry.relPath}`);
        continue;
      }

      try {
        const buf = fs.readFileSync(targetPath);
        const actualFileSha256 = sha256Hex(buf);
        rawFilesChecked++;
        if (actualFileSha256 !== entry.expectedSha256) {
          errors.push(
            `SHA-256 fixity mismatch for ${entry.relPath}: expected ${entry.expectedSha256}, got ${actualFileSha256}`
          );
        }
        if (entry.relPath.endsWith('quran-uthmani.txt')) {
          tanzilFilePath = targetPath;
        }
      } catch (err) {
        errors.push(`Failed reading raw file ${entry.relPath}: ${err.message}`);
      }
    }

    if (!tanzilFilePath) {
      const fallbackTanzil = path.join(rawBaseDir, 'raw', 'tanzil', '2026-12-16', 'quran-uthmani.txt');
      if (fs.existsSync(fallbackTanzil)) {
        tanzilFilePath = fallbackTanzil;
      }
    }

    if (!tanzilFilePath || !fs.existsSync(tanzilFilePath)) {
      errors.push('Canonical Tanzil Uthmani raw file (quran-uthmani.txt) not found');
    } else {
      try {
        const tanzilRawText = fs.readFileSync(tanzilFilePath, 'utf8');
        const parsedTanzil = parseTanzilCanonicalPayload(tanzilRawText);
        if (parsedTanzil.parseErrors.length > 0) {
          errors.push(...parsedTanzil.parseErrors);
        }
        if (parsedTanzil.lineCount !== EXPECTED_AYAH_COUNT) {
          errors.push(
            `Canonical Tanzil raw file verse count mismatch: expected ${EXPECTED_AYAH_COUNT}, got ${parsedTanzil.lineCount}`
          );
        }
        expectedCanonicalSha256 = parsedTanzil.sha256;
      } catch (err) {
        errors.push(`Failed parsing canonical Tanzil file: ${err.message}`);
      }
    }
  } else if (!rawDirExists && !explicitManifest) {
    // Packaged runtime without `raw/` on disk: fall back to verifying against `corpus_provenance`
    if (!db || typeof db.prepare !== 'function' || !hasTable(db, 'corpus_provenance')) {
      errors.push(`Manifest missing at ${manifestPath} and corpus_provenance table unavailable`);
    } else {
      try {
        const provRow = db
          .prepare(
            `SELECT * FROM corpus_provenance
             WHERE edition_id = ?
                OR edition_id = 'quran-tanzil-uthmani-v1.1'
                OR edition_id LIKE '%tanzil%'
                OR corpus_type IN ('quran', 'quran_text')
             ORDER BY CASE
               WHEN edition_id = ? THEN 0
               WHEN edition_id = 'quran-tanzil-uthmani-v1.1' THEN 1
               WHEN edition_id LIKE '%tanzil%' THEN 2
               ELSE 3
             END
             LIMIT 1`
          )
          .get(CANONICAL_EDITION, CANONICAL_EDITION);

        if (!provRow) {
          errors.push('No Tanzil Quran provenance record found in corpus_provenance');
        } else {
          if (
            provRow.record_count !== undefined &&
            provRow.record_count !== null &&
            Number(provRow.record_count) !== EXPECTED_AYAH_COUNT
          ) {
            errors.push(
              `Provenance record_count mismatch: expected ${EXPECTED_AYAH_COUNT}, got ${provRow.record_count}`
            );
          }
          const rawDigest = String(
            provRow.canonical_sha256 || provRow.raw_sha256 || provRow.sha256 || ''
          )
            .trim()
            .toLowerCase();
          if (!/^[a-f0-9]{64}$/.test(rawDigest)) {
            errors.push('Invalid or missing raw_sha256 digest in corpus_provenance');
          } else {
            const mappedCanonical = PINNED_RAW_TO_CANONICAL_SHA256.get(rawDigest);
            if (
              rawDigest !== PINNED_TANZIL_CANONICAL_SHA256 &&
              mappedCanonical !== PINNED_TANZIL_CANONICAL_SHA256
            ) {
              errors.push(`Untrusted Tanzil provenance digest in corpus_provenance: ${rawDigest}`);
            }
          }
          expectedCanonicalSha256 = PINNED_TANZIL_CANONICAL_SHA256;
        }
      } catch (err) {
        errors.push(`Failed querying corpus_provenance: ${err.message}`);
      }
    }
  } else {
    errors.push(`Sacred text manifest not found at ${manifestPath}`);
  }

  // Verify SQLite `ayahs.text_tanzil_uthmani` rows
  if (!db || typeof db.prepare !== 'function') {
    errors.push('Invalid SQLite database handle supplied to verifySacredTextIntegrity');
  } else {
    const ayahCols = getTableColumns(db, 'ayahs');
    if (!ayahCols.has('text_tanzil_uthmani')) {
      errors.push('Column ayahs.text_tanzil_uthmani is missing from corpus database');
    } else {
      try {
        const rows = db
          .prepare(
            `SELECT surah_id, ayah_number, text_tanzil_uthmani
             FROM ayahs
             ORDER BY surah_id ASC, ayah_number ASC`
          )
          .all();

        ayahCount = rows.length;
        if (ayahCount !== EXPECTED_AYAH_COUNT) {
          errors.push(
            `Database ayah count mismatch: expected ${EXPECTED_AYAH_COUNT}, found ${ayahCount}`
          );
        }

        let dbPayload = '';
        let missingTextCount = 0;
        for (const r of rows) {
          if (!r.text_tanzil_uthmani || typeof r.text_tanzil_uthmani !== 'string') {
            missingTextCount++;
          }
          dbPayload += `${r.surah_id}|${r.ayah_number}|${r.text_tanzil_uthmani ?? ''}\n`;
        }

        if (missingTextCount > 0) {
          errors.push(
            `Found ${missingTextCount} ayah rows with empty or NULL text_tanzil_uthmani`
          );
        }

        canonicalSha256 = sha256Hex(Buffer.from(dbPayload, 'utf8'));

        if (expectedCanonicalSha256 && canonicalSha256 !== expectedCanonicalSha256) {
          errors.push(
            `Database canonical text SHA-256 mismatch: expected ${expectedCanonicalSha256}, got ${canonicalSha256}`
          );
        }
      } catch (err) {
        errors.push(`Failed reading ayahs.text_tanzil_uthmani: ${err.message}`);
      }
    }
  }

  return {
    ok: errors.length === 0 && ayahCount === EXPECTED_AYAH_COUNT && Boolean(canonicalSha256),
    checkedAt,
    ayahCount,
    canonicalEdition: CANONICAL_EDITION,
    canonicalSha256,
    rawFilesChecked,
    errors
  };
}

function loadProvenanceLookup(db) {
  const byEdition = new Map();
  const byType = new Map();

  if (!db || typeof db.prepare !== 'function' || !hasTable(db, 'corpus_provenance')) {
    return { byEdition, byType };
  }

  try {
    const rows = db.prepare('SELECT * FROM corpus_provenance').all();
    for (const row of rows) {
      if (row.edition_id) {
        byEdition.set(String(row.edition_id).toLowerCase(), row);
      }
      if (row.corpus_type) {
        const key = String(row.corpus_type).toLowerCase();
        if (!byType.has(key)) byType.set(key, []);
        byType.get(key).push(row);
      }
    }
  } catch {
    // Gracefully handle missing or partial provenance schema in mock DBs
  }

  return { byEdition, byType };
}

function findTranslationProvenance(provLookup, authorId) {
  const needle = String(authorId || '').toLowerCase();
  const hyphenNeedle = needle.replace(/_/g, '-');
  if (needle) {
    if (provLookup.byEdition.has(needle)) {
      return provLookup.byEdition.get(needle);
    }
    if (needle === 'taqi_usmani_en') {
      return (
        provLookup.byEdition.get('trans-en-taqi-usmani') ||
        [...provLookup.byEdition.values()].find((r) => {
          const eid = String(r.edition_id || '').toLowerCase();
          return eid.includes('en') && eid.includes('taqi');
        }) ||
        null
      );
    }
    if (needle === 'taqi_usmani') {
      return (
        provLookup.byEdition.get('trans-ur-taqi-usmani') ||
        [...provLookup.byEdition.values()].find((r) => {
          const eid = String(r.edition_id || '').toLowerCase();
          return eid.includes('taqi') && !eid.includes('en-taqi');
        }) ||
        null
      );
    }
    for (const [editionId, row] of provLookup.byEdition.entries()) {
      if (
        editionId.includes(needle) ||
        editionId.includes(hyphenNeedle) ||
        (needle === 'jalandhari' && editionId.includes('jalandhari'))
      ) {
        return row;
      }
    }
  }
  const list = provLookup.byType.get('translation');
  return list && list.length > 0 ? list[0] : null;
}

function buildQuoteMatch(row, text, prov, fallbackEdition, fallbackSource, fallbackLicence) {
  return {
    id: row.id,
    surah_id: row.surah_id,
    ayah_number: row.ayah_number,
    verse_key: row.verse_key || `${row.surah_id}:${row.ayah_number}`,
    text,
    edition: prov?.edition_id || fallbackEdition,
    source: prov?.source_url || prov?.url || prov?.title || fallbackSource,
    licence: prov?.licence || prov?.license || fallbackLicence,
    sha256: sha256Hex(Buffer.from(text, 'utf8'))
  };
}

/**
 * Deterministic Verbatim Quote Verifier (Proposal 1 §11).
 * Performs strict verbatim (exact verse or exact literal substring) matching
 * against `ayahs` (`text_tanzil_uthmani` & `text_uthmani`) or `translations`.
 * Never paraphrases, normalizes away diacritics, or fuzzy-invents matches.
 */
export function verifyQuote(db, options = {}) {
  const { text, corpus = 'quran', surah, ayah } =
    options && typeof options === 'object' ? options : {};
  const query = typeof text === 'string' ? text.trim() : '';
  if (!query || !db || typeof db.prepare !== 'function') {
    return { matched: false, matches: [] };
  }

  const normalizedCorpus = String(corpus || 'quran').toLowerCase();
  const surahNum =
    surah !== undefined && surah !== null && surah !== '' && Number.isInteger(Number(surah))
      ? Number(surah)
      : null;
  const ayahNum =
    ayah !== undefined && ayah !== null && ayah !== '' && Number.isInteger(Number(ayah))
      ? Number(ayah)
      : null;

  const provLookup = loadProvenanceLookup(db);
  const matches = [];
  const cap = 20;

  if (normalizedCorpus === 'quran' || normalizedCorpus === 'all') {
    const ayahCols = getTableColumns(db, 'ayahs');
    const hasTanzil = ayahCols.has('text_tanzil_uthmani');
    const hasUthmani = ayahCols.has('text_uthmani');
    const idExpr = ayahCols.has('id') ? 'id' : 'rowid AS id';
    const vkExpr = ayahCols.has('verse_key')
      ? 'verse_key'
      : "CAST(surah_id AS TEXT) || ':' || CAST(ayah_number AS TEXT) AS verse_key";
    const quranProvs = [
      ...(provLookup.byType.get('quran') || []),
      ...(provLookup.byType.get('quran_text') || [])
    ];

    const tanzilProv =
      provLookup.byEdition.get(CANONICAL_EDITION) ||
      provLookup.byEdition.get('quran-tanzil-uthmani-v1.1') ||
      quranProvs.find((r) => String(r.edition_id || '').toLowerCase().includes('tanzil')) ||
      null;

    const qcomProv =
      quranProvs.find((r) => !String(r.edition_id || '').toLowerCase().includes('tanzil')) ||
      tanzilProv;

    const filterClauses = [];
    const filterParams = [];
    if (surahNum !== null) {
      filterClauses.push('surah_id = ?');
      filterParams.push(surahNum);
    }
    if (ayahNum !== null) {
      filterClauses.push('ayah_number = ?');
      filterParams.push(ayahNum);
    }
    const filterSql = filterClauses.length > 0 ? `AND ${filterClauses.join(' AND ')}` : '';

    try {
      if (hasTanzil && hasUthmani) {
        const rows = db
          .prepare(
            `SELECT ${idExpr}, surah_id, ayah_number, ${vkExpr}, text_tanzil_uthmani, text_uthmani
             FROM ayahs
             WHERE (INSTR(COALESCE(text_tanzil_uthmani, ''), ?) > 0
                OR INSTR(COALESCE(text_uthmani, ''), ?) > 0)
               ${filterSql}
             ORDER BY
               CASE
                 WHEN text_tanzil_uthmani = ? THEN 0
                 WHEN text_uthmani = ? THEN 1
                 WHEN INSTR(COALESCE(text_tanzil_uthmani, ''), ?) > 0 THEN 2
                 ELSE 3
               END,
               surah_id ASC,
               ayah_number ASC
             LIMIT ?`
          )
          .all(query, query, ...filterParams, query, query, query, cap);

        for (const r of rows) {
          const matchedTanzil =
            typeof r.text_tanzil_uthmani === 'string' && r.text_tanzil_uthmani.includes(query);
          const canonicalText = matchedTanzil
            ? r.text_tanzil_uthmani
            : r.text_uthmani || r.text_tanzil_uthmani || '';
          matches.push(
            buildQuoteMatch(
              r,
              canonicalText,
              matchedTanzil ? tanzilProv : qcomProv,
              matchedTanzil ? CANONICAL_EDITION : 'quran-uthmani',
              matchedTanzil ? 'https://tanzil.net' : 'https://quran.com',
              matchedTanzil ? 'CC BY 3.0' : 'Verify upstream licence'
            )
          );
        }
      } else if (hasTanzil || hasUthmani) {
        const col = hasTanzil ? 'text_tanzil_uthmani' : 'text_uthmani';
        const rows = db
          .prepare(
            `SELECT ${idExpr}, surah_id, ayah_number, ${vkExpr}, ${col} AS matched_text
             FROM ayahs
             WHERE INSTR(COALESCE(${col}, ''), ?) > 0
               ${filterSql}
             ORDER BY CASE WHEN ${col} = ? THEN 0 ELSE 1 END, surah_id ASC, ayah_number ASC
             LIMIT ?`
          )
          .all(query, ...filterParams, query, cap);

        for (const r of rows) {
          matches.push(
            buildQuoteMatch(
              r,
              r.matched_text || '',
              hasTanzil ? tanzilProv : qcomProv,
              hasTanzil ? CANONICAL_EDITION : 'quran-uthmani',
              hasTanzil ? 'https://tanzil.net' : 'https://quran.com',
              hasTanzil ? 'CC BY 3.0' : 'Verify upstream licence'
            )
          );
        }
      }
    } catch {
      // Gracefully return partial/empty matches if DB schema is incomplete
    }
  }

  if (
    (normalizedCorpus === 'translation' ||
      normalizedCorpus === 'translations' ||
      normalizedCorpus === 'all') &&
    matches.length < cap &&
    hasTable(db, 'translations')
  ) {
    const remaining = cap - matches.length;
    const hasAyahs = hasTable(db, 'ayahs');
    const filterClauses = [];
    const filterParams = [];
    if (surahNum !== null) {
      filterClauses.push('t.surah_id = ?');
      filterParams.push(surahNum);
    }
    if (ayahNum !== null) {
      filterClauses.push('t.ayah_number = ?');
      filterParams.push(ayahNum);
    }
    const filterSql = filterClauses.length > 0 ? `AND ${filterClauses.join(' AND ')}` : '';

    const sql = hasAyahs
      ? `SELECT
           t.id,
           t.surah_id,
           t.ayah_number,
           COALESCE(a.verse_key, CAST(t.surah_id AS TEXT) || ':' || CAST(t.ayah_number AS TEXT)) AS verse_key,
           t.text,
           t.author_id,
           t.author_name
         FROM translations t
         LEFT JOIN ayahs a ON (t.surah_id = a.surah_id AND t.ayah_number = a.ayah_number)
         WHERE INSTR(COALESCE(t.text, ''), ?) > 0
           ${filterSql}
         ORDER BY CASE WHEN t.text = ? THEN 0 ELSE 1 END, t.surah_id ASC, t.ayah_number ASC, t.id ASC
         LIMIT ?`
      : `SELECT
           t.id,
           t.surah_id,
           t.ayah_number,
           CAST(t.surah_id AS TEXT) || ':' || CAST(t.ayah_number AS TEXT) AS verse_key,
           t.text,
           t.author_id,
           t.author_name
         FROM translations t
         WHERE INSTR(COALESCE(t.text, ''), ?) > 0
           ${filterSql}
         ORDER BY CASE WHEN t.text = ? THEN 0 ELSE 1 END, t.surah_id ASC, t.ayah_number ASC, t.id ASC
         LIMIT ?`;

    try {
      const rows = db.prepare(sql).all(query, ...filterParams, query, remaining);
      for (const r of rows) {
        matches.push(
          buildQuoteMatch(
            r,
            r.text || '',
            findTranslationProvenance(provLookup, r.author_id),
            r.author_id || 'translation',
            r.author_name || 'Local Translation Corpus',
            'Verify upstream licence'
          )
        );
      }
    } catch {
      // Gracefully return partial/empty matches if DB schema is incomplete
    }
  }

  return {
    matched: matches.length > 0,
    matches: matches.slice(0, cap)
  };
}
