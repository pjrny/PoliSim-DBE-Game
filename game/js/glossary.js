/* PoliSim-DBE v0.4 - glossary.js
   3-slide explainers for metrics, determinants, the Big Cycle, formulas,
   budget categories, party mechanics and v0.4 mechanics (scenarios, dual-track,
   influence, sub-departments, repeal, act-effect research). Plain browser global.
   Slide structure: (1) what it is, (2) what it means / how the game computes it,
   (3) why it matters. */
window.GLOSSARY = {
  /* ---------------- Metrics ---------------- */
  metric_gdp: {
    title: "GDP",
    slides: [
      "Gross Domestic Product: the total value of everything the economy produces in a year. In 2008 the US economy was about $14.7 trillion (nominal).",
      "The game grows real GDP each quarter from a baseline path, plus or minus policy effects: stimulus adds demand, tariffs and shocks subtract. Inflation is layered on top to get nominal dollars.",
      "GDP is the scoreboard almost everything hangs on: tax revenue, debt ratios and jobs all scale with it. Watch the growth rate, not just the level - compounding is the whole game."
    ],
    sources: ["FRED GDPC1 (Q4 value)", "FRED GDP (Q4)"]
  },
  metric_unemployment: {
    title: "Unemployment",
    slides: [
      "The share of the labor force that wants work but cannot find it. It was about 5% when the game starts (early 2008) and peaked at 10.0% in October 2009 in real history.",
      "The game links unemployment to growth through Okun's law: roughly 2 points of lost growth translates into about 1 point of extra unemployment. Recession shocks and weak demand push it up; stimulus pulls it down.",
      "Unemployment is the metric voters feel first. High joblessness crushes approval, widens deficits (less tax, more benefits) and scars workers for years."
    ],
    sources: ["FRED UNRATE (annual avg)"]
  },
  metric_debt: {
    title: "Federal Debt (% of GDP)",
    slides: [
      "The accumulated IOUs of the federal government, shown as a share of GDP. It was about 68% of GDP in early 2008 - before the crisis bailouts and recession deficits.",
      "Each quarter the game adds the deficit (spending minus revenue) to the debt. Then debt dynamics kick in: debt grows with the interest rate r and shrinks relative to GDP when the economy grows (g).",
      "Debt itself is not the villain; unpayable debt is. When r stays above g for years, interest eats the budget - that line item is called budget_interest, and it crowds out everything else."
    ],
    sources: ["FRED GFDEGDQ188S (Q4)"]
  },
  metric_inflation: {
    title: "Inflation",
    slides: [
      "The pace at which prices rise, roughly 2-3% a year in a healthy modern economy. In 2008 it briefly spiked near 5% on oil, then went near zero (deflation risk) in the crisis.",
      "The game nudges inflation up when stimulus outruns the economy's capacity (a hot output gap) and down when demand collapses. The Fed's rate posture matters too.",
      "Moderate inflation quietly shrinks debt ratios; high inflation destroys median purchasing power and voter patience; deflation is worse - debts get heavier while incomes fall."
    ],
    sources: ["FRED CPIAUCSL (Dec)"]
  },
  metric_med_income: {
    title: "Median Household Income",
    slides: [
      "The income of the household exactly in the middle - half earn more, half less. The sim tracks a real (inflation-adjusted) figure; the bundled historical comparator is FRED MEHOINUSA672N.",
      "Annual real growth = 0.95% + 0.5 x (real GDP growth - potential growth) + the worker-policy bonus. It compounds over elapsed years: income1 = income0 x (1 + annualGrowth/100)^dt. Annual growth is bounded to [-95%, 200%], the level to [$30,000, $200,000], and the worker bonus uses the exact period-average Act ramp.",
      "The 0.95 and 0.5 coefficients were evaluated locally against bundled references through 2024; they are not causal estimates or holdout validation. GDP can rise while the median household treads water, so distribution still matters to voters and legitimacy."
    ],
    sources: ["FRED MEHOINUSA672N"]
  },
  metric_homelessness: {
    title: "Homelessness (PIT count)",
    slides: [
      "People without stable shelter, measured by HUD's Point-in-Time count - a one-night January census. About 664,000 in 2008; HUD's AHAR reports are the source of record.",
      "The sim moves the count a few percent per quarter with housing policy (Housing First cuts it hard), welfare cash, rents and health coverage. A rental-market ban shocks it upward before any relief.",
      "Homelessness is the visible tip of affordability failure. It is also the metric where cash and housing policies show results fastest - within a few quarters, not decades."
    ],
    sources: ["HUD AHAR"]
  },
  metric_overdoses: {
    title: "Overdose Deaths",
    slides: [
      "Annual drug-poisoning deaths, not a cumulative count of people. CDC/NCHS is the historical source of record; the metric is a flow rate for a year even though the simulation carries its current level between periods.",
      "The ordinary SIM trajectory mean-reverts toward T = 36,000 + 2,500 x (year - 2008), with kappa = 0.80. Policy enters jointly as r = 4 ln(max(0.05, 1 + odPct/100)); the exact update uses gap = kappa - r, effective equilibrium = kappa x T/gap, and exponential adjustment over dt. The policy channel uses its period-average Act ramp.",
      "Senior approval responds to the realized quarter-equivalent change after integration and caps, including natural trends. Replay-only epidemic drivers calibrate historical experiments and never enter ordinary SIM or Realignment play; they are reduced-form fits through 2024, not causal evidence or holdout validation. Portugal's decriminalization-plus-treatment experience is contextual evidence, not the source of the fitted equation."
    ],
    sources: ["CDC/NCHS National Vital Statistics", "Cato 2009"]
  },
  metric_incarcerated: {
    title: "Incarcerated Population",
    slides: [
      "People held in prisons and jails: about 2.3 million in 2008, the highest rate on Earth per BJS. The US locks up roughly 1% of its adults at any moment.",
      "Sentencing doctrine (law policy) and drug policy move it a percent or two per quarter. Tough-on-crime grows it; reform and decriminalization shrink it.",
      "Prisons cost real money (~$80B/yr across all levels of government) and destroy labor supply. NIJ's deterrence review: certainty of catching criminals deters, not sentence severity."
    ],
    sources: ["BJS total correctional custody, approx", "NIJ's deterrence review"]
  },
  metric_taxtake: {
    title: "Tax Take",
    slides: [
      "Federal revenue collected per year, roughly 17-18% of GDP in normal times. It is not a dial - it is an outcome of the tax code you set and the economy you get.",
      "The game computes revenue from base rates times nominal GDP, plus revenue effects from your tax slider (VAT share), tariffs, legalized drugs, church taxation and growth itself.",
      "Revenue is the only honest way to pay for the budget. Booms swell it automatically (2007), crashes gut it (2009). Every deficit quarter adds to the debt - no free lunch."
    ],
    sources: ["FRED FGRECPT, Q4 SAAR (NIPA basis)", "Urban-Brookings TPC"]
  },
  metric_sentiment: {
    title: "Public Sentiment",
    slides: [
      "How the country feels - consumer and voter mood rolled into one index. Starts low in 2008 because, well, look around.",
      "It reacts fast to jobs, incomes and headlines, and drifts toward the weighted voter approval score. Crisis shocks hit it hard; recoveries heal it slowly.",
      "Sentiment is the forward indicator of elections. You can survive bad numbers with good mood; you cannot survive bad mood even with good numbers."
    ]
  },
  metric_legitimacy: {
    title: "Legitimacy",
    slides: [
      "Whether people believe the system itself is fair and worth obeying - trust in elections, courts and agencies. In Dalio's framework, eroding legitimacy is the heartbeat of internal disorder.",
      "It rises with good outcomes and fair process, falls with perceived capture (money in politics), chaos (shutdowns, riots) and hypocrisy. Slow to build, fast to burn.",
      "Low legitimacy is the gateway to the decline phases of the Big Cycle: rule-bending, polarization, and eventually the reset nobody wants. Guard it like a reserve currency."
    ],
    sources: ["Dalio's framework"]
  },
  metric_pc: {
    title: "Political Capital",
    slides: [
      "Your supply of favors, goodwill and party discipline - the currency you spend to change policy. Big swings cost more than tweaks.",
      "Each policy option has a political-capital cost; sliders cost per step. It regenerates each turn, faster when approval is high and elections are far away.",
      "This is the game being honest about politics: you cannot do everything at once. Sequencing - what you do in the honeymoon - decides your whole term."
    ]
  },
  metric_funds: {
    title: "Campaign Funds",
    slides: [
      "Money available for elections and courting voter blocs. Real campaigns run on this; so does your party in the game.",
      "Funds accumulate from donors aligned with your record and are spent during campaign windows (see party_court). Some reforms (Democracy Dollars) deliberately weaken big-money advantage.",
      "Funds buy attention, not love. Overspending with bad approval still loses - ask any incumbent who outspent a challenger and lost a wave midterm."
    ],
    sources: ["FEC"]
  },
  /* ---------------- Determinants ---------------- */
  det_education: {
    title: "Determinant: Education",
    slides: [
      "The skill level of the population - the first determinant in Dalio's Big Cycle ordering, because everything else is downstream of human capital.",
      "It moves slowly (a point or less per turn) with education policy: vocational tracks, year-round schooling, full reform. Nothing cuts it quickly, which is the point.",
      "Education compounds into innovation and competitiveness decades out. Countries that lead it rise; countries that let it decay decline. It is the highest-lag, highest-payoff investment in the game."
    ]
  },
  det_innovation: {
    title: "Determinant: Innovation",
    slides: [
      "The capacity to invent and commercialize new technology - patents, R&D, frontier firms. America in 2008 is the world leader; the sim scores it high (85).",
      "Rises with R&D spending (infra slider above ~1.5% of GDP), military reallocation into science, education reform and open immigration of talent. Public R&D returns build over years (Fieldhouse & Mertens, NBER).",
      "Innovation is the engine of productivity growth - the only way median incomes rise long-run without borrowing. Lose the frontier and the Big Cycle top starts slipping."
    ]
  },
  det_competitiveness: {
    title: "Determinant: Competitiveness",
    slides: [
      "How well the economy competes globally - costs, skills, infrastructure quality and openness rolled together. Dalio treats it as the bridge between education and trade power.",
      "Improved by education, zoning reform, immigration openness; dragged down by tariffs and restrictive policy. Moves modestly each turn.",
      "Competitiveness decides who sells to the world. When it fades, deficits widen, the currency's reserve premium comes into question, and decline phases accelerate."
    ]
  },
  det_military: {
    title: "Determinant: Military Strength",
    slides: [
      "Hard power: the ability to deter rivals and protect trade routes. The US in 2008 is the unipolar power - scored 90 - but wars in Iraq and Afghanistan are expensive.",
      "The military reallocation policy trades it against innovation and budget savings: cuts of 25-50% free up to ~1% of GDP but shave this determinant. Increases do the opposite.",
      "Dalio's warning: overextension is the classic late-cycle disease - empires spend more than rivals to defend a bigger map, and the fiscal rot starts here."
    ]
  },
  det_trade: {
    title: "Determinant: Trade",
    slides: [
      "The economy's share and centrality in world commerce. In 2008 the US is the indispensable buyer of last resort, running large deficits that the world happily finances.",
      "Open immigration lifts it; tariffs drag it down point by point. Recessions crash volumes temporarily - world trade fell harder than GDP in 2009.",
      "Trade is how competitiveness gets monetized. Reserve-currency countries can run deficits cheaply - until the day the privilege fades, which is exactly what the late decline phase models."
    ]
  },
  det_output: {
    title: "Determinant: Output Share",
    slides: [
      "The country's slice of world production - the pure size score in Dalio's determinant stack. The US share peaked decades ago and has been sliding as China rises.",
      "Grows with sustained investment (infrastructure, R&D) and strong growth; erodes with stagnation. Slow-moving by design.",
      "Output share is gravity in the cycle: big economies get military reach, financial centers and reserve currencies. When the share slides for decades, the rest of the stack follows."
    ]
  },
  det_fincenter: {
    title: "Determinant: Financial Center",
    slides: [
      "Being the place where the world's money does business - Wall Street's depth, rule of law, and market trust. Scored highest of all determinants (95) in 2008, even mid-crisis.",
      "Damaged by financial chaos and legitimacy shocks; supported by stability and institutional trust. Crises like 2008 test it - the fact that capital fled INTO Treasuries shows the moat.",
      "Financial-center status is the platform for the reserve currency. Amsterdam and London each held it after their empires peaked - the last advantage to die, and the loudest when it does."
    ]
  },
  det_reserve_fx: {
    title: "Determinant: Reserve Currency",
    slides: [
      "The dollar's role as the world's savings vehicle - about 60%+ of global reserves. It lets the US borrow cheaply and sanction powerfully. Dalio calls it the ultimate late-cycle privilege.",
      "Sustained by debt credibility (r vs g), low inflation and financial-center strength. Chronic fiscal dominance - printing to fund deficits - is how empires lose it, slowly then suddenly.",
      "Reserve status is an 'exorbitant privilege' with an exorbitant responsibility. While you hold it, debt crises are optional; if you lose it, every past deficit arrives as one bill."
    ]
  }
};

