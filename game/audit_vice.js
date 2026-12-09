global.window = {};
require("./js/data.js");
require("./js/acts_content.js");
require("./js/scenario_2016.js");
require("./js/realworld_events.js");
require("./js/scenario_2030.js");
require("./js/devolution.js");
require("./js/fiscal_data.js");
require("./js/fiscal_engine.js");
require("./js/det_rand.js");
require("./js/campaign_state.js");
require("./js/opposition.js");
require("./js/states.js");
require("./js/electoral_college.js");
require("./js/candidates.js");
require("./js/supreme_court.js");
require("./js/ai_rival.js");
require("./js/delayed_outcomes.js");
require("./js/attribution.js");
require("./js/media_control.js");
require("./js/vice_act.js");
require("./js/compass_axes.js");
require("./js/sector_matrix.js");
require("./js/time_kernel.js");
require("./js/macro_v1.js");
require("./js/big_cycle.js");
const ENGINE = require("./js/engine.js");

var g = ENGINE.createGame();
var VA = global.window.VICE_ACT;
var FE = global.window.FISCAL_ENGINE;

console.log("=== ISSUE 1: VICE ACT INTEGRATION AUDIT ===");
console.log("Initial state has vicePolicy:", !!g.vicePolicy);
console.log("VA.applyViceOption exists:", typeof VA.applyViceOption);

var r = VA.applyViceOption(g, "gambling", "legal");
console.log("Apply gambling legal:", r.ok, r.msg);
console.log("vicePolicy after apply:", JSON.stringify(g.vicePolicy));

var fx = { demand: 0, revAdd: 0, sentAdd: 0, odPct: 0, incarcPct: 0, legitAdd: 0 };
VA.tickVice(g, fx);
console.log("fx after tickVice:", JSON.stringify(fx));

console.log("\n--- Vice Act missing integration points ---");
console.log("1. NO PC cost for applying vice options");
console.log("2. NO upkeep cost");
console.log("3. NO lag/ramp mechanism");
console.log("4. NO budget line linkage (vice acts don't consolidate any budget category)");
console.log("5. Only drug/sexwork have voter groupQueue pushes; gambling/pornography have NONE");
console.log("6. Gambling financialHarm only affects sentiment, no voter backlash");

console.log("\n=== ISSUE 2: SUPER PAC RECEIPTS UNLIMITED ===");
g.financeAccounts = FE.initFinanceAccounts(100);
g.superPACs = FE.initSuperPAC();
var created = FE.createSuperPAC(g, "Test PAC", 0);
var pacId = created.pac.id;
var r2 = FE.receiveSuperPACReceipt(g, pacId, 999999, "dark_money");
console.log("Huge receipt (999999M) result:", r2.ok, r2.msg);
console.log("PAC balance after:", g.superPACs.committees.find(function(p){return p.id===pacId;}).balance);

console.log("\n=== ISSUE 3: TREASURY FUNDING ===");
console.log("Treasury initial balance:", g.financeAccounts.treasury.balance);
console.log("No conversion action adds cash to Treasury from general operations");
var convDefs = global.window.FISCAL_DATA.CONVERSION_ACTIONS;
Object.keys(convDefs).forEach(function(k) {
  var d = convDefs[k];
  var credit = d.credit.account || (d.credit.kind || "");
  if (credit === "treasury" || d.credit.account === "treasury") {
    console.log("  Found treasury credit:", k, "->", JSON.stringify(d.credit));
  }
});

console.log("\n=== ISSUE 4: TAX REBALANCE/VAT ===");
console.log("Legacy tax slider (policy id=tax) uses fx.revAdd = value/10*0.45");
console.log("But fiscal_engine taxState.vat is a separate instrument");
console.log("tax_ui.js edits taxState only; no linkage to legacy tax slider");

var ts = FE.initTaxState();
console.log("Tax instruments:", Object.keys(ts).join(", "));

console.log("\n=== ISSUE 5: NEW SECTORS ===");
global.window.NEW_SECTORS.forEach(function(s) {
  console.log("Sector " + s.id + ": " + s.name + " at " + s.gdpPct + "% GDP");
});

var g2 = ENGINE.createGame();
var beforePC = g2.pc;
var sr = ENGINE.addSector(g2, "universal_prek");
console.log("addSector result:", sr.ok, sr.msg);
console.log("PC before:", beforePC, "after:", g2.pc);
console.log("Sector in g2.sectors:", JSON.stringify(g2.sectors));

var sdef = global.window.NEW_SECTORS.find(function(x){return x.id==="universal_prek";});
console.log("Sector fx100:", JSON.stringify(sdef.fx100));
console.log("Sector has no lag, no upkeep, no optionGroups, no budget link");
