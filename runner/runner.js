#!/usr/bin/env node
/**
 * Quiz Funnel Runner — Node.js Playwright Script
 * 
 * Install: npm install
 * Run:     node runner.js
 */

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

// ─── CONFIG ───────────────────────────────────────────────────────────────────
const CONFIG = {
  defaults: {
    name: 'John',
    email: 'test@example.com',
    height: '170',
    weight: '65',
    age: '30',
  },
  maxSteps: 50,
  delayMin: 800,
  delayMax: 1800,
  stopAtPaywall: true,
  resultsDir: path.join(__dirname, '..', 'results'),
};

const FUNNELS = [
  { url: 'https://quiz.fitme.expert/intro-111',                          name: 'fitme.expert' },
  { url: 'https://madmuscles.com/funnel/default-uni-soft-new/step-one', name: 'madmuscles.com' },
  { url: 'https://dance-bit.com/welcomeBellyRef',                       name: 'dance-bit.com' },
];

// iPhone 12 Pro
const IPHONE_VIEWPORT = { width: 390, height: 844 };
const IPHONE_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1';

// ─── HELPERS ─────────────────────────────────────────────────────────────────
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function randomDelay() {
  const { delayMin, delayMax } = CONFIG;
  return sleep(delayMin + Math.random() * (delayMax - delayMin));
}

function slugify(str) {
  return str.replace(/[^a-z0-9.-]/gi, '-').toLowerCase();
}

