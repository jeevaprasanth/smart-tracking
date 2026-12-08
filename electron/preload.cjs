const { contextBridge, ipcRenderer } = require('electron');

let synchronousApiBase = 'http://127.0.0.1:8001/api';
try {
  synchronousApiBase = ipcRenderer.sendSync('get-api-base-sync');
} catch (e) {
  // Fallback
}

contextBridge.exposeInMainWorld('electronAPI', {
  isDesktop: true,
  platform: process.platform,
  apiBase: synchronousApiBase,

  // API Connection & Central Server Configuration
  getApiBase: () => ipcRenderer.invoke('get-api-base'),
  getServerConfig: () => ipcRenderer.invoke('server:get-config'),
  setServerConfig: (url) => ipcRenderer.invoke('server:set-config', url),
  getBackendStatus: () => ipcRenderer.invoke('app:get-backend-status'),
  retryBackend: () => ipcRenderer.invoke('app:retry-backend'),
  onBackendStatus: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('backend-status', handler);
    return () => ipcRenderer.removeListener('backend-status', handler);
  },

  // Native File & Folder Dialogs
  openFolderDialog: () => ipcRenderer.invoke('dialog:open-folder'),
  openExcelFilesDialog: () => ipcRenderer.invoke('dialog:open-excel-files'),

  // Desktop Notifications
  showNotification: (options) => ipcRenderer.invoke('desktop:notify', options),

  // Auto-Save and State Persistence
  saveState: (key, data) => ipcRenderer.invoke('state:save', { key, data }),
  loadState: (key) => ipcRenderer.invoke('state:load', key),

  // Recent Projects
  getRecentProjects: () => ipcRenderer.invoke('recent:get'),
  addRecentProject: (project) => ipcRenderer.invoke('recent:add', project),

  // Database Backup
  performBackup: () => ipcRenderer.invoke('backup:now'),
  openBackupFolder: () => ipcRenderer.invoke('backup:open-folder'),
  openAppDataFolder: () => ipcRenderer.invoke('appdata:open-folder'),

  // Export Features (Excel, CSV, PDF, PNG)
  saveExportFile: (options) => ipcRenderer.invoke('export:save-file', options),
  exportPdf: (options) => ipcRenderer.invoke('export:print-to-pdf', options),
  capturePagePng: () => ipcRenderer.invoke('export:capture-page'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),

  // Deep Linking
  getPendingDeepLink: () => ipcRenderer.invoke('app:get-pending-deep-link'),
  onOpenDeepLink: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('deep-link:open-project', handler);
    return () => ipcRenderer.removeListener('deep-link:open-project', handler);
  },

  // Window Controls
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),

  // Auto-Updater (GitHub Releases via electron-updater)
  getAppVersion: () => ipcRenderer.invoke('app:get-version'),
  getUpdateStatus: () => ipcRenderer.invoke('updater:get-status'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  onUpdateStatus: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('updater:status', handler);
    return () => ipcRenderer.removeListener('updater:status', handler);
  }
});
