import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  evaluateSignalQuality,
  type GeoLocationInfo,
  type NetworkTelemetry,
} from '../../domain/entities/ConnectionStatus';
import type { INetworkMonitor, PingResult } from '../../domain/services/INetworkMonitor';

const execFileAsync = promisify(execFile);

interface AdapterSample {
  name: string;
  rxBytes: number;
  txBytes: number;
  timestamp: number;
}

const GEO_CACHE_TTL_MS = 45_000;
const PING_WINDOW_SIZE = 6;

export class WindowsNetworkMonitor implements INetworkMonitor {
  private lastAdapterSample: AdapterSample | null = null;
  private sessionBaseRx = 0;
  private sessionBaseTx = 0;
  private cachedGeo: GeoLocationInfo | null = null;
  private recentPings: Array<number | null> = [];

  resetSessionCounters(): void {
    this.lastAdapterSample = null;
    this.sessionBaseRx = 0;
    this.sessionBaseTx = 0;
    this.recentPings = [];
  }

  async pingHost(host: string, count = 2): Promise<PingResult> {
    const safeHost = host.replace(/[^a-zA-Z0-9.-]/g, '') || '1.1.1.1';
    try {
      const { stdout } = await execFileAsync(
        'ping.exe',
        ['-n', String(Math.max(1, Math.min(count, 4))), '-w', '1200', safeHost],
        { timeout: 6_000, windowsHide: true },
      );

      const times: number[] = [];
      const regex = /(?:time|temps|Zeit)[=<](\d+)\s*ms/gi;
      let match: RegExpExecArray | null = regex.exec(stdout);
      while (match !== null) {
        const val = Number.parseInt(match[1], 10);
        if (!Number.isNaN(val)) times.push(val);
        match = regex.exec(stdout);
      }

      if (times.length === 0) {
        return { host: safeHost, latencyMs: null, jitterMs: null, packetLossPct: 100 };
      }

      const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
      let jitter = 0;
      if (times.length > 1) {
        let diffs = 0;
        for (let i = 1; i < times.length; i++) {
          diffs += Math.abs(times[i] - times[i - 1]);
        }
        jitter = Math.round(diffs / (times.length - 1));
      }

      const lossPct = Math.round(((count - times.length) / count) * 100);
      return {
        host: safeHost,
        latencyMs: avg,
        jitterMs: jitter,
        packetLossPct: Math.max(0, lossPct),
      };
    } catch {
      return { host: safeHost, latencyMs: null, jitterMs: null, packetLossPct: 100 };
    }
  }

