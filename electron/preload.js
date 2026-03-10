const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Scan
  startScan: (config) => ipcRenderer.invoke('start-scan', config),
  stopScan: () => ipcRenderer.invoke('stop-scan'),

  // API (any OpenAI-compatible provider)
  checkApi: () => ipcRenderer.invoke('check-api'),
  setApiKey: (key) => ipcRenderer.invoke('set-api-key', key),
  setApiConfig: (config) => ipcRenderer.invoke('set-api-config', config),
  getApiConfig: () => ipcRenderer.invoke('get-api-config'),

  // Results
  getResults: (dir) => ipcRenderer.invoke('get-results', dir),
  openResultsFolder: (dir) => ipcRenderer.invoke('open-results-folder', dir),
  clearResults: (dir) => ipcRenderer.invoke('clear-results', dir),
  getDefaultResultsDir: () => ipcRenderer.invoke('get-default-results-dir'),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  getSystemInfo: () => ipcRenderer.invoke('get-system-info'),

  // Events
  onLog: (cb) => {
    ipcRenderer.on('log', (_, data) => cb(data));
    return () => ipcRenderer.removeAllListeners('log');
  },
  onScreenshot: (cb) => {
    ipcRenderer.on('new-screenshot', (_, data) => cb(data));
    return () => ipcRenderer.removeAllListeners('new-screenshot');
  },
  onScanFinished: (cb) => {
    ipcRenderer.on('scan-finished', (_, data) => cb(data));
    return () => ipcRenderer.removeAllListeners('scan-finished');
  },
  onApiStatus: (cb) => {
    ipcRenderer.on('api-status', (_, data) => cb(data));
    return () => ipcRenderer.removeAllListeners('api-status');
  },
});
