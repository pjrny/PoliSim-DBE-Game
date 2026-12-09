'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright-core');

(async () => {
  const root = path.resolve(__dirname, '..');
  const svg = path.join(root, 'social/2026-12-08/realign2016-nationalist-s2-card.svg');
  const png = path.join(root, 'social/2026-12-08/realign2016-nationalist-s2-card.png');
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1240, height: 2470 }, deviceScaleFactor: 1 });
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(pathToFileURL(svg).href, { waitUntil: 'load' });
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.width.baseVal.value,
      height: document.documentElement.height.baseVal.value,
      pending: document.documentElement.textContent.includes('RELEASE PENDING')
    }));
    if (dimensions.width !== 1240 || dimensions.height !== 2470 || dimensions.pending || errors.length) {
      throw new Error(JSON.stringify({ dimensions, errors }));
    }
    await page.screenshot({ path: png });
    const data = fs.readFileSync(png);
    const result = { svg, png, bytes: data.length, width: data.readUInt32BE(16), height: data.readUInt32BE(20), errors };
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
