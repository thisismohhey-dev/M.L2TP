export type ConnectionPhase =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'disconnecting'
  | 'error';

export type SignalQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'offline';

export interface GeoLocationInfo {
  ip: string;
  country: string;
  countryCode: string;
  city: string;
  isp: string;
  fetchedAt: number;
}

export interface NetworkTelemetry {
  pingMs: number | null;
  jitterMs: number | null;
  packetLossPct: number;
  quality: SignalQuality;
  downloadBps: number;
  uploadBps: number;
  totalRxBytes: number;
  totalTxBytes: number;
  interfaceName: string | null;
  geo: GeoLocationInfo | null;
  sampledAt: number;
}

export interface ConnectionState {
  phase: ConnectionPhase;
  activeProfileId: string | null;
  activeProfileName: string | null;
  serverAddress: string | null;
  connectedSince: number | null;
  lastError: string | null;
}

export function evaluateSignalQuality(
  pingMs: number | null,
  packetLossPct: number,
): SignalQuality {
  if (pingMs === null || packetLossPct >= 50) return 'offline';
  if (pingMs <= 70 && packetLossPct === 0) return 'excellent';
  if (pingMs <= 140 && packetLossPct <= 5) return 'good';
  if (pingMs <= 250 && packetLossPct <= 15) return 'fair';
  return 'poor';
}