// Big Cycle, formulas, budget categories, party mechanics
(function (G) {
  /* ---------------- Big Cycle ---------------- */
  G.cycle_s = {
    title: "The Big Cycle Score (S)",
    slides: [
      "A single summary of national power drawn from Ray Dalio's 'Principles for Dealing with the Changing World Order' (2021): eight determinants - education, innovation, competitiveness, military, trade, output, financial center, reserve currency.",
      "The game averages the eight determinant scores (with weights) into S, then reads your phase: rise, top, early decline, late decline, or reset.",
      "S is the slow plot of the game. Quarterly GDP is weather; S is climate. Every policy is really a bet on where the determinants point a decade from now."
    ]
  };
  G.phase_rise = {
    title: "Phase: Rise",
    slides: [
      "The upward arc: strong education, work ethic and institutions attract capital and talent, and the gains get reinvested. Think postwar America, 1945-1970.",
      "In-game: determinants trending up together, S climbing, legitimacy high. New powers rise by learning from - then out-competing - the incumbent.",
      "Rises are built on boring things: schools, infrastructure, sound money, low internal conflict. If you inherit a rise, your job is mostly to not interrupt it."
    ]
  };
  G.phase_top = {
    title: "Phase: Top",
    slides: [
      "The peak: the incumbent leads on every determinant - output, trade, finance, military, reserve currency - and the privilege starts to feel permanent.",
      "At the top, wages are high, the currency is the world's savings vehicle, and rivals are still catching up. The US circa 2008 is modeled as late-top: still dominant, but the lead is narrowing.",
      "Tops sow their own decline: prosperity makes labor expensive, competitors copy the playbook, and debt accumulates because borrowing is cheap. The top is where discipline matters most and is practiced least."
    ]
  };
  G.phase_early_decline = {
    title: "Phase: Early Decline",
    slides: [
      "The drift: growth leans more on debt, productivity slows, education and competitiveness slip, and wealth gaps widen. Life is still good - that's what makes it dangerous.",
      "In-game: S plateauing or gently falling, deficits creeping, internal conflict rising. Politically this is polarization with prosperity - fights over a pie that is still growing, just slower and less evenly.",
      "Early decline is reversible - that's the tragedy. Investments in education, innovation and fiscal order still pay off. Most incumbents skip the repair because the bill is small and the pain is now."
    ]
  };
  G.phase_late_decline = {
    title: "Phase: Late Decline",
    slides: [
      "The squeeze: debts outgrow incomes, so the state faces the classic trilemma - austerity, default, or printing money. Internal conflict sharpens as groups fight over a shrinking surplus.",
      "In-game: interest costs crowd out the budget (budget_interest), legitimacy erodes, r > g dynamics bite, and each crisis hits harder because the buffers are gone.",
      "Dalio's pattern: late decline ends with the reserve privilege questioned and the internal order stressed - populism, institutional norm-breaking, contested elections. Recovery requires either painful restructuring or a genuine productivity miracle."
    ]
  };
  G.phase_reset = {
    title: "Phase: Reset / New Order",
    slides: [
      "The reordering: debts get written down or inflated away, institutions are rebuilt, and a new monetary and political order emerges. 1930s-1945 and 1971 are the modern examples.",
      "In-game: the extreme tail - reached when debt dynamics and internal conflict run past the guardrails. It is not a game-over screen so much as a new game with scarred determinants.",
      "Resets are how cycles close. They clear dead debt and dead institutions, but the price - depression, war, or both in history - is why the whole game is about avoiding one."
    ]
  };
  /* ---------------- Formulas ---------------- */
  G.formula_okun = {
    title: "Formula: Okun's Law",
    slides: [
      "An empirical rule of thumb (Arthur Okun, 1960s): every extra point of unemployment corresponds to roughly 2 points of lost output relative to potential - and vice versa.",
      "In-game: when real growth falls short of trend, unemployment rises by about half the shortfall (plus any direct crisis shock). Strong demand stimulus pulls it back down the same way.",
      "Okun is why recessions are doubly cruel: the same shortfall shows up as lost GDP AND lost jobs. It is also why crisis stimulus punches above its weight - it buys back both."
    ]
  };
  G.formula_debt = {
    title: "Formula: Debt Dynamics (r - g)",
    slides: [
      "Debt-to-GDP evolves by a simple law: it grows by the deficit, plus the gap between the interest rate r and growth rate g, applied to existing debt. Olivier Blanchard's 2019 AEA address made 'r < g' famous.",
      "In-game: each quarter, debt += deficit + (r - g) x debt. When growth exceeds the interest rate, the debt ratio can shrink even with modest deficits; when r > g, debt snowballs on its own.",
      "This is the deepest formula in the sim. Booms with low rates are forgiving; stagnation with rising rates is a trap. Every fiscal choice is really a bet on r - g."
    ]
  };
  G.formula_gap = {
    title: "Formula: Output Gap Closure",
    slides: [
      "The output gap is the distance between what the economy produces and what it could produce at full employment. In 2009 that gap was roughly a trillion dollars a year.",
      "In-game: a negative gap (slump) decays slowly toward zero on its own, and stimulus (welfare, infrastructure, tax cuts) closes it faster by adding demand. Overshooting past zero runs the economy hot and lifts inflation.",
      "The gap is the answer to 'why didn't the 2009 stimulus feel bigger?' - a $787B bill against a multi-trillion-dollar hole. Sizing policy to the gap, not the headlines, is the skill."
    ]
  };
  G.formula_conflict = {
    title: "Formula: Internal Conflict",
    slides: [
      "Dalio's 'internal order/disorder' cycle: conflict rises when wealth gaps are wide, economic pain is high, and legitimacy is low - the combination that produces populism and norm-breaking.",
      "In-game: a pressure gauge fed by unemployment, stagnant median income, legitimacy and polarizing policy choices. High conflict taxes approval for everyone and raises crisis risk.",
      "History's warning: internal conflict, not external rivals, is what usually breaks great powers. Managing distribution and trust is not softness - it is national security."
    ]
  };
  G.formula_approval = {
    title: "Formula: Weighted Voter Approval",
    slides: [
      "Your approval is a weighted average across seven voter blocs - workers (22), seniors (18), capitalists (14), youth (14), religious (12), immigrants (10), technocrats (10).",
      "In-game: each policy option carries per-group approval effects (some instant, some drifting per turn). Your score is the bloc-weighted mean; sentiment follows it with a lag.",
      "No policy pleases everyone - a VAT delights technocrats and angers workers unless you pair it with transfers. Reading the weights is reading the electorate: seniors and workers are almost half the map."
    ]
  };
})(window.GLOSSARY);

