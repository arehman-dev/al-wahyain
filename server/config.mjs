import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.join(__dirname, '..');

/**
 * Resolve runtime directory and SQLite paths dynamically from `process.env`
 * so tests and Electron can override env vars before calling `createAppServer()`.
 */
export function getRuntimeConfig() {
  const fontsDir = process.env.FONTS_DIR || path.join(ROOT_DIR, 'public', 'fonts');
  return {
    rootDir: ROOT_DIR,
    corpusDbPath: process.env.CORPUS_DB_PATH || path.join(ROOT_DIR, 'data', 'quran_study.db'),
    userDbPath: process.env.USER_DB_PATH || path.join(ROOT_DIR, 'data', 'user_study.db'),
    staticDir: process.env.STATIC_DIR || path.join(ROOT_DIR, 'dist'),
    fontsDir,
    fontsCacheDir: process.env.FONTS_CACHE_DIR || fontsDir,
    audioDir: process.env.AUDIO_DIR || path.join(ROOT_DIR, 'data', 'audio')
  };
}

/**
 * Resolve bind host and port dynamically from `process.env` when omitted.
 */
export function getListenConfig(port, host) {
  const resolvedPort =
    port !== undefined
      ? port
      : process.env.PORT !== undefined
        ? Number(process.env.PORT)
        : 3001;
  const resolvedHost = host !== undefined ? host : process.env.HOST || '127.0.0.1';
  return { port: resolvedPort, host: resolvedHost };
}
