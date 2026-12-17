import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const REAL_CORPUS_DB = path.join(ROOT_DIR, 'data', 'quran_study.db');
const REAL_DIST_DIR = path.join(ROOT_DIR, 'dist');
const MANIFEST_PATH = path.join(ROOT_DIR, 'manifests', 'raw.sha256');
const TANZIL_PATH = path.join(ROOT_DIR, 'raw', 'tanzil', '2026-12-16', 'quran-uthmani.txt');

function createTempCorpusFixture(tmpDir) {
  const corpusDbPath = path.join(tmpDir, 'corpus_fixture.db');
  const db = new DatabaseSync(corpusDbPath);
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
      text_tanzil_uthmani TEXT NOT NULL,
      page_madani INTEGER NOT NULL DEFAULT 1,
      end_code_v2 TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE words (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      surah_id INTEGER NOT NULL,
      ayah_number INTEGER NOT NULL,
      position INTEGER NOT NULL,
      location TEXT NOT NULL UNIQUE,
      text_uthmani TEXT NOT NULL,
      code_v2 TEXT NOT NULL DEFAULT '',
      translation_ur TEXT,
      translation_en TEXT,
      root TEXT
    );
    CREATE TABLE roots (
      root TEXT PRIMARY KEY,
      root_arabic TEXT,
      meanings_ur TEXT,
      meanings_en TEXT,
      occurrences_count INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE translations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      surah_id INTEGER NOT NULL,
      ayah_number INTEGER NOT NULL,
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      language TEXT NOT NULL,
      text TEXT NOT NULL,
      resource_id TEXT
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

  const rawTanzil = fs.readFileSync(TANZIL_PATH, 'utf8').replace(/^\uFEFF/, '');
  const surahCounts = new Map();
  const insertAyah = db.prepare(
    'INSERT INTO ayahs (surah_id, ayah_number, verse_key, text_uthmani, text_tanzil_uthmani) VALUES (?, ?, ?, ?, ?)'
  );

  db.exec('BEGIN');
  for (const rawLine of rawTanzil.split('\n')) {
    const line = rawLine.replace(/\r$/, '');
    if (!line.trim() || line.startsWith('#')) continue;
    const p1 = line.indexOf('|');
    const p2 = line.indexOf('|', p1 + 1);
    const s = Number(line.slice(0, p1));
    const a = Number(line.slice(p1 + 1, p2));
    const text = line.slice(p2 + 1);
    insertAyah.run(s, a, `${s}:${a}`, text, text);
    surahCounts.set(s, (surahCounts.get(s) || 0) + 1);
  }
  const insertSurah = db.prepare(
    'INSERT INTO surahs (id, name_arabic, name_simple, name_urdu, revelation_place, verses_count, page_start, page_end) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (let s = 1; s <= 114; s++) {
    insertSurah.run(s, `سورة ${s}`, `Surah ${s}`, `سورہ ${s}`, 'makkah', surahCounts.get(s) || 0, 1, 1);
  }
  db.prepare(
    'INSERT INTO roots (root, root_arabic, meanings_ur, meanings_en, occurrences_count) VALUES (?, ?, ?, ?, ?)'
  ).run('رحم', 'رحم', null, null, 339);
  const insertWord = db.prepare(
    'INSERT INTO words (surah_id, ayah_number, position, location, text_uthmani, code_v2, translation_ur, translation_en, root) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertWord.run(1, 1, 3, '1:1:3', 'ٱلرَّحْمَٰنِ', '', 'جو بے حد مہربان ہے', 'the Most Gracious', 'رحم');
  insertWord.run(1, 1, 4, '1:1:4', 'ٱلرَّحِيمِ', '', 'بار بار رحم فرمانے والا ہے', 'the Most Merciful', 'رحم');
  db.exec('COMMIT');

  const tanzilSha = crypto.createHash('sha256').update(fs.readFileSync(TANZIL_PATH)).digest('hex');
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
    tanzilSha,
    6236,
    '2026-12-16T00:00:00Z'
  );
  db.close();

  const manifestRaw = fs.readFileSync(MANIFEST_PATH, 'utf8').replace(/^\uFEFF/, '');
  const trackedLines = manifestRaw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .filter((l) => {
      const m = /^([a-fA-F0-9]{64})\s+\*?(.+)$/.exec(l);
      return m && fs.existsSync(path.join(ROOT_DIR, m[2].trim()));
    });
  const trackedManifestPath = path.join(tmpDir, 'tracked-raw.sha256');
  fs.writeFileSync(trackedManifestPath, trackedLines.join('\n') + '\n', 'utf8');

  return { corpusDbPath, trackedManifestPath };
}

function rawHttpRequest(host, port, { method = 'GET', reqPath = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host,
        port,
        method,
        path: reqPath,
        headers
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text: Buffer.concat(chunks).toString('utf8')
          });
        });
      }
    );
    req.on('error', reject);
    if (body !== null) req.write(body);
    req.end();
  });
}

