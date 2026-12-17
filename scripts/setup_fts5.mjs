import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DB_PATH = path.join(__dirname, '..', 'data', 'quran_study.db');

export function rebuildFts5(db) {
  console.log('Setting up SQLite FTS5 Full-Text Search tables...');

  db.exec('DROP TABLE IF EXISTS ayahs_fts;');
  db.exec([
    'CREATE VIRTUAL TABLE ayahs_fts USING fts5(',
    '  surah_id UNINDEXED,',
    '  ayah_number UNINDEXED,',
    '  verse_key,',
    '  text_uthmani,',
    '  text_tanzil_uthmani,',
    '  text_clean,',
    '  text_indopak,',
    '  translations_text,',
    "  tokenize = 'unicode61 remove_diacritics 2'",
    ');'
  ].join('\n'));

  db.exec('DROP TABLE IF EXISTS tafasir_fts;');
  db.exec([
    'CREATE VIRTUAL TABLE tafasir_fts USING fts5(',
    '  surah_id UNINDEXED,',
    '  ayah_from UNINDEXED,',
    '  ayah_to UNINDEXED,',
    '  tafsir_slug UNINDEXED,',
    '  tafsir_name,',
    '  author_name,',
    '  content_text,',
    "  tokenize = 'unicode61 remove_diacritics 2'",
    ');'
  ].join('\n'));

  console.log('Populating ayahs_fts...');
  const ayahs = db.prepare(`
    SELECT id, surah_id, ayah_number, verse_key,
           text_uthmani, COALESCE(text_tanzil_uthmani, '') AS text_tanzil_uthmani,
           COALESCE(text_clean, '') AS text_clean, text_indopak
    FROM ayahs
    ORDER BY surah_id ASC, ayah_number ASC
  `).all();

  const allTranslations = db.prepare(
    'SELECT surah_id, ayah_number, text FROM translations ORDER BY surah_id ASC, ayah_number ASC, id ASC'
  ).all();

  const transByAyah = new Map();
  for (const t of allTranslations) {
    const k = `${t.surah_id}:${t.ayah_number}`;
    if (!transByAyah.has(k)) transByAyah.set(k, []);
    transByAyah.get(k).push(t.text);
  }

  const insertAyahFts = db.prepare(`
    INSERT INTO ayahs_fts (
      surah_id, ayah_number, verse_key,
      text_uthmani, text_tanzil_uthmani, text_clean, text_indopak, translations_text
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN TRANSACTION');
  for (const a of ayahs) {
    const k = `${a.surah_id}:${a.ayah_number}`;
    const tText = (transByAyah.get(k) || []).join(' ');
    insertAyahFts.run(
      a.surah_id,
      a.ayah_number,
      a.verse_key,
      a.text_uthmani,
      a.text_tanzil_uthmani,
      a.text_clean,
      a.text_indopak,
      tText
    );
  }
  db.exec('COMMIT');
  console.log(`✓ Populated ayahs_fts with ${ayahs.length} verses.`);

  console.log('Populating tafasir_fts...');
  const allTafasir = db.prepare(
    'SELECT surah_id, ayah_from, ayah_to, tafsir_slug, tafsir_name, author_name, content_html FROM tafasir'
  ).all();
  const insertTafasirFts = db.prepare(`
    INSERT INTO tafasir_fts (
      surah_id, ayah_from, ayah_to, tafsir_slug, tafsir_name, author_name, content_text
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN TRANSACTION');
  let tCount = 0;
  for (const t of allTafasir) {
    const cleanContent = (t.content_html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    insertTafasirFts.run(
      t.surah_id,
      t.ayah_from,
      t.ayah_to,
      t.tafsir_slug,
      t.tafsir_name,
      t.author_name,
      cleanContent
    );
    tCount++;
  }
  db.exec('COMMIT');
  console.log(`✓ Populated tafasir_fts with ${tCount} commentary entries.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = new DatabaseSync(DEFAULT_DB_PATH);
  rebuildFts5(db);
  const sampleAyah = db.prepare(
    "SELECT verse_key FROM ayahs_fts WHERE ayahs_fts MATCH ? LIMIT 3"
  ).all('"بسم"');
  console.log('Sample FTS5 match for بسم:', sampleAyah);
  db.close();
}
