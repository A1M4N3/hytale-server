export interface ServerStatus {
  running: boolean;
  pid: number | null;
  uptime: string;
  startTime: string | null;
  port: number;
  controlReady: boolean;
}

export interface ServerMetrics {
  cpu: {
    usage: number;
    cores: number;
  };
  memory: {
    used: number;
    total: number;
    percent: number;
  };
  disk: {
    used: number;
    available: number;
    percent: number;
  };
}

export interface ServerConfig {
  READY: boolean;
  JAVA_OPTS: string;
  SERVER_PORT: number;
  AUTO_UPDATE: boolean;
  AOT_CACHE: boolean;
  DISABLE_SENTRY: boolean;
  ALLOW_OP: boolean;
  ACCEPT_EARLY_PLUGINS: boolean;
  ENABLE_BACKUP: boolean;
  BACKUP_FREQUENCY: number;
  DISCORD_WEBHOOK_URL: string;
  DISCORD_SERVER_NAME: string;
  AUTO_RESTART: boolean;
  RESTART_DELAY: number;
  MAX_RESTARTS: number;
}

export interface ConfigField {
  key: keyof ServerConfig;
  label: string;
  type: 'text' | 'number' | 'boolean';
  description: string;
  category: 'server' | 'backup' | 'discord' | 'restart';
}

export interface ControlResponse {
  success: boolean;
  message: string;
}

export interface LogEntry {
  timestamp: string;
  level: string;
  message: string;
}

// Authentication status types
export type AuthState = 'authenticated' | 'unauthenticated' | 'expired' | 'pending' | 'unknown';

export interface DeviceAuthInfo {
  url: string;
  code: string;
  expiresAt?: string;
}

export interface AuthStatus {
  state: AuthState;
  lastChecked: string;
  message: string | null;
  detectedAt: string | null;
  deviceAuth?: DeviceAuthInfo;
}
