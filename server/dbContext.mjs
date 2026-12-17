import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { verifySacredTextIntegrity } from './sacredTextVerifier.mjs';

const USER_TABLES_SQL = `
  CREATE TABLE IF NOT EXISTS bookmarks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    surah_id INTEGER NOT NULL,
    ayah_number INTEGER NOT NULL,
    verse_key TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(surah_id, ayah_number)
  );

  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    surah_id INTEGER NOT NULL,
    ayah_number INTEGER NOT NULL,
    verse_key TEXT NOT NULL,
    note_text TEXT NOT NULL,
    tags TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(surah_id, ayah_number)
  );

  CREATE TABLE IF NOT EXISTS highlights (
    id TEXT PRIMARY KEY,
    surah_id INTEGER NOT NULL,
    ayah_number INTEGER NOT NULL,
    verse_key TEXT NOT NULL,
    tafsir_slug TEXT NOT NULL,
    text TEXT NOT NULL,
    color TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`;

/**
 * Open read-only `corpusDb`, writable `userDb` (with `corpus_db` attached `?mode=ro`),
 * run the startup sacred text integrity verifier, and return a `close()` cleanup handle.
 */
export function createDbContext(config) {
  fs.mkdirSync(path.dirname(config.userDbPath), { recursive: true });
  fs.mkdirSync(path.join(config.audioDir, 'alafasy'), { recursive: true });

  let corpusDb = null;
  let corpusOpenError = null;
  try {
    corpusDb =
      config.corpusDbPath === ':memory:'
        ? new DatabaseSync(config.corpusDbPath)
        : new DatabaseSync(config.corpusDbPath, { readOnly: true });
    corpusDb.exec(`
      PRAGMA mmap_size = 268435456;
      PRAGMA temp_store = MEMORY;
      PRAGMA cache_size = -64000;
    `);
  } catch (err) {
    corpusOpenError = err.message;
    corpusDb = null;
  }

  let userDb = null;
  try {
    userDb = new DatabaseSync(config.userDbPath);
    if (corpusDb && config.corpusDbPath !== ':memory:') {
      const corpusUri = pathToFileURL(path.resolve(config.corpusDbPath)).href + '?mode=ro';
      const escapedCorpusUri = corpusUri.replace(/'/g, "''");
      userDb.exec(`ATTACH DATABASE '${escapedCorpusUri}' AS corpus_db;`);
    }
    userDb.exec(USER_TABLES_SQL);
  } catch (err) {
    console.warn('User DB initialization notice:', err.message);
  }

  const integrityState = verifySacredTextIntegrity(corpusDb);
  if (corpusOpenError) {
    integrityState.ok = false;
    integrityState.errors.unshift(`Failed opening corpus DB read-only: ${corpusOpenError}`);
  }
  if (!integrityState.ok) {
    console.error('Sacred Text Integrity Gate FAILED:', integrityState.errors);
  }

  const close = () => {
    try {
      corpusDb?.close();
    } catch {}
    try {
      userDb?.close();
    } catch {}
  };

  return { corpusDb, userDb, integrityState, close };
}
