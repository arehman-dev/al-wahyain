import http from 'node:http';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  parseLexicalQuery,
  executeLexicalSearch,
  getAutocompleteSuggestions
} from './lexicalSearch.mjs';
import { buildAyahDependencyTree } from './corpusTreebank.mjs';
import { verifySacredTextIntegrity, verifyQuote } from './sacredTextVerifier.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');

const LOOPBACK_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const RECITER_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const MAX_BODY_BYTES = 1024 * 1024;
const STRICT_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob: https://everyayah.com https://verses.quran.com; connect-src 'self' http://127.0.0.1:* http://localhost:*; object-src 'none'; base-uri 'self'; frame-ancestors 'none';";

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/opentype',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function getCorsHeaders(req) {
  const origin = req?.headers?.origin;
  if (typeof origin === 'string' && LOOPBACK_ORIGIN_RE.test(origin)) {
    return {
      'Access-Control-Allow-Origin': origin,
      Vary: 'Origin'
    };
  }
  return {};
}

function isForbiddenApiOrigin(req) {
  const origin = req?.headers?.origin;
  return typeof origin === 'string' && origin.length > 0 && !LOOPBACK_ORIGIN_RE.test(origin);
}

function jsonResponse(res, data, statusCode = 200, req = null) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'X-Content-Type-Options': 'nosniff',
    ...(req ? getCorsHeaders(req) : {})
  });
  res.end(JSON.stringify(data));
}

function parseBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const contentLengthHeader = req.headers['content-length'];
    if (contentLengthHeader !== undefined) {
      const declaredLen = Number(contentLengthHeader);
      if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
        req.resume();
        reject(new HttpError(413, 'Request body exceeds 1 MB limit'));
        return;
      }
    }

    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        settled = true;
        req.resume();
        reject(new HttpError(413, 'Request body exceeds 1 MB limit'));
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new HttpError(400, 'JSON request body must be an object'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'Malformed JSON request body'));
      }
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function safeJsonParse(raw, fallback = []) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function extractSnippet(html, query, len = 200) {
  if (!html) return '';
  const clean = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const lowerClean = clean.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const idx = lowerClean.indexOf(lowerQuery);
  if (idx === -1) {
    return clean.slice(0, len) + (clean.length > len ? '...' : '');
  }
  const start = Math.max(0, idx - 60);
  const end = Math.min(clean.length, idx + query.length + 140);
  let snippet = clean.slice(start, end);
  if (start > 0) snippet = '...' + snippet;
  if (end < clean.length) snippet = snippet + '...';
  return snippet;
}

function getLocalAudioUrl(surahId, ayahNumber) {
  const file = `${String(surahId).padStart(3, '0')}${String(ayahNumber).padStart(3, '0')}.mp3`;
  return `/api/audio/alafasy/${file}`;
}

function validateReciter(reciter, audioRootDir) {
  if (typeof reciter !== 'string' || !RECITER_RE.test(reciter)) {
    return null;
  }
  const resolvedRoot = path.resolve(audioRootDir);
  const resolvedDir = path.resolve(resolvedRoot, reciter);
  if (!resolvedDir.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  return reciter;
}

function parseByteRange(rangeHeader, totalSize) {
  if (!rangeHeader || typeof rangeHeader !== 'string') {
    return { valid: false };
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) {
    return { valid: false };
  }
  const [, startStr, endStr] = match;
  if (!startStr && !endStr) {
    return { valid: false };
  }
  if (totalSize <= 0) {
    return { valid: false };
  }

  let start;
  let end;
  if (startStr) {
    start = Number(startStr);
    end = endStr ? Math.min(Number(endStr), totalSize - 1) : totalSize - 1;
  } else {
    const suffixLen = Number(endStr);
    if (!Number.isInteger(suffixLen) || suffixLen <= 0) {
      return { valid: false };
    }
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  }

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    start >= totalSize ||
    end < start
  ) {
    return { valid: false };
  }

  return { valid: true, start, end };
}

