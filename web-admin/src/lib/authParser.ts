/**
 * Auth Parser - Detects server authentication status from log files
 */

export type AuthState = 'authenticated' | 'unauthenticated' | 'expired' | 'pending' | 'unknown';

export interface DeviceAuthInfo {
  url: string;
  code: string;
  expiresAt?: string;
}

export interface AuthStatus {
  state: AuthState;
  lastChecked: string;
  message: string | null;
  detectedAt: string | null;
  deviceAuth?: DeviceAuthInfo;
}

// Patterns to detect from Hytale server logs
const AUTH_PATTERNS = {
  UNAUTHENTICATED: /No server tokens configured/i,
  AUTH_SUCCESS: /Successfully authenticated|Authentication complete|authentication successful|Authentication successful/i,
  TOKEN_EXPIRED: /token.*expired|session.*expired/i,
  SESSION_TOKEN_UNAVAILABLE: /Server session token not available/i,
  DEVICE_CODE: /Enter code:\s*([A-Z0-9-]+)/i,
  DEVICE_URL: /(?:Visit|Or visit):\s*(https:\/\/[^\s]+)/i,
  DEVICE_AUTH_WAITING: /Waiting for authorization/i,
};

/**
 * Extract timestamp from a log line
 */
function extractTimestamp(line: string): string | null {
  // Match format: [2026/01/13 15:22:20 or 2026-01-13T15:22:20
  const match = line.match(/\d{4}[/-]\d{2}[/-]\d{2}[\sT]\d{2}:\d{2}:\d{2}/);
  return match ? match[0] : null;
}

/**
 * Extract device auth info from log lines
 */
function extractDeviceAuthInfo(logLines: string[]): DeviceAuthInfo | undefined {
  let code: string | undefined;
  let url: string | undefined;

  // Look for device code and URL in recent logs (last 50 lines)
  const recentLines = logLines.slice(-50);

  for (const line of recentLines) {
    const codeMatch = line.match(AUTH_PATTERNS.DEVICE_CODE);
    if (codeMatch) {
      code = codeMatch[1];
    }

    const urlMatch = line.match(AUTH_PATTERNS.DEVICE_URL);
    if (urlMatch) {
      // Prefer the complete URL with user_code parameter
      if (urlMatch[1].includes('user_code') || !url) {
        url = urlMatch[1];
      }
    }
  }

  if (code && url) {
    return { code, url };
  }

  return undefined;
}

/**
 * Parse server logs to determine authentication status
 * Scans in reverse (most recent first) to find the latest auth state
 */
export function parseAuthStatus(logLines: string[]): AuthStatus {
  const now = new Date().toISOString();

  // First check for active device auth flow (pending state)
  const deviceAuth = extractDeviceAuthInfo(logLines);
  const hasWaitingMessage = logLines.slice(-50).some(line =>
    AUTH_PATTERNS.DEVICE_AUTH_WAITING.test(line)
  );

  // Scan logs in reverse to find most recent auth status
  for (let i = logLines.length - 1; i >= 0; i--) {
    const line = logLines[i];

    // Check for successful authentication first (highest priority if recent)
    if (AUTH_PATTERNS.AUTH_SUCCESS.test(line)) {
      return {
        state: 'authenticated',
        lastChecked: now,
        message: null,
        detectedAt: extractTimestamp(line),
      };
    }

    // Check for token expiration
    if (AUTH_PATTERNS.TOKEN_EXPIRED.test(line)) {
      return {
        state: 'expired',
        lastChecked: now,
        message: 'Authentication token expired',
        detectedAt: extractTimestamp(line),
      };
    }

    // Check for active device auth flow (waiting for user)
    if (AUTH_PATTERNS.DEVICE_AUTH_WAITING.test(line) && deviceAuth) {
      return {
        state: 'pending',
        lastChecked: now,
        message: 'Waiting for authentication',
        detectedAt: extractTimestamp(line),
        deviceAuth,
      };
    }

    // Check for unauthenticated state
    if (AUTH_PATTERNS.UNAUTHENTICATED.test(line) ||
        AUTH_PATTERNS.SESSION_TOKEN_UNAVAILABLE.test(line)) {
      // If we have device auth info and waiting message, it's pending
      if (deviceAuth && hasWaitingMessage) {
        return {
          state: 'pending',
          lastChecked: now,
          message: 'Waiting for authentication',
          detectedAt: extractTimestamp(line),
          deviceAuth,
        };
      }

      return {
        state: 'unauthenticated',
        lastChecked: now,
        message: 'No server tokens configured',
        detectedAt: extractTimestamp(line),
      };
    }
  }

  return {
    state: 'unknown',
    lastChecked: now,
    message: null,
    detectedAt: null,
  };
}

/**
 * Check if a log line is auth-related (for highlighting)
 */
export function isAuthRelatedLog(line: string): boolean {
  const lower = line.toLowerCase();
  return (
    lower.includes('no server tokens configured') ||
    lower.includes('authentication required') ||
    lower.includes('server session token not available') ||
    (lower.includes('serverauthmanager') && lower.includes('warn'))
  );
}
