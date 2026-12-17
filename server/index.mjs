import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getListenConfig, getRuntimeConfig } from './config.mjs';
import { createDbContext } from './dbContext.mjs';
import {
  HttpError,
  errorResponse,
  getCorsHeaders,
  jsonResponse,
  isForbiddenApiOrigin,
  requireJsonContentType
} from './httpUtils.mjs';
import { handleIntegrityRoutes } from './routes/integrityRoutes.mjs';
import { handleAssetsRoutes, serveStaticAsset } from './routes/assetsRoutes.mjs';
import { handleQuranContentRoutes } from './routes/quranContentRoutes.mjs';
import { handleMorphologySearchRoutes } from './routes/morphologySearchRoutes.mjs';
import { handleUserRoutes } from './routes/userRoutes.mjs';

const __filename = fileURLToPath(import.meta.url);

/**
 * Assemble and return the Al-Wahyain HTTP server with dynamic env config,
 * read-only corpus DB, isolated user DB, and startup sacred-text gate.
 */
export function createAppServer() {
  const config = getRuntimeConfig();
  const dbCtx = createDbContext(config);
  const audioStatusCache = new Map();

  const server = http.createServer(async (req, res) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      return errorResponse(res, 400, 'Invalid request URL', req);
    }

    const rawPathname = parsedUrl.pathname;
    let decodedPathname;
    try {
      decodedPathname = decodeURIComponent(rawPathname);
      if (typeof req.url === 'string' && req.url.startsWith('/')) {
        decodeURIComponent(req.url.split('?')[0]);
      }
    } catch {
      return errorResponse(res, 400, 'Malformed URL encoding', req);
    }

    const isApiRequest = rawPathname.startsWith('/api/') || decodedPathname.startsWith('/api/');
    if (isApiRequest && isForbiddenApiOrigin(req)) {
      return errorResponse(res, 403, 'Forbidden origin', req);
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        ...getCorsHeaders(req)
      });
      return res.end();
    }

    const ctx = {
      rawPathname,
      decodedPathname,
      parsedUrl,
      corpusDb: dbCtx.corpusDb,
      userDb: dbCtx.userDb,
      integrityState: dbCtx.integrityState,
      config,
      audioStatusCache
    };

    try {
      if (req.method === 'GET' && rawPathname === '/api/integrity') {
        return jsonResponse(res, dbCtx.integrityState, dbCtx.integrityState.ok ? 200 : 503, req);
      }

      if (!dbCtx.integrityState.ok && isApiRequest) {
        return errorResponse(res, 503, 'Sacred Text Integrity Check Failed', req, {
          details: dbCtx.integrityState.errors
        });
      }

      if (req.method === 'POST' && isApiRequest && !requireJsonContentType(req, res)) {
        return;
      }

      const routeHandlers = [
        handleIntegrityRoutes,
        handleAssetsRoutes,
        handleQuranContentRoutes,
        handleMorphologySearchRoutes,
        handleUserRoutes
      ];

      for (const handler of routeHandlers) {
        if (await handler(req, res, ctx)) {
          return;
        }
      }

      if (serveStaticAsset(req, res, ctx)) {
        return;
      }

      errorResponse(res, 404, 'Not found', req);
    } catch (err) {
      if (err instanceof HttpError) {
        return errorResponse(res, err.statusCode, err.message, req);
      }
      console.error('Server error:', err);
      errorResponse(res, 500, 'Internal server error', req);
    }
  });

  server.on('close', dbCtx.close);
  return {
    server,
    closeDbs: dbCtx.close,
    DB_PATH: config.corpusDbPath,
    USER_DB_PATH: config.userDbPath
  };
}

/**
 * Start the HTTP server bound to `127.0.0.1` (or explicit `host`) and `port`.
 */
export function startServer(port, host) {
  const listenCfg = getListenConfig(port, host);
  const { server, closeDbs, DB_PATH, USER_DB_PATH } = createAppServer();

  return new Promise((resolve, reject) => {
    const onError = (err) => {
      closeDbs();
      reject(err);
    };
    server.once('error', onError);
    server.listen(listenCfg.port, listenCfg.host, () => {
      server.removeListener('error', onError);
      const address = server.address();
      const actualPort = typeof address === 'object' && address ? address.port : listenCfg.port;
      console.log(`Al-Wahyain Backend API running on http://${listenCfg.host}:${actualPort}`);
      console.log(`  • Corpus DB : ${DB_PATH}`);
      console.log(`  • User DB   : ${USER_DB_PATH}`);
      resolve({
        server,
        port: actualPort,
        host: listenCfg.host,
        url: `http://${listenCfg.host}:${actualPort}`
      });
    });
  });
}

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
