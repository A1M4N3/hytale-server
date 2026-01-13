import { NextResponse } from 'next/server';
import { existsSync, statSync, readdirSync, readFileSync } from 'fs';
import { execSync } from 'child_process';
import { DATA_DIR } from '@/lib/constants';
import { parseAuthStatus, type AuthStatus } from '@/lib/authParser';
import path from 'path';

// Cache auth status to reduce log parsing overhead
let cachedStatus: AuthStatus | null = null;
let cacheTime = 0;
const CACHE_TTL = 5000; // 5 seconds

// Check for pending device auth from entrypoint script
function checkPendingDeviceAuth(): { code: string; url: string } | null {
  try {
    const codeFile = '/tmp/hytale-auth-code';
    const urlFile = '/tmp/hytale-auth-url';

    if (existsSync(codeFile) && existsSync(urlFile)) {
      const code = readFileSync(codeFile, 'utf-8').trim();
      const url = readFileSync(urlFile, 'utf-8').trim();
      if (code && url) {
        return { code, url };
      }
    }
  } catch {
    // Ignore errors reading temp files
  }
  return null;
}

function findLatestLogFile(): string | null {
  const logsDir = path.join(DATA_DIR, 'logs');
  if (!existsSync(logsDir)) {
    return null;
  }

  try {
    const files = readdirSync(logsDir)
      .filter(f => f.endsWith('_server.log'))
      .map(f => ({
        name: f,
        path: path.join(logsDir, f),
        mtime: statSync(path.join(logsDir, f)).mtime.getTime(),
      }))
      .sort((a, b) => b.mtime - a.mtime);

    return files.length > 0 ? files[0].path : null;
  } catch {
    return null;
  }
}

function readLastLines(filePath: string, numLines: number): string[] {
  try {
    const output = execSync(`tail -n ${numLines} "${filePath}"`, { encoding: 'utf-8' });
    return output.split('\n').filter(line => line.trim());
  } catch {
    return [];
  }
}

export async function GET() {
  try {
    const now = Date.now();

    // First check if there's a pending device auth from the startup script
    const pendingAuth = checkPendingDeviceAuth();
    if (pendingAuth) {
      // Startup script is waiting for user to authenticate
      const status: AuthStatus = {
        state: 'pending',
        lastChecked: new Date().toISOString(),
        message: 'Server is waiting for authentication',
        detectedAt: new Date().toISOString(),
        deviceAuth: {
          code: pendingAuth.code,
          url: pendingAuth.url,
        },
      };
      return NextResponse.json(status);
    }

    // Return cached status if fresh
    if (cachedStatus && (now - cacheTime) < CACHE_TTL) {
      return NextResponse.json(cachedStatus);
    }

    const logFile = findLatestLogFile();

    if (!logFile) {
      const status: AuthStatus = {
        state: 'unknown',
        lastChecked: new Date().toISOString(),
        message: 'No log files found',
        detectedAt: null,
      };
      return NextResponse.json(status);
    }

    // Read last 500 lines to search for auth messages
    const logs = readLastLines(logFile, 500);
    const status = parseAuthStatus(logs);

    // Update cache
    cachedStatus = status;
    cacheTime = now;

    return NextResponse.json(status);
  } catch (error) {
    console.error('Error checking auth status:', error);
    return NextResponse.json(
      {
        state: 'unknown',
        lastChecked: new Date().toISOString(),
        message: 'Error checking auth status',
        detectedAt: null,
      } as AuthStatus,
      { status: 500 }
    );
  }
}
