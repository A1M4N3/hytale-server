'use client';

import { Activity, Server, Clock, Hash, AlertTriangle, CheckCircle } from 'lucide-react';
import type { ServerStatus } from '@/types';

interface StatusCardProps {
  status?: ServerStatus;
  isLoading: boolean;
}

export function StatusCard({ status, isLoading }: StatusCardProps) {
  if (isLoading) {
    return (
      <div className="bg-slate-800 rounded-xl p-6 animate-pulse">
        <div className="h-6 bg-slate-700 rounded w-32 mb-4"></div>
        <div className="space-y-3">
          <div className="h-4 bg-slate-700 rounded w-24"></div>
          <div className="h-4 bg-slate-700 rounded w-32"></div>
          <div className="h-4 bg-slate-700 rounded w-28"></div>
        </div>
      </div>
    );
  }

  const isOnline = status?.running ?? false;
  const controlReady = status?.controlReady ?? false;

  return (
    <div className="bg-slate-800 rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-white">Server Status</h3>
        <div
          className={`flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium ${
            isOnline
              ? 'bg-green-500/20 text-green-400'
              : 'bg-red-500/20 text-red-400'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isOnline ? 'bg-green-400 animate-pulse' : 'bg-red-400'
            }`}
          />
          {isOnline ? 'Online' : 'Offline'}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-3 text-slate-400">
          <Server className="w-4 h-4" />
          <span>Port: {status?.port ?? 5520}/udp</span>
        </div>
        <div className="flex items-center gap-3 text-slate-400">
          <Clock className="w-4 h-4" />
          <span>Uptime: {status?.uptime ?? '-'}</span>
        </div>
        <div className="flex items-center gap-3 text-slate-400">
          <Hash className="w-4 h-4" />
          <span>PID: {status?.pid ?? '-'}</span>
        </div>

        {/* Control pipe status */}
        <div className={`flex items-center gap-3 ${controlReady ? 'text-green-400' : 'text-amber-400'}`}>
          {controlReady ? (
            <CheckCircle className="w-4 h-4" />
          ) : (
            <AlertTriangle className="w-4 h-4" />
          )}
          <span>
            {controlReady ? 'Controls ready' : 'Controls unavailable'}
          </span>
        </div>
      </div>

      {/* Warning banner if controls not ready */}
      {!controlReady && (
        <div className="mt-4 p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg">
          <p className="text-amber-400 text-sm">
            Control pipe not ready. The entrypoint may need to be restarted.
          </p>
        </div>
      )}
    </div>
  );
}
