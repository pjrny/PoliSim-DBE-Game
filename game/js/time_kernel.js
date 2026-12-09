/* ============================================================================
   PoliSim-DBE vNext — time_kernel.js (schema-v1)
   Canonical calendar, cadence-invariant elapsed-year helpers, and date-based
   event lookup. Zero-build/browser-global + Node-compatible.

   Cadences:
     - weekly   : exactly 52 periods per calendar year; final period absorbs
                  the calendar remainder (leap-day difference).
     - monthly  : calendar-month boundaries.
     - quarterly: calendar-quarter boundaries.

   All dates stored as ISO-8601 strings at UTC noon to avoid TZ shifts.
   ========================================================================== */
(function (root, factory) {
  var TK = factory(root);
  root.TIME_KERNEL = TK;
  if (typeof module !== 'undefined' && module.exports) module.exports = TK;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var MS_PER_DAY = 86400000;
  var DAYS_PER_YEAR = 365.2425; // Gregorian mean year

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  /* ISO date at UTC noon */
  function isoNoon(y, m, d) {
    return y + '-' + pad(m) + '-' + pad(d) + 'T12:00:00.000Z';
  }
  function parseIso(s) { return new Date(s); }
  function daysBetween(a, b) { return (parseIso(b) - parseIso(a)) / MS_PER_DAY; }
  function yearsBetween(a, b) { return daysBetween(a, b) / DAYS_PER_YEAR; }

  /* ---- calendar generation ---- */
  function generateWeeklyBoundaries(year) {
    var periods = [];
    var start = new Date(Date.UTC(year, 0, 1, 12, 0, 0, 0));
    var endOfYear = new Date(Date.UTC(year + 1, 0, 1, 12, 0, 0, 0));
    var daysInYear = (endOfYear - start) / MS_PER_DAY;
    // Integer-day UTC-noon boundaries. Rounding distributes 7/8-day weeks;
    // the final period ends exactly at the next year's UTC-noon boundary.
    for (var i = 0; i < 52; i++) {
      var startDay = Math.round(i * daysInYear / 52);
      var endDay = i < 51 ? Math.round((i + 1) * daysInYear / 52) : daysInYear;
      var pStart = new Date(start.getTime() + startDay * MS_PER_DAY);
      var pEnd = new Date(start.getTime() + endDay * MS_PER_DAY);
      periods.push({
        periodStart: pStart.toISOString(),
        periodEnd: pEnd.toISOString(),
        dtYears: yearsBetween(pStart.toISOString(), pEnd.toISOString()),
        weekOfYear: i + 1
      });
    }
    return periods;
  }

  function generateMonthlyBoundaries(year) {
    var periods = [];
    for (var m = 0; m < 12; m++) {
      var pStart = new Date(Date.UTC(year, m, 1, 12, 0, 0, 0));
      var pEnd = new Date(Date.UTC(year, m + 1, 1, 12, 0, 0, 0));
      periods.push({
        periodStart: pStart.toISOString(),
        periodEnd: pEnd.toISOString(),
        dtYears: yearsBetween(pStart.toISOString(), pEnd.toISOString()),
        month: m + 1
      });
    }
    return periods;
  }

  function generateQuarterlyBoundaries(year) {
    var periods = [];
    for (var q = 0; q < 4; q++) {
      var pStart = new Date(Date.UTC(year, q * 3, 1, 12, 0, 0, 0));
      var pEnd = new Date(Date.UTC(year, (q + 1) * 3, 1, 12, 0, 0, 0));
      periods.push({
        periodStart: pStart.toISOString(),
        periodEnd: pEnd.toISOString(),
        dtYears: yearsBetween(pStart.toISOString(), pEnd.toISOString()),
        quarter: q + 1
      });
    }
    return periods;
  }

  function generatePeriods(year, cadence) {
    if (cadence === 'weekly') return generateWeeklyBoundaries(year);
    if (cadence === 'monthly') return generateMonthlyBoundaries(year);
    return generateQuarterlyBoundaries(year);
  }

  /* ---- full campaign calendar ----
     Builds a raw calendar starting from Jan 1 of the epoch year, then aligns
     so the period CONTAINING the scenarioEpoch is periodIndex 0.
     This preserves the legacy contract: turn 0 is the opening state.  */
  function buildCalendar(scenarioEpoch, cadence, maxYears) {
    maxYears = maxYears || 30;
    var epoch = parseIso(scenarioEpoch);
    var epochYear = epoch.getUTCFullYear();
    var epochTime = epoch.getTime();
    var all = [];
    // Build enough years before and after to cover the epoch and maxYears forward
    for (var y = epochYear - 1; y <= epochYear + maxYears + 1; y++) {
      var periods = generatePeriods(y, cadence);
      periods.forEach(function (p) {
        all.push({
          schemaVersion: 1,
          cadence: cadence,
          periodStart: p.periodStart,
          periodEnd: p.periodEnd,
          dtYears: p.dtYears,
          scenarioEpoch: scenarioEpoch,
          year: y,
          weekOfYear: p.weekOfYear || null,
          month: p.month || null,
          quarter: p.quarter || null
        });
      });
    }
    // Find the period containing the epoch date
    var startIdx = -1;
    for (var i = 0; i < all.length; i++) {
      var ps = parseIso(all[i].periodStart).getTime();
      var pe = parseIso(all[i].periodEnd).getTime();
      if (epochTime >= ps && epochTime < pe) { startIdx = i; break; }
    }
    if (startIdx < 0) startIdx = 0;
    // Slice from the epoch period; renumber periodIndex
    var aligned = all.slice(startIdx, startIdx + maxYears * (cadence === 'weekly' ? 52 : cadence === 'monthly' ? 12 : 4));
    aligned.forEach(function (p, i) { p.periodIndex = i; });
    return aligned;
  }

  /* ---- sum dtYears over a slice of the calendar ---- */
  function calendarDtSum(calendar, startTurn, endTurn) {
    startTurn = startTurn || 0;
    endTurn = endTurn !== undefined ? endTurn : calendar.length;
    var sum = 0;
    for (var i = startTurn; i < endTurn && i < calendar.length; i++) sum += calendar[i].dtYears;
    return sum;
  }

  /* ---- find period containing a date ---- */
  function findPeriod(calendar, isoDate) {
    var t = parseIso(isoDate).getTime();
    for (var i = 0; i < calendar.length; i++) {
      var c = calendar[i];
      if (t >= parseIso(c.periodStart).getTime() && t < parseIso(c.periodEnd).getTime()) {
        return c;
      }
    }
    return null;
  }

  /* ---- turn-based lookup (legacy bridge) ----
     turn 0 = epoch period (opening state).
     advanceTurn increments turn to 1, which lands in the NEXT period.  */
  function periodAtTurn(calendar, turn) {
    if (turn < 0 || turn >= calendar.length) return null;
    return calendar[turn];
  }

  /* ---- date falls inside period? ---- */
  function dateInPeriod(isoDate, period) {
    var t = parseIso(isoDate).getTime();
    return t >= parseIso(period.periodStart).getTime() && t < parseIso(period.periodEnd).getTime();
  }

  /* ---- canonical time helpers (§3.2 transformations) ---- */
  function compoundAnnualized(ratePct, dtYears) {
    // annualized multiplicative rate: x *= exp(log1p(r) * dt)
    return Math.exp(Math.log1p(ratePct / 100) * dtYears);
  }
  function flowAnnual(annualFlow, dtYears) {
    return annualFlow * dtYears;
  }
  function driftAnnual(annualDrift, dtYears) {
    return annualDrift * dtYears;
  }
  function meanReversion(current, target, kappa, dtYears) {
    // x += (target - x) * (1 - exp(-kappa * dt))
    return current + (target - current) * (1 - Math.exp(-kappa * dtYears));
  }
  function halfLifeDecay(current, halfLifeYears, dtYears) {
    // x *= 0.5^(dt / halfLife)
    return current * Math.pow(0.5, dtYears / halfLifeYears);
  }
  function continuousHazard(lambda, dtYears) {
    // p = 1 - exp(-lambda * dt)
    return 1 - Math.exp(-lambda * dtYears);
  }

  /* ---- quarter-to-cadence conversion helpers ----
     Existing coefficients were authored per quarter (4 per year).
     These convert them to annualized equivalents. ---- */
  function quarterlyToAnnualKappa(quarterlyCoeff) {
    // For mean-reversion: kappa = -4 * ln(1 - a)
    if (quarterlyCoeff >= 1) return Infinity;
    return -4 * Math.log(1 - quarterlyCoeff);
  }
  function quarterlyToAnnualRate(quarterlyRatePct) {
    // Compounding: (1 + r_q/100)^4 - 1
    return (Math.pow(1 + quarterlyRatePct / 100, 4) - 1) * 100;
  }

  /* ---- election date mapping ----
     Map statutory dates (e.g. "first Tuesday after first Monday in November")
     into period indices. For now: use known election years/months. ---- */
  function electionYearPeriods(calendar, electionYears) {
    var out = [];
    electionYears.forEach(function (y) {
      // November election: find period containing Nov 1 of that year
      var novIso = isoNoon(y, 11, 1);
      var p = findPeriod(calendar, novIso);
      if (p) out.push(p.periodIndex);
    });
    return out;
  }

  /* ---- legacy clock bridge: produce {year, quarter} from a period ---- */
  function periodToLegacyClock(period) {
    var d = parseIso(period.periodStart);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + 1;
    var q = Math.ceil(m / 3);
    return { year: y, quarter: q };
  }

  return {
    isoNoon: isoNoon,
    parseIso: parseIso,
    daysBetween: daysBetween,
    yearsBetween: yearsBetween,
    generatePeriods: generatePeriods,
    buildCalendar: buildCalendar,
    calendarDtSum: calendarDtSum,
    findPeriod: findPeriod,
    periodAtTurn: periodAtTurn,
    dateInPeriod: dateInPeriod,
    compoundAnnualized: compoundAnnualized,
    flowAnnual: flowAnnual,
    driftAnnual: driftAnnual,
    meanReversion: meanReversion,
    halfLifeDecay: halfLifeDecay,
    continuousHazard: continuousHazard,
    quarterlyToAnnualKappa: quarterlyToAnnualKappa,
    quarterlyToAnnualRate: quarterlyToAnnualRate,
    electionYearPeriods: electionYearPeriods,
    periodToLegacyClock: periodToLegacyClock,
    MS_PER_DAY: MS_PER_DAY,
    DAYS_PER_YEAR: DAYS_PER_YEAR
  };
});
