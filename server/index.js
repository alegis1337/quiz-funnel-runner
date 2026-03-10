const path = require('path');
const fs = require('fs');
const http = require('http');
const { execSync } = require('child_process');

// Автоустановка зависимостей если нужно
const serverDir = __dirname;
const serverModules = path.join(serverDir, 'node_modules');

if (!fs.existsSync(serverModules) || !fs.existsSync(path.join(serverModules, 'express'))) {
  console.log('📦 Устанавливаю зависимости сервера...');
  execSync('npm install', { cwd: serverDir, stdio: 'inherit' });
  console.log('✅ Зависимости установлены!');
}

const express = require(path.join(serverModules, 'express'));
const { WebSocketServer } = require(path.join(serverModules, 'ws'));
const cors = require(path.join(serverModules, 'cors'));

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

// Отдаём UI
const distPath = path.join(__dirname, '..', 'dist');

if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  console.log('✅ UI найден:', distPath);
} else {
  console.log('⚠️ dist не найден, нужна сборка');
}

// Папка для скриншотов
const resultsPath = path.join(__dirname, '..', 'results');
if (!fs.existsSync(resultsPath)) fs.mkdirSync(resultsPath, { recursive: true });

app.use('/screenshots', express.static(resultsPath));

const funnels = [
  { id: 'fitme', name: 'FitMe Expert', url: 'https://quiz.fitme.expert/intro-111' },
  { id: 'madmuscles', name: 'Mad Muscles', url: 'https://madmuscles.com/funnel/default-uni-soft-new/step-one' },
  { id: 'dancebit', name: 'Dance Bit', url: 'https://dance-bit.com/welcomeBellyRef' },
];

let activeScan = null;
let scanClients = new Set();

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  scanClients.add(ws);
  console.log('🔌 Клиент подключён');
  ws.on('close', () => scanClients.delete(ws));
});

function broadcast(data) {
  const msg = JSON.stringify(data);
  scanClients.forEach(ws => {
    if (ws.readyState === 1) ws.send(msg);
  });
}

function log(message, type = 'info') {
  console.log(`[${type.toUpperCase()}] ${message}`);
  // level используется UI, logType — для совместимости
  broadcast({ type: 'log', message, level: type, logType: type });
}

// UI вызывает /api/run — основной маршрут
app.post('/api/run', (req, res) => {
  if (activeScan) {
    return res.json({ ok: false, error: 'Сканирование уже запущено' });
  }

  const body = req.body || {};
  const customFunnels = body.funnels && body.funnels.length > 0 ? body.funnels : null;
  const customConfig = body.config || null;

  res.json({ ok: true, message: 'Сканирование запущено' });
  runScan(customFunnels, customConfig);
});

// Алиас /api/scan
app.post('/api/scan', (req, res) => {
  if (activeScan) {
    return res.json({ ok: false, error: 'Сканирование уже запущено' });
  }
  res.json({ ok: true, message: 'Сканирование запущено' });
  runScan();
});

// Остановка
app.post('/api/stop', (req, res) => {
  activeScan = false;
  broadcast({ type: 'run_stopped' });
  res.json({ ok: true });
});

app.get('/api/results', (req, res) => {
  const results = [];
  if (!fs.existsSync(resultsPath)) return res.json([]);

  const funnelDirs = fs.readdirSync(resultsPath).filter(f => !f.startsWith('_'));

  for (const funnelDir of funnelDirs) {
    const funnelPath = path.join(resultsPath, funnelDir);
    if (!fs.statSync(funnelPath).isDirectory()) continue;

    const files = fs.readdirSync(funnelPath).filter(f => f.endsWith('.png'));
    for (const file of files) {
      const nameParts = file.replace('.png', '').split('_');
      const step = nameParts[0];
      const screenType = nameParts.slice(1).join('_') || 'other';

      results.push({
        funnel: funnelDir,
        file,
        url: `/screenshots/${funnelDir}/${file}`,
        step: parseInt(step) || 0,
        type: screenType,
      });
    }
  }

  results.sort((a, b) => a.step - b.step);
  res.json(results);
});

app.get('/api/funnels', (req, res) => res.json(funnels));
app.get('/api/status', (req, res) => res.json({ ok: true, scanning: !!activeScan }));

app.get('*', (req, res) => {
  const indexPath = path.join(distPath, 'index.html');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.send(`
      <html><body style="font-family:sans-serif;padding:40px;background:#0f172a;color:white">
        <h1>⚠️ UI не найден</h1>
        <p>Сначала соберите UI. Откройте <b>новый CMD</b> в папке проекта и выполните:</p>
        <pre style="background:#1e293b;padding:20px;border-radius:8px;font-size:16px">npm install
node_modules\\.bin\\vite build</pre>
        <p>Затем перезапустите сервер: <code>node server/index.js</code></p>
        <p style="color:#94a3b8">Путь к dist: ${distPath}</p>
      </body></html>
    `);
  }
});

