import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import http from 'http';
import { spawn } from 'child_process';

let activeBackendPort = 8001;
let apiProxyInstance = null;
let apiProxyOpts = null;
let targetVerifiedHealthy = false;

function syncProxyTarget(port) {
  if (!port) return;
  activeBackendPort = Number(port);
  const newTarget = `http://127.0.0.1:${activeBackendPort}`;
  if (apiProxyInstance && apiProxyInstance.options) {
    apiProxyInstance.options.target = newTarget;
  }
  if (apiProxyOpts) {
    apiProxyOpts.target = newTarget;
  }
}

/**
 * Reads active backend port from %APPDATA%\DiaTrack\backend_port.json or defaults to 8001
 */
function getPythonCommand() {
  const localAppData = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Local');
  const candidates = [
    path.join(localAppData, 'Programs', 'Python', 'Python313', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Python312', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Python311', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Python310', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Launcher', 'py.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Python313', 'python.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Python312', 'python.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Python311', 'python.exe'),
    'py',
    'python'
  ];
  for (const cmd of candidates) {
    if (cmd.includes(path.sep)) {
      if (fs.existsSync(cmd)) return cmd;
    } else {
      return cmd;
    }
  }
  return 'python';
}

function readConfiguredPort() {
  try {
    const appData = process.env.APPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Roaming');
    const rootDir = path.resolve(__dirname, '..');
    const portFiles = [
      path.join(appData, 'Smart Tracking', 'backend_port.json'),
      path.join(appData, 'Smart Spooling', 'backend_port.json'),
      path.join(appData, 'DiaTrack', 'backend_port.json'),
      path.join(rootDir, 'backend', 'backend_port.json')
    ];
    for (const portFile of portFiles) {
      if (fs.existsSync(portFile)) {
        const data = JSON.parse(fs.readFileSync(portFile, 'utf8'));
        if (data && data.port && data.status !== 'stopped') return Number(data.port);
      }
    }
  } catch (e) {
    // ignore
  }
  return 8001;
}

/**
 * Probes the backend health endpoint
 */
function checkBackendHealth(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/api/health`, { timeout: 1200 }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(json && (json.status === 'healthy' || json.app));
        } catch {
          resolve(res.statusCode === 200);
        }
      });
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

/**
 * Discovers any currently active and healthy DiaTrack backend
 */
async function findHealthyBackendPort() {
  const candidates = [];
  const configured = readConfiguredPort();
  if (configured) candidates.push(configured);
  for (const p of [8001, 8000, 8002, 8003, 8004, 8005, 8006, 8007, 8008, 8009, 8010]) {
    if (!candidates.includes(p)) candidates.push(p);
  }
  for (const p of candidates) {
    if (await checkBackendHealth(p)) {
      return p;
    }
  }
  return null;
}

/**
 * Vite Dev Plugin: Ensures DiaTrack local backend engine is running during development
 */
function autoStartBackendPlugin() {
  let backendProc = null;
  return {
    name: 'autostart-diatrack-backend',
    async configureServer(server) {
      const existingHealthyPort = await findHealthyBackendPort();
      if (existingHealthyPort) {
        syncProxyTarget(existingHealthyPort);
        targetVerifiedHealthy = true;
        console.log(`\n[DiaTrack Dev] DiaTrack backend is already active and healthy on port ${activeBackendPort}`);
        return;
      }

      const initialPort = readConfiguredPort() || 8001;
      syncProxyTarget(initialPort);
      console.log(`\n[DiaTrack Dev] Backend not running on port ${activeBackendPort}. Auto-starting DiaTrack FastAPI backend...`);
      const rootDir = path.resolve(__dirname, '..');
      const scriptPath = path.join(rootDir, 'backend', 'run_server.py');

      const trySpawn = (command, commandArgs) => {
        try {
          const proc = spawn(command, commandArgs, {
            cwd: path.join(rootDir, 'backend'),
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: false
          });
          proc.stdout?.on('data', (d) => {
            const msg = d.toString().trim();
            if (msg) {
              console.log(`[Backend Engine]: ${msg}`);
              const match = msg.match(/(?:DIATRACK|SMART_TRACKING|SMART_SPOOLING)_SERVER_READY_PORT=(\d+)/);
              if (match) {
                syncProxyTarget(Number(match[1]));
                targetVerifiedHealthy = true;
              }
            }
          });
          proc.stderr?.on('data', (d) => {
            const msg = d.toString().trim();
            if (msg && !msg.includes('INFO:')) console.warn(`[Backend Err]: ${msg}`);
          });
          proc.on('error', (err) => {
            if (command === 'py') {
              console.warn(`[DiaTrack Dev] 'py' runner failed (${err.message}). Retrying with 'python'...`);
              backendProc = trySpawn('python', commandArgs);
            }
          });
          return proc;
        } catch (e) {
          console.error(`[DiaTrack Dev] Failed to start backend: ${e.message}`);
          return null;
        }
      };

      const pyCmd = getPythonCommand();
      backendProc = trySpawn(pyCmd, [scriptPath, '--port', String(activeBackendPort)]);

      const cleanup = () => {
        if (backendProc && !backendProc.killed) {
          try {
            backendProc.kill('SIGTERM');
          } catch {}
          backendProc = null;
        }
      };

      process.on('exit', cleanup);
      process.on('SIGINT', () => { cleanup(); process.exit(); });
      process.on('SIGTERM', () => { cleanup(); process.exit(); });
    }
  };
}

export default defineConfig({
  plugins: [react(), autoStartBackendPlugin()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'assets'
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${activeBackendPort}`,
        changeOrigin: true,
        timeout: 60000,
        proxyTimeout: 60000,
        bypass: async (_req, _res, opts) => {
          if (!targetVerifiedHealthy) {
            const found = await findHealthyBackendPort();
            if (found) {
              syncProxyTarget(found);
              if (opts) opts.target = `http://127.0.0.1:${found}`;
              targetVerifiedHealthy = true;
            }
          } else {
            const expected = `http://127.0.0.1:${activeBackendPort}`;
            if (apiProxyInstance?.options && apiProxyInstance.options.target !== expected) {
              apiProxyInstance.options.target = expected;
            }
            if (opts && opts.target !== expected) {
              opts.target = expected;
            }
          }
        },
        configure: (proxy, opts) => {
          apiProxyInstance = proxy;
          apiProxyOpts = opts;
          syncProxyTarget(activeBackendPort);
          // Intercept error listener to handle ECONNRESET / ECONNREFUSED during reloads smoothly
          const originalOn = proxy.on.bind(proxy);
          proxy.on = (event, listener) => {
            if (event === 'error') {
              return originalOn(event, (err, req, res) => {
                targetVerifiedHealthy = false;
                findHealthyBackendPort().then((found) => {
                  if (found) {
                    syncProxyTarget(found);
                    targetVerifiedHealthy = true;
                  }
                }).catch(() => {});
                if (res && !res.headersSent && !res.writableEnded) {
                  if (req.url && req.url.includes('/health')) {
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                      status: 'starting',
                      message: 'Smart Tracking backend engine is initializing...'
                    }));
                  } else {
                    res.writeHead(503, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                      error: 'Smart Tracking backend engine is reloading or initializing',
                      code: err.code || 'ECONNREFUSED'
                    }));
                  }
                }
                // Suppress noisy console traces for expected socket resets during reloads
                if (err.code === 'ECONNRESET' || err.code === 'ECONNREFUSED' || err.code === 'ETIMEDOUT') {
                  return;
                }
                return listener(err, req, res);
              });
            }
            return originalOn(event, listener);
          };
        }
      }
    }
  }
});
