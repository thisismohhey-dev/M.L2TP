import crypto from 'node:crypto';
import { desc, eq, sql } from 'drizzle-orm';
import type {
  CreateVpnProfileInput,
  UpdateVpnProfileInput,
  VpnProfileProps,
} from '../../domain/entities/VpnProfile';
import type { IVpnProfileRepository } from '../../domain/repositories/IVpnProfileRepository';
import type { DatabaseContext } from './connection';
import { vpnProfiles, type VpnProfileRow } from './schema';

function mapRowToEntity(row: VpnProfileRow): VpnProfileProps {
  return {
    id: row.id,
    name: row.name,
    serverAddress: row.serverAddress,
    preSharedKey: row.preSharedKey,
    username: row.username,
    password: row.password,
    regionLabel: row.regionLabel,
    splitTunneling: Boolean(row.splitTunneling),
    dnsServer: row.dnsServer,
    notes: row.notes,
    lastConnectedAt: row.lastConnectedAt ?? null,
    totalConnections: row.totalConnections,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class DrizzleVpnProfileRepository implements IVpnProfileRepository {
  constructor(private readonly ctx: DatabaseContext) {}

  async findAll(): Promise<VpnProfileProps[]> {
    const rows = this.ctx.db
      .select()
      .from(vpnProfiles)
      .orderBy(desc(vpnProfiles.lastConnectedAt), desc(vpnProfiles.createdAt))
      .all();

    return rows.map(mapRowToEntity);
  }

  async findById(id: string): Promise<VpnProfileProps | null> {
    const row = this.ctx.db
      .select()
      .from(vpnProfiles)
      .where(eq(vpnProfiles.id, id))
      .get();

    return row ? mapRowToEntity(row) : null;
  }

  async create(input: CreateVpnProfileInput): Promise<VpnProfileProps> {
    const now = Date.now();
    const id = crypto.randomBytes(6).toString('hex');

    this.ctx.db
      .insert(vpnProfiles)
      .values({
        id,
        name: input.name,
        serverAddress: input.serverAddress,
        preSharedKey: input.preSharedKey,
        username: input.username,
        password: input.password,
        regionLabel: input.regionLabel ?? '',
        splitTunneling: input.splitTunneling ?? false,
        dnsServer: input.dnsServer ?? '',
        notes: input.notes ?? '',
        lastConnectedAt: null,
        totalConnections: 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    this.ctx.persist();

    const created = await this.findById(id);
    if (!created) {
      throw new Error('Failed to read newly created profile.');
    }
    return created;
  }

  async update(input: UpdateVpnProfileInput): Promise<VpnProfileProps> {
    const now = Date.now();
    const updates: Partial<typeof vpnProfiles.$inferInsert> = {
      updatedAt: now,
    };

    if (input.name !== undefined) updates.name = input.name;
    if (input.serverAddress !== undefined) updates.serverAddress = input.serverAddress;
    if (input.preSharedKey !== undefined) updates.preSharedKey = input.preSharedKey;
    if (input.username !== undefined) updates.username = input.username;
    if (input.password !== undefined) updates.password = input.password;
    if (input.regionLabel !== undefined) updates.regionLabel = input.regionLabel;
    if (input.splitTunneling !== undefined) updates.splitTunneling = input.splitTunneling;
    if (input.dnsServer !== undefined) updates.dnsServer = input.dnsServer;
    if (input.notes !== undefined) updates.notes = input.notes;

    this.ctx.db
      .update(vpnProfiles)
      .set(updates)
      .where(eq(vpnProfiles.id, input.id))
      .run();

    this.ctx.persist();

    const updated = await this.findById(input.id);
    if (!updated) {
      throw new Error(`Profile not found after update: ${input.id}`);
    }
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    const existing = await this.findById(id);
    if (!existing) return false;

    this.ctx.db.delete(vpnProfiles).where(eq(vpnProfiles.id, id)).run();
    this.ctx.persist();
    return true;
  }

  async recordConnection(id: string, connectedAt: number): Promise<void> {
    this.ctx.db
      .update(vpnProfiles)
      .set({
        lastConnectedAt: connectedAt,
        totalConnections: sql`${vpnProfiles.totalConnections} + 1`,
        updatedAt: connectedAt,
      })
      .where(eq(vpnProfiles.id, id))
      .run();

    this.ctx.persist();
  }
}
