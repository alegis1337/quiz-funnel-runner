const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const path = require('path');
const { spawn, exec } = require('child_process');
const fs = require('fs');
const os = require('os');

const isDev = process.env.NODE_ENV === 'development';
// Store results in project directory, not AppData
const RESULTS_DIR = path.join(__dirname, '..', 'results');

let mainWindow;
let pythonProcess = null;
let stopRequested = false;
let apiKey = '';     // API key, stored in memory, passed to Python
let apiUrl = 'https://polza.ai/api/v1/chat/completions';   // Default API URL
let apiModel = 'deepseek/deepseek-chat-v3-0324';           // Default model

// ─── WINDOW ───────────────────────────────────────────────────────────────────

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: 'Quiz Funnel Runner',
    backgroundColor: '#f0f7ff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    frame: true,
    show: false,
  });

  const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
  mainWindow.loadFile(indexPath);

  // Remove default menu bar (File, Edit, View, etc.)
  Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    // Check DeepSeek status on startup
    setTimeout(() => checkApiStatus(), 1500);
  });

  mainWindow.on('closed', () => {
    if (pythonProcess) pythonProcess.kill();
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

// ─── API STATUS ──────────────────────────────────────────────────────────────

async function checkApiStatus() {
  const status = { hasKey: !!apiKey, valid: false, apiUrl, apiModel };

  if (!apiKey) {
    if (mainWindow) mainWindow.webContents.send('api-status', status);
    return status;
  }

  try {
    // Parse the configured apiUrl to extract hostname and path
    const url = new URL(apiUrl);
    const isHttps = url.protocol === 'https:';
    const httpModule = require(isHttps ? 'https' : 'http');

    const postData = JSON.stringify({
      model: apiModel,
      messages: [{ role: 'user', content: 'ping' }],
      max_tokens: 5,
    });

    await new Promise((resolve) => {
      const req = httpModule.request({
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'Content-Length': Buffer.byteLength(postData),
        },
        timeout: 15000,
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          status.valid = res.statusCode === 200;
          resolve();
        });
      });
      req.on('error', () => resolve());
      req.on('timeout', () => { req.destroy(); resolve(); });
      req.write(postData);
      req.end();
    });
  } catch(e) {
    // API check failed
  }

  if (mainWindow) mainWindow.webContents.send('api-status', status);
  return status;
}

ipcMain.handle('check-api', async () => {
  return await checkApiStatus();
});

ipcMain.handle('set-api-key', async (event, key) => {
  apiKey = (key || '').trim();
  return await checkApiStatus();
});

ipcMain.handle('set-api-config', async (event, config) => {
  if (config.apiKey !== undefined) apiKey = (config.apiKey || '').trim();
  if (config.apiUrl !== undefined) apiUrl = (config.apiUrl || '').trim();
  if (config.apiModel !== undefined) apiModel = (config.apiModel || '').trim();
  return await checkApiStatus();
});

ipcMain.handle('get-api-config', async () => ({
  apiUrl,
  apiModel,
}));

// ─── PYTHON RUNNER ────────────────────────────────────────────────────────────

function findPython() {
  const candidates = ['python', 'python3', 'py'];
  for (const cmd of candidates) {
    try {
      const result = require('child_process').spawnSync(cmd, ['--version'], { timeout: 3000 });
      if (result.status === 0) return cmd;
    } catch(e) {}
  }
  return null;
}

