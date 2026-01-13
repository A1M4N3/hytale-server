import { NextResponse } from 'next/server';
import { readFileSync, existsSync } from 'fs';
import { execSync } from 'child_process';
import type { ServerMetrics } from '@/types';

function getMemoryInfo(): { used: number; total: number; percent: number } {
  try {
    // Try cgroups v2 first (for container)
    const cgroupMemMax = '/sys/fs/cgroup/memory.max';
    const cgroupMemCurrent = '/sys/fs/cgroup/memory.current';

    if (existsSync(cgroupMemMax) && existsSync(cgroupMemCurrent)) {
      const maxStr = readFileSync(cgroupMemMax, 'utf-8').trim();
      const current = parseInt(readFileSync(cgroupMemCurrent, 'utf-8').trim(), 10);

      // "max" means unlimited, use host memory
      const total = maxStr === 'max' ? getHostMemory() : parseInt(maxStr, 10);

      return {
        used: current,
        total,
        percent: Math.round((current / total) * 100),
      };
    }

    // Fallback to /proc/meminfo
    return getHostMemoryInfo();
  } catch {
    return getHostMemoryInfo();
  }
}

function getHostMemory(): number {
  try {
    const meminfo = readFileSync('/proc/meminfo', 'utf-8');
    const match = meminfo.match(/MemTotal:\s+(\d+)\s+kB/);
    if (match) {
      return parseInt(match[1], 10) * 1024;
    }
  } catch {}
  return 8 * 1024 * 1024 * 1024; // Default 8GB
}

function getHostMemoryInfo(): { used: number; total: number; percent: number } {
  try {
    const meminfo = readFileSync('/proc/meminfo', 'utf-8');
    const lines = meminfo.split('\n');
    const values: Record<string, number> = {};

    for (const line of lines) {
      const match = line.match(/^(\w+):\s+(\d+)\s+kB$/);
      if (match) {
        values[match[1]] = parseInt(match[2], 10) * 1024;
      }
    }

    const total = values['MemTotal'] || 8 * 1024 * 1024 * 1024;
    const available = values['MemAvailable'] || values['MemFree'] || 0;
    const used = total - available;

    return {
      used,
      total,
      percent: Math.round((used / total) * 100),
    };
  } catch {
    return { used: 0, total: 8 * 1024 * 1024 * 1024, percent: 0 };
  }
}

function getCpuInfo(): { usage: number; cores: number } {
  try {
    // Get number of CPU cores
    let cores = 1;
    try {
      const cpuinfo = readFileSync('/proc/cpuinfo', 'utf-8');
      const matches = cpuinfo.match(/^processor/gm);
      if (matches) {
        cores = matches.length;
      }
    } catch {}

    // Get CPU usage using top (quick snapshot)
    try {
      const output = execSync('top -bn1 | head -5', { encoding: 'utf-8', timeout: 5000 });
      const cpuLine = output.split('\n').find(line => line.includes('Cpu'));
      if (cpuLine) {
        // Parse: %Cpu(s):  5.9 us,  1.5 sy,  0.0 ni, 92.0 id
        const idleMatch = cpuLine.match(/(\d+\.?\d*)\s*id/);
        if (idleMatch) {
          const idle = parseFloat(idleMatch[1]);
          return { usage: Math.round(100 - idle), cores };
        }
      }
    } catch {}

    return { usage: 0, cores };
  } catch {
    return { usage: 0, cores: 1 };
  }
}

function getDiskInfo(): { used: number; available: number; percent: number } {
  try {
    const output = execSync('df -B1 /data 2>/dev/null || df -B1 /', { encoding: 'utf-8' });
    const lines = output.trim().split('\n');
    if (lines.length >= 2) {
      const parts = lines[1].split(/\s+/);
      if (parts.length >= 4) {
        const total = parseInt(parts[1], 10);
        const used = parseInt(parts[2], 10);
        const available = parseInt(parts[3], 10);
        return {
          used,
          available,
          percent: Math.round((used / total) * 100),
        };
      }
    }
  } catch {}

  return { used: 0, available: 0, percent: 0 };
}

export async function GET() {
  try {
    const metrics: ServerMetrics = {
      cpu: getCpuInfo(),
      memory: getMemoryInfo(),
      disk: getDiskInfo(),
    };

    return NextResponse.json(metrics);
  } catch (error) {
    console.error('Error getting metrics:', error);
    return NextResponse.json(
      { error: 'Failed to get metrics' },
      { status: 500 }
    );
  }
}
