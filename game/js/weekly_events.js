/* ============================================================================
   PoliSim-DBE vNext — honest weekly decision briefings
   Historical anchors remain quarter-level public-record context. Generated
   choices are explicitly COUNTERFACTUAL; no exact-week/state event is invented.
   2026+ material is PROJECTION / AUTHORED SCENARIO content.
   ========================================================================== */
(function (root) {
  'use strict';

  var GROUPS = ['workers', 'capitalists', 'youth', 'seniors', 'religious', 'immigrants', 'technocrats'];
  var STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];
  var STATE_NAMES = {AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
  var REFERENCE_DESKS = {
    congress: { name: 'Congress.gov — legislation and votes', url: 'https://www.congress.gov/' },
    state: { name: 'USA.gov — state governments', url: 'https://www.usa.gov/state-governments' },
    company: { name: 'U.S. Bureau of Labor Statistics', url: 'https://www.bls.gov/' },
    disaster: { name: 'FEMA — disaster response and recovery', url: 'https://www.fema.gov/' },
    world: { name: 'U.S. Department of State', url: 'https://www.state.gov/' },
    social: { name: 'U.S. Census Bureau', url: 'https://www.census.gov/' },
    economy: { name: 'Federal Reserve — economic information', url: 'https://www.federalreserve.gov/data.htm' }
  };

  function a(id, quarter, title, context, category, sourceName, url) {
    return { id: 'anchor-' + id, quarter: quarter, title: title, headline: context, context: context,
      category: category, sources: [{ name: sourceName, url: url }] };
  }

  /* Supplemental public-record anchors for quarters not already covered by the
     original event pack. These are context anchors, not fake weekly incidents. */
  var SUPPLEMENTAL_ANCHORS = [
    a('2008q2-housing', 'Q2 2008', 'Housing and credit-market stress', 'The housing downturn and credit-market disruption remain central national policy problems during the second quarter.', 'economy', 'Federal Reserve — 2008 policy actions', 'https://www.federalreserve.gov/monetarypolicy/2008.htm'),
    a('2009q1-arra', 'Q1 2009', 'American Recovery and Reinvestment Act', 'Congress enacts a major fiscal response to the deepening recession in February 2009.', 'congress', 'Congress.gov — H.R. 1, 111th Congress', 'https://www.congress.gov/bill/111th-congress/house-bill/1'),
    a('2010q4-midterms', 'Q4 2010', '2010 midterm elections', 'The 2010 midterms change control of the House and reshape the governing coalition.', 'congress', 'Federal Election Commission — election results', 'https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/'),
    a('2011q1-japan', 'Q1 2011', 'Japan earthquake, tsunami and nuclear emergency', 'The March 2011 disaster in Japan prompts humanitarian assistance and a worldwide review of nuclear and supply-chain risks.', 'disaster', 'USAID — Japan earthquake and tsunami', 'https://www.usaid.gov/'),
    a('2011q4-eurozone', 'Q4 2011', 'Eurozone sovereign-debt stress', 'European sovereign-debt stress remains a major channel of global financial and trade uncertainty.', 'world', 'International Monetary Fund — Europe', 'https://www.imf.org/en/Countries/EUR'),
    a('2012q2-drought', 'Q2 2012', 'Widespread U.S. drought', 'Severe drought affects agriculture, food prices, water managers and state governments in 2012.', 'disaster', 'NOAA — drought information', 'https://www.drought.gov/'),
    a('2012q3-isaac', 'Q3 2012', 'Hurricane Isaac and Gulf Coast flooding', 'Hurricane Isaac brings damaging winds, storm surge and flooding to the Gulf Coast in August 2012.', 'disaster', 'NOAA — National Hurricane Center', 'https://www.nhc.noaa.gov/'),
    a('2013q1-sequester', 'Q1 2013', 'Federal budget sequestration', 'Automatic federal spending reductions take effect in March 2013, forcing agencies and contractors to revise plans.', 'congress', 'Congressional Budget Office — sequestration', 'https://www.cbo.gov/topics/budget'),
    a('2013q3-syria', 'Q3 2013', 'Syria chemical-weapons crisis', 'The Syrian chemical-weapons crisis and subsequent diplomacy dominate foreign-policy debate.', 'world', 'OPCW — Syria', 'https://www.opcw.org/syria'),
    a('2014q1-crimea', 'Q1 2014', 'Crimea and the Ukraine crisis', 'Russia’s annexation of Crimea triggers sanctions, alliance consultation and an international diplomatic crisis.', 'world', 'United Nations — Ukraine', 'https://www.un.org/en/'),
    a('2014q2-ebola', 'Q2 2014', 'West African Ebola outbreak', 'The expanding Ebola outbreak in West Africa becomes an international public-health and preparedness challenge.', 'world', 'CDC — Ebola outbreak history', 'https://www.cdc.gov/ebola/about/index.html'),
    a('2014q4-midterms', 'Q4 2014', '2014 midterm elections', 'The 2014 midterms change Senate control and alter the legislative outlook.', 'congress', 'Federal Election Commission — election results', 'https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/'),
    a('2015q1-net-neutrality', 'Q1 2015', 'FCC adopts net-neutrality rules', 'The FCC adopts new open-internet rules in February 2015, setting up a major regulatory and court battle.', 'congress', 'Federal Communications Commission — Open Internet', 'https://www.fcc.gov/general/open-internet'),
    a('2015q2-obergefell', 'Q2 2015', 'Obergefell v. Hodges', 'The Supreme Court recognizes a nationwide right to same-sex marriage in June 2015.', 'social', 'Supreme Court — opinions', 'https://www.supremecourt.gov/opinions/opinions.aspx'),
    a('2015q3-vw-refugees', 'Q3 2015', 'Volkswagen emissions and refugee crises', 'Volkswagen’s emissions scandal and Europe’s refugee emergency drive regulatory, corporate and humanitarian debates.', 'company', 'EPA — Volkswagen violations', 'https://www.epa.gov/vw'),
    a('2015q4-paris', 'Q4 2015', 'Paris attacks and COP21 climate agreement', 'The November Paris attacks and December climate agreement put security and climate diplomacy at the center of world affairs.', 'world', 'United Nations — Paris Agreement', 'https://unfccc.int/process-and-meetings/the-paris-agreement'),
    a('2016q1-zika', 'Q1 2016', 'Zika virus public-health response', 'Zika becomes an international public-health emergency and a federal preparedness and funding issue.', 'social', 'CDC — Zika virus', 'https://www.cdc.gov/zika/index.html'),
    a('2016q2-brexit', 'Q2 2016', 'Brexit referendum', 'The United Kingdom votes to leave the European Union in June 2016, creating economic and diplomatic uncertainty.', 'world', 'UK Electoral Commission — EU referendum', 'https://www.electoralcommission.org.uk/'),
    a('2016q3-dapl', 'Q3 2016', 'Dakota Access Pipeline protests', 'Pipeline construction, tribal consultation and protest camps become a national environmental and civil-rights controversy.', 'social', 'U.S. Army Corps of Engineers — Dakota Access', 'https://www.usace.army.mil/'),
    a('2016q4-election', 'Q4 2016', '2016 presidential and congressional elections', 'The November 2016 elections produce a new presidential administration and a new congressional alignment.', 'congress', 'Federal Election Commission — 2016 results', 'https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/'),
    a('2017q2-special-counsel', 'Q2 2017', 'FBI leadership dismissal and special counsel', 'The dismissal of the FBI director and appointment of a special counsel intensify institutional and congressional conflict.', 'congress', 'Department of Justice — Special Counsel', 'https://www.justice.gov/'),
    a('2019q2-mueller', 'Q2 2019', 'Mueller report released', 'Release of the special counsel report drives oversight demands and a new phase of congressional conflict.', 'congress', 'Department of Justice — Special Counsel report', 'https://www.justice.gov/archives/sco'),
    a('2019q3-dorian-climate', 'Q3 2019', 'Hurricane Dorian and global climate strikes', 'Hurricane Dorian and large climate demonstrations keep disaster resilience and climate policy in public view.', 'disaster', 'NOAA — Hurricane Dorian', 'https://www.nhc.noaa.gov/'),
    a('2020q3-wildfires', 'Q3 2020', 'Western wildfires during the pandemic', 'Severe western wildfires strain emergency services, housing and public-health systems during the pandemic.', 'disaster', 'National Interagency Fire Center', 'https://www.nifc.gov/'),
    a('2020q4-election-vaccine', 'Q4 2020', 'Election and first COVID-19 vaccine authorizations', 'The presidential election and initial COVID-19 vaccine authorizations define the final quarter of 2020.', 'congress', 'FDA — COVID-19 vaccines', 'https://www.fda.gov/vaccines-blood-biologics/covid-19-vaccines'),
    a('2021q2-colonial', 'Q2 2021', 'Colonial Pipeline ransomware disruption', 'A ransomware attack disrupts a major fuel pipeline and turns critical-infrastructure cybersecurity into an urgent policy issue.', 'company', 'CISA — ransomware guidance', 'https://www.cisa.gov/stopransomware'),
    a('2021q4-omicron', 'Q4 2021', 'Omicron and supply-chain pressure', 'The Omicron wave and continuing supply-chain disruption complicate public-health and economic policy.', 'social', 'CDC — COVID-19 variants', 'https://www.cdc.gov/coronavirus/2019-ncov/variants/'),
    a('2023q2-debt-limit', 'Q2 2023', 'Fiscal Responsibility Act and debt-limit agreement', 'A June 2023 debt-limit agreement changes federal spending limits and avoids an imminent default.', 'congress', 'Congress.gov — Fiscal Responsibility Act', 'https://www.congress.gov/bill/118th-congress/house-bill/3746'),
    a('2023q3-maui-uaw', 'Q3 2023', 'Maui wildfires and autoworker strike', 'The Maui wildfires and the autoworker strike put disaster recovery, housing and industrial labor at the center of policy.', 'disaster', 'FEMA — Hawaii wildfires', 'https://www.fema.gov/disaster/4724'),
    a('2024q2-immunity', 'Q2 2024', 'Supreme Court presidential-immunity ruling', 'A Supreme Court ruling on presidential immunity prompts new legal and institutional debate.', 'congress', 'Supreme Court — opinions', 'https://www.supremecourt.gov/opinions/opinions.aspx'),
    a('2024q3-helene', 'Q3 2024', 'Hurricane Helene devastation', 'Hurricane Helene causes catastrophic flooding and a multi-state emergency response.', 'disaster', 'FEMA — Hurricane Helene', 'https://www.fema.gov/disaster/4827'),
    a('2024q4-election', 'Q4 2024', '2024 presidential and congressional elections', 'The November 2024 elections establish the next presidential administration and congressional balance.', 'congress', 'Federal Election Commission — election results', 'https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/')
  ];
  function quarterKey(year, quarter) { return 'Q' + quarter + ' ' + year; }
  function categoryOf(ev) {
    var text = ((ev.title || '') + ' ' + (ev.headline || '') + ' ' + (ev.context || '')).toLowerCase();
    if (/hurricane|wildfire|flood|earthquake|tsunami|deepwater|sandy|disaster|drought/.test(text)) return 'disaster';
    if (/ukraine|afghanistan|syria|gaza|world|eurozone|paris|brexit|bin laden|international|cricket/.test(text)) return 'world';
    if (/gm|company|bank|svb|boeing|volkswagen|pipeline|crypto|market|layoff/.test(text)) return 'company';
    if (/election|congress|senate|house|impeach|act|bill|signing|citizens united|shutdown|dodd-frank|cares|chips|ira|obbba/.test(text)) return 'congress';
    if (/protest|metoo|trayvon|ferguson|parkland|charlottesville|george floyd|social|campus|occupy|tea party/.test(text)) return 'social';
    return 'economy';
  }
  function realAnchors() {
    var out = [], seen = {};
    var R = root.REALWORLD_EVENTS;
    if (R && R.scenarios) Object.keys(R.scenarios).forEach(function (scenarioId) {
      var sc = R.scenarios[scenarioId] || {}, turns = sc.turns || {};
      Object.keys(turns).forEach(function (turn) {
        (turns[turn] || []).forEach(function (ev) {
          if (!ev.quarterLabel || seen[ev.id]) return;
          seen[ev.id] = true;
          out.push({ id: ev.id, quarter: ev.quarterLabel, title: ev.title,
            headline: ev.headline || ev.context, context: ev.context || ev.headline,
            category: categoryOf(ev), speculative: !!ev.speculative,
            sources: (ev.sources || []).map(function (s) { return typeof s === 'string' ? { name: s } : s; }) });
        });
      });
    });
    return out;
  }
  function anchorsForQuarter(q) {
    var all = realAnchors().concat(SUPPLEMENTAL_ANCHORS).filter(function (x) { return x.quarter === q; });
    var seen = {};
    return all.filter(function (x) { if (seen[x.id]) return false; seen[x.id] = true; return true; })
      .sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
  }
  function periodParts(st) {
    var p = st && st.currentPeriod ? st.currentPeriod : (st && st.clock ? st.clock : {});
    var start = new Date(p.periodStart || ((st && st.year) + '-01-01T12:00:00Z'));
    if (!Number.isFinite(start.getTime())) start = new Date(Date.UTC(st.year || 2008, 0, 1, 12));
    var y = st.year || start.getUTCFullYear(), q = st.quarter || (Math.floor(start.getUTCMonth() / 3) + 1);
    var qs = Date.UTC(y, (q - 1) * 3, 1, 12);
    var week = Math.max(1, Math.min(14, Math.floor((start.getTime() - qs) / 604800000) + 1));
    return { year: y, quarter: q, week: week, quarterLabel: quarterKey(y, q), start: start };
  }
  function focusFor(week, category, turn) {
    var seq = ['state', 'congress', 'company', 'social', 'world', 'disaster'];
    var preferred = Math.max(0, seq.indexOf(category));
    return seq[(week + turn + preferred) % seq.length];
  }
  function signedGroups(base) {
    var out = {};
    Object.keys(base).forEach(function (g) { out[g] = Math.round(base[g] * 2) / 2; });
    return out;
  }
  function optionsFor(focus, category) {
    var opts = [
      { id: 'coordinate', label: 'Fund a coordinated public response', text: 'Use a time-limited federal response with published costs and measurable results.',
        groups: signedGroups({ workers: 0.5, seniors: 0.5, capitalists: -0.5 }),
        outlay: focus === 'disaster' || category === 'disaster' ? 0.03 : 0.015,
        demand: 0.01, det: { output: 0.03 }, preview: 'Targeted aid and capacity: modest outlay, small demand/output effect; workers and seniors tend to approve, investors watch the cost.' },
      { id: 'incentives', label: 'Use targeted incentives and procurement', text: 'Use bounded tax incentives and competitive procurement rather than a broad new entitlement.',
        groups: signedGroups({ capitalists: 0.5, workers: 0.5, technocrats: -0.5 }),
        outlay: 0.005, revAdd: -0.005, demand: 0.015,
        det: { competitiveness: 0.04 }, preview: 'Lower net revenue with a small competitiveness/demand channel; business and some workers approve, fiscal hawks object.' },
      { id: 'local-restraint', label: 'Keep federal spending flat and support local action', text: 'Offer coordination and flexibility, but require states and private partners to carry new recurring costs.',
        groups: signedGroups({ religious: 0.5, capitalists: 0.5, workers: -0.5, seniors: -0.5 }),
        outlay: 0, revAdd: 0, demand: -0.01,
        det: { output: -0.02 }, preview: 'No new federal outlay; a small near-term demand/output trade-off. Restraint wins some support while affected voters may object.' },
      { id: 'oversight', label: 'Launch oversight and a bipartisan repair package (1 PC)', text: 'Spend political capital on hearings, an inspector-general review and a narrow bipartisan administrative fix.',
        pc: 1, groups: signedGroups({ technocrats: 1, youth: 0.5, religious: -0.5 }),
        outlay: 0.003, revAdd: 0.003, demand: 0, legitimacy: 0.25,
        det: { education: 0.02, trade: 0.01 }, preview: 'Costs 1 PC; offsetting administrative revenue/outlay plus small institutional and determinant effects. Technocrats approve, partisans may resist.' }
    ];
    if (focus === 'world' || category === 'world') {
      opts[0].det = { military: 0.03, trade: -0.01 };
      opts[1].det = { trade: 0.04, competitiveness: 0.02 };
      opts[2].det = { trade: -0.02 };
    }
    if (focus === 'company' || category === 'company') {
      opts[0].groups = signedGroups({ workers: 1, capitalists: -0.5, technocrats: 0.5 });
      opts[1].det = { competitiveness: 0.06, innovation: 0.02 };
    }
    if (focus === 'social' || category === 'social') {
      opts[0].groups = signedGroups({ youth: 0.5, workers: 0.5, religious: -0.5 });
      opts[2].groups = signedGroups({ religious: 0.5, seniors: 0.5, youth: -0.5 });
    }
    return opts;
  }

  function eventForPeriod(st, realEventsThisTurn) {
    if (!st || !st.clock || st.clock.cadence !== 'weekly') return null;
    var p = periodParts(st), q = p.quarterLabel;
    var anchors = anchorsForQuarter(q);
    var hasAnchor = anchors.length > 0;
    var anchor = hasAnchor ? anchors[(p.week + st.turn) % anchors.length] : null;
    var focus = focusFor(p.week, anchor ? anchor.category : 'economy', st.turn || 0);
    var stateCode = STATES[(p.week * 7 + (st.turn || 0) * 3 + p.year) % STATES.length];
    var projection = p.year >= 2026 || !!(anchor && anchor.speculative);
    var id = 'weekly-' + p.year + 'q' + p.quarter + '-w' + p.week + '-' + focus + '-' + stateCode;
    var label = projection ? 'PROJECTION / AUTHORED SCENARIO' : (hasAnchor ? 'COUNTERFACTUAL WEEKLY RESPONSE' : 'AUTHORED GOVERNANCE BRIEFING');
    var dateBasis = projection ? 'projection-weekly' : (hasAnchor ? 'quarter-anchor-counterfactual' : 'authored-weekly-no-event-claim');
    var focusTitle = { state: STATE_NAMES[stateCode] + ' implementation', congress: 'Congressional response', company: 'Business and labor', social: 'Public sentiment', world: 'International reaction', disaster: 'Resilience and recovery' }[focus];
    var title = focusTitle + ': ' + (anchor ? anchor.title : 'weekly governance priorities');
    var context;
    if (projection) {
      context = 'PROJECTION / AUTHORED SCENARIO. This is a fictional future governance briefing, not a claim that a real event occurred. ' + (anchor ? 'It uses “' + anchor.title + '” only as scenario context. ' : '') + 'Choose a bounded response; effects are designer calibration.';
    } else if (hasAnchor) {
      context = 'COUNTERFACTUAL WEEKLY RESPONSE. Quarter-level historical anchor: ' + (anchor.headline || anchor.context || anchor.title) + ' This generated ' + focusTitle.toLowerCase() + ' briefing does NOT claim a separate event occurred in this exact week' + (focus === 'state' ? ' or in ' + STATE_NAMES[stateCode] : '') + '. Your choice is an authored response with calibrated game effects.';
    } else {
      context = 'AUTHORED GOVERNANCE BRIEFING. No specific historical incident is claimed for this week. This is a recurring public-management decision about ' + focusTitle.toLowerCase() + ', with explicitly calibrated voter, budget and metric effects.';
    }
    var sources = [];
    // Legacy real-world cards often carry prose labels such as "public record"
    // without a direct URL. Preserve those on the original card, but do not put
    // them in this generated card's clickable-source list as if they were links.
    if (anchor) sources = sources.concat((anchor.sources || []).filter(function (s) { return s && s.url; }));
    var desk = REFERENCE_DESKS[focus] || REFERENCE_DESKS.economy;
    if (desk && !sources.some(function (s) { return s.url === desk.url; })) sources.push({ name: desk.name + ' (reference desk)', url: desk.url });
    sources.push({ name: 'Game methodology — authored effect calibration', url: 'MATH_AND_LOGIC.md' });
    var options = optionsFor(focus, anchor ? anchor.category : 'economy');
    var noGroups = {};
    var blocs = ['workers', 'technocrats'];
    if (focus === 'state') blocs = ['workers', 'seniors', 'capitalists'];
    if (focus === 'world') blocs = ['immigrants', 'religious', 'technocrats'];
    if (focus === 'social') blocs = ['youth', 'workers', 'religious'];
    noGroups[blocs[0]] = -0.1;
    return {
      id: id, kind: 'weekly_decision', tier: 'standard', quarterLabel: q,
      title: title, headline: title, context: context, blocs: blocs,
      options: options, noComment: { groups: noGroups, sentiment: 0 },
      honestLabel: label, dateBasis: dateBasis, projection: projection,
      historicalAnchor: anchor ? { id: anchor.id, quarter: anchor.quarter, title: anchor.title } : null,
      sources: sources,
      actualReaction: 'No actual weekly reaction is asserted. Voter, budget and metric effects are authored scenario calibration; only the labeled quarter-level anchor is historical context.'
    };
  }

  function configForId(st, eventId) {
    if (st && st.weeklyEventConfigs && st.weeklyEventConfigs[eventId]) return st.weeklyEventConfigs[eventId];
    var found = null;
    (st && st.pendingEvents || []).forEach(function (ev) { if (ev.id === eventId && ev.kind === 'weekly_decision') found = ev; });
    return found;
  }

  root.WEEKLY_EVENTS = {
    eventForPeriod: eventForPeriod,
    configForId: configForId,
    anchorsForQuarter: anchorsForQuarter,
    supplementalAnchors: SUPPLEMENTAL_ANCHORS,
    periodParts: periodParts,
    referenceDesks: REFERENCE_DESKS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.WEEKLY_EVENTS;
})(typeof window !== 'undefined' ? window : globalThis);
