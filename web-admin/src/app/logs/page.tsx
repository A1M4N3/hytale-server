'use client';

import { useQuery } from '@tanstack/react-query';
import { useState, useRef, useEffect, useMemo } from 'react';
import { Download, ArrowDown, Pause, Play, Search, X, Terminal } from 'lucide-react';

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

interface ParsedLog {
  timestamp?: string;
  level: 'info' | 'warn' | 'error' | 'debug';
  source?: string;
  message: string;
  raw: string;
}

function parseLogLine(line: string): ParsedLog {
  // Try to parse structured log format: [2026/01/24 23:05:25 INFO] [Source] Message
  const structuredMatch = line.match(/^\[(\d{4}\/\d{2}\/\d{2}\s+\d{2}:\d{2}:\d{2})\s+(\w+)\]\s*(?:\[([^\]]+)\])?\s*(.*)/);

  if (structuredMatch) {
    const [, timestamp, levelStr, source, message] = structuredMatch;
    const level = levelStr.toLowerCase() as 'info' | 'warn' | 'error' | 'debug';
    return {
      timestamp,
      level: ['error', 'warn', 'info', 'debug'].includes(level) ? level : 'info',
      source: source || undefined,
      message: message || '',
      raw: line,
    };
  }

  // Fallback: detect level from content
  const lower = line.toLowerCase();
  let level: 'info' | 'warn' | 'error' | 'debug' = 'info';
  if (lower.includes('error') || lower.includes('exception') || lower.includes('fail')) {
    level = 'error';
  } else if (lower.includes('warn')) {
    level = 'warn';
  } else if (lower.includes('debug')) {
    level = 'debug';
  }

  return {
    level,
    message: line,
    raw: line,
  };
}

function LogLine({ log, lineNumber, searchTerm }: { log: ParsedLog; lineNumber: number; searchTerm: string }) {
  const levelColors = {
    error: 'text-red-400',
    warn: 'text-amber-400',
    info: 'text-slate-300',
    debug: 'text-slate-500',
  };

  const levelBadgeColors = {
    error: 'bg-red-500/20 text-red-400 border-red-500/30',
    warn: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
    info: 'bg-slate-500/20 text-slate-400 border-slate-500/30',
    debug: 'bg-slate-600/20 text-slate-500 border-slate-600/30',
  };

  // Highlight search term in message
  const highlightText = (text: string) => {
    if (!searchTerm) return text;
    const regex = new RegExp(`(${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, i) =>
      regex.test(part) ? (
        <mark key={i} className="bg-yellow-500/40 text-yellow-200 rounded px-0.5">
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  return (
    <div className={`flex gap-2 py-1 px-2 hover:bg-slate-800/50 rounded group ${levelColors[log.level]}`}>
      {/* Line number */}
      <span className="text-slate-600 select-none w-12 text-right flex-shrink-0 font-mono text-xs leading-5">
        {lineNumber}
      </span>

      {/* Timestamp */}
      {log.timestamp && (
        <span className="text-slate-500 flex-shrink-0 font-mono text-xs leading-5 w-36">
          {log.timestamp}
        </span>
      )}

      {/* Level badge */}
      <span
        className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded border flex-shrink-0 leading-4 ${levelBadgeColors[log.level]}`}
      >
        {log.level}
      </span>

      {/* Source */}
      {log.source && (
        <span className="text-indigo-400 flex-shrink-0 font-mono text-xs leading-5">
          [{log.source}]
        </span>
      )}

      {/* Message */}
      <span className="font-mono text-xs leading-5 break-all whitespace-pre-wrap">
        {highlightText(log.message || log.raw)}
      </span>
    </div>
  );
}

