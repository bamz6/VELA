import { app, screen } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { DEFAULT_WINDOW_STATE, getMainWindow, WindowState } from './state';
import { checkFileExists } from './paths';
import { writeToLog } from './logger';

const fsPromises = fs.promises;

export function getWindowStateFilePath(): string {
  try {
    return path.join(app.getPath('userData'), 'window-state.json');
  } catch {
    return path.join(__dirname, 'window-state.json');
  }
}

export async function loadWindowState(): Promise<WindowState> {
  try {
    const stateFile = getWindowStateFilePath();
    const exists = await checkFileExists(stateFile);
    if (exists) {
      const raw = await fsPromises.readFile(stateFile, 'utf-8');
      const data = JSON.parse(raw);
      if (data && typeof data.width === 'number' && typeof data.height === 'number') {
        if (typeof data.x === 'number' && typeof data.y === 'number') {
          const displays = screen.getAllDisplays();
          const isVisible = displays.some((display) => {
            const { x, y, width, height } = display.bounds;
            return (
              data.x >= x - 20 &&
              data.y >= y - 20 &&
              data.x + 50 <= x + width &&
              data.y + 50 <= y + height
            );
          });
          if (!isVisible) {
            delete data.x;
            delete data.y;
          }
        }
        return {
          ...DEFAULT_WINDOW_STATE,
          ...data,
          width: Math.max(900, data.width),
          height: Math.max(600, data.height),
        };
      }
    }
  } catch {}
  return { ...DEFAULT_WINDOW_STATE };
}

export async function saveWindowState(): Promise<void> {
  const mainWindow = getMainWindow();
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const isMax = mainWindow.isMaximized();
    let bounds: { x: number; y: number; width: number; height: number };
    if (isMax) {
      bounds = mainWindow.getNormalBounds();
    } else {
      bounds = mainWindow.getBounds();
    }
    const state: WindowState = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized: isMax,
    };
    await fsPromises.writeFile(getWindowStateFilePath(), JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    writeToLog('WARN', 'Failed to save window state', err);
  }
}
