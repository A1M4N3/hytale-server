import { NextResponse } from 'next/server';
import { readFileSync, existsSync, statSync } from 'fs';
import { execSync } from 'child_process';
import { PID_FILE, START_TIME_FILE, CONTROL_PIPE } from '@/lib/constants';
import type { ServerStatus } from '@/types';

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (parts.length === 0) parts.push(`${seconds}s`);

  return parts.join(' ');
}

export async function GET() {
  try {
    let pid: number | null = null;
    let running = false;
    let startTime: string | null = null;
    let uptime = '0s';

    // Read PID from file
    if (existsSync(PID_FILE)) {
      const pidStr = readFileSync(PID_FILE, 'utf-8').trim();
      pid = parseInt(pidStr, 10);

      // Check if process is actually running
      try {
        execSync(`kill -0 ${pid} 2>/dev/null`);
        running = true;
      } catch {
        running = false;
        pid = null;
      }
    }

    // Fallback: check using pgrep
    if (!running) {
      try {
        const result = execSync('pgrep -f HytaleServer.jar 2>/dev/null', { encoding: 'utf-8' });
        const pids = result.trim().split('\n').filter(p => p);
        if (pids.length > 0) {
          pid = parseInt(pids[0], 10);
          running = true;
        }
      } catch {
        // No process found
      }
    }

    // Get start time
    if (running && existsSync(START_TIME_FILE)) {
      const startTimestamp = parseInt(readFileSync(START_TIME_FILE, 'utf-8').trim(), 10);
      startTime = new Date(startTimestamp * 1000).toISOString();
      const uptimeSeconds = Math.floor(Date.now() / 1000) - startTimestamp;
      uptime = formatUptime(uptimeSeconds);
    }

    // Get port from config (default 5520)
    let port = 5520;
    try {
      const { readConfig } = await import('@/lib/config');
      const { parsed } = readConfig();
      port = parsed.SERVER_PORT;
    } catch {
      // Use default
    }

    // Check if control pipe is ready
    let controlReady = false;
    try {
      if (existsSync(CONTROL_PIPE)) {
        const stats = statSync(CONTROL_PIPE);
        controlReady = stats.isFIFO();
      }
    } catch {
      // Pipe not ready
    }

    const status: ServerStatus = {
      running,
      pid,
      uptime,
      startTime,
      port,
      controlReady,
    };

    return NextResponse.json(status);
  } catch (error) {
    console.error('Error getting status:', error);
    return NextResponse.json(
      { error: 'Failed to get server status' },
      { status: 500 }
    );
  }
}
