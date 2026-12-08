const { app, BrowserWindow, ipcMain, dialog, Notification, Tray, Menu, shell, screen, session } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const net = require('net');
const { spawn, execSync } = require('child_process');
const {
  initAutoUpdater,
  getUpdateState,
  checkForUpdates,
  installUpdateAndRestart,
  scheduleStartupUpdateCheck,
  stopAutoUpdaterTimers
} = require('./updater.cjs');

// Enforce single application instance
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

// Disable Chromium HTTP disk cache so updated frontend/API payloads are always loaded fresh
try {
  app.commandLine.appendSwitch('disable-http-cache');
} catch {}

let mainWindow = null;
let mainWindowCreatePromise = null;
let tray = null;
let refreshTrayMenu = null;
let backendProcess = null;
let backendPort = 8001;
let backendIsReady = false;
let backendStartupStatus = {
  stage: 'initializing',
  ready: false,
  port: 8001,
  url: 'http://127.0.0.1:8001/api',
  serverUrl: 'http://127.0.0.1:8001',
  isRemote: false,
  databaseOk: null,
  errorCode: null,
  errorMessage: null,
  logs: []
};
let backendExited = false;
let backendExitCode = null;
let backendLastStderr = '';
let isQuitting = false;
let pendingDeepLink = null;

