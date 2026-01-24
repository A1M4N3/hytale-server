import { NextResponse } from 'next/server';
import { sendControlCommand } from '@/lib/control';
import type { ControlResponse } from '@/types';

export async function POST() {
  try {
    const result = sendControlCommand('BACKUP');

    const response: ControlResponse = {
      success: result.success,
      message: result.success
        ? 'Backup command sent. Backup will start shortly.'
        : result.error || 'Failed to send backup command.',
    };

    return NextResponse.json(response, { status: result.success ? 200 : 500 });
  } catch (error) {
    console.error('Error sending backup command:', error);
    return NextResponse.json(
      { success: false, message: `Failed to trigger backup: ${error}` },
      { status: 500 }
    );
  }
}