ipcMain.handle('start-scan', async (event, config) => {
  if (pythonProcess) {
    return { success: false, error: 'Scan already running' };
  }

  stopRequested = false;
  const python = findPython();

  if (!python) {
    return { success: false, error: 'Python not found. Please install Python 3.8+' };
  }

  // Ensure results dir
  const resultsDir = config.resultsDir || RESULTS_DIR;
  fs.mkdirSync(resultsDir, { recursive: true });

  const runnerPath = path.join(__dirname, '..', 'runner', 'runner.py');
  // Inject API config into runner config
  const runConfig = { ...config, resultsDir, apiKey: apiKey || '', apiUrl, apiModel };
  const configStr = JSON.stringify(runConfig);

  sendLog('info', `[SYS] Python: ${python}`);
  sendLog('info', `[SYS] Runner: ${runnerPath}`);
  sendLog('info', `[SYS] Results: ${resultsDir}`);
  sendLog('info', `[SYS] Funnels: ${(config.funnels || []).length}`);
  const _apiHost = apiUrl ? new URL(apiUrl).hostname : 'none';
  sendLog('info', `[SYS] AI: ${apiKey ? `${_apiHost} / ${apiModel}` : 'Heuristic (no API key)'}`);
  if (config.defaults) {
    sendLog('info', `[SYS] Persona: ${config.defaults.name || 'John'}, age=${config.defaults.age || '28'}, birth=${config.defaults.birthDate || '-'}, email=${config.defaults.email || '-'}`);
  }

  return new Promise((resolve) => {
    try {
      pythonProcess = spawn(python, [runnerPath, configStr], {
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8',
          PYTHONUNBUFFERED: '1',
        },
        cwd: path.join(__dirname, '..'),
      });

      sendLog('info', `[SYS] Process started (PID: ${pythonProcess.pid})`);

      let buffer = '';

      pythonProcess.stdout.on('data', (data) => {
        buffer += data.toString('utf8');
        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          try {
            const msg = JSON.parse(trimmed);
            if (msg.type === 'log') {
              sendLog(msg.level || 'info', msg.message);
            } else if (msg.type === 'screenshot') {
              if (mainWindow) {
                mainWindow.webContents.send('new-screenshot', {
                  step: msg.step,
                  type: msg.screen_type,
                  funnelId: msg.funnel_id,
                  path: msg.path,
                  base64: msg.data || msg.base64,  // runner sends 'data', support both
                });
              }
            }
          } catch(e) {
            // Raw line - not JSON
            if (trimmed.length > 0) {
              sendLog('info', trimmed);
            }
          }
        }
      });

      pythonProcess.stderr.on('data', (data) => {
        const text = data.toString('utf8').trim();
        if (text) {
          // Filter out non-critical warnings
          if (text.includes('DeprecationWarning') || text.includes('UserWarning')) {
            sendLog('debug', `[PY] ${text}`);
          } else {
            sendLog('error', `[PY ERR] ${text}`);
          }
        }
      });

      pythonProcess.on('close', (code) => {
        pythonProcess = null;
        if (stopRequested) {
          sendLog('warn', '[SYS] Scan stopped by user');
        } else if (code === 0) {
          sendLog('success', '[SYS] Scan completed successfully!');
        } else {
          sendLog('error', `[SYS] Process exited with code ${code}`);
        }
        if (mainWindow) mainWindow.webContents.send('scan-finished', { code, stopped: stopRequested });
      });

      pythonProcess.on('error', (err) => {
        pythonProcess = null;
        sendLog('error', `[SYS] Failed to start: ${err.message}`);
        if (mainWindow) mainWindow.webContents.send('scan-finished', { code: -1, error: err.message });
      });

      resolve({ success: true, pid: pythonProcess.pid });
    } catch(e) {
      resolve({ success: false, error: e.message });
    }
  });
});

ipcMain.handle('stop-scan', async () => {
  stopRequested = true;
  if (pythonProcess) {
    if (process.platform === 'win32') {
      // Windows: SIGTERM/SIGKILL not supported, use taskkill
      try {
        exec(`taskkill /pid ${pythonProcess.pid} /T /F`, () => {});
      } catch(e) {}
    } else {
      pythonProcess.kill('SIGTERM');
      setTimeout(() => { if (pythonProcess) pythonProcess.kill('SIGKILL'); }, 3000);
    }
    sendLog('warn', '[SYS] Stopping scan...');
    return { success: true };
  }
  return { success: false, error: 'No scan running' };
});

// ─── RESULTS ──────────────────────────────────────────────────────────────────

ipcMain.handle('get-results', async (event, resultsDir) => {
  const dir = resultsDir || RESULTS_DIR;
  try {
    if (!fs.existsSync(dir)) return { funnels: [], classified: {} };

    const funnels = [];
    const entries = fs.readdirSync(dir);

    for (const entry of entries) {
      if (entry === '_classified') continue;
      const funnelPath = path.join(dir, entry);
      if (!fs.statSync(funnelPath).isDirectory()) continue;

      const files = fs.readdirSync(funnelPath)
        .filter(f => f.endsWith('.png'))
        .sort();

      const screenshots = files.map(f => {
        const match = f.match(/^(\d+)_(.+)\.png$/);
        const imgData = fs.readFileSync(path.join(funnelPath, f));
        return {
          filename: f,
          step: match ? parseInt(match[1]) : 0,
          type: match ? match[2] : 'other',
          path: path.join(funnelPath, f),
          base64: imgData.toString('base64'),
        };
      });

      funnels.push({ id: entry, screenshots });
    }

    // Classified
    const classifiedDir = path.join(dir, '_classified');
    const classified = {};
    if (fs.existsSync(classifiedDir)) {
      for (const type of fs.readdirSync(classifiedDir)) {
        const typePath = path.join(classifiedDir, type);
        if (fs.statSync(typePath).isDirectory()) {
          classified[type] = fs.readdirSync(typePath)
            .filter(f => f.endsWith('.png'))
            .map(f => {
              const imgData = fs.readFileSync(path.join(typePath, f));
              return { filename: f, base64: imgData.toString('base64') };
            });
        }
      }
    }

    return { funnels, classified };
  } catch(e) {
    return { funnels: [], classified: {}, error: e.message };
  }
});

ipcMain.handle('open-results-folder', async (event, dir) => {
  shell.openPath(dir || RESULTS_DIR);
});

ipcMain.handle('clear-results', async (event, dir) => {
  const d = dir || RESULTS_DIR;
  try {
    if (fs.existsSync(d)) fs.rmSync(d, { recursive: true });
    fs.mkdirSync(d, { recursive: true });
    return { success: true };
  } catch(e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('open-external', async (event, url) => {
  if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
    shell.openExternal(url);
  }
});

ipcMain.handle('get-default-results-dir', async () => RESULTS_DIR);
ipcMain.handle('get-system-info', async () => ({
  platform: process.platform,
  arch: process.arch,
  node: process.version,
  electron: process.versions.electron,
}));

function sendLog(level, message) {
  if (mainWindow) {
    mainWindow.webContents.send('log', { level, message, time: new Date().toLocaleTimeString() });
  }
}