function resolveInsideRoot(rootDir, relPath) {
  const resolvedRoot = path.resolve(rootDir);
  const candidate = path.resolve(resolvedRoot, '.' + relPath);
  if (!candidate.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  return candidate;
}

function parseSourcesYamlFallback(yamlPath) {
  if (!fs.existsSync(yamlPath)) return [];
  try {
    const raw = fs.readFileSync(yamlPath, 'utf8');
    const lines = raw.split(/\r?\n/);
    const entries = [];
    let current = null;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      if (trimmed.startsWith('- edition_id:')) {
        if (current) entries.push(current);
        current = {
          edition_id: trimmed.slice('- edition_id:'.length).trim().replace(/^["']|["']$/g, '')
        };
        continue;
      }
      if (!current) continue;
      const kv = /^([a-zA-Z0-9_]+):\s*(.*)$/.exec(trimmed);
      if (kv) {
        const key = kv[1];
        let val = kv[2].trim();
        if (val === 'null' || val === '~' || val === '') {
          val = null;
        } else if (val === 'true') {
          val = true;
        } else if (val === 'false') {
          val = false;
        } else if (/^\d+$/.test(val)) {
          val = Number(val);
        } else {
          val = val.replace(/^["']|["']$/g, '');
        }
        current[key] = val;
      }
    }
    if (current) entries.push(current);

    return entries.map((e) => ({
      edition_id: e.edition_id,
      corpus_type: e.corpus_type,
      title: e.title,
      author: e.author,
      source_url: e.url || e.source_url || null,
      pinned_version: e.pinned_version || null,
      licence: e.license || e.licence || null,
      redistributable: e.redistributable ? 1 : 0,
      raw_path: e.raw_path || null,
      raw_sha256: e.sha256 || e.raw_sha256 || null,
      record_count: e.record_count ?? null,
      verified_at: e.retrieval_date || e.verified_at || null
    }));
  } catch {
    return [];
  }
}

function createAppServer() {
  const DB_PATH = process.env.CORPUS_DB_PATH || path.join(ROOT_DIR, 'data', 'quran_study.db');
  const USER_DB_PATH = process.env.USER_DB_PATH || path.join(ROOT_DIR, 'data', 'user_study.db');
  const STATIC_DIR = process.env.STATIC_DIR || path.join(ROOT_DIR, 'dist');
  const FONTS_DIR = process.env.FONTS_DIR || path.join(ROOT_DIR, 'public', 'fonts');
  const FONTS_CACHE_DIR = process.env.FONTS_CACHE_DIR || FONTS_DIR;
  const AUDIO_DIR = process.env.AUDIO_DIR || path.join(ROOT_DIR, 'data', 'audio');

  fs.mkdirSync(path.dirname(USER_DB_PATH), { recursive: true });
  fs.mkdirSync(path.join(AUDIO_DIR, 'alafasy'), { recursive: true });

  let corpusDb = null;
  let corpusOpenError = null;
  try {
    corpusDb =
      DB_PATH === ':memory:'
        ? new DatabaseSync(DB_PATH)
        : new DatabaseSync(DB_PATH, { readOnly: true });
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
    userDb = new DatabaseSync(USER_DB_PATH);
    if (corpusDb && DB_PATH !== ':memory:') {
      const corpusUri = pathToFileURL(path.resolve(DB_PATH)).href + '?mode=ro';
      const escapedCorpusUri = corpusUri.replace(/'/g, "''");
      userDb.exec(`ATTACH DATABASE '${escapedCorpusUri}' AS corpus_db;`);
    }
    userDb.exec(`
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
    `);
  } catch (err) {
    console.warn('User DB initialization notice:', err.message);
  }

  // Startup Sacred Text Gate (Gate G2 Fixity + Canonical DB Verification)
  const integrityState = verifySacredTextIntegrity(corpusDb);
  if (corpusOpenError) {
    integrityState.ok = false;
    integrityState.errors.unshift(`Failed opening corpus DB read-only: ${corpusOpenError}`);
  }
  if (!integrityState.ok) {
    console.error('Sacred Text Integrity Gate FAILED:', integrityState.errors);
  }

  const audioStatusCache = new Map();

  const closeDbs = () => {
    try {
      corpusDb?.close();
    } catch {}
    try {
      userDb?.close();
    } catch {}
  };

  const server = http.createServer(async (req, res) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      return jsonResponse(res, { error: 'Invalid request URL' }, 400, req);
    }

    const rawPathname = parsedUrl.pathname;
    let decodedPathname;
    try {
      decodedPathname = decodeURIComponent(rawPathname);
      if (typeof req.url === 'string' && req.url.startsWith('/')) {
        decodeURIComponent(req.url.split('?')[0]);
      }
    } catch {
      return jsonResponse(res, { error: 'Malformed URL encoding' }, 400, req);
    }

    // Reject any non-loopback Origin header on /api/*
    if (
      (rawPathname.startsWith('/api/') || decodedPathname.startsWith('/api/')) &&
      isForbiddenApiOrigin(req)
    ) {
      return jsonResponse(res, { error: 'Forbidden origin' }, 403, req);
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        ...getCorsHeaders(req)
      });
      return res.end();
    }

    try {
      // Sacred Text Integrity Endpoint (always reachable so status/errors can be inspected)
      if (req.method === 'GET' && rawPathname === '/api/integrity') {
        return jsonResponse(res, integrityState, integrityState.ok ? 200 : 503, req);
      }

      // Gate all other /api/* routes when integrity check failed
      if (
        !integrityState.ok &&
        (rawPathname.startsWith('/api/') || decodedPathname.startsWith('/api/'))
      ) {
        return jsonResponse(
          res,
          {
            error: 'Sacred Text Integrity Check Failed',
            details: integrityState.errors
          },
          503,
          req
        );
      }

      // Require Content-Type: application/json on all POST /api/* routes
      if (req.method === 'POST' && rawPathname.startsWith('/api/')) {
        const mediaType = String(req.headers['content-type'] || '')
          .split(';')[0]
          .trim()
          .toLowerCase();
        if (mediaType !== 'application/json') {
          return jsonResponse(
            res,
            { error: 'Unsupported Media Type: Content-Type must be application/json' },
            415,
            req
          );
        }
      }

      // Sacred Quote Verification Endpoints (GET & POST /api/verify-quote)
      if (rawPathname === '/api/verify-quote') {
        if (req.method === 'GET') {
          const text = parsedUrl.searchParams.get('text');
          if (text === null) {
            return jsonResponse(res, { error: 'text query parameter is required' }, 400, req);
          }
          const corpus = parsedUrl.searchParams.get('corpus') || 'quran';
          const surah = parsedUrl.searchParams.get('surah');
          const ayah = parsedUrl.searchParams.get('ayah');
          return jsonResponse(
            res,
            verifyQuote(corpusDb, { text, corpus, surah, ayah }),
            200,
            req
          );
        }
        if (req.method === 'POST') {
          const body = await parseBody(req);
          if (typeof body.text !== 'string') {
            return jsonResponse(res, { error: 'text is required' }, 400, req);
          }
          return jsonResponse(
            res,
            verifyQuote(corpusDb, {
              text: body.text,
              corpus: body.corpus || 'quran',
              surah: body.surah,
              ayah: body.ayah
            }),
            200,
            req
          );
        }
      }

      // Provenance Endpoint (GET /api/provenance)
      if (req.method === 'GET' && rawPathname === '/api/provenance') {
        const hasProv = corpusDb
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'corpus_provenance'")
          .get();
        const rows = hasProv
          ? corpusDb.prepare('SELECT * FROM corpus_provenance ORDER BY rowid ASC').all()
          : parseSourcesYamlFallback(path.join(ROOT_DIR, 'SOURCES.yaml'));
        return jsonResponse(res, rows, 200, req);
      }

      // 0. Serve or proxy QCF v2 & v4 (COLRv1 Tajweed) font files
      const fontMatch = rawPathname.match(/^\/(?:api\/)?fonts\/(qcf_v2|qcf_v4)\/(p\d+\.woff2)$/);
      if ((req.method === 'GET' || req.method === 'HEAD') && fontMatch) {
        const fontFolder = fontMatch[1];
        const fileName = fontMatch[2];
        const primaryPath = path.join(FONTS_DIR, fontFolder, fileName);
        const cachePath = path.join(FONTS_CACHE_DIR, fontFolder, fileName);
        const existingPath = fs.existsSync(primaryPath)
          ? primaryPath
          : fs.existsSync(cachePath)
            ? cachePath
            : null;

        try {
          if (existingPath) {
            const stat = fs.statSync(existingPath);
            res.writeHead(200, {
              'Content-Type': 'font/woff2',
              'Content-Length': stat.size,
              'Cache-Control': 'public, max-age=31536000, immutable',
              ...getCorsHeaders(req)
            });
            return req.method === 'HEAD' ? res.end() : res.end(fs.readFileSync(existingPath));
          }

          const cdnUrl =
            fontFolder === 'qcf_v4'
              ? `https://verses.quran.com/fonts/quran/hafs/v4/colrv1/woff2/${fileName}`
              : `https://verses.quran.com/fonts/quran/hafs/v2/woff2/${fileName}`;
          const fetchRes = await fetch(cdnUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
          if (fetchRes.ok) {
            const arrayBuffer = await fetchRes.arrayBuffer();
            const buffer = Buffer.from(arrayBuffer);
            const cacheDir = path.dirname(cachePath);
            if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
            fs.writeFileSync(cachePath, buffer);

            res.writeHead(200, {
              'Content-Type': 'font/woff2',
              'Content-Length': buffer.length,
              'Cache-Control': 'public, max-age=31536000, immutable',
              ...getCorsHeaders(req)
            });
            return req.method === 'HEAD' ? res.end() : res.end(buffer);
          }
        } catch (err) {
          console.error('Error serving font:', err.message);
        }
        res.writeHead(404, getCorsHeaders(req));
        return res.end('Font not found');
      }

      // 0.2 Audio Cache Status (checked before :reciter/:file)
      if (req.method === 'GET' && rawPathname === '/api/audio/status') {
        const rawReciter = parsedUrl.searchParams.get('reciter');
        const reciter = validateReciter(rawReciter === null ? 'alafasy' : rawReciter, AUDIO_DIR);
        if (!reciter) {
          return jsonResponse(res, { error: 'Invalid reciter' }, 400, req);
        }

        if (audioStatusCache.has(reciter)) {
          return jsonResponse(res, audioStatusCache.get(reciter), 200, req);
        }

        const audioDir = path.resolve(AUDIO_DIR, reciter);
        let count = 0;
        let totalBytes = 0;
        if (fs.existsSync(audioDir)) {
          const files = fs.readdirSync(audioDir);
          for (const f of files) {
            if (f.endsWith('.mp3')) {
              count++;
              try {
                totalBytes += fs.statSync(path.join(audioDir, f)).size;
              } catch {}
            }
          }
        }
        const status = {
          reciter,
          cachedCount: count,
          totalAyahs: 6236,
          cachedBytes: totalBytes,
          isFullyCached: count >= 6236
        };
        audioStatusCache.set(reciter, status);
        return jsonResponse(res, status, 200, req);
      }

      // 0.3 Pre-Cache Entire Surah Audio
      if (req.method === 'POST' && rawPathname === '/api/audio/cache-surah') {
        const body = await parseBody(req);
        const surahId = parseInt(body.surah_id, 10);
        if (!surahId || surahId < 1 || surahId > 114) {
          return jsonResponse(res, { error: 'Invalid surah_id' }, 400, req);
        }
        const reciter = validateReciter(
          body.reciter === undefined ? 'alafasy' : body.reciter,
          AUDIO_DIR
        );
        if (!reciter) {
          return jsonResponse(res, { error: 'Invalid reciter' }, 400, req);
        }

        const surah = corpusDb.prepare('SELECT verses_count FROM surahs WHERE id = ?').get(surahId);
        if (!surah) return jsonResponse(res, { error: 'Surah not found' }, 404, req);

        const audioDir = path.resolve(AUDIO_DIR, reciter);
        if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir, { recursive: true });

        // Background caching task
        (async () => {
          for (let a = 1; a <= surah.verses_count; a++) {
            const fileName = `${String(surahId).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3`;
            const filePath = path.join(audioDir, fileName);
            if (fs.existsSync(filePath)) continue;
            try {
              const url = `https://everyayah.com/data/Alafasy_128kbps/${fileName}`;
              const fRes = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
              if (fRes.ok) {
                const buf = Buffer.from(await fRes.arrayBuffer());
                fs.writeFileSync(filePath, buf);
                audioStatusCache.delete(reciter);
              }
            } catch {}
          }
        })().catch(console.error);

        return jsonResponse(
          res,
          { success: true, message: `Caching started for Surah ${surahId}` },
          200,
          req
        );
      }

      // 0.1 Serve or cache offline Audio files (/api/audio/:reciter/:filename or /api/audio/:filename)
      const audioMatch = rawPathname.match(/^\/api\/audio\/(?:(.+)\/)?(\d{6}\.mp3)$/);
      if ((req.method === 'GET' || req.method === 'HEAD') && audioMatch) {
        let rawReciter = 'alafasy';
        if (audioMatch[1] !== undefined) {
          try {
            rawReciter = decodeURIComponent(audioMatch[1]);
          } catch {
            return jsonResponse(res, { error: 'Malformed URL encoding' }, 400, req);
          }
        }
        const reciter = validateReciter(rawReciter, AUDIO_DIR);
        if (!reciter) {
          return jsonResponse(res, { error: 'Invalid reciter' }, 400, req);
        }

        const fileName = audioMatch[2];
        const audioDir = path.resolve(AUDIO_DIR, reciter);
        const filePath = path.resolve(audioDir, fileName);
        if (!filePath.startsWith(audioDir + path.sep)) {
          return jsonResponse(res, { error: 'Invalid audio file path' }, 400, req);
        }

        try {
          if (!fs.existsSync(filePath)) {
            const urls = [
              `https://everyayah.com/data/Alafasy_128kbps/${fileName}`,
              `https://verses.quran.com/Alafasy/mp3/${fileName}`
            ];
            let buffer = null;
            for (const url of urls) {
              try {
                const fetchRes = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
                if (fetchRes.ok) {
                  const arrayBuffer = await fetchRes.arrayBuffer();
                  buffer = Buffer.from(arrayBuffer);
                  break;
                }
              } catch {
                // Try next CDN
              }
            }

            if (buffer) {
              if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir, { recursive: true });
              fs.writeFileSync(filePath, buffer);
              audioStatusCache.delete(reciter);
            }
          }

          if (fs.existsSync(filePath)) {
            const stat = fs.statSync(filePath);
            const range = req.headers.range;

            if (req.method === 'HEAD') {
              res.writeHead(200, {
                'Content-Type': 'audio/mpeg',
                'Content-Length': stat.size,
                'Accept-Ranges': 'bytes',
                ...getCorsHeaders(req)
              });
              return res.end();
            }

            if (range) {
              const parsedRange = parseByteRange(range, stat.size);
              if (!parsedRange.valid) {
                res.writeHead(416, {
                  'Content-Range': `bytes */${stat.size}`,
                  ...getCorsHeaders(req)
                });
                return res.end();
              }
              const { start, end } = parsedRange;
              const chunkSize = end - start + 1;
              const fileStream = fs.createReadStream(filePath, { start, end });
              res.writeHead(206, {
                'Content-Range': `bytes ${start}-${end}/${stat.size}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunkSize,
                'Content-Type': 'audio/mpeg',
                ...getCorsHeaders(req)
              });
              return fileStream.pipe(res);
            }

            res.writeHead(200, {
              'Content-Length': stat.size,
              'Content-Type': 'audio/mpeg',
              'Accept-Ranges': 'bytes',
              'Cache-Control': 'public, max-age=31536000, immutable',
              ...getCorsHeaders(req)
            });
            return fs.createReadStream(filePath).pipe(res);
          }
        } catch (err) {
          console.error('Error serving/caching audio:', err.message);
        }
        res.writeHead(404, getCorsHeaders(req));
        return res.end('Audio not found');
      }

      // 1. GET /api/surahs
      if (req.method === 'GET' && rawPathname === '/api/surahs') {
        const rows = corpusDb.prepare('SELECT * FROM surahs ORDER BY id ASC').all();
        return jsonResponse(res, rows, 200, req);
      }

      // 2. GET /api/surah/:id
      const surahMatch = rawPathname.match(/^\/api\/surah\/(\d+)$/);
      if (req.method === 'GET' && surahMatch) {
        const surahId = parseInt(surahMatch[1], 10);
        const row = corpusDb.prepare('SELECT * FROM surahs WHERE id = ?').get(surahId);
        if (!row) return jsonResponse(res, { error: 'Surah not found' }, 404, req);
        return jsonResponse(res, row, 200, req);
      }

      // 2b. GET /api/surah/:id/intro
      const surahIntroMatch = rawPathname.match(/^\/api\/surah\/(\d+)\/intro$/);
      if (req.method === 'GET' && surahIntroMatch) {
        const surahId = parseInt(surahIntroMatch[1], 10);
        const surah = corpusDb.prepare('SELECT * FROM surahs WHERE id = ?').get(surahId);
        if (!surah) return jsonResponse(res, { error: 'Surah not found' }, 404, req);

        const intro = corpusDb
          .prepare('SELECT * FROM surah_introductions WHERE surah_id = ?')
          .get(surahId);
        return jsonResponse(res, { surah, intro: intro || null }, 200, req);
      }

      // 3. GET /api/ayahs?surah=1
      if (req.method === 'GET' && rawPathname === '/api/ayahs') {
        const surahId = parseInt(parsedUrl.searchParams.get('surah') || '1', 10);
        const ayahs = corpusDb
          .prepare('SELECT * FROM ayahs WHERE surah_id = ? ORDER BY ayah_number ASC')
          .all(surahId);

        const allWords = corpusDb
          .prepare('SELECT * FROM words WHERE surah_id = ? ORDER BY ayah_number, position ASC')
          .all(surahId);

        const wordsByAyah = {};
        for (const w of allWords) {
          if (!wordsByAyah[w.ayah_number]) wordsByAyah[w.ayah_number] = [];
          wordsByAyah[w.ayah_number].push(w);
        }

        const allTrans = corpusDb
          .prepare('SELECT * FROM translations WHERE surah_id = ? ORDER BY ayah_number, id ASC')
          .all(surahId);
        const transByAyah = {};
        for (const t of allTrans) {
          if (!transByAyah[t.ayah_number]) transByAyah[t.ayah_number] = [];
          transByAyah[t.ayah_number].push(t);
        }

        const fullAyahs = ayahs.map((a) => ({
          ...a,
          audio_url: getLocalAudioUrl(a.surah_id, a.ayah_number),
          audio_segments: safeJsonParse(a.audio_segments, []),
          words: wordsByAyah[a.ayah_number] || [],
          translations: transByAyah[a.ayah_number] || []
        }));

        return jsonResponse(res, fullAyahs, 200, req);
      }

      // 4. GET /api/ayah/:surah/:ayah
      const ayahMatch = rawPathname.match(/^\/api\/ayah\/(\d+)\/(\d+)$/);
      if (req.method === 'GET' && ayahMatch) {
        const surahId = parseInt(ayahMatch[1], 10);
        const ayahNumber = parseInt(ayahMatch[2], 10);

        const ayah = corpusDb
          .prepare('SELECT * FROM ayahs WHERE surah_id = ? AND ayah_number = ?')
          .get(surahId, ayahNumber);
        if (!ayah) return jsonResponse(res, { error: 'Ayah not found' }, 404, req);

        const words = corpusDb
          .prepare('SELECT * FROM words WHERE surah_id = ? AND ayah_number = ? ORDER BY position ASC')
          .all(surahId, ayahNumber);
        const translations = corpusDb
          .prepare('SELECT * FROM translations WHERE surah_id = ? AND ayah_number = ?')
          .all(surahId, ayahNumber);

        return jsonResponse(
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
      }

      // 4b. GET /api/page/:number (Line-by-Line Mushaf Page Endpoint)
      const pageMatch = rawPathname.match(/^\/api\/page\/(\d+)$/);
      if (req.method === 'GET' && pageMatch) {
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
          if (!lines[w.line_number]) lines[w.line_number] = [];
          lines[w.line_number].push(w);
          const vk = `${w.surah_id}:${w.ayah_number}`;
          if (!wordsByVerseKey[vk]) wordsByVerseKey[vk] = [];
          wordsByVerseKey[vk].push(w);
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

        return jsonResponse(
          res,
          {
            page_number: pageNumber,
            lines,
            verses,
            words_count: words.length
          },
          200,
          req
        );
      }

      // 5. GET /api/tafasir/:surah/:ayah (supports e.g. /api/tafasir/2/0-intro or /api/tafasir/2/0)
      const tafsirMatch = rawPathname.match(/^\/api\/tafasir\/(\d+)\/(0-intro|\d+)$/i);
      if (req.method === 'GET' && tafsirMatch) {
        const surahId = parseInt(tafsirMatch[1], 10);
        const ayahNumber =
          tafsirMatch[2].toLowerCase() === '0-intro' ? 0 : parseInt(tafsirMatch[2], 10);

        const rows = corpusDb
          .prepare(`
            SELECT * FROM tafasir
            WHERE surah_id = ? AND ayah_from <= ? AND ayah_to >= ?
            ORDER BY id ASC
          `)
          .all(surahId, ayahNumber, ayahNumber);

        return jsonResponse(res, rows, 200, req);
      }

      // 6. GET /api/roots/:root
      const rootMatch = rawPathname.match(/^\/api\/roots\/(.+)$/);
      if (req.method === 'GET' && rootMatch) {
        let rootQuery;
        try {
          rootQuery = decodeURIComponent(rootMatch[1]);
        } catch {
          return jsonResponse(res, { error: 'Malformed URL encoding' }, 400, req);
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

        return jsonResponse(
          res,
          {
            root: rootRow || {
              root: rootQuery,
              root_arabic: rootQuery,
              occurrences_count: verses.length
            },
            verses
          },
          200,
          req
        );
      }

      // 6.3. GET /api/treebank/:surah/:ayah (Corpus Dependency Treebank & Morphemes)
      const treebankMatch = rawPathname.match(/^\/api\/treebank\/(\d+)\/(\d+)$/);
      if (req.method === 'GET' && treebankMatch) {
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
        return jsonResponse(
          res,
          {
            surah_id: surahId,
            ayah_number: ayahNumber,
            ...tree
          },
          200,
          req
        );
      }

      // 6.4. GET /api/irab/:surah/:ayah (Hafiz Ahmed Yar Urdu I'rab & Lughat)
      const irabMatch = rawPathname.match(/^\/api\/irab\/(\d+)\/(\d+)$/);
      if (req.method === 'GET' && irabMatch) {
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

        return jsonResponse(
          res,
          {
            surah_id: surahId,
            ayah_number: ayahNumber,
            has_entry: !!row,
            entry: row || null
          },
          200,
          req
        );
      }

      // 6.5. GET /api/search/lexical?q=...&strict=0|1&limit=60&offset=0 (aliased at /api/lexical-search)
      if (
        req.method === 'GET' &&
        (rawPathname === '/api/search/lexical' || rawPathname === '/api/lexical-search')
      ) {
        const q = (parsedUrl.searchParams.get('q') || '').trim();
        const strict = parsedUrl.searchParams.get('strict') === '1';
        const rawLimit = parseInt(parsedUrl.searchParams.get('limit') || '60', 10);
        const rawOffset = parseInt(parsedUrl.searchParams.get('offset') || '0', 10);
        const limit = Math.min(100, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 60));
        const offset = Math.max(0, Number.isFinite(rawOffset) ? rawOffset : 0);

        if (!q) {
          return jsonResponse(res, { total: 0, results: [], dispersion: [] }, 200, req);
        }

        const parsedSpec = parseLexicalQuery(q, strict);
        const searchResult = executeLexicalSearch(corpusDb, parsedSpec, limit, offset);
        return jsonResponse(
          res,
          {
            query: q,
            spec: parsedSpec,
            ...searchResult
          },
          200,
          req
        );
      }

      // 6.6. GET /api/search/autocomplete?q=...
      if (req.method === 'GET' && rawPathname === '/api/search/autocomplete') {
        const q = (parsedUrl.searchParams.get('q') || '').trim();
        if (!q) {
          return jsonResponse(res, { surahs: [], roots: [], words: [] }, 200, req);
        }
        const suggestions = getAutocompleteSuggestions(corpusDb, q, 8);
        return jsonResponse(res, suggestions, 200, req);
      }

      // 7. GET /api/search/quran?q=...
      if (req.method === 'GET' && rawPathname === '/api/search/quran') {
        const q = (parsedUrl.searchParams.get('q') || '').trim();
        if (!q || q.length < 2) {
          return jsonResponse(res, [], 200, req);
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
            return jsonResponse(res, results, 200, req);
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

        return jsonResponse(res, results, 200, req);
      }

      // 8. GET /api/search/tafsir?q=...
      if (req.method === 'GET' && rawPathname === '/api/search/tafsir') {
        const q = (parsedUrl.searchParams.get('q') || '').trim();
        if (!q || q.length < 2) {
          return jsonResponse(res, [], 200, req);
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
            return jsonResponse(res, ftsRows, 200, req);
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

        return jsonResponse(res, results, 200, req);
      }

      // 9. BOOKMARKS API (Stored in isolated writable userDb)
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
        return jsonResponse(res, bookmarks, 200, req);
      }

      if (req.method === 'POST' && rawPathname === '/api/bookmarks') {
        const body = await parseBody(req);
        const { surah_id, ayah_number, verse_key } = body;
        const sId = Number(surah_id);
        const num = Number(ayah_number);
        if (
          !Number.isInteger(sId) ||
          sId < 1 ||
          ayah_number === undefined ||
          ayah_number === null ||
          !Number.isInteger(num) ||
          num < 0
        ) {
          return jsonResponse(res, { error: 'surah_id and ayah_number required' }, 400, req);
        }
        const vk = verse_key || (num === 0 ? `${sId}:0-intro` : `${sId}:${num}`);
        userDb
          .prepare(`
            INSERT OR IGNORE INTO bookmarks (surah_id, ayah_number, verse_key)
            VALUES (?, ?, ?)
          `)
          .run(sId, num, String(vk));
        return jsonResponse(res, { success: true, surah_id: sId, ayah_number: num }, 200, req);
      }

      const delBmMatch = rawPathname.match(/^\/api\/bookmarks\/(\d+)\/(0-intro|\d+)$/i);
      if (req.method === 'DELETE' && delBmMatch) {
        const sId = parseInt(delBmMatch[1], 10);
        const aNum = delBmMatch[2].toLowerCase() === '0-intro' ? 0 : parseInt(delBmMatch[2], 10);
        userDb.prepare('DELETE FROM bookmarks WHERE surah_id = ? AND ayah_number = ?').run(sId, aNum);
        return jsonResponse(res, { success: true }, 200, req);
      }

      // 10. NOTES API (Stored in isolated writable userDb)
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
        return jsonResponse(res, notes, 200, req);
      }

      if (req.method === 'POST' && rawPathname === '/api/notes') {
        const body = await parseBody(req);
        const { surah_id, ayah_number, verse_key, note_text, tags } = body;
        const sId = Number(surah_id);
        const num = Number(ayah_number);
        if (
          !Number.isInteger(sId) ||
          sId < 1 ||
          ayah_number === undefined ||
          ayah_number === null ||
          !Number.isInteger(num) ||
          num < 0 ||
          typeof note_text !== 'string'
        ) {
          return jsonResponse(
            res,
            { error: 'surah_id, ayah_number, and note_text required' },
            400,
            req
          );
        }
        const vk = verse_key || (num === 0 ? `${sId}:0-intro` : `${sId}:${num}`);
        userDb
          .prepare(`
            INSERT INTO notes (surah_id, ayah_number, verse_key, note_text, tags, updated_at)
            VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(surah_id, ayah_number) DO UPDATE SET
              note_text = excluded.note_text,
              tags = excluded.tags,
              updated_at = CURRENT_TIMESTAMP
          `)
          .run(sId, num, String(vk), note_text, typeof tags === 'string' ? tags : '');
        return jsonResponse(res, { success: true, surah_id: sId, ayah_number: num }, 200, req);
      }

      const delNoteMatch = rawPathname.match(/^\/api\/notes\/(\d+)\/(0-intro|\d+)$/i);
      if (req.method === 'DELETE' && delNoteMatch) {
        const sId = parseInt(delNoteMatch[1], 10);
        const aNum =
          delNoteMatch[2].toLowerCase() === '0-intro' ? 0 : parseInt(delNoteMatch[2], 10);
        userDb.prepare('DELETE FROM notes WHERE surah_id = ? AND ayah_number = ?').run(sId, aNum);
        return jsonResponse(res, { success: true }, 200, req);
      }

      // 11. HIGHLIGHTS API (Stored in isolated writable userDb)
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
        return jsonResponse(res, highlights, 200, req);
      }

      if (req.method === 'POST' && rawPathname === '/api/highlights') {
        const body = await parseBody(req);
        const { id, surah_id, ayah_number, verse_key, tafsir_slug, text, color } = body;
        const sId = Number(surah_id);
        const num = Number(ayah_number);
        if (
          typeof id !== 'string' ||
          !id ||
          !Number.isInteger(sId) ||
          sId < 1 ||
          ayah_number === undefined ||
          ayah_number === null ||
          !Number.isInteger(num) ||
          num < 0 ||
          typeof text !== 'string' ||
          !text
        ) {
          return jsonResponse(
            res,
            { error: 'id, surah_id, ayah_number, and text required' },
            400,
            req
          );
        }
        const vk = verse_key || (num === 0 ? `${sId}:0-intro` : `${sId}:${num}`);
        userDb
          .prepare(`
            INSERT OR REPLACE INTO highlights (id, surah_id, ayah_number, verse_key, tafsir_slug, text, color, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          `)
          .run(
            id,
            sId,
            num,
            String(vk),
            typeof tafsir_slug === 'string' && tafsir_slug ? tafsir_slug : 'general',
            text,
            typeof color === 'string' && color ? color : 'yellow'
          );
        return jsonResponse(res, { success: true, id }, 200, req);
      }

      const delHlMatch = rawPathname.match(/^\/api\/highlights\/(.+)$/);
      if (req.method === 'DELETE' && delHlMatch) {
        let hlId;
        try {
          hlId = decodeURIComponent(delHlMatch[1]);
        } catch {
          return jsonResponse(res, { error: 'Malformed URL encoding' }, 400, req);
        }
        userDb.prepare('DELETE FROM highlights WHERE id = ?').run(hlId);
        return jsonResponse(res, { success: true }, 200, req);
      }

      // 12. STATIC ASSET FALLBACK FOR PRODUCTION & ELECTRON DESKTOP RUNTIME
      if (
        (req.method === 'GET' || req.method === 'HEAD') &&
        !rawPathname.startsWith('/api/') &&
        !decodedPathname.startsWith('/api/')
      ) {
        const resolvedStaticRoot = path.resolve(STATIC_DIR);
        const relTarget = decodedPathname === '/' ? '/index.html' : decodedPathname;
        let candidatePath = path.resolve(resolvedStaticRoot, '.' + relTarget);

        // Guard against traversal both after URL normalization and on raw request path
        let rawPathEscapes = false;
        if (typeof req.url === 'string' && req.url.startsWith('/')) {
          const rawDecoded = decodeURIComponent(req.url.split('?')[0]);
          const rawTarget = rawDecoded === '/' ? '/index.html' : rawDecoded;
          const rawCandidate = path.resolve(resolvedStaticRoot, '.' + rawTarget);
          if (!rawCandidate.startsWith(resolvedStaticRoot + path.sep)) {
            rawPathEscapes = true;
          }
        }

        if (rawPathEscapes || !candidatePath.startsWith(resolvedStaticRoot + path.sep)) {
          return jsonResponse(res, { error: 'Forbidden' }, 403, req);
        }

        let activeRoot = resolvedStaticRoot;
        if (!fs.existsSync(candidatePath) && decodedPathname.startsWith('/fonts/')) {
          const fontRel = '/' + decodedPathname.slice('/fonts/'.length);
          const primaryFont = resolveInsideRoot(FONTS_DIR, fontRel);
          const cachedFont = resolveInsideRoot(FONTS_CACHE_DIR, fontRel);
          if (!primaryFont || !cachedFont) {
            return jsonResponse(res, { error: 'Forbidden' }, 403, req);
          }
          if (fs.existsSync(primaryFont)) {
            candidatePath = primaryFont;
            activeRoot = path.resolve(FONTS_DIR);
          } else if (fs.existsSync(cachedFont)) {
            candidatePath = cachedFont;
            activeRoot = path.resolve(FONTS_CACHE_DIR);
          }
        }

        if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
          if (!candidatePath.includes('.asar')) {
            try {
              const realCandidate = fs.realpathSync(candidatePath);
              const realRoot = fs.realpathSync(activeRoot);
              if (!realCandidate.startsWith(realRoot + path.sep)) {
                return jsonResponse(res, { error: 'Forbidden' }, 403, req);
              }
            } catch {
              return jsonResponse(res, { error: 'Forbidden' }, 403, req);
            }
          }

          const ext = path.extname(candidatePath).toLowerCase();
          const stat = fs.statSync(candidatePath);
          const headers = {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
            'Content-Length': stat.size,
            'Cache-Control':
              ext === '.woff2' || ext === '.ttf' || ext === '.otf'
                ? 'public, max-age=31536000, immutable'
                : 'no-cache',
            'X-Content-Type-Options': 'nosniff',
            ...getCorsHeaders(req)
          };
          if (ext === '.html' || ext === '.htm') {
            headers['Content-Security-Policy'] = STRICT_CSP;
          }
          res.writeHead(200, headers);
          return req.method === 'HEAD'
            ? res.end()
            : fs.createReadStream(candidatePath).pipe(res);
        }
      }

      // 404
      jsonResponse(res, { error: 'Not found' }, 404, req);
    } catch (err) {
      if (err instanceof HttpError) {
        return jsonResponse(res, { error: err.message }, err.statusCode, req);
      }
      console.error('Server error:', err);
      jsonResponse(res, { error: 'Internal server error' }, 500, req);
    }
  });

  server.on('close', closeDbs);
  return { server, closeDbs, DB_PATH, USER_DB_PATH };
}

export function startServer(
  port = process.env.PORT !== undefined ? Number(process.env.PORT) : 3001,
  host = process.env.HOST || '127.0.0.1'
) {
  const { server, closeDbs, DB_PATH, USER_DB_PATH } = createAppServer();
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      closeDbs();
      reject(err);
    };
    server.once('error', onError);
    server.listen(port, host, () => {
      server.removeListener('error', onError);
      const address = server.address();
      const actualPort = typeof address === 'object' && address ? address.port : port;
      console.log(`Al-Wahyain Backend API running on http://${host}:${actualPort}`);
      console.log(`  • Corpus DB : ${DB_PATH}`);
      console.log(`  • User DB   : ${USER_DB_PATH}`);
      resolve({ server, port: actualPort, host, url: `http://${host}:${actualPort}` });
    });
  });
}

// Auto-start ONLY when executed directly via `node server/index.mjs`
const isMainEntry = (() => {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename);
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(__filename);
  }
})();

if (isMainEntry) {
  startServer().catch((err) => {
    console.error('Failed to start Al-Wahyain Backend API:', err);
    process.exit(1);
  });
}
