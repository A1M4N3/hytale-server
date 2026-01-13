import { NextResponse } from 'next/server';
import { sendControlCommand } from '@/lib/control';
import type { ControlResponse } from '@/types';

export async function POST() {
  try {
    const success = sendControlCommand('BACKUP');

    const response: ControlResponse = {
      success,
      message: success
        ? 'Backup command sent. Backup will start shortly.'
        : 'Failed to send backup command. Control pipe may not be available.',
    };

    return NextResponse.json(response, { status: success ? 200 : 500 });
  } catch (error) {
    console.error('Error sending backup command:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to trigger backup' },
      { status: 500 }
    );
  }
}
