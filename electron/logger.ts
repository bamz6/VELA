import { app } from 'electron';
import * as path from 'path';
import * as fs from 'fs';

export function getLogDir(): string {
  const dir = path.join(app.getPath('userData'), 'logs');
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  } catch {}
  return dir;
}

export function writeToLog(level: string, message: string, error?: any): void {
  try {
    const logDir = getLogDir();
    const logFile = path.join(logDir, 'vela.log');
    const backupFile = path.join(logDir, 'vela.log.1');

    if (fs.existsSync(logFile)) {
      const stat = fs.statSync(logFile);
      if (stat.size > 1024 * 1024) {
        try {
          if (fs.existsSync(backupFile)) fs.unlinkSync(backupFile);
          fs.renameSync(logFile, backupFile);
        } catch {}
      }
    }

    const timestamp = new Date().toISOString();
    const errStr = error ? ` ${error.stack || error.message || String(error)}` : '';
    const line = `[${timestamp}] [${level}] ${message}${errStr}\n`;
    fs.appendFileSync(logFile, line, 'utf-8');
  } catch {}
}

export function setupGlobalErrorHandlers(): void {
  process.on('uncaughtException', (err) => writeToLog('FATAL', 'uncaughtException', err));
  process.on('unhandledRejection', (reason) => writeToLog('ERROR', 'unhandledRejection', reason));
}
