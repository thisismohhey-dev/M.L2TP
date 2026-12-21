import { ipcMain, shell, type BrowserWindow } from 'electron';
import type {
  CreateVpnProfileInput,
  UpdateVpnProfileInput,
} from '../domain/entities/VpnProfile';
import type { AppInfo } from '../shared/ipcTypes';
import type { AppContainer } from './container';

export function registerIpcHandlers(
  container: AppContainer,
  getWindow: () => BrowserWindow | null,
  appInfo: AppInfo,
): void {
  ipcMain.handle('app:info', () => appInfo);

  ipcMain.handle('profiles:list', () => container.listProfiles.execute());
  ipcMain.handle('profiles:create', (_e, input: CreateVpnProfileInput) =>
    container.createProfile.execute(input),
  );
  ipcMain.handle('profiles:update', (_e, input: UpdateVpnProfileInput) =>
    container.updateProfile.execute(input),
  );
  ipcMain.handle('profiles:delete', (_e, id: string) =>
    container.deleteProfile.execute(id),
  );

  ipcMain.handle('vpn:state', () => container.session.syncWithOs());
  ipcMain.handle('vpn:connect', (_e, id: string) => container.session.connect(id));
  ipcMain.handle('vpn:disconnect', () => container.session.disconnect());
  ipcMain.handle('vpn:ping', (_e, id: string) => container.session.pingProfile(id));
  ipcMain.handle('net:telemetry', () => container.session.sampleTelemetry());
  ipcMain.handle('net:geo', () => container.session.refreshGeo());

  ipcMain.handle('logs:list', (_e, limit?: number) =>
    container.session.listLogs(limit),
  );
  ipcMain.handle('logs:clear', () => container.session.clearLogs());

  ipcMain.handle('window:minimize', () => {
    getWindow()?.hide();
  });

  ipcMain.handle('window:close', () => {
    getWindow()?.hide();
  });

  ipcMain.handle('shell:open-external', async (_e, rawUrl: string) => {
    if (typeof rawUrl === 'string' && rawUrl.startsWith('https://')) {
      await shell.openExternal(rawUrl);
    }
  });

  ipcMain.handle('window:toggle-pin', () => {
    const win = getWindow();
    if (!win) return false;
    const next = !win.isAlwaysOnTop();
    win.setAlwaysOnTop(next, 'floating');
    return next;
  });

  container.session.onStateChange((state) => {
    const win = getWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('event:connection-state', state);
    }
  });

  container.session.onLog((entry) => {
    const win = getWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('event:log-appended', entry);
    }
  });
}
