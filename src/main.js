const { app, BrowserWindow, ipcMain, Menu, Tray, screen, nativeImage, shell, clipboard } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const zlib = require('node:zlib');
const { spawn } = require('node:child_process');

const BRIDGE_HOST = '127.0.0.1';
const BRIDGE_PORT = 48765;
const WIN_WIDTH = 360;
const WIN_HEIGHT = 460;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let tray = null;
let bridgeServer = null;
let voiceProc = null;
let lastHookAt = 0;
const sseClients = new Set();
const activePollers = new Map();
const recentHookActivity = [];

const agSession = {
  lsAddress: process.env.ANTIGRAVITY_LS_ADDRESS || '',
  csrfToken: process.env.ANTIGRAVITY_CSRF_TOKEN || '',
  projectId: process.env.ANTIGRAVITY_PROJECT_ID || '',
  conversationId: process.env.ANTIGRAVITY_CONVERSATION_ID || '',
  lastSeen: process.env.ANTIGRAVITY_LS_ADDRESS ? Date.now() : 0,
};

const defaultConfig = {
  skin: 'cloud-cli',
  x: null,
  y: null,
  alwaysOnTop: true,
  soundEnabled: true,
  notifications: [],
};

let config = { ...defaultConfig };

const petRuntime = {
  state: 'idle',
  subtitle: '',
  toolCategory: null,
  updatedAt: Date.now(),
};

function getConfigPath() {
  return path.join(app.getPath('userData'), 'pet-config.json');
}

function loadConfig() {
  try {
    const raw = fs.readFileSync(getConfigPath(), 'utf8');
    const parsed = JSON.parse(raw);
    config = {
      ...defaultConfig,
      ...parsed,
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications.slice(0, 50) : [],
    };
  } catch {
    config = { ...defaultConfig };
  }
}

function saveConfig() {
  try {
    const dir = path.dirname(getConfigPath());
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(getConfigPath(), JSON.stringify(config, null, 2), 'utf8');
  } catch {
    // Ignore disk write errors
  }
}

function truncate(str, maxLen = 90) {
  if (!str || typeof str !== 'string') return '';
  const clean = str.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen - 1) + '…';
}

function getUnreadCount() {
  return config.notifications.filter((n) => !n.read).length;
}

function getPublicSnapshot() {
  const apiConnected = Boolean(agSession.lsAddress && agSession.csrfToken);
  const hooksConnected = lastHookAt > 0;
  return {
    state: petRuntime.state,
    subtitle: petRuntime.subtitle,
    toolCategory: petRuntime.toolCategory,
    updatedAt: petRuntime.updatedAt,
    skin: config.skin,
    alwaysOnTop: config.alwaysOnTop,
    soundEnabled: config.soundEnabled,
    connected: apiConnected,
    apiConnected,
    hooksConnected,
    projectId: agSession.projectId || '',
    unreadCount: getUnreadCount(),
    notifications: config.notifications,
  };
}

function broadcastEvent(type, extra = {}) {
  const payload = {
    type,
    snapshot: getPublicSnapshot(),
    ...extra,
  };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('pet:event', payload);
  }
  const line = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(line);
    } catch {
      sseClients.delete(res);
    }
  }
}

function addNotification({ title, body, type = 'info', conversationId = '' }) {
  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: truncate(title, 60),
    body: truncate(body, 140),
    type,
    conversationId,
    timestamp: new Date().toISOString(),
    read: false,
  };
  config.notifications.unshift(item);
  if (config.notifications.length > 50) {
    config.notifications = config.notifications.slice(0, 50);
  }
  saveConfig();
  return item;
}

function setPetState(state, subtitle = '', toolCategory = null) {
  petRuntime.state = state;
  petRuntime.subtitle = truncate(subtitle, 64);
  petRuntime.toolCategory = toolCategory;
  petRuntime.updatedAt = Date.now();
}

function categorizeTool(toolName = '') {
  const lower = String(toolName).toLowerCase();
  if (lower.includes('command') || lower.includes('terminal') || lower.includes('task')) {
    return { category: 'terminal', label: 'Запускаю команду…' };
  }
  if (lower.includes('edit') || lower.includes('write') || lower.includes('replace')) {
    return { category: 'code', label: 'Пишу код…' };
  }
  if (lower.includes('read') || lower.includes('grep') || lower.includes('find') || lower.includes('search')) {
    return { category: 'search', label: 'Изучаю данные…' };
  }
  if (lower.includes('browser') || lower.includes('subagent') || lower.includes('swarm')) {
    return { category: 'agent', label: 'Работаю с агентами…' };
  }
  return { category: 'code', label: toolName ? `Инструмент: ${toolName}` : 'Выполняю задачу…' };
}

