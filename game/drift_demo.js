/* Demonstration of mean-reversion overwriting EC integer seat counts */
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
global.window.HISTORY = require('./data/history.json');
require('./js/modes.js');
const E = require('./js/engine.js');

const g = E.createGame('gfc2008', 'govern', { cadence: 'quarterly' });

// Advance to turn 20 (2012 presidential election)
for (let t = 0; t < 20; t++) E.advanceTurn(g);

console.log('After presidential election turn 20:');
console.log('  house=' + g.party.house + ' (type=' + typeof g.party.house + ')');
console.log('  senate=' + g.party.senate + ' (type=' + typeof g.party.senate + ')');
console.log('  governors=' + g.party.governors + ' (type=' + typeof g.party.governors + ')');

// Advance one more turn (non-election)
E.advanceTurn(g);
console.log('\nAfter one non-election turn (turn 21):');
console.log('  house=' + g.party.house + ' (type=' + typeof g.party.house + ')');
console.log('  senate=' + g.party.senate + ' (type=' + typeof g.party.senate + ')');
console.log('  governors=' + g.party.governors + ' (type=' + typeof g.party.governors + ')');

// Advance to midterm turn 28 (2014)
for (let t = g.turn; t < 28; t++) E.advanceTurn(g);
console.log('\nAfter midterm turn 28 (2014):');
console.log('  house=' + g.party.house + ' (type=' + typeof g.party.house + ')');
console.log('  senate=' + g.party.senate + ' (type=' + typeof g.party.senate + ')');
console.log('  governors=' + g.party.governors + ' (type=' + typeof g.party.governors + ')');
console.log('  midterms.length=' + g.midterms.length);
console.log('  congressElections.length=' + g.congressElections.length);

// Show that both legacy midterm AND EC elections ran
const lastMid = g.midterms[g.midterms.length - 1];
const lastHouse = g.congressElections.filter(function(c) { return c.type === 'house'; }).pop();
console.log('\nLegacy midterm report: house=' + (lastMid ? lastMid.house : 'N/A'));
console.log('EC House election: seatsD=' + (lastHouse ? lastHouse.result.seatsD : 'N/A'));
