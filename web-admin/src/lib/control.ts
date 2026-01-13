import { writeFileSync, existsSync } from 'fs';
import { CONTROL_PIPE } from './constants';

export type ControlCommand = 'RESTART' | 'SHUTDOWN' | 'BACKUP';

export function sendControlCommand(command: ControlCommand): boolean {
  try {
    if (!existsSync(CONTROL_PIPE)) {
      console.error('Control pipe does not exist');
      return false;
    }

    writeFileSync(CONTROL_PIPE, `${command}\n`);
    return true;
  } catch (error) {
    console.error('Failed to send control command:', error);
    return false;
  }
}

/**
 * Send a command to the Hytale server console
 */
export function sendServerCommand(command: string): boolean {
  try {
    if (!existsSync(CONTROL_PIPE)) {
      console.error('Control pipe does not exist');
      return false;
    }

    writeFileSync(CONTROL_PIPE, `SERVERCMD:${command}\n`);
    return true;
  } catch (error) {
    console.error('Failed to send server command:', error);
    return false;
  }
}