function parseDeepLinkUrl(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return null;
  let cleaned = rawInput.trim().replace(/^["']|["']$/g, '');
  if (!cleaned || /[\r\n\0]/.test(cleaned)) return null;

  if (cleaned.startsWith('--deep-link=')) {
    cleaned = cleaned.slice('--deep-link='.length).trim();
  } else if (cleaned.startsWith('--project=')) {
    const proj = cleaned.slice('--project='.length).trim();
    return proj ? { url: `smarttracking://project/${encodeURIComponent(proj)}`, projectRef: proj } : null;
  }

  try {
    const lower = cleaned.toLowerCase();
    if (lower.startsWith('smarttracking://')) {
      const parsed = new URL(cleaned);
      const host = decodeURIComponent(parsed.hostname || '').trim();
      const segments = parsed.pathname
        .split('/')
        .map((s) => decodeURIComponent(s).trim())
        .filter(Boolean);

      let projectRef = '';
      if (host.toLowerCase() === 'project' || host.toLowerCase() === 'projects') {
        projectRef = segments[0] || parsed.searchParams.get('project') || parsed.searchParams.get('id') || '';
      } else if (segments[0] && (segments[0].toLowerCase() === 'project' || segments[0].toLowerCase() === 'projects') && segments[1]) {
        projectRef = segments[1];
      } else if (host && host.toLowerCase() !== 'open') {
        projectRef = host;
      } else if (segments[0]) {
        projectRef = segments[0];
      } else {
        projectRef = parsed.searchParams.get('project') || parsed.searchParams.get('id') || '';
      }

      projectRef = projectRef.trim();
      if (!projectRef) return null;
      const tab = parsed.searchParams.get('tab') || null;
      return { url: cleaned, projectRef, tab };
    }

    if (lower.startsWith('http://') || lower.startsWith('https://')) {
      const parsed = new URL(cleaned);
      const segments = parsed.pathname
        .split('/')
        .map((s) => decodeURIComponent(s).trim())
        .filter(Boolean);
      const projIdx = segments.findIndex((s) => s.toLowerCase() === 'project' || s.toLowerCase() === 'projects');
      let projectRef = projIdx >= 0 && segments[projIdx + 1] ? segments[projIdx + 1] : '';
      if (!projectRef) {
        projectRef = parsed.searchParams.get('project') || parsed.searchParams.get('projectId') || '';
      }
      projectRef = projectRef.trim();
      if (!projectRef) return null;
      const tab = parsed.searchParams.get('tab') || null;
      return { url: cleaned, projectRef, tab };
    }
  } catch (e) {
    return null;
  }
  return null;
}

function extractDeepLinkFromArgv(argv) {
  if (!Array.isArray(argv)) return null;
  for (let i = argv.length - 1; i >= 0; i--) {
    const parsed = parseDeepLinkUrl(argv[i]);
    if (parsed) return parsed;
  }
  return null;
}

function registerCustomProtocol() {
  try {
    if (process.defaultApp && process.argv.length >= 2) {
      app.setAsDefaultProtocolClient('smarttracking', process.execPath, [path.resolve(process.argv[1])]);
    } else {
      app.setAsDefaultProtocolClient('smarttracking');
    }
  } catch (err) {
    console.warn('[DeepLink] Failed to register smarttracking protocol client:', err.message);
  }
}

function dispatchDeepLink(rawOrParsed) {
  const parsed = typeof rawOrParsed === 'string' ? parseDeepLinkUrl(rawOrParsed) : rawOrParsed;
  if (!parsed || !parsed.projectRef) return false;
  pendingDeepLink = parsed;

  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    if (!mainWindow.webContents.isLoading()) {
      mainWindow.webContents.send('deep-link:open-project', parsed);
      pendingDeepLink = null;
    }
  }
  return true;
}

pendingDeepLink = extractDeepLinkFromArgv(process.argv);

// Central Server configuration state
let configuredServerUrl = null;
let isRemoteServer = false;

// 1. Data & State Directories for Smart Tracking
const appDataTracking = path.join(app.getPath('appData'), 'Smart Tracking');
const appDataSpooling = path.join(app.getPath('appData'), 'Smart Spooling');
const appDataDir = fs.existsSync(appDataSpooling) ? appDataSpooling : appDataTracking;
if (!fs.existsSync(appDataDir)) {
  fs.mkdirSync(appDataDir, { recursive: true });
}
// Set userData path to match appDataDir so all application data is stored in Smart Tracking
try {
  app.setPath('userData', appDataDir);
} catch (e) {}

const stateFilePath = path.join(appDataDir, 'desktop_state.json');
const startupLogPath = path.join(appDataDir, 'startup.log');

function logStartup(stage, message, level = 'INFO') {
  const ts = new Date().toISOString();
  const line = `[${ts}] [${level}] [${stage}] ${message}`;
  if (level === 'ERROR') {
    console.error(line);
  } else if (level === 'WARN') {
    console.warn(line);
  } else {
    console.log(line);
  }
  backendStartupStatus.logs = [...(backendStartupStatus.logs || []).slice(-39), line];
  try {
    fs.appendFileSync(startupLogPath, `${line}\n`, 'utf8');
  } catch {}
}

function updateBackendStatus(patch = {}, broadcast = true) {
  backendStartupStatus = {
    ...backendStartupStatus,
    ...patch,
    port: patch.port !== undefined ? patch.port : backendPort,
    url: patch.url !== undefined ? patch.url : getActiveApiBase(),
    serverUrl: patch.serverUrl !== undefined ? patch.serverUrl : (configuredServerUrl || `http://127.0.0.1:${backendPort}`),
    isRemote: patch.isRemote !== undefined ? patch.isRemote : isRemoteServer
  };
  if (patch.ready !== undefined) {
    backendIsReady = Boolean(patch.ready);
  }
  if (broadcast && mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
    try {
      mainWindow.webContents.send('backend-status', backendStartupStatus);
    } catch {}
  }
  return backendStartupStatus;
}

// Documents/Smart Tracking/Backups (with fallback to existing Smart Spooling/Backups)
const backupsTracking = path.join(app.getPath('documents'), 'Smart Tracking', 'Backups');
const backupsSpooling = path.join(app.getPath('documents'), 'Smart Spooling', 'Backups');
const backupsDir = fs.existsSync(backupsSpooling) ? backupsSpooling : backupsTracking;
if (!fs.existsSync(backupsDir)) {
  fs.mkdirSync(backupsDir, { recursive: true });
}

function loadDesktopState() {
  try {
    if (fs.existsSync(stateFilePath)) {
      const data = fs.readFileSync(stateFilePath, 'utf8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.error('Failed to read desktop_state.json:', err);
  }
  return {
    window: { width: 1600, height: 900, isMaximized: false },
    recentProjects: [],
    savedState: {}
  };
}

function saveDesktopState(patch) {
  try {
    const current = loadDesktopState();
    const updated = { ...current, ...patch };
    fs.writeFileSync(stateFilePath, JSON.stringify(updated, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to write desktop_state.json:', err);
  }
}

// =========================================================================
// CENTRAL SERVER RESOLUTION & MULTI-PC NETWORKING
// =========================================================================

function normalizeServerUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return 'http://127.0.0.1:8001';
  let url = rawUrl.trim();
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = `http://${url}`;
  }
  return url.replace(/\/+$/, '');
}

function isLocalhost(urlStr) {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return urlStr.includes('127.0.0.1') || urlStr.includes('localhost');
  }
}

function resolveServerConfig() {
  // 1. CLI arguments: --server <url> or --api-url <url>
  for (let i = 0; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === '--server' || arg === '--api-url') {
      if (process.argv[i + 1]) {
        return normalizeServerUrl(process.argv[i + 1]);
      }
    } else if (arg.startsWith('--server=')) {
      return normalizeServerUrl(arg.split('=')[1]);
    } else if (arg.startsWith('--api-url=')) {
      return normalizeServerUrl(arg.split('=')[1]);
    }
  }

  // 2. Environment variables
  const envServerUrl = process.env.SMART_TRACKING_SERVER_URL || process.env.SMART_SPOOLING_SERVER_URL || process.env.DIATRACK_SERVER_URL;
  if (envServerUrl && envServerUrl.trim()) {
    return normalizeServerUrl(envServerUrl);
  }
  const envApiUrl = process.env.SMART_TRACKING_API_URL || process.env.SMART_SPOOLING_API_URL || process.env.DIATRACK_API_URL;
  if (envApiUrl && envApiUrl.trim()) {
    return normalizeServerUrl(envApiUrl);
  }

  // 3. Saved desktop state in AppData (only override default local discovery if remote or valid)
  const state = loadDesktopState();
  if (state.serverUrl && typeof state.serverUrl === 'string' && state.serverUrl.trim()) {
    const savedNorm = normalizeServerUrl(state.serverUrl);
    if (!isLocalhost(savedNorm)) {
      return savedNorm;
    }
  }

  // 4. Fallback to Local Server
  return `http://127.0.0.1:${backendPort}`;
}

function getActiveApiBase() {
  if (!isRemoteServer) {
    return `http://127.0.0.1:${backendPort}/api`;
  }
  const norm = normalizeServerUrl(configuredServerUrl || `http://127.0.0.1:${backendPort}`);
  return norm.endsWith('/api') ? norm : `${norm}/api`;
}

function validateServerUrl(rawUrl) {
  try {
    const parsed = new URL(normalizeServerUrl(rawUrl));
    return Boolean(parsed.protocol && parsed.hostname);
  } catch {
    return false;
  }
}

function checkServerUrlHealthDetails(serverUrl, timeoutMs = 2500) {
  return new Promise((resolve) => {
    try {
      const norm = normalizeServerUrl(serverUrl);
      const testUrl = norm.endsWith('/api') ? `${norm}/health` : `${norm}/api/health`;
      const parsed = new URL(testUrl);
      const client = parsed.protocol === 'https:' ? https : http;

      const req = client.get(testUrl, { timeout: timeoutMs }, (res) => {
        let body = '';
        res.on('data', (d) => { body += d; });
        res.on('end', () => {
          try {
            const json = JSON.parse(body);
            const ok = res.statusCode === 200 && Boolean(json && (json.status === 'healthy' || json.status === 'degraded' || json.app));
            resolve({
              ok,
              statusCode: res.statusCode,
              version: json ? json.version : null,
              buildId: json ? json.build_id : null,
              isFrozen: json && json.is_frozen !== undefined ? Boolean(json.is_frozen) : null,
              app: json ? json.app : null,
              databaseOk: json && json.database_ok !== undefined ? Boolean(json.database_ok) : true,
              databaseError: json ? json.database_error : null,
              errorCode: !ok ? 'INVALID_RESPONSE' : (json && json.database_ok === false ? 'DATABASE_UNAVAILABLE' : null),
              errorMessage: json && json.database_ok === false ? `Database unavailable: ${json.database_error || 'SQLite error'}` : null
            });
          } catch {
            resolve({
              ok: res.statusCode === 200,
              statusCode: res.statusCode,
              version: null,
              app: null,
              databaseOk: true,
              databaseError: null,
              errorCode: res.statusCode === 200 ? null : 'INVALID_RESPONSE',
              errorMessage: null
            });
          }
        });
      });
      req.on('error', (err) => {
        const code = (err && (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND' || err.code === 'EHOSTUNREACH'))
          ? 'NETWORK_ERROR'
          : 'API_ERROR';
        resolve({
          ok: false,
          statusCode: 0,
          version: null,
          app: null,
          databaseOk: null,
          databaseError: null,
          errorCode: code,
          errorMessage: err ? err.message : 'Connection failed'
        });
      });
      req.on('timeout', () => {
        req.destroy();
        resolve({
          ok: false,
          statusCode: 0,
          version: null,
          app: null,
          databaseOk: null,
          databaseError: null,
          errorCode: 'API_TIMEOUT',
          errorMessage: `Health check timed out after ${timeoutMs}ms`
        });
      });
    } catch (e) {
      resolve({
        ok: false,
        statusCode: 0,
        version: null,
        app: null,
        databaseOk: null,
        databaseError: null,
        errorCode: 'INVALID_CONFIG',
        errorMessage: e ? e.message : 'Invalid server configuration'
      });
    }
  });
}

async function checkServerUrlHealth(serverUrl, timeoutMs = 2500) {
  const details = await checkServerUrlHealthDetails(serverUrl, timeoutMs);
  return details.ok;
}

// Helper: Find a verified available local TCP port
function getFreePort(startPort = 8001) {
  return new Promise((resolve) => {
    let port = startPort;
    const testNextPort = () => {
      const server = net.createServer();
      server.unref();
      server.on('error', () => {
        port++;
        testNextPort();
      });
      server.listen(port, '127.0.0.1', () => {
        server.close(() => {
          resolve(port);
        });
      });
    };
    testNextPort();
  });
}

function resolvePythonExecutable() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    path.join(localAppData, 'Programs', 'Python', 'Python313', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Python312', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Python311', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Python310', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Launcher', 'py.exe')
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function getPythonCommand() {
  return resolvePythonExecutable() || 'py';
}

async function clearRendererCaches(targetSession) {
  if (!targetSession) return;
  try {
    await targetSession.clearCache();
  } catch {}
  try {
    if (typeof targetSession.clearCodeCaches === 'function') {
      await targetSession.clearCodeCaches({});
    }
  } catch {}
  try {
    if (typeof targetSession.clearStorageData === 'function') {
      await targetSession.clearStorageData({ storages: ['serviceworkers', 'cachestorage'] });
    }
  } catch {}
}

// 2. Local Backend Engine Management
function getBackendExecutable() {
  // 1. Packaged production: check packaged resources directory & portable variants
  if (app.isPackaged) {
    const candidatePaths = [
      path.join(process.resourcesPath, 'backend', 'diatrack-backend', 'diatrack-backend.exe'),
      path.join(process.resourcesPath, 'app.asar.unpacked', 'backend', 'diatrack-backend', 'diatrack-backend.exe'),
      path.join(path.dirname(app.getPath('exe')), 'resources', 'backend', 'diatrack-backend', 'diatrack-backend.exe'),
      path.join(path.dirname(app.getPath('exe')), 'backend', 'diatrack-backend', 'diatrack-backend.exe')
    ];
    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        return { type: 'exe', path: p };
      }
    }
  }

  // 2. Unpackaged workspace / dev mode: prefer live Python backend source when a local Python interpreter exists
  // so local backend changes take effect immediately without waiting for a PyInstaller rebuild.
  const scriptPath = path.join(__dirname, '..', 'backend', 'run_server.py');
  const builtExe = path.join(__dirname, '..', 'backend', 'dist_backend', 'diatrack-backend', 'diatrack-backend.exe');
  const useBuiltBackend = process.env.SMART_TRACKING_USE_BUILT_BACKEND === '1';

  if (!app.isPackaged && !useBuiltBackend && fs.existsSync(scriptPath) && resolvePythonExecutable()) {
    return { type: 'python', path: scriptPath };
  }

  // 3. Built backend executable in project dist_backend directory
  if (fs.existsSync(builtExe)) {
    return { type: 'exe', path: builtExe };
  }

  // 4. Fallback to Python script runner
  if (fs.existsSync(scriptPath)) {
    return { type: 'python', path: scriptPath };
  }

  return null;
}

function checkHealth(port) {
  return checkServerUrlHealth(`http://127.0.0.1:${port}`, 1500);
}

function checkHealthDetails(port, timeoutMs = 1500) {
  return checkServerUrlHealthDetails(`http://127.0.0.1:${port}`, timeoutMs);
}

async function waitForBackend(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  let lastDetails = null;
  let attempt = 0;

  logStartup('HealthCheck', `Waiting for FastAPI /api/health on http://127.0.0.1:${port} (timeout ${timeoutMs}ms)`);
  updateBackendStatus({ stage: 'waiting_health', ready: false, errorCode: null, errorMessage: null });

  while (Date.now() < deadline) {
    attempt++;
    if (backendExited) {
      const stderrLower = (backendLastStderr || '').toLowerCase();
      const isPortErr = backendExitCode === 2 || stderrLower.includes('address already in use') || stderrLower.includes('winerror 10048') || stderrLower.includes('failed to bind port');
      const isDbErr = stderrLower.includes('sqlite') || stderrLower.includes('database');
      const errCode = isPortErr ? 'PORT_IN_USE' : (isDbErr ? 'DATABASE_UNAVAILABLE' : 'PROCESS_CRASHED');
      const errMsg = isPortErr
        ? `Port ${backendPort} is already in use and backend could not bind.`
        : (isDbErr
          ? `Backend database initialization failed: ${backendLastStderr.slice(0, 200)}`
          : `FastAPI backend exited unexpectedly (code ${backendExitCode}). ${backendLastStderr.slice(0, 200)}`);
      logStartup('Backend', errMsg, 'ERROR');
      updateBackendStatus({ stage: 'failed', ready: false, errorCode: errCode, errorMessage: errMsg });
      return { ok: false, errorCode: errCode, errorMessage: errMsg };
    }

    const details = await checkHealthDetails(backendPort, 1500);
    lastDetails = details;
    if (details.ok) {
      logStartup('HealthCheck', `Backend responded HTTP 200 on port ${backendPort} after ${attempt} probe(s) (database_ok=${details.databaseOk})`);
      if (details.databaseOk === false) {
        updateBackendStatus({
          stage: 'ready',
          ready: true,
          databaseOk: false,
          errorCode: 'DATABASE_UNAVAILABLE',
          errorMessage: details.errorMessage || 'SQLite database is unavailable.'
        });
      } else {
        updateBackendStatus({
          stage: 'ready',
          ready: true,
          databaseOk: true,
          errorCode: null,
          errorMessage: null
        });
      }
      return { ok: true, details };
    }

    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await new Promise((r) => setTimeout(r, Math.min(450, remaining)));
  }

  const timeoutMsg = `Backend did not respond on http://127.0.0.1:${backendPort}/api/health within ${Math.round(timeoutMs / 1000)}s.${lastDetails?.errorMessage ? ` (${lastDetails.errorMessage})` : ''}`;
  logStartup('HealthCheck', timeoutMsg, 'ERROR');
  updateBackendStatus({
    stage: 'failed',
    ready: false,
    errorCode: 'API_TIMEOUT',
    errorMessage: timeoutMsg
  });
  return { ok: false, errorCode: 'API_TIMEOUT', errorMessage: timeoutMsg };
}

function killBackend() {
  if (!backendProcess) return;
  try {
    const pid = backendProcess.pid;
    if (process.platform === 'win32' && pid) {
      execSync(`taskkill /pid ${pid} /T /F`, { stdio: 'ignore' });
    } else {
      backendProcess.kill('SIGTERM');
    }
  } catch (e) {
    // Process might already be stopped
  }
  backendProcess = null;
}

function stopAllLocalBackendsForUpdate() {
  isQuitting = true;
  stopAutoUpdaterTimers();
  killBackend();

  if (process.platform === 'win32' && !isRemoteServer) {
    try {
      const portFilePath = path.join(appDataDir, 'backend_port.json');
      if (fs.existsSync(portFilePath)) {
        const portInfo = JSON.parse(fs.readFileSync(portFilePath, 'utf8'));
        if (portInfo && portInfo.pid) {
          execSync(`taskkill /pid ${Number(portInfo.pid)} /T /F`, { stdio: 'ignore' });
        }
      }
    } catch {}

    if (app.isPackaged) {
      try {
        execSync('taskkill /IM diatrack-backend.exe /T /F', { stdio: 'ignore' });
      } catch {}
    }
  }

  try {
    if (tray) {
      tray.destroy();
      tray = null;
    }
  } catch {}
}

async function startBackendServer(timeoutMs = 20000) {
  backendExited = false;
  backendExitCode = null;
  backendLastStderr = '';

  const resolved = resolveServerConfig();
  if (!validateServerUrl(resolved)) {
    const errMsg = `Invalid server URL configuration: "${resolved}"`;
    logStartup('Config', errMsg, 'ERROR');
    updateBackendStatus({ stage: 'failed', ready: false, errorCode: 'INVALID_CONFIG', errorMessage: errMsg });
    return false;
  }

  configuredServerUrl = normalizeServerUrl(resolved);
  isRemoteServer = !isLocalhost(configuredServerUrl);
  logStartup('Config', `Target server: ${configuredServerUrl} (Remote: ${isRemoteServer})`);

  if (isRemoteServer) {
    updateBackendStatus({ stage: 'waiting_health', ready: false, errorCode: null, errorMessage: null });
    logStartup('Backend', `Central Server Mode: probing ${configuredServerUrl}`);
    const details = await checkServerUrlHealthDetails(configuredServerUrl, Math.min(timeoutMs, 5000));
    if (details.ok) {
      updateBackendStatus({
        stage: 'ready',
        ready: true,
        databaseOk: details.databaseOk,
        errorCode: details.databaseOk === false ? 'DATABASE_UNAVAILABLE' : null,
        errorMessage: details.databaseOk === false ? details.errorMessage : null
      });
      return true;
    }
    const errMsg = `Unable to reach Central Server at ${configuredServerUrl}: ${details.errorMessage || 'Connection failed'}`;
    logStartup('Backend', errMsg, 'ERROR');
    updateBackendStatus({
      stage: 'failed',
      ready: false,
      errorCode: details.errorCode || 'NETWORK_ERROR',
      errorMessage: errMsg
    });
    return false;
  }

  // Local Host Mode:
  try {
    const parsed = new URL(configuredServerUrl);
    if (parsed.port) {
      backendPort = parseInt(parsed.port, 10);
    }
  } catch {}

  const target = getBackendExecutable();
  if (!target) {
    const errMsg = 'FastAPI backend executable or script was not found.';
    logStartup('Backend', errMsg, 'ERROR');
    updateBackendStatus({ stage: 'failed', ready: false, errorCode: 'BACKEND_NOT_FOUND', errorMessage: errMsg });
    return false;
  }

  // 1. Check if an existing backend matches current packaged/dev build before reusing
  const currentAppVersion = app.getVersion();
  let expectedBuildId = null;
  try {
    const manifestCandidates = [
      path.join(path.dirname(target.path), 'build_manifest.json'),
      path.join(path.dirname(target.path), '_internal', 'build_manifest.json')
    ];
    for (const mf of manifestCandidates) {
      if (fs.existsSync(mf)) {
        const mfJson = JSON.parse(fs.readFileSync(mf, 'utf8'));
        if (mfJson && mfJson.build_id) {
          expectedBuildId = String(mfJson.build_id);
          break;
        }
      }
    }
  } catch {}

  const isReusableInstance = (details) => {
    if (!details || !details.ok) return false;
    if (!app.isPackaged) {
      // Unpackaged Desktop Dev mode should only reuse unfrozen live Python backend
      return details.isFrozen === false;
    }
    if (details.version && details.version !== currentAppVersion) return false;
    if (details.isFrozen === false) return false;
    if (expectedBuildId && details.buildId !== expectedBuildId) return false;
    return true;
  };

  const portFilePath = path.join(appDataDir, 'backend_port.json');
  if (fs.existsSync(portFilePath)) {
    try {
      const portInfo = JSON.parse(fs.readFileSync(portFilePath, 'utf8'));
      if (portInfo && portInfo.port && portInfo.status !== 'stopped') {
        const details = await checkHealthDetails(portInfo.port, 1200);
        if (isReusableInstance(details)) {
          backendPort = portInfo.port;
          configuredServerUrl = `http://127.0.0.1:${backendPort}`;
          logStartup('Backend', `Reusing verified backend instance on port ${backendPort} (v${details.version || 'unknown'}, build=${details.buildId || 'n/a'})`);
          updateBackendStatus({
            stage: 'ready',
            ready: true,
            databaseOk: details.databaseOk,
            errorCode: details.databaseOk === false ? 'DATABASE_UNAVAILABLE' : null,
            errorMessage: details.databaseOk === false ? details.errorMessage : null
          });
          return true;
        }
      }
    } catch {}
  }

  // Quick 2-attempt check on default port 8001 (in case another identical instance is completing startup)
  for (let attempt = 0; attempt < 2; attempt++) {
    const details = await checkHealthDetails(8001, 1000);
    if (details.ok) {
      if (!isReusableInstance(details)) {
        logStartup('Backend', `Outdated or mismatched backend on port 8001 (build=${details.buildId || 'none'} vs expected=${expectedBuildId || 'live'}); starting dedicated backend.`, 'WARN');
        break;
      }
      backendPort = 8001;
      configuredServerUrl = `http://127.0.0.1:${backendPort}`;
      logStartup('Backend', `Connected to verified backend on port 8001 (v${details.version || 'unknown'}, build=${details.buildId || 'n/a'})`);
      updateBackendStatus({
        stage: 'ready',
        ready: true,
        databaseOk: details.databaseOk,
        errorCode: details.databaseOk === false ? 'DATABASE_UNAVAILABLE' : null,
        errorMessage: details.databaseOk === false ? details.errorMessage : null
      });
      return true;
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  // 2. Allocate verified free port and spawn backend process cleanly
  const freePort = await getFreePort(8001);
  backendPort = freePort;
  configuredServerUrl = `http://127.0.0.1:${backendPort}`;
  logStartup('Backend', `Spawning ${target.type} backend (${target.path}) on port ${backendPort}`);
  updateBackendStatus({ stage: 'spawning_backend', ready: false, errorCode: null, errorMessage: null });

  const args = ['--port', String(backendPort), '--data-dir', appDataDir];
  const backendCwd = path.dirname(target.path);

  function attachProcessListeners(proc) {
    if (!proc) return;
    proc.stdout?.on('data', (data) => {
      const str = data.toString().trim();
      if (!str) return;
      logStartup('BackendStdout', str);
      const match = str.match(/(?:SMART_TRACKING|SMART_SPOOLING|DIATRACK)_SERVER_READY_PORT=(\d+)/);
      if (match) {
        backendPort = parseInt(match[1], 10);
        configuredServerUrl = `http://127.0.0.1:${backendPort}`;
        updateBackendStatus({ port: backendPort, url: getActiveApiBase() });
      }
    });

    proc.stderr?.on('data', (data) => {
      const str = data.toString().trim();
      if (!str) return;
      backendLastStderr = str;
      logStartup('BackendStderr', str, str.toLowerCase().includes('error') || str.toLowerCase().includes('traceback') ? 'ERROR' : 'WARN');
    });

    proc.on('exit', (code) => {
      backendExited = true;
      backendExitCode = code;
      logStartup('Backend', `Backend process exited with code ${code}`, code === 0 ? 'INFO' : 'ERROR');
    });

    proc.on('error', (err) => {
      backendExited = true;
      backendExitCode = -1;
      backendLastStderr = err ? err.message : 'Spawn error';
      logStartup('Backend', `Backend spawn error: ${backendLastStderr}`, 'ERROR');
    });
  }

  try {
    if (target.type === 'exe') {
      backendProcess = spawn(target.path, args, {
        cwd: backendCwd,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      attachProcessListeners(backendProcess);
    } else {
      const pyCmd = getPythonCommand();
      backendProcess = spawn(pyCmd, [target.path, ...args], {
        cwd: backendCwd,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      attachProcessListeners(backendProcess);
    }
  } catch (spawnErr) {
    const errMsg = `Failed to spawn backend process: ${spawnErr.message}`;
    logStartup('Backend', errMsg, 'ERROR');
    updateBackendStatus({ stage: 'failed', ready: false, errorCode: 'BACKEND_NOT_FOUND', errorMessage: errMsg });
    return false;
  }

  const waitRes = await waitForBackend(backendPort, timeoutMs);
  return Boolean(waitRes && waitRes.ok);
}

// 3. Asset Verification & Detailed Diagnostics Logging
function verifyAssetsAndLog(backendOk) {
  const logLines = [];
  const ts = new Date().toISOString();
  logLines.push(`=======================================================`);
  logLines.push(`SMART TRACKING DESKTOP STARTUP AUDIT [${ts}]`);
  logLines.push(`=======================================================`);
  logLines.push(`Electron Version: ${process.versions.electron}`);
  logLines.push(`Node Version: ${process.versions.node}`);
  logLines.push(`OS Platform: ${process.platform} (${process.arch})`);
  logLines.push(`Is Packaged: ${app.isPackaged}`);
  logLines.push(`App Directory: ${app.getAppPath()}`);
  logLines.push(`AppData Directory: ${appDataDir}`);

  // Backend Status
  const target = getBackendExecutable();
  logLines.push(`Backend Executable: ${target ? `${target.type} -> ${target.path}` : 'NONE FOUND'}`);
  logLines.push(`Backend Process Alive: ${backendProcess ? !backendProcess.killed : 'Connected to Existing Instance'}`);
  logLines.push(`Server Mode: ${isRemoteServer ? 'REMOTE CENTRAL SERVER' : 'LOCAL HOST'}`);
  logLines.push(`Target Server: ${configuredServerUrl}`);
  logLines.push(`Port Used: ${backendPort}`);
  logLines.push(`API Health Status: ${backendOk ? 'HEALTHY (HTTP 200 /api/health)' : 'FAILED / TIMEOUT'}`);
  logLines.push(`Active API Base URL: ${getActiveApiBase()}`);

  // Frontend Assets
  const distHtml = path.join(__dirname, '..', 'frontend', 'dist', 'index.html');
  const distHtmlOk = fs.existsSync(distHtml);
  logLines.push(`Frontend dist/index.html: ${distHtmlOk ? 'FOUND' : 'MISSING'}`);

  // Background Image Status
  const bgCandidates = [
    path.join(__dirname, '..', 'frontend', 'dist', 'diatrack-refinery-login-bg.webp'),
    path.join(__dirname, '..', 'frontend', 'dist', 'diatrack-refinery-login-bg.jpg'),
    path.join(__dirname, '..', 'frontend', 'src', 'assets', 'diatrack-refinery-login-bg.webp'),
    path.join(__dirname, '..', 'frontend', 'public', 'diatrack-refinery-login-bg.webp'),
    path.join(__dirname, '..', 'frontend', 'dist', 'refinery_plant_bg.jpg'),
    path.join(__dirname, '..', 'frontend', 'dist', 'assets', 'refinery_plant_bg.jpg')
  ];
  const foundBg = bgCandidates.find((p) => fs.existsSync(p));
  logLines.push(`Background Image Status: ${foundBg ? `FOUND at ${foundBg}` : 'MISSING (Using bundled fallback)'}`);

  // Icons
  const iconIco = path.join(__dirname, '..', 'build', 'icon.ico');
  const iconPng = path.join(__dirname, '..', 'build', 'icon.png');
  const trayPng = path.join(__dirname, '..', 'build', 'tray-icon.png');
  logLines.push(`App Icon (.ico): ${fs.existsSync(iconIco) ? 'FOUND' : 'MISSING'}`);
  logLines.push(`App Icon (.png): ${fs.existsSync(iconPng) ? 'FOUND' : 'MISSING'}`);
  logLines.push(`Tray Icon: ${fs.existsSync(trayPng) ? 'FOUND' : 'MISSING'}`);
  logLines.push(`=======================================================\n`);

  const logText = logLines.join('\n');
  console.log(logText);
  try {
    fs.appendFileSync(startupLogPath, logText, 'utf8');
  } catch (err) {
    console.error('Failed to write startup log:', err);
  }
}

// 4. Application Window Initialization
async function createMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    return mainWindow;
  }
  if (mainWindowCreatePromise) {
    return mainWindowCreatePromise;
  }

  mainWindowCreatePromise = (async () => {
  const state = loadDesktopState();
  const winState = state.window || { width: 1600, height: 900, isMaximized: false };

  // Calculate safe window placement
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;

  const targetWidth = Math.min(Math.max(winState.width || 1600, 1200), screenWidth);
  const targetHeight = Math.min(Math.max(winState.height || 900, 700), screenHeight);

  const iconPath = path.join(__dirname, '..', 'build', 'icon.ico');

  mainWindow = new BrowserWindow({
    width: targetWidth,
    height: targetHeight,
    minWidth: 1200,
    minHeight: 700,
    title: 'Smart Tracking - Project Scope & Engineering Analytics',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#050B17',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      sandbox: false
    }
  });

  // Track window bounds for auto-save
  const recordBounds = () => {
    if (!mainWindow) return;
    const isMax = mainWindow.isMaximized();
    if (!isMax) {
      const bounds = mainWindow.getBounds();
      saveDesktopState({
        window: {
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
          isMaximized: false
        }
      });
    } else {
      const current = loadDesktopState();
      saveDesktopState({
        window: {
          ...(current.window || {}),
          isMaximized: true
        }
      });
    }
  };

  mainWindow.on('resize', recordBounds);
  mainWindow.on('move', recordBounds);
  mainWindow.on('maximize', recordBounds);
  mainWindow.on('unmaximize', recordBounds);

  if (winState.isMaximized) {
    mainWindow.maximize();
  }

  // Load React Frontend with active server, port, version, and build timestamp in query
  const isDev = process.env.NODE_ENV === 'development' || process.argv.includes('--dev');
  const distHtmlPath = path.join(__dirname, '..', 'frontend', 'dist', 'index.html');
  const appVersion = app.getVersion();
  const queryParams = {
    port: String(backendPort),
    v: appVersion,
    buildTime: String(Date.now())
  };
  if (isRemoteServer) {
    queryParams.server = getActiveApiBase();
  }

  // Fresh Application Startup: await clearing HTTP cache, service workers, and V8 bytecode caches before loading UI
  await clearRendererCaches(mainWindow.webContents.session);

  if (isDev) {
    mainWindow.loadURL(`http://localhost:5173?server=${encodeURIComponent(getActiveApiBase())}&port=${backendPort}`).catch(() => {
      if (fs.existsSync(distHtmlPath)) {
        mainWindow.loadFile(distHtmlPath, { query: queryParams });
      }
    });
  } else if (fs.existsSync(distHtmlPath)) {
    mainWindow.loadFile(distHtmlPath, { query: queryParams });
  } else {
    // Dev fallback if Vite dev server is running
    mainWindow.loadURL(`http://localhost:5173?server=${encodeURIComponent(getActiveApiBase())}&port=${backendPort}`).catch(() => {
      dialog.showErrorBox(
        'Smart Tracking Frontend Error',
        `Frontend build not found at:\n${distHtmlPath}\n\nPlease run 'npm run frontend:build'.`
      );
    });
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();

    if (Notification.isSupported()) {
      new Notification({
        title: 'Smart Tracking Active',
        body: isRemoteServer
          ? `Connected to Central Server: ${configuredServerUrl}`
          : `Local analytics engine connected on port ${backendPort}.`,
        icon: fs.existsSync(path.join(__dirname, '..', 'build', 'icon.png'))
          ? path.join(__dirname, '..', 'build', 'icon.png')
          : undefined
      }).show();
    }
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      recordBounds();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    mainWindowCreatePromise = null;
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _errorDesc, validatedURL, isMainFrame) => {
    // Guard against stale file:// SPA paths when reloading in Electron
    if (isMainFrame && errorCode !== -3 && validatedURL && validatedURL.startsWith('file://') && fs.existsSync(distHtmlPath)) {
      mainWindow.loadFile(distHtmlPath, { query: queryParams }).catch(() => {});
    }
  });

  return mainWindow;
  })();

  try {
    return await mainWindowCreatePromise;
  } finally {
    mainWindowCreatePromise = null;
  }
}

// 5. System Tray Creation
function createSystemTray() {
  const trayIconPath = path.join(__dirname, '..', 'build', 'tray-icon.png');
  const icoPath = path.join(__dirname, '..', 'build', 'icon.ico');
  const chosenIcon = fs.existsSync(trayIconPath) ? trayIconPath : icoPath;

  if (!fs.existsSync(chosenIcon)) return;

  try {
    tray = new Tray(chosenIcon);
    tray.setToolTip('Smart Tracking - Project Scope & Engineering Analytics');

    const updateTrayMenu = () => {
      const state = loadDesktopState();
      const recent = state.recentProjects || [];

      const recentMenuItems = recent.length > 0
        ? recent.slice(0, 5).map((p) => ({
            label: p.project_name || p.name || 'Untitled Project',
            click: () => {
              const targetRef = p.id ? String(p.id) : p.project_name;
              if (targetRef) {
                dispatchDeepLink({
                  url: `smarttracking://project/${encodeURIComponent(targetRef)}`,
                  projectRef: String(targetRef)
                });
              }
              if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('open-recent-project', p);
              }
            }
          }))
        : [{ label: 'No Recent Projects', enabled: false }];

      const contextMenu = Menu.buildFromTemplate([
        {
          label: 'Open Smart Tracking',
          click: () => {
            if (mainWindow) {
              if (mainWindow.isMinimized()) mainWindow.restore();
              mainWindow.show();
              mainWindow.focus();
            } else {
              createMainWindow();
            }
          }
        },
        { type: 'separator' },
        {
          label: 'Recent Projects',
          submenu: recentMenuItems
        },
        {
          label: 'Trigger Database Backup Now',
          click: async () => {
            try {
              const res = await checkHealth(backendPort);
              if (res) {
                http.request(
                  `http://127.0.0.1:${backendPort}/api/backup/now`,
                  { method: 'POST', headers: { 'Authorization': 'DesktopLocal' } },
                  (r) => {
                    if (Notification.isSupported()) {
                      new Notification({
                        title: 'Database Backup Completed',
                        body: `Backup saved to Documents/Smart Tracking/Backups`
                      }).show();
                    }
                  }
                ).end();
              }
            } catch (err) {
              console.error('Backup trigger error:', err);
            }
          }
        },
        {
          label: 'Open Backups Folder',
          click: () => shell.openPath(backupsDir)
        },
        {
          label: 'Open AppData Folder',
          click: () => shell.openPath(appDataDir)
        },
        ...(getUpdateState().status === 'downloaded'
          ? [{
              label: `Restart && Install Update (v${getUpdateState().downloadedVersion || 'latest'})`,
              click: () => installUpdateAndRestart()
            }]
          : [{
              label: 'Check for Updates...',
              click: () => {
                if (mainWindow && !mainWindow.isDestroyed()) {
                  if (mainWindow.isMinimized()) mainWindow.restore();
                  mainWindow.show();
                  mainWindow.focus();
                }
                checkForUpdates({ manual: true });
              }
            }]),
        { type: 'separator' },
        {
          label: 'Minimize to Tray',
          click: () => {
            if (mainWindow) mainWindow.hide();
          }
        },
        {
          label: 'Quit Smart Tracking',
          click: () => {
            isQuitting = true;
            app.quit();
          }
        }
      ]);

      tray.setContextMenu(contextMenu);
    };

    refreshTrayMenu = updateTrayMenu;
    updateTrayMenu();

    tray.on('double-click', () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      } else {
        createMainWindow();
      }
    });
  } catch (err) {
    console.error('Failed to create system tray:', err);
  }
}