function recordHookActivity(title, runState = 'RUN_STATE_IDLE') {
  const cleanTitle = truncate(title, 64);
  if (!cleanTitle) return;
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: cleanTitle,
    runState,
    updateTime: new Date().toISOString(),
  };
  if (recentHookActivity[0] && recentHookActivity[0].title === cleanTitle) {
    recentHookActivity[0] = entry;
    return;
  }
  recentHookActivity.unshift(entry);
  if (recentHookActivity.length > 10) {
    recentHookActivity.length = 10;
  }
}

function handleHookPayload(payload) {
  if (!payload || typeof payload !== 'object') return;
  lastHookAt = Date.now();

  if (payload.env && typeof payload.env === 'object') {
    if (payload.env.lsAddress) agSession.lsAddress = payload.env.lsAddress;
    if (payload.env.csrfToken) agSession.csrfToken = payload.env.csrfToken;
    if (payload.env.projectId) agSession.projectId = payload.env.projectId;
    if (payload.env.conversationId) agSession.conversationId = payload.env.conversationId;
    agSession.lastSeen = Date.now();
  }

  const eventName = payload.hookEventName || '';
  const lastInput = truncate(payload.lastUserInput || '', 90);
  let newNotification = null;

  switch (eventName) {
    case 'SessionStart': {
      setPetState('greet', 'Новая сессия Antigravity');
      break;
    }
    case 'PreInvocation': {
      setPetState('thinking', lastInput ? `Думаю: ${lastInput}` : 'Думаю над задачей…');
      if (lastInput) recordHookActivity(lastInput, 'RUN_STATE_RUNNING');
      break;
    }
    case 'PostToolUse': {
      const toolName = payload.toolCall?.name || 'tool';
      if (payload.error) {
        setPetState('error', `Ошибка: ${toolName}`);
        newNotification = addNotification({
          title: `Ошибка: ${toolName}`,
          body: String(payload.error),
          type: 'error',
          conversationId: payload.conversationId || '',
        });
      } else {
        const { category, label } = categorizeTool(toolName);
        setPetState('working', label, category);
      }
      break;
    }
    case 'PostInvocation': {
      setPetState('thinking', 'Анализирую результат…');
      break;
    }
    case 'Stop': {
      const reason = payload.terminationReason || 'NO_TOOL_CALL';
      if (reason === 'ERROR' || payload.error) {
        setPetState('error', payload.error || 'Остановлено с ошибкой');
        if (lastInput) recordHookActivity(lastInput, 'RUN_STATE_IDLE');
        newNotification = addNotification({
          title: 'Задача завершилась ошибкой',
          body: payload.error || lastInput || 'Выполнение прервано',
          type: 'error',
          conversationId: payload.conversationId || '',
        });
      } else if (reason === 'USER_CANCELED') {
        setPetState('idle', 'Остановлено пользователем');
        if (lastInput) recordHookActivity(lastInput, 'RUN_STATE_IDLE');
      } else {
        setPetState('celebrate', 'Задача выполнена!');
        if (lastInput) recordHookActivity(lastInput, 'RUN_STATE_IDLE');
        const wsName = Array.isArray(payload.workspacePaths) && payload.workspacePaths[0]
          ? path.basename(payload.workspacePaths[0])
          : '';
        newNotification = addNotification({
          title: 'Задача выполнена',
          body: lastInput || (wsName ? `Проект: ${wsName}` : 'Агент завершил работу'),
          type: 'success',
          conversationId: payload.conversationId || '',
        });
      }
      break;
    }
    default: {
      if (eventName) {
        setPetState('working', eventName);
      }
      break;
    }
  }

  broadcastEvent('hook', { eventName, notification: newNotification });
}

