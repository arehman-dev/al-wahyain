import fs from 'node:fs';
import path from 'node:path';
import {
  MIME_TYPES,
  STRICT_CSP,
  errorResponse,
  getCorsHeaders,
  jsonResponse,
  parseBody,
  parseByteRange,
  parseStrictInt,
  resolveInsideRoot,
  validateReciter
} from '../httpUtils.mjs';

const FONT_ROUTE_RE = /^\/(?:api\/)?fonts\/(qcf_v2|qcf_v4)\/(p\d+\.woff2)$/;
const AUDIO_FILE_ROUTE_RE = /^\/api\/audio\/(?:(.+)\/)?(\d{6}\.mp3)$/;

function sendWoff2(req, res, length, buffer = null) {
  res.writeHead(200, {
    'Content-Type': 'font/woff2',
    'Content-Length': length,
    'Cache-Control': 'public, max-age=31536000, immutable',
    ...getCorsHeaders(req)
  });
  if (req.method === 'HEAD' || !buffer) res.end();
  else res.end(buffer);
}

async function handleQcfFontRequest(req, res, fontFolder, fileName, config) {
  const primaryPath = path.join(config.fontsDir, fontFolder, fileName);
  const cachePath = path.join(config.fontsCacheDir, fontFolder, fileName);
  const existingPath = fs.existsSync(primaryPath)
    ? primaryPath
    : fs.existsSync(cachePath)
      ? cachePath
      : null;

  try {
    if (existingPath) {
      const stat = fs.statSync(existingPath);
      sendWoff2(req, res, stat.size, req.method === 'HEAD' ? null : fs.readFileSync(existingPath));
      return;
    }

    const cdnUrl =
      fontFolder === 'qcf_v4'
        ? `https://verses.quran.com/fonts/quran/hafs/v4/colrv1/woff2/${fileName}`
        : `https://verses.quran.com/fonts/quran/hafs/v2/woff2/${fileName}`;
    const fetchRes = await fetch(cdnUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (fetchRes.ok) {
      const buffer = Buffer.from(await fetchRes.arrayBuffer());
      fs.mkdirSync(path.dirname(cachePath), { recursive: true });
      fs.writeFileSync(cachePath, buffer);
      sendWoff2(req, res, buffer.length, buffer);
      return;
    }
  } catch (err) {
    console.error('Error serving font:', err.message);
  }
  res.writeHead(404, getCorsHeaders(req));
  res.end('Font not found');
}

function handleAudioStatus(req, res, parsedUrl, config, audioStatusCache) {
  const rawReciter = parsedUrl.searchParams.get('reciter');
  const reciter = validateReciter(rawReciter === null ? 'alafasy' : rawReciter, config.audioDir);
  if (!reciter) {
    errorResponse(res, 400, 'Invalid reciter', req);
    return;
  }

  if (audioStatusCache.has(reciter)) {
    jsonResponse(res, audioStatusCache.get(reciter), 200, req);
    return;
  }

  const audioDir = path.resolve(config.audioDir, reciter);
  let count = 0;
  let totalBytes = 0;
  if (fs.existsSync(audioDir)) {
    for (const f of fs.readdirSync(audioDir)) {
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
  jsonResponse(res, status, 200, req);
}

async function handleAudioCacheSurah(req, res, corpusDb, config, audioStatusCache) {
  const body = await parseBody(req);
  const surahId = parseStrictInt(body.surah_id ?? body.surahId);
  if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114) {
    errorResponse(res, 400, 'Invalid surah_id', req);
    return;
  }
  const reciter = validateReciter(body.reciter === undefined ? 'alafasy' : body.reciter, config.audioDir);
  if (!reciter) {
    errorResponse(res, 400, 'Invalid reciter', req);
    return;
  }

  const surah = corpusDb.prepare('SELECT verses_count FROM surahs WHERE id = ?').get(surahId);
  if (!surah) {
    errorResponse(res, 404, 'Surah not found', req);
    return;
  }

  const audioDir = path.resolve(config.audioDir, reciter);
  if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir, { recursive: true });

  (async () => {
    for (let a = 1; a <= surah.verses_count; a++) {
      const fileName = `${String(surahId).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3`;
      const filePath = path.join(audioDir, fileName);
      if (fs.existsSync(filePath)) continue;
      try {
        const fRes = await fetch(`https://everyayah.com/data/Alafasy_128kbps/${fileName}`, {
          headers: { 'User-Agent': 'Mozilla/5.0' }
        });
        if (fRes.ok) {
          fs.writeFileSync(filePath, Buffer.from(await fRes.arrayBuffer()));
          audioStatusCache.delete(reciter);
        }
      } catch {}
    }
  })().catch(console.error);

  jsonResponse(res, { success: true, message: `Caching started for Surah ${surahId}` }, 200, req);
}

function sendAudioResponse(req, res, filePath, stat) {
  const baseHeaders = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', ...getCorsHeaders(req) };
  if (req.method === 'HEAD') {
    res.writeHead(200, { ...baseHeaders, 'Content-Length': stat.size });
    return res.end();
  }
  if (req.headers.range) {
    const parsedRange = parseByteRange(req.headers.range, stat.size);
    if (!parsedRange.valid) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}`, ...getCorsHeaders(req) });
      return res.end();
    }
    const { start, end } = parsedRange;
    res.writeHead(206, { ...baseHeaders, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
    return fs.createReadStream(filePath, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...baseHeaders, 'Content-Length': stat.size, 'Cache-Control': 'public, max-age=31536000, immutable' });
  fs.createReadStream(filePath).pipe(res);
}

async function handleAudioFileRequest(req, res, match, config, audioStatusCache) {
  let rawReciter = 'alafasy';
  if (match[1] !== undefined) {
    try {
      rawReciter = decodeURIComponent(match[1]);
    } catch {
      errorResponse(res, 400, 'Malformed URL encoding', req);
      return;
    }
  }
  const reciter = validateReciter(rawReciter, config.audioDir);
  if (!reciter) {
    errorResponse(res, 400, 'Invalid reciter', req);
    return;
  }

  const fileName = match[2];
  const audioDir = path.resolve(config.audioDir, reciter);
  const filePath = path.resolve(audioDir, fileName);
  if (!filePath.startsWith(audioDir + path.sep)) {
    errorResponse(res, 400, 'Invalid audio file path', req);
    return;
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
            buffer = Buffer.from(await fetchRes.arrayBuffer());
            break;
          }
        } catch {}
      }
      if (buffer) {
        if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir, { recursive: true });
        fs.writeFileSync(filePath, buffer);
        audioStatusCache.delete(reciter);
      }
    }

    if (fs.existsSync(filePath)) {
      sendAudioResponse(req, res, filePath, fs.statSync(filePath));
      return;
    }
  } catch (err) {
    console.error('Error serving/caching audio:', err.message);
  }
  res.writeHead(404, getCorsHeaders(req));
  res.end('Audio not found');
}

/**
 * Handle QCF font routes and offline audio caching/streaming routes.
 * Returns `true` if the request was handled.
 */
export async function handleAssetsRoutes(req, res, { rawPathname, parsedUrl, corpusDb, config, audioStatusCache }) {
  const fontMatch = rawPathname.match(FONT_ROUTE_RE);
  if ((req.method === 'GET' || req.method === 'HEAD') && fontMatch) {
    await handleQcfFontRequest(req, res, fontMatch[1], fontMatch[2], config);
    return true;
  }

  if (req.method === 'GET' && rawPathname === '/api/audio/status') {
    handleAudioStatus(req, res, parsedUrl, config, audioStatusCache);
    return true;
  }

  if (req.method === 'POST' && rawPathname === '/api/audio/cache-surah') {
    await handleAudioCacheSurah(req, res, corpusDb, config, audioStatusCache);
    return true;
  }

  const audioMatch = rawPathname.match(AUDIO_FILE_ROUTE_RE);
  if ((req.method === 'GET' || req.method === 'HEAD') && audioMatch) {
    await handleAudioFileRequest(req, res, audioMatch, config, audioStatusCache);
    return true;
  }

  return false;
}

/**
 * Serve static bundle assets (and `/fonts/*` fallback) with strict traversal & CSP checks.
 * Returns `true` if a static response (200 or 403) was sent.
 */
export function serveStaticAsset(req, res, { rawPathname, decodedPathname, config }) {
  if (
    (req.method !== 'GET' && req.method !== 'HEAD') ||
    rawPathname.startsWith('/api/') ||
    decodedPathname.startsWith('/api/')
  ) {
    return false;
  }

  const resolvedStaticRoot = path.resolve(config.staticDir);
  const relTarget = decodedPathname === '/' ? '/index.html' : decodedPathname;
  let candidatePath = path.resolve(resolvedStaticRoot, '.' + relTarget);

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
    errorResponse(res, 403, 'Forbidden', req);
    return true;
  }

  let activeRoot = resolvedStaticRoot;
  if (!fs.existsSync(candidatePath) && decodedPathname.startsWith('/fonts/')) {
    const fontRel = '/' + decodedPathname.slice('/fonts/'.length);
    const primaryFont = resolveInsideRoot(config.fontsDir, fontRel);
    const cachedFont = resolveInsideRoot(config.fontsCacheDir, fontRel);
    if (!primaryFont || !cachedFont) {
      errorResponse(res, 403, 'Forbidden', req);
      return true;
    }
    if (fs.existsSync(primaryFont)) {
      candidatePath = primaryFont;
      activeRoot = path.resolve(config.fontsDir);
    } else if (fs.existsSync(cachedFont)) {
      candidatePath = cachedFont;
      activeRoot = path.resolve(config.fontsCacheDir);
    }
  }

  if (!fs.existsSync(candidatePath) || !fs.statSync(candidatePath).isFile()) {
    return false;
  }

  if (!candidatePath.includes('.asar')) {
    try {
      const realCandidate = fs.realpathSync(candidatePath);
      const realRoot = fs.realpathSync(activeRoot);
      if (!realCandidate.startsWith(realRoot + path.sep)) {
        errorResponse(res, 403, 'Forbidden', req);
        return true;
      }
    } catch {
      errorResponse(res, 403, 'Forbidden', req);
      return true;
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
  if (req.method === 'HEAD') res.end();
  else fs.createReadStream(candidatePath).pipe(res);
  return true;
}
