/* ============================================================================
   PoliSim-DBE — education_sources.js
   Curated registry of reputable stable public sources for citations,
   voter-bloc education, and evidence-tier labeling.
   Never invent URLs. Keys match citation strings found in act_timeline.js,
   acts_content.js, data.js, and vice_act.js.
   ========================================================================== */
(function (root) {
  'use strict';

  /* ---- Citation → URL registry (stable public sources only) ---- */
  var CITATION_URLS = {
    // SSA
    'SSA OASDI Trustees Reports 2024/2025': 'https://www.ssa.gov/oact/tr/',
    'SSA OASDI Trustees 2025': 'https://www.ssa.gov/oact/tr/',
    'SSA OASDI Trustees 2024/2025': 'https://www.ssa.gov/oact/tr/',
    'SSA Annual Statistical Supplement 2025 Tables 4.A1-4.A6': 'https://www.ssa.gov/policy/docs/statcomps/supplement/2025/',
    'SSA Ann. Stat. Supp. Table 4.A4': 'https://www.ssa.gov/policy/docs/statcomps/supplement/2025/4a.html',
    'SSA ASS 4.A4': 'https://www.ssa.gov/policy/docs/statcomps/supplement/2025/4a.html',
    'SSA Income of the Aged / SSA Fast Facts': 'https://www.ssa.gov/policy/docs/fastfacts/income-aged/',
    'SSA Fast Facts': 'https://www.ssa.gov/news/press/factsheets/',
    'SSA Act 1935 Titles III/IX': 'https://www.ssa.gov/OP_Home/ssact/title03/0300.htm',

    // CBPP
    'CBPP \'Social Security Lifts More People Above the Poverty Line\' (Romig, updated 2025)': 'https://www.cbpp.org/research/social-security-lifts-more-people-above-the-poverty-line',
    'CBPP analysis of CPS 2024 (Romig 2025)': 'https://www.cbpp.org/research/social-security-lifts-more-people-above-the-poverty-line',
    'CBPP / Census CPS March 2024 (2023 data)': 'https://www.cbpp.org/research/social-security-lifts-more-people-above-the-poverty-line',
    'CBPP analysis of Census SPM 2012': 'https://www.cbpp.org/research/poverty-and-inequality/snap-kept-4-9-million-people-out-of-poverty-in-2012',
    'CBPP SPM analyses 2012-2013': 'https://www.cbpp.org/research/poverty-and-inequality',
    'CBPP data in Journal of Economic Perspectives 39(1)': 'https://www.aeaweb.org/articles?id=10.1257/jep.39.1.133',
    'CBPP': 'https://www.cbpp.org/',

    // Census
    'Census historical poverty tables': 'https://www.census.gov/topics/income-poverty/poverty.html',
    'Census Historical Poverty Tables': 'https://www.census.gov/topics/income-poverty/poverty.html',
    'Census Historical Poverty & Educational Attainment': 'https://www.census.gov/topics/education.html',
    'Census housing & NCES historical': 'https://www.census.gov/topics/housing.html',
    'Census housing historical': 'https://www.census.gov/topics/housing.html',
    'Census 2024 report': 'https://www.census.gov/library/publications/2024.html',
    'Census/NCES historical (approx for 1964)': 'https://www.census.gov/topics/education.html',
    'BLS/Census historical series': 'https://www.census.gov/topics/income-poverty/income.html',
    'BLS/Census data': 'https://www.census.gov/topics/income-poverty/income.html',
    'Census': 'https://www.census.gov/',

    // FRED / Federal Reserve
    'FRED GDPC1 (Q4 value)': 'https://fred.stlouisfed.org/series/GDPC1',
    'FRED GDP (Q4)': 'https://fred.stlouisfed.org/series/GDP',
    'FRED UNRATE (annual avg)': 'https://fred.stlouisfed.org/series/UNRATE',
    'FRED GFDEGDQ188S (Q4)': 'https://fred.stlouisfed.org/series/GFDEGDQ188S',
    'FRED PAYEMS (Dec)': 'https://fred.stlouisfed.org/series/PAYEMS',
    'FRED MEHOINUSA672N': 'https://fred.stlouisfed.org/series/MEHOINUSA672N',
    'FRED CPIAUCSL (Dec)': 'https://fred.stlouisfed.org/series/CPIAUCSL',
    'FRED FGRECPT, Q4 SAAR (NIPA basis)': 'https://fred.stlouisfed.org/series/FGRECPT',
    'FRED FGEXPND, Q4 SAAR (NIPA basis)': 'https://fred.stlouisfed.org/series/FGEXPND',
    'FRED': 'https://fred.stlouisfed.org/',

    // HUD
    'HUD AHAR Point-in-Time count, thousands (2005=763.0, 2007=671.9, 2008=664, 2016=550, 2024=771)': 'https://www.huduser.gov/portal/ahar.html',
    'HUD AHAR': 'https://www.huduser.gov/portal/ahar.html',

    // CDC
    'CDC/NCHS National Vital Statistics': 'https://www.cdc.gov/nchs/nvss.htm',
    'CDC/NCHS NVSS': 'https://www.cdc.gov/nchs/nvss.htm',
    'CDC/NCHS provisional': 'https://www.cdc.gov/nchs/nvss/vsrr/drug-overdose-data.htm',
    'CDC 2008': 'https://www.cdc.gov/',
    'CDC 2016': 'https://www.cdc.gov/',
    'CDC': 'https://www.cdc.gov/',

    // BJS
    'BJS total correctional custody, approx': 'https://bjs.ojp.gov/',
    'BJS': 'https://bjs.ojp.gov/',
    'NIJ\'s deterrence review': 'https://nij.ojp.gov/',

    // DOL
    'DOL Employment & Training Administration UI financial data (ET 394/2112)': 'https://www.dol.gov/agency/eta',
    'DOL ETA': 'https://www.dol.gov/agency/eta',
    'DOL ETA / Burtless 2020, in IZA Journal of Labor Policy 2023': 'https://www.dol.gov/agency/eta',
    'DOL ETA via IZA J Labor Policy 2023': 'https://www.dol.gov/agency/eta',
    'DOL ETA / CBPP': 'https://www.dol.gov/agency/eta',
    'IRC; DOL ETA': 'https://www.dol.gov/agency/eta',
    'DOL': 'https://www.dol.gov/',

    // IZA / academic
    'IZA Journal of Labor Policy 2023 \'U.S. Unemployment insurance through the Covid-19 crisis\'': 'https://izajolp.springeropen.com/',
    'Blinder & Zandi 2015': 'https://www.philadelphiafed.org/-/media/frbp/assets/economy/articles/economic-insights/2015/q3/eiq3_assessing-the-us-economy.pdf',
    'Blinder & Zandi 2015 (multiplier 1.61)': 'https://www.philadelphiafed.org/-/media/frbp/assets/economy/articles/economic-insights/2015/q3/eiq3_assessing-the-us-economy.pdf',

    // VA / GI Bill
    'VA GI Bill history (50th/75th anniversary reports)': 'https://www.va.gov/education/about-gi-bill-benefits/',
    'VA historical data (GI Bill 50th anniversary; NARA)': 'https://www.va.gov/education/about-gi-bill-benefits/',
    'VA historical': 'https://www.va.gov/education/about-gi-bill-benefits/',
    'CBO/VA Post-9/11 GI Bill reports': 'https://www.cbo.gov/publication/',
    'VA': 'https://www.va.gov/',

    // NARA
    'NARA Prologue': 'https://www.archives.gov/publications/prologue',
    'NARA Prologue \'Ike\'s Interstates at 50\' (2006)': 'https://www.archives.gov/publications/prologue/2006/summer/interstates.html',
    'NARA': 'https://www.archives.gov/',

    // FHWA
    'FHWA Highway Statistics / Interstate 50th anniversary': 'https://www.fhwa.dot.gov/interstate/',
    'FHWA Highway Statistics': 'https://www.fhwa.dot.gov/policyinformation/statistics.cfm',
    'FHWA / NARA Prologue \'Ike\'s Interstates at 50\'': 'https://www.fhwa.dot.gov/interstate/',
    'FHWA Freight Analysis; ATA (approx)': 'https://ops.fhwa.dot.gov/freight/',
    'FHWA/transport economics literature (e.g., Nadiri & Mamuneas)': 'https://www.fhwa.dot.gov/',
    'FHWA/IIHS (approx); 1956 Act title': 'https://www.fhwa.dot.gov/interstate/',
    'FHWA': 'https://www.fhwa.dot.gov/',

    // ASCE
    'ASCE Report Cards 2009/2021/2025': 'https://infrastructurereportcard.org/',
    'ASCE Report Card 2009, 2017, 2021, 2025': 'https://infrastructurereportcard.org/',
    'ASCE Failure-to-Act 2016': 'https://infrastructurereportcard.org/',
    'ASCE Failure to Act 2016: underinvestment costs $3.9T GDP by 2025': 'https://infrastructurereportcard.org/',
    'ASCE': 'https://infrastructurereportcard.org/',

    // OMB
    'OMB Historical Tables (transportation function)': 'https://www.whitehouse.gov/omb/budget/historical-tables/',
    'OMB Hist. Tables, approx': 'https://www.whitehouse.gov/omb/budget/historical-tables/',
    'OMB Historical Tables': 'https://www.whitehouse.gov/omb/budget/historical-tables/',
    'OMB/CBO, approx': 'https://www.whitehouse.gov/omb/',
    'OMB/CBO/CMS Trustees, approx': 'https://www.whitehouse.gov/omb/',
    'OMB': 'https://www.whitehouse.gov/omb/',

    // ATA
    'ATA freight tonnage data': 'https://www.trucking.org/',
    'ATA': 'https://www.trucking.org/',

    // EEOC
    'EEOC FY2023 statistics': 'https://www.eeoc.gov/statistics',
    'EEOC, approx': 'https://www.eeoc.gov/',
    'EEOC': 'https://www.eeoc.gov/',

    // Academic / research
    'Bound & Turner 2002 QJE': 'https://academic.oup.com/qje/article/117/4/1495/1873926',
    'Donohue & Heckman 1991 JEL': 'https://www.jstor.org/stable/2726656',
    'Wright 2013 \'Sharing the Prize\'': 'https://www.hup.harvard.edu/books/9780674047857',
    'Hsieh et al. 2019 QJE': 'https://academic.oup.com/qje/article/134/3/1407/5480638',
    'Almond, Chay & Greenstone 2006 NBER': 'https://www.nber.org/papers/w12349',
    'Almond/Chay/Greenstone 2006': 'https://www.nber.org/papers/w12349',
    'Almond, Chay & Greenstone 2006 (NBER); JEP 39(1)': 'https://www.nber.org/papers/w12349',
    'Finkelstein & McKnight 2008 QJE': 'https://academic.oup.com/qje/article/123/1/1/1873948',
    'Clinton WH affirmative action empirical report (1995)': 'https://clintonwhitehouse4.archives.gov/WH/EOP/OP/html/aa.html',
    'Clinton admin affirmative-action report (BLS/Census data)': 'https://clintonwhitehouse4.archives.gov/WH/EOP/OP/html/aa.html',
    'Congressional Joint Economic Committee estimates (1980s), widely cited': 'https://www.jec.senate.gov/',
    'JEP 39(1) Social Security history article': 'https://www.aeaweb.org/articles?id=10.1257/jep.39.1.133',
    'JEP 39(1)': 'https://www.aeaweb.org/articles?id=10.1257/jep.39.1.133',
    'Greenwald/Cato 2009; EUDA 2017': 'https://www.cato.org/publications/white-paper/drug-decriminalization-portugal',
    'Cato 2009': 'https://www.cato.org/publications/white-paper/drug-decriminalization-portugal',
    'Cunningham & Shah, NBER WP 20281': 'https://www.nber.org/papers/w20281',
    'National Council on Problem Gambling': 'https://www.ncpgambling.org/',
    'Urban-Brookings TPC': 'https://www.taxpolicycenter.org/',
    'Urban-Brookings TPC)': 'https://www.taxpolicycenter.org/',

    // CMS / Medicare / Medicaid
    'CMS National Health Expenditure Accounts (NHE 1960-2023)': 'https://www.cms.gov/data-research/statistics-trends-and-reports/national-health-expenditure-data',
    'CMS NHE': 'https://www.cms.gov/data-research/statistics-trends-and-reports/national-health-expenditure-data',
    'CMS NHE 2023': 'https://www.cms.gov/data-research/statistics-trends-and-reports/national-health-expenditure-data',
    'CMS \'Medicare and Medicaid at 50\' fact sheet 2015': 'https://www.cms.gov/',
    'CMS \'Medicare & Medicaid at 50\' (2015)': 'https://www.cms.gov/',
    'CMS/Statista Medicare enrollment 1966-2023': 'https://www.cms.gov/',
    'CMS Medicaid enrollment': 'https://www.cms.gov/',
    'KFF/CMS/MACPAC': 'https://www.kff.org/',
    'KFF Medicaid data': 'https://www.kff.org/medicaid/',
    'KFF': 'https://www.kff.org/',
    'MACPAC': 'https://www.macpac.gov/',
    'Medicare Trustees Report 2024': 'https://www.cms.gov/data-research/statistics-trends-and-reports/trustees-reports',
    'CBO Long-Term Budget Outlook': 'https://www.cbo.gov/data/budget-economic-data#long-term-projections',
    'Congressional Record 2003 (44% -> 1% uninsured seniors)': 'https://www.congress.gov/congressional-record',
    'Harris 1966 survey': 'https://www.cms.gov/',

    // USDA / SNAP
    'USDA FNS': 'https://www.fns.usda.gov/',
    'USDA FNS FY23 Characteristics': 'https://www.fns.usda.gov/snap/fy-2023-characteristics-report',
    'USDA': 'https://www.usda.gov/',

    // EPA / Clean Air
    'EPA \'The Benefits and Costs of the Clean Air Act, 1990-2020\' (2023 ret.)': 'https://www.epa.gov/clean-air-act-overview/benefits-and-costs-clean-air-act-1990-2020',
    'EPA Air Quality System': 'https://www.epa.gov/outdoor-air-quality-data',
    'EPA AQS': 'https://www.epa.gov/outdoor-air-quality-data',
    'EPA': 'https://www.epa.gov/',

    // CBO
    'CBO': 'https://www.cbo.gov/',
    'CBO Long-Term Budget Outlook': 'https://www.cbo.gov/data/budget-economic-data#long-term-projections',
    'CBO/VA, approx': 'https://www.cbo.gov/',
    'CBO/VA Post-9/11 GI Bill reports': 'https://www.cbo.gov/',
    'CBO historical': 'https://www.cbo.gov/',
    'CBO, approx': 'https://www.cbo.gov/',

    // Pew / turnout / voting
    'Pew Research Center': 'https://www.pewresearch.org/',
    'Pew validated voters/party coalitions': 'https://www.pewresearch.org/politics/2024/04/09/the-partisanship-of-voter-groups/',
    'Pew': 'https://www.pewresearch.org/',

    // FEC / elections
    'FEC official election results': 'https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/',
    'FEC': 'https://www.fec.gov/',

    // US Census CPS voting
    'US Census CPS voting turnout': 'https://www.census.gov/topics/public-sector/voting.html',
    'US Census CPS': 'https://www.census.gov/topics/public-sector/voting.html',
    'Census CPS Voting and Registration': 'https://www.census.gov/topics/public-sector/voting.html',

    // BLS
    'BLS': 'https://www.bls.gov/',

    // Misc stable
    'MATH_AND_LOGIC.md': 'MATH_AND_LOGIC.md',
    'github.com/pjrny/PoliSim-DBE-Game': 'https://github.com/pjrny/PoliSim-DBE-Game',
    'World Bank WDI': 'https://data.worldbank.org/indicator',
    'IMF COFER': 'https://data.imf.org/?sk=E6A5F72C-C445-4034-8F32-9E3E5B715905',
    'Congressional Record': 'https://www.congress.gov/congressional-record',
    'NCES historical / NARA Prologue': 'https://nces.ed.gov/',
    'NCES historical': 'https://nces.ed.gov/',
    'Census housing historical': 'https://www.census.gov/topics/housing.html',
    'US Commission on Civil Rights historical': 'https://www.usccr.gov/',
    'Garrett-Peltier': 'https://www.peri.umass.edu/publication/item/622-the-employment-impacts-of-proposed-transportation-investments',
    'Fieldhouse & Mertens, NBER': 'https://www.nber.org/papers/',
    'Fieldhouse & Mertens: public R&D returns arrive on multi-year lags': 'https://www.nber.org/papers/',
    'PWBM-style drag': 'https://budgetmodel.wharton.upenn.edu/',
    'Olivier Blanchard\'s 2019 AEA address': 'https://www.aeaweb.org/webcasts/2019/aeaelite',
    'Dalio': 'https://www.principles.com/principles-for-dealing-with-the-changing-world-order/',
    'Dalio\'s framework': 'https://www.principles.com/principles-for-dealing-with-the-changing-world-order/',
    'Ray Dalio\'s \'Principles for Dealing with the Changing World Order\' (2021)': 'https://www.principles.com/principles-for-dealing-with-the-changing-world-order/',
    'Nadiri & Mamuneas': 'https://www.fhwa.dot.gov/',
    'GLO-BUS': 'https://www.glo-bus.com/',
    'Yahoo Finance': 'https://finance.yahoo.com/',
  };

  /* ---- Voter bloc education entries ----
     These are overlapping MODEL blocs, not mutually exclusive Census groups.
     Where no official standalone turnout rate exists, the text says so and gives
     only a sourced demographic proxy. Game weights are never called turnout. */
  var VOTER_BLOC_EDU = {
    workers: {
      title: 'Workers', modelWeight: 22,
      description: 'Wage and salary employees, union and non-union, across sectors. This is a modeled economic-interest bloc, not a Census demographic.',
      drivers: 'Wages, employment security, cost of living, union density and safety-net strength.',
      makeup: 'The largest modeled bloc (22 game weight). It overlaps with other blocs and has no official standalone population or turnout total.',
      votingBehavior: 'The model responds to wages, jobs and household security; real workers do not vote as one unified group.',
      turnout: {
        sourced: 'Closest benchmark: Census CPS reports overall citizen voting-age turnout of 66.8% in the 2020 presidential election. In 2022, 121.9M voters among 233.5M citizens of voting age implies about 52.2%. No official “workers bloc” rate exists.',
        modelLabel: 'Game weight 22 is an influence share, not a turnout rate.'
      },
      sources: [
        { name: 'Census — Voting and Registration, November 2020', url: 'https://www.census.gov/content/dam/Census/library/publications/2022/demo/p20-585.pdf' },
        { name: 'Census — Voting and Registration, November 2022', url: 'https://www2.census.gov/library/publications/2024/demo/p20-586.pdf' }
      ]
    },
    capitalists: {
      title: 'Capitalists', modelWeight: 14,
      description: 'Business owners, investors and people whose political interests are tied strongly to capital income. A modeled bloc, not an income percentile.',
      drivers: 'Profits, capital taxation, regulatory burden, financial markets and trade openness.',
      makeup: 'Modeled at 14 game weight. It overlaps with workers, seniors and technocrats; there is no official “capitalist” demographic count.',
      votingBehavior: 'The model rewards capital-friendly policy. FEC donation data describe political spending, not how every investor or owner votes.',
      turnout: {
        sourced: 'Census CPS finds turnout generally rises with household income, but it does not publish a rate for this modeled bloc. Use the income tables as a proxy, not an exact capitalist turnout estimate. Overall benchmarks: 66.8% (2020) and about 52.2% (2022).',
        modelLabel: 'Game weight 14 is an influence share; the game does not assign a fabricated turnout rate.'
      },
      sources: [
        { name: 'Census — 2020 turnout tables including family income', url: 'https://www.census.gov/newsroom/press-releases/2021/2020-presidential-election-voting-and-registration-tables-now-available.html' },
        { name: 'FEC — campaign finance data', url: 'https://www.fec.gov/data/' }
      ]
    },
    youth: {
      title: 'Youth', modelWeight: 14,
      description: 'Younger voters, loosely representing student and early-career interests rather than a precise age band.',
      drivers: 'Education costs, housing affordability, climate policy, entry-level jobs and student debt.',
      makeup: 'Modeled at 14 game weight. For an 18–29 proxy, Census reports that group was 19.6% of the citizen voting-age population and 11.7% of voters in 2022.',
      votingBehavior: 'Younger cohorts have generally had lower turnout than older cohorts, but their preferences vary by cycle, education, race and state.',
      turnout: {
        sourced: 'Census reports 51.4% turnout for ages 18–24 in 2020. For ages 18–29 in 2022, its reported 14.29M voters and 45.82M citizen voting-age population imply about 31.2%. Neither is an exact rate for the game’s broader youth bloc.',
        modelLabel: 'Game weight 14 is an influence share, not youth turnout.'
      },
      sources: [
        { name: 'Census — 2020 age and education turnout', url: 'https://www.census.gov/newsroom/press-releases/2021/2020-presidential-election-voting-and-registration-tables-now-available.html' },
        { name: 'Census — 2022 report, Table 2', url: 'https://www2.census.gov/library/publications/2024/demo/p20-586.pdf' }
      ]
    },
    seniors: {
      title: 'Seniors', modelWeight: 18,
      description: 'Older voters, loosely 65+, with strong interests in retirement and health security.',
      drivers: 'Social Security, Medicare, prescription costs, pensions and elder care.',
      makeup: 'Modeled at 18 game weight. Census reports ages 65+ were 23.0% of the citizen voting-age population and 25.7% of voters in 2020; in 2022 the corresponding shares were 32.1% and 30.4%.',
      votingBehavior: 'Older voters participate reliably, but they are not politically uniform. The model responds especially to retirement and health-policy stability.',
      turnout: {
        sourced: 'Census reports 76.0% turnout for ages 65–74 in 2020. For ages 65+ in 2022, 43.66M voters among 74.94M citizens of voting age implies about 58.3%. The game does not claim one exact rate for every senior.',
        modelLabel: 'Game weight 18 is an influence share, not turnout.'
      },
      sources: [
        { name: 'Census — 2020 turnout release', url: 'https://www.census.gov/newsroom/press-releases/2021/2020-presidential-election-voting-and-registration-tables-now-available.html' },
        { name: 'Census — 2022 report, Table 2', url: 'https://www2.census.gov/library/publications/2024/demo/p20-586.pdf' }
      ]
    },
    religious: {
      title: 'Religious', modelWeight: 12,
      description: 'Faith-motivated voters across denominations. This modeled bloc is not synonymous with white evangelical Protestants.',
      drivers: 'Religious liberty, social policy, education, family policy and church-state separation.',
      makeup: 'Modeled at 12 game weight. Real religious communities differ sharply in composition, participation and vote choice.',
      votingBehavior: 'Pew validated-voter research shows white evangelical Protestants strongly favored Trump in 2020 and 2024; other religious groups voted very differently.',
      turnout: {
        sourced: 'Pew verifies participation from official records and reports vote choice by religion and worship attendance, but there is no single official turnout rate for this cross-denominational game bloc. Overall Census benchmarks are 66.8% (2020) and about 52.2% (2022).',
        modelLabel: 'Game weight 12 is an influence share; no unsupported evangelical-turnout percentage is assigned.'
      },
      sources: [
        { name: 'Pew — religion and validated voters in 2020', url: 'https://www.pewresearch.org/short-reads/2021/08/30/most-white-americans-who-regularly-attend-worship-services-voted-for-trump-in-2020/' },
        { name: 'Pew — validated voters in 2024', url: 'https://www.pewresearch.org/wp-content/uploads/sites/20/2025/06/PP-2025.6.26_validated-voters_report.pdf' }
      ]
    },
    immigrants: {
      title: 'Immigrants', modelWeight: 10,
      description: 'Naturalized citizens and communities with strong immigration ties. Noncitizens are included in issue effects but cannot vote in federal elections.',
      drivers: 'Immigration status, deportation risk, family reunification, citizenship and labor-market access.',
      makeup: 'Modeled at 10 game weight. It is not a racial or ethnic category and overlaps with every other bloc.',
      votingBehavior: 'Naturalized citizens and Latino/Asian electorates are diverse; Pew finds both preferences and changes in turnout matter across cycles.',
      turnout: {
        sourced: 'There is no official rate for this broad modeled community. As one limited proxy, Census reports Asian citizen voting-age turnout of 59.7% in 2020; that figure is not a naturalized-citizen or “immigrant bloc” rate. Overall turnout was 66.8%.',
        modelLabel: 'Game weight 10 is an influence share, not a claim that every community member is eligible or votes.'
      },
      sources: [
        { name: 'Census — 2020 turnout tables', url: 'https://www.census.gov/newsroom/press-releases/2021/2020-presidential-election-voting-and-registration-tables-now-available.html' },
        { name: 'Pew — naturalized citizens and validated voters', url: 'https://www.pewresearch.org/wp-content/uploads/sites/20/2025/06/PP-2025.6.26_validated-voters_report.pdf' }
      ]
    },
    technocrats: {
      title: 'Technocrats', modelWeight: 10,
      description: 'College-educated professionals, scientists, engineers and policy specialists. A modeled subset, not everyone with a degree.',
      drivers: 'R&D, education quality, institutional competence, climate science, meritocracy and fiscal sustainability.',
      makeup: 'Modeled at 10 game weight. For a broad education proxy, people with a bachelor’s degree or more were 36.1% of the citizen voting-age population and 46.1% of voters in 2022.',
      votingBehavior: 'Education is associated with participation and changing partisan coalitions, but professionals do not vote uniformly.',
      turnout: {
        sourced: 'Census reports 77.9% turnout for citizens with a bachelor’s degree in 2020. This is an education-level proxy, not an exact technocrat rate. The overall 2022 benchmark is about 52.2%.',
        modelLabel: 'Game weight 10 is an influence share, not a turnout rate.'
      },
      sources: [
        { name: 'Census — 2020 education turnout', url: 'https://www.census.gov/newsroom/press-releases/2021/2020-presidential-election-voting-and-registration-tables-now-available.html' },
        { name: 'Census — 2022 education and turnout report', url: 'https://www2.census.gov/library/publications/2024/demo/p20-586.pdf' }
      ]
    }
  };

  /* ---- Act/evidence ID → source link overrides (for text-only citations) ---- */
  var ACT_SOURCE_LINKS = {
    tax: { label: 'Tax Policy Center', url: 'https://www.taxpolicycenter.org/' },
    military: { label: 'CBO Defense Budget', url: 'https://www.cbo.gov/topics/defense-and-national-security' },
    drug: { label: 'Cato Portugal Decriminalization', url: 'https://www.cato.org/publications/white-paper/drug-decriminalization-portugal' },
    church: { label: 'IRS Tax-Exempt Organizations', url: 'https://www.irs.gov/charities-non-profits' },
    housing: { label: 'HUD Housing Programs', url: 'https://www.hud.gov/program_offices' },
    immigration: { label: 'CBO Immigration Analysis', url: 'https://www.cbo.gov/topics/immigration' },
    welfare: { label: 'CBPP Safety Net', url: 'https://www.cbpp.org/research/safety-net' },
    education: { label: 'NCES Education Statistics', url: 'https://nces.ed.gov/' },
    tariffs: { label: 'USITC Tariff Database', url: 'https://dataweb.usitc.gov/' },
    healthcare: { label: 'CMS National Health Expenditure', url: 'https://www.cms.gov/data-research/statistics-trends-and-reports/national-health-expenditure-data' },
    law: { label: 'BJS Criminal Justice', url: 'https://bjs.ojp.gov/' },
    infra: { label: 'CBO Infrastructure', url: 'https://www.cbo.gov/topics/infrastructure-and-transportation' },
    media: { label: 'FCC Media Bureau', url: 'https://www.fcc.gov/media' },
    democracy: { label: 'FEC Campaign Finance', url: 'https://www.fec.gov/' },
    ubi: { label: 'NBER UBI Research', url: 'https://www.nber.org/search?page=1&q=universal+basic+income' },
    lvt: { label: 'Lincoln Institute Land Policy', url: 'https://www.lincolninst.edu/' },
    green_energy: { label: 'DOE Office of Energy Efficiency & Renewable Energy', url: 'https://www.energy.gov/eere/office-energy-efficiency-renewable-energy' },
    universal_prek: { label: 'Administration for Children & Families — early childhood', url: 'https://www.acf.hhs.gov/ecd' },
    mental_health: { label: 'SAMHSA — mental health and substance use', url: 'https://www.samhsa.gov/mental-health' },
    broadband: { label: 'NTIA — broadband programs', url: 'https://www.ntia.gov/category/broadband' },
    sexwork: { label: 'NBER — Cunningham & Shah working paper', url: 'https://www.nber.org/papers/w20281' },
    gambling: { label: 'Tax Policy Center — gambling taxes', url: 'https://www.taxpolicycenter.org/' },
    pornography: { label: 'Authored regulation scenario — no macro evidence claimed', url: 'MATH_AND_LOGIC.md' }
  };

  /* ---- Public API ---- */
  var ES = {
    CITATION_URLS: CITATION_URLS,
    VOTER_BLOC_EDU: VOTER_BLOC_EDU,
    ACT_SOURCE_LINKS: ACT_SOURCE_LINKS,

    /* Look up a URL for a citation string. Returns {url, matchedKey} or null. */
    lookupCitation: function (cite) {
      if (!cite) return null;
      var key = String(cite).trim();
      if (CITATION_URLS[key]) return { url: CITATION_URLS[key], matchedKey: key };
      // Try fuzzy match: find the longest key that is a substring of cite
      var best = null, bestLen = 0;
      Object.keys(CITATION_URLS).forEach(function (k) {
        if (key.indexOf(k) >= 0 && k.length > bestLen) { best = k; bestLen = k.length; }
      });
      if (best) return { url: CITATION_URLS[best], matchedKey: best };
      return null;
    },

    /* Build a safe anchor element for a URL. Returns DOM element or null. */
    makeSafeLink: function (url, text) {
      if (!url) return null;
      var href = String(url).trim();
      var isWeb = /^https?:\/\/[^\s]+$/i.test(href);
      var isLocalDocument = /^(?:\.\/)?[A-Za-z0-9_-]+(?:\.md|\.html?)(?:#[A-Za-z0-9_-]+)?$/.test(href);
      if (!isWeb && !isLocalDocument) return null;
      var a = document.createElement('a');
      a.href = href;
      a.textContent = text || 'Source';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'edu-source-link';
      return a;
    },

    /* Look up voter bloc education entry. */
    getBlocEdu: function (blocId) {
      return VOTER_BLOC_EDU[blocId] || null;
    },

    /* Look up Act source link. */
    getActSource: function (actId) {
      return ACT_SOURCE_LINKS[actId] || null;
    },

    /* Audit helper: list Acts still lacking source links.
       pass arrays of {id, cites[]} or citation strings.
       Returns { covered: [...], uncovered: [...] }. */
    auditCitationCoverage: function (items) {
      var covered = [], uncovered = [];
      items.forEach(function (item) {
        var cites = Array.isArray(item.cites) ? item.cites : (item.cite ? [item.cite] : []);
        var hasSource = cites.some(function (c) { return ES.lookupCitation(c); });
        if (hasSource) covered.push(item);
        else uncovered.push(item);
      });
      return { covered: covered, uncovered: uncovered };
    }
  };

  root.EDUCATION_SOURCES = ES;
})(typeof window !== 'undefined' ? window : globalThis);