function startBridgeServer() {
  bridgeServer = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && urlPath === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method === 'GET' && urlPath === '/api/state') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(getPublicSnapshot()));
      return;
    }

    if (req.method === 'GET' && urlPath === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(`data: ${JSON.stringify({ type: 'init', snapshot: getPublicSnapshot() })}\n\n`);
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/hook') {
      let body = '';
      let tooBig = false;
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 1024 * 1024) {
          tooBig = true;
          res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'Payload too large' }));
          req.destroy();
        }
      });
      req.on('end', () => {
        if (tooBig) return;
        try {
          const parsed = body ? JSON.parse(body) : {};
          handleHookPayload(parsed);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  bridgeServer.on('error', (err) => {
    console.error('Bridge server error:', err.message);
  });

  bridgeServer.listen(BRIDGE_PORT, BRIDGE_HOST);
}

function callConversationService(method, payload) {
  return new Promise((resolve, reject) => {
    if (!agSession.lsAddress || !agSession.csrfToken) {
      reject(new Error('Antigravity ещё не подключен — отправьте сообщение в Antigravity, чтобы активировать хуки.'));
      return;
    }
    const [host, portStr] = agSession.lsAddress.split(':');
    const port = Number(portStr) || 80;
    const data = JSON.stringify(payload || {});
    const req = http.request(
      {
        hostname: host || 'localhost',
        port,
        path: `/product.v1.ConversationService/${method}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
          'Connect-Protocol-Version': '1',
          'x-antigravity-csrf-token': agSession.csrfToken,
        },
        timeout: 8000,
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => {
          raw += c;
        });
        res.on('end', () => {
          if (res.statusCode >= 400) {
            reject(new Error(`HTTP ${res.statusCode}: ${raw.slice(0, 200)}`));
            return;
          }
          try {
            resolve(raw ? JSON.parse(raw) : {});
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Timeout calling Antigravity Language Server'));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function startConversationPoller(conversationId, promptText) {
  if (!conversationId || activePollers.has(conversationId)) return;
  let attempts = 0;
  const maxAttempts = 200; // ~10 minutes at 3s
  const timer = setInterval(async () => {
    attempts += 1;
    if (attempts > maxAttempts) {
      clearInterval(timer);
      activePollers.delete(conversationId);
      return;
    }
    try {
      const conv = await callConversationService('GetConversation', { conversationId });
      const runState = conv?.state?.runState || '';
      if (runState === 'RUN_STATE_RUNNING') {
        setPetState('working', conv?.state?.summary || 'Выполняю запрос…', 'agent');
        broadcastEvent('state');
      } else if (runState === 'RUN_STATE_IDLE' && attempts >= 1) {
        clearInterval(timer);
        activePollers.delete(conversationId);
        setPetState('celebrate', 'Ответ готов!');
        const notif = addNotification({
          title: 'Чат завершил ответ',
          body: conv?.state?.summary || promptText || 'Готово',
          type: 'success',
          conversationId,
        });
        broadcastEvent('hook', { eventName: 'ConversationIdle', notification: notif });
      }
    } catch {
      clearInterval(timer);
      activePollers.delete(conversationId);
    }
  }, 3000);
  activePollers.set(conversationId, timer);
}

function getDefaultWindowPos() {
  const { workArea } = screen.getPrimaryDisplay();
  return {
    x: workArea.x + workArea.width - WIN_WIDTH - 24,
    y: workArea.y + workArea.height - WIN_HEIGHT - 16,
  };
}

function clampWindowPosition(x, y) {
  if (typeof x !== 'number' || typeof y !== 'number' || Number.isNaN(x) || Number.isNaN(y)) {
    return getDefaultWindowPos();
  }
  const displays = screen.getAllDisplays();
  const visible = displays.some((d) => {
    const wa = d.workArea;
    return (
      x + WIN_WIDTH > wa.x + 40 &&
      x < wa.x + wa.width - 40 &&
      y + WIN_HEIGHT > wa.y + 40 &&
      y < wa.y + wa.height - 40
    );
  });
  return visible ? { x: Math.round(x), y: Math.round(y) } : getDefaultWindowPos();
}

function createWindow() {
  const pos = clampWindowPosition(config.x, config.y);
  config.x = pos.x;
  config.y = pos.y;

  mainWindow = new BrowserWindow({
    width: WIN_WIDTH,
    height: WIN_HEIGHT,
    x: pos.x,
    y: pos.y,
    title: '',
    transparent: true,
    frame: false,
    thickFrame: false,
    hasShadow: false,
    roundedCorners: false,
    autoHideMenuBar: true,
    resizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: config.alwaysOnTop,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.removeMenu();
  mainWindow.setMenuBarVisibility(false);

  if (config.alwaysOnTop) {
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
  }
  mainWindow.setIgnoreMouseEvents(true, { forward: true });
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Pure JS 32x32 PNG generator for the Windows System Tray icon (blue cloud >_ mascot)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createCloudTrayIcon() {
  const size = 32;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const circles = [
    [16, 10, 7.5],
    [10, 14, 6],
    [22, 14, 6],
    [12, 19, 6.2],
    [20, 19, 6.2],
    [16, 25, 5.5],
  ];

  const insideCloud = (x, y) => circles.some(([cx, cy, r]) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r);

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x += 1) {
      const px = rowStart + 1 + x * 4;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      if (insideCloud(x + 0.5, y + 0.5)) {
        const t = y / size;
        r = Math.round(90 - t * 42);
        g = Math.round(162 - t * 60);
        b = 255;
        a = 255;

        // Visor rectangle
        if (x >= 10 && x <= 23 && y >= 11 && y <= 19) {
          r = 18;
          g = 24;
          b = 54;
          // Cyan '>' and '_'
          const isArrow =
            (x === 13 && (y === 13 || y === 17)) ||
            (x === 14 && (y === 14 || y === 16)) ||
            (x === 15 && y === 15);
          const isUnderscore = y === 17 && x >= 18 && x <= 21;
          if (isArrow || isUnderscore) {
            r = 123;
            g = 233;
            b = 255;
          }
        }
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(raw);
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  return nativeImage.createFromBuffer(png);
}

function buildContextMenu() {
  return Menu.buildFromTemplate([
    {
      label: mainWindow && mainWindow.isVisible() ? 'Скрыть питомца' : 'Показать питомца',
      click: () => {
        if (!mainWindow) return;
        if (mainWindow.isVisible()) {
          mainWindow.hide();
        } else {
          mainWindow.show();
        }
        refreshTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: 'Скин: Cloud CLI >_',
      type: 'radio',
      checked: config.skin === 'cloud-cli',
      click: () => {
        config.skin = 'cloud-cli';
        saveConfig();
        broadcastEvent('config');
        refreshTrayMenu();
      },
    },
    {
      label: 'Скин: Antigravity Zero-G',
      type: 'radio',
      checked: config.skin === 'antigravity',
      click: () => {
        config.skin = 'antigravity';
        saveConfig();
        broadcastEvent('config');
        refreshTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: 'Поверх всех окон',
      type: 'checkbox',
      checked: config.alwaysOnTop,
      click: (item) => {
        config.alwaysOnTop = item.checked;
        saveConfig();
        if (mainWindow) {
          mainWindow.setAlwaysOnTop(config.alwaysOnTop, config.alwaysOnTop ? 'screen-saver' : 'normal');
        }
        broadcastEvent('config');
      },
    },
    {
      label: 'Звуки питомца',
      type: 'checkbox',
      checked: config.soundEnabled,
      click: (item) => {
        config.soundEnabled = item.checked;
        saveConfig();
        broadcastEvent('config');
      },
    },
    {
      label: 'Тест реакций',
      submenu: [
        {
          label: 'Думает (Thinking)',
          click: () => {
            setPetState('thinking', 'Анализирую код…');
            broadcastEvent('test');
          },
        },
        {
          label: 'Работает (Working)',
          click: () => {
            setPetState('working', 'Редактирую файлы…', 'code');
            broadcastEvent('test');
          },
        },
        {
          label: 'Радость + уведомление (Celebrate)',
          click: () => {
            setPetState('celebrate', 'Задача выполнена!');
            const notif = addNotification({
              title: 'Тестовое уведомление',
              body: 'Питомец готов к работе с Antigravity!',
              type: 'success',
            });
            broadcastEvent('hook', { eventName: 'Stop', notification: notif });
          },
        },
        {
          label: 'Ошибка (Error)',
          click: () => {
            setPetState('error', 'Тестовая ошибка');
            const notif = addNotification({
              title: 'Тест ошибки',
              body: 'Проверка красного индикатора и уведомления',
              type: 'error',
            });
            broadcastEvent('hook', { eventName: 'PostToolUse', notification: notif });
          },
        },
        {
          label: 'Сон (Sleep)',
          click: () => {
            setPetState('sleeping', 'zZz…');
            broadcastEvent('test');
          },
        },
      ],
    },
    {
      label: 'Сбросить позицию',
      click: () => {
        const pos = getDefaultWindowPos();
        config.x = pos.x;
        config.y = pos.y;
        saveConfig();
        if (mainWindow) mainWindow.setPosition(pos.x, pos.y);
      },
    },
    { type: 'separator' },
    {
      label: 'Выход',
      click: () => app.quit(),
    },
  ]);
}

function refreshTrayMenu() {
  if (tray) {
    tray.setContextMenu(buildContextMenu());
  }
}

function setupTray() {
  const icon = createCloudTrayIcon();
  tray = new Tray(icon);
  tray.setToolTip('Antigravity Pet');
  refreshTrayMenu();
  tray.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      mainWindow.show();
    }
    refreshTrayMenu();
  });
}

function focusAntigravityWindow() {
  return new Promise((resolve) => {
    const ps = `
      $sig = '[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);';
      $u32 = Add-Type -MemberDefinition $sig -Name U32Focus -Namespace Win32 -PassThru;
      $p = Get-Process -Name Antigravity -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1;
      if ($p) { $u32::ShowWindow($p.MainWindowHandle, 9) | Out-Null; $u32::SetForegroundWindow($p.MainWindowHandle) | Out-Null }
      else { (New-Object -ComObject WScript.Shell).AppActivate('Antigravity') | Out-Null }
    `.replace(/\s+/g, ' ').trim();
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps],
      { windowsHide: true }
    );
    const done = setTimeout(() => resolve(), 1200);
    child.on('close', () => {
      clearTimeout(done);
      resolve();
    });
    child.on('error', () => {
      clearTimeout(done);
      resolve();
    });
  });
}

function registerIpc() {
  ipcMain.handle('win:set-ignore-mouse', (_evt, ignore) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.setIgnoreMouseEvents(Boolean(ignore), ignore ? { forward: true } : undefined);
  });

  ipcMain.handle('win:get-position', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return { x: 0, y: 0 };
    const [x, y] = mainWindow.getPosition();
    return { x, y };
  });

  ipcMain.on('win:set-position', (_evt, { x, y }) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (typeof x === 'number' && typeof y === 'number') {
      mainWindow.setPosition(Math.round(x), Math.round(y));
    }
  });

  ipcMain.handle('win:drag-end', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const [x, y] = mainWindow.getPosition();
    config.x = x;
    config.y = y;
    saveConfig();
  });

  ipcMain.handle('win:get-cursor-rel', () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { x: WIN_WIDTH / 2, y: WIN_HEIGHT / 2, w: WIN_WIDTH, h: WIN_HEIGHT };
    }
    const pt = screen.getCursorScreenPoint();
    const bounds = mainWindow.getBounds();
    return {
      x: pt.x - bounds.x,
      y: pt.y - bounds.y,
      w: bounds.width,
      h: bounds.height,
    };
  });

  ipcMain.handle('pet:get-state', () => getPublicSnapshot());

  ipcMain.handle('pet:update-config', (_evt, patch) => {
    if (!patch || typeof patch !== 'object') return getPublicSnapshot();
    if (patch.skin === 'cloud-cli' || patch.skin === 'antigravity') {
      config.skin = patch.skin;
    }
    if (typeof patch.alwaysOnTop === 'boolean') {
      config.alwaysOnTop = patch.alwaysOnTop;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setAlwaysOnTop(config.alwaysOnTop, config.alwaysOnTop ? 'screen-saver' : 'normal');
      }
    }
    if (typeof patch.soundEnabled === 'boolean') {
      config.soundEnabled = patch.soundEnabled;
    }
    saveConfig();
    refreshTrayMenu();
    broadcastEvent('config');
    return getPublicSnapshot();
  });

  ipcMain.handle('pet:mark-read', () => {
    config.notifications = config.notifications.map((n) => ({ ...n, read: true }));
    saveConfig();
    broadcastEvent('notifications');
    return getPublicSnapshot();
  });

  ipcMain.handle('pet:clear-notifications', () => {
    config.notifications = [];
    saveConfig();
    broadcastEvent('notifications');
    return getPublicSnapshot();
  });

  ipcMain.handle('pet:show-context-menu', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    buildContextMenu().popup({ window: mainWindow });
  });

  ipcMain.handle('ag:status', () => {
    const apiConnected = Boolean(agSession.lsAddress && agSession.csrfToken);
    return {
      connected: apiConnected,
      apiConnected,
      hooksConnected: lastHookAt > 0,
      projectId: agSession.projectId || '',
      lsAddress: agSession.lsAddress || '',
    };
  });

  ipcMain.handle('ag:list-conversations', async () => {
    const apiConnected = Boolean(agSession.lsAddress && agSession.csrfToken);
    if (!apiConnected) {
      return { ok: true, mode: 'hooks', items: recentHookActivity };
    }
    try {
      const payload = {
        pageSize: 8,
        includeArchived: false,
        ...(agSession.projectId ? { projectId: agSession.projectId } : {}),
      };
      const data = await callConversationService('ListConversations', payload);
      const list = Array.isArray(data.conversations) ? data.conversations : [];
      const items = list.map((c) => ({
        id: c.id,
        title: c.annotations?.title || c.state?.summary || 'Без названия',
        runState: c.state?.runState || 'RUN_STATE_IDLE',
        updateTime: c.state?.updateTime || '',
      }));
      return { ok: true, mode: 'api', items };
    } catch (err) {
      return { ok: false, mode: 'api', items: recentHookActivity, error: err.message };
    }
  });

  ipcMain.handle('ag:create-conversation', async (_evt, { text, model }) => {
    const cleanText = String(text || '').trim();
    if (!cleanText) {
      return { ok: false, error: 'Введите текст запроса.' };
    }

    const apiConnected = Boolean(agSession.lsAddress && agSession.csrfToken);
    if (apiConnected) {
      try {
        const payload = {
          model: model || 'flash',
          prompt: [{ text: cleanText }],
          ...(agSession.projectId ? { projectId: agSession.projectId } : {}),
        };
        const data = await callConversationService('CreateConversation', payload);
        const conv = data.conversation || {};
        setPetState('thinking', `Отправлено: ${truncate(cleanText, 48)}`);
        broadcastEvent('state');
        if (conv.id) {
          startConversationPoller(conv.id, cleanText);
        }
        return {
          ok: true,
          mode: 'api',
          conversation: {
            id: conv.id || '',
            title: conv.annotations?.title || conv.state?.summary || truncate(cleanText, 40),
            runState: conv.state?.runState || 'RUN_STATE_RUNNING',
          },
        };
      } catch (err) {
        return { ok: false, mode: 'api', error: err.message };
      }
    }

    clipboard.writeText(cleanText);
    await focusAntigravityWindow();
    setPetState('greet', 'Скопировано! Нажмите Ctrl+V');
    broadcastEvent('state');
    return {
      ok: true,
      mode: 'clipboard',
      message: 'Скопировано и открыт Antigravity — нажмите Ctrl+V',
    };
  });

  ipcMain.handle('voice:start', () => {
    return new Promise((resolve) => {
      if (voiceProc) {
        try {
          voiceProc.kill();
        } catch {
          // ignore
        }
        voiceProc = null;
      }

      const scriptPath = path.join(__dirname, 'voice-stt.ps1');
      voiceProc = spawn(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
        { windowsHide: true }
      );

      let stdout = '';
      let stderr = '';
      voiceProc.stdout.on('data', (chunk) => {
        stdout += chunk.toString('utf8');
      });
      voiceProc.stderr.on('data', (chunk) => {
        stderr += chunk.toString('utf8');
      });
      voiceProc.on('close', () => {
        voiceProc = null;
        try {
          const line = stdout.trim().split(/\r?\n/).filter(Boolean).pop() || '{}';
          resolve(JSON.parse(line));
        } catch {
          resolve({
            ok: false,
            unavailable: true,
            error: stderr.trim() || 'Распознавание речи недоступно в этой системе.',
          });
        }
      });
      voiceProc.on('error', (err) => {
        voiceProc = null;
        resolve({ ok: false, unavailable: true, error: err.message });
      });
    });
  });

  ipcMain.handle('voice:stop', () => {
    if (voiceProc) {
      try {
        voiceProc.kill();
      } catch {
        // ignore
      }
      voiceProc = null;
    }
    return { stopped: true };
  });

  ipcMain.handle('app:open-external', (_evt, url) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  loadConfig();
  Menu.setApplicationMenu(null);
  registerIpc();
  startBridgeServer();
  createWindow();
  setupTray();
});

app.on('before-quit', () => {
  for (const timer of activePollers.values()) {
    clearInterval(timer);
  }
  activePollers.clear();
  if (voiceProc) {
    try {
      voiceProc.kill();
    } catch {
      // ignore
    }
  }
  if (bridgeServer) {
    bridgeServer.close();
  }
});
