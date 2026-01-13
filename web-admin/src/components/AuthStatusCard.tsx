'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Shield, ShieldAlert, ShieldCheck, ShieldQuestion, ExternalLink, Loader2, Copy, Check, RefreshCw } from 'lucide-react';
import { useState, useEffect } from 'react';
import type { AuthStatus, AuthState } from '@/types';

async function fetchAuthStatus(): Promise<AuthStatus> {
  const res = await fetch('/api/auth-status');
  if (!res.ok) throw new Error('Failed to fetch auth status');
  return res.json();
}

async function fetchStoredAuthStatus() {
  const res = await fetch('/api/control/auth');
  if (!res.ok) throw new Error('Failed to fetch stored auth status');
  return res.json();
}

async function startDeviceFlow() {
  const res = await fetch('/api/control/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'start' }),
  });
  if (!res.ok) throw new Error('Failed to start device flow');
  return res.json();
}

async function pollDeviceFlow() {
  const res = await fetch('/api/control/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'poll' }),
  });
  return res.json();
}

const DOCS_URL = 'https://support.hytale.com/hc/en-us/articles/32926920987283';

interface StateConfig {
  icon: typeof Shield;
  label: string;
  badgeClass: string;
  iconColor: string;
  dotColor: string;
}

const stateConfig: Record<AuthState, StateConfig> = {
  authenticated: {
    icon: ShieldCheck,
    label: 'Authenticated',
    badgeClass: 'bg-green-500/20 text-green-400',
    iconColor: 'text-green-400',
    dotColor: 'bg-green-400',
  },
  unauthenticated: {
    icon: ShieldAlert,
    label: 'Not Authenticated',
    badgeClass: 'bg-amber-500/20 text-amber-400',
    iconColor: 'text-amber-400',
    dotColor: 'bg-amber-400 animate-pulse',
  },
  pending: {
    icon: ShieldAlert,
    label: 'Awaiting Auth',
    badgeClass: 'bg-blue-500/20 text-blue-400',
    iconColor: 'text-blue-400',
    dotColor: 'bg-blue-400 animate-pulse',
  },
  expired: {
    icon: ShieldAlert,
    label: 'Token Expired',
    badgeClass: 'bg-red-500/20 text-red-400',
    iconColor: 'text-red-400',
    dotColor: 'bg-red-400',
  },
  unknown: {
    icon: ShieldQuestion,
    label: 'Unknown',
    badgeClass: 'bg-slate-500/20 text-slate-400',
    iconColor: 'text-slate-400',
    dotColor: 'bg-slate-400',
  },
};

