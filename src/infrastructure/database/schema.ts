import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const vpnProfiles = sqliteTable('vpn_profiles', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  serverAddress: text('server_address').notNull(),
  preSharedKey: text('pre_shared_key').notNull(),
  username: text('username').notNull(),
  password: text('password').notNull(),
  regionLabel: text('region_label').notNull().default(''),
  splitTunneling: integer('split_tunneling', { mode: 'boolean' }).notNull().default(false),
  dnsServer: text('dns_server').notNull().default(''),
  notes: text('notes').notNull().default(''),
  lastConnectedAt: integer('last_connected_at'),
  totalConnections: integer('total_connections').notNull().default(0),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const activityLogs = sqliteTable('activity_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  timestamp: integer('timestamp').notNull(),
  level: text('level').notNull(),
  source: text('source').notNull(),
  message: text('message').notNull(),
});

export type VpnProfileRow = typeof vpnProfiles.$inferSelect;
export type ActivityLogRow = typeof activityLogs.$inferSelect;
