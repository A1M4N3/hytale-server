import { NextResponse } from 'next/server';
import {
  startDeviceCodeFlow,
  pollForToken,
  getProfiles,
  createGameSession,
  saveStoredAuth,
  loadStoredAuth,
  clearStoredAuth,
  hasStoredAuth,
  getSessionTokens,
} from '@/lib/authTokens';

// Store device code flow state in memory
let currentDeviceFlow: {
  deviceCode: string;
  userCode: string;
  verificationUrl: string;
  expiresAt: number;
  interval: number;
} | null = null;

/**
 * POST /api/control/auth
 * Actions: start, poll, clear, refresh
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const action = body.action || 'start';

    switch (action) {
      case 'start': {
        // Start device code flow
        const deviceCode = await startDeviceCodeFlow();
        currentDeviceFlow = {
          deviceCode: deviceCode.device_code,
          userCode: deviceCode.user_code,
          verificationUrl: deviceCode.verification_uri_complete,
          expiresAt: Date.now() + deviceCode.expires_in * 1000,
          interval: deviceCode.interval,
        };

        return NextResponse.json({
          success: true,
          userCode: deviceCode.user_code,
          verificationUrl: deviceCode.verification_uri_complete,
          expiresIn: deviceCode.expires_in,
        });
      }

      case 'poll': {
        // Poll for token completion
        if (!currentDeviceFlow) {
          return NextResponse.json(
            { success: false, message: 'No active device flow' },
            { status: 400 }
          );
        }

        if (Date.now() > currentDeviceFlow.expiresAt) {
          currentDeviceFlow = null;
          return NextResponse.json(
            { success: false, message: 'Device code expired', expired: true },
            { status: 400 }
          );
        }

        const result = await pollForToken(currentDeviceFlow.deviceCode);

        if (result === 'pending') {
          return NextResponse.json({
            success: true,
            status: 'pending',
            userCode: currentDeviceFlow.userCode,
            verificationUrl: currentDeviceFlow.verificationUrl,
          });
        }

        if (result === 'expired') {
          currentDeviceFlow = null;
          return NextResponse.json(
            { success: false, message: 'Authorization expired or denied', expired: true },
            { status: 400 }
          );
        }

        // Got tokens! Now get profile and create session
        try {
          const profiles = await getProfiles(result.access_token);
          if (profiles.profiles.length === 0) {
            return NextResponse.json(
              { success: false, message: 'No game profiles found' },
              { status: 400 }
            );
          }

          const profile = profiles.profiles[0];
          const session = await createGameSession(result.access_token, profile.uuid);

          // Save the refresh token for future use
          saveStoredAuth({
            refreshToken: result.refresh_token,
            profileUuid: profile.uuid,
            profileUsername: profile.username,
            lastRefresh: new Date().toISOString(),
          });

          // Also save in hytale-downloader format for shared auth
          const { writeFileSync, mkdirSync, existsSync } = await import('fs');
          const downloaderCreds = {
            access_token: result.access_token,
            refresh_token: result.refresh_token,
            expires_at: Math.floor(Date.now() / 1000) + result.expires_in,
            branch: 'release',
          };

          // Save to multiple locations where downloader might look
          const credPaths = [
            '/data/server-files/.hytale-downloader-credentials.json',
            '/data/.hytale-downloader-credentials.json',
            '/server/.hytale-downloader-credentials.json',
          ];

          for (const path of credPaths) {
            try {
              const dir = path.substring(0, path.lastIndexOf('/'));
              if (!existsSync(dir)) {
                mkdirSync(dir, { recursive: true });
              }
              writeFileSync(path, JSON.stringify(downloaderCreds));
              console.log(`Saved downloader credentials to ${path}`);
            } catch (e) {
              console.error(`Failed to save downloader credentials to ${path}:`, e);
            }
          }

          // Write session tokens to a file for the server to use
          writeFileSync('/tmp/hytale-session-token', session.sessionToken);
          writeFileSync('/tmp/hytale-identity-token', session.identityToken);

          currentDeviceFlow = null;

          return NextResponse.json({
            success: true,
            status: 'authenticated',
            profile: profile.username,
            message: 'Authentication successful! Server will use new tokens on next restart.',
          });
        } catch (error) {
          console.error('Failed to complete auth:', error);
          return NextResponse.json(
            { success: false, message: `Failed to complete auth: ${error}` },
            { status: 500 }
          );
        }
      }

      case 'clear': {
        // Clear stored auth
        clearStoredAuth();
        currentDeviceFlow = null;
        return NextResponse.json({
          success: true,
          message: 'Authentication cleared',
        });
      }

      case 'refresh': {
        // Try to refresh tokens using stored refresh token
        const stored = loadStoredAuth();
        if (!stored?.refreshToken) {
          return NextResponse.json(
            { success: false, message: 'No stored refresh token' },
            { status: 400 }
          );
        }

        try {
          const { refreshAccessToken, createGameSession } = await import('@/lib/authTokens');
          const tokens = await refreshAccessToken(stored.refreshToken);

          // Update stored auth with new refresh token
          saveStoredAuth({
            ...stored,
            refreshToken: tokens.refresh_token,
            lastRefresh: new Date().toISOString(),
          });

          // Save downloader credentials
          const { writeFileSync, mkdirSync, existsSync } = await import('fs');
          const downloaderCreds = {
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token,
            expires_at: Math.floor(Date.now() / 1000) + tokens.expires_in,
            branch: 'release',
          };

          const credPaths = [
            '/data/server-files/.hytale-downloader-credentials.json',
            '/data/.hytale-downloader-credentials.json',
            '/server/.hytale-downloader-credentials.json',
          ];

          for (const path of credPaths) {
            try {
              const dir = path.substring(0, path.lastIndexOf('/'));
              if (!existsSync(dir)) {
                mkdirSync(dir, { recursive: true });
              }
              writeFileSync(path, JSON.stringify(downloaderCreds));
            } catch (e) {
              console.error(`Failed to save downloader credentials to ${path}:`, e);
            }
          }

          // Create game session
          const session = await createGameSession(tokens.access_token, stored.profileUuid!);

          // Write session tokens for the server
          writeFileSync('/tmp/hytale-session-token', session.sessionToken);
          writeFileSync('/tmp/hytale-identity-token', session.identityToken);

          return NextResponse.json({
            success: true,
            message: 'Tokens refreshed successfully',
          });
        } catch (error) {
          console.error('Token refresh failed:', error);
          return NextResponse.json(
            { success: false, message: `Token refresh failed: ${error}` },
            { status: 400 }
          );
        }
      }

      default:
        return NextResponse.json(
          { success: false, message: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('Auth error:', error);
    return NextResponse.json(
      { success: false, message: `Auth failed: ${error}` },
      { status: 500 }
    );
  }
}

/**
 * GET /api/control/auth
 * Get current auth status and any active device flow
 */
export async function GET() {
  const hasAuth = hasStoredAuth();
  const stored = loadStoredAuth();

  return NextResponse.json({
    hasStoredAuth: hasAuth,
    profile: stored?.profileUsername || null,
    lastRefresh: stored?.lastRefresh || null,
    activeDeviceFlow: currentDeviceFlow
      ? {
          userCode: currentDeviceFlow.userCode,
          verificationUrl: currentDeviceFlow.verificationUrl,
          expiresAt: currentDeviceFlow.expiresAt,
        }
      : null,
  });
}
