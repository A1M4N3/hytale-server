import { NextResponse } from 'next/server';
import { sendControlCommand, getControlStatus } from '@/lib/control';
import type { ControlResponse } from '@/types';

export async function POST() {
  try {
    const status = getControlStatus();

    if (status.serverRunning) {
      return NextResponse.json(
        {
          success: false,
          message: 'Server is already running.',
        } as ControlResponse,
        { status: 400 }
      );
    }

    const result = sendControlCommand('START');

    const response: ControlResponse = {
      success: result.success,
      message: result.success
        ? 'Start command sent. Server will start shortly.'
        : result.error || 'Failed to send start command.',
    };

    return NextResponse.json(response, { status: result.success ? 200 : 500 });
  } catch (error) {
    console.error('Error sending start command:', error);
    return NextResponse.json(
      { success: false, message: `Failed to start server: ${error}` },
      { status: 500 }
    );
  }
}