test('API Security, Sacred Integrity Gate & Verbatim Quote Verifier', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'al-wahyain-api-test-'));
  const prevEnv = {
    CORPUS_DB_PATH: process.env.CORPUS_DB_PATH,
    USER_DB_PATH: process.env.USER_DB_PATH,
    AUDIO_DIR: process.env.AUDIO_DIR,
    STATIC_DIR: process.env.STATIC_DIR,
    SACRED_MANIFEST_PATH: process.env.SACRED_MANIFEST_PATH
  };

  process.env.USER_DB_PATH = path.join(tmpDir, 'user_study.db');
  process.env.AUDIO_DIR = path.join(tmpDir, 'audio');

  if (fs.existsSync(REAL_CORPUS_DB)) {
    process.env.CORPUS_DB_PATH = REAL_CORPUS_DB;
  } else {
    const fixture = createTempCorpusFixture(tmpDir);
    process.env.CORPUS_DB_PATH = fixture.corpusDbPath;
    process.env.SACRED_MANIFEST_PATH = fixture.trackedManifestPath;
  }

  if (fs.existsSync(path.join(REAL_DIST_DIR, 'index.html'))) {
    process.env.STATIC_DIR = REAL_DIST_DIR;
  } else {
    const staticDir = path.join(tmpDir, 'dist');
    fs.mkdirSync(staticDir, { recursive: true });
    fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><html></html>', 'utf8');
    process.env.STATIC_DIR = staticDir;
  }

  const { startServer } = await import('../server/index.mjs');
  const { server, port, host, url } = await startServer(0, '127.0.0.1');

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    for (const [key, val] of Object.entries(prevEnv)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  await t.test('1. GET /api/integrity returns 200 with ok: true', async () => {
    const res = await fetch(`${url}/api/integrity`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.ayahCount, 6236);
    assert.deepEqual(data.errors, []);
  });

  await t.test('2. POST /api/verify-quote verifies exact Quran ayah and rejects altered Arabic quote', async () => {
    const validRes = await fetch(`${url}/api/verify-quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ',
        corpus: 'quran'
      })
    });
    assert.equal(validRes.status, 200);
    const validBody = await validRes.json();
    assert.equal(validBody.matched, true);
    assert.ok(Array.isArray(validBody.matches) && validBody.matches.length >= 1);
    const match = validBody.matches[0];
    assert.equal(match.verse_key, '1:5');
    assert.ok(typeof match.edition === 'string' && match.edition.length > 0);
    assert.ok(typeof match.source === 'string' && match.source.length > 0);
    assert.ok(typeof match.licence === 'string' && match.licence.length > 0);
    assert.match(match.sha256, /^[a-f0-9]{64}$/);

    const fakeRes = await fetch(`${url}/api/verify-quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ مُحَرَّفٌ',
        corpus: 'quran'
      })
    });
    assert.equal(fakeRes.status, 200);
    const fakeBody = await fakeRes.json();
    assert.equal(fakeBody.matched, false);
    assert.deepEqual(fakeBody.matches, []);
  });

  await t.test('3. Cross-origin POST /api/notes with Origin: https://evil.example returns 403', async () => {
    const res = await fetch(`${url}/api/notes`, {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ surah_id: 1, ayah_number: 1, note_text: 'test' })
    });
    assert.equal(res.status, 403);
  });

  await t.test('4. Simple-request CSRF POST /api/notes with Content-Type: text/plain returns 415', async () => {
    const res = await fetch(`${url}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: '{"surah_id":1,"ayah_number":1,"note_text":"test"}'
    });
    assert.equal(res.status, 415);
  });

  await t.test('5. Malformed JSON POST /api/notes with Content-Type: application/json returns 400', async () => {
    const res = await fetch(`${url}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json'
    });
    assert.equal(res.status, 400);
  });

  await t.test('6. Path traversal on /api/audio/cache-surah and /api/audio/status returns 400', async () => {
    const postSnake = await fetch(`${url}/api/audio/cache-surah`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reciter: '../../evil', surah_id: 1 })
    });
    assert.equal(postSnake.status, 400);

    const postCamel = await fetch(`${url}/api/audio/cache-surah`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reciter: '../../evil', surahId: 1 })
    });
    assert.equal(postCamel.status, 400);

    const getRes = await fetch(`${url}/api/audio/status?reciter=../../evil`);
    assert.equal(getRes.status, 400);
  });

  await t.test('7. Malformed URI returns 400, static traversal is blocked, and HTML enforces CSP without wildcard CORS', async () => {
    const malformed = await rawHttpRequest(host, port, { reqPath: '/%E0%A4%A' });
    assert.equal(malformed.status, 400);
    assert.ok(!malformed.text.includes('at '), 'Must not leak stack trace');

    const traversal = await rawHttpRequest(host, port, { reqPath: '/../package.json' });
    assert.equal(traversal.status, 403);

    const htmlRes = await rawHttpRequest(host, port, { reqPath: '/' });
    assert.equal(htmlRes.status, 200);
    assert.ok(
      typeof htmlRes.headers['content-security-policy'] === 'string' &&
        htmlRes.headers['content-security-policy'].includes("default-src 'self'"),
      'Static HTML response must include Content-Security-Policy header'
    );
    assert.notEqual(
      htmlRes.headers['access-control-allow-origin'],
      '*',
      'Static HTML response must NOT set Access-Control-Allow-Origin: *'
    );
  });

  await t.test('8. GET /api/roots/:root returns 200 with non-empty meanings_ur and meanings_en (DATA-07 attested gloss enrichment)', async () => {
    const res = await fetch(`${url}/api/roots/${encodeURIComponent('رحم')}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.root?.root, 'رحم');
    assert.ok(
      typeof body.root?.meanings_ur === 'string' && body.root.meanings_ur.trim().length > 0,
      'Expected non-empty meanings_ur from attested WBW gloss enrichment'
    );
    assert.ok(
      typeof body.root?.meanings_en === 'string' && body.root.meanings_en.trim().length > 0,
      'Expected non-empty meanings_en from attested WBW gloss enrichment'
    );
    assert.equal(body.root?.meanings_source, 'attested_wbw');
    assert.ok(Array.isArray(body.verses) && body.verses.length >= 1, 'Expected at least 1 matching verse');
  });
});
