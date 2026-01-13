/**
 * OAuth Token Management for Hytale Server Authentication
 *
 * Handles:
 * - Storing/retrieving refresh tokens
 * - Refreshing access tokens
 * - Creating game sessions
 * - Device code flow
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';

const AUTH_FILE = '/data/config/auth.json';
const OAUTH_BASE = 'https://oauth.accounts.hytale.com';
const SESSIONS_BASE = 'https://sessions.hytale.com';
const ACCOUNT_DATA_BASE = 'https://account-data.hytale.com';
const CLIENT_ID = 'hytale-server';
const SCOPES = 'openid offline auth:server';

export interface StoredAuth {
  refreshToken: string;
  profileUuid?: string;
  profileUsername?: string;
  lastRefresh?: string;
}

export interface DeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  verification_uri_complete: string;
  expires_in: number;
  interval: number;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  scope: string;
}

export interface GameSession {
  sessionToken: string;
  identityToken: string;
  expiresAt: string;
}

export interface Profile {
  uuid: string;
  username: string;
}

export interface ProfilesResponse {
  owner: string;
  profiles: Profile[];
}

/**
 * Load stored auth from file
 */
export function loadStoredAuth(): StoredAuth | null {
  try {
    if (!existsSync(AUTH_FILE)) {
      return null;
    }
    const data = readFileSync(AUTH_FILE, 'utf-8');
    return JSON.parse(data) as StoredAuth;
  } catch (error) {
    console.error('Failed to load stored auth:', error);
    return null;
  }
}

/**
 * Save auth to file
 */
export function saveStoredAuth(auth: StoredAuth): boolean {
  try {
    const dir = dirname(AUTH_FILE);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(AUTH_FILE, JSON.stringify(auth, null, 2));
    return true;
  } catch (error) {
    console.error('Failed to save auth:', error);
    return false;
  }
}

/**
 * Clear stored auth
 */
export function clearStoredAuth(): boolean {
  try {
    if (existsSync(AUTH_FILE)) {
      writeFileSync(AUTH_FILE, '{}');
    }
    return true;
  } catch (error) {
    console.error('Failed to clear auth:', error);
    return false;
  }
}

/**
 * Start device code flow
 */
export async function startDeviceCodeFlow(): Promise<DeviceCodeResponse> {
  const response = await fetch(`${OAUTH_BASE}/oauth2/device/auth`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      scope: SCOPES,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Device code request failed: ${error}`);
  }

  return response.json();
}

/**
 * Poll for token after device code authorization
 */
export async function pollForToken(deviceCode: string): Promise<TokenResponse | 'pending' | 'expired'> {
  const response = await fetch(`${OAUTH_BASE}/oauth2/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      device_code: deviceCode,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    if (error.error === 'authorization_pending') {
      return 'pending';
    }
    if (error.error === 'expired_token' || error.error === 'access_denied') {
      return 'expired';
    }
    throw new Error(`Token poll failed: ${JSON.stringify(error)}`);
  }

  return response.json();
}

/**
 * Refresh access token using refresh token
 */
export async function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  const response = await fetch(`${OAUTH_BASE}/oauth2/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Token refresh failed: ${error}`);
  }

  return response.json();
}

/**
 * Get available profiles
 */
export async function getProfiles(accessToken: string): Promise<ProfilesResponse> {
  const response = await fetch(`${ACCOUNT_DATA_BASE}/my-account/get-profiles`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Get profiles failed: ${error}`);
  }

  return response.json();
}

/**
 * Create game session
 */
export async function createGameSession(accessToken: string, profileUuid: string): Promise<GameSession> {
  const response = await fetch(`${SESSIONS_BASE}/game-session/new`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uuid: profileUuid }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Create session failed: ${error}`);
  }

  return response.json();
}

/**
 * Full auth flow: refresh token -> get session tokens
 * Returns session tokens ready for the server
 */
export async function getSessionTokens(): Promise<GameSession | null> {
  const stored = loadStoredAuth();
  if (!stored?.refreshToken) {
    console.log('No stored refresh token found');
    return null;
  }

  try {
    // Refresh the access token
    console.log('Refreshing access token...');
    const tokens = await refreshAccessToken(stored.refreshToken);

    // Update stored refresh token (it may have been rotated)
    stored.refreshToken = tokens.refresh_token;
    stored.lastRefresh = new Date().toISOString();

    // Get profiles if we don't have one stored
    let profileUuid = stored.profileUuid;
    if (!profileUuid) {
      console.log('Getting profiles...');
      const profiles = await getProfiles(tokens.access_token);
      if (profiles.profiles.length === 0) {
        throw new Error('No profiles available');
      }
      profileUuid = profiles.profiles[0].uuid;
      stored.profileUuid = profileUuid;
      stored.profileUsername = profiles.profiles[0].username;
    }

    // Create game session
    console.log('Creating game session...');
    const session = await createGameSession(tokens.access_token, profileUuid);

    // Save updated auth
    saveStoredAuth(stored);

    console.log('Session tokens obtained successfully');
    return session;
  } catch (error) {
    console.error('Failed to get session tokens:', error);
    // Clear stored auth if refresh failed (likely expired)
    if (String(error).includes('refresh') || String(error).includes('invalid_grant')) {
      console.log('Refresh token appears expired, clearing stored auth');
      clearStoredAuth();
    }
    return null;
  }
}

/**
 * Check if we have valid stored auth
 */
export function hasStoredAuth(): boolean {
  const stored = loadStoredAuth();
  return !!stored?.refreshToken;
}
