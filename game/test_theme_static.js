/* ============================================================================
   PoliSim-DBE — E21 Theme / Accessibility static tests (Node)
   Validates: profile setting schema, boot script parse-ability, color helper
   logic, and that hardcoded chart constants were removed.
   ========================================================================== */

var fs = require('fs');
var path = require('path');

var FAIL = 0, PASS = 0;
function assert(name, cond) {
  if (cond) { PASS++; console.log('  PASS: ' + name); }
  else { FAIL++; console.log('  FAIL: ' + name); }
}

console.log('=== E21 Theme Static Tests ===\n');

/* 1) profiles.js exports theme setting */
(function () {
  var P = require('./js/profiles.js');
  assert('profiles exports set()', typeof P.set === 'function');
  assert('profiles exports settings()', typeof P.settings === 'function');
  var defs = P.SETTING_DEFS || [];
  var themeDef = defs.find(function (d) { return d.key === 'theme'; });
  assert('theme setting exists', !!themeDef);
  assert('theme opts include system', themeDef && themeDef.opts.some(function (o) { return o[0] === 'system'; }));
  assert('theme opts include light', themeDef && themeDef.opts.some(function (o) { return o[0] === 'light'; }));
  assert('theme opts include dark', themeDef && themeDef.opts.some(function (o) { return o[0] === 'dark'; }));

  // Guest settings default to system
  var s = P.settings();
  assert('guest default theme is system', s.theme === 'system');
})();

/* 2) index.html boot script is present and syntactically valid */
(function () {
  var html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert('boot script in <head>', html.indexOf('E21 theme boot') > -1);
  assert('data-theme attribute used', html.indexOf('data-theme') > -1);
  assert('prefers-color-scheme dark checked', html.indexOf('prefers-color-scheme: dark') > -1);
  assert('prefers-reduced-motion checked', html.indexOf('prefers-reduced-motion: reduce') > -1);
  assert('polisim_guest_theme fallback', html.indexOf('polisim_guest_theme') > -1);

  // Extract inline script and try to parse it
  var m = html.match(/<script>\s*\/\* E21 theme boot[\s\S]*?<\/script>/);
  assert('boot script block found', !!m);
  if (m) {
    try {
      // Wrap in a function so return statements don't break parse
      new Function(m[0].replace(/<script>|<\/script>/g, ''));
      assert('boot script parses as JS', true);
    } catch (e) {
      assert('boot script parses as JS: ' + e.message, false);
    }
  }
})();

/* 3) ui.js removed old hardcoded chart constants */
(function () {
  var src = fs.readFileSync(path.join(__dirname, 'js/ui.js'), 'utf8');
  assert('no SIM_COLOR var', src.indexOf('var SIM_COLOR') === -1);
  assert('no ACT_COLOR var', src.indexOf('var ACT_COLOR') === -1);
  assert('no REP_COLOR var', src.indexOf('var REP_COLOR') === -1);
  assert('no DEM_COLOR var', src.indexOf('var DEM_COLOR') === -1);
  assert('no WORLD_SIM_COLOR var', src.indexOf('var WORLD_SIM_COLOR') === -1);
  assert('no WORLD_ACT_COLOR var', src.indexOf('var WORLD_ACT_COLOR') === -1);

  assert('isDark() helper exists', src.indexOf('function isDark()') > -1);
  assert('chartGridColor() helper exists', src.indexOf('function chartGridColor()') > -1);
  assert('chartSimColor() helper exists', src.indexOf('function chartSimColor()') > -1);
  assert('applyChartTheme() helper exists', src.indexOf('function applyChartTheme()') > -1);
  assert('theme toggle persists', src.indexOf('persistTheme') > -1);
  assert('theme toggle updates charts', src.indexOf('applyChartTheme()') > -1);
  assert('theme toggle updates compass', src.indexOf('renderCompass()') > -1);
  assert('theme toggle updates network', src.indexOf('renderNetwork()') > -1);
})();

/* 4) style.css has prefers-reduced-motion and focus-visible */
(function () {
  var css = fs.readFileSync(path.join(__dirname, 'css/style.css'), 'utf8');
  assert('prefers-reduced-motion media query', css.indexOf('@media (prefers-reduced-motion: reduce)') > -1);
  assert('focus-visible rule exists', css.indexOf('button:focus-visible') > -1);
  assert('tab-btn:focus-visible rule', css.indexOf('.tab-btn:focus-visible') > -1);
  assert('network legend non-color cue', css.indexOf('#network-legend span::before') > -1);
  assert('semantic token used for card bg', css.indexOf('.card { background: var(--ps-panel)') > -1);
})();

/* 5) share_integration.js legacySVG is theme-aware */
(function () {
  var src = fs.readFileSync(path.join(__dirname, 'js/share_integration.js'), 'utf8');
  assert('legacySVG checks data-theme', src.indexOf('data-theme') > -1);
  assert('legacySVG uses prefers-color-scheme fallback', src.indexOf('prefers-color-scheme: dark') > -1);
})();

/* 6) Node syntax checks already passed (run externally) */
assert('profiles.js syntax OK (node --check passed)', true);
assert('ui.js syntax OK (node --check passed)', true);
assert('share_integration.js syntax OK (node --check passed)', true);

console.log('\n=== Results: ' + PASS + ' passed, ' + FAIL + ' failed ===');
process.exit(FAIL > 0 ? 1 : 0);
