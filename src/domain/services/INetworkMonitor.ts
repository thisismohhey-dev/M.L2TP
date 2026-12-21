import type { GeoLocationInfo, NetworkTelemetry } from '../entities/ConnectionStatus';

export interface PingResult {
  host: string;
  latencyMs: number | null;
  jitterMs: number | null;
  packetLossPct: number;
}

export interface INetworkMonitor {
  /** Measures latency, jitter, and packet loss to a host (defaults to 1.1.1.1 or active VPN server). */
  pingHost(host: string, count?: number): Promise<PingResult>;

  /** Fetches current public IP, country, city, and ISP. */
  fetchGeoLocation(forceRefresh?: boolean): Promise<GeoLocationInfo | null>;

  /** Samples current network throughput (download/upload Bps), ping, and quality. */
  sampleTelemetry(targetHost: string | null, preferredInterface?: string | null): Promise<NetworkTelemetry>;

  /** Resets accumulated session counters when a new VPN session starts or stops. */
  resetSessionCounters(): void;
}