function makeDirs(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

// ─── CLASSIFY SCREEN ─────────────────────────────────────────────────────────
async function classifyScreen(page) {
  return await page.evaluate(() => {
    const text = document.body.innerText.toLowerCase();
    const html = document.body.innerHTML.toLowerCase();

    // paywall
    if (
      /\$\d+|\€\d+|per month|per year|subscribe|subscription|plan|pricing|buy now|get started|checkout/i.test(text) &&
      /price|plan|offer|trial/i.test(text)
    ) return 'paywall';

    // chart
    if (/canvas|svg|chart|graph|progress|forecast/i.test(html) && /weight|lose|gain/i.test(text))
      return 'chart';

    // checkout
    if (/card number|cvv|expiry|billing|stripe|paypal/i.test(text)) return 'checkout';

    // paywall_plan (plan selection without full checkout)
    if (/choose.*plan|select.*plan|monthly|annually|quarterly/i.test(text)) return 'paywall_plan';

    // email
    if (/type="email"|input.*email/i.test(html) || /your email|enter email|email address/i.test(text))
      return 'email';

    // input (form fields for personal data)
    if (/type="number"|type="text"/i.test(html) && /height|weight|age|name|pounds|kilograms/i.test(text))
      return 'input';

    // question (radio/checkbox options)
    if (
      /type="radio"|type="checkbox"|quiz|question|which|what|how|select/i.test(html) ||
      document.querySelectorAll('[class*="option"], [class*="answer"], [class*="choice"]').length > 1
    ) return 'question';

    // info (interstitial)
    if (/continue|next|далее|let's go|get started/i.test(text)) return 'info';

    return 'other';
  });
}

// ─── HANDLE POPUPS ────────────────────────────────────────────────────────────
async function closePopups(page) {
  const selectors = [
    '[class*="cookie"] button',
    '[class*="gdpr"] button',
    '[id*="cookie"] button',
    '[class*="consent"] button',
    '[class*="modal-close"]',
    '[class*="popup-close"]',
    '[aria-label="Close"]',
    '[aria-label="close"]',
    'button[class*="close"]',
    '.intercom-close-button',
    '#onetrust-accept-btn-handler',
    '.cc-btn.cc-dismiss',
  ];
  for (const sel of selectors) {
    try {
      const el = await page.$(sel);
      if (el) {
        await el.click();
        await sleep(300);
      }
    } catch {}
  }
}

// ─── BOT ACTIONS ─────────────────────────────────────────────────────────────
async function handleQuestion(page) {
  // Click first visible radio/button option
  const selectors = [
    '[type="radio"]',
    '[class*="option"]:first-child',
    '[class*="answer"]:first-child',
    '[class*="choice"]:first-child',
    '[class*="btn-option"]:first-child',
    'li[class*="item"]:first-child',
  ];
  for (const sel of selectors) {
    try {
      const el = await page.$(sel);
      if (el) { await el.click(); await sleep(200); return true; }
    } catch {}
  }
  return false;
}

async function handleInput(page) {
  const { name, height, weight, age } = CONFIG.defaults;
  const fields = await page.$$('input[type="text"], input[type="number"]');
  for (const field of fields) {
    try {
      const placeholder = (await field.getAttribute('placeholder') || '').toLowerCase();
      const label = (await field.getAttribute('aria-label') || '').toLowerCase();
      const hint = placeholder + label;
      if (/name|first/i.test(hint)) await field.fill(name);
      else if (/height|cm|tall/i.test(hint)) await field.fill(height);
      else if (/weight|kg|pound/i.test(hint)) await field.fill(weight);
      else if (/age|year/i.test(hint)) await field.fill(age);
      else await field.fill(name);
    } catch {}
  }
}

async function handleEmail(page) {
  try {
    const emailInput = await page.$('input[type="email"]');
    if (emailInput) await emailInput.fill(CONFIG.defaults.email);
  } catch {}
}

async function clickNext(page) {
  const selectors = [
    'button[type="submit"]',
    'button:has-text("Continue")',
    'button:has-text("Next")',
    'button:has-text("Get Started")',
    'button:has-text("Далее")',
    'button:has-text("Let\'s go")',
    '[class*="btn-next"]',
    '[class*="continue"]',
    '[class*="next-btn"]',
  ];
  for (const sel of selectors) {
    try {
      const el = await page.$(sel);
      if (el) { await el.click(); return true; }
    } catch {}
  }
  return false;
}

// ─── COPY TO CLASSIFIED ───────────────────────────────────────────────────────
function copyToClassified(srcPath, funnelName, step, type) {
  const classifiedDir = path.join(CONFIG.resultsDir, '_classified', type);
  makeDirs(classifiedDir);
  const stepStr = String(step).padStart(2, '0');
  const dest = path.join(classifiedDir, `${funnelName}_${stepStr}_${type}.png`);
  try { fs.copyFileSync(srcPath, dest); } catch {}
}

// ─── RUN FUNNEL ───────────────────────────────────────────────────────────────
async function runFunnel(browser, funnel) {
  const funnelDir = path.join(CONFIG.resultsDir, slugify(funnel.name));
  makeDirs(funnelDir);

  const logLines = [];
  const log = (msg) => { console.log(`[${funnel.name}] ${msg}`); logLines.push(`${new Date().toISOString()} ${msg}`); };

  const context = await browser.newContext({
    viewport: IPHONE_VIEWPORT,
    userAgent: IPHONE_USER_AGENT,
    isMobile: true,
    hasTouch: true,
  });

  const page = await context.newPage();
  log(`Opening ${funnel.url}`);
  await page.goto(funnel.url, { waitUntil: 'networkidle', timeout: 30000 });
  await sleep(1000);

  let step = 0;
  const visited = new Set();

  for (let i = 0; i < CONFIG.maxSteps; i++) {
    const currentUrl = page.url();
    
    await closePopups(page);
    await sleep(300);

    const type = await classifyScreen(page);
    step++;

    const stepStr = String(step).padStart(2, '0');
    const filename = `${stepStr}_${type}.png`;
    const screenshotPath = path.join(funnelDir, filename);

    await page.screenshot({ path: screenshotPath, fullPage: false });
    copyToClassified(screenshotPath, slugify(funnel.name), step, type);
    log(`Step ${step}: ${type.toUpperCase()} → saved ${filename}`);

    if (type === 'paywall' && CONFIG.stopAtPaywall) {
      log('Paywall detected — stopping.');
      break;
    }

    // Prevent infinite loops
    if (visited.has(currentUrl) && step > 3) {
      log('URL loop detected — stopping.');
      break;
    }
    visited.add(currentUrl);

    // Act based on screen type
    if (type === 'question') await handleQuestion(page);
    else if (type === 'input') await handleInput(page);
    else if (type === 'email') await handleEmail(page);

    const advanced = await clickNext(page);
    if (!advanced) {
      // Try clicking any prominent button
      try {
        const btn = await page.$('button:visible');
        if (btn) await btn.click();
      } catch {}
    }

    await randomDelay();

    // Check if URL changed (navigation happened)
    await page.waitForTimeout(500);
  }

  // Write log
  fs.writeFileSync(path.join(funnelDir, 'log.txt'), logLines.join('\n'));
  log(`Done. ${step} screens captured.`);

  await context.close();
  return step;
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log('🚀 Quiz Funnel Runner starting...');
  console.log(`📁 Results directory: ${CONFIG.resultsDir}`);
  makeDirs(CONFIG.resultsDir);

  const browser = await chromium.launch({ headless: true });

  for (const funnel of FUNNELS) {
    console.log(`\n${'─'.repeat(60)}`);
    console.log(`🌐 Funnel: ${funnel.name}`);
    try {
      const screens = await runFunnel(browser, funnel);
      console.log(`✅ ${funnel.name}: ${screens} screens`);
    } catch (err) {
      console.error(`❌ ${funnel.name}: ${err.message}`);
    }
  }

  await browser.close();
  console.log('\n✅ All funnels processed!');
  console.log(`📁 Results saved to: ${CONFIG.resultsDir}`);
}

main().catch(console.error);
