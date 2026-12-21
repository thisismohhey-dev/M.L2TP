import type { ActivityLogEntry } from '../../domain/entities/ActivityLog';
import type {
  ConnectionState,
  GeoLocationInfo,
  NetworkTelemetry,
} from '../../domain/entities/ConnectionStatus';
import { buildWindowsConnectionName } from '../../domain/entities/VpnProfile';
import type { IActivityLogRepository } from '../../domain/repositories/IActivityLogRepository';
import type { IVpnProfileRepository } from '../../domain/repositories/IVpnProfileRepository';
import type { INetworkMonitor, PingResult } from '../../domain/services/INetworkMonitor';
import type { IVpnDialer } from '../../domain/services/IVpnDialer';

export type StateListener = (state: ConnectionState) => void;
export type LogListener = (entry: ActivityLogEntry) => void;

export class VpnSessionCoordinator {
  private state: ConnectionState = {
    phase: 'disconnected',
    activeProfileId: null,
    activeProfileName: null,
    serverAddress: null,
    connectedSince: null,
    lastError: null,
  };

  private readonly stateListeners = new Set<StateListener>();
  private readonly logListeners = new Set<LogListener>();

  constructor(
    private readonly profileRepo: IVpnProfileRepository,
    private readonly logRepo: IActivityLogRepository,
    private readonly vpnDialer: IVpnDialer,
    private readonly networkMonitor: INetworkMonitor,
  ) {}

