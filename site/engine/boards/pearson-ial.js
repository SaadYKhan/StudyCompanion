/* Study engine: the board layer for Pearson Edexcel International Advanced Level (2018 specifications).
   Which of Pearson's specification points cover which ideas (engine/ideas.js), the units with their marks and
   uniform marks, and how the site's older groupings (question-log topics, the AS topics page's ratings) map to ideas.
   Only point numbers are kept here, never Pearson's wording (the Worker holds the wording for the tutor: worker/specdata.js).
   Phase 1 maps the four units with marked work or that the mechanics needs: WPH11, WCH11, WST01 and WMA11 (plus the
   intermolecular forces points of WCH12). Units not mapped yet are listed in `unmapped`, and the Insights page says so.
   Sets globalThis.SC_BOARDS['pearson-ial']. */
(function (G) {
  var B = (G.SC_BOARDS = G.SC_BOARDS || {});
  // Units: subject, level, raw marks, uniform marks (UMS) and length in minutes. Marks and UMS from Pearson's
  // published grade boundaries (e.g. October 2022 and October 2024); lengths from the timetables.
  var UNITS = {
    WPH11: { s: 'Physics', lv: 'AS', n: 'Unit 1: Mechanics and Materials', raw: 80, ums: 120, min: 90 },
    WPH12: { s: 'Physics', lv: 'AS', n: 'Unit 2: Waves and Electricity', raw: 80, ums: 120, min: 90 },
    WPH13: { s: 'Physics', lv: 'AS', n: 'Unit 3: Practical Skills in Physics I', raw: 50, ums: 60, min: 80 },
    WCH11: { s: 'Chemistry', lv: 'AS', n: 'Unit 1: Structure, Bonding and Introduction to Organic Chemistry', raw: 80, ums: 120, min: 90 },
    WCH12: { s: 'Chemistry', lv: 'AS', n: 'Unit 2: Energetics, Group Chemistry, Halogenoalkanes and Alcohols', raw: 80, ums: 120, min: 90 },
    WCH13: { s: 'Chemistry', lv: 'AS', n: 'Unit 3: Practical Skills in Chemistry I', raw: 50, ums: 60, min: 80 },
    WMA11: { s: 'Maths', lv: 'AS', n: 'P1: Pure Mathematics 1', raw: 75, ums: 100, min: 90 },
    WMA12: { s: 'Maths', lv: 'AS', n: 'P2: Pure Mathematics 2', raw: 75, ums: 100, min: 90 },
    WST01: { s: 'Maths', lv: 'AS', n: 'S1: Statistics 1', raw: 75, ums: 100, min: 90 },
    WME01: { s: 'Maths', lv: 'AS', n: 'M1: Mechanics 1', raw: 75, ums: 100, min: 90 }
  };
  // The AS curriculum: each unit’s topics in our own words (the AS topics page shows the same list from study.js;
  // tools/test_engine.mjs keeps the two equal). Topic i of a unit is key 'UNIT:i' in RATED below.
  var CURRICULUM = {
    WPH11: ["Motion: suvat, displacement–time and velocity–time graphs", "Projectiles", "Forces, free-body diagrams and Newton's laws", "Moments and centre of gravity", "Momentum and its conservation (one dimension)", "Work, energy, power and efficiency", "Fluids: density, upthrust, viscosity, Stokes' law, terminal velocity", "Materials: Hooke's law, stress, strain, Young modulus"],
    WPH12: ["Progressive waves: speed, frequency, phase, path difference", "Superposition and standing waves", "Refraction and total internal reflection", "Diffraction, interference and diffraction gratings", "Polarisation", "Photoelectric effect and the photon model", "Energy levels, line spectra and electron diffraction", "Current, charge and drift velocity", "Resistance, resistivity and I–V graphs", "Series and parallel circuits; potential dividers", "EMF and internal resistance"],
    WPH13: ["Planning an experiment and controlling variables", "Choosing instruments and measuring well", "Uncertainties and percentage uncertainty", "Graphs: plotting, gradients, linearising equations", "Core practicals from Units 1 and 2"],
    WMA11: ["Indices and surds", "Quadratic functions and the discriminant", "Equations and inequalities", "Sketching curves", "Transformations of graphs", "Straight-line graphs", "Trigonometry: sine rule, cosine rule, area", "Radian measure: arcs and sectors", "Differentiation", "Integration"],
    WMA12: ["Algebraic division, factor theorem and proof", "Coordinate geometry of circles", "Exponentials and logarithms", "Binomial expansion", "Sequences and series (arithmetic and geometric)", "Trigonometric identities and equations", "Differentiation: stationary points", "Integration: definite integrals, areas, trapezium rule"],
    WME01: ["Modelling assumptions", "Vectors in mechanics", "Constant acceleration and travel graphs", "Vertical motion under gravity", "Newton's laws, connected particles and pulleys", "Friction", "Momentum and impulse", "Statics of a particle", "Moments"],
    WST01: ["Modelling with statistics", "Measures of location and spread", "Box plots, histograms and outliers", "Probability", "Correlation and regression", "Discrete random variables", "The normal distribution"],
    WCH11: ["Moles, concentration, yield and atom economy", "Ideal gas equation (pV = nRT) and unit conversions", "Atomic structure, isotopes and mass spectra", "Electronic configuration and ionisation energies", "Periodicity", "Ionic bonding", "Covalent and metallic bonding; shapes of molecules", "Organic naming and isomerism", "Alkanes and fuels", "Alkenes and addition polymers"],
    WCH12: ["Enthalpy changes, Hess's law and bond enthalpies", "Intermolecular forces", "Redox and oxidation numbers", "Group 2 chemistry", "Group 7 (halogen) chemistry", "Kinetics: collision theory and Maxwell–Boltzmann", "Equilibrium and Le Chatelier", "Halogenoalkanes", "Alcohols", "Mass spectrometry and infrared spectroscopy"],
    WCH13: ["Practical techniques and safety", "Titrations and their calculations", "Tests for ions and functional groups", "Uncertainties and evaluating a method", "Core practicals from Units 1 and 2"]
  };
  // Specification point -> ideas, per unit (point numbers as Pearson numbers them).
  var POINTS = {
    WPH11: {
      '1': 'p.suvat', '2': 'p.mgraph', '3': 'p.mgraph', '4': 'p.sv', '5': 'p.resolve', '6': 'p.resultant', '7': 'p.proj',
      '8': 'p.fbd', '9': 'p.n2', '10': 'p.weight', '11': 'p.cpg', '12': 'p.n3', '13': 'p.mom', '14': 'p.mom',
      '15': 'p.moment', '16': 'p.equil', '17': 'p.work', '18': 'p.energy', '19': 'p.energy', '20': 'p.encons',
      '21': 'p.power', '22': 'p.eff', '23': 'p.density', '24': 'p.upthrust', '25': 'p.stokes p.terminal', '26': 'p.cpvisc',
      '27': 'p.hooke', '28': 'p.stress', '29': 'p.fxgraph', '30': 'p.ssgraph', '31': 'p.cpyoung', '32': 'p.elastic'
    },
    WCH11: {
      '1.1': 'c.terms', '1.2': 'c.mole', '1.3': 'c.eqn', '1.4': 'c.mr', '1.5': 'c.conc', '1.6': 'c.empf', '1.7': 'c.rmass',
      '1.8': 'c.gasvol', '1.9': 'c.yield', '1.10': 'c.formexp', '1.11': 'c.cpmv', '1.12': 'c.obs',
      '2.1': 'c.atom', '2.2': 'c.atom', '2.3': 'c.atom', '2.4': 'c.atom', '2.5': 'c.iso', '2.6': 'c.ms', '2.7': 'c.ms',
      '2.8': 'c.iedef', '2.9': 'c.orb', '2.10': 'c.iefac', '2.11': 'c.ieev', '2.12': 'c.orb', '2.13': 'c.orb',
      '2.14': 'c.config', '2.15': 'c.config', '2.16': 'c.config', '2.17': 'c.ieev', '2.18': 'c.period',
      '3.1': 'c.ionic', '3.2': 'c.ionform', '3.3': 'c.ionform', '3.4': 'c.ionic', '3.5': 'c.ionic', '3.6': 'c.ionsize',
      '3.7': 'c.ionsize', '3.8': 'c.polar', '3.9': 'c.polar', '3.10': 'c.cov', '3.11': 'c.cov', '3.12': 'c.covgiant',
      '3.13': 'c.eneg', '3.14': 'c.eneg', '3.15': 'c.molpolar', '3.16': 'c.shape', '3.17': 'c.shape', '3.18': 'c.shape',
      '3.19': 'c.shape', '3.20': 'c.metal', '3.21': 'c.metal', '3.22': 'c.metal',
      '4.1': 'c.hazard', '4.2': 'c.hazard', '4.3': 'c.hazard', '4.4': 'c.homol', '4.5': 'c.name', '4.6': 'c.rtypes',
      '4.7': 'c.fission', '4.8': 'c.fission', '4.9': 'c.alkane', '4.10': 'c.isomer', '4.11': 'c.isomer', '4.12': 'c.crude',
      '4.13': 'c.pollut', '4.14': 'c.pollut', '4.15': 'c.altfuel', '4.16': 'c.altfuel', '4.17': 'c.combust c.frs', '4.18': 'c.frs',
      '5.1': 'c.alkene', '5.2': 'c.geoiso', '5.3': 'c.geoiso', '5.4': 'c.alkrxn', '5.5': 'c.alkrxn', '5.6': 'c.eladd',
      '5.7': 'c.poly', '5.8': 'c.polydisp'
    },
    WCH12: { '7.1': 'c.imf', '7.2': 'c.imf', '7.3': 'c.imf', '7.4': 'c.imf', '7.5': 'c.imf', '7.6': 'c.imf' },
    WST01: {
      '1.1': 's.model', '2.1': 's.hist s.stem s.box', '2.2': 's.loc s.code', '2.3': 's.spread', '2.4': 's.skew',
      '3.1': 's.prob', '3.2': 's.prob s.cond s.indep', '3.3': 's.indep', '3.4': 's.venn',
      '4.1': 's.sxy s.reg', '4.2': 's.regint', '4.3': 's.pmcc s.sxy',
      '5.1': 's.drv', '5.2': 's.drv', '5.3': 's.ex', '5.4': 's.unif', '6.1': 's.norm s.ninv s.npar'
    },
    WMA11: {
      '1.1': 'm.ind', '1.2': 'm.surd', '1.3': 'm.qgraph', '1.4': 'm.disc', '1.5': 'm.csq m.quad', '1.6': 'm.simul',
      '1.7': 'm.ineq', '1.8': 'm.ineq', '1.9': 'm.ineq', '1.10': 'm.poly', '1.11': 'm.sketch', '1.12': 'm.trans',
      '2.1': 'm.line', '2.2': 'm.perp', '3.1': 'm.sinecos', '3.2': 'm.rad', '3.3': 'm.trigg',
      '4.1': 'm.dmean', '4.2': 'm.diff', '4.3': 'm.tang', '5.1': 'm.int', '5.2': 'm.int'
    }
  };
  // Units whose points are not mapped to ideas yet (WCH12 has only its intermolecular forces points).
  var UNMAPPED = ['WPH12', 'WPH13', 'WCH12', 'WCH13', 'WMA12', 'WME01'];
  // The question log's topics (site/data/questions.js) -> ideas: used for a marked question that is not in the
  // paper index yet, so every marked question counts at once, if less precisely.
  var TOPICS = {
    kin: 'p.suvat p.mgraph', vec: 'p.sv p.resolve p.resultant', force: 'p.fbd p.n2 p.weight p.n3', proj: 'p.proj',
    energy: 'p.work p.energy p.encons p.power p.eff', fluid: 'p.density p.upthrust p.stokes p.terminal', mom: 'p.mom',
    mat: 'p.hooke p.stress p.fxgraph p.ssgraph p.elastic', mo: 'p.moment p.equil',
    moles: 'c.mole c.rmass c.conc c.empf c.yield c.eqn', gas: 'c.gasvol', atom: 'c.atom c.iso c.ms',
    orb: 'c.iedef c.orb c.iefac c.ieev c.config', trend: 'c.period c.ionsize c.ieev', ionic: 'c.ionform c.ionic c.ionsize c.polar',
    bond: 'c.cov c.covgiant c.eneg c.metal', shape: 'c.shape c.molpolar', imf: 'c.imf', iso: 'c.homol c.name c.isomer c.geoiso',
    fuel: 'c.alkane c.combust c.crude c.pollut c.altfuel', frs: 'c.frs c.fission', add: 'c.alkene c.alkrxn c.eladd',
    poly: 'c.poly c.polydisp', prac: 'c.formexp c.cpmv c.obs c.hazard',
    s1spread: 's.loc s.spread s.code', s1plots: 's.hist s.stem s.box s.skew', s1prob: 's.prob s.venn s.cond s.indep',
    s1corr: 's.sxy s.reg s.regint s.pmcc', s1drv: 's.drv s.ex s.unif', s1norm: 's.norm s.ninv s.npar'
  };
  // Curriculum topics (keys like 'WPH11:0', in the order of CURRICULUM) -> ideas: how each topic is scored on the
  // Topic mastery page, and how the AS topics page's ratings are set against the answers. Units not mapped yet have none.
  var RATED = {
    'WPH11:0': 'p.suvat p.mgraph p.cpg', 'WPH11:1': 'p.proj', 'WPH11:2': 'p.fbd p.n2 p.weight p.n3 p.sv p.resolve p.resultant',
    'WPH11:3': 'p.moment p.equil', 'WPH11:4': 'p.mom', 'WPH11:5': 'p.work p.energy p.encons p.power p.eff',
    'WPH11:6': 'p.density p.upthrust p.stokes p.terminal p.cpvisc', 'WPH11:7': 'p.hooke p.stress p.fxgraph p.ssgraph p.elastic p.cpyoung',
    'WCH11:0': 'c.terms c.mole c.mr c.conc c.empf c.rmass c.yield c.eqn c.formexp c.obs', 'WCH11:1': 'c.gasvol c.cpmv', 'WCH11:2': 'c.atom c.iso c.ms',
    'WCH11:3': 'c.iedef c.orb c.iefac c.ieev c.config', 'WCH11:4': 'c.period', 'WCH11:5': 'c.ionform c.ionic c.ionsize c.polar',
    'WCH11:6': 'c.cov c.covgiant c.eneg c.molpolar c.shape c.metal', 'WCH11:7': 'c.homol c.name c.isomer c.geoiso c.rtypes c.hazard',
    'WCH11:8': 'c.alkane c.combust c.crude c.pollut c.altfuel c.frs c.fission', 'WCH11:9': 'c.alkene c.alkrxn c.eladd c.poly c.polydisp',
    'WST01:0': 's.model', 'WST01:1': 's.loc s.spread s.code', 'WST01:2': 's.hist s.stem s.box s.skew', 'WST01:3': 's.prob s.venn s.cond s.indep',
    'WST01:4': 's.sxy s.reg s.regint s.pmcc', 'WST01:5': 's.drv s.ex s.unif', 'WST01:6': 's.norm s.ninv s.npar',
    'WMA11:0': 'm.ind m.surd', 'WMA11:1': 'm.qgraph m.disc m.csq m.quad', 'WMA11:2': 'm.simul m.ineq', 'WMA11:3': 'm.poly m.sketch',
    'WMA11:4': 'm.trans', 'WMA11:5': 'm.line m.perp', 'WMA11:6': 'm.sinecos m.trigg', 'WMA11:7': 'm.rad', 'WMA11:8': 'm.dmean m.diff m.tang',
    'WMA11:9': 'm.int', 'WCH12:1': 'c.imf'
  };
  var split = function (o) { var out = {}; Object.keys(o).forEach(function (k) { out[k] = o[k].split(' '); }); return out; };
  var points = {}; Object.keys(POINTS).forEach(function (u) { points[u] = split(POINTS[u]); });
  B['pearson-ial'] = {
    id: 'pearson-ial', name: 'Pearson Edexcel International A level', units: UNITS, points: points, unmapped: UNMAPPED, curriculum: CURRICULUM,
    topics: split(TOPICS), rated: split(RATED), papers: (B['pearson-ial'] && B['pearson-ial'].papers) || {}
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
