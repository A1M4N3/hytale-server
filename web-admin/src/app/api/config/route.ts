import { NextResponse } from 'next/server';
import { readConfig, writeConfig } from '@/lib/config';
import type { ServerConfig } from '@/types';

export async function GET() {
  try {
    const config = readConfig();
    return NextResponse.json(config);
  } catch (error) {
    console.error('Error reading config:', error);
    return NextResponse.json(
      { error: 'Failed to read configuration' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const updates = body.config as Partial<ServerConfig>;

    if (!updates || typeof updates !== 'object') {
      return NextResponse.json(
        { error: 'Invalid config data' },
        { status: 400 }
      );
    }

    writeConfig(updates);

    return NextResponse.json({
      success: true,
      message: 'Configuration updated successfully',
      requiresRestart: true,
    });
  } catch (error) {
    console.error('Error writing config:', error);
    return NextResponse.json(
      { error: 'Failed to write configuration' },
      { status: 500 }
    );
  }
}
