import { protocol } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { Readable } from 'stream';
import {
  FileTokenResult,
  OpenFilePayload,
  getFileToTokenMap,
  getTokenToFileMap,
  getIsRendererReady,
  getMainWindow,
  pushPendingOpenPayload,
} from './state';
import { checkFileExists } from './paths';
import { recordRecentDocument } from './recentDocs';
import { writeToLog } from './logger';

const fsPromises = fs.promises;

export async function registerFileToken(rawPath: string): Promise<FileTokenResult | null> {
  if (typeof rawPath !== 'string' || !rawPath.trim() || rawPath.includes('\0') || rawPath.length > 4096) {
    return null;
  }
  try {
    const resolvedPath = path.resolve(rawPath);
    if (!resolvedPath.toLowerCase().endsWith('.pdf')) {
      return null;
    }

    const tokenToFileMap = getTokenToFileMap();
    const fileToTokenMap = getFileToTokenMap();

    // Check if token already exists for this exact path (deduplication)
    const normKey = resolvedPath.toLowerCase();
    const existingToken = fileToTokenMap.get(normKey);
    if (existingToken && tokenToFileMap.has(existingToken)) {
      try {
        const stat = await fsPromises.stat(resolvedPath);
        if (stat.isFile()) {
          const sizeMb = (stat.size / (1024 * 1024)).toFixed(1);
          return {
            token: existingToken,
            url: `vela-file://${existingToken}`,
            fileSize: `${sizeMb} MB`,
          };
        }
      } catch {}
    }

    const stat = await fsPromises.stat(resolvedPath);
    if (!stat.isFile()) {
      return null;
    }
    const token = crypto.randomUUID();
    tokenToFileMap.set(token, resolvedPath);
    fileToTokenMap.set(normKey, token);
    const sizeMb = (stat.size / (1024 * 1024)).toFixed(1);
    return {
      token,
      url: `vela-file://${token}`,
      fileSize: `${sizeMb} MB`,
    };
  } catch {
    return null;
  }
}

export async function queueOrSendPdf(filePath: string, updateUiCallback?: () => void): Promise<void> {
  try {
    const resolved = path.resolve(filePath);
    const reg = await registerFileToken(resolved);
    if (!reg) return;

    await recordRecentDocument(resolved, undefined, updateUiCallback);

    const payload: OpenFilePayload = {
      filePath: resolved,
      filename: path.basename(resolved),
      token: reg.token,
      url: reg.url,
      fileSize: reg.fileSize,
    };

    const mainWindow = getMainWindow();
    const isRendererReady = getIsRendererReady();

    if (isRendererReady && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('open-file', payload);
    } else {
      pushPendingOpenPayload(payload);
    }
  } catch (err) {
    writeToLog('ERROR', 'Failed to queue or send PDF', err);
  }
}

export function registerVelaProtocolHandler(): void {
  const tokenToFileMap = getTokenToFileMap();

  protocol.handle('vela-file', async (request) => {
    try {
      const url = new URL(request.url);
      const rawToken = url.host || url.pathname.replace(/^\/+/, '');
      const token = rawToken.split('/')[0].split('?')[0];
      const filePath = tokenToFileMap.get(token);

      if (!filePath) {
        return new Response('File Not Found', { status: 404 });
      }

      if (!(await checkFileExists(filePath))) {
        return new Response('File Not Found', { status: 404 });
      }

      const stat = await fsPromises.stat(filePath);
      const fileSize = stat.size;

      if (fileSize === 0) {
        return new Response('Empty PDF File', { status: 400 });
      }

      if (request.method === 'HEAD') {
        return new Response(null, {
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Length': String(fileSize),
            'Accept-Ranges': 'bytes',
          },
        });
      }

      const rangeHeader = request.headers.get('range');
      if (rangeHeader) {
        const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
        if (match) {
          let start: number;
          let end: number;

          if (match[1] === '' && match[2] !== '') {
            const suffixLen = parseInt(match[2], 10);
            if (isNaN(suffixLen) || suffixLen <= 0) {
              return new Response('Range Not Satisfiable', {
                status: 416,
                headers: { 'Content-Range': `bytes */${fileSize}` },
              });
            }
            start = Math.max(0, fileSize - suffixLen);
            end = fileSize - 1;
          } else if (match[1] !== '' && match[2] === '') {
            start = parseInt(match[1], 10);
            end = fileSize - 1;
          } else if (match[1] !== '' && match[2] !== '') {
            start = parseInt(match[1], 10);
            end = parseInt(match[2], 10);
          } else {
            return new Response('Range Not Satisfiable', {
              status: 416,
              headers: { 'Content-Range': `bytes */${fileSize}` },
            });
          }

          if (
            isNaN(start) ||
            isNaN(end) ||
            start < 0 ||
            start >= fileSize ||
            end >= fileSize ||
            start > end
          ) {
            return new Response('Range Not Satisfiable', {
              status: 416,
              headers: { 'Content-Range': `bytes */${fileSize}` },
            });
          }

          const chunkSize = end - start + 1;
          const stream = fs.createReadStream(filePath, { start, end });
          const webStream = Readable.toWeb(stream) as ReadableStream<Uint8Array>;

          return new Response(webStream, {
            status: 206,
            statusText: 'Partial Content',
            headers: {
              'Content-Type': 'application/pdf',
              'Content-Range': `bytes ${start}-${end}/${fileSize}`,
              'Accept-Ranges': 'bytes',
              'Content-Length': String(chunkSize),
            },
          });
        }

        return new Response('Range Not Satisfiable', {
          status: 416,
          headers: { 'Content-Range': `bytes */${fileSize}` },
        });
      }

      const stream = fs.createReadStream(filePath);
      const webStream = Readable.toWeb(stream) as ReadableStream<Uint8Array>;

      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Length': String(fileSize),
          'Accept-Ranges': 'bytes',
        },
      });
    } catch (err) {
      writeToLog('ERROR', 'Streaming error in vela-file protocol', err);
      return new Response('Internal Server Error', { status: 500 });
    }
  });
}
