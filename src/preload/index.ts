import { contextBridge, ipcRenderer } from 'electron';
import type { ActivityLogEntry } from '../domain/entities/ActivityLog';
import type { ConnectionState } from '../domain/entities/ConnectionStatus';
import type {
  CreateVpnProfileInput,
  UpdateVpnProfileInput,
} from '../domain/entities/VpnProfile';
import type { Ml2tpBridgeApi } from '../shared/ipcTypes';

const api: Ml2tpBridgeApi = {
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  listProfiles: () => ipcRenderer.invoke('profiles:list'),
  createProfile: (input: CreateVpnProfileInput) => ipcRenderer.invoke('profiles:create', input),
  updateProfile: (input: UpdateVpnProfileInput) => ipcRenderer.invoke('profiles:update', input),
  deleteProfile: (id: string) => ipcRenderer.invoke('profiles:delete', id),

  getConnectionState: () => ipcRenderer.invoke('vpn:state'),
  connectProfile: (id: string) => ipcRenderer.invoke('vpn:connect', id),
  disconnectVpn: () => ipcRenderer.invoke('vpn:disconnect'),
  pingProfile: (id: string) => ipcRenderer.invoke('vpn:ping', id),
  sampleTelemetry: () => ipcRenderer.invoke('net:telemetry'),
  refreshGeo: () => ipcRenderer.invoke('net:geo'),

  listLogs: (limit?: number) => ipcRenderer.invoke('logs:list', limit),
  clearLogs: () => ipcRenderer.invoke('logs:clear'),

  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  windowToggleAlwaysOnTop: () => ipcRenderer.invoke('window:toggle-pin'),
  openExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url),

  onConnectionStateChanged: (callback: (state: ConnectionState) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: ConnectionState) => callback(state);
    ipcRenderer.on('event:connection-state', handler);
    return () => ipcRenderer.removeListener('event:connection-state', handler);
  },

  onLogAppended: (callback: (entry: ActivityLogEntry) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, entry: ActivityLogEntry) => callback(entry);
    ipcRenderer.on('event:log-appended', handler);
    return () => ipcRenderer.removeListener('event:log-appended', handler);
  },
};

contextBridge.exposeInMainWorld('ml2tp', api);