// 6. IPC Handlers: Native Desktop Dialogs & Features
function setupIpcHandlers() {
  // Synchronous and asynchronous active port & API Base getters
  const refreshPortFromDisk = () => {
    try {
      const portFilePath = path.join(appDataDir, 'backend_port.json');
      if (fs.existsSync(portFilePath)) {
        const portInfo = JSON.parse(fs.readFileSync(portFilePath, 'utf8'));
        if (portInfo && portInfo.port && portInfo.status !== 'stopped') {
          backendPort = portInfo.port;
        }
      }
    } catch {}
  };

  ipcMain.on('get-api-base-sync', (event) => {
    refreshPortFromDisk();
    event.returnValue = getActiveApiBase();
  });

  ipcMain.handle('get-api-base', () => {
    refreshPortFromDisk();
    return getActiveApiBase();
  });

  ipcMain.handle('get-backend-port', () => {
    return backendPort;
  });

  ipcMain.handle('server:get-config', () => {
    refreshPortFromDisk();
    return {
      serverUrl: configuredServerUrl || `http://127.0.0.1:${backendPort}`,
      apiBase: getActiveApiBase(),
      isRemote: isRemoteServer,
      isReady: backendIsReady
    };
  });

  ipcMain.handle('server:set-config', async (_, newUrl) => {
    if (!newUrl || typeof newUrl !== 'string' || !newUrl.trim()) {
      return { ok: false, error: 'Invalid server URL', isReady: false };
    }
    const norm = normalizeServerUrl(newUrl);
    if (!validateServerUrl(norm)) {
      updateBackendStatus({ stage: 'failed', ready: false, errorCode: 'INVALID_CONFIG', errorMessage: `Invalid server URL: ${newUrl}` });
      return { ok: false, error: 'Invalid server URL format', isReady: false };
    }
    configuredServerUrl = norm;
    isRemoteServer = !isLocalhost(norm);

    // Persist remote central server URL cleanly; clear stale localhost pin so dynamic local ports always work
    saveDesktopState({ serverUrl: isRemoteServer ? norm : null });

    if (isRemoteServer) {
      killBackend();
      const details = await checkServerUrlHealthDetails(norm, 4000);
      backendIsReady = details.ok;
      updateBackendStatus({
        stage: details.ok ? 'ready' : 'failed',
        ready: details.ok,
        databaseOk: details.databaseOk,
        errorCode: details.ok ? (details.databaseOk === false ? 'DATABASE_UNAVAILABLE' : null) : (details.errorCode || 'NETWORK_ERROR'),
        errorMessage: details.ok ? (details.databaseOk === false ? details.errorMessage : null) : (details.errorMessage || 'Remote server unreachable')
      });
      return {
        ok: true,
        serverUrl: norm,
        apiBase: getActiveApiBase(),
        isRemote: true,
        isReady: details.ok,
        error: details.ok ? null : (details.errorMessage || 'Remote server unreachable')
      };
    } else {
      try {
        const parsed = new URL(norm);
        if (parsed.port) backendPort = parseInt(parsed.port, 10);
      } catch {}
      const running = await checkHealth(backendPort);
      if (running) {
        backendIsReady = true;
        updateBackendStatus({ stage: 'ready', ready: true, errorCode: null, errorMessage: null });
      } else {
        backendIsReady = await startBackendServer(20000);
      }
      return {
        ok: true,
        serverUrl: `http://127.0.0.1:${backendPort}`,
        apiBase: getActiveApiBase(),
        isRemote: false,
        isReady: backendIsReady
      };
    }
  });

  ipcMain.handle('app:get-backend-status', () => {
    return updateBackendStatus({}, false);
  });

  ipcMain.handle('app:retry-backend', async () => {
    logStartup('Retry', 'Manual backend retry requested from renderer...');
    if (isRemoteServer) {
      const details = await checkServerUrlHealthDetails(configuredServerUrl, 4500);
      if (details.ok) {
        return updateBackendStatus({
          stage: 'ready',
          ready: true,
          databaseOk: details.databaseOk,
          errorCode: details.databaseOk === false ? 'DATABASE_UNAVAILABLE' : null,
          errorMessage: details.databaseOk === false ? details.errorMessage : null
        });
      }
      return updateBackendStatus({
        stage: 'failed',
        ready: false,
        errorCode: details.errorCode || 'NETWORK_ERROR',
        errorMessage: `Unable to reach Central Server at ${configuredServerUrl}: ${details.errorMessage || 'Connection failed'}`
      });
    }

    const currentDetails = await checkHealthDetails(backendPort, 1200);
    if (currentDetails.ok) {
      return updateBackendStatus({
        stage: 'ready',
        ready: true,
        databaseOk: currentDetails.databaseOk,
        errorCode: currentDetails.databaseOk === false ? 'DATABASE_UNAVAILABLE' : null,
        errorMessage: currentDetails.databaseOk === false ? currentDetails.errorMessage : null
      });
    }

    killBackend();
    const restarted = await startBackendServer(20000);
    backendIsReady = restarted;
    return updateBackendStatus({ ready: restarted });
  });

  // Native Folder Picker
  ipcMain.handle('dialog:open-folder', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Project Folder Containing Excel Files',
      properties: ['openDirectory']
    });
    if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
      return null;
    }
    return res.filePaths[0];
  });

  // Native Excel File Picker (.xlsx, .xlsb, .xls)
  ipcMain.handle('dialog:open-excel-files', async () => {
    if (!mainWindow) return [];
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Project Excel Files',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Excel Workbooks', extensions: ['xlsx', 'xlsb', 'xls'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });
    if (res.canceled || !res.filePaths) {
      return [];
    }
    return res.filePaths;
  });

  // Desktop Notifications
  ipcMain.handle('desktop:notify', (_, { title, body }) => {
    if (Notification.isSupported()) {
      new Notification({
        title: title || 'Smart Tracking Notification',
        body: body || '',
        icon: path.join(__dirname, '..', 'build', 'icon.png')
      }).show();
    }
    return true;
  });

  // State Persistence (Auto Save)
  ipcMain.handle('state:save', (_, { key, data }) => {
    const state = loadDesktopState();
    state.savedState = state.savedState || {};
    state.savedState[key] = data;
    saveDesktopState(state);
    return true;
  });

  ipcMain.handle('state:load', (_, key) => {
    const state = loadDesktopState();
    return (state.savedState && state.savedState[key]) || null;
  });

  // Recent Projects
  ipcMain.handle('recent:get', () => {
    const state = loadDesktopState();
    return state.recentProjects || [];
  });

  // Deep Linking
  ipcMain.handle('app:get-pending-deep-link', () => {
    const next = pendingDeepLink;
    pendingDeepLink = null;
    return next;
  });

  ipcMain.handle('recent:add', (_, project) => {
    if (!project || !project.project_name) return;
    const state = loadDesktopState();
    let recent = state.recentProjects || [];
    recent = recent.filter((r) => r.project_name !== project.project_name);
    recent.unshift({
      ...project,
      last_opened: new Date().toISOString()
    });
    state.recentProjects = recent.slice(0, 10);
    saveDesktopState(state);
    if (typeof refreshTrayMenu === 'function') {
      try { refreshTrayMenu(); } catch {}
    }
    return state.recentProjects;
  });

  // Backups
  ipcMain.handle('backup:now', async () => {
    try {
      const ok = await checkHealth(backendPort);
      if (ok) {
        return new Promise((resolve) => {
          const req = http.request(
            `http://127.0.0.1:${backendPort}/api/backup/now`,
            { method: 'POST', headers: { 'Authorization': 'DesktopLocal' } },
            (res) => {
              let body = '';
              res.on('data', (d) => { body += d; });
              res.on('end', () => {
                try {
                  resolve(JSON.parse(body));
                } catch {
                  resolve({ status: 'success' });
                }
              });
            }
          );
          req.on('error', (e) => resolve({ status: 'error', detail: e.message }));
          req.end();
        });
      }
    } catch (e) {
      return { status: 'error', detail: e.message };
    }
  });

  ipcMain.handle('backup:open-folder', () => {
    shell.openPath(backupsDir);
    return true;
  });

  ipcMain.handle('appdata:open-folder', () => {
    shell.openPath(appDataDir);
    return true;
  });

  ipcMain.handle('app:open-external', async (_, url) => {
    try {
      if (url) await shell.openExternal(url);
      return { success: true };
    } catch (e) {
      console.warn('shell.openExternal error:', e);
      return { success: false, error: e.message };
    }
  });

  // Export Save File (Excel / CSV / PNG / PDF)
  ipcMain.handle('export:save-file', async (_, { defaultName, extension, content, base64Data }) => {
    if (!mainWindow) return { canceled: true };
    const res = await dialog.showSaveDialog(mainWindow, {
      title: `Save Export File (${extension.toUpperCase()})`,
      defaultPath: defaultName || `Smart_Tracking_Export.${extension}`,
      filters: [
        { name: `${extension.toUpperCase()} File`, extensions: [extension] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });

    if (res.canceled || !res.filePath) {
      return { canceled: true };
    }

    try {
      if (base64Data) {
        const cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, '').replace(/^data:image\/\w+;base64,/, '');
        const buffer = Buffer.from(cleanBase64, 'base64');
        fs.writeFileSync(res.filePath, buffer);
      } else if (content) {
        fs.writeFileSync(res.filePath, content, 'utf8');
      }
      return { canceled: false, filePath: res.filePath };
    } catch (err) {
      return { canceled: false, error: err.message };
    }
  });

  // Export Print to PDF
  ipcMain.handle('export:print-to-pdf', async (_, { title = 'Smart_Tracking_Report' }) => {
    if (!mainWindow) return { canceled: true };
    const saveRes = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Dashboard to PDF',
      defaultPath: `${title}_${new Date().toISOString().slice(0, 10)}.pdf`,
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
    });

    if (saveRes.canceled || !saveRes.filePath) {
      return { canceled: true };
    }

    try {
      const pdfBuffer = await mainWindow.webContents.printToPDF({
        printBackground: true,
        landscape: true,
        pageSize: 'A4',
        margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 }
      });
      fs.writeFileSync(saveRes.filePath, pdfBuffer);
      return { canceled: false, filePath: saveRes.filePath };
    } catch (err) {
      return { canceled: false, error: err.message };
    }
  });

  // Export Capture Page (PNG)
  ipcMain.handle('export:capture-page', async () => {
    if (!mainWindow) return { canceled: true };
    const saveRes = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Dashboard View as PNG Image',
      defaultPath: `Smart_Tracking_View_${new Date().toISOString().slice(0, 10)}.png`,
      filters: [{ name: 'PNG Image', extensions: ['png'] }]
    });

    if (saveRes.canceled || !saveRes.filePath) {
      return { canceled: true };
    }

    try {
      const nativeImg = await mainWindow.webContents.capturePage();
      const pngBuffer = nativeImg.toPNG();
      fs.writeFileSync(saveRes.filePath, pngBuffer);
      return { canceled: false, filePath: saveRes.filePath };
    } catch (err) {
      return { canceled: false, error: err.message };
    }
  });

  // Window Controls
  ipcMain.handle('window:minimize', () => {
    if (mainWindow) mainWindow.minimize();
  });

  ipcMain.handle('window:maximize', () => {
    if (mainWindow) {
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
      } else {
        mainWindow.maximize();
      }
    }
  });

  ipcMain.handle('window:close', () => {
    if (mainWindow) mainWindow.close();
  });

  ipcMain.handle('window:is-maximized', () => {
    return mainWindow ? mainWindow.isMaximized() : false;
  });

  ipcMain.handle('window:toggle-fullscreen', () => {
    if (mainWindow) {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });
}

