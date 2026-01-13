'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ExternalLink, ShieldAlert } from 'lucide-react';
import { isAuthRelatedLog } from '@/lib/authParser';

interface LogsResponse {
  logs: string[];
  file: string;
  lineCount: number;
  fileSize: number;
}

async function fetchLogs(): Promise<LogsResponse> {
  const res = await fetch('/api/logs?lines=10');
  if (!res.ok) throw new Error('Failed to fetch logs');
  return res.json();
}

function getLogLevel(line: string): 'info' | 'warn' | 'error' | 'auth' {
  // Check for auth-related messages first (highest priority)
  if (isAuthRelatedLog(line)) {
    return 'auth';
  }

  const lower = line.toLowerCase();
  if (lower.includes('error') || lower.includes('exception') || lower.includes('fail')) {
    return 'error';
  }
  if (lower.includes('warn')) {
    return 'warn';
  }
  return 'info';
}

export function RecentLogs() {
  const { data, isLoading } = useQuery({
    queryKey: ['logs', 10],
    queryFn: fetchLogs,
    refetchInterval: 5000,
  });

  return (
    <div className="bg-slate-800 rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-white">Recent Logs</h3>
        <Link
          href="/logs"
          className="flex items-center gap-1 text-sm text-indigo-400 hover:text-indigo-300"
        >
          View All
          <ExternalLink className="w-4 h-4" />
        </Link>
      </div>

      <div className="bg-slate-950 rounded-lg p-4 font-mono text-sm max-h-48 overflow-auto">
        {isLoading ? (
          <div className="space-y-2">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-4 bg-slate-800 rounded animate-pulse" />
            ))}
          </div>
        ) : data?.logs?.length === 0 ? (
          <p className="text-slate-500">No logs available</p>
        ) : (
          <div className="space-y-1">
            {data?.logs?.map((line, index) => {
              const level = getLogLevel(line);
              return (
                <div
                  key={index}
                  className={`truncate ${
                    level === 'error'
                      ? 'text-red-400'
                      : level === 'auth'
                      ? 'text-amber-400 font-semibold bg-amber-500/10 px-2 py-1 rounded -mx-2 flex items-center gap-2'
                      : level === 'warn'
                      ? 'text-amber-400'
                      : 'text-slate-400'
                  }`}
                >
                  {level === 'auth' && <ShieldAlert className="w-4 h-4 flex-shrink-0" />}
                  <span className="truncate">{line}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
