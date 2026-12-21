import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, Menu, nativeImage, Tray } from 'electron';
import { createAppContainer, type AppContainer } from './container';
import { registerIpcHandlers } from './ipcHandlers';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let container: AppContainer | null = null;
let syncInterval: ReturnType<typeof setInterval> | null = null;
let isQuitting = false;

function getDistDir(): string {
  return path.join(app.getAppPath(), 'dist');
}

function resolveAssetPath(relativePath: string): string {
  const distCandidate = path.join(getDistDir(), relativePath);
  if (fs.existsSync(distCandidate)) return distCandidate;
  return path.join(app.getAppPath(), relativePath);
}

function createWindow(): BrowserWindow {
  const iconPath = resolveAssetPath('assets/icon.png');
  const icon = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : undefined;

  const win = new BrowserWindow({
    width: 420,
    height: 730,
    minWidth: 420,
    minHeight: 730,
    maxWidth: 420,
    maxHeight: 730,
    title: 'M.L2TP',
    icon,
    frame: false,
    backgroundColor: '#07090d',
    show: true,
    center: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(getDistDir(), 'preload', 'index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Disable native Windows right-click system menu (Restore / Move / Size / Minimize / Maximize)
  win.on('system-context-menu', (event) => {
    event.preventDefault();
  });

  if (process.platform === 'win32') {
    const WM_NCRBUTTONDOWN = 0x00a4;
    const WM_NCRBUTTONUP = 0x00a5;
    const WM_POPUPSYSTEMMENU = 0x0313;
    const WM_SYSCOMMAND = 0x0112;
    const SC_MAXIMIZE = 0xf030;
    const SC_MINIMIZE = 0xf020;

    win.hookWindowMessage(WM_NCRBUTTONDOWN, () => {});
    win.hookWindowMessage(WM_NCRBUTTONUP, () => {});
    win.hookWindowMessage(WM_POPUPSYSTEMMENU, () => {});
    win.hookWindowMessage(WM_SYSCOMMAND, (wParam) => {
      const cmd = wParam.readUInt32LE(0) & 0xfff0;
      if (cmd === SC_MAXIMIZE) {
        return;
      }
      if (cmd === SC_MINIMIZE) {
        win.hide();
      }
    });
  }

  // Send to system tray (next to the clock) instead of taskbar or quitting
  win.on('minimize', () => {
    win.hide();
  });

  win.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      win.hide();
    }
  });

  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });

  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error(`[M.L2TP] did-fail-load (${code}): ${desc} -> ${url}`);
  });

  win.webContents.on('console-message', (event) => {
    if (event.level === 'error' || event.level === 'warning') {
      console.error(`[Renderer] (${event.level}) ${event.message} [${event.sourceId}:${event.lineNumber}]`);
    }
  });

  const htmlPath = path.join(getDistDir(), 'renderer', 'index.html');
  win.loadFile(htmlPath);

  win.on('closed', () => {
    mainWindow = null;
  });

  return win;
}

function createTray(): void {
  const iconPath = resolveAssetPath('assets/icon.png');
  if (!fs.existsSync(iconPath)) return;

  const icon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip('M.L2TP — L2TP/IPsec VPN Manager');

  const toggleWindow = (): void => {
    if (!mainWindow) {
      mainWindow = createWindow();
      return;
    }
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  };

  const updateTrayMenu = (): void => {
    if (!tray || !container) return;
    const state = container.session.getState();
    const statusLabel =
      state.phase === 'connected'
        ? `● Connected: ${state.activeProfileName}`
        : `○ ${state.phase.toUpperCase()}`;

    const menu = Menu.buildFromTemplate([
      { label: 'M.L2TP', enabled: false },
      { label: statusLabel, enabled: false },
      { type: 'separator' },
      {
        label: 'Open M.L2TP',
        click: () => {
          if (!mainWindow) {
            mainWindow = createWindow();
          } else {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      {
        label: 'Disconnect VPN',
        enabled: state.phase === 'connected',
        click: () => {
          container?.session.disconnect().catch(() => {});
        },
      },
      { type: 'separator' },
      {
        label: 'Quit M.L2TP',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);

    tray.setContextMenu(menu);
  };

  tray.on('click', toggleWindow);
  tray.on('double-click', () => {
    if (!mainWindow) {
      mainWindow = createWindow();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  container?.session.onStateChange(updateTrayMenu);
  updateTrayMenu();
}

async function bootstrap(): Promise<void> {
  const dbDir = path.join(app.getPath('userData'), 'data');
  const dbPath = path.join(dbDir, 'm-l2tp.db');
  const wasmDir = path.join(getDistDir(), 'wasm');

  console.log('[M.L2TP] Initializing SQLite database:', dbPath);
  container = await createAppContainer(dbPath, wasmDir);
  console.log('[M.L2TP] Database ready, registering IPC handlers');

  registerIpcHandlers(
    container,
    () => mainWindow,
    {
      name: 'M.L2TP',
      version: app.getVersion(),
      dbPath,
      platform: process.platform,
    },
  );

  await container.session.log('info', 'BOOT', `M.L2TP initialized · SQLite ready (${dbPath})`);

  mainWindow = createWindow();
  createTray();
  console.log('[M.L2TP] Window created');

  // Sync OS VPN state without blocking window appearance
  container.session.syncWithOs().catch(() => {});

  syncInterval = setInterval(() => {
    container?.session.syncWithOs().catch(() => {});
  }, 5_000);
}

app.setName('M.L2TP');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    bootstrap().catch((err) => {
      const msg = err instanceof Error ? err.stack ?? err.message : String(err);
      console.error('Failed to bootstrap M.L2TP:', msg);
      try {
        fs.writeFileSync(path.join(app.getPath('userData'), 'startup-error.log'), msg);
      } catch {
        // ignore
      }
      app.quit();
    });
  });

  app.on('window-all-closed', () => {
    // Keep app running in system tray on Windows/Linux until Quit is selected.
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (syncInterval) clearInterval(syncInterval);
    tray?.destroy();
    container?.dispose();
  });
}
