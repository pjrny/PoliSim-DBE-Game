'use strict';
/* Real Chromium checks for the zero-build Observatory, including file:// and offline. */
var fs = require('fs');
var path = require('path');
var assert = require('assert');
var chromium;
try { chromium = require('playwright').chromium; }
catch (_) { chromium = require('playwright-core').chromium; }
var staticServer = require('../server.js');
var ROOT = path.resolve(__dirname, '..');
var WORK = path.join(ROOT, '.work', 'browser-observatory');
var checks = 0;
function check(value, message) { assert.ok(value, message); checks++; console.log('PASS ' + message); }
function urlForFile() { return 'file://' + path.join(ROOT, 'index.html').replace(/\\/g, '/'); }
async function noOverflow(page, label) {
  var dimensions = await page.evaluate(function () { return { width: window.innerWidth, scroll: document.documentElement.scrollWidth }; });
  check(dimensions.scroll <= dimensions.width + 1, label + ' has no page-level horizontal overflow');
}
async function exerciseViews(page) {
  await page.evaluate(function () { location.hash = '#reports'; });
  await page.waitForSelector('#view-reports:not([hidden])');
  check(await page.locator('#native-gap-table tbody tr').count() === 8, 'Reports renders eight native-unit gap rows');
  check(await page.locator('#mc-quantile-table tbody tr').count() === 2, 'Monte Carlo renders value and absolute-error quantiles');
  check(await page.locator('#mc-exceedance .share-cell').count() === 4, 'Monte Carlo renders four exceedance shares');
  check(await page.locator('#mc-persona').isDisabled(), 'Persona selector is disabled for all-persona grouping');
  check((await page.locator('#mc-tail-warning').innerText()).indexOf('200 resamples') >= 0, 'Bootstrap replicate count is visible');
  await page.locator('#mc-group').selectOption('scenario_persona');
  await page.locator('#mc-persona').selectOption('statesman');
  await page.locator('#mc-scenario').selectOption('realign2016');
  await page.locator('#mc-metric').selectOption('debt_gdp');
  check((await page.locator('#mc-selection-title').innerText()).indexOf('Debt/GDP · realign2016 · statesman') === 0, 'All Monte Carlo selectors bind to the chosen summary');
  check((await page.locator('#mc-quantile-table tbody tr').nth(1).locator('td').nth(1).innerText()) === '80', 'Persona summary uses 80 error-bearing references');
  check(await page.locator('#research-rank-table tbody tr').count() === 8, 'Eight within-metric research ranks render');
  check(await page.locator('#cadence-table tbody tr').count() === 6, 'Six cadence comparisons render');
  check(await page.locator('#perturbation-table tbody tr').count() === 4, 'Four small perturbations render');
  check(await page.locator('#cadence-table tbody tr').nth(1).innerText().then(function (text) { return text.toLowerCase().indexOf('sparse') >= 0; }), 'Weekly sparse shared-date coverage is explicit');
  check(await page.locator('#formal-module-list .formal-card').count() === 5, 'Formal modules 1–5 render');
  check((await page.locator('#formal-status').innerText()).toLowerCase().indexOf('20 declarations') >= 0, 'Twenty formal declarations are linked');
  check(await page.locator('#report-downloads .download-row').count() >= 30, 'Verified download rows render');
  check(await page.locator('#weekly-balance-detail').innerText().then(function (text) { text = text.toLowerCase(); return text.indexOf('blocked incomplete daily inputs') >= 0 && text.indexOf('2026-12-15') >= 0; }), 'Blocked weekly status and next eligible review render');

  await page.evaluate(function () { location.hash = '#events'; });
  await page.waitForSelector('#view-events:not([hidden])');
  check(await page.locator('#external-event-list .external-event').count() === 10, 'Ten external-event candidates render');
  await page.locator('#external-event-list .external-event summary').first().click();
  check(await page.locator('#external-event-list .external-event').first().getAttribute('open') !== null, 'Event details expand');
  var eventText = (await page.locator('#external-event-list .external-event').first().innerText()).toLowerCase();
  check(eventText.indexOf('not executed') >= 0 && eventText.indexOf('not tested') >= 0 && eventText.indexOf('not promoted') >= 0, 'Event execution, testing and promotion limits are visible');
  check(await page.locator('#external-event-list .external-event').first().locator('a[href^="https://"]').count() >= 1, 'Event details expose official HTTPS sources');
  await page.locator('#event-category').selectOption('natural_disaster');
  var expectedDisasters = await page.evaluate(function () { return window.OBSERVATORY_DATA.externalEvents.entries.filter(function (event) { return event.category === 'natural_disaster'; }).length; });
  check(await page.locator('#external-event-list .external-event').count() === expectedDisasters, 'Event category filter is data-driven');
  await page.locator('#event-category').selectOption('all');
  await page.locator('#event-status').selectOption('pending_review');
  check(await page.locator('#external-event-list .external-event').count() === 10, 'Pending-review filter retains all ten unpromoted events');
  await page.locator('#event-status').selectOption('all');

  await page.evaluate(function () { location.hash = '#catalog'; });
  await page.waitForSelector('#view-catalog:not([hidden])');
  await page.locator('#records-list .record-main').first().click();
  check(await page.locator('#detail-dialog').evaluate(function (dialog) { return dialog.open; }), 'Catalog evidence dialog opens');
  await page.keyboard.press('Escape');
  check(!(await page.locator('#detail-dialog').evaluate(function (dialog) { return dialog.open; })), 'Catalog evidence dialog closes with Escape');
}

