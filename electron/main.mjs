import { app, BrowserWindow, shell, ipcMain, session } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Only disable Chromium sandbox when explicitly requested via ALWAHYAIN_NO_SANDBOX=1
if (process.platform === 'linux' && process.env.ALWAHYAIN_NO_SANDBOX === '1') {
  app.commandLine.appendSwitch('no-sandbox');
}

// ============================================================================
// Best Practice #1 & #2:
// - Keep 447MB Corpus DB (quran_study.db) outside app.asar in extraResources
// - Store writable User DB (user_study.db) in OS userData directory (%APPDATA% / ~/.config)
// ============================================================================
const isPackaged = app.isPackaged;
const rootDir = path.join(__dirname, '..');
const resourcesDir = isPackaged ? process.resourcesPath : rootDir;

const corpusDbPath = isPackaged
  ? path.join(resourcesDir, 'data', 'quran_study.db')
  : path.join(rootDir, 'data', 'quran_study.db');

const fontsDir = isPackaged
  ? path.join(resourcesDir, 'fonts')
  : path.join(rootDir, 'public', 'fonts');

const staticDir = path.join(rootDir, 'dist');
const userDataDir = app.getPath('userData');
const userDbPath = path.join(userDataDir, 'user_study.db');
const windowStatePath = path.join(userDataDir, 'window-state.json');

process.env.CORPUS_DB_PATH = corpusDbPath;
process.env.USER_DB_PATH = userDbPath;
process.env.STATIC_DIR = staticDir;
process.env.FONTS_DIR = fontsDir;
process.env.AUDIO_DIR = path.join(userDataDir, 'audio');
process.env.FONTS_CACHE_DIR = isPackaged
  ? path.join(userDataDir, 'fonts_cache')
  : fontsDir;

function loadWindowState() {
  try {
    if (fs.existsSync(windowStatePath)) {
      return JSON.parse(fs.readFileSync(windowStatePath, 'utf-8'));
    }
  } catch {
    // Ignore corrupted state file
  }
  return { width: 1380, height: 880, isMaximized: false };
}

function saveWindowState(win) {
  if (!win) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = win.getBounds();
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(
      windowStatePath,
      JSON.stringify({ ...bounds, isMaximized }, null, 2),
      'utf-8'
    );
  } catch {
    // Ignore write errors
  }
}

let mainWindow = null;
let backendInfo = null;

