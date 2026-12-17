import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import { verifySacredTextIntegrity, verifyQuote } from '../server/sacredTextVerifier.mjs';
import { generateSarfParadigms } from '../server/corpusTreebank.mjs';
import { normalizeArabic } from '../server/arabicNormalizer.mjs';
import { parseMorphologyCorpus } from '../scripts/rebuild_sacred_integrity.mjs';
import { rebuildFts5 } from '../scripts/setup_fts5.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const CORPUS_DB_PATH = path.join(ROOT_DIR, 'data', 'quran_study.db');
const HAS_LOCAL_CORPUS_DB = fs.existsSync(CORPUS_DB_PATH);
const SKIP_NO_LOCAL_DB = !HAS_LOCAL_CORPUS_DB && 'Local corpus DB not present in CI';

const MANIFEST_PATH = path.join(ROOT_DIR, 'manifests', 'raw.sha256');
const TANZIL_PATH = path.join(ROOT_DIR, 'raw', 'tanzil', '2026-12-16', 'quran-uthmani.txt');
const TANZIL_METADATA_PATH = path.join(ROOT_DIR, 'raw', 'tanzil', '2026-12-16', 'quran-data.xml');
const LEEDS_MORPHOLOGY_PATH = path.join(ROOT_DIR, 'raw', 'leeds-corpus', 'v0.4', 'morphology.txt');
const SCHEMA_PATH = path.join(ROOT_DIR, 'scripts', 'schema.sql');

const TRACKED_RAW_PATHS = [
  'raw/leeds-corpus/v0.4/morphology.txt',
  'raw/quran-foundation/2026-12-16/quran-uthmani.json',
  'raw/tanzil/2026-12-16/quran-data.xml',
  'raw/tanzil/2026-12-16/quran-uthmani.txt'
];

const PREFIX_POS_TAGS = [
  'أداة تعريف',
  'أداة تعریف',
  'حرف عطف',
  'حرف جر',
  'حرف استئناف',
  'لام التوكيد',
  'لام التعليل',
  'حرف استقبال'
];

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function parseManifestEntries(manifestPath) {
  const raw = fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, '');
  const entries = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^([a-fA-F0-9]{64})\s+\*?(.+)$/.exec(line);
    assert.ok(match, `Malformed manifest line: ${line}`);
    entries.push({
      sha256: match[1].toLowerCase(),
      relPath: match[2].trim()
    });
  }
  return entries;
}

function parseTanzilFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const verses = [];
  const byKey = new Map();
  const surahs = new Set();

  for (const rawLine of content.split('\n')) {
    const line = rawLine.replace(/\r$/, '');
    if (!line.trim() || line.startsWith('#')) continue;
    const p1 = line.indexOf('|');
    const p2 = p1 !== -1 ? line.indexOf('|', p1 + 1) : -1;
    assert.ok(p1 !== -1 && p2 !== -1, `Malformed Tanzil line: ${line}`);
    const surahId = Number(line.slice(0, p1));
    const ayahNumber = Number(line.slice(p1 + 1, p2));
    const text = line.slice(p2 + 1);
    assert.ok(Number.isInteger(surahId) && surahId >= 1 && surahId <= 114);
    assert.ok(Number.isInteger(ayahNumber) && ayahNumber >= 1);
    assert.ok(text.length > 0);
    const verseKey = `${surahId}:${ayahNumber}`;
    verses.push({ surahId, ayahNumber, verseKey, text });
    byKey.set(verseKey, text);
    surahs.add(surahId);
  }

  return { verses, byKey, surahs };
}

function parseTanzilMetadataXml(xmlText) {
  const clean = xmlText.replace(/^\uFEFF/, '').trim();
  assert.match(clean, /^<\?xml\s+version="1\.0"[^?]*\?>/i, 'quran-data.xml must begin with an XML declaration');

  const body = clean
    .replace(/^<\?xml[^?]*\?>\s*/i, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const stack = [];
  const tagCounts = new Map();
  const tagRe = /<(\/?)([A-Za-z_][A-Za-z0-9_-]*)([^>]*?)(\/?)>/g;
  let match;

  while ((match = tagRe.exec(body)) !== null) {
    const isClosing = match[1] === '/';
    const tagName = match[2];
    const isSelfClosing = match[4] === '/';

    if (isClosing) {
      assert.ok(!isSelfClosing, `Invalid closing self-closed tag </${tagName}/>`);
      const expected = stack.pop();
      assert.equal(expected, tagName, `Mismatched XML closing tag </${tagName}> (expected </${expected}>)`);
    } else {
      tagCounts.set(tagName, (tagCounts.get(tagName) || 0) + 1);
      if (!isSelfClosing) {
        stack.push(tagName);
      }
    }
  }

  assert.equal(stack.length, 0, `Unclosed XML tags in quran-data.xml: ${stack.join(', ')}`);

  for (const sectionTag of ['quran', 'suras', 'rukus', 'hizbs', 'juzs', 'sajdas', 'pages']) {
    assert.equal(
      tagCounts.get(sectionTag),
      1,
      `Expected exactly 1 <${sectionTag}> section in quran-data.xml`
    );
    assert.ok(
      new RegExp(`<${sectionTag}[\\s>]`).test(body) && body.includes(`</${sectionTag}>`),
      `Missing balanced <${sectionTag}>...</${sectionTag}> element in quran-data.xml`
    );
  }

  return {
    suras: tagCounts.get('sura') || 0,
    rukus: tagCounts.get('ruku') || 0,
    quarters: tagCounts.get('quarter') || 0,
    juzs: tagCounts.get('juz') || 0,
    sajdas: tagCounts.get('sajda') || 0,
    pages: tagCounts.get('page') || 0
  };
}

function listScriptFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '__pycache__' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listScriptFiles(full));
    } else if (/\.(mjs|js|py)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results.sort();
}

