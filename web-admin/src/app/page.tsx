'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { StatusCard } from '@/components/StatusCard';
import { AuthStatusCard } from '@/components/AuthStatusCard';
import { MetricsCard } from '@/components/MetricsCard';
import { QuickActions } from '@/components/QuickActions';
import { RecentLogs } from '@/components/RecentLogs';
import type { ServerStatus, ServerMetrics } from '@/types';

async function fetchStatus(): Promise<ServerStatus> {
  const res = await fetch('/api/status');
  if (!res.ok) throw new Error('Failed to fetch status');
  return res.json();
}

async function fetchMetrics(): Promise<ServerMetrics> {
  const res = await fetch('/api/metrics');
  if (!res.ok) throw new Error('Failed to fetch metrics');
  return res.json();
}

async function controlServer(action: 'start' | 'restart' | 'shutdown' | 'backup') {
  const res = await fetch(`/api/control/${action}`, { method: 'POST' });
  return res.json();
}

export default function Dashboard() {
  const queryClient = useQueryClient();

  const { data: status, isLoading: statusLoading } = useQuery({
    queryKey: ['status'],
    queryFn: fetchStatus,
  });

  const { data: metrics, isLoading: metricsLoading } = useQuery({
    queryKey: ['metrics'],
    queryFn: fetchMetrics,
  });

  const startMutation = useMutation({
    mutationFn: () => controlServer('start'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['status'] });
    },
  });

  const restartMutation = useMutation({
    mutationFn: () => controlServer('restart'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['status'] });
    },
  });

  const shutdownMutation = useMutation({
    mutationFn: () => controlServer('shutdown'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['status'] });
    },
  });

  const backupMutation = useMutation({
    mutationFn: () => controlServer('backup'),
  });

  const isLoading = statusLoading || metricsLoading;
  const isPending = startMutation.isPending || restartMutation.isPending || shutdownMutation.isPending || backupMutation.isPending;

  return (
    <div className="space-y-6 max-w-full">
      <div>
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-slate-400 mt-1">Monitor and control your Hytale server</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
        <StatusCard
          status={status}
          isLoading={statusLoading}
        />

        <AuthStatusCard />

        <QuickActions
          onStart={() => startMutation.mutate()}
          onRestart={() => restartMutation.mutate()}
          onShutdown={() => shutdownMutation.mutate()}
          onBackup={() => backupMutation.mutate()}
          disabled={isPending}
          serverRunning={status?.running ?? false}
        />

        <MetricsCard
          title="CPU Usage"
          value={metrics?.cpu.usage ?? 0}
          max={100}
          unit="%"
          subtitle={`${metrics?.cpu.cores ?? 0} cores`}
          isLoading={metricsLoading}
          colorClass="bg-indigo-500"
        />

        <MetricsCard
          title="Memory Usage"
          value={metrics?.memory.percent ?? 0}
          max={100}
          unit="%"
          subtitle={formatBytes(metrics?.memory.used ?? 0) + ' / ' + formatBytes(metrics?.memory.total ?? 0)}
          isLoading={metricsLoading}
          colorClass="bg-purple-500"
        />

        <MetricsCard
          title="Disk Usage"
          value={metrics?.disk.percent ?? 0}
          max={100}
          unit="%"
          subtitle={formatBytes(metrics?.disk.available ?? 0) + ' available'}
          isLoading={metricsLoading}
          colorClass="bg-cyan-500"
        />
      </div>

      <RecentLogs />
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}