async function createWindow() {
  // Best Practice #3: Start local SQLite API & asset server on 127.0.0.1
  // Uses port 3001 in dev mode (for Vite proxy compatibility) or ephemeral port 0 in packaged desktop app
  const { startServer } = await import('../server/index.mjs');
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  const targetPort = devUrl ? Number(process.env.PORT || 3001) : 0;

  try {
    backendInfo = await startServer(targetPort, '127.0.0.1');
  } catch (err) {
    // Fallback to ephemeral port if 3001 is already running from `npm run start`
    backendInfo = await startServer(0, '127.0.0.1');
  }

  const winState = loadWindowState();

  mainWindow = new BrowserWindow({
    width: winState.width || 1380,
    height: winState.height || 880,
    x: winState.x,
    y: winState.y,
    minWidth: 960,
    minHeight: 640,
    title: 'الوحيين — Al-Wahyain | قرآنی مطالعہ، صرف و نحو اور تقابلی تفاسیر',
    icon: path.join(isPackaged ? resourcesDir : path.join(rootDir, 'public'), 'icon.png'),
    backgroundColor: '#0f172a',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  if (winState.isMaximized) {
    mainWindow.maximize();
  }

  mainWindow.on('close', () => saveWindowState(mainWindow));

  const allowedOrigins = new Set();
  if (backendInfo?.url) {
    try {
      allowedOrigins.add(new URL(backendInfo.url).origin);
    } catch {}
  }
  if (devUrl) {
    try {
      allowedOrigins.add(new URL(devUrl).origin);
    } catch {}
  }

  // Prevent navigation away from trusted local origin
  mainWindow.webContents.on('will-navigate', (event, navigationUrl) => {
    try {
      const target = new URL(navigationUrl);
      if (allowedOrigins.has(target.origin)) {
        return;
      }
    } catch {
      // Malformed URL — block navigation
    }
    event.preventDefault();
  });

  // Strictly deny popups; open external https:// links in the system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:') {
        shell.openExternal(url);
      }
    } catch {
      // Ignore malformed URLs
    }
    return { action: 'deny' };
  });

  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    await mainWindow.loadURL(backendInfo.url);
  }

  // Automated smoke test verification when ALWAHYAIN_SELF_TEST=1
  if (process.env.ALWAHYAIN_SELF_TEST === '1') {
    try {
      const integrityRes = await fetch(`${backendInfo.url}/api/integrity`);
      if (!integrityRes.ok) {
        throw new Error(`/api/integrity returned status ${integrityRes.status}`);
      }
      const integrity = await integrityRes.json();
      if (integrity?.ok !== true) {
        throw new Error(`/api/integrity ok !== true: ${JSON.stringify(integrity)}`);
      }

      for (const dirEnv of ['AUDIO_DIR', 'FONTS_CACHE_DIR']) {
        const dirPath = process.env[dirEnv];
        if (!dirPath) {
          throw new Error(`Missing required writable directory env: ${dirEnv}`);
        }
        fs.mkdirSync(dirPath, { recursive: true });
        const probeFile = path.join(dirPath, '.probe');
        fs.writeFileSync(probeFile, 'ok', 'utf-8');
        fs.unlinkSync(probeFile);
      }

      const res = await fetch(`${backendInfo.url}/api/surahs`);
      const surahs = await res.json();
      const bmRes = await fetch(`${backendInfo.url}/api/bookmarks`);
      const bookmarks = await bmRes.json();
      const fontRes = await fetch(`${backendInfo.url}/api/fonts/qcf_v2/p1.woff2`);
      console.log(`[DESKTOP SELF-TEST PASSED] UI Loaded | Integrity: ok | Writable Cache Dirs Verified | Surahs: ${surahs.length} | Bookmarks: ${bookmarks.length} | QCF Font Status: ${fontRes.status} | URL: ${backendInfo.url}`);
      setTimeout(() => app.quit(), 400);
    } catch (err) {
      console.error('[DESKTOP SELF-TEST FAILED]', err);
      app.exit(1);
    }
  }
}

ipcMain.handle('alwahyain:get-runtime-info', () => ({
  appName: 'Al-Wahyain (الوحيين)',
  version: app.getVersion(),
  isDesktop: true,
  isPackaged,
  corpusDbPath,
  userDbPath,
  apiUrl: backendInfo?.url || null,
  platform: process.platform,
  arch: process.arch
}));

ipcMain.handle('alwahyain:open-external', async (_event, url) => {
  if (typeof url === 'string') {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:') {
        await shell.openExternal(url);
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
});

function installCspHeaders() {
  const isDevMode = Boolean(process.env.VITE_DEV_SERVER_URL);
  const scriptSrc = isDevMode
    ? "script-src 'self' 'unsafe-inline';"
    : "script-src 'self';";
  const connectSrc = isDevMode
    ? "connect-src 'self' http://127.0.0.1:* http://localhost:* ws://localhost:* ws://127.0.0.1:*;"
    : "connect-src 'self' http://127.0.0.1:* http://localhost:*;";
  const electronCsp =
    `default-src 'self'; ${scriptSrc} style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob: https://everyayah.com https://verses.quran.com; ${connectSrc} object-src 'none'; base-uri 'self'; frame-ancestors 'none';`;

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = { ...(details.responseHeaders || {}) };
    for (const key of Object.keys(responseHeaders)) {
      if (key.toLowerCase() === 'content-security-policy') {
        delete responseHeaders[key];
      }
    }
    responseHeaders['Content-Security-Policy'] = [electronCsp];
    callback({ responseHeaders });
  });
}

app.whenReady().then(() => {
  installCspHeaders();
  createWindow().catch((err) => {
    console.error('Failed to create main window:', err);
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow().catch((err) => {
        console.error('Failed to create main window on activate:', err);
      });
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
