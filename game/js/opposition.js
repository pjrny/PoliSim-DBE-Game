/* ============================================================================
   PoliSim-DBE vNext — opposition.js (E8 cadence-correct)
   Full playable opposition state after losing the presidency.
   Reuses keepPlayingOnLoss / dual-track concepts behind a clear state machine.
   On loss: transfer executive powers to AI/scripted administration;
   retain party, Congress, states, judicial, fundraising, media tools.
   Restore executive powers on later victory without reset.

   Cadence-aware: all decay/cooldowns are elapsed-time based.
   One action per quarter-equivalent (cooldownYears ≈ 0.25) by default.
   tickAIAdministration makes real E.applyPolicy / E.applyBudget proposals
   via shared validators when ENGINE exists, at most once per elapsed quarter.
   ========================================================================== */
(function (root, factory) {
  var O = factory(root);
  root.OPPOSITION = O;
  if (typeof module !== 'undefined' && module.exports) module.exports = O;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }

  /* deterministic PRNG: prefer shared helper, fallback to inline copy */
  function detRand(str) {
    if (root.DET_RAND && typeof root.DET_RAND.detRand === 'function') return root.DET_RAND.detRand(str);
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h >>>= 0;
    h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  }

  /* ---- time helpers (clock-aware, legacy fallback) ---- */
  function dtFrom(st) {
    return (st.currentPeriod && st.currentPeriod.dtYears) || (st.clock && st.clock.dtYears) || 0.25;
  }
  function elapsedNow(st) {
    return (st.elapsedYears !== undefined) ? st.elapsedYears : st.turn * 0.25;
  }
  function periodLabel(st) {
    if (st.clock && st.clock.periodStart) {
      var s = st.clock.periodStart;
      return s.slice(0, 10);
    }
    return 'T' + st.turn;
  }

  var OPPOSITION_ACTIONS = {
    bargain: { name: 'Bargain', pc: 5, blurb: 'Trade PC for cross-party support on a priority bill.' },
    obstruct: { name: 'Obstruct', pc: 3, blurb: 'Delay the administration agenda; raises conflict but rallies base.' },
    oversight: { name: 'Oversight', pc: 4, blurb: 'Committee hearings expose corruption; reduces admin legitimacy.' },
    amend: { name: 'Amend', pc: 6, blurb: 'Attach riders to must-pass legislation.' },
    court_challenge: { name: 'Court Challenge', pc: 8, blurb: 'Challenge executive actions in federal court.' },
    state_lab: { name: 'State Laboratory', pc: 4, blurb: 'Pilot a policy in a friendly state.' }
  };

  var DEFAULT_COOLDOWN_YEARS = 0.25; // one quarter equivalent

  /* ---- initialize opposition layer on game state ---- */
  function initOpposition(st) {
    st.opposition = {
      active: false,          // true when player does NOT hold presidency
      sinceTurn: null,
      sinceYear: null,
      sinceElapsed: null,     // elapsedYears when activated
      actionsTaken: [],       // {turn, elapsed, action, target, outcome, periodLabel}
      obstructionLevel: 0,    // 0-10, affects admin effectiveness
      oversightFindings: [],  // {turn, elapsed, finding, legitimacyDamage, periodLabel}
      bargainDeals: [],       // {turn, elapsed, partnerParty, issue, pcSpent, success, periodLabel}
      stateLabs: [],          // {turn, elapsed, stateId, policyId, outcome, periodLabel}
      returnPath: {           // progress toward regaining presidency
        momentum: 0,          // 0-100
        lastElectionGap: null,
        consecutiveWins: 0
      },
      actionCooldowns: {},    // actionId -> elapsedYears when next available
      aiAdmin: {              // AI administration proposals/results
        proposals: [],        // {turn, elapsed, type, id, value, result, periodLabel}
        legitimacy: 50,       // AI admin legitimacy (separate from player)
        lastActionElapsed: null
      }
    };
    return st;
  }

  /* ---- activate opposition on presidential loss ---- */
  function activateOpposition(st, electionResult, opts) {
    opts = opts || {};
    if (!st.opposition) initOpposition(st);
    var alreadyActive = !!st.opposition.active;
    st.opposition.active = true;
    if (!alreadyActive) {
      st.opposition.sinceTurn = st.turn;
      st.opposition.sinceYear = st.year;
      st.opposition.sinceElapsed = elapsedNow(st);
      st.opposition.returnPath.consecutiveWins = 0;
    }
    var gap = electionResult ? ((electionResult.incumbent !== undefined ? electionResult.incumbent : 50) - electionResult.pct) : null;
    st.opposition.returnPath.lastElectionGap = gap;
    st.opposition.returnPath.lastLossTurn = opts.initial ? null : st.turn;
    st.opposition.returnPath.losses = (st.opposition.returnPath.losses || 0) + (opts.initial ? 0 : 1);
    st.party.president = false;
    // Preserve all Acts, budgets, debts, assets, state results, voter memory, history.
    if (opts.initial) st.pendingLog.push('OPPOSITION READY — your party begins outside the White House with its Congress, state, judicial, fundraising, and media infrastructure intact.');
    else if (!alreadyActive) st.pendingLog.push('OPPOSITION ACTIVATED — your party lost the White House but retains Congress, states, courts, and party infrastructure.');
    else st.pendingLog.push('OPPOSITION CONTINUES — another presidential loss is recorded without resetting the original opposition entry date or campaign history.');
    return { ok: true, msg: 'Opposition mode active. Use bargaining, oversight, obstruction, amendments, court challenges, and state laboratories.' };
  }

  /* ---- deactivate opposition on regaining presidency ---- */
  function deactivateOpposition(st, electionResult) {
    if (!st.opposition) return { ok: false, msg: 'No opposition record.' };
    st.opposition.active = false;
    st.party.president = true;
    st.opposition.returnPath.consecutiveWins += 1;
    st.opposition.returnPath.momentum = clamp(st.opposition.returnPath.momentum + 25, 0, 100);
    st.pendingLog.push('RETURN TO POWER — your party regains the White House. All opposition tools remain available if you lose again.');
    return { ok: true, msg: 'Returned to governing. No state was reset.' };
  }

  /* ---- check whether an opposition action is off cooldown ---- */
  function canUseOppositionAction(st, actionId) {
    if (!st.opposition || !st.opposition.active) return false;
    var def = OPPOSITION_ACTIONS[actionId];
    if (!def) return false;
    if (st.pc < def.pc) return false;
    var cooldown = st.opposition.actionCooldowns[actionId];
    if (cooldown !== undefined && cooldown > elapsedNow(st)) return false;
    return true;
  }

  /* ---- opposition action: apply ---- */
  function applyOppositionAction(st, actionId, target) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    if (!st.opposition || !st.opposition.active) return { ok: false, msg: 'Not in opposition.' };
    var def = OPPOSITION_ACTIONS[actionId];
    if (!def) return { ok: false, msg: 'Unknown opposition action.' };
    if (st.pc < def.pc) return { ok: false, msg: 'Not enough PC (need ' + def.pc + ', have ' + Math.floor(st.pc) + ').' };
    if (actionId === 'state_lab' && (!target || !st.states || !st.states[target])) return { ok: false, msg: 'State laboratory requires a valid target state.' };
    if (actionId === 'court_challenge' && root.SUPREME_COURT && st.supremeCourt) {
      var priorCase = st.supremeCourt.cases.find(function (c) { return c.year === st.year && c.topic === 'executive_power'; });
      if (priorCase) return { ok: false, msg: 'The executive-power case has already been decided this year (' + priorCase.ruling + '). Choose another opposition action.' };
    }

    var cooldown = st.opposition.actionCooldowns[actionId];
    if (cooldown !== undefined && cooldown > elapsedNow(st)) {
      return { ok: false, msg: def.name + ' on cooldown (' + round(cooldown - elapsedNow(st), 2) + ' years remaining).' };
    }

    st.pc -= def.pc;
    var now = elapsedNow(st);
    var label = periodLabel(st);
    st.opposition.actionCooldowns[actionId] = now + DEFAULT_COOLDOWN_YEARS;

    var result = { action: actionId, turn: st.turn, elapsed: now, target: target || null, periodLabel: label };
    switch (actionId) {
      case 'bargain':
        result.success = detRand('opposition:bargain:' + st.turn + ':' + (target || 'none')) < 0.6;
        if (result.success) {
          st.legitimacy = clamp(st.legitimacy + 2, 0, 100);
          st.opposition.returnPath.momentum = clamp(st.opposition.returnPath.momentum + 5, 0, 100);
        }
        break;
      case 'obstruct':
        st.opposition.obstructionLevel = clamp(st.opposition.obstructionLevel + 1, 0, 10);
        st.sentiment = clamp(st.sentiment - 1, 0, 100);
        // Rally base: workers + immigrants approval bump
        st.approval.workers = clamp(st.approval.workers + 1, 0, 100);
        st.approval.immigrants = clamp(st.approval.immigrants + 1, 0, 100);
        break;
      case 'oversight':
        // Oversight reduces AI ADMINISTRATION legitimacy, not player legitimacy
        var finding = { turn: st.turn, elapsed: now, finding: 'Corruption probe launched', legitimacyDamage: 2, periodLabel: label };
        st.opposition.oversightFindings.push(finding);
        if (st.opposition.aiAdmin) {
          st.opposition.aiAdmin.legitimacy = clamp(st.opposition.aiAdmin.legitimacy - finding.legitimacyDamage, 0, 100);
        }
        st.opposition.returnPath.momentum = clamp(st.opposition.returnPath.momentum + 3, 0, 100);
        break;
      case 'amend':
        result.success = true;
        st.legitimacy = clamp(st.legitimacy + 1, 0, 100);
        break;
      case 'court_challenge':
        if (root.SUPREME_COURT && typeof root.SUPREME_COURT.decideCase === 'function') {
          var courtCase = root.SUPREME_COURT.decideCase(st, 'executive_power');
          result.case = courtCase;
          result.success = !!(courtCase && courtCase.ruling === 'liberal');
          result.outcome = courtCase ? courtCase.explanation : 'Court unavailable';
          if (result.success) {
            st.legitimacy = clamp(st.legitimacy + 2, 0, 100);
            st.opposition.returnPath.momentum = clamp(st.opposition.returnPath.momentum + 4, 0, 100);
          } else {
            st.legitimacy = clamp(st.legitimacy - 1, 0, 100);
            st.opposition.returnPath.momentum = clamp(st.opposition.returnPath.momentum - 2, 0, 100);
          }
        } else {
          result.success = false;
          result.outcome = 'Supreme Court module unavailable; no ruling or legitimacy effect.';
        }
        break;
      case 'state_lab':
        if (!target || !st.states || !st.states[target]) return { ok: false, msg: 'State laboratory requires a valid target state.' };
        result.outcome = 'pilot_started';
        var labState = st.states[target];
        labState.metrics.unemployment = round(Math.max(0.3, labState.metrics.unemployment - 0.1), 2);
        labState.lean = round(labState.lean + 0.2, 2);
        result.effects = { unemployment: -0.1, lean: +0.2 };
        st.opposition.stateLabs.push({ turn: st.turn, elapsed: now, stateId: target, policyId: 'pilot', outcome: result.outcome, effects: result.effects, periodLabel: label });
        st.opposition.returnPath.momentum = clamp(st.opposition.returnPath.momentum + 2, 0, 100);
        break;
    }
    st.opposition.actionsTaken.push(result);
    st.pendingLog.push('Opposition action: ' + def.name + ' (−' + def.pc + ' PC) — ' + def.blurb);
    return { ok: true, msg: def.name + ' executed.', result: result };
  }

  /* ---- per-turn opposition tick (obstruction decay, momentum drift) ---- */
  function tickOpposition(st) {
    if (!st.opposition || !st.opposition.active) return;
    var dt = dtFrom(st);
    // Obstruction decays slowly when not actively used
    st.opposition.obstructionLevel = clamp(st.opposition.obstructionLevel - 0.2 * dt / 0.25, 0, 10);
    // Momentum drifts toward 0 naturally
    st.opposition.returnPath.momentum = clamp(st.opposition.returnPath.momentum - 0.5 * dt / 0.25, 0, 100);
  }

  /* ---- AI administration acts during opposition ---- */
  function tickAIAdministration(st, items) {
    if (!st.opposition || !st.opposition.active) return;
    var dt = dtFrom(st);
    var now = elapsedNow(st);
    var ai = st.opposition.aiAdmin;
    if (!ai) {
      ai = st.opposition.aiAdmin = { proposals: [], legitimacy: 50, lastActionElapsed: null };
    }

    var obstruction = st.opposition.obstructionLevel || 0;
    var adminEffectiveness = 1 - obstruction * 0.08;
    if (adminEffectiveness < 0.3) {
      items.push('Administration gridlocked by opposition obstruction (effectiveness ' + Math.round(adminEffectiveness * 100) + '%).');
    }

    // At most one real proposal per elapsed quarter (0.25 years)
    var quarterDt = 0.25;
    if (ai.lastActionElapsed !== null && (now - ai.lastActionElapsed) < quarterDt) return;

    var E = root.ENGINE;
    if (!E || typeof E.applyPolicy !== 'function' || typeof E.applyBudget !== 'function') return;

    // Deterministic proposal seed
    var seed = 'aiadmin:' + (st.scenario || 'default') + ':' + st.turn + ':' + Math.floor(now / quarterDt);
    var r = detRand(seed);

    // Try a real policy shift or budget change using shared validators
    var proposal = null;
    var result = null;

    // Budget proposals: pick a category and modest multiplier change
    var BUDGET = root.BUDGET_CATS || [];
    if (r < 0.5 && BUDGET.length) {
      var bIdx = Math.floor(detRand(seed + ':budget') * BUDGET.length);
      var cat = BUDGET[bIdx];
      if (cat && !cat.locked) {
        var current = (st.budget && st.budget.mult && st.budget.mult[cat.id]) || 1;
        var delta = detRand(seed + ':delta') < 0.5 ? 0.9 : 1.1;
        var to = round(current * delta, 2);
        // Only propose if meaningful change
        if (Math.abs(to - current) > 0.05) {
          proposal = { type: 'budget', id: cat.id, value: to };
          st._aiAdminAction = true;
          try { result = E.applyBudget(st, cat.id, to); }
          finally { st._aiAdminAction = false; }
        }
      }
    }

    // Policy proposals: pick a non-slider policy with a non-default option
    if (!proposal && root.POLICY_DEFS) {
      var policies = root.POLICY_DEFS.filter(function (p) {
        return p.kind === 'select' && p.id !== 'ubi' && p.id !== 'democracy';
      });
      if (policies.length) {
        var pIdx = Math.floor(detRand(seed + ':policy') * policies.length);
        var pol = policies[pIdx];
        var opts = pol.options.filter(function (o) { return o.id !== 'off' && o.id !== pol.def; });
        if (opts.length) {
          var oIdx = Math.floor(detRand(seed + ':opt') * opts.length);
          var opt = opts[oIdx];
          proposal = { type: 'policy', id: pol.id, value: opt.id };
          st._aiAdminAction = true;
          try { result = E.applyPolicy(st, pol.id, opt.id); }
          finally { st._aiAdminAction = false; }
        }
      }
    }

    if (proposal) {
      ai.lastActionElapsed = now;
      var rec = {
        turn: st.turn,
        elapsed: now,
        type: proposal.type,
        id: proposal.id,
        value: proposal.value,
        result: result ? { ok: result.ok, msg: result.msg } : { ok: false, msg: 'No result' },
        periodLabel: periodLabel(st)
      };
      ai.proposals.push(rec);
      var status = (result && result.ok) ? 'enacted' : 'blocked';
      items.push('AI Administration proposed ' + proposal.type + ' ' + proposal.id + '=' + proposal.value + ' (' + status + ').');
    }
  }

  /* ---- exports ---- */
  return {
    OPPOSITION_ACTIONS: OPPOSITION_ACTIONS,
    initOpposition: initOpposition,
    activateOpposition: activateOpposition,
    deactivateOpposition: deactivateOpposition,
    applyOppositionAction: applyOppositionAction,
    canUseOppositionAction: canUseOppositionAction,
    tickOpposition: tickOpposition,
    tickAIAdministration: tickAIAdministration
  };
});
