import type { VpnProfileProps } from '../entities/VpnProfile';

export interface DialResult {
  success: boolean;
  connectionName: string;
  message: string;
}

export interface IVpnDialer {
  /** Ensures the OS-level L2TP VPN profile exists and matches our stored settings. */
  ensureProfile(profile: VpnProfileProps): Promise<void>;

  /** Removes the OS-level L2TP VPN profile if it exists. */
  removeProfile(profileId: string): Promise<void>;

  /** Connects to the given L2TP profile. */
  connect(profile: VpnProfileProps): Promise<DialResult>;

  /** Disconnects the currently active M.L2TP connection (or specific profile). */
  disconnect(profileId?: string): Promise<DialResult>;

  /** Returns the active Windows connection names managed by M.L2TP (prefixed with ML2TP_). */
  getActiveConnections(): Promise<string[]>;
}
