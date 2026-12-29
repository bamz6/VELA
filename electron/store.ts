import * as path from 'path';
import * as fs from 'fs';

const fsPromises = fs.promises;

let writeChain: Promise<any> = Promise.resolve();

export function getWriteChain(): Promise<any> {
  return writeChain;
}

export function resetWriteChain(): void {
  writeChain = Promise.resolve();
}

/**
 * Atomic write helper with backup and retry:
 * 1. Writes payload to vela-data.json.tmp
 * 2. Copies current vela-data.json to vela-data.json.bak (if it exists)
 * 3. Renames tmp over the real file, retrying up to 4 times (60ms) on EPERM/EBUSY/EACCES
 * 4. Logs failures via provided log function
 */
export async function doWrite(
  userDataDir: string,
  dataStr: string,
  logFn?: (level: string, message: string, error?: any) => void
): Promise<{ success: boolean; error?: string }> {
  const filePath = path.join(userDataDir, 'vela-data.json');
  const tmpPath = path.join(userDataDir, 'vela-data.json.tmp');
  const bakPath = path.join(userDataDir, 'vela-data.json.bak');

  try {
    await fsPromises.writeFile(tmpPath, dataStr, 'utf-8');

    // Copy current vela-data.json to vela-data.json.bak if it exists
    try {
      const stat = await fsPromises.stat(filePath);
      if (stat.isFile()) {
        await fsPromises.copyFile(filePath, bakPath);
      }
    } catch {}

    // Rename tmp over real file with retries
    let renamed = false;
    let lastError: any = null;
    for (let attempt = 0; attempt <= 4; attempt++) {
      try {
        await fsPromises.rename(tmpPath, filePath);
        renamed = true;
        break;
      } catch (err: any) {
        lastError = err;
        const code = err?.code;
        if ((code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') && attempt < 4) {
          await new Promise((r) => setTimeout(r, 60));
          continue;
        }
        break;
      }
    }

    if (!renamed) {
      throw lastError || new Error('Rename failed after retries');
    }

    return { success: true };
  } catch (err: any) {
    if (logFn) {
      logFn('ERROR', 'store-write failed', err);
    }
    try {
      await fsPromises.unlink(tmpPath);
    } catch {}
    return { success: false, error: err?.message || String(err) };
  }
}

/**
 * Serializes all writes through one module-level promise chain.
 * Latest call wins; no two writes may touch the file at the same time.
 */
export function queueStoreWrite(
  userDataDir: string,
  dataStr: string,
  logFn?: (level: string, message: string, error?: any) => void
): Promise<{ success: boolean; error?: string }> {
  return new Promise((resolve) => {
    writeChain = writeChain
      .then(async () => {
        const res = await doWrite(userDataDir, dataStr, logFn);
        resolve(res);
      })
      .catch(async (err) => {
        if (logFn) {
          logFn('ERROR', 'writeChain unhandled error', err);
        }
        resolve({ success: false, error: err?.message || String(err) });
      });
  });
}

/**
 * On load (store-read), if vela-data.json is missing or fails JSON.parse,
 * try vela-data.json.bak before falling back.
 */
export async function readStore(
  userDataDir: string,
  logFn?: (level: string, message: string, error?: any) => void
): Promise<any> {
  const filePath = path.join(userDataDir, 'vela-data.json');
  const bakPath = path.join(userDataDir, 'vela-data.json.bak');

  // 1. Try reading the primary file
  try {
    const raw = await fsPromises.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    if (logFn) {
      logFn('WARN', 'vela-data.json missing or failed to parse, trying vela-data.json.bak', err);
    }
  }

  // 2. Try backup file
  try {
    const rawBak = await fsPromises.readFile(bakPath, 'utf-8');
    return JSON.parse(rawBak);
  } catch (err) {
    if (logFn) {
      logFn('WARN', 'vela-data.json.bak missing or failed to parse', err);
    }
  }

  return null;
}

/**
 * Creates a timestamped backup copy of vela-data.json as vela-data.backup-<timestamp>.json in userData.
 */
export async function backupStoreFile(
  userDataDir: string,
  logFn?: (level: string, message: string, error?: any) => void
): Promise<{ ok: boolean; path?: string; error?: string }> {
  const filePath = path.join(userDataDir, 'vela-data.json');
  const timestamp = Date.now();
  const backupPath = path.join(userDataDir, `vela-data.backup-${timestamp}.json`);

  try {
    const stat = await fsPromises.stat(filePath);
    if (!stat.isFile()) {
      return { ok: true };
    }
    await fsPromises.copyFile(filePath, backupPath);
    return { ok: true, path: backupPath };
  } catch (err: any) {
    if (err?.code === 'ENOENT') {
      return { ok: true };
    }
    if (logFn) {
      logFn('ERROR', 'backupStoreFile failed', err);
    }
    return { ok: false, error: err?.message || String(err) };
  }
}
