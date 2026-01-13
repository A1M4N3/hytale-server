'use client';

import { useQuery } from '@tanstack/react-query';
import { useState, useRef, useEffect } from 'react';
import { Download, ArrowDown, Pause, Play } from 'lucide-react';

interface LogsResponse {
  logs: string[];
  file: string;
  lineCount: number;
  fileSize: number;
}

async function fetchLogs(lines: number): Promise<LogsResponse> {
  const res = await fetch(`/api/logs?lines=${lines}`);
  if (!res.ok) throw new Error('Failed to fetch logs');
  return res.json();
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function getLogLevel(line: string): 'info' | 'warn' | 'error' {
  const lower = line.toLowerCase();
  if (lower.includes('error') || lower.includes('exception') || lower.includes('fail')) {
    return 'error';
  }
  if (lower.includes('warn')) {
    return 'warn';
  }
  return 'info';
}

export default function LogsPage() {
  const [autoScroll, setAutoScroll] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lineCount, setLineCount] = useState(200);
  const logContainerRef = useRef<HTMLDivElement>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['logs', lineCount],
    queryFn: () => fetchLogs(lineCount),
    refetchInterval: autoRefresh ? 3000 : false,
  });

  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [data?.logs, autoScroll]);

  const handleDownload = () => {
    if (!data?.logs) return;
    const blob = new Blob([data.logs.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `server-logs-${new Date().toISOString().split('T')[0]}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Server Logs</h1>
          <p className="text-slate-400 mt-1">
            {data?.file ?? 'latest.log'} - {data?.lineCount ?? 0} lines - {formatBytes(data?.fileSize ?? 0)}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={lineCount}
            onChange={e => setLineCount(Number(e.target.value))}
            className="px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value={100}>100 lines</option>
            <option value={200}>200 lines</option>
            <option value={500}>500 lines</option>
            <option value={1000}>1000 lines</option>
          </select>

          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-colors ${
              autoRefresh
                ? 'bg-green-600/20 text-green-400 border border-green-600/30'
                : 'bg-slate-700 text-slate-300 border border-slate-600'
            }`}
          >
            {autoRefresh ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {autoRefresh ? 'Live' : 'Paused'}
          </button>

          <button
            onClick={() => setAutoScroll(!autoScroll)}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-colors ${
              autoScroll
                ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-600/30'
                : 'bg-slate-700 text-slate-300 border border-slate-600'
            }`}
          >
            <ArrowDown className="w-4 h-4" />
            Auto-scroll
          </button>

          <button
            onClick={handleDownload}
            disabled={!data?.logs?.length}
            className="flex items-center gap-2 px-3 py-2 bg-slate-700 text-slate-300 border border-slate-600 rounded-lg hover:bg-slate-600 disabled:opacity-50 transition-colors"
          >
            <Download className="w-4 h-4" />
            Download
          </button>
        </div>
      </div>

      <div
        ref={logContainerRef}
        className="flex-1 min-h-0 bg-slate-950 rounded-xl p-4 overflow-auto font-mono text-sm"
      >
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
          </div>
        ) : data?.logs?.length === 0 ? (
          <div className="flex items-center justify-center h-full text-slate-500">
            No logs available
          </div>
        ) : (
          <div className="space-y-0.5">
            {data?.logs?.map((line, index) => {
              const level = getLogLevel(line);
              return (
                <div
                  key={index}
                  className={`log-line whitespace-pre-wrap break-all ${
                    level === 'error'
                      ? 'text-red-400'
                      : level === 'warn'
                      ? 'text-amber-400'
                      : 'text-slate-400'
                  }`}
                >
                  {line}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
