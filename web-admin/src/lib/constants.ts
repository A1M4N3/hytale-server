export const DATA_DIR = process.env.DATA_DIR || '/data';
export const CONFIG_FILE = `${DATA_DIR}/server.conf`;
export const LOG_FILE = `${DATA_DIR}/logs/latest.log`;
export const PID_FILE = '/tmp/hytale-server.pid';
export const START_TIME_FILE = '/tmp/hytale-server.starttime';
export const CONTROL_PIPE = '/tmp/hytale-control';
