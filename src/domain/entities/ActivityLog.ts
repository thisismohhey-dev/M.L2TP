export type LogLevel = 'info' | 'ok' | 'warn' | 'error';

export interface ActivityLogEntry {
  id: number;
  timestamp: number;
  level: LogLevel;
  source: string;
  message: string;
}

export interface CreateActivityLogInput {
  level: LogLevel;
  source: string;
  message: string;
}
