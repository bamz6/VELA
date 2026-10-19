const { spawn, spawnSync, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const waitOn = require('wait-on');

function compileElectron() {
  try {
    execSync('npx tsc -p tsconfig.electron.json', { stdio: 'pipe' });
    const distElectronDir = path.resolve(__dirname, '../dist-electron');
    if (!fs.existsSync(distElectronDir)) {
      fs.mkdirSync(distElectronDir, { recursive: true });
    }
    fs.writeFileSync(
      path.join(distElectronDir, 'package.json'),
      JSON.stringify({ type: 'commonjs' }, null, 2)
    );
    return true;
  } catch (err) {
    console.error('[VELA] Failed to compile Electron TypeScript:', err.message);
    return false;
  }
}

function canRunElectron(electronPath) {
  // In Linux headless / container environments without X11/Wayland or GTK libraries,
  // running the native GUI binary fails with missing shared libraries (e.g. libgtk-3.so.0).
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    return false;
  }
  try {
    const test = spawnSync(electronPath, ['--version'], { stdio: 'pipe', timeout: 3000 });
    return test.status === 0;
  } catch {
    return false;
  }
}

async function start() {
  console.log('[VELA] Building Electron main and preload scripts...');
  compileElectron();

  console.log('[VELA] Waiting for Vite development server on port 3000...');
  try {
    await waitOn({
      resources: ['tcp:3000'],
      interval: 300,
      timeout: 30000,
    });
    console.log('[VELA] Vite dev server is ready.');

    const electronPath = require('electron');
    if (!canRunElectron(electronPath)) {
      console.log('[VELA] Headless/container environment detected (no GTK/display server).');
      console.log('[VELA] Electron scripts compiled successfully; web application running on port 3000.');

      // Watch electron source directory and recompile on file changes
      const electronSrcDir = path.resolve(__dirname, '../electron');
      if (fs.existsSync(electronSrcDir)) {
        let debounceTimer = null;
        fs.watch(electronSrcDir, { recursive: true }, (_eventType, filename) => {
          if (filename && (filename.endsWith('.ts') || filename.endsWith('.js'))) {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
              console.log(`[VELA] Electron source changed (${filename}), recompiling...`);
              compileElectron();
            }, 300);
          }
        });
      }

      // Keep process alive to maintain concurrently session
      setInterval(() => {}, 1000 * 60 * 60);
      return;
    }

    console.log('[VELA] Launching Electron window...');
    const child = spawn(electronPath, ['.'], {
      stdio: 'inherit',
      env: {
        ...process.env,
        VITE_DEV_SERVER_URL: 'http://localhost:3000',
      },
    });

    child.on('error', (err) => {
      console.warn('[VELA] Electron launch error:', err.message);
    });

    child.on('exit', (code) => {
      if (code !== 0 && code !== null) {
        console.log(`[VELA] Electron process exited with code ${code}`);
      } else {
        process.exit(0);
      }
    });
  } catch (err) {
    console.warn('[VELA] Dev runner warning:', err.message);
  }
}

start();