async function runScan(customFunnels, customConfig) {
  activeScan = true;

  const targetFunnels = customFunnels || funnels;
  const cfg = customConfig || {};

  broadcast({ type: 'run_started' });

  try {
    log('🚀 Загружаю Playwright...', 'info');

    // Ищем playwright в разных местах
    let playwright;
    const playwrightPaths = [
      path.join(__dirname, '..', 'node_modules', 'playwright'),
      path.join(serverModules, 'playwright'),
      'playwright'
    ];

    for (const p of playwrightPaths) {
      try {
        playwright = require(p);
        log(`✅ Playwright найден: ${p}`, 'success');
        break;
      } catch(e) {}
    }

    if (!playwright) {
      log('❌ Playwright не найден! Выполните: npx playwright install chromium', 'error');
      broadcast({ type: 'scan_complete', success: false });
      activeScan = null;
      return;
    }

    log('🌐 Запускаю браузер Chrome...', 'info');

    const browser = await playwright.chromium.launch({
      headless: false,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled']
    });

    log('✅ Браузер запущен!', 'success');

    const classifiedPath = path.join(resultsPath, '_classified');
    const screenTypes = ['question', 'info', 'input', 'email', 'paywall', 'other', 'chart', 'checkout'];
    for (const t of screenTypes) {
      fs.mkdirSync(path.join(classifiedPath, t), { recursive: true });
    }

    broadcast({ type: 'run_started', funnels: targetFunnels.length });

    for (const funnel of targetFunnels) {
      if (!activeScan) {
        log('⏹ Сканирование остановлено пользователем', 'warn');
        break;
      }
      await scanFunnel(browser, funnel, classifiedPath, cfg);
    }

    await browser.close();
    log('🎉 Сканирование завершено! Все воронки обработаны.', 'success');
    broadcast({ type: 'run_finished', success: true });

  } catch (err) {
    log(`❌ Ошибка: ${err.message}`, 'error');
    broadcast({ type: 'run_finished', success: false, error: err.message });
  }

  activeScan = null;
}

async function scanFunnel(browser, funnel, classifiedPath, cfg) {
  log(`\n📱 Начинаю воронку: ${funnel.name}`, 'funnel');
  broadcast({ type: 'funnel_start', funnelId: funnel.id, funnel: funnel.name, url: funnel.url });

  const funnelDir = funnel.url.replace(/https?:\/\//, '').replace(/[^a-z0-9]/gi, '-').substring(0, 50);
  const funnelPath = path.join(resultsPath, funnelDir);
  fs.mkdirSync(funnelPath, { recursive: true });

  const logFile = path.join(funnelPath, 'log.txt');
  const logStream = fs.createWriteStream(logFile, { flags: 'w' });
  const writeLog = (msg) => logStream.write(`${new Date().toISOString()} ${msg}\n`);

  writeLog(`=== Воронка: ${funnel.name} ===`);
  writeLog(`URL: ${funnel.url}`);

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'en-US',
  });

  const page = await context.newPage();
  let stepNum = 0;
  let lastUrl = '';
  let noProgressCount = 0;

  try {
    log(`  🔗 Открываю: ${funnel.url}`, 'info');
    await page.goto(funnel.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3000);
    await closePopups(page);

    for (let i = 0; i < 60; i++) {
      stepNum++;
      await page.waitForTimeout(1500);

      const currentUrl = page.url();
      const screenType = await classifyScreen(page);

      log(`  📸 Шаг ${stepNum}: тип = ${screenType} | ${currentUrl}`, 'step');
      writeLog(`Шаг ${stepNum}: ${screenType} | ${currentUrl}`);

      const filename = `${String(stepNum).padStart(2, '0')}_${screenType}.png`;
      const screenshotPath = path.join(funnelPath, filename);

      await page.screenshot({
        path: screenshotPath,
        fullPage: false,
        clip: { x: 0, y: 0, width: 390, height: 844 }
      });

      const classifiedDir = path.join(classifiedPath, screenType);
      if (fs.existsSync(classifiedDir)) {
        const classifiedFile = path.join(classifiedDir, `${funnelDir}_${filename}`);
        fs.copyFileSync(screenshotPath, classifiedFile);
      }

      broadcast({
        type: 'screenshot',
        funnel: funnel.name,
        funnelId: funnel.id || funnelDir,
        funnelName: funnel.name,
        step: stepNum,
        type_screen: screenType,
        filename,
        screenshotUrl: `/screenshots/${funnelDir}/${filename}`,
        url: `/screenshots/${funnelDir}/${filename}`,
      });

      log(`  💾 Скриншот: ${filename}`, 'success');

      if (screenType === 'paywall' || screenType === 'checkout') {
        log(`  💰 Достигнут пейволл! Воронка завершена.`, 'success');
        writeLog('СТОП: Достигнут пейволл');
        break;
      }

      const acted = await performAction(page, screenType);

      if (!acted) {
        noProgressCount++;
        log(`  ⚠️ Нет действия на шаге ${stepNum} (попытка ${noProgressCount})`, 'warn');
        if (noProgressCount >= 3) {
          log(`  🛑 Нет прогресса — завершаю воронку`, 'warn');
          break;
        }
        await page.evaluate(() => window.scrollBy(0, 300));
        await page.waitForTimeout(1000);
      } else {
        noProgressCount = 0;
      }

      await page.waitForTimeout(2000);
      await closePopups(page);
    }

  } catch (err) {
    log(`  ❌ Ошибка: ${err.message}`, 'error');
    writeLog(`ОШИБКА: ${err.message}`);
    try {
      const errPath = path.join(funnelPath, `${String(stepNum).padStart(2, '0')}_error.png`);
      await page.screenshot({ path: errPath });
    } catch(e) {}
  }

  logStream.end();
  await context.close();

  log(`  ✅ Воронка ${funnel.name} завершена (${stepNum} шагов)`, 'success');
  broadcast({ type: 'funnel_done', funnelId: funnel.id, funnel: funnel.name, steps: stepNum });
}

