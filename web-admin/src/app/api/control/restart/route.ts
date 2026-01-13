import { NextResponse } from 'next/server';
import { sendControlCommand } from '@/lib/control';
import type { ControlResponse } from '@/types';

export async function POST() {
  try {
    const success = sendControlCommand('RESTART');

    const response: ControlResponse = {
      success,
      message: success
        ? 'Restart command sent. Server will restart shortly.'
        : 'Failed to send restart command. Control pipe may not be available.',
    };

    return NextResponse.json(response, { status: success ? 200 : 500 });
  } catch (error) {
    console.error('Error sending restart command:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to restart server' },
      { status: 500 }
    );
  }
}
