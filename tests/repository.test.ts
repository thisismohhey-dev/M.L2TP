import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'bun:test';
import { createDatabase } from '../src/infrastructure/database/connection';
import { DrizzleActivityLogRepository } from '../src/infrastructure/database/DrizzleActivityLogRepository';
import { DrizzleVpnProfileRepository } from '../src/infrastructure/database/DrizzleVpnProfileRepository';

const tmpFiles: string[] = [];

afterEach(() => {
  for (const f of tmpFiles.splice(0)) {
    if (fs.existsSync(f)) fs.rmSync(f, { force: true });
  }
});

describe('Infrastructure: Drizzle SQLite Repositories', () => {
  it('persists CRUD operations to SQLite file on disk', async () => {
    const dbPath = path.join(os.tmpdir(), `m-l2tp-test-${Date.now()}.db`);
    tmpFiles.push(dbPath);

    const ctx1 = await createDatabase(dbPath);
    const repo1 = new DrizzleVpnProfileRepository(ctx1);

    const created = await repo1.create({
      name: 'NL-Amsterdam',
      serverAddress: '45.80.12.10',
      preSharedKey: 'secret123',
      username: 'mohsen',
      password: 'pw',
      regionLabel: 'NL',
      splitTunneling: true,
      dnsServer: '1.1.1.1',
      notes: 'Primary EU node',
    });

    expect(created.id).toBeTruthy();
    expect(created.splitTunneling).toBe(true);

    await repo1.update({ id: created.id, name: 'NL-Amsterdam-Pro' });
    await repo1.recordConnection(created.id, 1_700_000_000_000);
    ctx1.close();

    // Reopen SQLite file from disk to verify persistence
    const ctx2 = await createDatabase(dbPath);
    const repo2 = new DrizzleVpnProfileRepository(ctx2);
    const reloaded = await repo2.findById(created.id);

    expect(reloaded).not.toBeNull();
    expect(reloaded?.name).toBe('NL-Amsterdam-Pro');
    expect(reloaded?.totalConnections).toBe(1);
    expect(reloaded?.lastConnectedAt).toBe(1_700_000_000_000);

    const deleted = await repo2.delete(created.id);
    expect(deleted).toBe(true);
    expect(await repo2.findAll()).toHaveLength(0);
    ctx2.close();
  });

  it('stores and retrieves activity logs', async () => {
    const ctx = await createDatabase(null);
    const logRepo = new DrizzleActivityLogRepository(ctx);

    await logRepo.append({ level: 'info', source: 'BOOT', message: 'Started' });
    await logRepo.append({ level: 'ok', source: 'TUNNEL', message: 'Connected' });

    const logs = await logRepo.listRecent(10);
    expect(logs).toHaveLength(2);
    expect(logs[0].source).toBe('BOOT');
    expect(logs[1].level).toBe('ok');

    await logRepo.clear();
    expect(await logRepo.listRecent(10)).toHaveLength(0);
    ctx.close();
  });
});
