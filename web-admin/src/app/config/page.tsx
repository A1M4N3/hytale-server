'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, useEffect } from 'react';
import { Save, AlertCircle, Check } from 'lucide-react';
import type { ServerConfig, ConfigField } from '@/types';

const CONFIG_FIELDS: ConfigField[] = [
  // Server Settings
  { key: 'JAVA_OPTS', label: 'Java Options', type: 'text', description: 'JVM memory settings (e.g., -Xms4G -Xmx8G)', category: 'server' },
  { key: 'SERVER_PORT', label: 'Server Port', type: 'number', description: 'UDP port for game server', category: 'server' },
  { key: 'AUTO_UPDATE', label: 'Auto Update', type: 'boolean', description: 'Download latest server files on startup', category: 'server' },
  { key: 'AOT_CACHE', label: 'AOT Cache', type: 'boolean', description: 'Use Ahead-of-Time compilation cache', category: 'server' },
  { key: 'DISABLE_SENTRY', label: 'Disable Sentry', type: 'boolean', description: 'Disable crash reporting', category: 'server' },
  { key: 'ALLOW_OP', label: 'Allow Operator Commands', type: 'boolean', description: 'Enable /op, /ban, etc.', category: 'server' },
  { key: 'ACCEPT_EARLY_PLUGINS', label: 'Accept Early Plugins', type: 'boolean', description: 'Load experimental plugins (unsupported)', category: 'server' },

  // Backup Settings
  { key: 'ENABLE_BACKUP', label: 'Enable Backups', type: 'boolean', description: 'Enable automatic backups', category: 'backup' },
  { key: 'BACKUP_FREQUENCY', label: 'Backup Frequency', type: 'number', description: 'Minutes between backups', category: 'backup' },

  // Discord Settings
  { key: 'DISCORD_WEBHOOK_URL', label: 'Webhook URL', type: 'text', description: 'Discord webhook for notifications', category: 'discord' },
  { key: 'DISCORD_SERVER_NAME', label: 'Server Name', type: 'text', description: 'Name shown in Discord messages', category: 'discord' },

  // Restart Settings
  { key: 'AUTO_RESTART', label: 'Auto Restart', type: 'boolean', description: 'Restart on crash', category: 'restart' },
  { key: 'RESTART_DELAY', label: 'Restart Delay', type: 'number', description: 'Seconds before restart', category: 'restart' },
  { key: 'MAX_RESTARTS', label: 'Max Restarts', type: 'number', description: 'Maximum restarts per hour', category: 'restart' },
];

async function fetchConfig(): Promise<{ raw: string; parsed: ServerConfig }> {
  const res = await fetch('/api/config');
  if (!res.ok) throw new Error('Failed to fetch config');
  return res.json();
}

async function saveConfig(config: Partial<ServerConfig>) {
  const res = await fetch('/api/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ config }),
  });
  return res.json();
}

export default function ConfigPage() {
  const queryClient = useQueryClient();
  const [localConfig, setLocalConfig] = useState<Partial<ServerConfig>>({});
  const [hasChanges, setHasChanges] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['config'],
    queryFn: fetchConfig,
  });

  const mutation = useMutation({
    mutationFn: saveConfig,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['config'] });
      setHasChanges(false);
    },
  });

  useEffect(() => {
    if (data?.parsed) {
      setLocalConfig(data.parsed);
    }
  }, [data?.parsed]);

  const handleChange = (key: keyof ServerConfig, value: string | number | boolean) => {
    setLocalConfig(prev => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleSave = () => {
    mutation.mutate(localConfig);
  };

  const categories = [
    { id: 'server', label: 'Server Settings' },
    { id: 'backup', label: 'Backup Settings' },
    { id: 'discord', label: 'Discord Webhooks' },
    { id: 'restart', label: 'Auto-Restart' },
  ];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Configuration</h1>
          <p className="text-slate-400 mt-1">Edit server settings</p>
        </div>
        <button
          onClick={handleSave}
          disabled={!hasChanges || mutation.isPending}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {mutation.isPending ? (
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
          ) : mutation.isSuccess ? (
            <Check className="w-4 h-4" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          Save Changes
        </button>
      </div>

      {mutation.isSuccess && (
        <div className="flex items-center gap-2 p-4 bg-amber-500/10 border border-amber-500/20 rounded-lg text-amber-400">
          <AlertCircle className="w-5 h-5" />
          <span>Configuration saved. Restart the server for changes to take effect.</span>
        </div>
      )}

      <div className="space-y-6">
        {categories.map(category => (
          <div key={category.id} className="bg-slate-800 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-white mb-4">{category.label}</h2>
            <div className="grid gap-4">
              {CONFIG_FIELDS.filter(f => f.category === category.id).map(field => (
                <div key={field.key} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                  <div className="sm:w-48 flex-shrink-0">
                    <label className="text-sm font-medium text-slate-300">{field.label}</label>
                    <p className="text-xs text-slate-500">{field.description}</p>
                  </div>
                  <div className="flex-1">
                    {field.type === 'boolean' ? (
                      <button
                        onClick={() => handleChange(field.key, !localConfig[field.key])}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          localConfig[field.key] ? 'bg-indigo-600' : 'bg-slate-600'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            localConfig[field.key] ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    ) : field.type === 'number' ? (
                      <input
                        type="number"
                        value={localConfig[field.key] as number ?? ''}
                        onChange={e => handleChange(field.key, parseInt(e.target.value, 10) || 0)}
                        className="w-full sm:w-32 px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    ) : (
                      <input
                        type="text"
                        value={localConfig[field.key] as string ?? ''}
                        onChange={e => handleChange(field.key, e.target.value)}
                        className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
