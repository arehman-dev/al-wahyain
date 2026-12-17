import fs from 'node:fs';
import path from 'node:path';
import { verifyQuote } from '../sacredTextVerifier.mjs';
import { errorResponse, jsonResponse, parseBody } from '../httpUtils.mjs';

/**
 * Fallback parser for `SOURCES.yaml` when a minimal fixture DB lacks `corpus_provenance`.
 */
export function parseSourcesYamlFallback(yamlPath) {
  if (!fs.existsSync(yamlPath)) return [];
  try {
    const raw = fs.readFileSync(yamlPath, 'utf8');
    const entries = [];
    let current = null;

    for (const line of raw.split(/\r?\n/)) {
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
      if (!kv) continue;
      const key = kv[1];
      let val = kv[2].trim();
      if (val === 'null' || val === '~' || val === '') val = null;
      else if (val === 'true') val = true;
      else if (val === 'false') val = false;
      else if (/^\d+$/.test(val)) val = Number(val);
      else val = val.replace(/^["']|["']$/g, '');
      current[key] = val;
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

/**
 * Handle `/api/integrity`, `/api/verify-quote`, and `/api/provenance`.
 * Returns `true` if the request was handled.
 */
export async function handleIntegrityRoutes(req, res, { rawPathname, parsedUrl, corpusDb, integrityState, config }) {
  if (req.method === 'GET' && rawPathname === '/api/integrity') {
    jsonResponse(res, integrityState, integrityState.ok ? 200 : 503, req);
    return true;
  }

  if (rawPathname === '/api/verify-quote') {
    if (req.method === 'GET') {
      const text = parsedUrl.searchParams.get('text');
      if (text === null) {
        errorResponse(res, 400, 'text query parameter is required', req);
        return true;
      }
      const corpus = parsedUrl.searchParams.get('corpus') || 'quran';
      const surah = parsedUrl.searchParams.get('surah');
      const ayah = parsedUrl.searchParams.get('ayah');
      jsonResponse(res, verifyQuote(corpusDb, { text, corpus, surah, ayah }), 200, req);
      return true;
    }
    if (req.method === 'POST') {
      const body = await parseBody(req);
      if (typeof body.text !== 'string') {
        errorResponse(res, 400, 'text is required', req);
        return true;
      }
      jsonResponse(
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
      return true;
    }
  }

  if (req.method === 'GET' && rawPathname === '/api/provenance') {
    const hasProv = corpusDb
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'corpus_provenance'")
      .get();
    const rows = hasProv
      ? corpusDb.prepare('SELECT * FROM corpus_provenance ORDER BY rowid ASC').all()
      : parseSourcesYamlFallback(path.join(config.rootDir, 'SOURCES.yaml'));
    jsonResponse(res, rows, 200, req);
    return true;
  }

  return false;
}
