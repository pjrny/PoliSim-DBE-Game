'use strict';
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

(async () => {
  const origin = process.env.POLISIM_PREVIEW_URL || 'http://127.0.0.1:7100';
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    const response = await page.goto(origin + '/', { waitUntil: 'networkidle' });
    if (!response || response.status() !== 200) throw new Error('Game HTTP status was not 200.');
    await page.locator('#scenario-cards button').nth(0).click();
    await page.locator('#mode-step button').filter({ hasText: /Govern/i }).first().click();
    await page.waitForFunction(() =>
      window.POLISIM && window.POLISIM.state &&
      !document.querySelector('#scenario-modal:not(.hidden)')
    );
    await page.click('button[data-tab="report"]');
    await page.waitForSelector('#research-resources', { state: 'visible' });
    const links = await page.locator('#research-resources a').evaluateAll(elements => elements.map(a => ({ text: a.textContent.trim(), href: a.href, download: a.hasAttribute('download') })));
    if (links.length !== 6) throw new Error('Expected six Report resource links; found ' + links.length);
    const resources = [];
    for (const link of links) {
      const result = await page.request.get(link.href);
      const body = await result.body();
      if (result.status() !== 200 || body.length < 100) throw new Error('Resource unavailable: ' + link.href);
      if (link.href.endsWith('.pdf') && body.subarray(0, 4).toString() !== '%PDF') throw new Error('Paper is not a PDF.');
      resources.push({ text: link.text, href: link.href, status: result.status(), bytes: body.length, download: link.download });
    }
    if (errors.length) throw new Error(JSON.stringify(errors));
    const output = { origin, title: await page.title(), resourceCount: links.length, resources, errors };
    const destination = path.resolve(__dirname, '../audits/2026-12-08/http-preview.json');
    fs.writeFileSync(destination, JSON.stringify(output, null, 2) + '\n');
    console.log(JSON.stringify(output, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