  async fetchGeoLocation(forceRefresh = false): Promise<GeoLocationInfo | null> {
    if (
      !forceRefresh &&
      this.cachedGeo &&
      Date.now() - this.cachedGeo.fetchedAt < GEO_CACHE_TTL_MS
    ) {
      return this.cachedGeo;
    }

    const providers: Array<() => Promise<GeoLocationInfo | null>> = [
      async () => {
        const res = await fetch('https://ipwho.is/', {
          signal: AbortSignal.timeout(4500),
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          success?: boolean;
          ip?: string;
          country?: string;
          country_code?: string;
          city?: string;
          connection?: { isp?: string; org?: string };
        };
        if (data.success === false || !data.ip) return null;
        return {
          ip: data.ip,
          country: data.country ?? 'Unknown',
          countryCode: data.country_code ?? '--',
          city: data.city ?? '',
          isp: data.connection?.isp ?? data.connection?.org ?? 'Unknown ISP',
          fetchedAt: Date.now(),
        };
      },
      async () => {
        const res = await fetch(
          'http://ip-api.com/json/?fields=status,country,countryCode,city,isp,query',
          { signal: AbortSignal.timeout(4500) },
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          status?: string;
          query?: string;
          country?: string;
          countryCode?: string;
          city?: string;
          isp?: string;
        };
        if (data.status !== 'success' || !data.query) return null;
        return {
          ip: data.query,
          country: data.country ?? 'Unknown',
          countryCode: data.countryCode ?? '--',
          city: data.city ?? '',
          isp: data.isp ?? 'Unknown ISP',
          fetchedAt: Date.now(),
        };
      },
    ];

    for (const provider of providers) {
      try {
        const info = await provider();
        if (info) {
          this.cachedGeo = info;
          return info;
        }
      } catch {
        // Try next provider.
      }
    }

    return this.cachedGeo;
  }

  private async readAdapterStats(preferredInterface?: string | null): Promise<AdapterSample | null> {
    const preferredEscaped = (preferredInterface ?? '').replace(/'/g, "''");
    const script = `
$pref = '${preferredEscaped}'
$stats = Get-NetAdapterStatistics -ErrorAction SilentlyContinue
if (-not $stats) { exit 0 }
$chosen = $null
if ($pref -ne '') {
  $chosen = $stats | Where-Object { $_.Name -eq $pref } | Select-Object -First 1
}
if (-not $chosen) {
  $upNames = (Get-NetAdapter -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Up' }).Name
  $chosen = $stats | Where-Object { $upNames -contains $_.Name } | Sort-Object { $_.ReceivedBytes + $_.SentBytes } -Descending | Select-Object -First 1
}
if ($chosen) {
  Write-Output ("$($chosen.Name)|$($chosen.ReceivedBytes)|$($chosen.SentBytes)")
}
`;
    try {
      const encoded = Buffer.from(script, 'utf16le').toString('base64');
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
        { timeout: 4_000, windowsHide: true },
      );

      const line = stdout.trim();
      if (!line) return null;
      const [name, rxStr, txStr] = line.split('|');
      const rxBytes = Number.parseInt(rxStr ?? '0', 10);
      const txBytes = Number.parseInt(txStr ?? '0', 10);
      if (Number.isNaN(rxBytes) || Number.isNaN(txBytes)) return null;

      return {
        name: name || 'NIC',
        rxBytes,
        txBytes,
        timestamp: Date.now(),
      };
    } catch {
      return null;
    }
  }

  async sampleTelemetry(
    targetHost: string | null,
    preferredInterface?: string | null,
  ): Promise<NetworkTelemetry> {
    const host = targetHost || '1.1.1.1';

    const [pingRes, adapterSample, geo] = await Promise.all([
      this.pingHost(host, 1),
      this.readAdapterStats(preferredInterface),
      this.fetchGeoLocation(false),
    ]);

    // Update rolling ping window for smooth jitter and packet loss
    this.recentPings.push(pingRes.latencyMs);
    if (this.recentPings.length > PING_WINDOW_SIZE) {
      this.recentPings.shift();
    }

    const validPings = this.recentPings.filter((v): v is number => v !== null);
    const lossPct = Math.round(
      ((this.recentPings.length - validPings.length) / Math.max(1, this.recentPings.length)) * 100,
    );

    let jitterMs: number | null = null;
    if (validPings.length > 1) {
      let sum = 0;
      for (let i = 1; i < validPings.length; i++) {
        sum += Math.abs(validPings[i] - validPings[i - 1]);
      }
      jitterMs = Math.round(sum / (validPings.length - 1));
    } else if (validPings.length === 1) {
      jitterMs = 0;
    }

    let downloadBps = 0;
    let uploadBps = 0;
    let totalRxBytes = 0;
    let totalTxBytes = 0;
    let interfaceName: string | null = null;

    if (adapterSample) {
      interfaceName = adapterSample.name;
      if (
        !this.lastAdapterSample ||
        this.lastAdapterSample.name !== adapterSample.name ||
        adapterSample.rxBytes < this.lastAdapterSample.rxBytes
      ) {
        this.sessionBaseRx = adapterSample.rxBytes;
        this.sessionBaseTx = adapterSample.txBytes;
      } else {
        const dtSec = Math.max(0.25, (adapterSample.timestamp - this.lastAdapterSample.timestamp) / 1000);
        downloadBps = Math.max(0, Math.round((adapterSample.rxBytes - this.lastAdapterSample.rxBytes) / dtSec));
        uploadBps = Math.max(0, Math.round((adapterSample.txBytes - this.lastAdapterSample.txBytes) / dtSec));
      }

      totalRxBytes = Math.max(0, adapterSample.rxBytes - this.sessionBaseRx);
      totalTxBytes = Math.max(0, adapterSample.txBytes - this.sessionBaseTx);
      this.lastAdapterSample = adapterSample;
    }

    const quality = evaluateSignalQuality(pingRes.latencyMs, lossPct);

    return {
      pingMs: pingRes.latencyMs,
      jitterMs,
      packetLossPct: lossPct,
      quality,
      downloadBps,
      uploadBps,
      totalRxBytes,
      totalTxBytes,
      interfaceName,
      geo,
      sampledAt: Date.now(),
    };
  }
}