  onStateChange(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  onLog(listener: LogListener): () => void {
    this.logListeners.add(listener);
    return () => this.logListeners.delete(listener);
  }

  getState(): ConnectionState {
    return { ...this.state };
  }

  private setState(next: ConnectionState): void {
    this.state = next;
    for (const listener of this.stateListeners) {
      listener(this.getState());
    }
  }

  async log(level: ActivityLogEntry['level'], source: string, message: string): Promise<ActivityLogEntry> {
    const entry = await this.logRepo.append({ level, source, message });
    for (const listener of this.logListeners) {
      listener(entry);
    }
    return entry;
  }

  async listLogs(limit = 80): Promise<ActivityLogEntry[]> {
    return this.logRepo.listRecent(limit);
  }

  async clearLogs(): Promise<void> {
    await this.logRepo.clear();
  }

  async syncWithOs(): Promise<ConnectionState> {
    if (this.state.phase === 'connecting' || this.state.phase === 'disconnecting') {
      return this.getState();
    }

    try {
      const activeNames = await this.vpnDialer.getActiveConnections();
      const profiles = await this.profileRepo.findAll();

      const matched = profiles.find((p) =>
        activeNames.some((n) => n.toLowerCase() === buildWindowsConnectionName(p.id).toLowerCase()),
      );

      if (matched) {
        if (this.state.phase !== 'connected' || this.state.activeProfileId !== matched.id) {
          this.setState({
            phase: 'connected',
            activeProfileId: matched.id,
            activeProfileName: matched.name,
            serverAddress: matched.serverAddress,
            connectedSince: this.state.connectedSince ?? Date.now(),
            lastError: null,
          });
        }
      } else if (this.state.phase === 'connected') {
        await this.log('warn', 'TUNNEL', `Tunnel "${this.state.activeProfileName ?? 'L2TP'}" dropped externally.`);
        this.networkMonitor.resetSessionCounters();
        this.setState({
          phase: 'disconnected',
          activeProfileId: null,
          activeProfileName: null,
          serverAddress: null,
          connectedSince: null,
          lastError: null,
        });
      }
    } catch {
      // Ignore transient OS query errors during background sync.
    }

    return this.getState();
  }

  async connect(profileId: string): Promise<ConnectionState> {
    const profile = await this.profileRepo.findById(profileId);
    if (!profile) {
      const msg = `Profile "${profileId}" does not exist.`;
      await this.log('error', 'TUNNEL', msg);
      throw new Error(msg);
    }

    if (this.state.phase === 'connected' && this.state.activeProfileId === profile.id) {
      return this.getState();
    }

    if (this.state.phase === 'connected' && this.state.activeProfileId) {
      await this.disconnect();
    }

    this.setState({
      phase: 'connecting',
      activeProfileId: profile.id,
      activeProfileName: profile.name,
      serverAddress: profile.serverAddress,
      connectedSince: null,
      lastError: null,
    });

    await this.log('info', 'L2TP', `Provisioning tunnel "${profile.name}" -> ${profile.serverAddress}...`);

    try {
      await this.vpnDialer.ensureProfile(profile);
      await this.log('info', 'RASDIAL', `Dialing L2TP/IPsec as "${profile.username}"...`);

      const result = await this.vpnDialer.connect(profile);
      if (!result.success) {
        await this.log('error', 'RASDIAL', result.message);
        this.setState({
          phase: 'error',
          activeProfileId: profile.id,
          activeProfileName: profile.name,
          serverAddress: profile.serverAddress,
          connectedSince: null,
          lastError: result.message,
        });
        return this.getState();
      }

      const now = Date.now();
      await this.profileRepo.recordConnection(profile.id, now);
      this.networkMonitor.resetSessionCounters();

      this.setState({
        phase: 'connected',
        activeProfileId: profile.id,
        activeProfileName: profile.name,
        serverAddress: profile.serverAddress,
        connectedSince: now,
        lastError: null,
      });

      await this.log('ok', 'TUNNEL', `Connected to "${profile.name}" (${profile.serverAddress})`);
      // Trigger a fresh GeoIP lookup in the background so the UI updates exit location promptly.
      this.networkMonitor.fetchGeoLocation(true).catch(() => {});

      return this.getState();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.log('error', 'TUNNEL', `Connection failed: ${message}`);
      this.setState({
        phase: 'error',
        activeProfileId: profile.id,
        activeProfileName: profile.name,
        serverAddress: profile.serverAddress,
        connectedSince: null,
        lastError: message,
      });
      return this.getState();
    }
  }

  async disconnect(): Promise<ConnectionState> {
    const previousName = this.state.activeProfileName;
    const previousId = this.state.activeProfileId ?? undefined;

    this.setState({
      ...this.state,
      phase: 'disconnecting',
      lastError: null,
    });

    await this.log('info', 'RASDIAL', `Disconnecting ${previousName ?? 'active L2TP tunnel'}...`);

    try {
      await this.vpnDialer.disconnect(previousId);
      this.networkMonitor.resetSessionCounters();

      this.setState({
        phase: 'disconnected',
        activeProfileId: null,
        activeProfileName: null,
        serverAddress: null,
        connectedSince: null,
        lastError: null,
      });

      await this.log('ok', 'TUNNEL', `Disconnected${previousName ? ` from "${previousName}"` : ''}.`);
      this.networkMonitor.fetchGeoLocation(true).catch(() => {});
      return this.getState();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.log('error', 'TUNNEL', `Disconnect error: ${message}`);
      this.setState({
        phase: 'error',
        activeProfileId: this.state.activeProfileId,
        activeProfileName: this.state.activeProfileName,
        serverAddress: this.state.serverAddress,
        connectedSince: this.state.connectedSince,
        lastError: message,
      });
      return this.getState();
    }
  }

  async sampleTelemetry(): Promise<NetworkTelemetry> {
    const preferredIface =
      this.state.phase === 'connected' && this.state.activeProfileId
        ? buildWindowsConnectionName(this.state.activeProfileId)
        : null;
    const targetHost = this.state.serverAddress ?? '1.1.1.1';
    return this.networkMonitor.sampleTelemetry(targetHost, preferredIface);
  }

  async pingProfile(profileId: string): Promise<PingResult> {
    const profile = await this.profileRepo.findById(profileId);
    if (!profile) {
      throw new Error(`Profile not found: ${profileId}`);
    }
    const result = await this.networkMonitor.pingHost(profile.serverAddress, 2);
    await this.log(
      result.latencyMs !== null ? 'info' : 'warn',
      'PING',
      result.latencyMs !== null
        ? `${profile.name} (${profile.serverAddress}) -> ${result.latencyMs}ms (loss ${result.packetLossPct}%)`
        : `${profile.name} (${profile.serverAddress}) -> unreachable`,
    );
    return result;
  }

  async refreshGeo(): Promise<GeoLocationInfo | null> {
    const geo = await this.networkMonitor.fetchGeoLocation(true);
    if (geo) {
      await this.log('info', 'GEOIP', `Exit node: ${geo.ip} · ${geo.city}, ${geo.country} (${geo.isp})`);
    }
    return geo;
  }
}
