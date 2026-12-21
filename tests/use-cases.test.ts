import { describe, expect, it } from 'bun:test';
import { CreateProfileUseCase } from '../src/application/use-cases/CreateProfileUseCase';
import { DeleteProfileUseCase } from '../src/application/use-cases/DeleteProfileUseCase';
import { UpdateProfileUseCase } from '../src/application/use-cases/UpdateProfileUseCase';
import { VpnSessionCoordinator } from '../src/application/use-cases/VpnSessionCoordinator';
import { buildWindowsConnectionName, type VpnProfileProps } from '../src/domain/entities/VpnProfile';
import type { INetworkMonitor } from '../src/domain/services/INetworkMonitor';
import type { IVpnDialer } from '../src/domain/services/IVpnDialer';
import { createDatabase } from '../src/infrastructure/database/connection';
import { DrizzleActivityLogRepository } from '../src/infrastructure/database/DrizzleActivityLogRepository';
import { DrizzleVpnProfileRepository } from '../src/infrastructure/database/DrizzleVpnProfileRepository';

function createMockDialer(): IVpnDialer & { active: Set<string>; removed: string[] } {
  const active = new Set<string>();
  const removed: string[] = [];

  return {
    active,
    removed,
    async ensureProfile(_profile: VpnProfileProps) {},
    async removeProfile(profileId: string) {
      removed.push(profileId);
      active.delete(buildWindowsConnectionName(profileId));
    },
    async connect(profile: VpnProfileProps) {
      const name = buildWindowsConnectionName(profile.id);
      active.add(name);
      return { success: true, connectionName: name, message: 'Connected' };
    },
    async disconnect(profileId?: string) {
      if (profileId) {
        active.delete(buildWindowsConnectionName(profileId));
      } else {
        active.clear();
      }
      return { success: true, connectionName: 'ML2TP', message: 'Disconnected' };
    },
    async getActiveConnections() {
      return Array.from(active);
    },
  };
}

function createMockNetworkMonitor(): INetworkMonitor {
  return {
    async pingHost(host: string) {
      return { host, latencyMs: 42, jitterMs: 3, packetLossPct: 0 };
    },
    async fetchGeoLocation() {
      return {
        ip: '185.220.101.4',
        country: 'Germany',
        countryCode: 'DE',
        city: 'Frankfurt',
        isp: 'Hetzner',
        fetchedAt: Date.now(),
      };
    },
    async sampleTelemetry() {
      return {
        pingMs: 42,
        jitterMs: 3,
        packetLossPct: 0,
        quality: 'excellent',
        downloadBps: 120_000,
        uploadBps: 24_000,
        totalRxBytes: 500_000,
        totalTxBytes: 80_000,
        interfaceName: 'ML2TP_test',
        geo: null,
        sampledAt: Date.now(),
      };
    },
    resetSessionCounters() {},
  };
}

describe('Application: Use Cases & Session Coordinator', () => {
  it('runs full profile lifecycle and connect/disconnect flow', async () => {
    const ctx = await createDatabase(null);
    const profileRepo = new DrizzleVpnProfileRepository(ctx);
    const logRepo = new DrizzleActivityLogRepository(ctx);
    const dialer = createMockDialer();
    const monitor = createMockNetworkMonitor();

    const createProfile = new CreateProfileUseCase(profileRepo, logRepo);
    const updateProfile = new UpdateProfileUseCase(profileRepo, logRepo);
    const deleteProfile = new DeleteProfileUseCase(profileRepo, logRepo, dialer);
    const session = new VpnSessionCoordinator(profileRepo, logRepo, dialer, monitor);

    const profile = await createProfile.execute({
      name: 'DE-Node',
      serverAddress: '185.220.101.4',
      preSharedKey: 'psk-key',
      username: 'user1',
      password: 'pass1',
      regionLabel: 'DE',
    });

    const updated = await updateProfile.execute({
      id: profile.id,
      name: 'DE-Frankfurt',
    });
    expect(updated.name).toBe('DE-Frankfurt');

    const connected = await session.connect(profile.id);
    expect(connected.phase).toBe('connected');
    expect(connected.activeProfileId).toBe(profile.id);

    const ping = await session.pingProfile(profile.id);
    expect(ping.latencyMs).toBe(42);

    const disconnected = await session.disconnect();
    expect(disconnected.phase).toBe('disconnected');

    const deleted = await deleteProfile.execute(profile.id);
    expect(deleted).toBe(true);
    expect(dialer.removed).toContain(profile.id);

    ctx.close();
  });
});