export function AuthStatusCard() {
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState<string | null>(null);
  const [deviceFlow, setDeviceFlow] = useState<{
    userCode: string;
    verificationUrl: string;
  } | null>(null);
  const [polling, setPolling] = useState(false);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  // Fetch server auth status from logs
  const { data: authStatus, isLoading } = useQuery({
    queryKey: ['auth-status'],
    queryFn: fetchAuthStatus,
    refetchInterval: deviceFlow ? 3000 : 10000,
  });

  // Fetch stored auth info
  const { data: storedAuth } = useQuery({
    queryKey: ['stored-auth'],
    queryFn: fetchStoredAuthStatus,
    refetchInterval: 30000,
  });

  // Start device flow mutation
  const startMutation = useMutation({
    mutationFn: startDeviceFlow,
    onSuccess: (data) => {
      if (data.success) {
        setDeviceFlow({
          userCode: data.userCode,
          verificationUrl: data.verificationUrl,
        });
        setPolling(true);
        setAuthMessage(null);
      }
    },
    onError: (error) => {
      setAuthMessage(`Failed to start: ${error}`);
    },
  });

  // Poll for completion
  useEffect(() => {
    if (!polling || !deviceFlow) return;

    const pollInterval = setInterval(async () => {
      try {
        const result = await pollDeviceFlow();

        if (result.status === 'authenticated') {
          setDeviceFlow(null);
          setPolling(false);
          setAuthMessage(`Authenticated as ${result.profile}! Restart server to apply.`);
          queryClient.invalidateQueries({ queryKey: ['auth-status'] });
          queryClient.invalidateQueries({ queryKey: ['stored-auth'] });
        } else if (result.expired) {
          setDeviceFlow(null);
          setPolling(false);
          setAuthMessage('Authorization expired. Please try again.');
        }
        // If pending, continue polling
      } catch (error) {
        console.error('Poll error:', error);
      }
    }, 5000);

    return () => clearInterval(pollInterval);
  }, [polling, deviceFlow, queryClient]);

  const copyToClipboard = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };

  if (isLoading) {
    return (
      <div className="bg-slate-800 rounded-xl p-6 animate-pulse">
        <div className="h-6 bg-slate-700 rounded w-40 mb-4"></div>
        <div className="space-y-3">
          <div className="h-4 bg-slate-700 rounded w-32"></div>
          <div className="h-4 bg-slate-700 rounded w-48"></div>
        </div>
      </div>
    );
  }

  const state = authStatus?.state ?? 'unknown';
  const config = stateConfig[state];
  const Icon = config.icon;
  const showStartButton = state !== 'authenticated' && state !== 'pending' && !deviceFlow;

  return (
    <div className="bg-slate-800 rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-slate-400" />
          <h3 className="text-lg font-semibold text-white">Authentication</h3>
        </div>
        <div
          className={`flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium ${config.badgeClass}`}
        >
          <span className={`w-2 h-2 rounded-full ${config.dotColor}`} />
          {config.label}
        </div>
      </div>

      <div className="space-y-4">
        <div className={`flex items-center gap-3 ${config.iconColor}`}>
          <Icon className="w-8 h-8" />
          <div>
            <p className="text-white font-medium">
              {state === 'authenticated' && 'Server is authenticated with Hytale'}
              {state === 'unauthenticated' && 'Server needs authentication'}
              {state === 'pending' && 'Complete authentication in your browser'}
              {state === 'expired' && 'Authentication token has expired'}
              {state === 'unknown' && 'Authentication status unknown'}
            </p>
            {authStatus?.message && !deviceFlow && (
              <p className="text-sm text-slate-400 mt-1">{authStatus.message}</p>
            )}
          </div>
        </div>

        {/* Stored auth info */}
        {storedAuth?.hasStoredAuth && (
          <div className="bg-slate-900/50 rounded-lg px-3 py-2 text-sm">
            <div className="flex items-center gap-2 text-green-400">
              <RefreshCw className="w-4 h-4" />
              <span>Auto-auth enabled</span>
            </div>
            {storedAuth.profile && (
              <p className="text-slate-400 mt-1">Profile: {storedAuth.profile}</p>
            )}
            {storedAuth.lastRefresh && (
              <p className="text-slate-500 text-xs">
                Last refresh: {new Date(storedAuth.lastRefresh).toLocaleString()}
              </p>
            )}
          </div>
        )}

        {/* Success/Error message */}
        {authMessage && (
          <div className={`rounded-lg px-3 py-2 text-sm ${
            authMessage.includes('Authenticated')
              ? 'bg-green-500/20 text-green-400'
              : 'bg-red-500/20 text-red-400'
          }`}>
            {authMessage}
          </div>
        )}

        {/* Device Code Display - shown during active flow */}
        {deviceFlow && (
          <div className="bg-slate-900 rounded-lg p-4 border border-blue-500/30">
            <div className="text-center space-y-4">
              <div>
                <p className="text-sm text-slate-400 mb-2">Enter this code at:</p>
                <a
                  href={deviceFlow.verificationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-400 hover:text-blue-300 underline break-all"
                >
                  {deviceFlow.verificationUrl.split('?')[0]}
                </a>
              </div>

              <div>
                <p className="text-sm text-slate-400 mb-2">Your code:</p>
                <div className="flex items-center justify-center gap-2">
                  <code className="text-3xl font-bold text-white tracking-wider bg-slate-800 px-4 py-2 rounded-lg">
                    {deviceFlow.userCode}
                  </code>
                  <button
                    onClick={() => copyToClipboard(deviceFlow.userCode, 'code')}
                    className="p-2 text-slate-400 hover:text-white transition-colors"
                    title="Copy code"
                  >
                    {copied === 'code' ? <Check className="w-5 h-5 text-green-400" /> : <Copy className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <a
                href={deviceFlow.verificationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors"
              >
                Open Authentication Page
                <ExternalLink className="w-4 h-4" />
              </a>

              <div className="flex items-center justify-center gap-2 text-slate-500 text-xs">
                <Loader2 className="w-4 h-4 animate-spin" />
                Waiting for you to complete authentication...
              </div>
            </div>
          </div>
        )}

        {/* Device Code from server logs (pending state from server) */}
        {state === 'pending' && authStatus?.deviceAuth && !deviceFlow && (
          <div className="bg-slate-900 rounded-lg p-4 border border-blue-500/30">
            <div className="text-center space-y-4">
              <div>
                <p className="text-sm text-slate-400 mb-2">Enter this code at:</p>
                <a
                  href={authStatus.deviceAuth.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-400 hover:text-blue-300 underline break-all"
                >
                  {authStatus.deviceAuth.url.split('?')[0]}
                </a>
              </div>

              <div>
                <p className="text-sm text-slate-400 mb-2">Your code:</p>
                <div className="flex items-center justify-center gap-2">
                  <code className="text-3xl font-bold text-white tracking-wider bg-slate-800 px-4 py-2 rounded-lg">
                    {authStatus.deviceAuth.code}
                  </code>
                  <button
                    onClick={() => copyToClipboard(authStatus.deviceAuth!.code, 'serverCode')}
                    className="p-2 text-slate-400 hover:text-white transition-colors"
                    title="Copy code"
                  >
                    {copied === 'serverCode' ? <Check className="w-5 h-5 text-green-400" /> : <Copy className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <a
                href={authStatus.deviceAuth.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors"
              >
                Open Authentication Page
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        )}

        {/* Start Auth Button */}
        {showStartButton && (
          <div className="space-y-3">
            <button
              onClick={() => startMutation.mutate()}
              disabled={startMutation.isPending}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-600/50 text-white rounded-lg transition-colors font-medium"
            >
              {startMutation.isPending ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Starting Authentication...
                </>
              ) : (
                <>
                  <Shield className="w-5 h-5" />
                  Start Authentication
                </>
              )}
            </button>

            <p className="text-xs text-slate-500 text-center">
              Click to authenticate. Your login will be saved for 30 days of automatic re-authentication.
            </p>

            <a
              href={DOCS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm text-indigo-400 hover:text-indigo-300"
            >
              View Documentation
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        {authStatus?.detectedAt && !deviceFlow && (
          <p className="text-xs text-slate-500">
            Status detected at: {new Date(authStatus.detectedAt).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
}
