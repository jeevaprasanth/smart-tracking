const { app, ipcMain, Notification } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const path = require('path');

let isInitialized = false;
let periodicTimer = null;
let lastProgressEmitAt = 0;
let checkInFlightPromise = null;

let deps = {
  getMainWindow: () => null,
  logStartup: (tag, msg) => console.log(`[${tag}] ${msg}`),
  beforeInstall: async () => {},
  onStateChange: () => {}
};

let updateState = {
  status: 'idle', // idle | checking | available | not-available | downloading | downloaded | installing | error
  message: '',
  currentVersion: '0.0.0',
  availableVersion: null,
  downloadedVersion: null,
  releaseName: null,
  releaseDate: null,
  releaseNotes: null,
  progress: null,
  error: null,
  manual: false,
  lastCheckedAt: null,
  isPackaged: false
};

function sanitizeReleaseNotes(notes) {
  if (!notes) return null;
  if (typeof notes === 'string') return notes;
  if (Array.isArray(notes)) {
    return notes
      .map((entry) => (typeof entry === 'string' ? entry : entry?.note || ''))
      .filter(Boolean)
      .join('\n');
  }
  return String(notes);
}

function broadcastState() {
  const snapshot = getUpdateState();
  try {
    const win = deps.getMainWindow?.();
    if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
      win.webContents.send('updater:status', snapshot);
    }
  } catch (err) {
    deps.logStartup('AutoUpdater', `Failed to send update state to renderer: ${err?.message || err}`, 'WARN');
  }
  try {
    deps.onStateChange?.(snapshot);
  } catch {}
}

function setUpdateState(patch) {
  updateState = {
    ...updateState,
    ...patch,
    currentVersion: app.getVersion(),
    isPackaged: app.isPackaged
  };
  broadcastState();
  return getUpdateState();
}

function getUpdateState() {
  return {
    ...updateState,
    progress: updateState.progress ? { ...updateState.progress } : null
  };
}

function hasUpdateConfig() {
  if (app.isPackaged) {
    return fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'));
  }
  return fs.existsSync(path.join(app.getAppPath(), 'dev-app-update.yml'));
}

function formatUpdaterError(err) {
  const raw = err?.message || String(err || 'Unknown update error');
  if (/ERR_INTERNET_DISCONNECTED|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN/i.test(raw)) {
    return 'Unable to reach GitHub Releases. Please verify your internet connection.';
  }
  if (/404|Cannot find latest\.yml/i.test(raw)) {
    return 'No published GitHub Release metadata (latest.yml) was found for this repository yet.';
  }
  return raw;
}

async function checkForUpdates({ manual = false } = {}) {
  if (checkInFlightPromise) {
    return checkInFlightPromise;
  }

  if (!hasUpdateConfig()) {
    const msg = app.isPackaged
      ? 'Update feed configuration (app-update.yml) is missing.'
      : 'Auto-update checks GitHub Releases in packaged production builds.';
    deps.logStartup('AutoUpdater', `Skipping update check (${msg})`);
    if (manual) {
      setUpdateState({
        status: 'not-available',
        message: msg,
        manual: true,
        error: null,
        lastCheckedAt: new Date().toISOString()
      });
    }
    return { ok: true, skipped: true, ...getUpdateState() };
  }

  if (!app.isPackaged && fs.existsSync(path.join(app.getAppPath(), 'dev-app-update.yml'))) {
    autoUpdater.forceDevUpdateConfig = true;
  }

  updateState.manual = Boolean(manual);

  checkInFlightPromise = (async () => {
    try {
      setUpdateState({
        status: 'checking',
        message: 'Checking for updates...',
        error: null,
        manual: Boolean(manual)
      });
      const result = await autoUpdater.checkForUpdates();
      return { ok: true, result, ...getUpdateState() };
    } catch (err) {
      const formatted = formatUpdaterError(err);
      deps.logStartup('AutoUpdater', `Update check error: ${formatted}`, manual ? 'WARN' : 'INFO');
      setUpdateState({
        status: manual ? 'error' : 'idle',
        message: manual ? 'Update check failed' : '',
        error: manual ? formatted : null,
        manual: Boolean(manual),
        lastCheckedAt: new Date().toISOString()
      });
      return { ok: false, error: formatted, ...getUpdateState() };
    } finally {
      checkInFlightPromise = null;
    }
  })();

  return checkInFlightPromise;
}

async function installUpdateAndRestart() {
  if (updateState.status !== 'downloaded' && !updateState.downloadedVersion) {
    return { ok: false, error: 'No downloaded update is ready to install.' };
  }

  try {
    deps.logStartup('AutoUpdater', `Installing update v${updateState.downloadedVersion || 'latest'} and restarting...`);
    setUpdateState({
      status: 'installing',
      message: 'Installing update and restarting...',
      error: null
    });

    await Promise.resolve(deps.beforeInstall?.());

    // Brief yield ensures Windows closes child Python/DuckDB handles cleanly before NSIS launches
    setTimeout(() => {
      try {
        autoUpdater.quitAndInstall(true, true);
      } catch (err) {
        deps.logStartup('AutoUpdater', `quitAndInstall failed: ${err?.message || err}`, 'ERROR');
        setUpdateState({
          status: 'error',
          message: 'Failed to launch installer',
          error: err?.message || 'Could not restart cleanly to apply update.',
          manual: true
        });
      }
    }, 250);

    return { ok: true };
  } catch (err) {
    const formatted = formatUpdaterError(err);
    deps.logStartup('AutoUpdater', `Pre-install cleanup failed: ${formatted}`, 'ERROR');
    setUpdateState({
      status: 'error',
      message: 'Failed to prepare update restart',
      error: formatted,
      manual: true
    });
    return { ok: false, error: formatted };
  }
}

