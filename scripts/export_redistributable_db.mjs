import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rebuildFts5 } from './setup_fts5.mjs';
import { verifySacredTextIntegrity } from '../server/sacredTextVerifier.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');
const DEFAULT_SOURCE_DB = path.join(ROOT_DIR, 'data', 'quran_study.db');
const DEFAULT_OUTPUT_DB = path.join(ROOT_DIR, 'release', 'quran_study.public.db');

const EDITION_TO_AUTHOR_ID = {
  'trans-ur-jalandhari': 'jalandhari',
  'trans-ur-junagarhi': 'junagarhi',
  'trans-ur-mahmud-hasan': 'mahmud_hasan',
  'trans-ur-taqi-usmani': 'taqi_usmani',
  'trans-en-taqi-usmani': 'taqi_usmani_en',
  'trans-ur-maududi': 'maududi',
  'trans-ur-israr-ahmad': 'israr_ahmad',
  'trans-en-sahih-intl': 'sahih_intl',
  'trans-en-abdel-haleem': 'abdel_haleem'
};

function resolveAuthorId(editionId) {
  if (EDITION_TO_AUTHOR_ID[editionId]) {
    return EDITION_TO_AUTHOR_ID[editionId];
  }
  return String(editionId || '')
    .replace(/^trans-(?:ur|en)-/, '')
    .replace(/-/g, '_');
}

function makePlaceholders(items) {
  return items.map(() => '?').join(', ');
}

function tableExists(db, name) {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(name);
  return Boolean(row);
}

/**
 * Build a redistributable public copy of the corpus DB by stripping Tier D
 * non-redistributable translations, tafasir, surah introductions, and Urdu I'rab,
 * rebuilding FTS5 indexes, compacting via VACUUM, and verifying sacred integrity.
 */
export function exportRedistributableDb(
  outputPath = DEFAULT_OUTPUT_DB,
  sourcePath = DEFAULT_SOURCE_DB
) {
  const resolvedSource = path.resolve(sourcePath);
  const resolvedOutput = path.resolve(outputPath);

  if (!fs.existsSync(resolvedSource)) {
    throw new Error(`Source corpus DB not found: ${resolvedSource}`);
  }
  if (resolvedSource === resolvedOutput) {
    throw new Error('Output path must differ from source corpus DB path');
  }

  fs.mkdirSync(path.dirname(resolvedOutput), { recursive: true });
  const tempOutput = `${resolvedOutput}.tmp-${process.pid}`;
  if (fs.existsSync(tempOutput)) {
    fs.rmSync(tempOutput, { force: true });
  }

  fs.copyFileSync(resolvedSource, tempOutput);

  let db = null;
  try {
    db = new DatabaseSync(tempOutput);

    const nonRedistRows = db
      .prepare('SELECT edition_id, corpus_type FROM corpus_provenance WHERE redistributable = 0')
      .all();
    const redistTransRows = db
      .prepare(
        "SELECT edition_id FROM corpus_provenance WHERE corpus_type = 'translation' AND redistributable = 1"
      )
      .all();

    const blockedAuthors = nonRedistRows
      .filter((r) => r.corpus_type === 'translation')
      .map((r) => resolveAuthorId(r.edition_id));
    const allowedAuthors = redistTransRows.map((r) => resolveAuthorId(r.edition_id));

    db.exec('BEGIN TRANSACTION');
    if (blockedAuthors.length > 0) {
      db.prepare(
        `DELETE FROM translations WHERE author_id IN (${makePlaceholders(blockedAuthors)})`
      ).run(...blockedAuthors);
    }
    if (allowedAuthors.length > 0) {
      db.prepare(
        `DELETE FROM translations WHERE author_id NOT IN (${makePlaceholders(allowedAuthors)})`
      ).run(...allowedAuthors);
    }

    for (const tierDTable of ['tafasir', 'surah_introductions', 'urdu_irab_ahmedyar']) {
      if (tableExists(db, tierDTable)) {
        db.exec(`DELETE FROM ${tierDTable};`);
      }
    }

    db.exec('DELETE FROM corpus_provenance WHERE redistributable = 0;');
    db.exec('COMMIT');

    rebuildFts5(db);
    db.exec('VACUUM;');

    const integrity = verifySacredTextIntegrity(db);
    if (!integrity.ok) {
      throw new Error(`Sacred text integrity failed: ${integrity.errors.join('; ')}`);
    }

    const remainingTrans = db
      .prepare('SELECT author_id, COUNT(*) AS c FROM translations GROUP BY author_id ORDER BY author_id')
      .all();
    const remainingProv = db
      .prepare('SELECT edition_id, redistributable FROM corpus_provenance ORDER BY rowid ASC')
      .all();

    db.close();
    db = null;

    if (fs.existsSync(resolvedOutput)) {
      fs.rmSync(resolvedOutput, { force: true });
    }
    fs.renameSync(tempOutput, resolvedOutput);

    return {
      outputPath: resolvedOutput,
      integrity,
      remainingTranslations: remainingTrans,
      remainingProvenance: remainingProv
    };
  } catch (err) {
    if (db) {
      try {
        db.close();
      } catch {}
    }
    if (fs.existsSync(tempOutput)) {
      fs.rmSync(tempOutput, { force: true });
    }
    throw err;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cliOutput = process.argv[2] || DEFAULT_OUTPUT_DB;
  const result = exportRedistributableDb(cliOutput);
  console.log(`Exported public corpus DB: ${result.outputPath}`);
  console.log(`Integrity OK: ${result.integrity.ok} (${result.integrity.ayahCount} ayahs)`);
  console.log('Retained translations:', result.remainingTranslations);
  console.log(`Retained provenance rows: ${result.remainingProvenance.length}`);
}
