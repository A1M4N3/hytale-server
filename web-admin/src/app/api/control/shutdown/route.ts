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
          message: 'Server is not running.',
        } as ControlResponse,
        { status: 400 }
      );
    }

    const result = sendControlCommand('SHUTDOWN');

    const response: ControlResponse = {
      success: result.success,
      message: result.success
        ? 'Shutdown command sent. Server will stop shortly.'
        : result.error || 'Failed to send shutdown command.',
    };

    return NextResponse.json(response, { status: result.success ? 200 : 500 });
  } catch (error) {
    console.error('Error sending shutdown command:', error);
    return NextResponse.json(
      { success: false, message: `Failed to shutdown server: ${error}` },
      { status: 500 }
    );
  }
}