export default function LogsPage() {
  const [autoScroll, setAutoScroll] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lineCount, setLineCount] = useState(500);
  const [searchTerm, setSearchTerm] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const logContainerRef = useRef<HTMLDivElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['logs', lineCount],
    queryFn: () => fetchLogs(lineCount),
    refetchInterval: autoRefresh ? 2000 : false,
  });

  // Parse and filter logs
  const filteredLogs = useMemo(() => {
    if (!data?.logs) return [];

    return data.logs
      .map((line, index) => ({ parsed: parseLogLine(line), index: index + 1 }))
      .filter(({ parsed }) => {
        // Level filter
        if (levelFilter !== 'all' && parsed.level !== levelFilter) {
          return false;
        }
        // Search filter
        if (searchTerm) {
          return parsed.raw.toLowerCase().includes(searchTerm.toLowerCase());
        }
        return true;
      });
  }, [data?.logs, searchTerm, levelFilter]);

  // Count by level
  const levelCounts = useMemo(() => {
    if (!data?.logs) return { error: 0, warn: 0, info: 0, debug: 0 };
    const counts = { error: 0, warn: 0, info: 0, debug: 0 };
    data.logs.forEach((line) => {
      const parsed = parseLogLine(line);
      counts[parsed.level]++;
    });
    return counts;
  }, [data?.logs]);

  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [filteredLogs, autoScroll]);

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
    <div className="space-y-4 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-slate-800 rounded-lg">
            <Terminal className="w-6 h-6 text-indigo-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Server Console</h1>
            <p className="text-slate-400 text-sm">
              {data?.file ?? 'loading...'} &middot; {filteredLogs.length}/{data?.lineCount ?? 0} lines &middot;{' '}
              {formatBytes(data?.fileSize ?? 0)}
            </p>
          </div>
        </div>

        {/* Level stats */}
        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => setLevelFilter('all')}
            className={`px-2 py-1 rounded ${levelFilter === 'all' ? 'bg-slate-600 text-white' : 'text-slate-400 hover:bg-slate-700'}`}
          >
            All
          </button>
          <button
            onClick={() => setLevelFilter('error')}
            className={`px-2 py-1 rounded flex items-center gap-1 ${levelFilter === 'error' ? 'bg-red-600 text-white' : 'text-red-400 hover:bg-red-600/20'}`}
          >
            <span className="w-2 h-2 rounded-full bg-red-500" />
            {levelCounts.error}
          </button>
          <button
            onClick={() => setLevelFilter('warn')}
            className={`px-2 py-1 rounded flex items-center gap-1 ${levelFilter === 'warn' ? 'bg-amber-600 text-white' : 'text-amber-400 hover:bg-amber-600/20'}`}
          >
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            {levelCounts.warn}
          </button>
          <button
            onClick={() => setLevelFilter('info')}
            className={`px-2 py-1 rounded flex items-center gap-1 ${levelFilter === 'info' ? 'bg-slate-600 text-white' : 'text-slate-400 hover:bg-slate-600/20'}`}
          >
            <span className="w-2 h-2 rounded-full bg-slate-500" />
            {levelCounts.info}
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* Search */}
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search logs..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-8 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <select
          value={lineCount}
          onChange={(e) => setLineCount(Number(e.target.value))}
          className="px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
        >
          <option value={100}>100 lines</option>
          <option value={200}>200 lines</option>
          <option value={500}>500 lines</option>
          <option value={1000}>1000 lines</option>
          <option value={2000}>2000 lines</option>
        </select>

        <button
          onClick={() => setAutoRefresh(!autoRefresh)}
          className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-colors text-sm ${
            autoRefresh
              ? 'bg-green-600/20 text-green-400 border border-green-600/30'
              : 'bg-slate-800 text-slate-300 border border-slate-700'
          }`}
        >
          {autoRefresh ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {autoRefresh ? 'Live' : 'Paused'}
        </button>

        <button
          onClick={() => setAutoScroll(!autoScroll)}
          className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-colors text-sm ${
            autoScroll
              ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-600/30'
              : 'bg-slate-800 text-slate-300 border border-slate-700'
          }`}
        >
          <ArrowDown className="w-4 h-4" />
          Auto-scroll
        </button>

        <button
          onClick={handleDownload}
          disabled={!data?.logs?.length}
          className="flex items-center gap-2 px-3 py-2 bg-slate-800 text-slate-300 border border-slate-700 rounded-lg hover:bg-slate-700 disabled:opacity-50 transition-colors text-sm"
        >
          <Download className="w-4 h-4" />
          Export
        </button>
      </div>

      {/* Log viewer */}
      <div
        ref={logContainerRef}
        className="flex-1 min-h-0 bg-slate-950 rounded-xl overflow-auto border border-slate-800"
      >
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500" />
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-500 gap-2">
            <Terminal className="w-12 h-12 opacity-50" />
            <p>{searchTerm ? 'No matching logs found' : 'No logs available'}</p>
          </div>
        ) : (
          <div className="py-2">
            {filteredLogs.map(({ parsed, index }) => (
              <LogLine key={index} log={parsed} lineNumber={index} searchTerm={searchTerm} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