async function classifyScreen(page) {
  try {
    return await page.evaluate(() => {
      const text = (document.body.innerText || '').toLowerCase();
      const html = document.body.innerHTML.toLowerCase();

      // Paywall
      const hasMoney = /\$\d|\€\d|£\d|per month|per week|\/month|\/week|\/year/.test(text);
      const hasPaywallKw = ['subscribe', 'subscription', 'plan', 'trial', 'get my plan',
        'start my plan', 'buy now', 'purchase', 'payment', 'offer'].filter(k => text.includes(k)).length >= 2;
      if (hasMoney || hasPaywallKw) return 'paywall';

      // Checkout
      if (text.includes('checkout') || text.includes('credit card') || text.includes('card number') || text.includes('paypal')) return 'checkout';

      // Email
      if (document.querySelector('input[type="email"], input[name*="email" i], input[placeholder*="email" i]')) return 'email';

      // Input
      const textInputs = document.querySelectorAll('input[type="text"], input[type="number"], input[type="tel"]');
      if (textInputs.length > 0) return 'input';

      // Chart
      const hasChart = document.querySelector('canvas, [class*="chart"], [class*="graph"]');
      if (hasChart) return 'chart';

      // Question
      if (document.querySelector('input[type="radio"], input[type="checkbox"]')) return 'question';
      const optionEls = document.querySelectorAll('[class*="option"], [class*="answer"], [class*="choice"], [class*="variant"], [role="radio"]');
      if (optionEls.length >= 2) return 'question';

      // Info
      const btns = Array.from(document.querySelectorAll('button'));
      const hasContinueBtn = btns.some(b => /continue|next|далее|продолжить|start|get started|let.s go/i.test(b.innerText));
      if (hasContinueBtn) return 'info';

      return 'other';
    });
  } catch(e) {
    return 'other';
  }
}

async function performAction(page, screenType) {
  try {
    switch(screenType) {
      case 'question': return await handleQuestion(page);
      case 'input': return await handleInput(page);
      case 'email': return await handleEmail(page);
      default: return await handleContinue(page);
    }
  } catch(e) {
    log(`    ⚠️ Ошибка действия: ${e.message}`, 'warn');
    return false;
  }
}

async function handleQuestion(page) {
  // Radio inputs
  const radio = await page.$('input[type="radio"]');
  if (radio) {
    await radio.click();
    await page.waitForTimeout(600);
    await handleContinue(page);
    return true;
  }

  // Checkbox
  const checkbox = await page.$('input[type="checkbox"]');
  if (checkbox) {
    await checkbox.click();
    await page.waitForTimeout(600);
    await handleContinue(page);
    return true;
  }

  // Варианты ответа — кликаем первый
  const optionSelectors = [
    '[role="radio"]',
    '[class*="option"]',
    '[class*="answer"]',
    '[class*="choice"]',
    '[class*="variant"]',
    '[class*="item"]:not(header):not(nav)',
    'label',
  ];

  for (const sel of optionSelectors) {
    const els = await page.$$(sel);
    if (els.length > 0) {
      const el = els[0];
      const isVisible = await el.isVisible().catch(() => false);
      if (isVisible) {
        await el.click();
        await page.waitForTimeout(800);
        await handleContinue(page);
        return true;
      }
    }
  }

  return await handleContinue(page);
}