function findLongPythonStringLiterals(source, maxLen) {
  const violations = [];
  let i = 0;
  let line = 1;

  while (i < source.length) {
    const ch = source[i];
    if (ch === '\n') {
      line++;
      i++;
      continue;
    }
    if (ch === '#') {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }

    // Optional Python string prefix (r, u, f, b, rf, fr, rb, br)
    let quoteStart = i;
    if (/[rRuUfFbB]/.test(ch)) {
      if (source[i + 1] === '"' || source[i + 1] === "'") {
        quoteStart = i + 1;
      } else if (/[rRuUfFbB]/.test(source[i + 1] || '') && (source[i + 2] === '"' || source[i + 2] === "'")) {
        quoteStart = i + 2;
      }
    }

    const qChar = source[quoteStart];
    if (
      (qChar === '"' || qChar === "'") &&
      (quoteStart === i || i === 0 || !/[A-Za-z0-9_]/.test(source[i - 1]))
    ) {
      const isTriple = source.slice(quoteStart, quoteStart + 3) === qChar.repeat(3);
      const delimLen = isTriple ? 3 : 1;
      const startLine = line;
      let j = quoteStart + delimLen;
      let len = 0;

      while (j < source.length) {
        const c = source[j];
        if (c === '\\') {
          if (source[j + 1] === '\n') line++;
          len += 2;
          j += 2;
          continue;
        }
        if (isTriple) {
          if (source.slice(j, j + 3) === qChar.repeat(3)) {
            j += 3;
            break;
          }
          if (c === '\n') line++;
          len++;
          j++;
        } else {
          if (c === qChar || c === '\n') {
            if (c === '\n') line++;
            j++;
            break;
          }
          len++;
          j++;
        }
      }

      if (len > maxLen) {
        violations.push({ line: startLine, length: len });
      }
      i = j;
      continue;
    }

    i++;
  }

  return violations;
}

function findLongJsStringLiterals(source, maxLen) {
  const violations = [];
  let i = 0;
  let line = 1;
  let expectRegex = true;

  const scanTemplate = (startPos) => {
    const startLine = line;
    let literalLen = 0;
    let pos = startPos + 1;
    while (pos < source.length) {
      const c = source[pos];
      if (c === '\\') {
        if (source[pos + 1] === '\n') line++;
        literalLen += 2;
        pos += 2;
        continue;
      }
      if (c === '`') {
        if (literalLen > maxLen) {
          violations.push({ line: startLine, length: literalLen });
        }
        return pos + 1;
      }
      if (c === '$' && source[pos + 1] === '{') {
        pos += 2;
        let depth = 1;
        while (pos < source.length && depth > 0) {
          const inner = source[pos];
          if (inner === '\n') {
            line++;
            pos++;
          } else if (inner === '{') {
            depth++;
            pos++;
          } else if (inner === '}') {
            depth--;
            pos++;
          } else if (inner === '"' || inner === "'") {
            pos = scanQuoted(pos, inner);
          } else if (inner === '`') {
            pos = scanTemplate(pos);
          } else if (inner === '/' && source[pos + 1] === '/') {
            while (pos < source.length && source[pos] !== '\n') pos++;
          } else if (inner === '/' && source[pos + 1] === '*') {
            pos += 2;
            while (pos < source.length && !(source[pos] === '*' && source[pos + 1] === '/')) {
              if (source[pos] === '\n') line++;
              pos++;
            }
            pos += 2;
          } else {
            pos++;
          }
        }
        continue;
      }
      if (c === '\n') line++;
      literalLen++;
      pos++;
    }
    if (literalLen > maxLen) {
      violations.push({ line: startLine, length: literalLen });
    }
    return pos;
  };

  const scanQuoted = (startPos, quote) => {
    const startLine = line;
    let literalLen = 0;
    let pos = startPos + 1;
    while (pos < source.length) {
      const c = source[pos];
      if (c === '\\') {
        if (source[pos + 1] === '\n') line++;
        literalLen += 2;
        pos += 2;
        continue;
      }
      if (c === quote || c === '\n') {
        if (c === '\n') line++;
        pos++;
        break;
      }
      literalLen++;
      pos++;
    }
    if (literalLen > maxLen) {
      violations.push({ line: startLine, length: literalLen });
    }
    return pos;
  };

  while (i < source.length) {
    const ch = source[i];
    if (ch === '\n') {
      line++;
      i++;
      continue;
    }
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') line++;
        i++;
      }
      i += 2;
      continue;
    }
    if (ch === '/' && expectRegex) {
      i++;
      let inClass = false;
      while (i < source.length) {
        const rc = source[i];
        if (rc === '\\') {
          i += 2;
          continue;
        }
        if (rc === '[') inClass = true;
        else if (rc === ']') inClass = false;
        else if (rc === '/' && !inClass) {
          i++;
          break;
        } else if (rc === '\n') {
          line++;
          i++;
          break;
        }
        i++;
      }
      while (i < source.length && /[a-zA-Z]/.test(source[i])) i++;
      expectRegex = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      i = scanQuoted(i, ch);
      expectRegex = false;
      continue;
    }
    if (ch === '`') {
      i = scanTemplate(i);
      expectRegex = false;
      continue;
    }
    if ('([{=,:;!&|?+-*%^~<>'.includes(ch)) {
      expectRegex = true;
      i++;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let end = i + 1;
      while (end < source.length && /[A-Za-z0-9_$]/.test(source[end])) end++;
      const ident = source.slice(i, end);
      expectRegex = ['return', 'case', 'throw', 'typeof', 'void', 'delete', 'in', 'of', 'else', 'do', 'yield', 'await'].includes(ident);
      i = end;
      continue;
    }
    expectRegex = false;
    i++;
  }

  return violations;
}

