import path from 'node:path';

export const LOOPBACK_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
export const RECITER_RE = /^[a-zA-Z0-9_-]{1,64}$/;
export const MAX_BODY_BYTES = 1024 * 1024;
export const STRICT_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob: https://everyayah.com https://verses.quran.com; connect-src 'self' http://127.0.0.1:* http://localhost:*; object-src 'none'; base-uri 'self'; frame-ancestors 'none';";

export const MIME_TYPES = {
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

/** HTTP error carrying an explicit status code for centralized route handling. */
export class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

/** Return loopback-only CORS headers when Origin matches localhost or 127.0.0.1. */
export function getCorsHeaders(req) {
  const origin = req?.headers?.origin;
  if (typeof origin === 'string' && LOOPBACK_ORIGIN_RE.test(origin)) {
    return {
      'Access-Control-Allow-Origin': origin,
      Vary: 'Origin'
    };
  }
  return {};
}

/** Check whether a request carries a non-empty, non-loopback Origin header. */
export function isForbiddenApiOrigin(req) {
  const origin = req?.headers?.origin;
  return typeof origin === 'string' && origin.length > 0 && !LOOPBACK_ORIGIN_RE.test(origin);
}

/** Send a JSON response with security headers and loopback-scoped CORS. */
export function jsonResponse(res, data, statusCode = 200, req = null) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'X-Content-Type-Options': 'nosniff',
    ...(req ? getCorsHeaders(req) : {})
  });
  res.end(JSON.stringify(data));
}

/** Send a structured JSON error payload. */
export function errorResponse(res, statusCode, message, req = null, extra = null) {
  const payload = extra && typeof extra === 'object' ? { error: message, ...extra } : { error: message };
  jsonResponse(res, payload, statusCode, req);
}

/** Enforce `Content-Type: application/json` to block simple-request CSRF. */
export function requireJsonContentType(req, res) {
  const mediaType = String(req.headers['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (mediaType !== 'application/json') {
    errorResponse(res, 415, 'Unsupported Media Type: Content-Type must be application/json', req);
    return false;
  }
  return true;
}

/** Read and strictly parse a JSON object body up to `maxBytes` (default 1 MB). */
export function parseBody(req, maxBytes = MAX_BODY_BYTES) {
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

/** Validate reciter identifier and ensure its directory stays within `audioRootDir`. */
export function validateReciter(reciter, audioRootDir) {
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

/** Parse and clamp an HTTP `Range: bytes=...` header against `totalSize`. */
export function parseByteRange(rangeHeader, totalSize) {
  if (!rangeHeader || typeof rangeHeader !== 'string') {
    return { valid: false };
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) {
    return { valid: false };
  }
  const [, startStr, endStr] = match;
  if ((!startStr && !endStr) || totalSize <= 0) {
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

  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= totalSize || end < start) {
    return { valid: false };
  }
  return { valid: true, start, end };
}

/** Safely resolve a relative request path inside `rootDir`, returning null on escape. */
export function resolveInsideRoot(rootDir, relPath) {
  const resolvedRoot = path.resolve(rootDir);
  const candidate = path.resolve(resolvedRoot, '.' + relPath);
  if (!candidate.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  return candidate;
}

/** Parse JSON strings safely with a fallback value. */
export function safeJsonParse(raw, fallback = []) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/** Extract a plain-text search snippet around a query match from HTML. */
export function extractSnippet(html, query, len = 200) {
  if (!html) return '';
  const clean = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const idx = clean.toLowerCase().indexOf(query.toLowerCase());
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

/** Build the canonical local API audio path for a given surah and ayah. */
export function getLocalAudioUrl(surahId, ayahNumber) {
  const file = `${String(surahId).padStart(3, '0')}${String(ayahNumber).padStart(3, '0')}.mp3`;
  return `/api/audio/alafasy/${file}`;
}

/** Parse a strict integer from number or non-empty numeric string. */
export function parseStrictInt(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) ? value : NaN;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isInteger(n) ? n : NaN;
  }
  return NaN;
}
