/* Reusable read-only-source runtime for Observatory diagnostics.
   Temporary in-memory uncertainty draws are always scoped and restored by callers.
   This is the nightly load order, not the isolated historical-replay loader. */
'use strict';
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var MODULES = [
  'data.js', 'acts_content.js', 'scenario_2016.js', 'realworld_events.js',
  'scenario_2030.js', 'devolution.js', 'fiscal_data.js', 'fiscal_engine.js',
  'det_rand.js', 'campaign_state.js', 'opposition.js', 'states.js',
  'electoral_college.js', 'candidates.js', 'supreme_court.js', 'ai_rival.js',
  'delayed_outcomes.js', 'attribution.js', 'media_control.js', 'vice_act.js',
  'compass_axes.js', 'sector_matrix.js', 'time_kernel.js', 'macro_v1.js',
  'big_cycle.js', 'engine.js', 'personas.js', 'world_powers.js'
];
var PARAMETER_PATHS = [
  ['LABOR', 'okunGap'], ['LABOR', 'laborReversion'], ['LABOR', 'naturalUnemployment'],
  ['DEBT', 'riskFree'], ['DEBT', 'termPremium'], ['DEBT', 'debtDragMax'],
  ['DEBT', 'dragMid'], ['DEBT', 'dragSteep']
];
var SHOCK_EVENTS = ['gfc', 'realign', 'dbe'];
var SHOCK_TABLES = ['shocks', 'unempShock', 'outlayShock', 'detShock'];

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function sha256(pathname) { return crypto.createHash('sha256').update(fs.readFileSync(pathname)).digest('hex'); }
function productionHashes(gameRoot) {
  return {
    'js/engine.js': sha256(path.join(gameRoot, 'js', 'engine.js')),
    'js/data.js': sha256(path.join(gameRoot, 'js', 'data.js'))
  };
}
function loadRuntime(gameRoot) {
  var root = path.resolve(gameRoot || path.join(__dirname, '..', '..'));
  global.window = {};
  MODULES.forEach(function (id) {
    var filename = path.join(root, 'js', id);
    delete require.cache[require.resolve(filename)];
    require(filename);
  });
  var w = global.window;
  if (!w.ENGINE || !w.PERSONAS || !w.TIME_KERNEL || !w.MACRO_V1) throw new Error('Incomplete diagnostic runtime');
  return {
    gameRoot: root, window: w, ENGINE: w.ENGINE, PERSONAS: w.PERSONAS,
    TIME_KERNEL: w.TIME_KERNEL, MACRO_V1: w.MACRO_V1, EVENTS: w.EVENTS,
    moduleLoadOrder: MODULES.slice(), hashesBefore: productionHashes(root)
  };
}
function captureCalibration(rt) {
  var out = { parameters: {}, events: {} };
  PARAMETER_PATHS.forEach(function (entry) {
    out.parameters[entry.join('.')] = rt.MACRO_V1[entry[0]][entry[1]];
  });
  SHOCK_EVENTS.forEach(function (id) {
    var ev = rt.EVENTS[id] || {};
    out.events[id] = {};
    SHOCK_TABLES.forEach(function (key) { out.events[id][key] = clone(ev[key] || {}); });
  });
  return out;
}
function restoreCalibration(rt, saved) {
  PARAMETER_PATHS.forEach(function (entry) {
    rt.MACRO_V1[entry[0]][entry[1]] = saved.parameters[entry.join('.')];
  });
  SHOCK_EVENTS.forEach(function (id) {
    if (!rt.EVENTS[id]) return;
    SHOCK_TABLES.forEach(function (key) {
      var original = saved.events[id][key];
      if (Object.keys(original).length) rt.EVENTS[id][key] = clone(original);
      else if (rt.EVENTS[id][key]) rt.EVENTS[id][key] = clone(original);
    });
  });
}
function scaleTable(table, factor) {
  Object.keys(table || {}).forEach(function (key) {
    if (typeof table[key] === 'number') table[key] *= factor;
    else if (table[key] && typeof table[key] === 'object') scaleTable(table[key], factor);
  });
}
function applyDraw(rt, scenarioId, draw) {
  Object.keys(draw.parameters || {}).forEach(function (key) {
    var parts = key.split('.');
    rt.MACRO_V1[parts[0]][parts[1]] = draw.parameters[key];
  });
  var eventId = scenarioId === 'gfc2008' ? 'gfc' : scenarioId === 'realign2016' ? 'realign' : scenarioId === 'dbe2030' ? 'dbe' : null;
  var ev = eventId && rt.EVENTS[eventId];
  if (ev) SHOCK_TABLES.forEach(function (key) { scaleTable(ev[key], draw.shockScale); });
}
function assertCalibrationRestored(rt, saved, hashesBefore) {
  var after = captureCalibration(rt);
  if (JSON.stringify(after) !== JSON.stringify(saved)) throw new Error('Temporary calibration mutation was not restored');
  var hashesAfter = productionHashes(rt.gameRoot);
  if (JSON.stringify(hashesAfter) !== JSON.stringify(hashesBefore)) throw new Error('Production source hash changed during diagnostic');
  return hashesAfter;
}
function calendarEndpoint(rt, scenarioId, turns, cadence) {
  var g = rt.ENGINE.createGame(scenarioId, 'govern', { cadence: cadence || 'quarterly' });
  var idx = turns + (g.clock ? g.clock.turnOffset : 0);
  var period = g._calendar && g._calendar[idx];
  if (!period) throw new Error('No calendar endpoint for ' + scenarioId + ' turn ' + turns);
  return clone(period);
}
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(function (key) {
      return JSON.stringify(key) + ':' + canonical(value[key]);
    }).join(',') + '}';
  }
  if (typeof value === 'number' && !Number.isFinite(value)) return JSON.stringify(String(value));
  return JSON.stringify(value);
}
function stateDigest(g) {
  return crypto.createHash('sha256').update(JSON.stringify(g, function (key, value) {
    return key === '_calendar' ? undefined : value;
  })).digest('hex');
}
module.exports = {
  MODULES: MODULES, PARAMETER_PATHS: PARAMETER_PATHS, clone: clone,
  loadRuntime: loadRuntime, productionHashes: productionHashes,
  captureCalibration: captureCalibration, restoreCalibration: restoreCalibration,
  applyDraw: applyDraw, assertCalibrationRestored: assertCalibrationRestored,
  calendarEndpoint: calendarEndpoint, canonical: canonical, stateDigest: stateDigest
};
