import { NextResponse } from 'next/server';
import { sendControlCommand } from '@/lib/control';
import type { ControlResponse } from '@/types';

export async function POST() {
  try {
    const success = sendControlCommand('SHUTDOWN');

    const response: ControlResponse = {
      success,
      message: success
        ? 'Shutdown command sent. Server will stop shortly.'
        : 'Failed to send shutdown command. Control pipe may not be available.',
    };

    return NextResponse.json(response, { status: success ? 200 : 500 });
  } catch (error) {
    console.error('Error sending shutdown command:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to shutdown server' },
      { status: 500 }
    );
  }
}