function createTanzilFixtureDb(verses) {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE surahs (
      id INTEGER PRIMARY KEY,
      name_arabic TEXT NOT NULL,
      name_simple TEXT NOT NULL,
      name_urdu TEXT NOT NULL,
      revelation_place TEXT NOT NULL,
      verses_count INTEGER NOT NULL,
      page_start INTEGER NOT NULL,
      page_end INTEGER NOT NULL
    );
    CREATE TABLE ayahs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      surah_id INTEGER NOT NULL,
      ayah_number INTEGER NOT NULL,
      verse_key TEXT NOT NULL UNIQUE,
      text_uthmani TEXT NOT NULL,
      text_tanzil_uthmani TEXT NOT NULL
    );
    CREATE TABLE corpus_provenance (
      edition_id TEXT PRIMARY KEY,
      corpus_type TEXT NOT NULL,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      source_url TEXT NOT NULL,
      pinned_version TEXT NOT NULL,
      licence TEXT NOT NULL,
      redistributable INTEGER NOT NULL,
      raw_path TEXT,
      raw_sha256 TEXT,
      record_count INTEGER NOT NULL,
      verified_at TEXT NOT NULL
    );
  `);

  const insertAyah = db.prepare(
    'INSERT INTO ayahs (surah_id, ayah_number, verse_key, text_uthmani, text_tanzil_uthmani) VALUES (?, ?, ?, ?, ?)'
  );
  db.exec('BEGIN');
  for (const v of verses) {
    insertAyah.run(v.surahId, v.ayahNumber, v.verseKey, v.text, v.text);
  }
  db.exec('COMMIT');

  db.prepare(
    `INSERT INTO corpus_provenance (
      edition_id, corpus_type, title, author, source_url, pinned_version, licence,
      redistributable, raw_path, raw_sha256, record_count, verified_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'quran-tanzil-uthmani-v1.1',
    'quran',
    'Tanzil Quran Text (Uthmani)',
    'Tanzil Project',
    'https://tanzil.net',
    '1.1',
    'CC BY 3.0 (Verbatim Only)',
    1,
    'raw/tanzil/2026-12-16/quran-uthmani.txt',
    sha256File(TANZIL_PATH),
    verses.length,
    '2026-12-16T00:00:00Z'
  );

  return db;
}

function writeTrackedOnlyManifest(tmpDir) {
  const entries = parseManifestEntries(MANIFEST_PATH).filter((e) =>
    fs.existsSync(path.join(ROOT_DIR, e.relPath))
  );
  const manifestPath = path.join(tmpDir, 'tracked-raw.sha256');
  const body = entries.map((e) => `${e.sha256}  ${e.relPath}`).join('\n') + '\n';
  fs.writeFileSync(manifestPath, body, 'utf8');
  return manifestPath;
}

function openReadOnlyCorpusDb() {
  return new DatabaseSync(CORPUS_DB_PATH, { readOnly: true });
}

