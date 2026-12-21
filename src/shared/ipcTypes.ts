import type { ActivityLogEntry } from '../domain/entities/ActivityLog';
import type {
  ConnectionState,
  GeoLocationInfo,
  NetworkTelemetry,
} from '../domain/entities/ConnectionStatus';
import type {
  CreateVpnProfileInput,
  UpdateVpnProfileInput,
  VpnProfileProps,
} from '../domain/entities/VpnProfile';
import type { PingResult } from '../domain/services/INetworkMonitor';

export interface AppInfo {
  name: string;
  version: string;
  dbPath: string;
  platform: string;
}

export interface Ml2tpBridgeApi {
  getAppInfo(): Promise<AppInfo>;
  listProfiles(): Promise<VpnProfileProps[]>;
  createProfile(input: CreateVpnProfileInput): Promise<VpnProfileProps>;
  updateProfile(input: UpdateVpnProfileInput): Promise<VpnProfileProps>;
  deleteProfile(id: string): Promise<boolean>;

  getConnectionState(): Promise<ConnectionState>;
  connectProfile(id: string): Promise<ConnectionState>;
  disconnectVpn(): Promise<ConnectionState>;
  pingProfile(id: string): Promise<PingResult>;
  sampleTelemetry(): Promise<NetworkTelemetry>;
  refreshGeo(): Promise<GeoLocationInfo | null>;

  listLogs(limit?: number): Promise<ActivityLogEntry[]>;
  clearLogs(): Promise<void>;

  windowMinimize(): Promise<void>;
  windowClose(): Promise<void>;
  windowToggleAlwaysOnTop(): Promise<boolean>;
  openExternal(url: string): Promise<void>;

  onConnectionStateChanged(callback: (state: ConnectionState) => void): () => void;
  onLogAppended(callback: (entry: ActivityLogEntry) => void): () => void;
}
