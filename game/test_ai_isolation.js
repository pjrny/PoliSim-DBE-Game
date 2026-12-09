/* PoliSim-DBE — rival counterfactual-state isolation tests. */
'use strict';
global.window = {};
require('./js/data.js');
require('./js/acts_content.js');
require('./js/scenario_2016.js');
require('./js/realworld_events.js');
require('./js/scenario_2030.js');
require('./js/devolution.js');
require('./js/fiscal_data.js');
require('./js/fiscal_engine.js');
require('./js/det_rand.js');
require('./js/campaign_state.js');
require('./js/opposition.js');
require('./js/states.js');
require('./js/electoral_college.js');
require('./js/candidates.js');
require('./js/supreme_court.js');
require('./js/ai_rival.js');
require('./js/delayed_outcomes.js');
require('./js/attribution.js');
require('./js/media_control.js');
require('./js/vice_act.js');
require('./js/compass_axes.js');
require('./js/sector_matrix.js');
require('./js/time_kernel.js');
require('./js/macro_v1.js');
require('./js/big_cycle.js');
const E = require('./js/engine.js');
const AI = global.window.AI_RIVAL;
let n = 0;
const failures = [];
function check(x, msg) { n++; if (!x) failures.push(msg); }
function playerPolicy(st) { return JSON.stringify({ pol: st.pol, budget: st.budget, sectors: st.sectors }); }
function playerRunFields(st) {
  return JSON.stringify({
    pol: st.pol, budget: st.budget, sectors: st.sectors,
    pc: st.pc, funds: st.funds, gdp: st.gdp_level,
    unemployment: st.unemployment, debt: st.debt_gdp,
    approval: st.approval, sentiment: st.sentiment,
    elections: st.elections, party: st.party
  });
}

console.log('=== Direct rival action cannot debit or rewrite player ===');
{
  const g = E.createGame('gfc2008', 'govern', { persona: 'statesman' });
  const before = {
    pc: g.pc, funds: g.funds, policies: playerPolicy(g),
    pending: JSON.stringify(g.pendingLog), news: JSON.stringify(g.newsLog)
  };
  g.elapsedYears = 0.25;
  AI.takeRivalTurn(g, []);
  check(g.aiRival.actions.length > 0, 'Rival records at least one validator action');
  check(g.aiRival.actions.some(a => a.ok), 'Rival completes at least one valid action in independent state');
  check(g.pc === before.pc && g.funds === before.funds, 'Rival does not debit player PC or funds');
  check(playerPolicy(g) === before.policies, 'Rival does not rewrite player Acts, budget, or sectors');
  check(JSON.stringify(g.pendingLog) === before.pending && JSON.stringify(g.newsLog) === before.news, 'Rival does not inject player decision/news queues');
  check(playerPolicy(g) !== playerPolicy(g.aiRival.simState), 'Successful rival action changes only rival counterfactual state');
  check(g.aiRival.simState.aiRival === null, 'Counterfactual state cannot recursively embed another rival');
}

console.log('=== Active and inactive rivals leave player simulation identical ===');
{
  const active = E.createGame('gfc2008', 'govern', { cadence: 'quarterly', persona: 'machiavelli' });
  const inactive = E.createGame('gfc2008', 'govern', { cadence: 'quarterly', persona: 'machiavelli' });
  inactive.aiRival.active = false;
  for (let i = 0; i < 8; i++) { E.advanceTurn(active); E.advanceTurn(inactive); }
  check(active.aiRival.actions.length > 0, 'Engine exercised active rival');
  check(playerRunFields(active) === playerRunFields(inactive), 'Rival activity has zero effect on player simulation fields');
  check(active.pc === inactive.pc && active.party.house === inactive.party.house, 'Player resources and seats are rival-independent');
}

console.log('=== Save/import retains independent rival and deterministic continuation ===');
{
  const g = E.createGame('gfc2008', 'govern', { cadence: 'weekly', persona: 'statesman' });
  for (let i = 0; i < 15; i++) E.advanceTurn(g);
  check(g.aiRival.actions.length > 0, 'Weekly cadence produced rival actions');
  const restored = E.importJSON(E.exportJSON(g));
  check(restored.aiRival.simState && restored.aiRival.simState !== restored, 'Restored rival state is present and not an alias');
  check(restored.aiRival.simState.aiRival === null, 'Restored counterfactual remains non-recursive');
  E.advanceTurn(g); E.advanceTurn(restored);
  check(playerRunFields(g) === playerRunFields(restored), 'Restored player continuation is deterministic');
  check(JSON.stringify(g.aiRival.actions) === JSON.stringify(restored.aiRival.actions), 'Restored rival replay is deterministic');
  check(playerPolicy(g) === playerPolicy(restored) && playerPolicy(g.aiRival.simState) === playerPolicy(restored.aiRival.simState), 'Restored player and rival policy states remain separate and deterministic');
}

console.log('\n=== Rival isolation summary ===');
if (failures.length) {
  console.error(failures.length + ' failures / ' + n + ' assertions');
  failures.forEach(f => console.error('✗ ' + f));
  process.exit(1);
}
console.log('All rival isolation checks passed (' + n + ' assertions).');
