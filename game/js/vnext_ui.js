/* ============================================================================
   PoliSim-DBE vNext — vnext_ui.js (Campaign tab / vNext command center)
   Self-injecting: creates the "Campaign" tab + pane dynamically, hooks the
   render cycle via window.POLISIM, and exposes window.VNEXT_UI.
   ========================================================================== */
(function () {
  'use strict';

  /* ---- helpers ---- */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function f1(x) { return Number(x).toFixed(1); }
  function f2(x) { return Number(x).toFixed(2); }
  function money(bn) { return Math.abs(bn) >= 10000 ? '$' + f1(bn / 1000) + 'T' : '$' + Math.round(bn).toLocaleString() + 'bn'; }
  function kfmt(x) { return Math.round(x).toLocaleString(); }
  function pct(x) { return f1(x) + '%'; }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

  function getState() { return (window.POLISIM && window.POLISIM.state) ? window.POLISIM.state : null; }
  function getEngine() { return window.ENGINE || null; }
  function refresh() {
    if (window.POLISIM && window.POLISIM.render) window.POLISIM.render();
    else render();
  }
  function commit(res) {
    if (!res) return { ok: false, msg: 'Action unavailable.' };
    notify(res.msg || (res.ok ? 'Action completed.' : 'Action failed.'), res.ok ? 'ok' : 'bad');
    if (res.ok) refresh();
    return res;
  }
  function canExecutive(st) {
    return !!(st && !st.over && !(st.opposition && st.opposition.active) && !(st.party && st.party.president === false));
  }
  function canPartyAct(st) { return !!(st && !st.over); }
  function executiveNote(st) {
    return canExecutive(st) ? '' : 'Executive action unavailable while your party is in opposition.';
  }
  function makeInput(label, opts) {
    opts = opts || {};
    var wrap = el('label', 'vnext-field');
    wrap.appendChild(el('span', null, esc(label)));
    var input = el('input', 'vnext-input');
    input.type = opts.type || 'number';
    if (opts.id) input.id = opts.id;
    if (opts.value !== undefined) input.value = opts.value;
    if (opts.min !== undefined) input.min = opts.min;
    if (opts.max !== undefined) input.max = opts.max;
    if (opts.step !== undefined) input.step = opts.step;
    if (opts.placeholder) input.placeholder = opts.placeholder;
    if (opts.required) input.required = true;
    wrap.appendChild(input);
    return { wrap: wrap, input: input };
  }
  function makeSelect(label, options, opts) {
    opts = opts || {};
    var wrap = el('label', 'vnext-field');
    wrap.appendChild(el('span', null, esc(label)));
    var select = el('select', 'vnext-input');
    if (opts.id) select.id = opts.id;
    options.forEach(function (item) {
      var value = typeof item === 'string' ? item : item.value;
      var text = typeof item === 'string' ? item : item.label;
      var option = el('option', null, esc(text));
      option.value = value;
      select.appendChild(option);
    });
    if (opts.value !== undefined) select.value = opts.value;
    wrap.appendChild(select);
    return { wrap: wrap, select: select };
  }
  function actionButton(label, onClick, opts) {
    opts = opts || {};
    var b = el('button', 'vnext-btn' + (opts.primary ? ' vnext-btn-primary' : '') + (opts.danger ? ' vnext-btn-danger' : ''), esc(label));
    b.type = 'button';
    if (opts.id) b.id = opts.id;
    if (opts.action) b.dataset.action = opts.action;
    b.disabled = !!opts.disabled;
    if (opts.title) b.title = opts.title;
    b.addEventListener('click', onClick);
    return b;
  }
  function positiveNumber(input, allowZero) {
    var n = Number(input.value);
    return Number.isFinite(n) && (allowZero ? n >= 0 : n > 0) ? n : null;
  }
  function signed(x) { return (x > 0 ? '+' : '') + f2(x); }
  function playerParty(st) { return st && st.playerParty === 'N' ? 'N' : (st && st.playerParty === 'R' ? 'R' : 'D'); }
  function openMainTab(name) {
    var b = document.querySelector('#tabs .tab-btn[data-tab="' + name + '"]');
    if (b) b.click();
  }

  /* ---- notification ---- */
  var _statusTimer = null;
  function notify(msg, type) {
    var box = $('vnext-status');
    if (!box) return;
    box.textContent = msg;
    box.className = 'vnext-' + (type === 'ok' ? 'ok' : type === 'bad' ? 'bad' : '');
    box.classList.remove('vnext-hidden');
    clearTimeout(_statusTimer);
    _statusTimer = setTimeout(function () { box.classList.add('vnext-hidden'); }, 4000);
  }

  /* ---- DOM injection ---- */
  var _injected = false;
  function injectTab() {
    if (_injected) return;
    _injected = true;

    // Inject CSS link if not already present
    if (!document.querySelector('link[href*="vnext_ui.css"]')) {
      var cssLink = el('link');
      cssLink.rel = 'stylesheet';
      cssLink.href = 'css/vnext_ui.css';
      document.head.appendChild(cssLink);
    }

    var tabs = $('tabs');
    var main = document.querySelector('main');
    if (!tabs || !main) return;

    // tab button
    var btn = el('button', 'tab-btn', '<span class="tab-full">Campaign</span><span class="tab-short">Camp</span>');
    btn.dataset.tab = 'vnext';
    tabs.appendChild(btn);

    // tab pane
    var pane = el('section', 'tab-pane hidden');
    pane.id = 'tab-vnext';
    pane.innerHTML =
      '<div class="vnext-subnav" id="vnext-subnav"></div>' +
      '<div id="vnext-content"></div>';
    main.appendChild(pane);

    // status toast
    var status = el('div', 'vnext-hidden');
    status.id = 'vnext-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    document.body.appendChild(status);

    // subnav buttons
    var sn = $('vnext-subnav');
    Object.keys(SUBVIEWS).forEach(function (k) {
      var b = el('button', k === _currentSubview ? 'active' : '', SUBVIEWS[k].name);
      b.dataset.view = k;
      b.title = SUBVIEWS[k].description || SUBVIEWS[k].name;
      b.setAttribute('aria-label', SUBVIEWS[k].name + ': ' + (SUBVIEWS[k].description || ''));
      b.addEventListener('click', function () {
        _currentSubview = k;
        Array.from(sn.children).forEach(function (c) { c.classList.toggle('active', c.dataset.view === k); });
        render();
      });
      sn.appendChild(b);
    });

    // click on the vnext tab button → render
    btn.addEventListener('click', function () { render(); });
  }

  /* ---- render hook ---- */
  var _hooked = false;
  function hookRender() {
    if (_hooked) return;
    var check = setInterval(function () {
      if (window.POLISIM && window.POLISIM.render) {
        clearInterval(check);
        _hooked = true;
        var orig = window.POLISIM.render;
        window.POLISIM.render = function () {
          var r = orig.apply(this, arguments);
          if (window.VNEXT_UI) window.VNEXT_UI.render();
          return r;
        };
        window.VNEXT_UI.render();
      }
    }, 80);
  }

  /* ---- sub-view router ---- */
  var _currentSubview = 'overview';
  var SUBVIEWS = {
    overview: { name: 'Overview', description: 'Start here: power, party control, campaign workflow, and links to the rest of the game.', render: renderOverview },
    states:   { name: 'States', description: 'Inspect state support and make regional decisions before elections; changes are not national duplicates.', render: renderStates },
    court:    { name: 'Court', description: 'Review vacancies, nominations, rulings, and modifiers. Court PAC modifiers affect external receipts only.', render: renderCourt },
    sectors:  { name: 'Sectors', description: 'Review sector conditions and choose targeted actions; check costs and delayed effects before committing.', render: renderSectors },
    finance:  { name: 'Finance', description: 'Manage firewalled campaign/PAC money, establish Treasury, issue debt, make SWF transfers, and review acquisitions.', render: renderFinance },
    bigcycle: { name: 'Big Cycle', description: 'Read the authoritative long-cycle indicators and drivers; this is a diagnostic view, not a separate simulation.', render: renderBigCycle },
    compass:  { name: 'Compass', description: 'Inspect the coalition and policy position produced by your choices; use it to understand voter alignment.', render: renderCompass },
    rival:    { name: 'Rival', description: 'Initialize and monitor the opposition rival, its strategy, and electoral pressure.', render: renderRival }
  };

  function render() {
    var pane = $('tab-vnext');
    if (!pane || pane.classList.contains('hidden')) return;
    var st = getState();
    var box = $('vnext-content');
    if (!box) return;
    box.innerHTML = '';
    var subnav = $('vnext-subnav');
    if (subnav) Array.from(subnav.children).forEach(function (button) {
      button.classList.toggle('active', button.dataset.view === _currentSubview);
    });
    var fn = SUBVIEWS[_currentSubview];
    if (fn && fn.render && _currentSubview !== 'overview') {
      var guide = el('details', 'vnext-disclosure vnext-view-guide');
      guide.appendChild(el('summary', null, 'How to use ' + esc(fn.name)));
      guide.appendChild(el('p', 'vnext-note', esc(fn.description)));
      box.appendChild(guide);
    }
    if (fn && fn.render) fn.render(st, box);
  }

  /* ========================================================================
     1) OVERVIEW
     ======================================================================== */
  function renderCampaignGuide() {
    var guide = el('details', 'vnext-card campaign-guide');
    guide.open = true;
    guide.appendChild(el('summary', null, 'Campaign quick start & complete workflow'));
    var body = el('div', 'cg-body');
    body.appendChild(el('p', 'vnext-note', 'The Campaign tab manages politics and accounts; it does not replace Acts, the federal Budget & Tax ledger, or weekly decisions.'));
    var steps = el('ol', 'vnext-guide-list');
    [
      '<b>1. Check power and timing.</b> Overview shows your era, party, presidency, and opposition status. Executive actions require governing authority; party campaign actions remain available in opposition.',
      '<b>2. Resolve decisions.</b> Open the Event Center and respond to the pending card before advancing. Read its provenance and sources: real historical anchors, counterfactual weekly responses, authored briefings, and projections are different evidence classes.',
      '<b>3. Build a governing program.</b> In the main Acts tab, spend PC on Acts and inspect implementation lag, upkeep, consolidation, evidence, voter shifts, and metric effects. New programs such as Pre-K are Acts, not free Budget-sector add-ons.',
      '<b>4. Set Budget & Tax.</b> Use the main Budget & Tax editor for taxes and spending. A VAT Tax Rebalance progressively replaces non-VAT instruments; inspect the synchronized ledger before and after enactment.',
      '<b>5. Campaign by geography.</b> States shows regional support and decisions. Rival shows opposition pressure. Court covers nominations and rulings. Compass explains coalition alignment; Big Cycle explains structural conditions.',
      '<b>6. Keep money firewalled.</b> Finance → Conversions covers campaign resources. Finance → Super PACs creates committees, accepts capped external receipts, and makes non-coordinated expenditures. Caps are scenario safeguards, not real US statutory limits.',
      '<b>7. Establish Treasury before using public cash.</b> Finance → Treasury creates the account. It automatically reconciles federal net cash flow each turn. To add cash immediately, issue debt (cash and federal debt rise equally) or distribute existing SWF cash; campaign/PAC transfers are rejected.',
      '<b>8. Review effects, then advance.</b> Check voters, legitimacy, metrics, debt, account balances, and delayed outcomes. Advance one turn only when ready. Use the game’s Save/Export controls regularly; export/import preserves deterministic continuation.'
    ].forEach(function (html) { steps.appendChild(el('li', null, html)); });
    body.appendChild(steps);
    var links = el('div', 'vnext-action-grid');
    links.appendChild(actionButton('Open Acts', function () { openMainTab('acts'); }, { action: 'guide-open-acts' }));
    links.appendChild(actionButton('Open Budget & Tax', function () { openMainTab('budget'); }, { action: 'guide-open-budget' }));
    links.appendChild(actionButton('Open Finance', function () { _currentSubview = 'finance'; render(); }, { action: 'guide-open-finance', primary: true }));
    body.appendChild(links);
    guide.appendChild(body);
    return guide;
  }

  function renderOverview(st, box) {
    if (!st) { box.appendChild(el('p', 'vnext-note', 'Start a game to see campaign data.')); return; }
    box.appendChild(renderCampaignGuide());

    var grid = el('div', 'vnext-grid-2');

    // Campaign card
    var ccard = el('div', 'vnext-card');
    ccard.appendChild(el('h3', null, 'Continuous Campaign'));
    if (st.campaign) {
      var cam = st.campaign;
      ccard.appendChild(el('p', null,
        '<b>Era:</b> ' + esc(cam.era) + '<br>' +
        '<b>Seed:</b> ' + esc(cam.seed) + '<br>' +
        '<b>Turns:</b> ' + st.turn + ' · ' + st.year + ' Q' + st.quarter + '<br>' +
        '<b>Boundaries:</b> ' + cam.boundaries.length + ' recorded'));
      if (window.CAMPAIGN_STATE) {
        var ps = window.CAMPAIGN_STATE.currentPowerState(st);
        ccard.appendChild(el('p', null, '<b>Power state:</b> <span class="vnext-chip">' + esc(ps) + '</span>'));
      }
    } else {
      ccard.appendChild(el('p', 'vnext-note', 'Campaign shell not initialized (legacy game).'));
    }
    grid.appendChild(ccard);

    // Party card
    var pcard = el('div', 'vnext-card');
    pcard.appendChild(el('h3', null, 'Party Control'));
    if (st.party) {
      var p = st.party;
      pcard.appendChild(el('p', null,
        '<b>White House:</b> ' + (p.president ? 'Held' : 'Lost') + '<br>' +
        '<b>House:</b> ' + Math.round(p.house) + '/435<br>' +
        '<b>Senate:</b> ' + Math.round(p.senate) + '/100<br>' +
        '<b>Governors:</b> ' + Math.round(p.governors) + '/50'));
      var E = getEngine();
      if (E && (E.nextPresElectionFor || E.nextPresElection)) {
        var nextTurn = E.nextPresElectionFor ? E.nextPresElectionFor(st, st.turn) : E.nextPresElection(st.turn);
        pcard.appendChild(el('p', 'vnext-note', 'Next presidential: turn ' + nextTurn));
      }
    }
    grid.appendChild(pcard);

    // Key metrics
    var mcard = el('div', 'vnext-card');
    mcard.appendChild(el('h3', null, 'Key Metrics'));
    mcard.appendChild(metricBar('Legitimacy', st.legitimacy, 100, st.legitimacy <= 25));
    mcard.appendChild(metricBar('Sentiment', st.sentiment, 100, st.sentiment <= 30));
    mcard.appendChild(metricBar('PC', st.pc, 200));
    mcard.appendChild(metricBar('Funds', st.funds, 500));
    grid.appendChild(mcard);

    // Determinants snapshot
    var dcard = el('div', 'vnext-card');
    dcard.appendChild(el('h3', null, 'Determinants Snapshot'));
    var E = getEngine();
    if (E && E.DET_IDS) {
      E.DET_IDS.slice(0, 4).forEach(function (d) {
        dcard.appendChild(metricBar(d, st.det[d], 100, st.det[d] < 40));
      });
    }
    grid.appendChild(dcard);

    box.appendChild(grid);
    renderOpposition(st, box);
    renderAttribution(st, box);
    renderDelayedOutcomes(st, box);
    renderMediaControl(st, box);
  }

  function metricBar(label, val, max, warn) {
    var row = el('div', 'vnext-bar-row');
    row.appendChild(el('span', null, esc(label)));
    var track = el('div', 'vnext-bar-track');
    var fill = el('div', 'vnext-bar-fill' + (warn ? ' vnext-neg' : ''));
    fill.style.width = Math.max(0, Math.min(100, (val / max) * 100)) + '%';
    track.appendChild(fill);
    row.appendChild(track);
    row.appendChild(el('span', 'vnext-bar-val', f1(val)));
    return row;
  }

  function renderOpposition(st, box) {
    var OP = window.OPPOSITION;
    if (!OP || !st.opposition) return;
    var card = el('div', 'vnext-card');
    card.id = 'vnext-opposition';
    var active = !!st.opposition.active;
    card.appendChild(el('h3', null, active ? 'Opposition Command' : 'Return-to-Power Record'));
    var rp = st.opposition.returnPath || {};
    card.appendChild(el('p', null,
      '<b>Status:</b> ' + (active ? 'Outside the White House — party institutions remain playable' : 'Governing') + '<br>' +
      '<b>Momentum:</b> ' + f1(rp.momentum || 0) + '/100 · <b>Obstruction:</b> ' + f1(st.opposition.obstructionLevel || 0) + '/10<br>' +
      '<b>AI administration legitimacy:</b> ' + f1(st.opposition.aiAdmin ? st.opposition.aiAdmin.legitimacy : 50) + '/100'));
    if (!active) {
      card.appendChild(el('p', 'vnext-note', 'Loss of the presidency activates bargaining, oversight, obstruction, amendments, court challenges, and state laboratories without resetting the campaign.'));
      box.appendChild(card);
      return;
    }
    var defs = OP.OPPOSITION_ACTIONS || {};
    var statePick = makeSelect('State Laboratory target', Object.keys(st.states || {}).sort(), { id: 'vnext-opposition-state' });
    card.appendChild(statePick.wrap);
    var grid = el('div', 'vnext-action-grid');
    Object.keys(defs).forEach(function (id) {
      var def = defs[id];
      var item = el('div', 'vnext-action');
      item.appendChild(el('h4', null, esc(def.name) + ' · ' + def.pc + ' PC'));
      item.appendChild(el('p', null, esc(def.blurb)));
      var available = OP.canUseOppositionAction(st, id) && !st.over;
      var cd = st.opposition.actionCooldowns && st.opposition.actionCooldowns[id];
      var now = st.elapsedYears !== undefined ? st.elapsedYears : st.turn * 0.25;
      var title = available ? def.blurb : (cd > now ? 'Cooldown: ' + f2(cd - now) + ' years remaining' : 'Requires opposition status and sufficient PC.');
      item.appendChild(actionButton('Execute ' + def.name, function () {
        var target = id === 'state_lab' ? statePick.select.value : null;
        var res = OP.applyOppositionAction(st, id, target);
        if (res.ok && res.result && res.result.outcome) res.msg += ' ' + res.result.outcome;
        commit(res);
      }, { action: 'opposition-' + id, disabled: !available, title: title }));
      grid.appendChild(item);
    });
    card.appendChild(grid);
    var history = (st.opposition.actionsTaken || []).slice(-6).reverse();
    if (history.length) {
      card.appendChild(el('h4', null, 'Recent opposition actions'));
      var log = el('div', 'vnext-log');
      history.forEach(function (r) {
        log.appendChild(el('div', 'vnext-log-item', 'T' + r.turn + ' · ' + esc((defs[r.action] || {}).name || r.action) + (r.target ? ' · ' + esc(r.target) : '') + (r.outcome ? ' · ' + esc(r.outcome) : '')));
      });
      card.appendChild(log);
    }
    box.appendChild(card);
  }

  function renderAttribution(st, box) {
    if (!window.ATTRIBUTION) return;
    var card = el('div', 'vnext-card');
    card.id = 'vnext-attribution';
    card.appendChild(el('h3', null, 'Outcome Attribution'));
    var metrics = ['growth', 'unemployment', 'inflation', 'debt_gdp', 'sentiment', 'homelessness', 'overdoses', 'incarcerated'];
    var picker = makeSelect('Metric', metrics, { id: 'vnext-attribution-metric', value: 'growth' });
    card.appendChild(picker.wrap);
    var result = el('div');
    card.appendChild(result);
    function draw() {
      result.innerHTML = '';
      var data = window.ATTRIBUTION.explanationCard(st, picker.select.value);
      if (!data) {
        result.appendChild(el('p', 'vnext-note', 'Advance one turn to generate a domestic / external / cyclical decomposition.'));
        return;
      }
      result.appendChild(el('p', null, '<b>Turn ' + data.turn + ' total change:</b> ' + signed(data.total) + ' · <span class="vnext-chip">' + esc(data.confidence) + '</span>'));
      var max = Math.max(0.001, Math.abs(data.total), ...data.bars.map(function (b) { return Math.abs(b.value); }));
      data.bars.forEach(function (b) {
        var row = el('div', 'vnext-attr-bar');
        row.appendChild(el('span', 'vnext-attr-label', esc(b.label)));
        var track = el('div', 'vnext-attr-track');
        var fill = el('div', 'vnext-attr-fill');
        fill.style.width = Math.max(1, Math.abs(b.value) / max * 100) + '%';
        fill.style.background = b.value < 0 ? 'var(--ps-negative)' : 'var(--ps-positive)';
        track.appendChild(fill);
        row.appendChild(track);
        row.appendChild(el('span', 'vnext-bar-val', signed(b.value)));
        result.appendChild(row);
      });
      result.appendChild(el('p', 'vnext-note', esc(data.note)));
    }
    picker.select.addEventListener('change', draw);
    draw();
    box.appendChild(card);
  }

  var _seenMaterializedOutcomes = null;
  function relatedOutcomeNews(st, rec) {
    var hay = String(rec.causeId + ' ' + rec.metric).toLowerCase().split(/[^a-z0-9]+/).filter(function (x) { return x.length > 3; });
    return (st.newsLog || []).slice().reverse().filter(function (n) {
      var text = String(n.text || '').toLowerCase();
      return hay.some(function (word) { return text.indexOf(word) >= 0; });
    }).slice(0, 3);
  }
  function renderDelayedOutcomes(st, box) {
    if (!window.DELAYED_OUTCOMES) return;
    var DO = window.DELAYED_OUTCOMES;
    var records = st.delayedOutcomes || [];
    var materialized = records.filter(function (r) { return r.materialized; }).map(function (r) { return r.id; });
    if (_seenMaterializedOutcomes === null) _seenMaterializedOutcomes = materialized;
    else {
      var fresh = records.filter(function (r) { return r.materialized && _seenMaterializedOutcomes.indexOf(r.id) < 0; });
      if (fresh.length) {
        var latest = fresh[fresh.length - 1];
        notify('Delayed result: ' + latest.description + ' (' + latest.causeId + ' → ' + latest.metric + ').', 'ok');
      }
      _seenMaterializedOutcomes = materialized;
    }
    var card = el('div', 'vnext-card');
    card.id = 'vnext-delayed-outcomes';
    card.appendChild(el('h3', null, 'Delayed Decisions & Results'));
    if (!records.length) {
      card.appendChild(el('p', 'vnext-note', 'Acts and budget decisions with delayed effects will appear here with their onset, peak, end, causes, and related feed entries.'));
      box.appendChild(card);
      return;
    }
    var ordered = records.slice().sort(function (a, b) {
      var aActive = st.turn >= a.onsetTurn && st.turn <= a.endTurn ? 0 : 1;
      var bActive = st.turn >= b.onsetTurn && st.turn <= b.endTurn ? 0 : 1;
      return aActive - bActive || a.onsetTurn - b.onsetTurn || String(a.id).localeCompare(String(b.id));
    }).slice(0, 14);
    ordered.forEach(function (rec) {
      var active = st.turn >= rec.onsetTurn && st.turn <= rec.endTurn;
      var status = st.turn < rec.onsetTurn ? 'Scheduled' : active ? 'Active' : 'Ended';
      var effect = DO.effectAt(rec, st.turn);
      var item = el('details', 'vnext-outcome' + (active ? ' active' : ''));
      var summary = el('summary', null,
        '<span class="vnext-chip">' + status + '</span> <b>' + esc(rec.causeId) + ' → ' + esc(rec.metric) + '</b> · current ' + signed(effect));
      item.appendChild(summary);
      item.appendChild(el('p', null, esc(rec.description || 'Modeled delayed outcome')));
      item.appendChild(el('p', 'vnext-note',
        'Onset T' + rec.onsetTurn + (rec.onsetDate ? ' · ' + esc(String(rec.onsetDate).slice(0, 10)) : '') +
        ' · peak T' + rec.peakTurn + ' · end T' + rec.endTurn + '<br>' +
        'Peak effect ' + signed(rec.effectAtPeak) + ' · ' + esc(rec.effectShape) + ' · confidence: ' + esc(rec.confidence)));
      var related = relatedOutcomeNews(st, rec);
      if (related.length) {
        var log = el('div', 'vnext-log');
        related.forEach(function (n) { log.appendChild(el('div', 'vnext-log-item', 'T' + n.turn + ' · ' + esc(n.lane) + ' · ' + esc(n.text))); });
        item.appendChild(log);
      } else item.appendChild(el('p', 'vnext-note', 'No directly matching news/social entry yet; the cause remains linked by ID for later feed and report entries.'));
      card.appendChild(item);
    });
    box.appendChild(card);
  }

  function renderMediaControl(st, box) {
    var MC = window.MEDIA_CONTROL;
    if (!MC) return;
    var card = el('div', 'vnext-card');
    card.id = 'vnext-media-control';
    card.appendChild(el('h3', null, 'Owned-Media Suppression'));
    var status = MC.status(st);
    card.appendChild(el('p', null,
      '<b>Heat:</b> ' + f2(status.heat) + ' · <b>Reach:</b> ' + Math.round(status.reachUsed * 100) + '% / ' + Math.round(status.reachCap * 100) + '%<br>' +
      '<b>Attempts:</b> ' + status.attemptsCount + ' · <b>Voter memories:</b> ' + status.memoryCount));
    card.appendChild(el('p', 'vnext-note', 'Costs 5 PC and $8M per attempt. Suppression is never guaranteed, reach is bounded, repeated attempts lose effectiveness, and failure or exposure can damage trust.'));
    var stories = [];
    var news = st.newsLog || [];
    for (var i = Math.max(0, news.length - 60); i < news.length; i++) {
      var n = news[i];
      if (!n || !n.text) continue;
      stories.push({ value: 'news_' + n.turn + '_' + n.lane + '_' + i, label: 'T' + n.turn + ' · ' + n.lane + ' · ' + String(n.text).slice(0, 90) });
    }
    stories.reverse();
    if (!stories.length) {
      card.appendChild(el('p', 'vnext-note', 'No news or social story is available to target yet.'));
      box.appendChild(card);
      return;
    }
    var picker = makeSelect('Target story', stories, { id: 'vnext-media-target' });
    card.appendChild(picker.wrap);
    var chance = el('p', 'vnext-note');
    card.appendChild(chance);
    function updateChance() { chance.textContent = 'Current modeled success rate: ' + Math.round(MC.successRate(st, picker.select.value) * 100) + '%.'; }
    picker.select.addEventListener('change', updateChance);
    updateChance();
    card.appendChild(actionButton('Attempt deletion / suppression', function () {
      commit(MC.attemptDelete(st, picker.select.value));
    }, { action: 'media-delete', danger: true, disabled: !canPartyAct(st) || st.pc < MC.CONFIG.deleteCostPc || st.funds < MC.CONFIG.deleteCostFunds, title: 'Owned-media action; failure and exposure remain possible.' }));
    if (status.lastAttempt) {
      card.appendChild(el('p', 'vnext-note', 'Latest: ' + esc(status.lastAttempt.target) + ' · ' + (status.lastAttempt.success ? 'suppressed within owned channels' : 'failed') + ' · draw ' + status.lastAttempt.draw + ' vs rate ' + status.lastAttempt.rate + '.'));
    }
    box.appendChild(card);
  }

  /* ========================================================================
     2) STATES
     ======================================================================== */
  function renderStates(st, box) {
    if (!st) { box.appendChild(el('p', 'vnext-note', 'Start a game to see state data.')); return; }
    var S = window.STATES;
    var EC = window.ELECTORAL_COLLEGE;
    if (!S || !st.states) {
      box.appendChild(el('p', 'vnext-note', 'State layer not loaded.'));
      return;
    }

    var wrap = el('div', 'vnext-card');
    wrap.appendChild(el('h3', null, '50 States + DC'));

    // search
    var search = el('input', 'vnext-search');
    search.placeholder = 'Search states…';
    search.type = 'text';
    wrap.appendChild(search);

    // table
    var tw = el('div', 'vnext-table-wrap');
    var tbl = el('table', 'vnext-table');
    tbl.innerHTML = '<thead><tr><th>State</th><th>Lean</th><th>Gov</th><th>EV</th><th>Unemp</th><th>Income</th></tr></thead>';
    var tbody = el('tbody');
    var ids = S.STATE_NAMES || Object.keys(st.states).sort();
    ids.forEach(function (id) {
      var s = st.states[id];
      if (!s) return;
      var tr = el('tr');
      var leanCls = s.lean > 2 ? 'text-teal-700' : s.lean < -2 ? 'text-red-700' : 'text-stone-500';
      tr.innerHTML = '<td><b>' + esc(id) + '</b></td>' +
        '<td class="' + leanCls + '">' + (s.lean > 0 ? '+' : '') + f1(s.lean) + '</td>' +
        '<td>' + esc(s.governorParty) + '</td>' +
        '<td>' + s.electoralVotes + '</td>' +
        '<td>' + f1(s.metrics.unemployment) + '%</td>' +
        '<td>$' + kfmt(s.metrics.median_income) + '</td>';
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody);
    tw.appendChild(tbl);
    wrap.appendChild(tw);

    // search filter
    search.addEventListener('input', function () {
      var q = search.value.toLowerCase();
      Array.from(tbody.children).forEach(function (tr) {
        tr.style.display = tr.textContent.toLowerCase().indexOf(q) >= 0 ? '' : 'none';
      });
    });

    box.appendChild(wrap);

    // Electoral College preview
    if (EC) {
      var ecard = el('div', 'vnext-card');
      ecard.appendChild(el('h3', null, 'Electoral College Preview'));
      var E = getEngine();
      var appr = E && typeof E.weightedApproval === 'function' ? E.weightedApproval(st) : 50;
      var result = EC.runElectoralCollege(st, appr);
      ecard.appendChild(el('p', null,
        '<b>Democrat EV:</b> ' + result.totalD + '<br>' +
        '<b>Republican EV:</b> ' + result.totalR + '<br>' +
        (playerParty(st) === 'N' || result.totalN ? '<b>New party EV:</b> ' + (result.totalN || 0) + '<br>' : '') +
        '<b>Your ballot line (' + playerParty(st) + '):</b> ' + (result.playerEV || 0) + ' EV<br>' +
        '<b>Winner:</b> <span class="vnext-chip">' + esc(result.winner || 'NO MAJORITY') + '</span>'));
      ecard.appendChild(el('p', 'vnext-note', 'Pure preview: no nominees, delegations, or election results are persisted until the statutory election turn. 270 EV wins outright; otherwise House state delegations decide.'));

      // House + Senate
      var house = EC.runHouseElection(st);
      var senate = EC.runSenateElection(st);
      ecard.appendChild(el('p', null,
        '<b>House:</b> D ' + house.seatsD + ' · R ' + house.seatsR + (playerParty(st) === 'N' || house.seatsN ? ' · N ' + (house.seatsN || 0) : '') + '<br>' +
        '<b>Senate:</b> D ' + senate.seatsD + ' · R ' + senate.seatsR + (playerParty(st) === 'N' || senate.seatsN ? ' · N ' + (senate.seatsN || 0) : '') +
        (senate.classUp ? ' (Class ' + senate.classUp + ' up)' : '')));

      box.appendChild(ecard);
    }
    renderRegionalDecisions(st, box);
    renderCandidatePreview(st, box);
  }

  function renderRegionalDecisions(st, box) {
    var card = el('div', 'vnext-card');
    card.id = 'vnext-regional-decisions';
    card.appendChild(el('h3', null, 'Regional Decisions'));
    var active = (st.stateEvents || []).filter(function (e) { return !e.resolved; });
    if (!active.length) {
      card.appendChild(el('p', 'vnext-note', 'No unresolved regional event. Reactive state events appear during play; a decision resolves the latest active event for the selected state.'));
    } else {
      var current = active[active.length - 1];
      card.appendChild(el('p', null, '<b>' + esc(current.event.name) + '</b> · ' + esc((current.event.regions || []).join(', ')) + ' · reported T' + current.turn));
      var statePick = makeSelect('Responding state', Object.keys(st.states || {}).sort(), { id: 'vnext-regional-state' });
      card.appendChild(statePick.wrap);
      var actions = el('div', 'vnext-button-row');
      [
        { id: 'support_relief', label: 'Support relief · 3 PC + $5M' },
        { id: 'local_reject', label: 'Leave to local response' },
        { id: 'fiscal_intervention', label: 'Fiscal intervention · 6 PC + $15M' }
      ].forEach(function (a) {
        actions.appendChild(actionButton(a.label, function () {
          commit(window.STATES.applyRegionalDecision(st, statePick.select.value, a.id));
        }, { action: 'regional-' + a.id, disabled: !canPartyAct(st), primary: a.id === 'support_relief' }));
      });
      card.appendChild(actions);
    }
    var recent = (st.stateEvents || []).filter(function (e) { return e.resolved; }).slice(-5).reverse();
    if (recent.length) {
      card.appendChild(el('h4', null, 'Recent decisions'));
      var log = el('div', 'vnext-log');
      recent.forEach(function (e) { log.appendChild(el('div', 'vnext-log-item', 'T' + e.turn + ' · ' + esc(e.event.name) + ' · ' + esc(e.decision))); });
      card.appendChild(log);
    }
    box.appendChild(card);
  }

  function renderCandidatePreview(st, box) {
    var C = window.CANDIDATES;
    if (!C) return;
    var card = el('div', 'vnext-card');
    card.id = 'vnext-candidate-preview';
    card.appendChild(el('h3', null, 'Celebrity ↔ Expert Nominee Preview'));
    card.appendChild(el('p', 'vnext-note', 'Pure what-if preview. Candidate attributes and bounded office weights are shown for every ballot line; rendering never persists nominees.'));
    var form = el('div', 'vnext-form-row');
    var office = makeSelect('Office', [
      { value: 'president', label: 'President' }, { value: 'senator', label: 'Senator' },
      { value: 'governor', label: 'Governor' }, { value: 'house', label: 'House' }
    ], { id: 'vnext-candidate-office' });
    var year = makeInput('Election year', { id: 'vnext-candidate-year', value: st.year, min: 2008, max: 2100, step: 1 });
    form.appendChild(office.wrap); form.appendChild(year.wrap);
    card.appendChild(form);
    var results = el('div');
    card.appendChild(results);
    function draw() {
      results.innerHTML = '';
      var yr = Math.round(Number(year.input.value));
      if (!Number.isFinite(yr) || yr < 1) { results.appendChild(el('p', 'vnext-note', 'Enter a valid election year.')); return; }
      var nominees = C.getRaceCandidates(st, office.select.value, yr) || {};
      var tbl = el('table', 'vnext-table');
      tbl.innerHTML = '<thead><tr><th>Party</th><th>Nominee</th><th>Score</th><th>Celebrity</th><th>Expertise</th><th>Experience</th><th>Recognition</th><th>Debate</th><th>Governance</th></tr></thead>';
      var body = el('tbody');
      Object.keys(nominees).forEach(function (party) {
        var c = nominees[party];
        var tr = el('tr');
        tr.innerHTML = '<td><b>' + esc(party) + '</b>' + (party === playerParty(st) ? ' · you' : '') + '</td><td>' + esc(c.name) + '</td><td>' + f2(C.candidateScore(c, office.select.value)) + '</td><td>' + f2(c.celebrity) + '</td><td>' + f2(c.expertise) + '</td><td>' + c.experience + ' yrs</td><td>' + f2(c.recognition) + '</td><td>' + f2(c.debate) + '</td><td>' + f2(c.governance) + '</td>';
        body.appendChild(tr);
      });
      tbl.appendChild(body);
      var wrap = el('div', 'vnext-table-wrap'); wrap.appendChild(tbl); results.appendChild(wrap);
    }
    office.select.addEventListener('change', draw);
    year.input.addEventListener('input', draw);
    draw();
    box.appendChild(card);
  }

  /* ========================================================================
     3) COURT
     ======================================================================== */
  function renderCourt(st, box) {
    if (!st) { box.appendChild(el('p', 'vnext-note', 'Start a game to see court data.')); return; }
    var SC = window.SUPREME_COURT;
    if (!SC) { box.appendChild(el('p', 'vnext-note', 'Supreme Court module not loaded.')); return; }
    if (!st.supremeCourt) SC.initCourt(st);

    var wrap = el('div', 'vnext-card');
    wrap.appendChild(el('h3', null, 'Supreme Court'));

    var active = st.supremeCourt.justices.filter(function (j) { return !j.retired; });
    var avgIdeo = SC.courtIdeology(st);
    wrap.appendChild(el('p', null,
      '<b>Active justices:</b> ' + active.length + '/9<br>' +
      '<b>Avg ideology:</b> ' + f2(avgIdeo) + ' (0=liberal, 1=conservative)'));

    active.forEach(function (j) {
      var row = el('div', 'vnext-bar-row');
      row.style.gridTemplateColumns = '10rem 1fr 3rem';
      row.appendChild(el('span', null, esc(j.name) + ' <span class="text-stone-400">(' + j.appointedBy + ' ' + j.year + ')</span>'));
      var track = el('div', 'vnext-bar-track');
      var fill = el('div', 'vnext-bar-fill' + (j.ideology > 0.6 ? ' vnext-neg' : j.ideology < 0.4 ? '' : ' vnext-warn'));
      fill.style.width = (j.ideology * 100) + '%';
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(el('span', 'vnext-bar-val', f2(j.ideology)));
      wrap.appendChild(row);
    });

    // Vacancy-aware nomination form. Retirement remains an engine event, not a player button.
    var vacancy = active.length < SC.COURT_SIZE;
    wrap.appendChild(el('h4', null, vacancy ? 'Vacancy nomination' : 'No vacancy'));
    var name = makeInput('Nominee name', { id: 'vnext-court-name', type: 'text', placeholder: 'Full name', required: true });
    wrap.appendChild(name.wrap);
    wrap.appendChild(el('p', 'vnext-note', 'Appointing party: <b>' + playerParty(st) + '</b> · 10 PC. Independent N nominees use a bounded centrist ideology model. Only a genuine vacancy can be filled.'));
    var nomBtn = actionButton('Confirm nomination', function () {
      commit(SC.nominateJustice(st, name.input.value, playerParty(st)));
    }, { action: 'court-nominate', primary: true, disabled: !vacancy || !canExecutive(st) || st.pc < SC.NOMINATION_PC, title: vacancy ? executiveNote(st) || 'Fill the recorded vacancy.' : 'The Court has nine active justices.' });
    wrap.appendChild(nomBtn);

    var cases = (st.supremeCourt.cases || []).slice(-6).reverse();
    if (cases.length) {
      wrap.appendChild(el('h4', null, 'Recent decisions & appointment provenance'));
      cases.forEach(function (c) {
        var detail = el('details', 'vnext-outcome');
        detail.appendChild(el('summary', null, '<b>' + c.year + ' · ' + esc(c.title) + '</b> · ' + esc(c.ruling)));
        detail.appendChild(el('p', 'vnext-note', esc(c.explanation)));
        var votes = el('div', 'vnext-log');
        (c.votes || []).forEach(function (v) {
          votes.appendChild(el('div', 'vnext-log-item', esc(v.name) + ' · appointed ' + esc(v.appointedBy) + ' · ideology ' + f2(v.ideology) + ' · ' + esc(v.vote)));
        });
        detail.appendChild(votes);
        wrap.appendChild(detail);
      });
    }
    box.appendChild(wrap);
  }

  /* ========================================================================
     4) SECTORS
     ======================================================================== */
  function renderSectors(st, box) {
    if (!st) { box.appendChild(el('p', 'vnext-note', 'Start a game to see sector data.')); return; }
    var SM = window.SECTOR_MATRIX;
    if (!SM) { box.appendChild(el('p', 'vnext-note', 'Sector matrix module not loaded.')); return; }
    SM.initState(st);

    var wrap = el('div', 'vnext-card');
    wrap.appendChild(el('h3', null, 'Sector Ownership Matrix'));
    wrap.appendChild(el('p', 'vnext-note', 'Transition sectors between Private → Regulated → Public → State. Each shift costs PC and moves compass axes. These are executive Acts and are locked during opposition.'));

    SM.SECTORS.forEach(function (sec) {
      var cur = st.sectorOwnership[sec.id];
      var row = el('div', 'vnext-gauge-row');
      row.appendChild(el('span', null, esc(sec.name)));

      var states = SM.STATES;
      var track = el('div', 'vnext-gauge-track');
      var fill = el('div', 'vnext-gauge-fill');
      var idx = states.indexOf(cur);
      fill.style.width = ((idx + 1) / states.length * 100) + '%';
      track.appendChild(fill);
      row.appendChild(track);

      row.appendChild(el('span', 'vnext-bar-val', esc(cur)));
      wrap.appendChild(row);

      // transition buttons
      var acts = el('div', 'flex flex-wrap gap-1 mb-2');
      states.forEach(function (s) {
        if (s === cur) return;
        var b = el('button', 'vnext-btn', '→ ' + esc(s));
        b.type = 'button';
        b.dataset.action = 'sector-' + sec.id + '-' + s;
        var tc = SM.transitionCost(st, sec.id, s);
        b.title = tc.ok ? 'Cost: ' + tc.cost + ' PC' : tc.msg;
        b.disabled = !tc.ok || !canExecutive(st);
        b.addEventListener('click', function () {
          if (!canExecutive(st)) { notify(executiveNote(st), 'bad'); return; }
          commit(SM.transition(st, sec.id, s));
        });
        acts.appendChild(b);
      });
      wrap.appendChild(acts);
    });

    // Compass delta from ownership
    var delta = SM.ownershipCompassDelta(st);
    wrap.appendChild(el('h4', null, 'Ownership Compass Delta'));
    var dgrid = el('div', 'vnext-grid-3');
    Object.keys(delta).forEach(function (k) {
      var v = delta[k];
      var chip = el('span', 'vnext-chip' + (v > 0 ? '' : ' vnext-warn'), esc(k) + ' ' + (v > 0 ? '+' : '') + f1(v));
      dgrid.appendChild(chip);
    });
    wrap.appendChild(dgrid);

    box.appendChild(wrap);
  }

  /* ========================================================================
     5) FINANCE
     ======================================================================== */
  function renderFinance(st, box) {
    if (!st) { box.appendChild(el('p', 'vnext-note', 'Start a game to see finance data.')); return; }
    var FE = window.FISCAL_ENGINE;
    if (!FE || !st.financeAccounts) {
      box.appendChild(el('p', 'vnext-note', 'Fiscal engine not loaded or accounts not initialized.'));
      return;
    }
    FE.migrateState(st);
    renderAccountsAndTax(st, box);
    renderTreasury(st, box);
    renderConversions(st, box);
    renderSuperPAC(st, box);
    renderSWF(st, box);
    renderAcquisitions(st, box);
    if (st.corruptionSystem) {
      var ccard = el('div', 'vnext-card');
      ccard.appendChild(el('h3', null, 'Corruption & Exposure'));
      var cs = st.corruptionSystem;
      ccard.appendChild(metricBar('Heat', cs.heat, 10, cs.heat > 5));
      ccard.appendChild(metricBar('Corruption', cs.corruption, 10, cs.corruption > 5));
      ccard.appendChild(metricBar('Media trust', cs.mediaTrust * 100, 100, cs.mediaTrust < 0.5));
      ccard.appendChild(el('p', 'vnext-note', 'Conversion ledger stock: corruption ' + f2(st.corruptionStock || 0) + ' · exposure ' + f2(st.exposureStock || 0) + '.'));
      box.appendChild(ccard);
    }
  }

  function renderAccountsAndTax(st, box) {
    var grid = el('div', 'vnext-grid-2');
    var acard = el('div', 'vnext-card');
    acard.appendChild(el('h3', null, 'Five Separate Accounts'));
    var names = { campaign: 'Campaign / party ($M)', superpac: 'Super PAC pool ($M)', treasury: 'Treasury ($M)', swf: 'SWF cash ($M)', influence: 'Influence / PC' };
    var tbl = el('table', 'vnext-table');
    tbl.innerHTML = '<thead><tr><th>Account</th><th>Balance</th><th>Lifetime in</th><th>Lifetime out</th></tr></thead>';
    var body = el('tbody');
    Object.keys(names).forEach(function (k) {
      var a = st.financeAccounts[k];
      if (!a) return;
      var tr = el('tr');
      tr.innerHTML = '<td>' + names[k] + '</td><td><b>' + f2(a.balance) + '</b></td><td>' + f2(a.lifetimeIn || 0) + '</td><td>' + f2(a.lifetimeOut || 0) + '</td>';
      body.appendChild(tr);
    });
    tbl.appendChild(body); acard.appendChild(tbl);
    acard.appendChild(el('p', 'vnext-note', 'Campaign, outside PAC, Treasury, public assets, and Influence remain separate. Court modifiers apply only to external PAC receipts, never internal transfers.'));
    grid.appendChild(acard);
    var tcard = el('div', 'vnext-card');
    tcard.appendChild(el('h3', null, 'Federal Tax Instruments'));
    var taxes = (window.FISCAL_DATA && window.FISCAL_DATA.TAX_INSTRUMENTS) || [];
    taxes.forEach(function (t) {
      var ts = st.taxState && st.taxState[t.id];
      if (!ts) return;
      var row = el('div', 'vnext-tax-row');
      row.appendChild(el('span', null, esc(t.name)));
      row.appendChild(el('span', 'vnext-chip' + (ts.enabled ? '' : ' vnext-warn'), (ts.enabled ? f2(ts.rate * 100) + '%' : 'Eliminated / off')));
      tcard.appendChild(row);
    });
    tcard.appendChild(el('p', 'vnext-note', 'Read-only summary. Edit rates, eliminations, deductions, credits, VAT replacement share, and earmarks through the validated Budget & Tax workflow.'));
    tcard.appendChild(actionButton('Open Budget & Tax editor', function () { openMainTab('budget'); }, { action: 'open-tax-editor', primary: true }));
    grid.appendChild(tcard);
    box.appendChild(grid);
  }

  function renderTreasury(st, box) {
    var FE = window.FISCAL_ENGINE;
    var card = el('div', 'vnext-card');
    card.id = 'vnext-treasury';
    card.appendChild(el('h3', null, 'Treasury & Legal Public Cash'));
    var status = FE.getTreasuryStatus(st);
    if (!status.ok || !status.established) {
      card.appendChild(el('p', 'vnext-note', 'No Treasury is established yet. Establish it here before using public cash, SWF capitalization, or acquisitions. Establishment does not create money.'));
      card.appendChild(el('p', null, '<b>Legal cash sources:</b> automatic net federal cash flow each turn, debt issuance with an equal federal-debt increase, and distributions of existing SWF cash. Campaign and Super PAC transfers are illegal and rejected without changing balances.'));
      card.appendChild(actionButton('Establish Treasury', function () {
        commit(FE.establishTreasury(st));
      }, { id: 'vnext-treasury-establish', action: 'treasury-establish', primary: true, disabled: !canExecutive(st), title: executiveNote(st) }));
      box.appendChild(card);
      return;
    }

    card.appendChild(el('p', null,
      '<b>Cash:</b> $' + f2(status.balance) + 'M · ' +
      '<b>Treasury-issued debt:</b> $' + f2(status.debtStock) + 'M · ' +
      '<b>Federal debt:</b> ' + f2(st.debt_gdp || 0) + '% of GDP<br>' +
      '<b>Debt issued in ' + esc(status.bucket) + ':</b> $' + f2(status.annualDebtIssued) + 'M / $' + f2(status.annualDebtCap) + 'M · ' +
      '<b>Remaining annual room:</b> $' + f2(status.remainingDebtCapacity) + 'M'));
    card.appendChild(el('p', 'vnext-note', 'Automatic funding: after each simulation turn, annual federal revenue minus outlays is multiplied by elapsed years and credited to (or debited from) Treasury. Do not click anything for that reconciliation.'));
    card.appendChild(el('p', 'vnext-note', 'To add cash now, issue debt below or distribute existing SWF cash. There is no free-money button. Debt and annual receipt limits are gameplay safeguards, not real statutory limits.'));

    var forms = el('div', 'vnext-grid-2');
    var debt = el('div', 'vnext-subcard');
    debt.appendChild(el('h4', null, 'Issue federal debt'));
    var debtAmount = makeInput('Debt issuance ($M)', { id: 'vnext-treasury-debt-amount', value: 10000, min: 0.01, max: status.remainingDebtCapacity, step: 100 });
    debt.appendChild(debtAmount.wrap);
    debt.appendChild(el('p', 'vnext-note', 'Every $1M issued adds exactly $1M to Treasury cash and $0.001bn ($1M) to authoritative federal debt. The annual cap and debt/GDP ceiling are checked before mutation.'));
    debt.appendChild(actionButton('Issue debt & add cash', function () {
      var amount = positiveNumber(debtAmount.input);
      if (amount === null) { notify('Debt issuance must be a positive finite amount.', 'bad'); return; }
      var result = FE.issueTreasuryDebt(st, amount);
      if (result.ok) result.msg += ' Treasury cash and federal debt both increased by $' + f2(amount) + 'M.';
      commit(result);
    }, { id: 'vnext-treasury-issue-debt', action: 'treasury-issue-debt', primary: true, disabled: !canExecutive(st) || status.remainingDebtCapacity <= 0, title: executiveNote(st) }));
    forms.appendChild(debt);

    var distribution = el('div', 'vnext-subcard');
    distribution.appendChild(el('h4', null, 'Distribute existing SWF cash'));
    var swfCash = st.swf && Number.isFinite(st.swf.cash) ? Math.max(0, st.swf.cash) : 0;
    var distributionAmount = makeInput('SWF distribution ($M)', { id: 'vnext-treasury-swf-amount', value: Math.min(1000, swfCash), min: 0.01, max: swfCash, step: 10 });
    distribution.appendChild(distributionAmount.wrap);
    distribution.appendChild(el('p', 'vnext-note', 'Available SWF cash: $' + f2(swfCash) + 'M. This transfers existing public-asset cash: SWF cash and NAV fall by the same amount Treasury gains. It does not touch campaign or PAC balances.'));
    distribution.appendChild(actionButton('Transfer SWF cash to Treasury', function () {
      var amount = positiveNumber(distributionAmount.input);
      if (amount === null) { notify('Distribution must be a positive finite amount.', 'bad'); return; }
      commit(FE.fundTreasuryFromBudget(st, amount, 'swf'));
    }, { id: 'vnext-treasury-swf-fund', action: 'treasury-swf-fund', disabled: !canExecutive(st) || swfCash <= 0, title: swfCash <= 0 ? 'No SWF cash is available.' : executiveNote(st) }));
    forms.appendChild(distribution);
    card.appendChild(forms);

    var treasury = st.financeAccounts.treasury;
    if (treasury.transactions && treasury.transactions.length) {
      var log = el('div', 'vnext-log');
      treasury.transactions.slice(-6).reverse().forEach(function (tx) {
        log.appendChild(el('div', 'vnext-log-item', esc(tx.memo || tx.id) + ' · $' + f2(tx.amount) + 'M · turn ' + esc(tx.timestamp)));
      });
      card.appendChild(log);
    }
    box.appendChild(card);
  }

  function describeConversion(def) {
    var debit = def.debit.amount + ' ' + def.debit.account + (def.debit2 ? ' + ' + def.debit2.amount + ' ' + def.debit2.account : '');
    var credit = def.credit.kind ? def.credit.kind : ((def.credit.amountRange ? def.credit.amountRange.join('–') : def.credit.amount || 'derived') + ' ' + def.credit.account);
    return debit + ' → ' + credit + ' · leakage ' + Math.round((def.leakage || 0) * 100) + '% · exposure ' + Math.round((def.exposureRisk || 0) * 100) + '%';
  }
  function renderConversions(st, box) {
    var FE = window.FISCAL_ENGINE;
    var defs = (window.FISCAL_DATA && window.FISCAL_DATA.CONVERSION_ACTIONS) || {};
    var card = el('div', 'vnext-card');
    card.id = 'vnext-conversions';
    card.appendChild(el('h3', null, 'PC / Money / Influence Conversions'));
    card.appendChild(el('p', 'vnext-note', 'Cooldowns and annual limits use elapsed time. Repeat uses have diminishing returns. Illegal deals are explicitly marked and carry corruption and exposure risk.'));
    var grid = el('div', 'vnext-action-grid');
    Object.keys(defs).forEach(function (id) {
      var def = defs[id];
      var check = FE.canConvert(st, id, st.turn, st.year);
      var item = el('div', 'vnext-action');
      item.appendChild(el('h4', null, esc(def.name) + (def.legal ? '' : ' · ILLEGAL / HIGH RISK')));
      item.appendChild(el('p', null, esc(describeConversion(def))));
      item.appendChild(actionButton('Execute conversion', function () {
        if (!def.legal && !window.confirm('This is an illegal access-for-contribution deal with corruption and exposure risk. Proceed?')) return;
        commit(FE.executeConversion(st, id, st.turn, st.year));
      }, { action: 'conversion-' + id, danger: !def.legal, disabled: !check.ok || !canPartyAct(st), title: check.msg }));
      if (!check.ok) item.appendChild(el('p', 'vnext-note', esc(check.msg)));
      grid.appendChild(item);
    });
    card.appendChild(grid);
    box.appendChild(card);
  }

  function renderSuperPAC(st, box) {
    var FE = window.FISCAL_ENGINE;
    var card = el('div', 'vnext-card');
    card.id = 'vnext-superpac';
    card.appendChild(el('h3', null, 'Super PACs & Independent Expenditures'));
    card.appendChild(el('p', 'vnext-note', 'Create and fund independent-expenditure committees, accept external receipts, and spend without candidate coordination. The firewall remains active.'));
    var create = el('details', 'vnext-disclosure');
    create.appendChild(el('summary', null, 'Create a Super PAC'));
    var createForm = el('div', 'vnext-form-row');
    var name = makeInput('Committee name', { id: 'vnext-pac-name', type: 'text', value: 'New Independent Committee', required: true });
    var initial = makeInput('Initial transfer from PAC pool ($M)', { id: 'vnext-pac-initial', value: 0, min: 0, step: 1 });
    createForm.appendChild(name.wrap); createForm.appendChild(initial.wrap); create.appendChild(createForm);
    create.appendChild(actionButton('Create committee', function () {
      var pacName = name.input.value.trim();
      var amount = positiveNumber(initial.input, true);
      if (!pacName || amount === null) { notify('Enter a committee name and a nonnegative initial transfer.', 'bad'); return; }
      if (amount > st.financeAccounts.superpac.balance) { notify('Insufficient funds in the shared Super PAC pool.', 'bad'); return; }
      commit(FE.createSuperPAC(st, pacName, amount));
    }, { action: 'pac-create', primary: true, disabled: !canPartyAct(st) }));
    card.appendChild(create);
    var committees = (st.superPACs && st.superPACs.committees) || [];
    if (!committees.length) {
      card.appendChild(el('p', 'vnext-note', 'No committee yet. Create one to receive and spend independent funds.'));
      box.appendChild(card); return;
    }
    var options = committees.map(function (p) { return { value: p.id, label: p.name + ' · $' + f2(p.balance) + 'M' }; });
    var picker = makeSelect('Active committee', options, { id: 'vnext-pac-select' });
    card.appendChild(picker.wrap);
    var forms = el('div', 'vnext-grid-2');
    var receiptBox = el('div', 'vnext-subcard');
    receiptBox.appendChild(el('h4', null, 'External receipt'));
    var receiptAmount = makeInput('Base amount ($M)', { id: 'vnext-pac-receipt-amount', value: 25, min: 0.01, step: 1 });
    var source = makeSelect('Source', ['itemized_donors', 'individual_unlimited', 'corporate', 'union', 'dark_money'], { id: 'vnext-pac-source' });
    receiptBox.appendChild(receiptAmount.wrap); receiptBox.appendChild(source.wrap);
    var capacityInfo = el('div', 'vnext-note');
    capacityInfo.id = 'vnext-pac-capacity';
    capacityInfo.setAttribute('aria-live', 'polite');
    receiptBox.appendChild(capacityInfo);
    function updateReceiptCapacity() {
      var cap = FE.getSuperPACReceiptCapacity(st, picker.select.value, source.select.value);
      if (!cap.ok) { capacityInfo.textContent = cap.msg; return; }
      var enteredBase = Number(receiptAmount.input.value || 0);
      var projectedCredit = enteredBase * cap.sourceMultiplier * cap.courtModifier;
      var baseAnnualRoom = cap.sourceMultiplier * cap.courtModifier > 0 ? cap.remainingAnnual / (cap.sourceMultiplier * cap.courtModifier) : 0;
      var maxBase = Math.max(0, Math.min(cap.effectiveReceiptCap, baseAnnualRoom));
      var entryAccepted = enteredBase > 0 && enteredBase <= cap.effectiveReceiptCap && projectedCredit <= cap.remainingAnnual;
      receiptAmount.input.max = maxBase;
      capacityInfo.innerHTML =
        '<b>' + esc(cap.bucket) + ' received:</b> $' + f2(cap.receivedThisYear) + 'M / $' + f2(cap.annualCap) + 'M · ' +
        '<b>annual room:</b> $' + f2(cap.remainingAnnual) + 'M<br>' +
        '<b>Base per-receipt cap:</b> $' + f2(cap.effectiveReceiptCap) + 'M (source ×' + f2(cap.sourceMultiplier) + ') · ' +
        '<b>Court receipt modifier:</b> ×' + f2(cap.courtModifier) + '<br>' +
        '<b>Current entry:</b> $' + f2(projectedCredit) + 'M credit · ' + (entryAccepted ? '<b>within caps</b>' : '<b>would be rejected</b>') + ' · <b>maximum base now:</b> $' + f2(maxBase) + 'M<br>' +
        '<span>' + esc(cap.scenarioSafeguard) + ' Repeated receipts cannot bypass the annual cap.</span>';
    }
    source.select.addEventListener('change', updateReceiptCapacity);
    picker.select.addEventListener('change', updateReceiptCapacity);
    receiptAmount.input.addEventListener('input', updateReceiptCapacity);
    updateReceiptCapacity();
    receiptBox.appendChild(actionButton('Receive external funds', function () {
      var amount = positiveNumber(receiptAmount.input);
      if (amount === null) { notify('Receipt must be a positive finite amount.', 'bad'); return; }
      commit(FE.receiveSuperPACReceipt(st, picker.select.value, amount, source.select.value));
    }, { action: 'pac-receipt', disabled: !canPartyAct(st) }));
    forms.appendChild(receiptBox);
    var spendBox = el('div', 'vnext-subcard');
    spendBox.appendChild(el('h4', null, 'Independent expenditure'));
    var spendAmount = makeInput('Spend ($M)', { id: 'vnext-pac-spend-amount', value: 10, min: 0.01, step: 1 });
    var purpose = makeSelect('Purpose', [
      { value: 'issue_awareness', label: 'Issue awareness' },
      { value: 'independent_media', label: 'Independent media buy' },
      { value: 'voter_mobilization', label: 'Non-coordinated voter mobilization' }
    ], { id: 'vnext-pac-purpose' });
    spendBox.appendChild(spendAmount.wrap); spendBox.appendChild(purpose.wrap);
    spendBox.appendChild(actionButton('Spend independently', function () {
      var amount = positiveNumber(spendAmount.input);
      if (amount === null) { notify('Expenditure must be a positive finite amount.', 'bad'); return; }
      commit(FE.superPACSpend(st, picker.select.value, amount, { type: purpose.select.value, coordination: false }));
    }, { action: 'pac-spend', disabled: !canPartyAct(st) }));
    forms.appendChild(spendBox); card.appendChild(forms);
    box.appendChild(card);
  }

  function renderSWF(st, box) {
    if (!st.swf) return;
    var FE = window.FISCAL_ENGINE;
    var card = el('div', 'vnext-card');
    card.id = 'vnext-swf';
    card.appendChild(el('h3', null, 'Sovereign Wealth Fund'));
    card.appendChild(el('p', null, '<b>Cash:</b> $' + f2(st.swf.cash) + 'M · <b>NAV:</b> $' + f2(st.swf.nav) + 'M · <b>Realized returns:</b> $' + f2(st.swf.realizedReturns) + 'M'));
    card.appendChild(el('p', 'vnext-note', 'Treasury capitalization and asset purchases are executive actions. Cash becomes an investment at equal NAV; unrealized gains are not spendable.'));
    var forms = el('div', 'vnext-grid-2');
    var cap = el('div', 'vnext-subcard');
    cap.appendChild(el('h4', null, 'Capitalize from Treasury'));
    var capAmount = makeInput('Transfer ($M)', { id: 'vnext-swf-capital', value: 50, min: 0.01, step: 1 });
    cap.appendChild(capAmount.wrap);
    cap.appendChild(actionButton('Transfer to SWF', function () {
      if (!canExecutive(st)) { notify(executiveNote(st), 'bad'); return; }
      var amount = positiveNumber(capAmount.input);
      if (amount === null) { notify('Enter a positive transfer amount.', 'bad'); return; }
      commit(FE.swfTreasuryTransfer(st, amount));
    }, { action: 'swf-capitalize', primary: true, disabled: !canExecutive(st), title: executiveNote(st) }));
    forms.appendChild(cap);
    var buy = el('div', 'vnext-subcard');
    buy.appendChild(el('h4', null, 'Purchase public asset'));
    var assetName = makeInput('Asset name', { id: 'vnext-swf-asset-name', type: 'text', value: 'Infrastructure bond' });
    var assetType = makeSelect('Asset class', ['infrastructure', 'bond', 'equity', 'strategic_reserve'], { id: 'vnext-swf-asset-type' });
    var buyAmount = makeInput('Purchase ($M)', { id: 'vnext-swf-purchase-amount', value: 25, min: 0.01, step: 1 });
    buy.appendChild(assetName.wrap); buy.appendChild(assetType.wrap); buy.appendChild(buyAmount.wrap);
    buy.appendChild(actionButton('Purchase asset', function () {
      if (!canExecutive(st)) { notify(executiveNote(st), 'bad'); return; }
      var amount = positiveNumber(buyAmount.input);
      if (amount === null || !assetName.input.value.trim()) { notify('Enter an asset name and positive purchase amount.', 'bad'); return; }
      commit(FE.swfAssetPurchase(st, amount, { name: assetName.input.value.trim(), type: assetType.select.value }));
    }, { action: 'swf-purchase', disabled: !canExecutive(st), title: executiveNote(st) }));
    forms.appendChild(buy); card.appendChild(forms);
    if (st.swf.investments.length) {
      card.appendChild(el('h4', null, 'Investment book'));
      var log = el('div', 'vnext-log');
      st.swf.investments.slice(-8).reverse().forEach(function (a) {
        log.appendChild(el('div', 'vnext-log-item', esc((a.meta && a.meta.name) || a.id) + ' · ' + esc((a.meta && a.meta.type) || 'asset') + ' · cost $' + f2(a.purchaseValue) + 'M · current $' + f2(a.currentValue) + 'M'));
      });
      card.appendChild(log);
    }
    box.appendChild(card);
  }

  function renderAcquisitions(st, box) {
    if (!st.acquisitions) return;
    var FE = window.FISCAL_ENGINE;
    var FD = window.FISCAL_DATA;
    var card = el('div', 'vnext-card');
    card.id = 'vnext-acquisitions';
    card.appendChild(el('h3', null, 'Acquisitions & Nationalization'));
    card.appendChild(el('p', 'vnext-note', 'Executive-only purchase, negotiated takeover, public-private partnership, or eminent-domain nationalization. Compensation, assumed debt, operating cash flow, employment, and capacity stay on the public ledger.'));
    var sectors = window.SECTOR_MATRIX ? window.SECTOR_MATRIX.SECTORS.map(function (s) { return { value: s.id, label: s.name }; }) : [{ value: 'media', label: 'Media' }];
    var row1 = el('div', 'vnext-form-row');
    var industry = makeSelect('Industry', sectors, { id: 'vnext-acq-industry' });
    var types = Object.keys(FD.ACQUISITION_TYPES).map(function (id) { return { value: id, label: FD.ACQUISITION_TYPES[id].name }; });
    var type = makeSelect('Acquisition type', types, { id: 'vnext-acq-type' });
    var funding = makeSelect('Funding source', [{ value: 'treasury', label: 'Treasury' }, { value: 'swf', label: 'SWF cash' }], { id: 'vnext-acq-funding' });
    row1.appendChild(industry.wrap); row1.appendChild(type.wrap); row1.appendChild(funding.wrap); card.appendChild(row1);
    var fields = {};
    var specs = [
      ['purchaseValue', 'Purchase value ($M)', 100], ['debtAssumed', 'Assumed debt ($M)', 0],
      ['annualRevenue', 'Annual revenue ($M)', 40], ['operatingCost', 'Operating cost ($M/yr)', 30],
      ['capex', 'Capital expenditure ($M/yr)', 5], ['employment', 'Employment', 1000],
      ['strategicCapacity', 'Strategic capacity', 10]
    ];
    var grid = el('div', 'vnext-form-grid');
    specs.forEach(function (s) {
      var f = makeInput(s[1], { id: 'vnext-acq-' + s[0], value: s[2], min: 0, step: s[0] === 'employment' ? 1 : 0.1 });
      fields[s[0]] = f.input; grid.appendChild(f.wrap);
    });
    card.appendChild(grid);
    var estimate = el('p', 'vnext-note'); card.appendChild(estimate);
    function updateEstimate() {
      var def = FD.ACQUISITION_TYPES[type.select.value];
      var purchase = Number(fields.purchaseValue.value) || 0;
      var debt = Number(fields.debtAssumed.value) || 0;
      estimate.textContent = 'Estimated upfront cost: $' + f2(purchase * def.compensation + debt) + 'M · ' + def.pcCost + ' PC · legitimacy cost ' + def.legitimacyCost + '.';
    }
    type.select.addEventListener('change', updateEstimate);
    fields.purchaseValue.addEventListener('input', updateEstimate);
    fields.debtAssumed.addEventListener('input', updateEstimate);
    updateEstimate();
    card.appendChild(actionButton('Execute acquisition', function () {
      if (!canExecutive(st)) { notify(executiveNote(st), 'bad'); return; }
      var cp = { fundFrom: funding.select.value };
      for (var i = 0; i < specs.length; i++) {
        var key = specs[i][0];
        var value = positiveNumber(fields[key], true);
        if (value === null) { notify(specs[i][1] + ' must be a nonnegative finite number.', 'bad'); return; }
        cp[key] = value;
      }
      if (cp.purchaseValue + cp.debtAssumed <= 0) { notify('Purchase value plus assumed debt must be positive.', 'bad'); return; }
      commit(FE.acquireIndustry(st, industry.select.value, type.select.value, cp));
    }, { action: 'acquisition-execute', primary: true, disabled: !canExecutive(st), title: executiveNote(st) }));
    if (st.acquisitions.holdings.length) {
      card.appendChild(el('h4', null, 'National holdings'));
      var log = el('div', 'vnext-log');
      st.acquisitions.holdings.slice().reverse().forEach(function (h) {
        log.appendChild(el('div', 'vnext-log-item', '<b>' + esc(h.industryId) + '</b> · ' + esc(h.acquisitionType) + ' · $' + f2(h.totalCost) + 'M · ' + h.year + ' · last net cash flow $' + f2(h.lastNetCashFlow || 0) + 'M'));
      });
      card.appendChild(log);
    }
    box.appendChild(card);
  }

  /* ========================================================================
     6) BIG CYCLE
     ======================================================================== */
  function renderBigCycle(st, box) {
    if (!st) { box.appendChild(el('p', 'vnext-note', 'Start a game to see Big Cycle data.')); return; }
    var BC = window.BIG_CYCLE;
    if (!BC) { box.appendChild(el('p', 'vnext-note', 'Big Cycle module not loaded.')); return; }

    var wrap = el('div', 'vnext-card');
    wrap.appendChild(el('h3', null, '18-Determinant Big Cycle'));

    // The engine owns and advances this model. Rendering must never initialize,
    // classify, or otherwise mutate a parallel copy of campaign state.
    if (!st.bigCycle || !st.bigCycle.det || !st.bigCycle.stage) {
      box.appendChild(el('p', 'vnext-note', 'Big Cycle state is not available in this save.'));
      return;
    }
    var det = st.bigCycle.det;
    var cs = st.bigCycle.stage;

    BC.DETS.forEach(function (d) {
      var v = det[d.id];
      var bad = d.highGood ? v < d.target - 10 : v > d.target + 10;
      var row = el('div', 'vnext-gauge-row');
      row.appendChild(el('span', null, esc(d.name)));
      var track = el('div', 'vnext-gauge-track');
      var fill = el('div', 'vnext-gauge-fill' + (bad ? ' vnext-crit' : v < 40 ? ' vnext-low' : ''));
      fill.style.width = v + '%';
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(el('span', 'vnext-bar-val', f1(v)));
      wrap.appendChild(row);
    });

    // Stage classification already computed by the engine for this period.
    wrap.appendChild(el('p', null,
      '<b>Stage:</b> <span class="vnext-chip">' + esc(cs.stage) + '</span> ' +
      '(elapsed in stage: ' + f1(cs.stageElapsedYears || 0) + ' years, best: ' + esc(cs.bestStage) + ' ' + f1(cs.bestScore) + ')'));

    // Stage scores
    var sgrid = el('div', 'vnext-grid-2');
    Object.keys(cs.stageScore).forEach(function (s) {
      sgrid.appendChild(metricBar(s, cs.stageScore[s], 100));
    });
    wrap.appendChild(sgrid);

    box.appendChild(wrap);
  }

  /* ========================================================================
     7) COMPASS
     ======================================================================== */
  function renderCompass(st, box) {
    if (!st) { box.appendChild(el('p', 'vnext-note', 'Start a game to see compass data.')); return; }
    var CA = window.COMPASS_AXES;
    if (!CA) { box.appendChild(el('p', 'vnext-note', 'Compass axes module not loaded.')); return; }
    CA.initState(st);

    var wrap = el('div', 'vnext-card');
    wrap.appendChild(el('h3', null, '8-Axis Political Compass'));

    var axes = st.compassAxes || CA.zeroVec();
    CA.AXES.forEach(function (a) {
      var v = axes[a] || 0;
      var row = el('div', 'vnext-bar-row');
      row.appendChild(el('span', null, esc(a.toUpperCase())));
      var track = el('div', 'vnext-bar-track');
      var mid = el('div', 'vnext-bar-mid');
      track.appendChild(mid);
      var fill = el('div', 'vnext-bar-fill' + (Math.abs(v) > 60 ? ' vnext-neg' : Math.abs(v) > 30 ? ' vnext-warn' : ''));
      fill.style.width = Math.abs(v) + '%';
      fill.style.marginLeft = v < 0 ? 'auto' : '0';
      fill.style.marginRight = v >= 0 ? 'auto' : '0';
      if (v < 0) {
        fill.style.position = 'absolute';
        fill.style.right = '50%';
        fill.style.left = 'auto';
      } else {
        fill.style.position = 'absolute';
        fill.style.left = '50%';
        fill.style.right = 'auto';
      }
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(el('span', 'vnext-bar-val', (v > 0 ? '+' : '') + f1(v)));
      wrap.appendChild(row);
    });

    // Classification
    var lbl = CA.classifyLabel(axes);
    wrap.appendChild(el('p', null,
      '<b>Label:</b> <span class="vnext-chip">' + esc(lbl.label) + '</span> (gate ' + lbl.gate + ')'));

    // Nearest archetypes
    if (lbl.distances && lbl.distances.length) {
      var near = el('div', 'vnext-log');
      lbl.distances.slice(0, 5).forEach(function (d) {
        near.appendChild(el('div', 'vnext-log-item', esc(d.name) + ' · distance ' + f2(d.dist)));
      });
      wrap.appendChild(near);
    }

    box.appendChild(wrap);
  }

  /* ========================================================================
     8) RIVAL
     ======================================================================== */
  function renderRival(st, box) {
    if (!st) { box.appendChild(el('p', 'vnext-note', 'Start a game to see rival data.')); return; }
    var AI = window.AI_RIVAL;
    if (!AI) { box.appendChild(el('p', 'vnext-note', 'AI Rival module not loaded.')); return; }

    var wrap = el('div', 'vnext-card');
    wrap.appendChild(el('h3', null, 'AI Rival'));

    if (!st.aiRival) {
      // setup controls
      wrap.appendChild(el('p', 'vnext-note', 'No rival active. Choose a persona to initialize.'));
      var sel = el('select', 'vnext-search');
      sel.style.maxWidth = '16rem';
      AI.PERSONAS.forEach(function (p) {
        var o = el('option', null, esc(p));
        o.value = p;
        sel.appendChild(o);
      });
      wrap.appendChild(sel);
      var initBtn = el('button', 'vnext-btn vnext-btn-primary', 'Initialize Rival');
      initBtn.addEventListener('click', function () {
        AI.initRival(st, sel.value, { difficulty: 1.0 });
        notify('AI Rival initialized: ' + sel.value, 'ok');
        render();
      });
      wrap.appendChild(initBtn);
    } else {
      var rival = st.aiRival;
      wrap.appendChild(el('p', null,
        '<b>Persona:</b> ' + esc(rival.persona) + '<br>' +
        '<b>Difficulty:</b> ' + f1(rival.difficulty) + '<br>' +
        '<b>Actions:</b> ' + rival.actions.length));

      // Fairness audit
      var audit = AI.runFairnessAudit(st);
      if (audit) {
        wrap.appendChild(el('h4', null, 'Fairness Audit'));
        wrap.appendChild(el('p', null,
          '<b>Passed:</b> ' + (audit.passed ? 'Yes' : 'No') + '<br>' +
          '<b>Same validator:</b> ' + audit.details.sameValidator + '<br>' +
          '<b>Same prices:</b> ' + audit.details.samePrices + '<br>' +
          '<b>Same cooldowns:</b> ' + audit.details.sameCooldowns + '<br>' +
          '<b>No hidden bonus:</b> ' + audit.details.noHiddenBonus));
      }

      wrap.appendChild(el('p', 'vnext-note', 'The selected persona acts automatically through the normal campaign turn pipeline. Manual trigger removed to prevent extra-turn action spam.'));
    }

    box.appendChild(wrap);
  }

  /* ========================================================================
     getSetupOptions — injects vNext options into the mode-step
     ======================================================================== */
  function getSetupOptions() {
    return {
      label: 'vNext Options',
      mount: function (container) {
        if (!container) return;
        var wrap = el('div', 'vnext-setup');
        wrap.appendChild(el('label', null, 'AI Rival Persona'));
        var sel = el('select');
        sel.id = 'vnext-setup-rival';
        var AI = window.AI_RIVAL;
        var personas = AI ? AI.PERSONAS : ['humanitarian', 'statesman', 'nationalist', 'machine', 'machiavelli'];
        personas.forEach(function (p) {
          var o = el('option', null, esc(p));
          o.value = p;
          sel.appendChild(o);
        });
        wrap.appendChild(sel);

        wrap.appendChild(el('label', null, 'Turn Cadence'));
        var cadenceSel = el('select');
        cadenceSel.id = 'vnext-setup-cadence';
        [{v:'quarterly',l:'Quarterly (classic)'},{v:'monthly',l:'Monthly'},{v:'weekly',l:'Weekly'}].forEach(function (m) {
          var o = el('option', null, esc(m.l));
          o.value = m.v;
          cadenceSel.appendChild(o);
        });
        wrap.appendChild(cadenceSel);

        container.appendChild(wrap);
      },
      values: function () {
        var rivalSel = $('vnext-setup-rival');
        var cadenceSel = $('vnext-setup-cadence');
        return {
          persona: rivalSel ? rivalSel.value : 'statesman',
          cadence: cadenceSel ? cadenceSel.value : 'quarterly'
        };
      }
    };
  }

  /* ========================================================================
     Auto-inject setup UI when mode-step appears
     ======================================================================== */
  var _setupObserved = false;
  function observeModeStep() {
    if (_setupObserved) return;
    _setupObserved = true;
    var obs = new MutationObserver(function (muts) {
      var ms = $('mode-step');
      if (ms && !ms.classList.contains('hidden') && !ms.querySelector('.vnext-setup')) {
        var opts = getSetupOptions();
        if (opts && opts.mount) opts.mount(ms);
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  /* ========================================================================
     Export
     ======================================================================== */
  window.VNEXT_UI = {
    render: render,
    getSetupOptions: getSetupOptions,
    notify: notify
  };

  /* ---- bootstrap ---- */
  function init() {
    injectTab();
    hookRender();
    observeModeStep();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