// 7. Application Startup Flow
app.on('open-url', (event, url) => {
  event.preventDefault();
  dispatchDeepLink(url);
});

app.whenReady().then(async () => {
  await clearRendererCaches(session.defaultSession);
  registerCustomProtocol();
  setupIpcHandlers();
  createSystemTray();
  initAutoUpdater({
    getMainWindow: () => mainWindow,
    logStartup,
    beforeInstall: stopAllLocalBackendsForUpdate,
    onStateChange: () => {
      if (typeof refreshTrayMenu === 'function') {
        refreshTrayMenu();
      }
    }
  });

  // Fail-safe WebRequest Redirector: Automatically maps any relative /api/* requests to active Central Server or local engine
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const url = details.url;
    if (url.startsWith('file://') && url.includes('/api/')) {
      const apiPath = url.substring(url.indexOf('/api/'));
      const base = getActiveApiBase().replace(/\/api\/?$/, '');
      const redirectURL = `${base}${apiPath}`;
      callback({ redirectURL });
      return;
    }
    callback({});
  });

  // 1. Optimize startup sequence: start & confirm backend first (max 20s), then open main window cleanly
  logStartup('Startup', 'Initializing Smart Tracking Desktop application...');
  const backendPromise = startBackendServer(20000);

  // If backend becomes ready quickly, mainWindow starts with final resolved port and ready=true.
  // Also create mainWindow immediately once local port selection finishes or after 400ms so splash screen is visible immediately.
  const windowTimer = setTimeout(() => {
    if (!mainWindow) {
      logStartup('Window', 'Opening main application window with Splash Screen while backend completes startup...');
      createMainWindow();
    }
  }, 450);

  backendPromise.then((backendOk) => {
    clearTimeout(windowTimer);
    backendIsReady = backendOk;
    verifyAssetsAndLog(backendOk);

    if (!mainWindow) {
      logStartup('Window', 'Opening main application window after backend readiness confirmation...');
      createMainWindow();
    }

    const statusPayload = updateBackendStatus({ ready: backendOk }, false);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.once('did-finish-load', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('backend-status', statusPayload);
          mainWindow.webContents.send('updater:status', getUpdateState());
        }
      });
      mainWindow.webContents.send('backend-status', statusPayload);
    }

    scheduleStartupUpdateCheck(4000);

    if (!backendOk && Notification.isSupported()) {
      new Notification({
        title: 'Smart Tracking Server Notice',
        body: isRemoteServer
          ? `Unable to connect to Central Server at ${configuredServerUrl}.`
          : (backendStartupStatus.errorMessage || 'Local analytics engine did not respond in time.')
      }).show();
    }
  }).catch((err) => {
    clearTimeout(windowTimer);
    logStartup('Startup', `Unhandled backend startup error: ${err?.message || err}`, 'ERROR');
    if (!mainWindow) {
      createMainWindow();
    }
    updateBackendStatus({
      stage: 'failed',
      ready: false,
      errorCode: 'PROCESS_CRASHED',
      errorMessage: err?.message || 'Unexpected backend startup failure'
    });
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  stopAutoUpdaterTimers();
  killBackend();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    isQuitting = true;
    stopAutoUpdaterTimers();
    killBackend();
    app.quit();
  }
});

app.on('second-instance', (_event, commandLine) => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
  const incomingDeepLink = extractDeepLinkFromArgv(commandLine);
  if (incomingDeepLink) {
    dispatchDeepLink(incomingDeepLink);
  }
});

process.on('exit', () => {
  killBackend();
});

process.on('SIGINT', () => {
  killBackend();
  process.exit(0);
});

process.on('SIGTERM', () => {
  killBackend();
  process.exit(0);
});
