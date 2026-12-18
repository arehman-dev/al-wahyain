import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DB_PATH = path.join(ROOT_DIR, 'data', 'quran_study.db');
const MANIFEST_PATH = path.join(ROOT_DIR, 'manifests', 'raw.sha256');
const SOURCES_PATH = path.join(ROOT_DIR, 'SOURCES.yaml');
const SNAPSHOT_DIR = path.join(ROOT_DIR, 'raw', 'local-snapshots');

const EDITION_TO_AUTHOR_ID = {
  'trans-ur-jalandhari': 'jalandhari',
  'trans-ur-junagarhi': 'junagarhi',
  'trans-ur-mahmud-hasan': 'mahmud_hasan',
  'trans-ur-taqi-usmani': 'taqi_usmani',
  'trans-ur-maududi': 'maududi',
  'trans-ur-israr-ahmad': 'israr_ahmad',
  'trans-en-sahih-intl': 'sahih_intl',
  'trans-en-taqi-usmani': 'taqi_usmani_en',
  'trans-en-abdel-haleem': 'abdel_haleem'
};

const EDITION_TO_TAFSIR_SLUG = {
  'tafsir-ur-tafheem': 'tafheem',
  'tafsir-ur-maarif': 'maarif',
  'tafsir-ur-ibn-kathir': 'ibn_kathir',
  'tafsir-ur-bayan-ul-quran': 'bayan_ul_quran',
  'tafsir-ur-tayseer': 'tayseer',
  'tafsir-ur-saadi': 'saadi'
};

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function ensureBaselineProvenanceRows(db) {
  const metaRelPath = 'raw/tanzil/2026-12-16/quran-data.xml';
  const metaAbsPath = path.join(ROOT_DIR, metaRelPath);
  if (!fs.existsSync(metaAbsPath)) {
    throw new Error(`Missing tracked Tanzil metadata XML: ${metaRelPath}`);
  }
  const metaSha = sha256File(metaAbsPath);

  const upsertSql = [
    'INSERT INTO corpus_provenance (',
    '  edition_id, corpus_type, title, author, source_url, pinned_version,',
    '  licence, redistributable, raw_path, raw_sha256, record_count, verified_at',
    ') VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    'ON CONFLICT(edition_id) DO UPDATE SET',
    '  raw_path = COALESCE(corpus_provenance.raw_path, excluded.raw_path),',
    '  raw_sha256 = COALESCE(corpus_provenance.raw_sha256, excluded.raw_sha256),',
    '  record_count = excluded.record_count'
  ].join('\n');

  const upsert = db.prepare(upsertSql);
  upsert.run(
    'tanzil-quran-metadata-xml',
    'metadata',
    'Tanzil Quran Metadata XML (Suras, Juzs, Hizbs, Manzils, Rukus, Pages, Sajdas)',
    'Tanzil Project',
    'https://tanzil.net/res/text/metadata/quran-data.xml',
    '1.0',
    'CC BY 3.0 (Tier A Redistributable - Tanzil Project Metadata)',
    1,
    metaRelPath,
    metaSha,
    1566,
    '2026-12-17'
  );

  upsert.run(
    'quran-indopak-15line-v4',
    'quran_text',
    'Indo-Pak Nastaleeq Quran Text (Quran.Foundation API v4)',
    'Quran.Foundation',
    'https://api.quran.com/api/v4/quran/verses/indopak',
    'quran.com-api-v4',
    'Quran.Foundation API Terms of Service',
    1,
    null,
    null,
    6236,
    '2026-12-16'
  );
}

function querySnapshotRecords(db, row) {
  const { edition_id: editionId, corpus_type: corpusType } = row;

  if (corpusType === 'translation') {
    const authorId =
      EDITION_TO_AUTHOR_ID[editionId] ||
      editionId.replace(/^trans-(?:ur|en)-/, '').replace(/-/g, '_');
    const sql = [
      'SELECT surah_id, ayah_number, author_id, author_name, language, text, resource_id',
      'FROM translations WHERE author_id = ?',
      'ORDER BY surah_id ASC, ayah_number ASC, id ASC'
    ].join(' ');
    return db.prepare(sql).all(authorId);
  }

  if (corpusType === 'tafsir') {
    const slug = EDITION_TO_TAFSIR_SLUG[editionId];
    if (!slug) {
      throw new Error(`Unknown tafsir edition_id: ${editionId}`);
    }
    const sql = [
      'SELECT tafsir_slug, tafsir_name, author_name, surah_id, ayah_from, ayah_to,',
      '  title, content_html, footnotes_json, source_attribution, source_url',
      'FROM tafasir WHERE tafsir_slug = ?',
      'ORDER BY surah_id ASC, ayah_from ASC, ayah_to ASC, id ASC'
    ].join(' ');
    return db.prepare(sql).all(slug);
  }

  if (corpusType === 'irab' && editionId === 'irab-ur-ahmed-yar') {
    const sql = [
      'SELECT surah_id, ayah_start, ayah_end, title_ur, url, content_html',
      'FROM urdu_irab_ahmedyar',
      'ORDER BY surah_id ASC, ayah_start ASC, ayah_end ASC, id ASC'
    ].join(' ');
    return db.prepare(sql).all();
  }

  if (corpusType === 'quran_text' && editionId === 'quran-indopak-15line-v4') {
    const sql = [
      'SELECT surah_id, ayah_number, verse_key, text_indopak',
      'FROM ayahs ORDER BY surah_id ASC, ayah_number ASC'
    ].join(' ');
    return db.prepare(sql).all();
  }

  throw new Error(`Unsupported snapshot corpus_type=${corpusType} (${editionId})`);
}

