import { readFileSync, writeFileSync, existsSync } from 'fs';
import { CONFIG_FILE } from './constants';
import type { ServerConfig } from '@/types';

const CONFIG_DEFAULTS: ServerConfig = {
  READY: false,
  JAVA_OPTS: '-Xms4G -Xmx8G',
  SERVER_PORT: 5520,
  AUTO_UPDATE: true,
  AOT_CACHE: true,
  DISABLE_SENTRY: false,
  ALLOW_OP: true,
  ACCEPT_EARLY_PLUGINS: false,
  ENABLE_BACKUP: true,
  BACKUP_FREQUENCY: 30,
  DISCORD_WEBHOOK_URL: '',
  DISCORD_SERVER_NAME: 'Hytale Server',
  AUTO_RESTART: true,
  RESTART_DELAY: 10,
  MAX_RESTARTS: 5,
};

export function parseConfig(content: string): ServerConfig {
  const config = { ...CONFIG_DEFAULTS };
  const lines = content.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const match = trimmed.match(/^([A-Z_]+)=(.*)$/);
    if (!match) continue;

    const [, key, rawValue] = match;
    let value: string | number | boolean = rawValue;

    // Remove quotes if present
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    // Convert to appropriate type
    if (value === 'true') value = true;
    else if (value === 'false') value = false;
    else if (/^\d+$/.test(value)) value = parseInt(value, 10);

    if (key in config) {
      (config as Record<string, unknown>)[key] = value;
    }
  }

  return config;
}

export function readConfig(): { raw: string; parsed: ServerConfig } {
  if (!existsSync(CONFIG_FILE)) {
    return { raw: '', parsed: CONFIG_DEFAULTS };
  }

  const raw = readFileSync(CONFIG_FILE, 'utf-8');
  return { raw, parsed: parseConfig(raw) };
}

export function writeConfig(updates: Partial<ServerConfig>): void {
  let content = '';

  if (existsSync(CONFIG_FILE)) {
    content = readFileSync(CONFIG_FILE, 'utf-8');
  }

  const lines = content.split('\n');
  const updatedKeys = new Set<string>();

  // Update existing lines
  const newLines = lines.map(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return line;

    const match = trimmed.match(/^([A-Z_]+)=(.*)$/);
    if (!match) return line;

    const key = match[1];
    if (key in updates) {
      updatedKeys.add(key);
      const value = (updates as Record<string, unknown>)[key];
      if (typeof value === 'string' && (value.includes(' ') || value.includes('"'))) {
        return `${key}="${value}"`;
      }
      return `${key}=${value}`;
    }

    return line;
  });

  // Add new keys that weren't in the file
  for (const [key, value] of Object.entries(updates)) {
    if (!updatedKeys.has(key)) {
      if (typeof value === 'string' && (value.includes(' ') || value.includes('"'))) {
        newLines.push(`${key}="${value}"`);
      } else {
        newLines.push(`${key}=${value}`);
      }
    }
  }

  writeFileSync(CONFIG_FILE, newLines.join('\n'));
}
