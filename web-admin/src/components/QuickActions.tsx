'use client';

import { useState } from 'react';
import { RotateCcw, Power, Archive, AlertTriangle, Play } from 'lucide-react';

interface QuickActionsProps {
  onStart: () => void;
  onRestart: () => void;
  onShutdown: () => void;
  onBackup: () => void;
  disabled: boolean;
  serverRunning: boolean;
}

export function QuickActions({
  onStart,
  onRestart,
  onShutdown,
  onBackup,
  disabled,
  serverRunning,
}: QuickActionsProps) {
  const [confirmAction, setConfirmAction] = useState<'restart' | 'shutdown' | null>(null);

  const handleAction = (action: 'start' | 'restart' | 'shutdown' | 'backup') => {
    if (action === 'backup') {
      onBackup();
      return;
    }

    if (action === 'start') {
      onStart();
      return;
    }

    if (confirmAction === action) {
      if (action === 'restart') onRestart();
      if (action === 'shutdown') onShutdown();
      setConfirmAction(null);
    } else {
      setConfirmAction(action);
      // Auto-clear after 3 seconds
      setTimeout(() => setConfirmAction(null), 3000);
    }
  };

  return (
    <div className="bg-slate-800 rounded-xl p-6">
      <h3 className="text-lg font-semibold text-white mb-4">Quick Actions</h3>
      <div className="space-y-3">
        {/* Start Button - only show when server is not running */}
        {!serverRunning && (
          <button
            onClick={() => handleAction('start')}
            disabled={disabled}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600/20 text-green-400 rounded-lg font-medium hover:bg-green-600/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Play className="w-4 h-4" />
            Start Server
          </button>
        )}

        {/* Restart Button - only show when server is running */}
        {serverRunning && (
          <button
            onClick={() => handleAction('restart')}
            disabled={disabled}
            className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-colors ${
              confirmAction === 'restart'
                ? 'bg-amber-600 text-white'
                : 'bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600/30'
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {confirmAction === 'restart' ? (
              <>
                <AlertTriangle className="w-4 h-4" />
                Click again to confirm
              </>
            ) : (
              <>
                <RotateCcw className="w-4 h-4" />
                Restart Server
              </>
            )}
          </button>
        )}

        {/* Stop Button - only show when server is running */}
        {serverRunning && (
          <button
            onClick={() => handleAction('shutdown')}
            disabled={disabled}
            className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-colors ${
              confirmAction === 'shutdown'
                ? 'bg-red-600 text-white'
                : 'bg-red-600/20 text-red-400 hover:bg-red-600/30'
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {confirmAction === 'shutdown' ? (
              <>
                <AlertTriangle className="w-4 h-4" />
                Click again to confirm
              </>
            ) : (
              <>
                <Power className="w-4 h-4" />
                Stop Server
              </>
            )}
          </button>
        )}

        <button
          onClick={() => handleAction('backup')}
          disabled={disabled}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-cyan-600/20 text-cyan-400 rounded-lg font-medium hover:bg-cyan-600/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Archive className="w-4 h-4" />
          Trigger Backup
        </button>
      </div>
    </div>
  );
}
