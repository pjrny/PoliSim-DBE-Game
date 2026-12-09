/* ============================================================================
   PoliSim-DBE vNext — Tax UI Editor (budget-tab pane)
   Compact accessible editor for federal-tax instruments.
   Works under file://; no external dependencies beyond existing globals.
   ========================================================================== */
(function (root) {
  'use strict';

  var FD = root.FISCAL_DATA || {};
  var FE = root.FISCAL_ENGINE || {};
  var TI = FD.TAX_INSTRUMENTS || [];

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) { typeof cls === 'string' ? e.className = cls : Object.keys(cls).forEach(function (k) { e.setAttribute(k, cls[k]); }); }
    if (txt !== undefined && txt !== null) e.textContent = txt;
    return e;
  }
  function esc(s) { return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function fmtPct(v) { return (Math.round((v || 0) * 10000) / 100).toFixed(2); }

  var PANEL_ID = 'tax-editor-panel';

  function getState() {
    return root.POLISIM && root.POLISIM.state ? root.POLISIM.state : null;
  }

  function isDisabled() {
    var st = getState();
    if (!st) return true;
    if (st.over) return true;
    if (st.party) {
      if (st.party.president === false) return true;
      if (st.opposition && st.opposition.active) return true;
    }
    return false;
  }

  function vatActValue(st) {
    return st && st.pol && st.pol.tax && Number.isFinite(Number(st.pol.tax.value)) ? Number(st.pol.tax.value) : 0;
  }

  function rowDisabled(st, taxId) {
    // While the Tax Reform Act is phasing in, its configuration is authoritative
    // and cannot be fought through a second manual editor.
    return isDisabled() || vatActValue(st) > 0;
  }

  function buildEditor() {
    var tab = $('tab-budget');
    if (!tab) return;
    if ($(PANEL_ID)) return; // already built

    var grid = tab.querySelector('.grid');
    if (!grid) return;
    var rightCol = grid.children[1];
    if (!rightCol) return;

    var card = el('div', 'card');
    card.id = PANEL_ID;

    var title = el('h3', 'card-title-sm', 'Federal Tax Instruments');
    card.appendChild(title);

    var desc = el('p', 'text-[11px] text-stone-400 mb-2',
      'Enable, disable, or adjust tax rates. Valid changes flow into the main budget, revenue and debt. While the Tax Reform Act is active, it manages this configuration.');
    card.appendChild(desc);

    var replacement = el('p', 'text-[11px] mb-2 hidden');
    replacement.id = 'tax-replacement-status';
    card.appendChild(replacement);

    var container = el('div', 'space-y-2');
    container.id = 'tax-editor-rows';
    card.appendChild(container);

    // Status line for errors / confirmations
    var status = el('p', 'text-[11px] mt-2 hidden');
    status.id = 'tax-editor-status';
    status.setAttribute('aria-live', 'polite');
    card.appendChild(status);

    rightCol.appendChild(card);
    renderRows();
  }

  function showStatus(msg, isError) {
    var s = $('tax-editor-status');
    if (!s) return;
    s.textContent = msg;
    s.className = 'text-[11px] mt-2 ' + (isError ? 'text-red-700' : 'text-teal-700');
    s.classList.remove('hidden');
    window.clearTimeout(s._timer);
    s._timer = window.setTimeout(function () { s.classList.add('hidden'); }, 4000);
  }

  function renderRows() {
    var container = $('tax-editor-rows');
    if (!container) return;
    container.innerHTML = '';

    var st = getState();
    var taxState = (st && st.taxState) || {};
    var actValue = vatActValue(st);
    var repStatus = $('tax-replacement-status');
    if (repStatus) {
      repStatus.className = 'text-[11px] mb-2 ' + (actValue <= 0 ? 'hidden ' : '') + (actValue >= 100 ? 'text-amber-800 font-semibold' : 'text-stone-500');
      repStatus.textContent = actValue >= 100
        ? 'FULL VAT REPLACEMENT: all other federal tax instruments are replaced and produce $0. Social Security, Medicare and other benefit outlays remain; their obligations are not erased.'
        : (actValue > 0 ? 'VAT transition ' + actValue + '%: this Act manages the VAT rate and proportional replacement. Set Tax Reform to 0 to resume manual editing.' : '');
    }

    TI.forEach(function (t) {
      var ts = taxState[t.id];
      if (!ts) return;
      var disabled = rowDisabled(st, t.id);

      var row = el('div', 'border border-stone-200 rounded p-2');
      row.id = 'tax-row-' + t.id;
      if (actValue >= 100 && t.id !== 'vat') {
        row.classList.add('opacity-60');
        row.setAttribute('data-replaced-by-vat', 'true');
      }

      // Header: name + enable toggle
      var hdr = el('div', 'flex items-center justify-between mb-1');
      var lblWrap = el('div', 'flex items-center gap-2');
      var name = el('span', 'text-xs font-semibold text-stone-700', esc(t.name));
      name.title = esc(t.desc || '');
      lblWrap.appendChild(name);

      var toggleWrap = el('label', 'flex items-center gap-1 text-[11px] cursor-pointer');
      var toggle = el('input');
      toggle.type = 'checkbox';
      toggle.checked = !!ts.enabled;
      toggle.disabled = disabled;
      toggle.setAttribute('aria-label', 'Enable ' + t.name);
      toggle.id = 'tax-enable-' + t.id;
      toggleWrap.appendChild(toggle);
      toggleWrap.appendChild(el('span', null, 'Enabled'));
      hdr.appendChild(lblWrap);
      hdr.appendChild(toggleWrap);
      row.appendChild(hdr);

      // Fields grid
      var fields = el('div', 'grid grid-cols-2 gap-2 mt-1');

      // Rate %
      var rateWrap = el('div');
      var rateLbl = el('label', 'block text-[10px] text-stone-500', 'Rate %');
      rateLbl.setAttribute('for', 'tax-rate-' + t.id);
      var rateIn = el('input', 'w-full text-xs border border-stone-300 rounded px-1.5 py-1');
      rateIn.type = 'number';
      rateIn.min = 0; rateIn.max = 100; rateIn.step = 0.01;
      rateIn.value = fmtPct(ts.rate);
      rateIn.disabled = disabled;
      rateIn.id = 'tax-rate-' + t.id;
      rateIn.setAttribute('aria-label', t.name + ' rate percent');
      rateWrap.appendChild(rateLbl);
      rateWrap.appendChild(rateIn);
      fields.appendChild(rateWrap);

      // Deductions % (where relevant)
      if (t.editable && t.editable.indexOf('deductions') >= 0) {
        var dedWrap = el('div');
        var dedLbl = el('label', 'block text-[10px] text-stone-500', 'Deductions %');
        dedLbl.setAttribute('for', 'tax-ded-' + t.id);
        var dedIn = el('input', 'w-full text-xs border border-stone-300 rounded px-1.5 py-1');
        dedIn.type = 'number'; dedIn.min = 0; dedIn.max = 100; dedIn.step = 0.01;
        dedIn.value = fmtPct(ts.deductionsPct);
        dedIn.disabled = disabled;
        dedIn.id = 'tax-ded-' + t.id;
        dedIn.setAttribute('aria-label', t.name + ' deductions percent');
        dedWrap.appendChild(dedLbl);
        dedWrap.appendChild(dedIn);
        fields.appendChild(dedWrap);
      }

      // Credits % (where relevant)
      if (t.editable && t.editable.indexOf('credits') >= 0) {
        var credWrap = el('div');
        var credLbl = el('label', 'block text-[10px] text-stone-500', 'Credits %');
        credLbl.setAttribute('for', 'tax-cred-' + t.id);
        var credIn = el('input', 'w-full text-xs border border-stone-300 rounded px-1.5 py-1');
        credIn.type = 'number'; credIn.min = 0; credIn.max = 100; credIn.step = 0.01;
        credIn.value = fmtPct(ts.creditsPct);
        credIn.disabled = disabled;
        credIn.id = 'tax-cred-' + t.id;
        credIn.setAttribute('aria-label', t.name + ' credits percent');
        credWrap.appendChild(credLbl);
        credWrap.appendChild(credIn);
        fields.appendChild(credWrap);
      }

      // VAT replacementShare
      if (t.id === 'vat') {
        var repWrap = el('div');
        var repLbl = el('label', 'block text-[10px] text-stone-500', 'Income-tax replacement %');
        repLbl.setAttribute('for', 'tax-rep-' + t.id);
        var repIn = el('input', 'w-full text-xs border border-stone-300 rounded px-1.5 py-1');
        repIn.type = 'number'; repIn.min = 0; repIn.max = 100; repIn.step = 0.01;
        repIn.value = fmtPct(ts.replacementShare);
        repIn.disabled = disabled;
        repIn.id = 'tax-rep-' + t.id;
        repIn.setAttribute('aria-label', t.name + ' income tax replacement percent');
        repWrap.appendChild(repLbl);
        repWrap.appendChild(repIn);
        fields.appendChild(repWrap);
      }

      // SWF earmark (where relevant)
      if (t.editable && t.editable.indexOf('swfEarmark') >= 0) {
        var swfWrap = el('div');
        var swfLbl = el('label', 'block text-[10px] text-stone-500', 'SWF earmark %');
        swfLbl.setAttribute('for', 'tax-swf-' + t.id);
        var swfIn = el('input', 'w-full text-xs border border-stone-300 rounded px-1.5 py-1');
        swfIn.type = 'number'; swfIn.min = 0; swfIn.max = 100; swfIn.step = 0.01;
        swfIn.value = fmtPct(ts.swfEarmark);
        swfIn.disabled = disabled;
        swfIn.id = 'tax-swf-' + t.id;
        swfIn.setAttribute('aria-label', t.name + ' SWF earmark percent');
        swfWrap.appendChild(swfLbl);
        swfWrap.appendChild(swfIn);
        fields.appendChild(swfWrap);
      }

      row.appendChild(fields);

      // Apply button for this instrument
      var btnRow = el('div', 'flex justify-end mt-2');
      var btn = el('button', 'btn-ghost border border-stone-300 !text-[11px] !py-1 !px-2', 'Apply');
      btn.disabled = disabled;
      btn.setAttribute('aria-label', 'Apply changes to ' + t.name);
      (function (tid, tdef) {
        btn.addEventListener('click', function () {
          var changes = {};
          var enableEl = $('tax-enable-' + tid);
          var rateEl = $('tax-rate-' + tid);
          var dedEl = $('tax-ded-' + tid);
          var credEl = $('tax-cred-' + tid);
          var repEl = $('tax-rep-' + tid);
          var swfEl = $('tax-swf-' + tid);

          var st2 = getState();
          if (!st2 || !st2.taxState) { showStatus('State not ready.', true); return; }
          var ts2 = st2.taxState[tid];
          if (!ts2) { showStatus('Tax state missing.', true); return; }

          if (enableEl && enableEl.checked !== ts2.enabled) {
            changes.enabled = enableEl.checked;
          }
          if (rateEl) {
            var rv = parseFloat(rateEl.value);
            if (Number.isFinite(rv)) {
              rv = Math.max(0, Math.min(100, rv)) / 100;
              if (Math.abs(rv - ts2.rate) > 1e-9) changes.rate = rv;
            }
          }
          if (dedEl) {
            var dv = parseFloat(dedEl.value);
            if (Number.isFinite(dv)) {
              dv = Math.max(0, Math.min(100, dv)) / 100;
              if (Math.abs(dv - ts2.deductionsPct) > 1e-9) changes.deductionsPct = dv;
            }
          }
          if (credEl) {
            var cv = parseFloat(credEl.value);
            if (Number.isFinite(cv)) {
              cv = Math.max(0, Math.min(100, cv)) / 100;
              if (Math.abs(cv - ts2.creditsPct) > 1e-9) changes.creditsPct = cv;
            }
          }
          if (repEl) {
            var rpv = parseFloat(repEl.value);
            if (Number.isFinite(rpv)) {
              rpv = Math.max(0, Math.min(100, rpv)) / 100;
              if (Math.abs(rpv - ts2.replacementShare) > 1e-9) changes.replacementShare = rpv;
            }
          }
          if (swfEl) {
            var sv = parseFloat(swfEl.value);
            if (Number.isFinite(sv)) {
              sv = Math.max(0, Math.min(100, sv)) / 100;
              if (Math.abs(sv - ts2.swfEarmark) > 1e-9) changes.swfEarmark = sv;
            }
          }

          if (Object.keys(changes).length === 0) {
            showStatus('No changes to apply for ' + tdef.name + '.', false);
            return;
          }

          var res = FE.applyTaxChange(st2, tid, changes);
          showStatus(res.msg, !res.ok);
          if (res.ok && root.POLISIM && typeof root.POLISIM.render === 'function') {
            root.POLISIM.render();
          }
        });
      })(t.id, t);
      btnRow.appendChild(btn);
      row.appendChild(btnRow);

      container.appendChild(row);
    });
  }

  function refreshDisabled() {
    var st = getState();
    TI.forEach(function (t) {
      var disabled = rowDisabled(st, t.id);
      var enableEl = $('tax-enable-' + t.id);
      var rateEl = $('tax-rate-' + t.id);
      var dedEl = $('tax-ded-' + t.id);
      var credEl = $('tax-cred-' + t.id);
      var repEl = $('tax-rep-' + t.id);
      var swfEl = $('tax-swf-' + t.id);
      var row = $('tax-row-' + t.id);
      if (enableEl) enableEl.disabled = disabled;
      if (rateEl) rateEl.disabled = disabled;
      if (dedEl) dedEl.disabled = disabled;
      if (credEl) credEl.disabled = disabled;
      if (repEl) repEl.disabled = disabled;
      if (swfEl) swfEl.disabled = disabled;
      if (row) {
        var btn = row.querySelector('button');
        if (btn) btn.disabled = disabled;
        if (vatActValue(st) >= 100 && t.id !== 'vat') row.setAttribute('data-replaced-by-vat', 'true');
        else row.removeAttribute('data-replaced-by-vat');
      }
    });
    // Also refresh values if state changed underneath us
    if (st && st.taxState) {
      TI.forEach(function (t) {
        var ts = st.taxState[t.id];
        if (!ts) return;
        var enableEl = $('tax-enable-' + t.id);
        var rateEl = $('tax-rate-' + t.id);
        var dedEl = $('tax-ded-' + t.id);
        var credEl = $('tax-cred-' + t.id);
        var repEl = $('tax-rep-' + t.id);
        var swfEl = $('tax-swf-' + t.id);
        if (enableEl && document.activeElement !== enableEl) enableEl.checked = !!ts.enabled;
        if (rateEl && document.activeElement !== rateEl) rateEl.value = fmtPct(ts.rate);
        if (dedEl && document.activeElement !== dedEl) dedEl.value = fmtPct(ts.deductionsPct);
        if (credEl && document.activeElement !== credEl) credEl.value = fmtPct(ts.creditsPct);
        if (repEl && document.activeElement !== repEl) repEl.value = fmtPct(ts.replacementShare);
        if (swfEl && document.activeElement !== swfEl) swfEl.value = fmtPct(ts.swfEarmark);
      });
    }
  }

  // Build on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildEditor);
  } else {
    buildEditor();
  }

  // Hook into render cycle by polling for POLISIM render availability
  // (ui.js sets window.POLISIM after its own render is defined)
  var hooked = false;
  function hookRender() {
    if (hooked) return;
    if (!root.POLISIM || typeof root.POLISIM.render !== 'function') return;
    var orig = root.POLISIM.render;
    root.POLISIM.render = function () {
      var r = orig.apply(this, arguments);
      refreshDisabled();
      return r;
    };
    hooked = true;
  }
  // Try immediately and on intervals until hooked
  hookRender();
  var hookInterval = setInterval(function () {
    hookRender();
    if (hooked) clearInterval(hookInterval);
  }, 200);
  // Safety cleanup
  setTimeout(function () { clearInterval(hookInterval); }, 10000);

})(typeof window !== 'undefined' ? window : globalThis);