test('Gate G1: Governance files exist, no long script string literals, and DB provenance/no-generated checks', async (t) => {
  await t.test('required governance & manifest files exist and are non-empty', () => {
    const requiredFiles = [
      'SOURCES.yaml',
      'LICENSE',
      'NOTICE.md',
      'docs/DESIGN_MAP.md',
      'manifests/raw.sha256'
    ];
    for (const relPath of requiredFiles) {
      const fullPath = path.join(ROOT_DIR, relPath);
      assert.ok(fs.existsSync(fullPath), `Missing required file: ${relPath}`);
      const content = fs.readFileSync(fullPath, 'utf8').trim();
      assert.ok(content.length > 0, `File must be non-empty: ${relPath}`);
    }
  });

  await t.test('no .mjs/.js/.py file in scripts/ embeds a string literal > 300 characters', () => {
    const scriptsDir = path.join(ROOT_DIR, 'scripts');
    const files = listScriptFiles(scriptsDir);
    assert.ok(files.length > 0, 'Expected script files in scripts/');

    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      const violations = file.endsWith('.py')
        ? findLongPythonStringLiterals(src, 300)
        : findLongJsStringLiterals(src, 300);
      assert.deepEqual(
        violations,
        [],
        `Found string literal > 300 chars in ${path.relative(ROOT_DIR, file)}: ${JSON.stringify(violations)}`
      );
    }
  });

  await t.test(
    'Local DB: words has 0 translation_ur_2 / translation_en_2 and corpus_provenance >= 15 valid rows',
    { skip: SKIP_NO_LOCAL_DB },
    () => {
      const db = openReadOnlyCorpusDb();
      try {
        const ur2 = db
          .prepare('SELECT COUNT(*) AS c FROM words WHERE translation_ur_2 IS NOT NULL')
          .get().c;
        const en2 = db
          .prepare('SELECT COUNT(*) AS c FROM words WHERE translation_en_2 IS NOT NULL')
          .get().c;
        assert.equal(ur2, 0, 'words.translation_ur_2 must have 0 non-null rows');
        assert.equal(en2, 0, 'words.translation_en_2 must have 0 non-null rows');

        const provRows = db
          .prepare('SELECT edition_id, source_url, pinned_version, licence FROM corpus_provenance')
          .all();
        assert.ok(
          provRows.length >= 15,
          `Expected >= 15 corpus_provenance rows, got ${provRows.length}`
        );
        for (const row of provRows) {
          assert.ok(String(row.edition_id || '').trim().length > 0, 'Empty edition_id');
          assert.ok(String(row.source_url || '').trim().length > 0, `Empty source_url for ${row.edition_id}`);
          assert.ok(String(row.pinned_version || '').trim().length > 0, `Empty pinned_version for ${row.edition_id}`);
          assert.ok(String(row.licence || '').trim().length > 0, `Empty licence for ${row.edition_id}`);
        }
      } finally {
        db.close();
      }
    }
  );
});

test('Gate G2: Raw SHA-256 Fixity matches manifests/raw.sha256', () => {
  const entries = parseManifestEntries(MANIFEST_PATH);
  assert.equal(entries.length, 6, 'manifests/raw.sha256 must list all 6 pinned raw files');

  assert.ok(
    fs.existsSync(TANZIL_METADATA_PATH),
    'Missing raw/tanzil/2026-12-16/quran-data.xml'
  );
  parseTanzilMetadataXml(fs.readFileSync(TANZIL_METADATA_PATH, 'utf8'));

  const manifestPaths = new Set(entries.map((e) => e.relPath));
  for (const tracked of TRACKED_RAW_PATHS) {
    assert.ok(manifestPaths.has(tracked), `Tracked raw file missing from manifest: ${tracked}`);
    assert.ok(
      fs.existsSync(path.join(ROOT_DIR, tracked)),
      `Tracked raw file missing on disk: ${tracked}`
    );
  }

  for (const entry of entries) {
    const absPath = path.join(ROOT_DIR, entry.relPath);
    if (HAS_LOCAL_CORPUS_DB) {
      assert.ok(fs.existsSync(absPath), `Raw file missing locally: ${entry.relPath}`);
    } else if (!fs.existsSync(absPath)) {
      // Gitignored raw/translations/* are absent in GitHub Actions CI
      assert.ok(
        entry.relPath.startsWith('raw/translations/'),
        `Non-gitignored manifest file missing in CI: ${entry.relPath}`
      );
      continue;
    }
    const actualSha = sha256File(absPath);
    assert.equal(actualSha, entry.sha256, `SHA-256 mismatch for ${entry.relPath}`);
  }
});