function writeReadOnlyJsonl(absPath, records) {
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  if (fs.existsSync(absPath)) {
    fs.chmodSync(absPath, 0o644);
  }
  const content = records.map((rec) => JSON.stringify(rec)).join('\n') + '\n';
  fs.writeFileSync(absPath, content, 'utf8');
  fs.chmodSync(absPath, 0o444);
}

function writeRawManifest(provRows) {
  const byPath = new Map();
  for (const row of provRows) {
    if (!row.raw_path || !row.raw_sha256) continue;
    byPath.set(row.raw_path, row.raw_sha256);
  }
  const sortedPaths = [...byPath.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const body = sortedPaths.map((p) => `${byPath.get(p)}  ${p}`).join('\n') + '\n';
  fs.writeFileSync(MANIFEST_PATH, body, 'utf8');
  return sortedPaths.length;
}

function syncSourcesYaml(provRows) {
  const byEdition = new Map(provRows.map((r) => [r.edition_id, r]));
  const lines = fs.readFileSync(SOURCES_PATH, 'utf8').split(/\r?\n/);
  let currentEdition = null;

  const updated = lines.map((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('- edition_id:')) {
      currentEdition = trimmed
        .slice('- edition_id:'.length)
        .trim()
        .replace(/^["']|["']$/g, '');
      return line;
    }
    if (!currentEdition || !byEdition.has(currentEdition)) {
      return line;
    }
    const prov = byEdition.get(currentEdition);
    if (/^\s+raw_path:\s*/.test(line)) {
      return `    raw_path: "${prov.raw_path}"`;
    }
    if (/^\s+sha256:\s*/.test(line)) {
      return `    sha256: "${prov.raw_sha256}"`;
    }
    return line;
  });

  fs.writeFileSync(SOURCES_PATH, updated.join('\n'), 'utf8');
}

export function snapshotLocalRawSources() {
  if (!fs.existsSync(DB_PATH)) {
    throw new Error(`Database not found: ${DB_PATH}`);
  }
  fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });

  const db = new DatabaseSync(DB_PATH);
  try {
    ensureBaselineProvenanceRows(db);
    const rows = db.prepare('SELECT * FROM corpus_provenance ORDER BY edition_id ASC').all();
    const updateProv = db.prepare(
      'UPDATE corpus_provenance SET raw_path = ?, raw_sha256 = ? WHERE edition_id = ?'
    );

    let snapshotted = 0;
    let verifiedExisting = 0;

    for (const row of rows) {
      const existingAbs = row.raw_path ? path.join(ROOT_DIR, row.raw_path) : null;
      if (existingAbs && fs.existsSync(existingAbs)) {
        const digest = sha256File(existingAbs);
        if (digest !== row.raw_sha256) {
          updateProv.run(row.raw_path, digest, row.edition_id);
        }
        verifiedExisting++;
        continue;
      }

      const records = querySnapshotRecords(db, row);
      if (records.length === 0) {
        throw new Error(`Exported 0 records for ${row.edition_id}`);
      }
      const relPath = `raw/local-snapshots/${row.edition_id}.jsonl`;
      const absPath = path.join(ROOT_DIR, relPath);
      writeReadOnlyJsonl(absPath, records);
      const digest = sha256File(absPath);
      updateProv.run(relPath, digest, row.edition_id);
      snapshotted++;
    }

    const nullCount = db
      .prepare(
        'SELECT COUNT(*) AS c FROM corpus_provenance WHERE raw_path IS NULL OR raw_sha256 IS NULL'
      )
      .get().c;
    if (nullCount !== 0) {
      throw new Error(`Expected 0 unpinned corpus_provenance rows, got ${nullCount}`);
    }

    const finalRows = db.prepare('SELECT * FROM corpus_provenance ORDER BY edition_id ASC').all();
    const manifestCount = writeRawManifest(finalRows);
    syncSourcesYaml(finalRows);

    return {
      totalProvenance: finalRows.length,
      snapshotted,
      verifiedExisting,
      manifestCount,
      nullCount
    };
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = snapshotLocalRawSources();
  console.log(JSON.stringify(res, null, 2));
}
