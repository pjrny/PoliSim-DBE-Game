/* PoliSim-DBE vNext — real-browser offline interaction checks.
   Run: node test_browser_controls.js
   Uses the actual file:// build and Chromium; fixtures only create vacancies,
   regional events, and resources needed to reach each playable control. */
'use strict';
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) {
  try { ({ chromium } = require('playwright-core')); }
  catch (inner) {
    throw new Error('Install the local dev dependencies with npm install before running the browser suite.');
  }
}

const GAME = 'file://' + path.resolve(__dirname, 'index.html');
const failures = [];
const results = [];
function check(cond, msg) {
  results.push((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) failures.push(msg);
}
async function state(page, fn, arg) { return page.evaluate(fn, arg); }
async function render(page) {
  await state(page, () => window.POLISIM.render());
  await page.waitForTimeout(30);
}
async function mainTab(page, id) {
  await page.locator('#tabs .tab-btn[data-tab="' + id + '"]').click();
  await page.waitForTimeout(30);
}
async function campaign(page, view) {
  await mainTab(page, 'vnext');
  await page.locator('#vnext-subnav button[data-view="' + view + '"]').click();
  await page.waitForTimeout(30);
}
async function startScenario(page, index) {
  await page.locator('#scenario-cards button').nth(index).click();
  const govern = page.locator('#mode-step button').filter({ hasText: /Govern/i }).first();
  await govern.click();
  await page.waitForFunction(() => window.POLISIM && window.POLISIM.state && !document.querySelector('#scenario-modal:not(.hidden)'));
}
async function resources(page) {
  await state(page, () => {
    const st = window.POLISIM.state;
    st.over = false;
    st.pc = 500;
    st.funds = 1000;
    st.elapsedYears = Math.max(20, st.elapsedYears || 0);
    ['campaign', 'superpac', 'treasury', 'influence'].forEach(k => {
      st.financeAccounts[k].balance = 1000;
      st.financeAccounts[k].lifetimeIn = Math.max(1000, st.financeAccounts[k].lifetimeIn || 0);
    });
    Object.values(st.conversionCooldowns || {}).forEach(cd => {
      cd.lastElapsedYears = -100;
      cd.usesThisPeriod = 0;
      cd.period = '';
    });
  });
  await render(page);
}

(async () => {
  const launchOptions = { headless: true };
  if (process.env.POLISIM_BROWSER_EXECUTABLE) {
    launchOptions.executablePath = process.env.POLISIM_BROWSER_EXECUTABLE;
  } else if (process.platform === 'win32') {
    launchOptions.channel = 'msedge';
  }
  const browser = await chromium.launch(launchOptions);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: 'dark', reducedMotion: 'reduce'
  });
  const page = await context.newPage();
  const errors = [], external = [];
  page.on('pageerror', e => errors.push('page: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('request', r => { if (/^https?:/i.test(r.url())) external.push(r.url()); });

  try {
    await page.goto(GAME);
    await page.waitForFunction(() => window.ENGINE && window.POLISIM && window.VNEXT_UI && window.FISCAL_ENGINE);
    check(await state(page, () => document.documentElement.dataset.theme === 'dark'), 'system theme follows dark OS preference at first paint');
    check(await state(page, () => document.querySelectorAll('#tabs .tab-btn').length === 7), 'all seven main tabs are present');
    await startScenario(page, 0);
    check(await state(page, () => window.POLISIM.state.scenario === 'gfc2008'), 'GFC Govern starts through the real scenario/mode UI');

    // Research resources stay inside Report; all linked release documents exist.
    await mainTab(page, 'report');
    const researchLinks = await page.locator('#research-resources a').evaluateAll(links => links.map(a => ({ href: a.getAttribute('href'), download: a.hasAttribute('download'), text: a.textContent })));
    check(researchLinks.length === 6 && researchLinks.every(link => link.href && link.text.trim().length > 0) && researchLinks.every(link => fs.existsSync(path.resolve(__dirname, link.href))), 'Report exposes six research/roadmap links whose local targets all exist');
    check(researchLinks.filter(link => link.download).length === 2 && researchLinks.some(link => link.href.endsWith('.pdf')) && researchLinks.some(link => link.href.endsWith('.md')), 'paper PDF and Markdown are real downloadable Report resources');
    await mainTab(page, 'dashboard');

    // Metric education: exact current equations, safe sources, and keyboard dismissal.
    const medTip = page.locator('[data-tip="med_income"]:visible').first();
    await medTip.click();
    check(await page.locator('#tip-title').innerText() === 'Median Household Income' && await page.locator('#tip-sources a[href*="MEHOINUSA672N"]').count() === 1, 'median-income education popup exposes its FRED source link');
    check(await page.locator('#tip-title').evaluate(el => getComputedStyle(el).color === 'rgb(41, 37, 36)'), 'education popup title retains dark readable contrast on its white dialog');
    check(await page.locator('#tip-sources a').evaluateAll(links => links.every(a => a.target === '_blank' && a.rel.includes('noopener') && a.rel.includes('noreferrer'))), 'metric source links use safe new-tab isolation');
    await page.locator('#tip-next').click();
    const incomeFormula = await page.locator('#tip-body').innerText();
    check(incomeFormula.includes('0.95%') && incomeFormula.includes('0.5 x') && incomeFormula.includes('compounds over elapsed years'), 'median-income popup documents the accepted annual compounding equation');
    await page.keyboard.press('Escape');
    check(await page.locator('#tip-modal').evaluate(el => el.classList.contains('hidden')) && await medTip.evaluate(el => document.activeElement === el), 'Escape dismisses metric education and restores keyboard focus');
    await page.keyboard.press('Enter');
    check(!(await page.locator('#tip-modal').evaluate(el => el.classList.contains('hidden'))) && await page.locator('#tip-close').evaluate(el => document.activeElement === el), 'Enter opens a focused metric trigger and places keyboard focus inside the dialog');
    await page.keyboard.press('Escape');
    await page.locator('[data-tip="overdoses"]:visible').first().click();
    check(await page.locator('#tip-sources a[href*="cdc.gov"]').count() === 1 && await page.locator('#tip-sources a[href*="cato.org"]').count() === 1, 'overdose popup links both historical data and contextual policy evidence');
    await page.locator('#tip-next').click();
    const overdoseFormula = await page.locator('#tip-body').innerText();
    check(overdoseFormula.includes('kappa = 0.80') && overdoseFormula.includes('gap = kappa - r') && overdoseFormula.includes('period-average Act ramp'), 'overdose popup documents the accepted joint ODE and scoped ramp');
    await page.keyboard.press('Escape');

    await campaign(page, 'overview');
    const overviewText = await page.locator('#vnext-content').innerText();
    ['Continuous Campaign', 'Outcome Attribution', 'Delayed Decisions & Results', 'Owned-Media Suppression'].forEach(text => {
      check(overviewText.includes(text), 'Overview includes ' + text);
    });

    // Big Cycle is an engine-owned model; opening its view must be read-only.
    const bigCycleBefore = await state(page, () => {
      const st = window.POLISIM.state;
      return JSON.stringify({ integrated: st.bigCycle, legacyDets: st.bigCycleDets || null, legacyState: st.bigCycleState || null });
    });
    await campaign(page, 'bigcycle');
    const bigCycleAfter = await state(page, () => {
      const st = window.POLISIM.state;
      return JSON.stringify({ integrated: st.bigCycle, legacyDets: st.bigCycleDets || null, legacyState: st.bigCycleState || null });
    });
    check(bigCycleAfter === bigCycleBefore, 'Big Cycle rendering preserves engine state and creates no parallel model');
    check(await page.locator('#vnext-content .vnext-gauge-row').count() === 18, 'Big Cycle view renders all 18 engine determinants');
    check((await page.locator('#vnext-content').innerText()).includes('elapsed in stage:'), 'Big Cycle view reports engine elapsed-time stage state');

    // Theme cycle: system(dark) -> dark -> light -> system(dark), persisted per profile.
    const initialTheme = await state(page, () => window.PROFILES.settings().theme || 'system');
    if (initialTheme === 'system') {
      await page.locator('#btn-theme').click();
      check(await state(page, () => window.PROFILES.settings().theme === 'dark' && document.documentElement.dataset.theme === 'dark'), 'theme cycle selects and persists explicit dark');
      await page.locator('#btn-theme').click();
      check(await state(page, () => window.PROFILES.settings().theme === 'light' && document.documentElement.dataset.theme === 'light'), 'theme cycle selects and persists light');
      await page.locator('#btn-theme').click();
      check(await state(page, () => window.PROFILES.settings().theme === 'system' && document.documentElement.dataset.theme === 'dark'), 'theme cycle returns to system without losing dark OS resolution');
      await page.reload();
      await page.waitForFunction(() => window.POLISIM && window.PROFILES);
      check(await state(page, () => window.PROFILES.settings().theme === 'system' && document.documentElement.dataset.theme === 'dark'), 'system theme survives reload');
      await startScenario(page, 0);
      await page.emulateMedia({ colorScheme: 'light' });
      await page.waitForTimeout(80);
      check(await state(page, () => !document.documentElement.dataset.theme), 'system theme follows a live OS switch to light');
      await page.emulateMedia({ colorScheme: 'dark' });
    } else check(false, 'fresh test profile must begin with system theme, got ' + initialTheme);

    // Candidate and election previews must remain pure across offices and years.
    await campaign(page, 'states');
    const pureBefore = await state(page, () => {
      const st = window.POLISIM.state;
      return JSON.stringify({ candidates: st.candidates, presidential: st.presidentialElection, house: st.houseElection, senate: st.senateElection });
    });
    await page.locator('#vnext-candidate-office').selectOption('senator');
    await page.locator('#vnext-candidate-year').fill('2012');
    await page.locator('#vnext-candidate-office').selectOption('governor');
    await page.locator('#vnext-candidate-office').selectOption('house');
    const pureAfter = await state(page, () => {
      const st = window.POLISIM.state;
      return JSON.stringify({ candidates: st.candidates, presidential: st.presidentialElection, house: st.houseElection, senate: st.senateElection });
    });
    check(pureAfter === pureBefore, 'candidate and congressional previews persist no nominees or results');
    check(await page.locator('#vnext-candidate-preview tbody tr').count() >= 2, 'candidate preview renders multiple ballot lines and attributes');

    // Regional relief through its actual button.
    await state(page, () => {
      const st = window.POLISIM.state;
      st.pc = 100; st.funds = 100;
      st.stateEvents = [{ turn: st.turn, resolved: false, event: { id: 'browser_regional', name: 'Browser regional shock', regions: ['West'], effect: {} } }];
    });
    await render(page);
    await page.locator('#vnext-regional-state').selectOption('CA');
    const regionalBefore = await state(page, () => ({ pc: window.POLISIM.state.pc, funds: window.POLISIM.state.funds }));
    await page.locator('[data-action="regional-support_relief"]').click();
    const regionalAfter = await state(page, () => ({ pc: window.POLISIM.state.pc, funds: window.POLISIM.state.funds, resolved: window.POLISIM.state.stateEvents[0].resolved, decision: window.POLISIM.state.stateEvents[0].decision }));
    check(regionalAfter.resolved && regionalAfter.decision === 'support_relief' && regionalAfter.pc === regionalBefore.pc - 3 && regionalAfter.funds === regionalBefore.funds - 5, 'regional decision resolves once with exact PC/fund costs');

    // Delayed outcome and related feed entry.
    await state(page, () => {
      const st = window.POLISIM.state;
      const rec = window.DELAYED_OUTCOMES.schedule(st, { causeId: 'browser_act', metric: 'growth', onsetTurn: st.turn - 1, peakTurn: st.turn + 1, endTurn: st.turn + 5, effectAtPeak: 0.8, description: 'Browser delayed investment result' });
      rec.materialized = true;
      st.newsLog.push({ turn: st.turn, lane: 'news', text: 'browser_act investment growth result emerges' });
    });
    await campaign(page, 'overview');
    const delayedText = await page.locator('#vnext-delayed-outcomes').innerText();
    check(delayedText.includes('browser_act') && delayedText.includes('Active'), 'delayed outcome card links cause, active status, and current effect');
    await page.locator('#vnext-delayed-outcomes details').first().locator('summary').click();
    const delayedDetail = await page.locator('#vnext-delayed-outcomes').innerText();
    check(delayedDetail.includes('Onset') && delayedDetail.includes('browser_act investment growth'), 'delayed outcome expands to timing and its related news/social entry');

    // Media suppression costs and voter memory.
    await resources(page);
    const mediaBefore = await state(page, () => ({ pc: window.POLISIM.state.pc, funds: window.POLISIM.state.funds, attempts: window.POLISIM.state.mediaControl.attempts.length }));
    await page.locator('[data-action="media-delete"]').click();
    const mediaAfter = await state(page, () => ({ pc: window.POLISIM.state.pc, funds: window.POLISIM.state.funds, attempts: window.POLISIM.state.mediaControl.attempts.length, memory: window.POLISIM.state.mediaControl.voterMemory.length }));
    check(mediaAfter.attempts === mediaBefore.attempts + 1 && mediaAfter.memory > 0 && mediaAfter.pc === mediaBefore.pc - 5 && mediaAfter.funds === mediaBefore.funds - 8, 'owned-media suppression logs attempt/memory and charges exact costs');

    // Generate a real attribution record with a normal turn.
    await page.locator('#btn-next').click();
    await page.waitForTimeout(100);
    await campaign(page, 'overview');
    await page.locator('#vnext-attribution-metric').selectOption('unemployment');
    const attr = await page.locator('#vnext-attribution').innerText();
    check(attr.includes('Domestic policy') && attr.includes('External') && attr.includes('Cyclical'), 'attribution selector renders domestic/external/cyclical decomposition after a real turn');

    // Sector executive Act.
    await resources(page);
    await campaign(page, 'sectors');
    const sectorBefore = await state(page, () => ({ pc: window.POLISIM.state.pc, value: window.POLISIM.state.sectorOwnership.energy }));
    await page.locator('[data-action="sector-energy-regulated"]').click();
    const sectorAfter = await state(page, () => ({ pc: window.POLISIM.state.pc, value: window.POLISIM.state.sectorOwnership.energy }));
    check(sectorAfter.value === 'regulated' && sectorAfter.pc < sectorBefore.pc, 'sector transition button commits an ownership Act and PC cost');

    // Every governing conversion, including explicit confirmation for the illegal deal.
    await campaign(page, 'finance');
    for (const id of ['coalition_broker', 'fundraiser_callin', 'paid_grassroots', 'access_for_contribution', 'independent_advocacy']) {
      await resources(page);
      await campaign(page, 'finance');
      if (id === 'access_for_contribution') page.once('dialog', d => d.accept());
      await page.locator('[data-action="conversion-' + id + '"]').click();
      check(await state(page, id => window.POLISIM.state.conversionLog.some(tx => tx.action === id), id), 'conversion control executes ' + id);
    }

    // Super PAC creation, receipt, and independent spending.
    await resources(page);
    await campaign(page, 'finance');
    await page.locator('#vnext-superpac details summary').click();
    await page.locator('#vnext-pac-initial').fill('30');
    await page.locator('[data-action="pac-create"]').click();
    check(await state(page, () => window.POLISIM.state.superPACs.committees.length === 1 && window.POLISIM.state.superPACs.committees[0].balance === 30), 'Super PAC creation transfers initial funding into exactly one committee');
    await page.locator('#vnext-pac-receipt-amount').fill('25');
    await page.locator('[data-action="pac-receipt"]').click();
    check(await state(page, () => window.POLISIM.state.superPACs.committees[0].balance > 30), 'Super PAC external receipt credits the selected committee');
    const pacBeforeOversize = await state(page, () => {
      const st = window.POLISIM.state, p = st.superPACs.committees[0];
      return JSON.stringify({ balance: p.balance, receipts: p.receipts, pool: st.financeAccounts.superpac, funds: st.funds });
    });
    await page.locator('#vnext-pac-receipt-amount').fill('1000000000');
    await page.locator('[data-action="pac-receipt"]').click();
    const pacAfterOversize = await state(page, () => {
      const st = window.POLISIM.state, p = st.superPACs.committees[0];
      return JSON.stringify({ balance: p.balance, receipts: p.receipts, pool: st.financeAccounts.superpac, funds: st.funds });
    });
    check(pacAfterOversize === pacBeforeOversize, 'oversized Super PAC receipt is rejected without changing committee, pool, or campaign funds');
    await page.locator('#vnext-pac-spend-amount').fill('10');
    await page.locator('[data-action="pac-spend"]').click();
    check(await state(page, () => window.POLISIM.state.superPACs.committees[0].expenditures.length === 1), 'Super PAC independent expenditure is recorded');

    // SWF capitalization and asset purchase.
    await resources(page);
    await campaign(page, 'finance');
    await page.locator('#vnext-swf-capital').fill('50');
    await page.locator('[data-action="swf-capitalize"]').click();
    check(await state(page, () => window.POLISIM.state.swf.cash === 50 && window.POLISIM.state.swf.principal === 50), 'Treasury-to-SWF capitalization updates cash and principal');
    await page.locator('#vnext-swf-purchase-amount').fill('25');
    await page.locator('[data-action="swf-purchase"]').click();
    check(await state(page, () => window.POLISIM.state.swf.cash === 25 && window.POLISIM.state.swf.investments.length === 1 && window.POLISIM.state.swf.investments[0].purchaseValue === 25), 'SWF asset purchase converts cash to an equal-value investment');

    // Acquisition/nationalization ledger.
    await resources(page);
    await campaign(page, 'finance');
    await page.locator('#vnext-acq-purchaseValue').fill('100');
    await page.locator('[data-action="acquisition-execute"]').click();
    check(await state(page, () => window.POLISIM.state.acquisitions.holdings.length === 1 && window.POLISIM.state.acquisitions.holdings[0].totalCost === 100), 'acquisition control records purchase value, funding, and holding');

    // Budget & Tax editor reached from Campaign, then edited through validated controls.
    await page.locator('[data-action="open-tax-editor"]').click();
    await page.waitForTimeout(50);
    check(await page.locator('#tax-editor-panel').count() === 1, 'Campaign opens the real Budget & Tax editor');
    await page.locator('#tax-rate-corporate_income').fill('25.5');
    await page.locator('[aria-label="Apply changes to Corporate Income Tax"]').click();
    check(await state(page, () => window.POLISIM.state.taxState.corporate_income.rate === 0.255 && window.POLISIM.state.taxChangeLog.length > 0), 'tax editor applies a bounded rate and logs the change');
    await page.locator('#tax-enable-corporate_income').uncheck();
    await page.locator('[aria-label="Apply changes to Corporate Income Tax"]').click();
    check(await state(page, () => window.POLISIM.state.taxState.corporate_income.enabled === false), 'tax editor can eliminate a federal tax');
    await page.locator('#tax-enable-corporate_income').check();
    await page.locator('[aria-label="Apply changes to Corporate Income Tax"]').click();
    check(await state(page, () => window.POLISIM.state.taxState.corporate_income.enabled === true), 'tax editor can re-enable an eliminated tax');

    // Opposition: all six actions remain playable; executive controls are locked.
    await state(page, () => {
      const st = window.POLISIM.state;
      window.OPPOSITION.activateOpposition(st, null, { initial: true });
      st.pc = 500; st.funds = 1000;
      st.supremeCourt.cases = [];
    });
    await campaign(page, 'overview');
    check((await page.locator('#vnext-opposition').innerText()).includes('Opposition Command'), 'losing the presidency opens Opposition Command without resetting play');
    for (const id of ['bargain', 'obstruct', 'oversight', 'amend', 'court_challenge', 'state_lab']) {
      await state(page, () => {
        const st = window.POLISIM.state;
        st.pc = 500;
        Object.keys(st.opposition.actionCooldowns).forEach(k => { st.opposition.actionCooldowns[k] = 0; });
      });
      await campaign(page, 'overview');
      await page.locator('[data-action="opposition-' + id + '"]').click();
      check(await state(page, id => window.POLISIM.state.opposition.actionsTaken.some(a => a.action === id), id), 'opposition control executes ' + id);
    }
    await resources(page);
    await campaign(page, 'finance');
    check(await page.locator('[data-action="swf-capitalize"]').isDisabled() && await page.locator('[data-action="swf-purchase"]').isDisabled() && await page.locator('[data-action="acquisition-execute"]').isDisabled(), 'SWF and acquisition controls disable during opposition');
    await page.locator('[data-action="conversion-opposition_campaign"]').click();
    check(await state(page, () => window.POLISIM.state.conversionLog.some(tx => tx.action === 'opposition_campaign')), 'opposition-only institutional campaign conversion executes');
    await campaign(page, 'sectors');
    check(await page.locator('[data-action^="sector-"]:enabled').count() === 0, 'all sector transition controls disable during opposition');
    await mainTab(page, 'budget');
    check(await page.locator('#tax-rate-corporate_income').isDisabled() && await page.locator('[aria-label="Apply changes to Corporate Income Tax"]').isDisabled(), 'Budget & Tax controls disable during opposition');
    await state(page, () => window.OPPOSITION.deactivateOpposition(window.POLISIM.state));
    await campaign(page, 'overview');
    check((await page.locator('#vnext-opposition').innerText()).includes('Governing'), 'return to power restores governing state in the same campaign');

    // Rival persona has no manual extra-turn trigger.
    await campaign(page, 'rival');
    check(await page.locator('#vnext-content button').filter({ hasText: /Trigger Rival Turn/i }).count() === 0, 'manual rival-turn spam control is absent');

    // Keyboard, reduced-motion, desktop and mobile overflow.
    await campaign(page, 'overview');
    const reduced = await page.locator('#vnext-content button').first().evaluate(el => getComputedStyle(el).transitionDuration);
    check(reduced.split(',').every(x => parseFloat(x) === 0), 'reduced-motion preference disables Campaign transitions');
    await page.locator('#btn-theme').focus();
    check(await state(page, () => document.activeElement && document.activeElement.id === 'btn-theme'), 'theme control is keyboard focusable');
    const darkSurface = await state(page, () => ({ bg: getComputedStyle(document.body).backgroundColor, label: getComputedStyle(document.querySelector('#vnext-content .vnext-bar-row span')).color }));
    check(darkSurface.bg === 'rgb(28, 25, 23)', 'dark theme recolors the actual page surface, not only cards');
    check(darkSurface.label === 'rgb(168, 162, 158)', 'Campaign bar labels use a readable dark-theme text token');
    const desktopOverflow = await state(page, () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    check(!desktopOverflow, '1440px Campaign layout has no page-width overflow');
    if (await page.locator('#live-feed-chip').getAttribute('aria-expanded') === 'true') await page.locator('#live-feed-chip').click();
    await page.waitForTimeout(4300);
    await page.screenshot({ path: path.join(__dirname, 'browser-test-desktop.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(80);
    const mobileOverflow = await state(page, () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    check(!mobileOverflow, '390px Campaign layout has no page-width overflow');
    await page.screenshot({ path: path.join(__dirname, 'browser-test-mobile.png'), fullPage: true });
    await mainTab(page, 'dashboard');
    await page.locator('[data-tip="med_income"]:visible').first().click();
    await page.locator('#tip-next').click();
    await page.waitForTimeout(500);
    const mobileEducation = await state(page, () => {
      const dialog = document.querySelector('#tip-modal > div').getBoundingClientRect();
      return { overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, left: dialog.left, right: dialog.right, viewport: innerWidth, sources: document.querySelectorAll('#tip-sources a[href^="https:"]').length };
    });
    check(!mobileEducation.overflow && mobileEducation.left >= 0 && mobileEducation.right <= mobileEducation.viewport + 1 && mobileEducation.sources === 1, '390px Dashboard education popup and source links stay within the settled mobile layout');
    await page.keyboard.press('Escape');

    // Corrective-feature workflows on a fresh isolated page.
    const pageF = await context.newPage();
    pageF.on('pageerror', e => errors.push('F page: ' + e.message));
    pageF.on('console', m => { if (m.type() === 'error') errors.push('F console: ' + m.text()); });
    pageF.on('request', r => { if (/^https?:/i.test(r.url())) external.push(r.url()); });
    await pageF.goto(GAME);
    await pageF.waitForFunction(() => window.ENGINE && window.POLISIM && window.VNEXT_UI && window.FISCAL_ENGINE && window.VICE_ACT);
    await startScenario(pageF, 0);

    // Treasury establishment and debt-funded cash through their actual controls.
    await campaign(pageF, 'finance');
    check(await pageF.locator('#vnext-treasury-establish').count() === 1, 'fresh campaign exposes Establish Treasury before public-cash controls');
    const treasuryBeforeEstablish = await state(pageF, () => {
      const st = window.POLISIM.state, t = st.financeAccounts.treasury;
      return { cash: t.balance, debtStock: t.debtStock || 0, debtBn: st.debt_bn, campaign: st.financeAccounts.campaign.balance, pac: st.financeAccounts.superpac.balance };
    });
    await pageF.locator('#vnext-treasury-establish').click();
    const treasuryAfterEstablish = await state(pageF, () => {
      const st = window.POLISIM.state, t = st.financeAccounts.treasury;
      return { established: t.established, cash: t.balance, debtStock: t.debtStock || 0, debtBn: st.debt_bn, campaign: st.financeAccounts.campaign.balance, pac: st.financeAccounts.superpac.balance };
    });
    check(treasuryAfterEstablish.established && treasuryAfterEstablish.cash === treasuryBeforeEstablish.cash && treasuryAfterEstablish.debtStock === treasuryBeforeEstablish.debtStock && treasuryAfterEstablish.debtBn === treasuryBeforeEstablish.debtBn && treasuryAfterEstablish.campaign === treasuryBeforeEstablish.campaign && treasuryAfterEstablish.pac === treasuryBeforeEstablish.pac, 'Treasury establishment opens the account without creating cash or debt');
    const treasuryBeforeDebt = await state(pageF, () => {
      const st = window.POLISIM.state, t = st.financeAccounts.treasury;
      return { cash: t.balance, debtStock: t.debtStock || 0, debtBn: st.debt_bn, campaign: st.financeAccounts.campaign.balance, pac: st.financeAccounts.superpac.balance };
    });
    await pageF.locator('#vnext-treasury-debt-amount').fill('10000');
    await pageF.locator('[data-action="treasury-issue-debt"]').click();
    const treasuryAfterDebt = await state(pageF, () => {
      const st = window.POLISIM.state, t = st.financeAccounts.treasury;
      return { cash: t.balance, debtStock: t.debtStock || 0, debtBn: st.debt_bn, campaign: st.financeAccounts.campaign.balance, pac: st.financeAccounts.superpac.balance };
    });
    check(Math.abs(treasuryAfterDebt.cash - treasuryBeforeDebt.cash - 10000) < 1e-7 && Math.abs(treasuryAfterDebt.debtStock - treasuryBeforeDebt.debtStock - 10000) < 1e-7 && Math.abs(treasuryAfterDebt.debtBn - treasuryBeforeDebt.debtBn - 10) < 1e-9, 'Treasury debt issuance adds exactly $10,000M cash, $10,000M interface debt, and $10bn federal debt');
    check(treasuryAfterDebt.campaign === treasuryBeforeDebt.campaign && treasuryAfterDebt.pac === treasuryBeforeDebt.pac, 'Treasury debt issuance preserves campaign and Super PAC financial firewalls');
    check((await pageF.locator('#vnext-treasury').innerText()).includes('There is no free-money button'), 'Treasury UI explains legal cash sources and the absence of free money');

    // Full VAT replacement via the real Act slider and authoritative tax calculation.
    await mainTab(pageF, 'acts');
    await pageF.locator('#pol-tax').evaluate(el => {
      el.value = '100';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await pageF.waitForTimeout(60);
    const vat = await state(pageF, () => {
      const st = window.POLISIM.state, FE = window.FISCAL_ENGINE;
      const aggregate = FE.aggregateTaxRevenue(st.taxState, st.gdp_nominal, st.priceIndex, 1);
      const budget = FE.computeBudgetAndTax(st, {}, 0, 0.25);
      const otherEnabled = Object.keys(st.taxState).filter(k => k !== 'vat' && k.charAt(0) !== '_' && st.taxState[k] && st.taxState[k].enabled);
      const positiveNet = Object.keys(aggregate.byInstrument).filter(k => {
        const r = aggregate.byInstrument[k];
        return (k === 'vat' ? r.netRevenueChange : r.netRevenue) > 0.000001;
      });
      const nonFinite = [];
      Object.keys(aggregate.byInstrument).forEach(k => Object.keys(aggregate.byInstrument[k]).forEach(field => {
        const value = aggregate.byInstrument[k][field];
        if (typeof value === 'number' && !Number.isFinite(value)) nonFinite.push(k + '.' + field);
      }));
      const benefitLines = budget.lines.filter(x => ['social_security', 'medicare', 'medicaid'].includes(x.id));
      return { vatEnabled: st.taxState.vat.enabled, vatRate: st.taxState.vat.rate, replacement: st.taxState._vatReplacement, otherEnabled, positiveNet, nonFinite, benefitLines };
    });
    check(vat.vatEnabled && Math.abs(vat.vatRate - 0.25) < 1e-12 && vat.replacement.active && Math.abs(vat.replacement.replacementFrac - 1) < 1e-12 && vat.otherEnabled.length === 0, 'VAT Act at 100 enables 25% VAT, activates full replacement, and disables every other tax instrument');
    check(vat.positiveNet.length === 1 && vat.positiveNet[0] === 'vat' && vat.nonFinite.length === 0, 'full VAT replacement counts positive net tax revenue exactly once and keeps every diagnostic field finite');
    check(vat.benefitLines.length === 3 && vat.benefitLines.every(x => x.bn > 0), 'VAT replacement preserves Social Security, Medicare, and Medicaid benefit outlays');

    // Vice selection, one current harm channel, two-quarter voter transition, and sources.
    const gamblingCard = pageF.locator('#vice-modules .vice-card').filter({ hasText: 'Gambling Regulation' });
    const restrictedRow = gamblingCard.locator('.vice-opt-row').filter({ hasText: 'Restricted (state lotteries only)' });
    check(await restrictedRow.locator('a.edu-source-link[href^="http"]').count() > 0 && await pageF.locator('#vice-modules a.edu-source-link[href^="http"]').count() >= 4, 'vice options render clickable evidence/source links');
    const viceBefore = await state(pageF, () => ({ pc: window.POLISIM.state.pc, queue: window.POLISIM.state.groupQueue.length }));
    await restrictedRow.locator('button').click();
    const viceAfter = await state(pageF, () => {
      const st = window.POLISIM.state;
      return { pc: st.pc, queue: st.groupQueue.length, option: st.vicePolicy.gambling.option, harm: st.viceFinancialHarm, transition: st.groupQueue[st.groupQueue.length - 1], cooldown: st.viceCooldowns.gambling - st.elapsedYears };
    });
    check(viceAfter.option === 'restricted' && viceAfter.pc === viceBefore.pc - 7 && viceAfter.queue === viceBefore.queue + 1, 'vice option button charges exact PC and stores one current option with one voter queue entry');
    check(viceAfter.harm.length === 1 && viceAfter.harm[0].rate === 0.3 && viceAfter.transition.source === 'vice:gambling' && viceAfter.transition.remaining === 2 && viceAfter.transition.total === 2 && Math.abs(viceAfter.cooldown - 0.5) < 1e-12, 'restricted gambling applies one 0.3-point harm stock, a two-quarter voter transition, and a 0.5-year cooldown');

    // Voter education content and sources through the actual info button.
    await mainTab(pageF, 'party');
    await pageF.locator('.voter-info-btn').first().click();
    const blocText = (await pageF.locator('#bloc-modal-body').innerText()).toLowerCase();
    check(['what this bloc represents', 'key drivers', 'makeup and overlap', 'voting behavior', 'actual turnout', 'sources'].every(x => blocText.includes(x)), 'voter-bloc modal explains representation, drivers, makeup, voting behavior, sourced turnout, and sources');
    check((await pageF.locator('#bloc-modal-weight').innerText()).includes('not a population or turnout percentage') && await pageF.locator('#bloc-modal-body a[href^="http"]').count() > 0, 'voter-bloc modal distinguishes influence weight from population/turnout and supplies source links');
    await pageF.locator('#bloc-modal-close').click();

    // Campaign action independence and exact authored-quarter reset through real controls.
    check((await pageF.locator('#camp-status').innerText()).includes('one independent slot per calendar quarter'), 'Campaign UI explains independent per-action calendar-quarter slots');
    const ad = pageF.locator('#campaign-actions button').filter({ hasText: 'Ad Blitz' });
    const debate = pageF.locator('#campaign-actions button').filter({ hasText: 'Debate' });
    const adBefore = await state(pageF, () => ({ funds: window.POLISIM.state.funds, used: window.POLISIM.state.campaignUsed.ads || 0 }));
    await ad.click();
    const adAfter = await state(pageF, () => ({ funds: window.POLISIM.state.funds, used: window.POLISIM.state.campaignUsed.ads || 0, quarter: window.POLISIM.state.campaignLastQuarter.ads }));
    check(adAfter.funds === adBefore.funds - 25 && adAfter.used === adBefore.used + 1 && Number.isFinite(adAfter.quarter), 'Ad Blitz charges $25M once and records its authored calendar quarter');
    check(await ad.isDisabled() && !(await debate.isDisabled()), 'used Ad Blitz locks only itself while Debate remains independently available');
    const lockedCampaign = await state(pageF, () => JSON.stringify({ funds: window.POLISIM.state.funds, used: window.POLISIM.state.campaignUsed, last: window.POLISIM.state.campaignLastQuarter }));
    await ad.evaluate(el => el.click());
    check(await state(pageF, () => JSON.stringify({ funds: window.POLISIM.state.funds, used: window.POLISIM.state.campaignUsed, last: window.POLISIM.state.campaignLastQuarter })) === lockedCampaign, 'disabled same-quarter campaign control cannot charge funds or increment counters again');
    for (let advance = 0; advance < 3; advance++) {
      if (await state(pageF, () => window.ENGINE.campaignAvailability(window.POLISIM.state, 'ads').ok)) break;
      await pageF.locator('#btn-next').click();
      await pageF.waitForTimeout(120);
    }
    await mainTab(pageF, 'party');
    const adReset = await state(pageF, () => window.ENGINE.campaignAvailability(window.POLISIM.state, 'ads'));
    check(adReset.ok && adReset.quarterKey !== adAfter.quarter && !(await pageF.locator('#campaign-actions button').filter({ hasText: 'Ad Blitz' }).isDisabled()), 'Ad Blitz becomes available only after actual turn advancement reaches a new calendar quarter');

    // Desktop feed/Event Center geometry with a visible synthetic pending event.
    await state(pageF, () => {
      const st = window.POLISIM.state;
      st.pendingEvents = [{ id: 'browser_layout_event', title: 'Browser layout event', tier: 'standard', context: 'Geometry check only' }];
      window.LIVE_FEED.push(st, { lane: 'event', text: 'Browser layout feed item' });
    });
    await render(pageF);
    const geometry = await state(pageF, () => {
      const feed = document.querySelector('#live-feed-dock').getBoundingClientRect();
      const events = document.querySelector('#event-queue-panel').getBoundingClientRect();
      return { width: innerWidth, feed: { left: feed.left, right: feed.right, width: feed.width }, events: { left: events.left, right: events.right, width: events.width }, feedVisible: !document.querySelector('#live-feed-dock').classList.contains('hidden'), eventsVisible: !document.querySelector('#event-queue-panel').classList.contains('hidden') };
    });
    check(geometry.feedVisible && geometry.eventsVisible && geometry.feed.width > 0 && geometry.events.width > 0 && geometry.feed.left < geometry.width * 0.25 && geometry.events.left > geometry.width * 0.5 && geometry.feed.right <= geometry.events.left, 'desktop live feed is docked left and Event Center is docked right without overlap');
    await pageF.close();

    // Actual Realignment new-party Court nomination through the UI.
    const pageN = await context.newPage();
    pageN.on('pageerror', e => errors.push('N page: ' + e.message));
    pageN.on('console', m => { if (m.type() === 'error') errors.push('N console: ' + m.text()); });
    pageN.on('request', r => { if (/^https?:/i.test(r.url())) external.push(r.url()); });
    await pageN.goto(GAME);
    await pageN.waitForFunction(() => window.POLISIM && window.VNEXT_UI);
    await startScenario(pageN, 1);
    check(await state(pageN, () => window.POLISIM.state.playerParty === 'N'), 'Realignment starts the player on the N ballot line');
    await state(pageN, () => {
      const st = window.POLISIM.state;
      st.pc = 100;
      st.party.president = true;
      st.opposition.active = false;
      st.supremeCourt.justices[0].retired = true;
    });
    await campaign(pageN, 'court');
    await pageN.locator('#vnext-court-name').fill('Browser Centrist');
    await pageN.locator('[data-action="court-nominate"]').click();
    const nominated = await state(pageN, () => {
      const st = window.POLISIM.state;
      const j = st.supremeCourt.justices.find(x => x.name === 'Browser Centrist');
      return j && { party: j.appointedBy, ideology: j.ideology, active: st.supremeCourt.justices.filter(x => !x.retired).length, pc: st.pc };
    });
    check(nominated && nominated.party === 'N' && nominated.ideology >= 0.35 && nominated.ideology <= 0.65 && nominated.active === 9 && nominated.pc === 90, 'N Court UI fills one genuine vacancy with a centrist nominee and one PC charge');
    await pageN.close();

    check(errors.length === 0, 'zero browser/page console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
    check(external.length === 0, 'zero external network requests under file://' + (external.length ? ': ' + external.join(' | ') : ''));
  } catch (e) {
    failures.push('harness exception: ' + (e.stack || e.message));
  } finally {
    await browser.close();
  }

  console.log(results.join('\n'));
  console.log('\nBrowser checks: ' + (results.length - failures.length) + ' passed, ' + failures.length + ' failed.');
  if (failures.length) {
    console.error(failures.map(x => 'FAIL ' + x).join('\n'));
    process.exit(1);
  }
})();