test('Gate G3 & G5: Tanzil round-trip, canonical spot checks, verifier & fail-closed proof', async (t) => {
  const tanzil = parseTanzilFile(TANZIL_PATH);

  await t.test('raw Tanzil file parses to 114 surahs & 6,236 verses with verbatim canonical spot checks', () => {
    assert.equal(tanzil.surahs.size, 114, 'Expected 114 surahs');
    assert.equal(tanzil.verses.length, 6236, 'Expected 6,236 verses');

    assert.equal(
      tanzil.byKey.get('1:1'),
      'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'
    );
    assert.equal(
      tanzil.byKey.get('2:255'),
      'ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ لَا تَأْخُذُهُۥ سِنَةٌ وَلَا نَوْمٌ لَّهُۥ مَا فِى ٱلسَّمَٰوَٰتِ وَمَا فِى ٱلْأَرْضِ مَن ذَا ٱلَّذِى يَشْفَعُ عِندَهُۥٓ إِلَّا بِإِذْنِهِۦ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ وَلَا يُحِيطُونَ بِشَىْءٍ مِّنْ عِلْمِهِۦٓ إِلَّا بِمَا شَآءَ وَسِعَ كُرْسِيُّهُ ٱلسَّمَٰوَٰتِ وَٱلْأَرْضَ وَلَا يَـُٔودُهُۥ حِفْظُهُمَا وَهُوَ ٱلْعَلِىُّ ٱلْعَظِيمُ'
    );
    assert.equal(
      tanzil.byKey.get('112:1'),
      'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ قُلْ هُوَ ٱللَّهُ أَحَدٌ'
    );
    assert.equal(tanzil.byKey.get('112:2'), 'ٱللَّهُ ٱلصَّمَدُ');
    assert.equal(tanzil.byKey.get('112:3'), 'لَمْ يَلِدْ وَلَمْ يُولَدْ');
    assert.equal(tanzil.byKey.get('112:4'), 'وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ');
  });

  await t.test('verifySacredTextIntegrity & verifyQuote succeed on clean fixture and fail closed on 1-char mutation', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'al-wahyain-g3-'));
    const fixtureDb = createTanzilFixtureDb(tanzil.verses);
    try {
      const trackedManifest = writeTrackedOnlyManifest(tmpDir);

      const okReport = verifySacredTextIntegrity(fixtureDb, {
        manifestPath: trackedManifest,
        rawBaseDir: ROOT_DIR
      });
      assert.equal(okReport.ok, true);
      assert.equal(okReport.ayahCount, 6236);
      assert.deepEqual(okReport.errors, []);

      const goodQuote = verifyQuote(fixtureDb, {
        text: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ',
        corpus: 'quran'
      });
      assert.equal(goodQuote.matched, true);
      assert.equal(goodQuote.matches[0].verse_key, '1:5');

      const badQuote = verifyQuote(fixtureDb, {
        text: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ مُحَرَّفٌ',
        corpus: 'quran'
      });
      assert.equal(badQuote.matched, false);
      assert.deepEqual(badQuote.matches, []);

      // Fail-closed proof: mutate 1 diacritic in 1:1 (Kasra -> Fatha on Ba)
      const original11 = tanzil.byKey.get('1:1');
      const mutated11 = original11.replace('بِسْمِ', 'بَسْمِ');
      assert.notEqual(mutated11, original11);
      fixtureDb
        .prepare("UPDATE ayahs SET text_tanzil_uthmani = ? WHERE verse_key = '1:1'")
        .run(mutated11);

      const tamperedReport = verifySacredTextIntegrity(fixtureDb, {
        manifestPath: trackedManifest,
        rawBaseDir: ROOT_DIR
      });
      assert.equal(tamperedReport.ok, false, 'Tampered DB must fail integrity check');
      assert.ok(tamperedReport.errors.length > 0, 'Tampered DB must report non-empty errors');
    } finally {
      fixtureDb.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  await t.test(
    'Local DB: verifySacredTextIntegrity passes and all 6,236 ayahs.text_tanzil_uthmani match Tanzil byte-for-byte',
    { skip: SKIP_NO_LOCAL_DB },
    () => {
      const db = openReadOnlyCorpusDb();
      try {
        const report = verifySacredTextIntegrity(db);
        assert.equal(report.ok, true, `Integrity errors: ${report.errors.join('; ')}`);
        assert.equal(report.ayahCount, 6236);
        assert.deepEqual(report.errors, []);

        const dbRows = db
          .prepare('SELECT surah_id, ayah_number, text_tanzil_uthmani FROM ayahs ORDER BY surah_id ASC, ayah_number ASC')
          .all();
        assert.equal(dbRows.length, 6236);

        for (let i = 0; i < dbRows.length; i++) {
          const row = dbRows[i];
          const expected = tanzil.byKey.get(`${row.surah_id}:${row.ayah_number}`);
          assert.ok(expected !== undefined, `Missing Tanzil verse ${row.surah_id}:${row.ayah_number}`);
          assert.equal(
            Buffer.from(row.text_tanzil_uthmani, 'utf8').compare(Buffer.from(expected, 'utf8')),
            0,
            `Byte mismatch at ${row.surah_id}:${row.ayah_number}`
          );
        }
      } finally {
        db.close();
      }
    }
  );
});

