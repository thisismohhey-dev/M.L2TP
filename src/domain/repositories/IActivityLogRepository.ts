import type { ActivityLogEntry, CreateActivityLogInput } from '../entities/ActivityLog';

export interface IActivityLogRepository {
  append(input: CreateActivityLogInput): Promise<ActivityLogEntry>;
  listRecent(limit?: number): Promise<ActivityLogEntry[]>;
  clear(): Promise<void>;
}