async function handleInput(page) {
  const defaults = {
    name: 'John',
    имя: 'John',
    weight: '70',
    вес: '70',
    height: '175',
    рост: '175',
    age: '28',
    возраст: '28',
    kg: '70',
    cm: '175',
    lbs: '154',
    pound: '154',
    foot: '5',
    feet: '5',
    inch: '9',
  };

  const inputs = await page.$$('input[type="text"], input[type="number"], input[type="tel"]');

  for (const input of inputs) {
    const isVisible = await input.isVisible().catch(() => false);
    if (!isVisible) continue;

    const placeholder = (await input.getAttribute('placeholder') || '').toLowerCase();
    const name = (await input.getAttribute('name') || '').toLowerCase();
    const id = (await input.getAttribute('id') || '').toLowerCase();
    const combined = `${placeholder} ${name} ${id}`;

    let value = '25';
    for (const [key, val] of Object.entries(defaults)) {
      if (combined.includes(key)) { value = val; break; }
    }

    await input.click({ clickCount: 3 });
    await input.fill(value);
    await page.waitForTimeout(300);
  }

  await page.waitForTimeout(500);
  return await handleContinue(page);
}

async function handleEmail(page) {
  const emailInput = await page.$('input[type="email"], input[name*="email" i], input[placeholder*="email" i]');
  if (emailInput) {
    await emailInput.click({ clickCount: 3 });
    await emailInput.fill('test@example.com');
    await page.waitForTimeout(500);
  }
  return await handleContinue(page);
}

async function handleContinue(page) {
  const keywords = ['continue', 'next', 'далее', 'продолжить', 'start', 'begin',
    'get started', "let's go", 'lets go', 'see my', 'get my', 'show my',
    'submit', 'done', 'finish', 'go', 'ok', 'yes', 'confirm', 'proceed'];

  // Сначала ищем кнопки с ключевыми словами
  const buttons = await page.$$('button, a[class*="btn"], a[class*="button"], [role="button"], [class*="cta"]');

  for (const btn of buttons) {
    try {
      const text = (await btn.innerText()).toLowerCase().trim();
      const isVisible = await btn.isVisible();
      if (isVisible && keywords.some(k => text.includes(k))) {
        await btn.scrollIntoViewIfNeeded();
        await btn.click();
        await page.waitForTimeout(1000);
        return true;
      }
    } catch(e) {}
  }

  // Ищем любую видимую кнопку
  for (const btn of buttons) {
    try {
      const isVisible = await btn.isVisible();
      const text = (await btn.innerText()).trim();
      if (isVisible && text.length > 0 && text.length < 50) {
        await btn.scrollIntoViewIfNeeded();
        await btn.click();
        await page.waitForTimeout(1000);
        return true;
      }
    } catch(e) {}
  }

  // Enter как последний вариант
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  return false;
}

async function closePopups(page) {
  const closeSelectors = [
    '[aria-label*="close" i]',
    '[aria-label*="dismiss" i]',
    '[class*="close-btn"]',
    '[class*="modal-close"]',
    '[class*="popup-close"]',
    '[class*="cookie"] button',
    '#cookie-accept',
    '.cookie-accept',
    '[class*="accept-btn"]',
    '[class*="agree"]',
    '[data-dismiss]',
  ];

  for (const sel of closeSelectors) {
    try {
      const els = await page.$$(sel);
      for (const el of els) {
        if (await el.isVisible()) {
          await el.click();
          await page.waitForTimeout(500);
        }
      }
    } catch(e) {}
  }

  // Принять cookies если есть текст Accept/Agree
  try {
    const buttons = await page.$$('button');
    for (const btn of buttons) {
      const text = (await btn.innerText().catch(() => '')).toLowerCase();
      if (/(accept|agree|got it|ok|allow|close|dismiss|decline)/i.test(text) && await btn.isVisible()) {
        const rect = await btn.boundingBox();
        // Только если кнопка небольшая (попап, не основной контент)
        if (rect && rect.height < 60) {
          await btn.click();
          await page.waitForTimeout(500);
          break;
        }
      }
    }
  } catch(e) {}

  try { await page.keyboard.press('Escape'); } catch(e) {}
}

server.listen(PORT, () => {
  console.log('\n╔══════════════════════════════════════════╗');
  console.log('║   Quiz Funnel Runner — Сервер запущен    ║');
  console.log('╠══════════════════════════════════════════╣');
  console.log(`║  🌐 Открой в браузере:                   ║`);
  console.log(`║     http://localhost:${PORT}               ║`);
  console.log('╠══════════════════════════════════════════╣');
  console.log('║  📱 Эмуляция iPhone 12 Pro               ║');
  console.log('║  📸 Реальные скриншоты с сайтов          ║');
  console.log('╚══════════════════════════════════════════╝\n');

  const { exec } = require('child_process');
  exec(`start http://localhost:${PORT}`);
});
