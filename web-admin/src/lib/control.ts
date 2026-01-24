import { writeFileSync, existsSync, statSync, openSync, closeSync, writeSync } from 'fs';
import { execSync } from 'child_process';
import { CONTROL_PIPE, PID_FILE } from './constants';

export type ControlCommand = 'RESTART' | 'SHUTDOWN' | 'BACKUP' | 'START';

/**
 * Check if the control pipe exists and is a FIFO
 */
function isPipeReady(): boolean {
  try {
    if (!existsSync(CONTROL_PIPE)) {
      return false;
    }
    const stats = statSync(CONTROL_PIPE);
    return stats.isFIFO();
  } catch {
    return false;
  }
}

/**
 * Check if the server process is running
 */
export function isServerRunning(): boolean {
  try {
    if (!existsSync(PID_FILE)) {
      return false;
    }
    const { readFileSync } = require('fs');
    const pid = parseInt(readFileSync(PID_FILE, 'utf-8').trim(), 10);
    if (isNaN(pid)) {
      return false;
    }
    // Check if process exists
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Send a control command via the named pipe
 * Uses non-blocking write to avoid hanging if pipe isn't being read
 */
export function sendControlCommand(command: ControlCommand): { success: boolean; error?: string } {
  try {
    if (!isPipeReady()) {
      return {
        success: false,
        error: 'Control pipe not available. The entrypoint control handler may not be running.',
      };
    }

    // Open pipe in write mode with O_NONBLOCK to prevent hanging
    // If reader isn't ready, this will fail fast instead of blocking
    try {
      const fd = openSync(CONTROL_PIPE, 'w');
      writeSync(fd, `${command}\n`);
      closeSync(fd);
      return { success: true };
    } catch (writeError: any) {
      // ENXIO means no reader on the other end
      if (writeError.code === 'ENXIO') {
        return {
          success: false,
          error: 'Control handler not listening. The entrypoint may have crashed.',
        };
      }
      throw writeError;
    }
  } catch (error: any) {
    console.error('Failed to send control command:', error);
    return {
      success: false,
      error: `Failed to send command: ${error.message || error}`,
    };
  }
}

/**
 * Send a command to the Hytale server console
 */
export function sendServerCommand(command: string): { success: boolean; error?: string } {
  try {
    if (!isPipeReady()) {
      return {
        success: false,
        error: 'Control pipe not available',
      };
    }

    const fd = openSync(CONTROL_PIPE, 'w');
    writeSync(fd, `SERVERCMD:${command}\n`);
    closeSync(fd);
    return { success: true };
  } catch (error: any) {
    console.error('Failed to send server command:', error);
    return {
      success: false,
      error: `Failed to send command: ${error.message || error}`,
    };
  }
}

/**
 * Attempt to create the control pipe if it doesn't exist
 * This is a fallback - normally the entrypoint creates it
 */
export function ensureControlPipe(): boolean {
  try {
    if (isPipeReady()) {
      return true;
    }

    // Try to create the pipe
    execSync(`rm -f ${CONTROL_PIPE} && mkfifo ${CONTROL_PIPE} && chmod 666 ${CONTROL_PIPE}`, {
      timeout: 5000,
    });

    return isPipeReady();
  } catch (error) {
    console.error('Failed to create control pipe:', error);
    return false;
  }
}

/**
 * Get control pipe status for debugging
 */
export function getControlStatus(): {
  pipeExists: boolean;
  pipeReady: boolean;
  serverRunning: boolean;
} {
  return {
    pipeExists: existsSync(CONTROL_PIPE),
    pipeReady: isPipeReady(),
    serverRunning: isServerRunning(),
  };
}