function initAutoUpdater(options = {}) {
  deps = { ...deps, ...options };
  updateState.currentVersion = app.getVersion();
  updateState.isPackaged = app.isPackaged;

  if (isInitialized) return;
  isInitialized = true;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;

  autoUpdater.logger = {
    info: (msg) => deps.logStartup('AutoUpdater', String(msg), 'INFO'),
    warn: (msg) => deps.logStartup('AutoUpdater', String(msg), 'WARN'),
    error: (msg) => deps.logStartup('AutoUpdater', String(msg), 'ERROR'),
    debug: () => {}
  };

  autoUpdater.on('checking-for-update', () => {
    deps.logStartup('AutoUpdater', 'Checking GitHub Releases for updates...');
    setUpdateState({
      status: 'checking',
      message: 'Checking for updates...',
      error: null
    });
  });

  autoUpdater.on('update-available', (info) => {
    const nextVer = info?.version || 'latest';
    deps.logStartup('AutoUpdater', `Update available: v${nextVer}. Background download starting...`);
    setUpdateState({
      status: 'available',
      message: `Update available (v${nextVer})`,
      availableVersion: nextVer,
      releaseName: info?.releaseName || null,
      releaseDate: info?.releaseDate || null,
      releaseNotes: sanitizeReleaseNotes(info?.releaseNotes),
      progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 },
      error: null,
      lastCheckedAt: new Date().toISOString()
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    deps.logStartup('AutoUpdater', `Application is up to date (v${app.getVersion()}).`);
    setUpdateState({
      status: 'not-available',
      message: `You are up to date (v${app.getVersion()})`,
      availableVersion: info?.version || app.getVersion(),
      progress: null,
      error: null,
      lastCheckedAt: new Date().toISOString()
    });
  });

  autoUpdater.on('download-progress', (progressObj) => {
    const now = Date.now();
    const percent = Math.max(0, Math.min(100, Math.round((progressObj?.percent || 0) * 10) / 10));
    if (now - lastProgressEmitAt < 250 && percent < 99.9 && updateState.status === 'downloading') {
      return;
    }
    lastProgressEmitAt = now;
    const targetVer = updateState.availableVersion;
    setUpdateState({
      status: 'downloading',
      message: targetVer ? `Downloading update v${targetVer}...` : 'Downloading update...',
      progress: {
        percent,
        transferred: progressObj?.transferred || 0,
        total: progressObj?.total || 0,
        bytesPerSecond: progressObj?.bytesPerSecond || 0
      },
      error: null
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    const nextVer = info?.version || updateState.availableVersion || 'latest';
    deps.logStartup('AutoUpdater', `Update v${nextVer} downloaded and ready to install.`);
    setUpdateState({
      status: 'downloaded',
      message: `Update v${nextVer} downloaded — Ready to install`,
      availableVersion: nextVer,
      downloadedVersion: nextVer,
      releaseName: info?.releaseName || updateState.releaseName,
      releaseDate: info?.releaseDate || updateState.releaseDate,
      releaseNotes: sanitizeReleaseNotes(info?.releaseNotes) || updateState.releaseNotes,
      progress: { percent: 100, transferred: 1, total: 1, bytesPerSecond: 0 },
      error: null
    });

    try {
      if (Notification.isSupported()) {
        const n = new Notification({
          title: 'Smart Tracking Update Ready',
          body: `Version ${nextVer} has finished downloading. Restart the application to install.`
        });
        n.on('click', () => {
          const win = deps.getMainWindow?.();
          if (win && !win.isDestroyed()) {
            if (win.isMinimized()) win.restore();
            win.show();
            win.focus();
          }
        });
        n.show();
      }
    } catch {}
  });

  autoUpdater.on('error', (err) => {
    const formatted = formatUpdaterError(err);
    deps.logStartup('AutoUpdater', `AutoUpdater error: ${formatted}`, updateState.manual ? 'ERROR' : 'WARN');
    if (updateState.manual || updateState.status === 'downloading' || updateState.status === 'downloaded') {
      setUpdateState({
        status: 'error',
        message: 'Update failed',
        error: formatted
      });
    } else {
      setUpdateState({
        status: 'idle',
        message: '',
        error: null
      });
    }
  });

  ipcMain.handle('app:get-version', () => app.getVersion());
  ipcMain.handle('updater:get-status', () => getUpdateState());
  ipcMain.handle('updater:check', () => checkForUpdates({ manual: true }));
  ipcMain.handle('updater:install', () => installUpdateAndRestart());
}

function scheduleStartupUpdateCheck(delayMs = 4000) {
  if (!app.isPackaged && !hasUpdateConfig()) {
    deps.logStartup('AutoUpdater', 'Development mode detected without dev-app-update.yml; skipping automatic startup update check.');
    return;
  }

  setTimeout(() => {
    checkForUpdates({ manual: false }).catch(() => {});
  }, delayMs);

  if (periodicTimer) clearInterval(periodicTimer);
  // Periodic background check every 4 hours
  periodicTimer = setInterval(() => {
    checkForUpdates({ manual: false }).catch(() => {});
  }, 4 * 60 * 60 * 1000);
}

function stopAutoUpdaterTimers() {
  if (periodicTimer) {
    clearInterval(periodicTimer);
    periodicTimer = null;
  }
}

module.exports = {
  initAutoUpdater,
  getUpdateState,
  checkForUpdates,
  installUpdateAndRestart,
  scheduleStartupUpdateCheck,
  stopAutoUpdaterTimers
};
