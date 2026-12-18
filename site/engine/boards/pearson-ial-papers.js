/* Study engine: the paper index for Pearson Edexcel International A level. For each paper (by Pearson's paper
   reference, as stored in papers.paper_ref) and each question part (as stored in question_results.question): what
   the part tests. No question text is kept, only tags, so it can be shared by every family whose child sits the paper.
   Each entry: "type[:command] main ideas / ideas it also needs", ideas from engine/ideas.js.
   Types: mc multiple choice; calc a calculation; exp a written explanation; rec a short fact or definition;
   ext a six-mark explanation; graph reading or drawing a graph; draw a diagram; prac a practical method; eqn an
   equation, mechanism, structure or formula to write or draw.
   When a paper is marked, add its parts here (tools/test_engine.mjs checks every tag). A marked part that is not
   here counts through its question-log topic until it is. */
(function (G) {
  var B = (G.SC_BOARDS = G.SC_BOARDS || {});
  var b = (B['pearson-ial'] = B['pearson-ial'] || {});
  b.papers = {
    // Physics Unit 1, June 2021
    P66393A: { unit: 'WPH11', series: '2021-06', q: {
      'Q1': 'mc p.sv', 'Q2': 'mc p.density / p.weight', 'Q3': 'mc p.n2 / p.fbd', 'Q4': 'mc p.eff / p.power', 'Q5': 'mc p.stress',
      'Q6': 'mc p.power / p.work', 'Q7': 'mc p.sv / p.encons', 'Q8': 'mc p.mgraph / p.terminal', 'Q9': 'mc p.ssgraph', 'Q10': 'mc p.resultant',
      'Q11(a)': 'calc:show p.mom', 'Q11(b)': 'calc:calculate p.mom', 'Q11(c)': 'calc:calculate p.energy / p.mom',
      'Q12(a)': 'calc:show p.encons / p.energy', 'Q12(b)': 'calc:determine p.suvat / b.pyth',
      'Q13(a)': 'calc:calculate p.upthrust / p.density', 'Q13(b)(i)': 'exp:explain p.upthrust / p.n2', 'Q13(b)(ii)': 'calc:determine p.upthrust / p.density',
      'Q14(a)': 'calc:deduce p.proj / m.quad', 'Q14(b)': 'calc:calculate p.encons / p.work',
      'Q15': 'ext:explain p.n2 / p.n3 p.fbd',
      'Q16(a)': 'calc:calculate p.equil / p.moment', 'Q16(b)': 'calc:calculate p.n2 / p.weight', 'Q16(c)': 'exp:explain p.power / p.n2',
      'Q17(a)': 'exp:explain p.hooke / p.stress', 'Q17(b)(i)': 'calc:show p.stress / p.hooke', 'Q17(b)(ii)': 'calc:determine p.hooke / p.fbd',
      'Q17(b)(iii)': 'calc:calculate p.elastic', 'Q17(c)': 'calc:assess p.eff / p.work p.elastic',
      'Q18(a)': 'rec:explain p.terminal', 'Q18(b)': 'calc:show p.terminal / p.upthrust p.density b.geom', 'Q18(c)(i)': 'graph:deduce p.stokes / b.grad',
      'Q18(c)(ii)': 'graph:determine p.cpvisc / b.grad', 'Q18(c)(iii)': 'calc:determine p.cpvisc / p.stokes'
    } },
    // Physics Unit 1, June 2022
    P70968A: { unit: 'WPH11', series: '2022-06', q: {
      'Q1': 'mc p.power', 'Q2': 'mc p.terminal / p.upthrust p.stokes', 'Q3': 'mc p.sv', 'Q4': 'mc p.ssgraph / p.stress', 'Q5': 'mc p.cpg',
      'Q6': 'mc p.n2 / p.mgraph', 'Q7': 'mc p.elastic / p.hooke', 'Q8': 'mc p.mgraph', 'Q9': 'mc p.work', 'Q10': 'mc p.hooke',
      'Q11(a)': 'exp:give p.n3', 'Q11(b)': 'draw:complete p.fbd / p.n3', 'Q12(a)': 'rec:state p.fxgraph',
      'Q12(b)(i)': 'calc:calculate p.stress', 'Q12(b)(ii)': 'calc:calculate p.stress',
      'Q13(a)': 'draw:add p.equil / p.fbd', 'Q13(b)': 'calc:deduce p.equil / p.moment p.weight',
      'Q14(a)': 'calc:calculate p.eff / p.energy', 'Q14(b)(i)': 'rec:state p.terminal', 'Q14(b)(ii)': 'exp:explain p.eff / p.work',
      'Q15': 'ext:explain p.upthrust / p.density',
      'Q16(a)': 'draw:determine p.resultant / p.equil', 'Q16(b)': 'prac:describe p.resultant / p.equil p.resolve',
      'Q17(a)(i)': 'calc:show p.mom', 'Q17(a)(ii)': 'rec:state p.mom', 'Q17(a)(iii)': 'calc:calculate p.mom / p.n2', 'Q17(b)': 'exp:explain p.n3 / p.n2',
      'Q18(a)': 'calc:show p.resolve', 'Q18(b)': 'calc:show p.proj / m.quad', 'Q18(c)': 'calc:deduce p.proj / p.resolve',
      'Q19(a)': 'rec:state p.cpvisc', 'Q19(b)(i)': 'calc:show p.density / p.weight b.geom', 'Q19(b)(ii)': 'calc:deduce p.terminal / p.stokes p.upthrust',
      'Q19(b)(iii)': 'rec:state p.stokes', 'Q19(c)': 'exp:explain p.stokes / p.terminal p.cpvisc'
    } },
    // Physics Unit 1, October 2024
    P78391RA: { unit: 'WPH11', series: '2024-10', q: {
      'Q1': 'mc p.power', 'Q2': 'mc p.sv', 'Q3': 'mc p.mgraph', 'Q4': 'mc p.n3', 'Q5': 'mc p.n2 / p.resolve', 'Q6': 'mc p.eff / p.power',
      'Q7': 'mc p.fxgraph', 'Q8': 'mc p.mom', 'Q9': 'mc p.resolve', 'Q10': 'mc p.equil / p.moment',
      'Q11': 'draw:determine p.resultant', 'Q12': 'calc:calculate p.hooke', 'Q13(a)': 'calc:calculate p.moment / b.trig', 'Q13(b)': 'exp:explain p.moment / b.trig',
      'Q14(a)': 'prac:explain p.cpg', 'Q14(b)(i)': 'exp:explain p.cpg / p.suvat', 'Q14(b)(ii)': 'graph:determine p.cpg / b.grad',
      'Q15(a)': 'exp:explain p.n3 / p.n2', 'Q15(b)(i)': 'calc:show p.energy', 'Q15(b)(ii)': 'calc:calculate p.proj / p.resultant p.suvat',
      'Q16(a)': 'draw:complete p.fbd / p.upthrust', 'Q16(b)(i)': 'exp:explain p.upthrust / p.density', 'Q16(b)(ii)': 'calc:calculate p.upthrust / p.density b.geom',
      'Q17(a)': 'ext:explain p.n2 / p.hooke p.fbd', 'Q17(b)': 'calc:deduce p.encons / p.elastic p.energy',
      'Q18(a)': 'calc:calculate p.stress / b.geom', 'Q18(b)': 'calc:calculate p.stress', 'Q18(c)(i)': 'graph:add p.ssgraph / p.stress',
      'Q18(c)(ii)': 'exp:compare p.elastic / p.ssgraph',
      'Q19(a)(i)': 'rec:state p.stokes', 'Q19(a)(ii)': 'calc:deduce p.terminal / p.stokes b.geom',
      'Q19(b)(i)': 'graph:explain p.mgraph', 'Q19(b)(ii)': 'graph:determine p.mgraph / b.grad'
    } },
    // Physics Unit 1, January 2025
    P78474A: { unit: 'WPH11', series: '2025-01', q: {
      'Q1': 'mc p.stress', 'Q2': 'mc p.terminal / p.n2', 'Q3': 'mc p.sv', 'Q4': 'mc p.fxgraph', 'Q5': 'mc p.mgraph',
      'Q6': 'mc p.hooke / b.ratio', 'Q7': 'mc p.cpg / p.suvat', 'Q8': 'mc p.mgraph / b.grad', 'Q9': 'mc p.n2 / p.fbd p.upthrust',
      'Q10': 'mc p.equil / p.resolve',
      'Q11': 'calc:calculate p.n2', 'Q12': 'calc:calculate p.suvat / p.resolve',
      'Q13(a)': 'calc:calculate p.work / p.energy', 'Q13(b)': 'exp:explain p.n2 / p.weight',
      'Q14(a)': 'rec:state p.n3', 'Q14(b)': 'calc:deduce p.mom',
      'Q15(a)': 'calc:show p.energy / p.density p.power b.trig', 'Q15(b)': 'calc:calculate p.eff / p.power',
      'Q16(a)': 'rec:state p.equil', 'Q16(b)': 'calc:deduce p.moment / p.equil',
      'Q17(a)': 'calc:calculate p.stress', 'Q17(b)(i)': 'graph:determine p.stress / p.ssgraph b.geom', 'Q17(b)(ii)': 'exp:explain p.elastic / p.ssgraph',
      'Q18(a)': 'draw:determine p.resultant', 'Q18(b)': 'ext:explain p.upthrust / p.n2 p.fbd',
      'Q19(a)(i)': 'calc:show p.proj / p.resolve', 'Q19(a)(ii)': 'calc:determine p.proj / p.suvat p.resolve', 'Q19(b)': 'exp:explain p.proj / p.resolve',
      'Q20(a)': 'exp:explain p.terminal / p.n2', 'Q20(b)(i)': 'calc:calculate p.stokes / p.suvat', 'Q20(b)(ii)': 'exp:explain p.terminal / p.stokes p.upthrust'
    } },
    // Physics Unit 1, June 2025
    P78753A: { unit: 'WPH11', series: '2025-06', q: {
      'Q1': 'mc p.upthrust', 'Q2': 'mc p.equil', 'Q3': 'mc p.proj', 'Q4': 'mc p.n3', 'Q5': 'mc p.resolve / p.equil', 'Q6': 'mc p.mgraph',
      'Q7': 'mc p.resultant', 'Q8': 'mc p.n2 / p.resolve', 'Q9': 'mc p.power / p.work', 'Q10': 'mc p.mom',
      'Q11': 'calc:calculate p.n2 / p.weight', 'Q12(a)': 'exp:explain p.sv', 'Q12(b)': 'graph:calculate p.mgraph',
      'Q13': 'calc:calculate p.proj / p.suvat m.quad', 'Q14': 'calc:calculate p.encons / p.work p.energy',
      'Q15(a)': 'graph:calculate p.hooke / p.fxgraph', 'Q15(b)': 'rec:state p.fxgraph',
      'Q16(a)': 'prac:state p.cpvisc', 'Q16(b)': 'calc:calculate p.stokes / p.cpvisc', 'Q16(c)': 'exp:explain p.cpvisc / p.terminal',
      'Q17(a)': 'graph:calculate p.hooke / p.fxgraph p.elastic', 'Q17(b)': 'calc:calculate p.stress / b.geom',
      'Q18(a)': 'calc:calculate p.density / b.geom', 'Q18(b)': 'calc:calculate p.n2 / p.resolve', 'Q18(c)': 'ext:explain p.mom / p.encons',
      'Q19(a)': 'rec:state p.equil', 'Q19(b)(i)': 'calc:calculate p.equil / p.moment b.trig', 'Q19(b)(ii)': 'exp:explain p.moment / p.equil',
      'Q20(a)': 'calc:deduce p.suvat / p.terminal', 'Q20(b)': 'graph:explain p.mgraph / p.terminal', 'Q20(c)': 'exp:explain p.encons / p.terminal',
      'Q20(d)': 'exp:explain p.terminal / p.n2'
    } },
    // Chemistry Unit 1, January 2024
    P73455A: { unit: 'WCH11', series: '2024-01', q: {
      'Q1(a)': 'mc c.ieev / c.config', 'Q1(b)': 'mc c.config / c.ieev', 'Q1(c)': 'mc c.ieev', 'Q1(d)': 'mc c.period / c.iefac',
      'Q2': 'mc c.rmass / c.mole', 'Q3': 'mc c.atom / c.iso', 'Q4': 'mc c.ms', 'Q5': 'mc c.molpolar / c.shape', 'Q6': 'mc c.conc',
      'Q7': 'mc c.rmass / c.gasvol', 'Q8': 'mc c.empf', 'Q9': 'mc c.covgiant / c.metal c.ionic', 'Q10': 'mc c.conc / c.rmass', 'Q11': 'mc c.polar',
      'Q12': 'mc c.yield', 'Q13': 'mc c.name / c.homol', 'Q14': 'mc c.isomer', 'Q15': 'mc c.poly', 'Q16': 'mc c.crude / c.eqn',
      'Q17': 'mc c.pollut / c.combust',
      'Q18(a)': 'exp:deduce c.geoiso / c.isomer c.name', 'Q18(b)': 'exp:describe c.alkene', 'Q18(c)': 'exp:give c.geoiso',
      'Q19(a)': 'draw:draw c.ms', 'Q19(b)(i),(iii)': 'eqn:write c.frs', 'Q19(b)(ii)': 'rec:state c.fission', 'Q19(c)': 'eqn:draw c.eladd',
      'Q20(a)(i)\u2013(ii)': 'calc:calculate c.ms / c.atom', 'Q20(a)(iii)': 'exp:justify c.ms', 'Q20(b)\u2013(c)': 'exp:describe c.metal / c.eqn',
      'Q20(d)\u2013(e)': 'prac:describe c.obs / c.yield c.formexp', 'Q21(a)\u2013(c)': 'calc:calculate c.empf / c.cov c.shape c.imf',
      'Q22(a)\u2013(b)': 'calc:calculate c.gasvol / c.mr'
    } },
    // Chemistry Unit 1, January 2025
    P78455A: { unit: 'WCH11', series: '2025-01', q: {
      'Q1': 'mc c.mole', 'Q2': 'mc c.conc', 'Q3': 'mc c.mole / c.mr', 'Q4': 'mc c.empf / c.mr', 'Q5': 'mc c.conc', 'Q6': 'mc c.conc',
      'Q7': 'mc c.empf', 'Q8': 'mc c.yield', 'Q9': 'mc c.ieev', 'Q10': 'mc c.period / c.imf', 'Q11': 'mc c.ionsize / c.period', 'Q12': 'mc c.polar',
      'Q13': 'mc c.molpolar / c.shape', 'Q14': 'mc c.hazard', 'Q15': 'mc c.name', 'Q16': 'mc c.crude', 'Q17': 'mc c.alkrxn / c.eladd',
      'Q18': 'mc c.name / c.alkene', 'Q19': 'mc c.alkene', 'Q20': 'mc c.geoiso',
      'Q21(a)(i),(b)(i)': 'eqn:draw c.poly / c.name', 'Q21(a)(ii)\u2013(iii)': 'exp:explain c.geoiso / c.homol', 'Q21(b)(ii)': 'rec:give c.poly',
      'Q22(a)': 'rec:explain c.orb', 'Q22(b)\u2013(c)': 'exp:explain c.orb / c.config',
      'Q23(a)': 'calc:calculate c.ms', 'Q23(b)': 'exp:compare c.atom / c.iso',
      'Q24(a)(i)\u2013(iii),(c)': 'calc:calculate c.gasvol / c.empf c.isomer', 'Q24(a)(iv),(b)': 'calc:deduce c.empf / c.alkrxn',
      'Q25(a)(i)\u2013(iii),(b)(i)': 'eqn:state c.frs / c.molpolar', 'Q25(a)(iv),(b)(ii)': 'exp:describe c.frs / c.eladd',
      'Q26(a)\u2013(c)': 'eqn:draw c.cov', 'Q26(d)\u2013(f)': 'exp:explain c.shape / c.cov'
    } },
    // Chemistry Unit 1 paper used by the school for a classroom test (December 2026)
    P75781A: { unit: 'WCH11', series: null, q: {
      'Q1': 'mc c.mole', 'Q2(a)': 'mc c.conc', 'Q2(b)': 'mc c.conc', 'Q3': 'mc c.empf', 'Q4': 'mc c.yield / c.rmass',
      'Q5(a)': 'mc c.config', 'Q5(b)': 'mc c.config', 'Q6': 'mc c.ieev', 'Q7': 'mc c.period', 'Q8(a)': 'mc c.ionsize', 'Q8(b)': 'mc c.ionsize',
      'Q9(a)': 'mc c.shape', 'Q9(b)': 'mc c.shape', 'Q9(c)': 'mc c.shape', 'Q10': 'mc c.isomer', 'Q11': 'mc c.frs',
      'Q12(a)': 'mc c.alkene', 'Q12(b)': 'mc c.gasvol / c.rmass', 'Q13': 'mc c.poly / c.name', 'Q14': 'mc c.conc',
      'Q15(a)': 'exp:explain c.iso / c.ms', 'Q15(b)(i)': 'rec:define c.mr', 'Q15(b)(ii)': 'calc:calculate c.ms', 'Q15(b)(iii)': 'exp:deduce c.ms',
      'Q15(c)(i)': 'exp:explain c.ieev / c.iefac', 'Q15(c)(ii)': 'exp:predict c.ieev / c.orb', 'Q15(d)': 'exp:compare c.config',
      'Q16(a)(i)': 'eqn:draw c.cov', 'Q16(a)(ii)': 'exp:explain c.shape', 'Q16(b)': 'exp:explain c.ionsize / c.ionic', 'Q16(c)': 'eqn:draw c.cov',
      'Q16(d)': 'exp:describe c.metal', 'Q16(e)(i)': 'rec:give c.geoiso / c.name', 'Q16(e)(ii)': 'exp:comment c.molpolar / c.shape',
      'Q17(a)': 'calc:calculate c.yield', 'Q17(b)': 'calc:deduce c.rmass / c.mr', 'Q17(c)': 'calc:calculate c.gasvol',
      'Q18(a)': 'rec:state c.alkane', 'Q18(b)(i)': 'eqn:write c.combust / c.eqn', 'Q18(b)(ii)': 'rec:give c.altfuel',
      'Q18(c)(i)': 'graph:plot c.alkrxn / b.grad', 'Q18(c)(ii)': 'calc:calculate c.formexp', 'Q18(c)(iii)': 'graph:determine c.alkrxn / b.grad',
      'Q18(d)': 'eqn:draw c.eladd', 'Q18(e)': 'exp:explain c.eladd'
    } },
    // Statistics S1, June 2022
    P71200A: { unit: 'WST01', series: '2022-06', q: {
      'Q1(a)': 'calc:find s.stem / s.spread', 'Q1(b)': 'calc:identify s.skew', 'Q1(c)': 'graph:draw s.box', 'Q1(d)': 'calc:calculate s.skew',
      'Q1(e)': 'exp:explain s.loc',
      'Q2(a)': 'calc:calculate s.pmcc / s.sxy', 'Q2(b)': 'exp:interpret s.pmcc', 'Q2(c)': 'calc:find s.reg / s.sxy', 'Q2(d)': 'exp:interpret s.regint',
      'Q2(e)(i)': 'calc:estimate s.regint', 'Q2(e)(ii)': 'exp:comment s.regint', 'Q2(f)': 'calc:find s.regint / s.reg',
      'Q3(a)': 'calc:find s.hist', 'Q3(b)': 'calc:estimate s.spread / s.loc', 'Q3(c)': 'calc:show s.spread', 'Q3(d)': 'calc:find s.prob / s.indep',
      'Q3(e)(i)': 'calc:find s.code', 'Q3(e)(ii)': 'calc:find s.code / s.spread',
      'Q4(a)': 'calc:show s.indep / s.prob', 'Q4(b)': 'calc:find s.cond', 'Q4(c)': 'draw:draw s.venn / s.indep',
      'Q5(a)': 'calc:show s.ex', 'Q5(b)': 'calc:find s.ex', 'Q5(c)': 'calc:write s.drv', 'Q5(d)': 'calc:find s.ex / s.drv',
      'Q5(e)': 'calc:find s.prob / s.indep', 'Q5(f)': 'calc:find s.prob / s.indep',
      'Q6(a)': 'calc:find s.norm', 'Q6(b)': 'calc:find s.norm', 'Q6(c)': 'calc:find s.ninv / s.cond s.norm'
    } }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
