import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database as SqlJsDatabase } from 'sql.js';
import { drizzle, type SQLJsDatabase } from 'drizzle-orm/sql-js';
import * as schema from './schema';

export interface DatabaseContext {
  db: SQLJsDatabase<typeof schema>;
  raw: SqlJsDatabase;
  dbPath: string | null;
  persist: () => void;
  close: () => void;
}

const INIT_SQL = `
CREATE TABLE IF NOT EXISTS vpn_profiles (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  server_address TEXT NOT NULL,
  pre_shared_key TEXT NOT NULL,
  username TEXT NOT NULL,
  password TEXT NOT NULL,
  region_label TEXT NOT NULL DEFAULT '',
  split_tunneling INTEGER NOT NULL DEFAULT 0,
  dns_server TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  last_connected_at INTEGER,
  total_connections INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  timestamp INTEGER NOT NULL,
  level TEXT NOT NULL,
  source TEXT NOT NULL,
  message TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_ts ON activity_logs(timestamp DESC);
`;

function findWasmPath(wasmDir?: string): string | null {
  const candidates = [
    wasmDir ? path.join(wasmDir, 'sql-wasm.wasm') : null,
    path.join(process.cwd(), 'dist', 'wasm', 'sql-wasm.wasm'),
    path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export async function createDatabase(
  dbPath: string | null,
  wasmDir?: string,
): Promise<DatabaseContext> {
  const wasmPath = findWasmPath(wasmDir);
  const wasmBuf = wasmPath ? fs.readFileSync(wasmPath) : null;
  const wasmBinary = wasmBuf
    ? wasmBuf.buffer.slice(wasmBuf.byteOffset, wasmBuf.byteOffset + wasmBuf.byteLength)
    : undefined;

  const SQL = await initSqlJs(
    wasmBinary
      ? { wasmBinary }
      : {
          locateFile: (file: string) => {
            if (wasmDir) {
              const candidate = path.join(wasmDir, file);
              if (fs.existsSync(candidate)) return candidate;
            }
            return path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', file);
          },
        },
  );

  let raw: SqlJsDatabase;
  if (dbPath && fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    raw = new SQL.Database(new Uint8Array(fileBuffer));
  } else {
    raw = new SQL.Database();
  }

  raw.run(INIT_SQL);

  const persist = (): void => {
    if (!dbPath) return;
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const data = raw.export();
    const tmpPath = `${dbPath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(data));
    fs.renameSync(tmpPath, dbPath);
  };

  if (dbPath && !fs.existsSync(dbPath)) {
    persist();
  }

  const db = drizzle(raw, { schema });

  return {
    db,
    raw,
    dbPath,
    persist,
    close: () => {
      persist();
      raw.close();
    },
  };
}