test('Gate G4: Completeness & Translation Integrity', async (t) => {
  await t.test(
    'CI Fixture (G4 & G6): schema.sql, idx_translations_unique, STEM morphology & FTS5 diacritic folding',
    () => {
      const db = new DatabaseSync(':memory:');
      try {
        const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
        db.exec(schemaSql);

        const insertSurah = db.prepare(`
          INSERT INTO surahs (id, name_arabic, name_simple, name_urdu, revelation_place, verses_count, page_start, page_end)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        insertSurah.run(1, 'الفاتحة', 'Al-Fatihah', 'الفاتحہ', 'makkah', 7, 1, 1);
        insertSurah.run(112, 'الإخلاص', 'Al-Ikhlas', 'الاخلاص', 'makkah', 4, 604, 604);

        const tanzil = parseTanzilFile(TANZIL_PATH);
        const targetVerses = tanzil.verses.filter((v) => v.surahId === 1 || v.surahId === 112);
        assert.equal(targetVerses.length, 11, 'Expected 11 verses across Surahs 1 and 112');

        const insertAyah = db.prepare(`
          INSERT INTO ayahs (
            surah_id, ayah_number, verse_key,
            text_uthmani, text_indopak, text_tajweed,
            page_madani, page_indopak, text_clean, text_tanzil_uthmani
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        db.exec('BEGIN');
        for (const v of targetVerses) {
          const page = v.surahId === 1 ? 1 : 604;
          const textClean = normalizeArabic(v.text);
          insertAyah.run(v.surahId, v.ayahNumber, v.verseKey, v.text, '', '', page, page, textClean, v.text);
        }
        db.exec('COMMIT');

        // 1. idx_translations_unique must reject duplicate (surah_id, ayah_number, author_id)
        const insertTrans = db.prepare(`
          INSERT INTO translations (surah_id, ayah_number, author_id, author_name, language, text, resource_id)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        insertTrans.run(
          1,
          1,
          'jalandhari',
          'فتح محمد جالندھری',
          'ur',
          'شروع الله کا نام لے کر جو بڑا مہربان نہایت رحم والا ہے',
          'quran.com:234'
        );
        assert.throws(
          () =>
            insertTrans.run(
              1,
              1,
              'jalandhari',
              'فتح محمد جالندھری',
              'ur',
              'duplicate translation row',
              'quran.com:234'
            ),
          /UNIQUE constraint failed/i,
          'idx_translations_unique must reject duplicate (surah_id, ayah_number, author_id)'
        );

        // 2. parseMorphologyCorpus STEM POS accuracy across Surahs 1 & 112
        const { segments, wordSummaries } = parseMorphologyCorpus(LEEDS_MORPHOLOGY_PATH);
        const targetSegments = segments.filter((s) => s.surah_id === 1 || s.surah_id === 112);
        assert.ok(targetSegments.length > 0, 'Expected Leeds morphology segments for Surahs 1 & 112');

        const insertMorpheme = db.prepare(`
          INSERT INTO word_morphemes (
            surah_id, ayah_number, position, location, segment_index, segment_type,
            form_buckwalter, form_arabic, pos_code, pos_tag, features_raw, root, lemma
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const wordsMeta = new Map();

        db.exec('BEGIN');
        for (const s of targetSegments) {
          insertMorpheme.run(
            s.surah_id,
            s.ayah_number,
            s.position,
            s.location,
            s.segment_index,
            s.segment_type,
            s.form_buckwalter,
            s.form_arabic,
            s.pos_code,
            s.pos_tag,
            s.features_raw,
            s.root,
            s.lemma
          );
          if (!wordsMeta.has(s.location)) {
            wordsMeta.set(s.location, {
              surah_id: s.surah_id,
              ayah_number: s.ayah_number,
              position: s.position,
              forms: []
            });
          }
          wordsMeta.get(s.location).forms.push(s.form_arabic);
        }

        const insertWord = db.prepare(`
          INSERT INTO words (
            surah_id, ayah_number, position, location, text_uthmani, text_indopak,
            root, lemma, pos_tag, grammar_details
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const [loc, meta] of wordsMeta.entries()) {
          const summary = wordSummaries.get(loc);
          assert.ok(summary, `Missing wordSummary for ${loc}`);
          const wordArabic = meta.forms.join('');
          insertWord.run(
            meta.surah_id,
            meta.ayah_number,
            meta.position,
            loc,
            wordArabic,
            wordArabic,
            summary.root,
            summary.lemma,
            summary.pos_tag,
            summary.grammar_details
          );
        }
        db.exec('COMMIT');

        assert.equal(wordSummaries.get('1:1:1')?.pos_tag, 'اسم', '1:1:1 بِسْمِ must resolve STEM POS اسم');
        assert.equal(
          wordSummaries.get('1:1:3')?.pos_tag,
          'صفة / نعت',
          '1:1:3 ٱلرَّحْمَـٰنِ must resolve STEM POS صفة / نعت'
        );

        const placeholders = PREFIX_POS_TAGS.map(() => '?').join(', ');
        const badRootPosCount = db
          .prepare(`SELECT COUNT(*) AS c FROM words WHERE root IS NOT NULL AND pos_tag IN (${placeholders})`)
          .get(...PREFIX_POS_TAGS).c;
        assert.equal(badRootPosCount, 0, 'Rooted words across Surahs 1 & 112 must have 0 prefix POS tags');

        // 3. ayahs_fts (unicode61 remove_diacritics 2) matches unvocalized queries against vocalized Tanzil text
        rebuildFts5(db);
        const ftsTokenizerRow = db
          .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'ayahs_fts'")
          .get();
        assert.ok(
          ftsTokenizerRow?.sql?.includes("unicode61 remove_diacritics 2"),
          'ayahs_fts must use unicode61 remove_diacritics 2 tokenizer'
        );

        const nabuduMatches = db
          .prepare("SELECT verse_key FROM ayahs_fts WHERE ayahs_fts MATCH 'نعبد' ORDER BY surah_id, ayah_number")
          .all()
          .map((r) => r.verse_key);
        assert.deepEqual(nabuduMatches, ['1:5'], 'Unvocalized نعبد must match vocalized Tanzil 1:5');

        const yalidMatches = db
          .prepare("SELECT verse_key FROM ayahs_fts WHERE ayahs_fts MATCH 'يلد' ORDER BY surah_id, ayah_number")
          .all()
          .map((r) => r.verse_key);
        assert.deepEqual(yalidMatches, ['112:3'], 'Unvocalized يلد must match vocalized Tanzil 112:3');

        const bismMatches = db
          .prepare("SELECT verse_key FROM ayahs_fts WHERE ayahs_fts MATCH 'بسم' ORDER BY surah_id, ayah_number")
          .all()
          .map((r) => r.verse_key);
        assert.deepEqual(bismMatches, ['1:1', '112:1'], 'Unvocalized بسم must match 1:1 and 112:1');
      } finally {
        db.close();
      }
    }
  );

  await t.test('Local DB: Completeness & Translation Integrity', { skip: SKIP_NO_LOCAL_DB }, () => {
  const db = openReadOnlyCorpusDb();
  try {
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM surahs').get().c, 114);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM ayahs').get().c, 6236);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM words').get().c, 77429);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM word_morphemes').get().c, 128219);

    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM translations').get().c, 56124);

    const byAuthor = db
      .prepare('SELECT author_id, COUNT(*) AS c FROM translations GROUP BY author_id ORDER BY author_id')
      .all();
    assert.equal(byAuthor.length, 9, `Expected 9 translation authors, got ${byAuthor.length}`);
    for (const row of byAuthor) {
      assert.equal(row.c, 6236, `Author ${row.author_id} has ${row.c} rows instead of 6236`);
    }

    const duplicateCount = db
      .prepare(
        `SELECT COUNT(*) AS c FROM (
          SELECT surah_id, ayah_number, author_id, COUNT(*) AS cnt
          FROM translations
          GROUP BY surah_id, ayah_number, author_id
          HAVING cnt > 1
        )`
      )
      .get().c;
    assert.equal(duplicateCount, 0, 'Duplicate (surah_id, ayah_number, author_id) rows detected');

    const indexList = db.prepare('PRAGMA index_list(translations)').all();
    const uniqueIdx = indexList.find(
      (idx) => idx.name === 'idx_translations_unique' && idx.unique === 1
    );
    assert.ok(uniqueIdx, 'UNIQUE index idx_translations_unique must exist on translations');

    const indexCols = db
      .prepare('PRAGMA index_info(idx_translations_unique)')
      .all()
      .sort((a, b) => a.seqno - b.seqno)
      .map((c) => c.name);
    assert.deepEqual(indexCols, ['surah_id', 'ayah_number', 'author_id']);

    const nullMetaCount = db
      .prepare('SELECT COUNT(*) AS c FROM translations WHERE resource_id IS NULL OR author_name IS NULL')
      .get().c;
    assert.equal(nullMetaCount, 0, 'translations must have 0 NULL resource_id or author_name');

    const allTransRows = db.prepare('SELECT id, surah_id, ayah_number, author_id, text FROM translations').all();
    const hebrewRows = allTransRows.filter((r) => /[\u0590-\u05FF]/.test(r.text || ''));
    assert.equal(
      hebrewRows.length,
      0,
      `Found Hebrew codepoints in translations: ${JSON.stringify(hebrewRows.slice(0, 5))}`
    );

    const jalandhari11 = db
      .prepare("SELECT text FROM translations WHERE surah_id = 1 AND ayah_number = 1 AND author_id = 'jalandhari'")
      .get();
    assert.ok(jalandhari11?.text?.includes('شروع الله کا نام'), 'jalandhari 1:1 mismatch');

    const taqi11 = db
      .prepare("SELECT text FROM translations WHERE surah_id = 1 AND ayah_number = 1 AND author_id = 'taqi_usmani'")
      .get();
    assert.ok(
      taqi11?.text?.includes('شروع اللہ کے نام سے جو سب پر مہربان'),
      'taqi_usmani 1:1 mismatch'
    );
  } finally {
    db.close();
  }
  });
});

test('Gate G6: Hygiene, Morphology, User-DB Separation & Sarf Paradigms', async (t) => {
  await t.test('Sarf Paradigm Table Tests for كتب and حمر', () => {
    const kataba = generateSarfParadigms('كتب');
    assert.equal(kataba.length, 10);
    assert.deepEqual(
      kataba.map((f) => f.form),
      ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
    );
    for (const form of kataba) {
      assert.equal(form.isGenerated, true, `Form ${form.form} must have isGenerated: true`);
    }
    assert.equal(kataba[0].ism_maful, 'مَكْتُوب');
    assert.notEqual(kataba[0].ism_maful, 'مَكْتُبود');
    assert.equal(kataba[7].madi, 'اكْتَتَبَ');
    assert.notEqual(kataba[7].madi, 'افْكْتَبَ');

    const hamara = generateSarfParadigms('حمر');
    assert.equal(hamara.length, 10);
    for (const form of hamara) {
      assert.equal(form.isGenerated, true, `Form ${form.form} must have isGenerated: true`);
    }
    assert.equal(hamara[8].form, 'IX');
    assert.equal(hamara[8].masdar, 'احْمِرَار');
  });

  await t.test(
    'Local DB: 0 BOM/bidi marks in ayahs, 0 invalid root/POS tags, and no user tables in corpus DB',
    { skip: SKIP_NO_LOCAL_DB },
    () => {
      const db = openReadOnlyCorpusDb();
      try {
        const ayahs = db
          .prepare('SELECT verse_key, text_tanzil_uthmani, text_uthmani FROM ayahs')
          .all();
        const hygieneViolations = [];
        const bomBidiRe = /[\ufeff\u200e\u200f\u202a-\u202e]/;
        for (const row of ayahs) {
          if (bomBidiRe.test(row.text_tanzil_uthmani || '')) {
            hygieneViolations.push(`${row.verse_key}:text_tanzil_uthmani`);
          }
          if (bomBidiRe.test(row.text_uthmani || '')) {
            hygieneViolations.push(`${row.verse_key}:text_uthmani`);
          }
        }
        assert.deepEqual(
          hygieneViolations,
          [],
          `BOM or bidi control marks found in ayahs: ${hygieneViolations.join(', ')}`
        );

        const placeholders = PREFIX_POS_TAGS.map(() => '?').join(', ');
        const badRootPosCount = db
          .prepare(
            `SELECT COUNT(*) AS c FROM words WHERE root IS NOT NULL AND pos_tag IN (${placeholders})`
          )
          .get(...PREFIX_POS_TAGS).c;
        assert.equal(badRootPosCount, 0, 'Words with non-null root must not have prefix POS tags');

        const rawEnglishTagsCount = db
          .prepare("SELECT COUNT(*) AS c FROM words WHERE pos_tag IN ('REM', 'EMPH', 'PRP', 'FUT')")
          .get().c;
        assert.equal(rawEnglishTagsCount, 0, 'Words must not contain raw unmapped English POS tags');

        const userTables = db
          .prepare(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('bookmarks', 'notes', 'highlights')"
          )
          .all();
        assert.deepEqual(
          userTables,
          [],
          'bookmarks, notes, and highlights tables must NOT exist in corpus DB'
        );
      } finally {
        db.close();
      }
    }
  );
});

test('Tanzil Canonical Metadata & Modular Codebase Guard (BUG-03 & N7)', async (t) => {
  await t.test(
    'raw/tanzil/2026-12-16/quran-data.xml verifies 114 suras, 556 rukus, 240 quarters, 30 juzs, 15 sajdas, and 604 pages',
    () => {
      const counts = parseTanzilMetadataXml(fs.readFileSync(TANZIL_METADATA_PATH, 'utf8'));
      assert.equal(counts.suras, 114, 'Expected 114 <sura> entries');
      assert.equal(counts.rukus, 556, 'Expected 556 <ruku> entries');
      assert.equal(counts.quarters, 240, 'Expected 240 <quarter> entries');
      assert.equal(counts.juzs, 30, 'Expected 30 <juz> entries');
      assert.equal(counts.sajdas, 15, 'Expected 15 <sajda> entries');
      assert.equal(counts.pages, 604, 'Expected 604 <page> entries');
    }
  );

  await t.test(
    'server/index.mjs, src/App.tsx, and src/components/SidebarDrawer.tsx line counts are each <= 400 lines',
    () => {
      const guardedFiles = [
        'server/index.mjs',
        'src/App.tsx',
        'src/components/SidebarDrawer.tsx'
      ];
      for (const relPath of guardedFiles) {
        const absPath = path.join(ROOT_DIR, relPath);
        assert.ok(fs.existsSync(absPath), `Missing guarded file: ${relPath}`);
        const lines = fs.readFileSync(absPath, 'utf8').trimEnd().split(/\r?\n/).length;
        assert.ok(
          lines <= 400,
          `${relPath} grew to ${lines} lines (must stay <= 400 lines to prevent monolith regressions)`
        );
      }
    }
  );
});