(function (G) {
  /* ---------------- Budget categories (CBO-style, FY2008 scale) ---------------- */
  G.budget_defense = {
    title: "Budget: Defense",
    slides: [
      "The Pentagon and wars: roughly $600-700B a year at game start with Iraq/Afghanistan funding - the largest discretionary line, over half of all discretionary spending.",
      "Cutting it saves real money but weakens the military determinant and costs defense-sector jobs; raising it does the reverse. Reallocation (see the Military policy) moves dollars to health/cyber/R&D instead.",
      "Dalio's overextension warning lives here: empires overspend on defense late in the cycle. But cutting into a crisis or a rival's buildup is how deterrence fails. Sequence carefully."
    ]
  };
  G.budget_social_security = {
    title: "Budget: Social Security",
    slides: [
      "The largest single program: about $615B in 2008, pensions and disability for 50M+ Americans, funded by its own payroll tax.",
      "Cutting it hits seniors - the highest-turnout bloc - directly in the wallet; raising it is expensive but durable and popular. It is 'mandatory' spending: it pays out by law until Congress changes the law.",
      "The third rail of American politics. Every serious long-run deficit plan touches it eventually, because demographics (boomers retiring from 2008 on) grow it automatically."
    ]
  };
  G.budget_medicare = {
    title: "Budget: Medicare",
    slides: [
      "Health coverage for seniors: about $390B in 2008 and the fastest-growing major program as healthcare prices outpace inflation.",
      "Cuts squeeze hospitals and seniors' care (and seniors' approval); increases buy health outcomes at rising prices. Payment reform is the efficiency frontier.",
      "Medicare is the long-run deficit story - not waste, just medicine getting expensive for an aging country. Bend this cost curve and r - g looks very different in 2030."
    ]
  };
  G.budget_medicaid = {
    title: "Budget: Medicaid",
    slides: [
      "Health coverage for low-income families, the disabled and nursing-home care: about $200B federal in 2008, shared with the states.",
      "Cuts fall on the poorest and on state budgets simultaneously; expansions reduce uninsured rates, medical bankruptcy and overdose mortality (treatment access). Countercyclical: rolls swell in recessions automatically.",
      "Medicaid is the quiet giant - fewer headlines than Medicare, but it funds most nursing-home care and is the main treatment channel in the opioid crisis."
    ]
  };
  G.budget_income_security = {
    title: "Budget: Income Security",
    slides: [
      "The safety net proper: unemployment insurance, SNAP (food stamps), TANF, housing aid and the EITC - roughly $270B in 2008, ballooning in recessions.",
      "These are 'automatic stabilizers': spending rises in slumps without a vote, cushioning demand. Raising it (or the Welfare policy) amplifies that; cutting it in a downturn deepens the hole.",
      "This line is the fiscal immune system. USDA estimated each SNAP dollar returned roughly $1.5+ in activity during the recession - cutting stabilizers in a crisis is penny-wise."
    ]
  };
  G.budget_health = {
    title: "Budget: Health (non-Medicare/Medicaid)",
    slides: [
      "NIH research, CDC, public health, the FDA and veterans' adjacent health programs: roughly $60B a year - small, but it is the nation's R&D lab for medicine.",
      "Cuts slow biomedical research and outbreak response; increases feed the innovation determinant and, in this era, overdose treatment capacity.",
      "The ROI case: NIH-funded science underlies a large share of modern drug development. Public health is cheap until the quarter you need it - then it is priceless."
    ]
  };
  G.budget_veterans = {
    title: "Budget: Veterans",
    slides: [
      "VA healthcare, disability compensation and benefits: about $90B in 2008, climbing as Iraq/Afghanistan veterans enter the system.",
      "Cuts break a literal promise and anger a cross-partisan constituency; increases speed claims processing and care. Costs lag wars by decades, not quarters.",
      "The 2014 VA wait-list scandal showed what under-capacity looks like. War's true price tag lands here long after the defense line moves on."
    ]
  };
  G.budget_education = {
    title: "Budget: Education",
    slides: [
      "Federal education spending - Pell grants, Title I, student aid: roughly $80B. Most school funding is state/local; the federal share is the equity and research layer.",
      "Increases feed the education determinant slowly (it is the highest-lag payoff in the game); cuts are small fiscal wins with long shadow costs to skills and competitiveness.",
      "Dalio puts education first among the determinants for a reason: it compounds into everything else over a generation. Cutting it is borrowing from 2035."
    ]
  };
  G.budget_transport = {
    title: "Budget: Transportation",
    slides: [
      "Highways, transit, aviation, rail: about $75B a year, funded partly by the gas-tax Highway Trust Fund. The Interstate System (1956) is the ancestor program.",
      "Cuts defer maintenance - bridges don't fail politely, they fail all at once; increases are classic stimulus with high employment content (Garrett-Peltier: infrastructure beats defense on jobs per dollar).",
      "ASCE graded US infrastructure a D in 2009 with a $2.2T five-year investment gap. Deferred maintenance is deferred debt - it just accrues in concrete instead of Treasuries."
    ]
  };
  G.budget_environment = {
    title: "Budget: Environment & Natural Resources",
    slides: [
      "EPA, national parks, water infrastructure, land management: roughly $30B a year - one of the smallest lines, protecting assets worth trillions.",
      "Cuts slow cleanups and enforcement (flashing back to why the Clean Air Act passed in 1970); increases fund water systems, parks and conservation - the Flint crisis shows the cost of neglect.",
      "Environmental spending is insurance with scenery. It rarely wins elections and quietly decides whether your water and air stay boring."
    ]
  };
  G.budget_international = {
    title: "Budget: International Affairs",
    slides: [
      "State Department, embassies, and foreign aid: about $40B - around 1% of federal spending (CFR), despite polls showing most Americans guess 25%+.",
      "Cuts buy trivial fiscal savings at real soft-power cost - alliances, HIV/AIDS programs (PEPFAR), disaster relief; increases buy influence cheaply by historical standards.",
      "The source ledger is blunt: eliminating aid cannot produce big savings. This line is diplomacy's rounding error and its foundation at the same time."
    ]
  };
  G.budget_science = {
    title: "Budget: Science & Space",
    slides: [
      "NASA, NSF, DOE science programs: roughly $27B a year. The Apollo-era peak was over 4% of the budget; by 2008 it is well under 1%.",
      "Cuts thin the pipeline that feeds the innovation determinant; increases compound over years (Fieldhouse & Mertens: public R&D returns arrive on multi-year lags).",
      "Basic science is the classic public good - markets underfund it because nobody can patent gravity. Small line, outsized future GDP."
    ]
  };
  G.budget_justice = {
    title: "Budget: Justice & Federal Law Enforcement",
    slides: [
      "FBI, DEA, federal courts, prisons, border enforcement: about $45B. The federal share of the justice system - states hold most of the 2.3M incarcerated.",
      "Cuts constrain enforcement capacity (remember: NIJ says certainty of catching offenders deters more than sentence length); increases fund agents, courts and prisons.",
      "Where drug and law policies become dollars. Prohibition enforcement and incarceration live here; so does the capacity that actually deters."
    ]
  };
  G.budget_interest = {
    title: "Budget: Interest on the Debt",
    slides: [
      "The price of past deficits: about $250B in 2008 at low rates. You cannot cut it directly - it is set by the debt stock and the interest rate r.",
      "It grows when debt grows or rates rise; the only controls are borrowing less and keeping r below g (growth). Every dollar here is a dollar not spent on anything else.",
      "Interest is the cycle's tell. When it crowds out the rest of the budget, you are in late decline by definition. Watch this line to know which phase you are really in."
    ]
  };
  /* ---------------- Party mechanics ---------------- */
  G.party_house = {
    title: "Party: The House",
    slides: [
      "All 435 House seats are elected every two years - the most sensitive instrument in American politics. Democrats won it in 2006 and hold it at game start.",
      "In-game: House control tracks your weighted approval with a short fuse. Lose the midterms (turn 12, turn 28) and political-capital regeneration slows - big reforms cost more.",
      "The House is the thermometer: 1994, 2006, 2010 all flipped on national mood. If your approval sinks, assume the gavel follows."
    ]
  };
  G.party_senate = {
    title: "Party: The Senate",
    slides: [
      "A third of Senate seats are up every two years; six-year terms and small-state bias make it slower to move than the House. The 60-vote filibuster norm is the real bar.",
      "In-game: Senate standing moves like the House but damped - it lags approval swings and rarely flips in one cycle. Divided control raises the political-capital cost of everything.",
      "The Senate is why landslides still produce gridlock. Winning 60 seats is the closest thing to a cheat code the real system offers - and it usually lasts one Congress."
    ]
  };
  G.party_governors = {
    title: "Party: Governors & the States",
    slides: [
      "Fifty state governments run elections, Medicaid, and most schools and prisons. They are the farm team and the implementation layer for half your policies.",
      "In-game: governor strength drifts with approval and economic conditions; strong state allies make policy effects land faster (implementation), weak ones slow them.",
      "Federalism is the cheat-resistant design: Washington can fund Housing First or Medicaid expansion, but states build it. Ignore the states and your reforms arrive late."
    ]
  };
  G.party_midterms = {
    title: "Party: Midterm Elections",
    slides: [
      "The referendum nobody votes FOR you in: midterms (Q4 2010 = turn 12, Q4 2014 = turn 28) historically punish the president's party - 2010 cost Democrats 63 House seats.",
      "In-game: midterms read your approval at the moment of the election, not your best quarter. Political capital and bloc approvals in the two quarters before the vote decide the damage.",
      "The midterm clock is the real turn timer. Honeymoon reforms (turns 1-8) get graded at turn 12 - whatever is popular by then survives; whatever isn't gets repealed in spirit."
    ]
  };
  G.party_court = {
    title: "Party: Courting Voter Blocs",
    slides: [
      "Targeted outreach: spending campaign funds to court a specific bloc (workers, seniors, youth...) during campaign windows - ads, promises, turnout operations.",
      "In-game: during windows (turns 13-16 and 29-32) you can spend funds to lift a bloc's approval. Costs rise as the bloc gets saturated; effects fade after the election.",
      "Courting buys margin, not mandate. It can save a midterm at the edges - but a bloc you govern well for four years beats a bloc you advertise at for four weeks."
    ]
  };
  /* ---------------- v0.4 mechanics ---------------- */
  G.mech_scenarios = {
    title: "Scenarios — Choose Your Crisis",
    slides: [
      "A scenario is a starting position in the Big Cycle: a moment in real US history with its own economy, debt, party strength and clock. v0.4 ships two: Global Financial Crisis (Q1 2008, classic) and The Realignment (Q4 2016, dual-track).",
      "Each scenario sets its own clock year, interest-rate era, starting metrics/determinants, funds cap and election calendar. The GFC scenario replays the 2008 crash with its scripted shocks; The Realignment starts your new party with 5 House seats, 1 Senate seat, 3 governors and $300M.",
      "The same Acts and budget engine runs under both - what changes is the water you swim in. A policy that rescues a crashed economy in 2008 lands very differently in a 2017 full-employment economy."
    ]
  };
  G.mech_dualtrack = {
    title: "Dual-Track: Simulated vs Actual",
    slides: [
      "The Realignment runs two Americas in parallel. SIM (teal) is your counterfactual: the country as governed by your party, with full political capital sized to your shadow governing mandate. ACTUAL (grey) is the real timeline 2017-2025, quarter by quarter, then projected forward.",
      "Every turn, the ACTUAL track replays what really happened - real GDP, unemployment, debt, the 14 scripted Acts (TCJA, CARES, ARP, CHIPS+IRA, OBBBA...) firing on their real dates - while your SIM track evolves under your policies. Elections are fought on the SIM track; losing the presidency there does not end the game.",
      "The gap between the two lines is the lesson. Watch debt: the real track reaches ~122% of GDP by 2025; your SIM track shows what your governing would have done instead. Charts, the metrics table and polling all show both tracks."
    ]
  };
  G.mech_influence = {
    title: "ACTUAL Track — Influence",
    slides: [
      "Influence is the currency of the ACTUAL track: small nudges your tiny real caucus can make to the real timeline - pressure on an agency, a local housing push, a watchdog report, a narrative fight.",
      "Each costs 3-4 Influence (you regenerate +5/turn, cap 25). Effects are deliberately small: −0.1 unemployment, +0.5 sentiment, −0.1 debt ratio - and they decay back toward the scripted actual line each quarter (~0.9975 retention). You cannot hijack history; you can bend it slightly.",
      "Influence is asymmetric by design: the SIM track gives you the big levers (what would a real governing mandate do?), the ACTUAL track gives you the small ones (what can five House members actually change?). Both feed your legitimacy and polling."
    ]
  };
  G.mech_subdept = {
    title: "Budget Sub-Departments",
    slides: [
      "Each major budget line breaks into sub-departments (Defense → personnel, operations, procurement, R&D...; Justice → FBI, prisons, courts...) modeled on FY2008 outlay splits. Each sub has its own baseline share of the parent.",
      "Drag a sub-department's slider to 0-200% of its own baseline (cost: 1 PC per 10% moved, min 2). The parent line's multiplier becomes the baseline-weighted mean of its surviving children - deleting procurement cuts Defense to ~81% of baseline automatically. Parent-level changes clear sub-level overrides and move all children in lockstep.",
      "Sub-departments make budgeting surgical: cut procurement instead of troop pay, fund SNAP instead of the whole income-security line. Some subs carry their own determinant effects (NIH→innovation, CDC→overdoses, K-12→education) that scale with their deviation."
    ]
  };
  G.mech_repeal = {
    title: "Repealing an Act",
    slides: [
      "Any player-enacted Act can be repealed from its card (min 8 PC, or the Act's enactment cost if higher). Repeal is the honest inverse of enactment: the Act's effects ramp off along the reverse of their build-up curve, over the same lag.",
      "Group-approval effects unwind linearly; upkeep stops immediately; metric anchors the Act held (rent caps, overdose floors, homelessness floors) are released so the underlying forces show through again.",
      "Repeal politics is real: unwinding effects that voters have adapted to moves group approvals as much as enactment did, just in the other direction. In The Realignment, the scripted actual Acts cannot be repealed - only your own SIM-track Acts can."
    ]
  };
  G.mech_research = {
    title: "Acts in Force — Researched Effects",
    slides: [
      "Eight heavy Acts of the real welfare/regulatory state - Social Security (1935), Unemployment Insurance, the GI Bill, the Interstate Highway System, the Civil Rights Act, Medicare (1965), SNAP, the Clean Air Act - researched from primary sources (SSA, CMS, USDA, EPA, DOL, OMB) for their chronological effects from enactment through 2025.",
      "Each entry shows the budget arc (what it costs and how that grew), measured metric effects (poverty, longevity, emissions, mobility...), contributions to the Big-Cycle determinants, and which budget lines in this game it maps to - plus who screams if it is stripped away.",
      "This is the evidence layer for the next phase: strip-and-simulate. Because each Act is mapped to editable budget lines and determinant effects, the engine will be able to repeal a real Act mid-game and simulate what history says would have happened - the counterfactual, grounded in research."
    ]
  };
  // WS-E: legacy Acts-in-Force removal + state/city devolution
  G.mech_devolution = {
    title: "Legacy Repeal & Devolution",
    slides: [
      "The eight Acts in Force (Social Security, UI, the GI Bill, the Interstate Highways, Civil Rights, Medicare & Medicaid, SNAP, the Clean Air Act) are woven into the baseline - while they stand, nothing changes. Each can now be PERMANENTLY repealed from its evidence panel: the mapped federal budget lines shrink by the researched share of their current size, the remaining removal effects (demand, health, homelessness, determinants, voter groups) unwind over 4 quarters, and earmarked revenue (payroll taxes, the gas tax) ends with its mandate - so Social Security's headline 'savings' mostly cancel against its lost payroll taxes.",
      "Devolution is the core mechanic: when Washington exits a function, states and cities pick up a researched share of it (states already administer UI and SNAP, own the interstates, co-run Medicaid - those devolve well; national risk-pooling like pensions devolves badly). The realized service loss is the full removal delta multiplied by (1 - share x efficiency): 25% pickup at 60% efficiency means only 15% of the damage is offset. The devolved share is funded OUTSIDE the federal budget, so the federal line drops regardless - and lines that lost their mandate show a devolved badge.",
      "Expect politics: repeal costs heavy Political Capital (the third rails cost 40), beneficiary groups backlash over the 4-quarter unwind, and a short disruption shock (demand + sentiment) decays over the first quarters. Repeal is one-way - there is no re-enact - and you cannot devolve a function a player-enacted Act is already carrying (repeal that Act first). Every removal lands in the Report tab's Structural Repeals ledger."
    ]
  };
  // WS-N2: dark tactics — misinformation campaigns & lobbying quid-pro-quo
  G.mech_darktactics = {
    title: "Dark Tactics — Misinformation & Lobbying",
    slides: [
      "Misinformation campaigns (Party tab, 🌀) buy approval with borrowed truth: 8 PC + $10M funds gets a national blast (+6 to every bloc) or a targeted hit on one voter group (+10), plus a +2 sentiment bump for 2 turns - effects shrink ×0.9 per repeat and grow ×1.5 in campaign windows. The catch is exposure: every campaign adds heat (more for targeted hits), the press digs harder each turn the more you have run, and heat only decays ~0.5/turn while you stay clean. Cross the hidden threshold (12-20 campaigns' worth, fixed per scenario) and the network is exposed: a scandal costing legitimacy -10..-15, every bloc -4..-8, education -1 and competitiveness -0.5. Every campaign also permanently erodes the education determinant by 0.05 - the misinformed-electorate tax that quietly drags long-run growth.",
      "Lobby offers (Party tab, 🤝) are quid-pro-quo loans against the future. From the second quarter, 0-2 industries per turn offer cash and PC now - the fossil coalition's $25M + 15 PC is typical - in exchange for drift you carry for the next 3-5 turns: inflation +0.02..+0.05/turn, determinant sags like trade -0.3/turn, and a one-time bloc hit on acceptance. Money lands above the war-chest cap if it must (regen simply pauses until you spend back under it). Offers expire after 3 turns; the full ledger lands in the Report tab.",
      "Every accepted deal adds +0.3 to a hidden corruption ledger (0-10). Past 5, legitimacy bleeds -0.2/turn and the financial-center determinant sags -0.05/turn; the ledger only cools (-0.1/turn) while no obligations are being serviced, and a dirty ledger makes any misinformation scandal worse (+1 legitimacy hit per 2 corruption). Neither tactic is free money: campaigns win elections short-run but scandal and education erosion punish spam, and lobbying is a loan against the future. Honest governance - Acts, budgets, statements - beats both on long-run power score and legitimacy."
    ]
  };
  G.mech_links = {
    title: "Act ↔ Budget Redundancy Links",
    slides: [
      "Real Acts absorb the spending they replace. Universal healthcare makes Medicare and Medicaid redundant (R≈0.95); UBI absorbs Social Security and most income-security programs (SNAP R=1.0); a housing-first strategy absorbs the housing slice of welfare.",
      "Each link carries a coefficient (share of the line's function the Act now performs), an efficiency, an option gate (only the right policy variant links) and a ramp (effects build over ~8 quarters). A covered line's badge shows ◈ covered by <Act> (NN%). Cutting a covered line costs less political capital (down to 20% of base) and causes far less backlash - the need is already being met.",
      "Balance runs both ways: repealing or stalling a covering Act re-opens the need with a 4-quarter snapback cushion (you have time to re-fund the budget line before backlash lands). Negative links exist too - legalizing drugs raises the cost of cutting health (new treatment load, coeff −0.10). The Consolidate button on a fully-covered line deletes it at minimum cost."
    ]
  };
  G.mech_compass = {
    title: "Political Compass — 8 Axes, 4 Labels",
    slides: [
      "A reverse-engineered political-compass engine scores your governing philosophy on 8 axes (0-100): statism, economic left, regulation, nationalization, high spending, authoritarian, traditionalist, nativist. The USA opens at its researched anchors (archetype 8: STA 45, LFT 38, REG 45, OWN 12, AUT 30, TRD 45, NTV 50, HSP 50).",
      "Your Acts push the axes while in force (scaled by their ramp, unwound on repeal — the compass is memoryless even though the economy isn't). The budget moves axes modestly (±8 cap per axis) so gutting Medicaid registers without drowning policy. High Spending (HSP) is formula-only: federal outlays + a state/local constant, mapped 5%→0, 65%→100.",
      "Gated classifiers then name your government on 4 dimensions — structure, governing, economic, social — the way the reference scoring engine does: first matching gate wins, no averaging. The same panel also runs Dalio's 18 Big-Cycle markers to stage the cycle (Rise/Top/Decline/New Order) with debt, internal-order and external-order gauges. SIM track only: the ACTUAL timeline has no policy levers."
    ]
  };
  G.mech_market = {
    title: "Wall Street Panel — Real Prices, Read-Only",
    slides: [
      "The market card shows real US companies with real quarter-end share prices pulled from Yahoo Finance historical data (last monthly close of each calendar quarter, split/dividend-adjusted). The GFC 2008 scenario tracks AIG, Goldman, Morgan Stanley, Citi, Ford, BP and friends through the crash; The Realignment tracks Meta, Tesla, NVIDIA, the megacaps and the S&P 500 from Q4 2016 onward.",
      "Each row shows the price at the current simulation quarter, the change vs the previous quarter, a 12-quarter sparkline, and the latest real headline tied to that ticker from the world-event feed. Dead names stay honest: Silicon Valley Bank is marked DELISTED after Q2 2023, and Bear Stearns / Lehman appear as headline-only rows because their tickers stopped trading in 2008.",
      "The market is READ-ONLY texture: your policies do not move these prices and the prices do not feed back into the simulated economy. Think of it as a GLO-BUS-style backdrop — the future direction is to let a real market react to your governance, the way industry panels react to your decisions in business simulations."
    ]
  };
  G.mech_studio = {
    title: "Act Studio — Create Your Own Act",
    slides: [
      "The Act Studio (Acts tab, 🛠️ button) turns source material into a new Act of Congress. Drop or paste a document and a keyword heuristic pre-fills the form — be clear about what that is: it counts words ('jobs', 'carbon', 'rent') against a small hand-written lexicon and guesses a category and affected levers. It is NOT an AI analysis and NOT an evidence estimate. You calibrate every number; six pre-analyzed template Acts show what a careful calibration looks like.",
      "Every custom Act is priced by one balance formula: weight = |demand| + Σ|determinants|/2 + Σ|voter groups|/4 + |od|/2 + |homeless|/2 + |incarc|/2 + |outlay|×0.5, then PC = clamp(6 + 3×weight, 8–40), upkeep = PC/5 per turn for 4+weight turns, and the phase-in lag = 2 + weight/3 turns. Bigger promises cost more political capital and take longer to bite — the live readout shows the price as you move the sliders. Each Act ships with two options: Moderate (×0.6 of your settings) and Ambitious (×1.2, capped at ±1 determinant and ±10 group points).",
      "Registered Acts live in the Acts rail exactly like the built-in ones — PC cost, upkeep, lag, ramp, repeal and voter-group effects all apply, and they persist in this browser via localStorage. Use Download/Load JSON on the Enact step to share an Act design with another player. Custom Acts can be deleted from their card (blocked while the Act is in force mid-game — repeal it first)."
    ]
  };
  G.mech_challenge = {
    title: "Challenge Mode — the Opposition Race",
    slides: [
      "Challenge mode (picked after the scenario card) puts you in the opposition: instead of governing from turn one, you race the incumbent party's ACTUAL record. The incumbent track is derived once at game start by replaying the engine's own approval model over the real timeline - FRED/HUD/CDC actuals for the GFC scenario ('Bush→Obama record'), the scripted 2017-2030 track blended 50/50 with real polling for The Realignment ('Trump→Biden record').",
      "Every quarter the dashboard race bar compares your weighted approval to the incumbent's derived approval: the gap in points, and an OVERTAKE moment each time you pass them. At a presidential election the 50% bar is replaced by the incumbent's record that turn - beat it and you take the White House (the game flips to Govern mode: now you own the record). Midterms are scored against incumbent −5 (the stylized midterm penalty).",
      "Losing an election in challenge mode never ends the game - the point is the race, so you keep organizing as the opposition (legitimacy −3). The only way out is legitimacy collapse (≤15). Challenge is available where an actual record exists (GFC 2008, The Realignment); projection scenarios like Dimensions Beyond Energy have nothing to challenge."
    ]
  };
  G.budget_sub = {
    title: "Budget Sub-Department",
    slides: [
      "A component of a major budget line - e.g. procurement within Defense, SNAP within Income Security - each with a baseline share of the parent based on FY2008 outlays.",
      "Its slider sets funding as a percentage of its own baseline (0-200%). Deleting a sub-department (5 PC) removes its share permanently; restoring it costs 5 PC. The parent's multiplier is the baseline-weighted average of surviving children.",
      "Surgical cuts are different from blunt ones: cut R&D and innovation sags; cut SNAP and demand drops. Watch the little determinant tags on sub-rows."
    ]
  };
})(window.GLOSSARY);