async function main() {
  fs.mkdirSync(WORK, { recursive: true });
  var launch = { headless: true };
  if (process.env.POLISIM_BROWSER_EXECUTABLE) launch.executablePath = process.env.POLISIM_BROWSER_EXECUTABLE;
  else if (process.platform === 'win32') launch.channel = 'msedge';
  var browser = await chromium.launch(launch);
  var server = staticServer.createStaticServer();
  await new Promise(function (resolve, reject) { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  var base = 'http://127.0.0.1:' + server.address().port + '/';
  var errors = [];
  try {
    var fileContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    var filePage = await fileContext.newPage();
    filePage.on('pageerror', function (error) { errors.push('file page: ' + error.message); });
    filePage.on('console', function (message) { if (message.type() === 'error') errors.push('file console: ' + message.text()); });
    await filePage.goto(urlForFile() + '#reports');
    await filePage.waitForSelector('#view-reports:not([hidden])');
    await exerciseViews(filePage);
    check(await filePage.evaluate(function () { return !navigator.serviceWorker.controller; }), 'file:// never registers or requires a service worker');
    await noOverflow(filePage, 'Desktop file view');
    await filePage.evaluate(function () { location.hash = '#reports'; });
    await filePage.screenshot({ path: path.join(WORK, 'desktop-reports.png'), fullPage: true });
    await filePage.close();
    await fileContext.close();

    var context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', acceptDownloads: true });
    var page = await context.newPage();
    page.on('pageerror', function (error) { errors.push('http page: ' + error.message); });
    page.on('console', function (message) { if (message.type() === 'error') errors.push('http console: ' + message.text()); });
    await page.goto(base + '#reports');
    await page.waitForSelector('#view-reports:not([hidden])');
    await page.evaluate(function () { return navigator.serviceWorker.ready; });
    await page.reload();
    await page.waitForSelector('#view-reports:not([hidden])');
    var downloadEvent = page.waitForEvent('download');
    await page.locator('#report-downloads a[download]').first().click();
    var download = await downloadEvent;
    var saved = path.join(WORK, 'downloaded-' + download.suggestedFilename());
    await download.saveAs(saved);
    var firstUrl = await page.locator('#report-downloads a[download]').first().getAttribute('href');
    check(fs.readFileSync(saved).equals(fs.readFileSync(path.join(ROOT, firstUrl))), 'Browser download bytes equal the selected real artifact');
    check((await page.request.get(base + 'definitely-missing.json')).status() === 404, 'Preview missing-file request returns 404');
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector('#view-reports:not([hidden])');
    check(await page.locator('#mc-quantile-table tbody tr').count() === 2, 'Service worker restores Reports and its payload offline');
    await page.evaluate(function () { location.hash = '#events'; });
    await page.waitForSelector('#view-events:not([hidden])');
    check(await page.locator('#external-event-list .external-event').count() === 10, 'External Events works offline');
    await context.setOffline(false);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(function () { location.hash = '#reports'; });
    await page.waitForSelector('#view-reports:not([hidden])');
    check(await page.locator('#mobile-filters').isHidden() && await page.locator('#filter-shelf').isHidden(), 'Catalog filter controls stay hidden on mobile Reports');
    var controlHeight = await page.locator('#mc-scenario').evaluate(function (element) { return element.getBoundingClientRect().height; });
    check(controlHeight >= 44, 'Mobile report selectors meet the 44px target');
    await noOverflow(page, 'Mobile Reports');
    await page.screenshot({ path: path.join(WORK, 'mobile-reports.png'), fullPage: true });
    await page.locator('#mobile-menu').click();
    await page.locator('#primary-nav-mobile a[data-nav="events"]').click();
    await page.waitForSelector('#view-events:not([hidden])');
    check(await page.locator('#primary-nav-mobile').isHidden(), 'Mobile menu closes after navigation');
    await page.evaluate(function () { location.hash = '#catalog'; });
    await page.waitForSelector('#view-catalog:not([hidden])');
    check(await page.locator('#mobile-filters').isVisible() && await page.locator('#filter-shelf').isHidden(), 'Mobile Catalog starts with its filter shelf collapsed');
    await page.locator('#mobile-filters').click();
    check(await page.locator('#filter-shelf').isVisible(), 'Mobile Catalog filter shelf opens');
    await page.evaluate(function () { location.hash = '#accuracy'; });
    await page.waitForSelector('#view-accuracy:not([hidden])');
    check(await page.locator('#filter-shelf').isHidden() && await page.locator('#mobile-filters').isHidden(), 'Leaving Catalog closes and hides filters');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(function () { location.hash = '#catalog'; });
    await page.waitForSelector('#view-catalog:not([hidden])');
    check(await page.locator('#filter-shelf').isVisible() && await page.locator('#mobile-filters').isHidden(), 'Desktop Catalog restores filters without stale mobile state');
    await page.evaluate(function () { location.hash = '#not-a-view'; });
    await page.waitForSelector('#view-catalog:not([hidden])');
    check(true, 'Unknown hashes fall back to Catalog');
    check(errors.length === 0, 'No browser page or console errors: ' + errors.join(' | '));
    await context.close();
  } finally {
    await browser.close();
    await new Promise(function (resolve) { server.close(resolve); if (server.closeIdleConnections) server.closeIdleConnections(); });
  }
  check(!server.listening, 'Temporary browser-test server stopped');
  console.log('Observatory browser tests: ' + checks + ' passed.');
}

main().catch(function (error) { console.error(error.stack || error); process.exitCode = 1; });
