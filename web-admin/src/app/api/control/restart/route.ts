import { NextResponse } from 'next/server';
import { sendControlCommand, getControlStatus } from '@/lib/control';
import type { ControlResponse } from '@/types';

export async function POST() {
  try {
    const status = getControlStatus();

    if (!status.serverRunning) {
      return NextResponse.json(
        {
          success: false,
          message: 'Server is not running. Use Start instead.',
        } as ControlResponse,
        { status: 400 }
      );
    }

    const result = sendControlCommand('RESTART');

    const response: ControlResponse = {
      success: result.success,
      message: result.success
        ? 'Restart command sent. Server will restart shortly.'
        : result.error || 'Failed to send restart command.',
    };

    return NextResponse.json(response, { status: result.success ? 200 : 500 });
  } catch (error) {
    console.error('Error sending restart command:', error);
    return NextResponse.json(
      { success: false, message: `Failed to restart server: ${error}` },
      { status: 500 }
    );
  }
}
