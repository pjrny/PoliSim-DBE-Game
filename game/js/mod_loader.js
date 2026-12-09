/* PoliSim-DBE vNext — mod_loader.js
   Democracy 4-style content pack loader: install validated JSON act packs at runtime.

   Pack schema (JSON):
   {
     "name": "My Pack",                    // required, unique per session
     "version": "1.0",                     // optional informational
     "author": "...",                      // optional
     "evidence": "Authored",               // pack-level evidence label (see EVIDENCE_LABELS)
     "policies": [                         // each must pass ENGINE.validateCustomAct
       { "id": "custom_my_act", ... }      // ids MUST match custom_[a-z0-9_]+
     ],
     "axisDeltas": { "custom_my_act": { "econ": -2, "welfare": 3 } },   // optional compass deltas
     "evidenceByAct": { "custom_my_act": "Evaluated—direct" }           // optional per-act overrides
   }

   All installed acts are validated by the SAME validator as the Act Studio
   (ENGINE.validateCustomAct) — modded content obeys the same caps, the same
   determinism rules, and carries an explicit evidence label shown in the UI. */
(function (root) {
  'use strict';

  var EVIDENCE_LABELS = ['Historical', 'Evaluated—direct', 'Evaluated—local/analogous', 'Authored', 'Scenario fiction'];

  var installed = {}; // packName -> { defs: [...], axisDeltaKeys: [...] }

  function engine() { return root.ENGINE || null; }
  function compassAxes() { return root.COMPASS_AXES || null; }
  function policyDefs() { return root.POLICY_DEFS || []; }

  function validate(pack) {
    var errors = [];
    if (!pack || typeof pack !== 'object') return ['Pack must be a JSON object.'];
    if (typeof pack.name !== 'string' || !pack.name.trim()) errors.push('Pack needs a name.');
    if (pack.evidence !== undefined && EVIDENCE_LABELS.indexOf(pack.evidence) < 0)
      errors.push('Unknown evidence label "' + pack.evidence + '" — allowed: ' + EVIDENCE_LABELS.join(', ') + '.');
    if (!Array.isArray(pack.policies) || pack.policies.length === 0) errors.push('Pack needs a non-empty "policies" array.');
    var E = engine();
    if (!E || typeof E.validateCustomAct !== 'function') {
      errors.push('ENGINE.validateCustomAct unavailable — load engine.js before installing packs.');
      return errors;
    }
    var ids = {};
    (pack.policies || []).forEach(function (def) {
      var v = E.validateCustomAct(def);
      if (!v.ok) errors.push('Act "' + (def && def.id) + '": ' + v.msg);
      if (ids[def.id]) errors.push('Duplicate act id "' + def.id + '" inside pack.');
      ids[def.id] = true;
      if (policyDefs().some(function (p) { return p.id === def.id; }))
        errors.push('Act id "' + def.id + '" already exists in the base game.');
    });
    var evByAct = pack.evidenceByAct || {};
    Object.keys(evByAct).forEach(function (id) {
      if (EVIDENCE_LABELS.indexOf(evByAct[id]) < 0)
        errors.push('Unknown evidence label "' + evByAct[id] + '" for act "' + id + '".');
    });
    return errors;
  }

  /* Install a pack: register every act through the engine's own validator/registry,
     then register compass axis deltas and evidence labels. Returns a result object. */
  function install(pack) {
    var errors = validate(pack);
    if (errors.length) return { ok: false, errors: errors, added: [] };
    if (installed[pack.name]) return { ok: false, errors: ['Pack "' + pack.name + '" is already installed. Uninstall it first.'], added: [] };
    var E = engine();
    var added = [];
    for (var i = 0; i < pack.policies.length; i++) {
      var r = E.registerCustomAct(pack.policies[i]);
      if (!r.ok) {
        // roll back what we added so far
        added.forEach(function (id) { E.unregisterCustomAct(id); });
        return { ok: false, errors: ['Registration failed at "' + pack.policies[i].id + '": ' + r.msg], added: [] };
      }
      added.push(pack.policies[i].id);
    }
    // compass axis deltas
    var CA = compassAxes();
    var axisKeys = [];
    if (CA && CA.ACT_AXIS_DELTAS && pack.axisDeltas) {
      Object.keys(pack.axisDeltas).forEach(function (actId) {
        if (added.indexOf(actId) < 0) return; // only deltas for acts this pack added
        CA.ACT_AXIS_DELTAS[actId] = pack.axisDeltas[actId];
        axisKeys.push(actId);
      });
    }
    // evidence labels (for UI surfacing)
    var evidence = {};
    (pack.policies || []).forEach(function (def) {
      evidence[def.id] = (pack.evidenceByAct && pack.evidenceByAct[def.id]) || pack.evidence || 'Authored';
    });
    installed[pack.name] = { version: pack.version || null, author: pack.author || null, defs: added.slice(), axisDeltaKeys: axisKeys, evidence: evidence };
    return { ok: true, errors: [], added: added, pack: pack.name };
  }

  function uninstall(packName) {
    var rec = installed[packName];
    if (!rec) return { ok: false, msg: 'Pack "' + packName + '" is not installed.' };
    var E = engine();
    rec.defs.forEach(function (id) { if (E && E.unregisterCustomAct) E.unregisterCustomAct(id); });
    var CA = compassAxes();
    if (CA && CA.ACT_AXIS_DELTAS) rec.axisDeltaKeys.forEach(function (k) { delete CA.ACT_AXIS_DELTAS[k]; });
    delete installed[packName];
    return { ok: true, msg: 'Pack "' + packName + '" removed (' + rec.defs.length + ' acts).' };
  }

  function list() {
    return Object.keys(installed).map(function (name) {
      var r = installed[name];
      return { name: name, version: r.version, author: r.author, acts: r.defs.slice(), evidence: r.evidence };
    });
  }

  function loadFromText(text) {
    var pack;
    try { pack = JSON.parse(text); } catch (e) { return { ok: false, errors: ['Invalid JSON: ' + e.message] }; }
    return install(pack);
  }

  /* Browser helper: wire a <input type="file"> to load a pack. */
  function bindFileInput(inputEl, onResult) {
    if (!inputEl || !inputEl.addEventListener) return { ok: false, msg: 'bindFileInput needs a DOM input element.' };
    inputEl.addEventListener('change', function () {
      var f = inputEl.files && inputEl.files[0];
      if (!f) return;
      var reader = new root.FileReader();
      reader.onload = function () {
        var r = loadFromText(String(reader.result));
        if (onResult) onResult(r);
      };
      reader.readAsText(f);
      inputEl.value = '';
    });
    return { ok: true, msg: 'File input bound.' };
  }

  /* Node/browser self-test with a demo pack (evidence-labeled). */
  function selfTest() {
    var failures = [];
    function check(cond, msg) { if (!cond) failures.push(msg); }
    var demo = {
      name: 'Demo Pack (self-test)',
      version: '0.1',
      evidence: 'Authored',
      policies: [{
        id: 'custom_selftest_act', name: 'Self-Test Act', kind: 'select', cat: 'welfare',
        def: 'off', lag: 2,
        desc: 'Validation-only act; uninstalls at the end of selfTest.',
        cost: 'None.', expected: 'None.',
        options: [
          { id: 'off', label: 'Off', pc: 0, fx: {}, groups: {} },
          { id: 'on', label: 'On', pc: 5, fx: { demand: 0.1 }, groups: { workers: 1 } }
        ]
      }],
      axisDeltas: { custom_selftest_act: { welfare: 2 } }
    };
    var E = engine();
    check(!!E, 'engine present');
    if (E) {
      var bad = validate({ name: 'Bad', policies: [{ id: 'no_prefix', name: 'X', kind: 'select', options: [] }] });
      check(bad.length > 0, 'validate must reject non-custom ids / bad options');
      var r = install(demo);
      check(r.ok, 'demo pack installs: ' + (r.errors || []).join('; '));
      check(policyDefs().some(function (p) { return p.id === 'custom_selftest_act'; }), 'act visible in POLICY_DEFS');
      var CA = compassAxes();
      if (CA) {
        var d = CA.computeActDelta('custom_selftest_act', 'off', 'on', 1);
        check(d && d.welfare === 2, 'axis delta registered (welfare=2), got ' + JSON.stringify(d));
      }
      check(list().some(function (p) { return p.name === demo.name && p.evidence.custom_selftest_act === 'Authored'; }), 'evidence label recorded');
      var u = uninstall(demo.name);
      check(u.ok, 'demo pack uninstalls');
      check(!policyDefs().some(function (p) { return p.id === 'custom_selftest_act'; }), 'act removed from POLICY_DEFS');
    }
    return { passed: failures.length === 0, failures: failures };
  }

  var MOD_LOADER = {
    EVIDENCE_LABELS: EVIDENCE_LABELS,
    validate: validate,
    install: install,
    uninstall: uninstall,
    list: list,
    loadFromText: loadFromText,
    bindFileInput: bindFileInput,
    selfTest: selfTest
  };
  root.MOD_LOADER = MOD_LOADER;
  if (typeof module !== 'undefined' && module.exports) module.exports = MOD_LOADER;
})(typeof window !== 'undefined' ? window : globalThis);
