import { desc } from 'drizzle-orm';
import type {
  ActivityLogEntry,
  CreateActivityLogInput,
  LogLevel,
} from '../../domain/entities/ActivityLog';
import type { IActivityLogRepository } from '../../domain/repositories/IActivityLogRepository';
import type { DatabaseContext } from './connection';
import { activityLogs, type ActivityLogRow } from './schema';

const MAX_RETAINED_LOGS = 250;

function mapRow(row: ActivityLogRow): ActivityLogEntry {
  return {
    id: row.id,
    timestamp: row.timestamp,
    level: row.level as LogLevel,
    source: row.source,
    message: row.message,
  };
}

export class DrizzleActivityLogRepository implements IActivityLogRepository {
  constructor(private readonly ctx: DatabaseContext) {}

  async append(input: CreateActivityLogInput): Promise<ActivityLogEntry> {
    const timestamp = Date.now();

    this.ctx.db
      .insert(activityLogs)
      .values({
        timestamp,
        level: input.level,
        source: input.source,
        message: input.message,
      })
      .run();

    // Keep log table compact
    this.ctx.raw.run(
      `DELETE FROM activity_logs WHERE id NOT IN (SELECT id FROM activity_logs ORDER BY id DESC LIMIT ${MAX_RETAINED_LOGS})`,
    );

    this.ctx.persist();

    const latest = this.ctx.db
      .select()
      .from(activityLogs)
      .orderBy(desc(activityLogs.id))
      .limit(1)
      .get();

    if (!latest) {
      return { id: 0, timestamp, ...input };
    }
    return mapRow(latest);
  }

  async listRecent(limit = 80): Promise<ActivityLogEntry[]> {
    const rows = this.ctx.db
      .select()
      .from(activityLogs)
      .orderBy(desc(activityLogs.id))
      .limit(limit)
      .all();

    return rows.reverse().map(mapRow);
  }

  async clear(): Promise<void> {
    this.ctx.db.delete(activityLogs).run();
    this.ctx.persist();
  }
}
