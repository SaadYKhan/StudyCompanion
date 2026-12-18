/* Study engine: where a student stands on each idea, and what that means, worked out from her answers. No AI.
   Pure functions: run(input) takes plain data (built by the page from what it already loads, or by a test) and the
   two layers (globalThis.SC_IDEAS, globalThis.SC_BOARDS) and returns the ideas with three measures each, and insights.

   Evidence. Every marked question part, practice question, multiple choice answer and flash card becomes evidence on
   the ideas it tests (the paper index, or the question-log topic for a part not indexed yet):
   - a part's lost marks are shared out over its kinds of mistake. A concept gap (or a blank early in the paper)
     counts fully against the idea; mark-scheme wording and an unfinished answer count half; a misread a quarter;
     arithmetic, units and counting slips not at all: they count against the matching skill instead (ideas.js
     mistakeSkill), so a slip never makes an idea look weak. A part marked "not tried yet" counts for nothing.
   - weights: a marked part 0.625 to 1 by its marks; a practice question 0.8 (0.4 when the same question comes
     back); multiple choice redone 0.3 (she has seen the answer); a flash card answer 0.15. Ideas a part also needs
     get 0.3 of its weight and half the blame. Evidence halves in weight every 90 days.
   A miss that has since been followed by successes on two later days counts half: she has moved on from it.
   Measures per idea, each a weighted share right with a light prior, (sum w*s + 0.5) / (sum w + 1):
   - Understands: multiple choice, short facts and definitions, flash cards.
   - Applies: every other marked part, and practice questions.
   - Retains: the same question (a marked part, a practice question made from it, its multiple choice) right a week
     or more after she first got it right, or not; and flash cards that held or lapsed.
   Less than 1 of weight says "not enough evidence" rather than a number.
   Insights are fixed rules over these (see insights()), each with the questions behind it, how much evidence it
   rests on, one thing to do, and how she will know it is fixed. */
(function (G) {
  var W = { mc: 0.3, card: 0.15, cardHeld: 0.3, fresh: 0.8, again: 0.4, sec: 0.3, enough: 1, half: 90 };
  var BLAME = { concept: 1, blank: 1, wording: 0.5, incomplete: 0.5, read: 0.25, units: 0, arith: 0, count: 0 };
  var KNOW_TYPES = { mc: 1, rec: 1 }, CALC_TYPES = { calc: 1, graph: 1 }, WRITTEN_TYPES = { exp: 1, ext: 1, rec: 1 };
  var LATE = 0.8;   // a part in the last fifth of its paper is "late"

  function dayNum(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : null; }
  function ageW(date, asOf) { var a = dayNum(asOf), d = dayNum(date); if (a == null || d == null) return 1; return Math.pow(0.5, Math.max(0, a - d) / W.half); }
  function uniq(a) { var s = {}, o = []; (a || []).forEach(function (x) { if (x && !s[x]) { s[x] = 1; o.push(x); } }); return o; }
  function marksW(x) { return 0.5 + 0.5 * Math.min(x || 1, 4) / 4; }
  function r1(v) { return Math.round(v * 10) / 10; }

  // "calc:show p.mom / p.energy" -> { type, cmd, prim, sec }
  function parseTag(s) {
    var m = /^\s*([a-z]+)(?::([a-z]+))?\s+([^/]*?)\s*(?:\/\s*(.*))?$/.exec(s || '');
    if (!m) return null;
    return { type: m[1], cmd: m[2] || '', prim: m[3].split(/\s+/).filter(Boolean), sec: (m[4] || '').split(/\s+/).filter(Boolean) };
  }
  // A part's type when it is not in the index: from its section and the first words of its prompt.
  function guessType(q) {
    var p = String(q.pr || '').trim();
    if (q.sec === 'A' || /^which\b/i.test(p)) return 'mc';
    if (/^(state|define|give|name|write down|identify)\b/i.test(p)) return 'rec';
    if (/^(explain|describe|suggest|compare|justify|comment|discuss|assess)\b/i.test(p)) return 'exp';
    if (/^(calculate|determine|show|find|deduce|estimate|use)\b/i.test(p)) return 'calc';
    return 'any';
  }
  // What a question part tests: from the paper index when it is there, else from its topic.
  function tagsFor(q, board, ideas) {
    var P = board.papers && q.ref && board.papers[q.ref], t = P && P.q && P.q[q.q] ? parseTag(P.q[q.q]) : null;
    if (t) {
      t.prim = t.prim.filter(function (i) { return ideas[i]; }); t.sec = t.sec.filter(function (i) { return ideas[i]; });
      if (t.prim.length) { t.indexed = true; return t; }
    }
    var prim = (board.topics[q.topic] || []).slice(), sec = [];
    (q.also || []).forEach(function (a) { (board.topics[a] || []).forEach(function (i) { if (prim.indexOf(i) < 0) sec.push(i); }); });
    return { type: guessType(q), cmd: '', prim: prim, sec: uniq(sec), indexed: false };
  }
  // The ideas a board's unit covers (its mapped points).
  function unitIdeas(board, unit) { var o = []; var pts = board.points[unit] || {}; Object.keys(pts).forEach(function (k) { o = o.concat(pts[k]); }); return uniq(o); }

  function run(input) {
    var IDS = G.SC_IDEAS, ideas = IDS.ideas, board = G.SC_BOARDS[input.board || 'pearson-ial'], asOf = input.asOf;
    var units = (input.units || []).map(function (u) { return typeof u === 'string' ? { unit: u } : u; });
    var st = {};   // per idea: events and tallies
    function S(id) { return st[id] || (st[id] = { know: [], apply: [], retain: [], lost: 0, lostBy: {}, refs: [], notyet: 0, parts: 0 }); }
    var ideaUnit = {}; Object.keys(board.points).forEach(function (u) { unitIdeas(board, u).forEach(function (i) { if (!ideaUnit[i]) ideaUnit[i] = u; }); });

    // ---- marked papers ----
    var parts = [], byRef = {}, papers = {}, skipped = [];
    (input.questions || []).forEach(function (q) {
      if (q.m == null || q.x == null || !(q.x > 0)) return;   // summaries without marks are not evidence
      if (dayNum(q.added) != null && dayNum(q.added) > dayNum(asOf)) return;
      var t = tagsFor(q, board, ideas);
      if (!t.prim.length) { skipped.push({ id: q.id, unit: q.unit }); return; }   // nothing known about what it tests yet: listed, not counted
      var tags = uniq(q.w).filter(function (x) { return BLAME[x] != null || x === 'notyet'; });
      var part = { q: q, t: t, tags: tags, frac: Math.max(0, Math.min(1, q.m / q.x)), late: q.n > 1 && q.pos / (q.n - 1) >= LATE };
      parts.push(part); byRef[q.id] = part;
      var pk = q.paper; if (!papers[pk]) papers[pk] = { key: pk, label: q.label, subj: q.subj, unit: q.unit, kind: q.kind, added: q.added, m: 0, x: 0, parts: 0 };
      papers[pk].m += q.m; papers[pk].x += q.x; papers[pk].parts++;
    });
    // papers per unit, to put lost marks "a paper"
    var perUnit = {}; Object.keys(papers).forEach(function (k) { var u = papers[k].unit || papers[k].subj; perUnit[u] = (perUnit[u] || 0) + 1; });
    var skillLost = {};   // subject -> skill -> marks lost
    var typeTot = {};     // subject -> group -> {m, x}
    var unfinished = {};  // subject -> { blankLate, blankEarly, incomplete }

    parts.forEach(function (p) {
      var q = p.q, t = p.t, w0 = marksW(q.x) * ageW(q.added, asOf), L = 1 - p.frac, kind = KNOW_TYPES[t.type] ? 'know' : 'apply';
      var nPapers = perUnit[q.unit || q.subj] || 1;
      if (p.tags.indexOf('notyet') >= 0) { t.prim.forEach(function (i) { S(i).notyet++; }); return; }
      var tags = p.tags.slice(); if (L > 0 && !tags.length) tags = ['concept'];
      var share = tags.length ? L / tags.length : 0, blame = 0;
      tags.forEach(function (g) {
        var b = BLAME[g]; if (g === 'blank' && p.late) b = 0.5;
        blame += share * b;
        var sk = IDS.mistakeSkill[g] || (g === 'blank' && p.late ? 'k.pace' : null);
        if (sk) { S(sk).apply.push({ w: w0, s: 0, d: q.added, ref: q.id }); (skillLost[q.subj] = skillLost[q.subj] || {})[sk] = ((skillLost[q.subj] || {})[sk] || 0) + share * q.x / nPapers; S(sk).refs.push(q.id); }
      });
      if (t.type === 'ext') S('k.ext').apply.push({ w: w0, s: p.frac, d: q.added, ref: q.id });
      // skills used without a slip
      var ok = function (g) { return tags.indexOf(g) < 0; };
      if (CALC_TYPES[t.type]) { if (ok('arith')) S('k.arith').apply.push({ w: 0.3 * w0, s: 1, d: q.added }); if (ok('units')) S('k.units').apply.push({ w: 0.3 * w0, s: 1, d: q.added }); }
      if (ok('read')) S('k.read').apply.push({ w: 0.2 * w0, s: 1, d: q.added });
      if (q.x >= 3 && t.type !== 'mc' && ok('incomplete') && ok('blank')) S('k.finish').apply.push({ w: 0.3 * w0, s: 1, d: q.added });
      if (WRITTEN_TYPES[t.type] && ok('wording')) S('k.word').apply.push({ w: 0.3 * w0, s: 1, d: q.added });
      // the ideas
      var s = Math.max(0, 1 - blame), lostHere = blame * q.x;
      t.prim.forEach(function (i) {
        var e = S(i); e[kind].push({ w: t.indexed ? w0 : w0 / t.prim.length, s: s, d: q.added, ref: q.id, src: 'paper' }); e.parts++;
        var l = lostHere / t.prim.length / nPapers; e.lost += l; tags.forEach(function (g) { e.lostBy[g] = (e.lostBy[g] || 0) + l / tags.length; });
        e.refs.push(q.id);
      });
      t.sec.forEach(function (i) { S(i)[kind].push({ w: W.sec * w0, s: s + (1 - s) / 2, d: q.added, ref: q.id, src: 'paper' }); });
      // type groups and unfinished answers, by subject
      var grp = CALC_TYPES[t.type] ? 'calc' : WRITTEN_TYPES[t.type] ? 'written' : t.type === 'mc' ? 'mc' : 'other';
      var T = (typeTot[q.subj] = typeTot[q.subj] || {}); T[grp] = T[grp] || { m: 0, x: 0, n: 0 }; T[grp].m += q.m; T[grp].x += q.x; T[grp].n++;
      if (t.type === 'ext') { T.ext = T.ext || { m: 0, x: 0, n: 0, refs: [] }; T.ext.m += q.m; T.ext.x += q.x; T.ext.n++; T.ext.refs.push(q.id); }
      if (grp === 'written' && q.m < q.x) { T.wrefs = T.wrefs || []; T.wrefs.push(q.id); }
      var U = (unfinished[q.subj] = unfinished[q.subj] || { late: 0, early: 0, inc: 0, refs: [], papers: {} });
      if (tags.indexOf('blank') >= 0) { U[p.late ? 'late' : 'early'] += share * q.x; U.refs.push(q.id); U.papers[q.paper] = 1; }
      if (tags.indexOf('incomplete') >= 0) { U.inc += share * q.x; U.refs.push(q.id); U.papers[q.paper] = 1; }
    });

    // ---- practice questions (her own tries) ----
    var pracList = [], mcqList = [], cardList = [];
    (input.practice || []).forEach(function (r) {
      var p = byRef[r.source]; if (!p || !(r.max > 0)) return;
      if (dayNum(r.date) != null && dayNum(r.date) > dayNum(asOf)) return;
      pracList.push({ prim: p.t.prim, marks: r.marks, max: r.max });
      var w0 = (r.fresh === false ? W.again : W.fresh) * marksW(r.max) * ageW(r.date, asOf), s = Math.max(0, Math.min(1, r.marks / r.max));
      p.t.prim.forEach(function (i) { S(i).apply.push({ w: p.t.indexed ? w0 : w0 / p.t.prim.length, s: s, d: r.date, ref: r.source, src: 'practice' }); });
      p.t.sec.forEach(function (i) { S(i).apply.push({ w: W.sec * w0, s: s + (1 - s) / 2, d: r.date, src: 'practice' }); });
    });
    // ---- multiple choice, redone (first answer each day) ----
    (input.mcq || []).forEach(function (a) {
      var p = byRef[a.qid]; if (!p) return;
      if (dayNum(a.date) != null && dayNum(a.date) > dayNum(asOf)) return;
      mcqList.push({ prim: p.t.prim, right: !!a.right });
      var w0 = W.mc * ageW(a.date, asOf);
      p.t.prim.forEach(function (i) { S(i).know.push({ w: w0, s: a.right ? 1 : 0, d: a.date, ref: a.qid, src: 'mcq' }); });
    });
    // ---- flash cards ----
    var cardIdeas = {};
    (input.cards || []).forEach(function (c) {
      if (!c.n || !c.sp || !c.sp.length || !board.points[c.u]) return;
      if (dayNum(c.last) != null && dayNum(c.last) > dayNum(asOf)) return;   // (a past day: cards answered since are not known as they were)
      var ids = []; c.sp.forEach(function (pt) { ids = ids.concat(board.points[c.u][pt] || []); }); ids = uniq(ids);
      if (!ids.length) return;
      var hist = String(c.h || '').split(''), w0 = ageW(c.last, asOf);
      cardList.push({ id: c.id, ideas: ids, known: (c.b || 0) >= 2 });
      ids.forEach(function (i) {
        (cardIdeas[i] = cardIdeas[i] || []).push(c.id);
        hist.forEach(function (ch) { S(i).know.push({ w: W.card * w0, s: ch === 'r' ? 1 : ch === 'p' ? 0.5 : 0, d: c.last, src: 'card' }); });
        if (c.b >= 3) S(i).retain.push({ w: W.cardHeld * w0, s: 1, d: c.last, src: 'card' });
        else if ((c.r || 0) >= 2 && hist[hist.length - 1] === 'w') S(i).retain.push({ w: W.cardHeld * w0, s: 0, d: c.last, src: 'card' });
      });
    });
    // ---- retention: the same question back a week or more after she first got it right ----
    Object.keys(st).forEach(function (i) {
      var bySrc = {};
      st[i].know.concat(st[i].apply).forEach(function (e) { if (e.d && e.ref && e.src !== 'card') (bySrc[e.ref] = bySrc[e.ref] || []).push(e); });
      Object.keys(bySrc).forEach(function (r) {
        var firstOk = null;
        bySrc[r].sort(function (a, b) { return dayNum(a.d) - dayNum(b.d); }).forEach(function (e) {
          if (firstOk != null && dayNum(e.d) - firstOk >= 7) st[i].retain.push({ w: e.w, s: e.s, d: e.d, ref: e.ref, src: e.src });
          if (e.s >= 0.75 && firstOk == null) firstOk = dayNum(e.d);
        });
      });
    });

    // ---- measures ----
    function measure(list) {
      var n = 0, sw = 0;
      list.forEach(function (e) {
        var w = e.w, d = dayNum(e.d), later = {};
        if (e.s < 0.75 && d != null) list.forEach(function (f) { var fd = dayNum(f.d); if (f.s >= 0.75 && fd != null && fd > d) later[fd] = 1; });
        if (Object.keys(later).length >= 2) w *= 0.5;
        n += w; sw += w * e.s;
      });
      var mean = (sw + 0.5) / (n + 1);
      return { n: r1(n), mean: Math.round(mean * 100) / 100, band: n < W.enough ? 'none' : mean >= 0.75 ? 'secure' : mean >= 0.5 ? 'shaky' : 'weak' };
    }
    var out = {};
    IDS.order.forEach(function (i) {
      var e = st[i] || S(i), I = ideas[i];
      var o = { id: i, n: I.n, s: I.s, a: I.a, k: I.k, pre: I.pre, unit: ideaUnit[i] || null, know: measure(e.know), apply: measure(e.apply), retain: measure(e.retain),
        lost: r1(e.lost), lostBy: e.lostBy, refs: uniq(e.refs), notyet: e.notyet, parts: e.parts, cards: cardIdeas[i] || [] };
      // the measure that speaks for the idea: applying it when there is enough, else understanding it
      o.main = o.apply.band !== 'none' ? o.apply : o.know;
      out[i] = o;
    });
    // ideas that build on each one (for root causes)
    var dependants = {};
    IDS.order.forEach(function (i) { ideas[i].pre.forEach(function (p) { (dependants[p] = dependants[p] || []).push(i); }); });

    var res = { asOf: asOf, ideas: out, dependants: dependants, papers: papers, parts: parts.length, indexed: parts.filter(function (p) { return p.t.indexed; }).length,
      unindexed: parts.filter(function (p) { return !p.t.indexed; }).map(function (p) { return p.q.id; }),
      skillLost: skillLost, typeTot: typeTot, unfinished: unfinished, perUnit: perUnit,
      partList: parts.map(function (p) { return { id: p.q.id, unit: p.q.unit, prim: p.t.prim, m: p.q.m, x: p.q.x, notyet: p.tags.indexOf('notyet') >= 0 }; }),
      pracList: pracList, mcqList: mcqList, cardList: cardList, skipped: skipped };
    res.coverage = coverage(units, board, out);
    res.insights = insights(res, input, board);
    res.check = input._noCheck ? [] : selfCheck(input);
    return res;
  }

  // Each unit she is entered for: how many of its ideas have enough evidence.
  function coverage(units, board, ideas) {
    return units.map(function (u) {
      var U = board.units[u.unit] || { n: u.unit, s: '' }, ids = unitIdeas(board, u.unit).filter(function (i) { return ideas[i]; });
      var known = ids.filter(function (i) { return ideas[i].main.band !== 'none'; }).length;
      return { unit: u.unit, name: U.n, s: U.s, exam: u.exam || null, optional: !!u.optional, mapped: board.unmapped.indexOf(u.unit) < 0 && ids.length > 0,
        ideas: ids.length, known: known };
    });
  }

  var WHY_TEXT = { concept: 'gaps in the idea', blank: 'questions left blank', wording: 'mark-scheme wording', incomplete: 'answers not finished', read: 'misreading the question',
    units: 'units and sizes', arith: 'arithmetic slips', count: 'counting multipliers' };
  var SKILL_ACT = {
    'k.arith': 'Redo each calculation a second way, or check it backwards, before moving on.',
    'k.units': 'Write the unit at every step, convert prefixes first, and ask whether the size is sensible.',
    'k.count': 'Before calculating, write down how many of each thing there are (atoms in a formula, ropes holding a pulley).',
    'k.read': 'Underline what is given and what is asked, and check the answer answers that.'
  };
  function strength(m, papers) { return papers >= 3 || m >= 12 ? 'strong' : papers >= 2 || m >= 6 ? 'some' : 'early'; }
  function nPapers(refs, input) { var s = {}; refs.forEach(function (r) { var q = qById(input, r); if (q) s[q.paper] = 1; }); return Object.keys(s).length; }
  function qById(input, id) { if (!input._qi) { input._qi = {}; (input.questions || []).forEach(function (q) { input._qi[q.id] = q; }); } return input._qi[id]; }
  // The questions behind an insight, worst first (most marks lost).
  function evidence(refs, input, max) {
    return uniq(refs).map(function (r) { return qById(input, r); }).filter(Boolean)
      .sort(function (a, b) { return (b.x - b.m) - (a.x - a.m); }).slice(0, max || 5)
      .map(function (q) { return { ref: q.id, label: q.label + ' ' + q.q, m: q.m, x: q.x }; });
  }
  function list(names) { return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]; }
  // lower-case the first letter, except a name (Newton's laws, Hooke's law, Stokes' law, Pythagoras, E-Z)
  function lc(s) { return /^(Newton|Hooke|Stokes|Pythagoras|Young|E\u2013Z|IUPAC)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function insights(R, input, board) {
    var out = [], I = R.ideas, ideas = G.SC_IDEAS.ideas;
    var taught = function (i) { return I[i].notyet === 0 || I[i].parts > 0; };

    // 1. Where the most marks go: ideas weak or shaky in exam questions, by marks lost a paper.
    var weak = Object.keys(I).filter(function (i) { var o = I[i]; return o.k === 'idea' && taught(i) && (o.apply.band === 'weak' || o.apply.band === 'shaky') && o.lost >= 0.5; })
      .sort(function (a, b) { return I[b].lost - I[a].lost; });
    var conf = function (i) { var n = nPapers(I[i].refs, input); return n >= 3 ? 1 : n === 2 ? 0.85 : 0.6; };
    var top = {}, focus = [];
    weak.slice().sort(function (a, b) { return I[b].lost * conf(b) - I[a].lost * conf(a); }).forEach(function (i) { var sj = I[i].s; top[sj] = (top[sj] || 0) + 1; if (top[sj] <= 2) focus.push(i); });
    focus.forEach(function (i) {
      var o = I[i], why = Object.keys(o.lostBy).sort(function (a, b) { return o.lostBy[b] - o.lostBy[a]; })[0], ev = evidence(o.refs, input, 4);
      var right = o.refs.map(function (r) { return qById(input, r); }).filter(function (q) { return q && q.m >= q.x; }).length;
      out.push({ k: 'focus', ideas: [i], s: o.s, t: o.n + ': about ' + Math.max(1, Math.round(o.lost)) + ' mark' + (Math.round(o.lost) === 1 ? '' : 's') + ' a paper',
        b: 'Fully right on ' + right + ' of ' + o.refs.length + ' exam question part' + (o.refs.length === 1 ? '' : 's') + ' that test it' + (why ? ', and most marks go on ' + WHY_TEXT[why] : '') + '.',
        str: strength(o.refs.length, nPapers(o.refs, input)), ev: ev, act: ev.length ? [{ a: 'prac', ref: ev[0].ref }, { a: 'topic', ref: ev[0].ref }] : [],
        fix: 'Fixed when two new exam-standard questions on it get full marks, on different days.' });
    });

    // 2. A root cause: an earlier idea that two or more weak ideas build on.
    var roots = [];
    Object.keys(R.dependants).forEach(function (p) {
      var deps = R.dependants[p].filter(function (d) { return weak.indexOf(d) >= 0; });
      if (deps.length < 2 || !I[p] || I[p].k === 'skill') return;
      var pm = I[p].main; if (pm.band === 'secure') return;
      var lost = deps.reduce(function (a, d) { return a + I[d].lost; }, 0);
      roots.push({ p: p, deps: deps, lost: lost, known: pm.band !== 'none' });
    });
    roots.sort(function (a, b) { return (b.known - a.known) || (b.lost - a.lost); }).slice(0, 2).forEach(function (r) {
      var p = I[r.p], names = r.deps.map(function (d) { return lc(I[d].n); });
      var refs = []; r.deps.forEach(function (d) { refs = refs.concat(I[d].refs); });
      out.push({ k: 'root', ideas: [r.p].concat(r.deps), s: p.s === 'Maths' && r.deps.some(function (d) { return I[d].s !== 'Maths'; }) ? I[r.deps[0]].s : p.s,
        t: (r.known ? 'Likely root cause: ' : 'Possible root cause: ') + lc(p.n),
        b: cap(list(names)) + (names.length > 2 ? ' all build on ' : ' both build on ') + lc(p.n) + ', and together they lose about ' + Math.round(r.lost) + ' marks a paper. ' +
          (r.known ? 'The answers show it is ' + p.main.band + ' too, so fixing it first should help ' + (names.length > 2 ? 'all of them.' : 'both.') : 'There is no direct evidence on it yet, so check it first: if it is shaky, fix it before the others.'),
        str: r.known ? strength(refs.length, nPapers(refs, input)) : 'early', ev: evidence(refs, input, 4), act: [{ a: 'topic', ref: (evidence(refs, input, 1)[0] || {}).ref }],
        fix: 'Fixed when questions on ' + lc(p.n) + ' and on ' + names[0] + ' are both right on different days.' });
    });

    // 3. Knows the physics, loses it in the writing (or the other way round), by subject.
    Object.keys(R.typeTot).forEach(function (sj) {
      var T = R.typeTot[sj], c = T.calc, w = T.written; if (!c || !w || c.x < 10 || w.x < 10) return;
      var rc = c.m / c.x, rw = w.m / w.x, ext = T.ext;
      if (rc - rw < 0.2 && ext && ext.x >= 12 && ext.m / ext.x <= 0.35 && rc - ext.m / ext.x >= 0.2) {
        out.push({ k: 'says', s: sj, ideas: ['k.ext'], t: sj + ': six-mark answers score ' + ext.m + ' of ' + ext.x,
          b: 'Calculations score ' + Math.round(rc * 100) + '% of their marks, but the six-mark explanations only ' + Math.round(ext.m / ext.x * 100) + '%. These are marked on separate points that must be made in a logical order, so practise a short plan first: the forces or quantities involved, what changes and why, then the result.',
          str: strength(ext.x, nPapers(ext.refs, input)), ev: evidence(ext.refs, input, 4), act: ext.refs.length ? [{ a: 'prac', ref: ext.refs[0] }] : [],
          fix: 'Fixed when six-mark answers score 4 or more on two papers in a row.' });
        return;
      }
      if (rc - rw >= 0.2) {
        var refs = T.wrefs || [];
        out.push({ k: 'says', s: sj, t: sj + ': strong in calculations, losing marks in written answers',
          b: 'Calculations score ' + Math.round(rc * 100) + '% of their marks; written explanations score ' + Math.round(rw * 100) + '%' +
            (ext && ext.x ? ', and six-mark answers ' + ext.m + ' of ' + ext.x : '') + '. The gap is in how answers are written, so practise Pearson\u2019s wording and a plan for longer answers rather than more lessons on the ideas.',
          str: strength(w.x, Object.keys(R.papers).filter(function (k) { return R.papers[k].subj === sj; }).length), ev: evidence(refs.length ? refs : [], input, 4),
          act: [{ a: 'tab', tab: 'notes' }], fix: 'Fixed when written answers score within 10 points of calculations on the next two papers.' });
      } else if (rw - rc >= 0.2) {
        out.push({ k: 'says', s: sj, t: sj + ': explanations strong, calculations losing marks',
          b: 'Written answers score ' + Math.round(rw * 100) + '% of their marks; calculations score ' + Math.round(rc * 100) + '%. Practise full calculations to the end, with units.',
          str: strength(c.x, 2), ev: [], act: [], fix: 'Fixed when calculations score within 10 points of written answers on the next two papers.' });
      }
    });

    // 4. Unfinished answers: late in the paper (time) or part-way through (planning).
    Object.keys(R.unfinished).forEach(function (sj) {
      var U = R.unfinished[sj], np = Object.keys(R.papers).filter(function (k) { return R.papers[k].subj === sj; }).length || 1;
      var tot = (U.late + U.early + U.inc) / np; if (tot < 3) return;
      var late = U.late / np, early = (U.early + U.inc) / np;
      out.push({ k: 'finish', s: sj, t: sj + ': about ' + Math.round(tot) + ' marks a paper left blank or unfinished',
        b: late >= early
          ? 'Most of them are at the end of the paper (about ' + Math.round(late) + ' a paper), so time is running out: practise timed papers at about ' + paceText(sj, R) + ', and do the long final questions part by part.'
          : 'Most of them stop part-way through a question (about ' + Math.round(early) + ' a paper), not at the end, so the ideas are there but the steps are not planned: write the steps before calculating, and finish each part with a stated answer.',
        str: strength(U.refs.length, Object.keys(U.papers).length), ev: evidence(U.refs, input, 5), act: [],
        fix: 'Fixed when the next two papers have fewer than 3 marks left blank or unfinished.' });
    });

    // 5. Habits across subjects: slips that cost marks wherever they happen.
    ['k.units', 'k.arith', 'k.count', 'k.read'].forEach(function (sk) {
      var subs = Object.keys(R.skillLost).filter(function (sj) { return (R.skillLost[sj][sk] || 0) >= 0.5; });
      var tot = subs.reduce(function (a, sj) { return a + R.skillLost[sj][sk]; }, 0);
      if (!subs.length || (subs.length < 2 && tot < 2)) return;
      var refs = (G.SC_IDEAS && R.ideas[sk]) ? R.ideas[sk].refs : [];
      out.push({ k: 'habit', s: subs.length > 1 ? 'Skills' : subs[0], ideas: [sk],
        t: (subs.length > 1 ? 'One habit across ' + list(subs) + ': ' : subs[0] + ': ') + lc(ideas[sk].n),
        b: 'About ' + r1(tot) + ' marks a paper in all (' + subs.map(function (sj) { return sj + ' ' + r1(R.skillLost[sj][sk]); }).join(', ') + '). ' + SKILL_ACT[sk],
        str: strength(refs.length, nPapers(refs, input)), ev: evidence(refs, input, 5), act: [],
        fix: 'Fixed when the next two papers lose no marks to it.' });
    });

    // 6. How sure she is, against her answers: her own topic ratings.
    var rated = input.rated || {}, over = [], under = [];
    Object.keys(rated).forEach(function (k) {
      var ids = (board.rated[k] || []).filter(function (i) { return I[i] && I[i].main.band !== 'none'; }); if (!ids.length) return;
      var mean = ids.reduce(function (a, i) { return a + I[i].main.mean; }, 0) / ids.length, v = rated[k];
      var name = input.ratedNames && input.ratedNames[k] || k;
      if (v === 2 && mean < 0.5) over.push(name); else if (v === 0 && mean >= 0.75) under.push(name);
    });
    if (over.length) out.push({ k: 'sure', s: 'All', t: 'Rated secure, but the answers say otherwise: ' + list(over.map(lc)),
      b: 'Rated secure on the topics page, but exam questions on ' + (over.length === 1 ? 'it' : 'them') + ' are mostly lost. Worth a check before trusting the rating.',
      str: 'some', ev: [], act: [{ a: 'tab', tab: 'topics' }], fix: 'Fixed when the rating and the answers agree.' });
    if (under.length) out.push({ k: 'sure', s: 'All', t: 'Rated not yet, but the answers are good: ' + list(under.map(lc)),
      b: 'Exam answers on ' + (under.length === 1 ? 'this' : 'these') + ' are mostly right, so the rating can go up and the time go elsewhere.',
      str: 'some', ev: [], act: [{ a: 'tab', tab: 'topics' }], fix: '' });

    // 7. Strengths: secure in exam questions on more than one paper.
    var strong = Object.keys(I).filter(function (i) { var o = I[i]; return o.k === 'idea' && o.apply.band === 'secure' && nPapers(o.refs, input) >= 2; })
      .sort(function (a, b) { return I[b].apply.n - I[a].apply.n; });
    var bySub = {}; strong.forEach(function (i) { (bySub[I[i].s] = bySub[I[i].s] || []).push(i); });
    Object.keys(bySub).forEach(function (sj) {
      var ids = bySub[sj].slice(0, 5);
      out.push({ k: 'strength', s: sj, ideas: ids, t: sj + ': secure in ' + list(ids.map(function (i) { return lc(I[i].n); })),
        b: 'Right in exam questions on more than one paper. Keep these warm with flash cards and spend the time on the weaker ideas.',
        str: 'strong', ev: [], act: [], fix: '' });
    });
    return out;
  }
  function paceText(sj, R) {
    var u = null; Object.keys(R.papers).forEach(function (k) { if (R.papers[k].subj === sj && !u) u = R.papers[k].unit; });
    var U = u && G.SC_BOARDS['pearson-ial'].units[u];
    return U ? 'a mark every ' + r1(U.min / U.raw) + ' minutes (' + U.raw + ' marks in ' + U.min + ')' : 'the exam\u2019s pace';
  }

  // How well the engine would have known, the day before, which parts of a paper added later she would lose marks on.
  // For each part with evidence on its ideas: the chance of full marks if each of its marks is earned with the
  // strength of its ideas (understanding for multiple choice and short facts, applying for the rest), p^marks. Then,
  // over every pair of one part she lost marks on and one she got right, how often the lost one had the lower chance:
  // 0.5 is no better than chance, 1 is always right. The same is worked out from the size of the part alone (more marks,
  // harder), so the page can say whether the ideas add anything to that.
  function selfCheck(input) {
    var byPaper = {}; (input.questions || []).forEach(function (q) { if (q.m != null && q.x > 0 && q.added) (byPaper[q.paper] = byPaper[q.paper] || { added: q.added, label: q.label, qs: [] }).qs.push(q); });
    var keys = Object.keys(byPaper), first = keys.map(function (k) { return dayNum(byPaper[k].added); }).reduce(function (a, b) { return Math.min(a, b); }, Infinity);
    var out = [], board = G.SC_BOARDS[input.board || 'pearson-ial'], ideas = G.SC_IDEAS.ideas;
    keys.filter(function (k) { return dayNum(byPaper[k].added) > first; }).forEach(function (k) {
      var P = byPaper[k], d0 = dayNum(P.added) - 1, before = new Date(d0 * 864e5).toISOString().slice(0, 10);
      var sub = {}; for (var x in input) if (x !== '_qi') sub[x] = input[x];
      sub.asOf = before; sub.questions = (input.questions || []).filter(function (q) { return dayNum(q.added) <= d0; });
      var R = runQuiet(sub); if (!R) return;
      var lost = [], full = [];
      P.qs.forEach(function (q) {
        var t = tagsFor(q, board, ideas), know = KNOW_TYPES[t.type];
        var ps = t.prim.map(function (i) { var o = R.ideas[i]; if (!o) return null; var m = know ? o.know : o.apply; return m.band !== 'none' ? m : o.main.band !== 'none' ? o.main : null; }).filter(Boolean);
        if (!ps.length) return;
        var p = ps.reduce(function (a, m) { return a + m.mean; }, 0) / ps.length;
        (q.m >= q.x ? full : lost).push({ p: Math.pow(p, q.x), size: -q.x });
      });
      if (lost.length < 3 || full.length < 3) return;
      var auc = function (key) { var pairs = 0, right = 0; lost.forEach(function (a) { full.forEach(function (b) { pairs++; right += a[key] < b[key] ? 1 : a[key] === b[key] ? 0.5 : 0; }); }); return Math.round(right / pairs * 100) / 100; };
      out.push({ paper: k, label: P.label, added: P.added, n: lost.length + full.length, lost: lost.length, full: full.length, auc: auc('p'), aucSize: auc('size') });
    });
    return out;
  }
  // ---- Topic mastery: every topic of each unit she is entered for, scored from the ideas it covers ----
  // Level: from all the evidence on the topic's ideas (understanding and applying them), weighted by how much evidence
  // each has, so exam and practice questions outweigh flash cards: under 1 of weight "none" (no evidence yet);
  // below 0.5 weak; below 0.75 shaky; else secure; and mastered when it is also secure in exam questions with weight
  // 2 or more and has held: right again a week or more after it was first right, or its flash cards have held.
  // Tallies by source, for the page: marked exam parts (marks), practice questions (marks), multiple choice redone and
  // flash cards (known: box 2 or more, as on the Flashcards page). A part or card counts for a topic when one of its
  // main ideas (a card's: by its specification points) is one of the topic's ideas.
  var LEVELS = ['none', 'weak', 'shaky', 'secure', 'mastered'];
  function topicLevel(ids, R) {
    var n = 0, sw = 0, an = 0, asw = 0, rn = 0, rsw = 0, tested = 0;
    ids.forEach(function (i) {
      var o = R.ideas[i]; if (!o) return;
      [o.know, o.apply].forEach(function (m) { if (m.n > 0) { n += m.n; sw += m.n * m.mean; } });
      if (o.apply.n > 0) { an += o.apply.n; asw += o.apply.n * o.apply.mean; }
      if (o.retain.n > 0) { rn += o.retain.n; rsw += o.retain.n * o.retain.mean; }
      if (o.know.n + o.apply.n >= W.enough) tested++;
    });
    var mean = n ? sw / n : null, level = n < W.enough ? 'none' : mean < 0.5 ? 'weak' : mean < 0.75 ? 'shaky' : 'secure';
    if (level === 'secure' && an >= 2 && asw / an >= 0.75 && rn >= W.enough * 0.3 && rsw / rn >= 0.75) level = 'mastered';
    // what the level rests on: exam-style questions, or only recall (flash cards, multiple choice, short facts)
    return { level: level, mean: mean == null ? null : Math.round(mean * 100) / 100, n: r1(n), tested: tested, ideas: ids.length, basis: an >= W.enough ? 'exam' : 'recall' };
  }
  function curriculum(input, R) {
    var board = G.SC_BOARDS[input.board || 'pearson-ial'], C = board.curriculum || {};
    var units = (input.units || []).map(function (u) { return typeof u === 'string' ? { unit: u } : u; });
    var inSet = function (prim, ids) { return prim.some(function (i) { return ids.indexOf(i) >= 0; }); };
    return units.filter(function (u) { return C[u.unit]; }).map(function (u) {
      var U = board.units[u.unit] || {}, mapped = board.unmapped.indexOf(u.unit) < 0;
      var skippedHere = (R.skipped || []).filter(function (p) { return p.unit === u.unit; }).length;
      var marked = (R.partList || []).filter(function (p) { return p.unit === u.unit; }).length + skippedHere;
      var topics = C[u.unit].map(function (name, i) {
        var ids = (board.rated[u.unit + ':' + i] || []).filter(function (x) { return R.ideas[x]; });
        var t = topicLevel(ids, R), pp = { m: 0, x: 0, n: 0 }, pr = { m: 0, x: 0, n: 0 }, mc = { r: 0, n: 0 }, cd = { k: 0, n: 0 }, ny = 0;
        if (ids.length) {
          (R.partList || []).forEach(function (p) { if (!inSet(p.prim, ids)) return; if (p.notyet) { ny++; return; } pp.m += p.m; pp.x += p.x; pp.n++; });
          (R.pracList || []).forEach(function (p) { if (inSet(p.prim, ids)) { pr.m += p.marks; pr.x += p.max; pr.n++; } });
          (R.mcqList || []).forEach(function (a) { if (inSet(a.prim, ids)) { mc.n++; if (a.right) mc.r++; } });
          (R.cardList || []).forEach(function (c) { if (inSet(c.ideas, ids)) { cd.n++; if (c.known) cd.k++; } });
        }
        return { key: u.unit + ':' + i, name: name, ideas: ids, level: t.level, mean: t.mean, n: t.n, tested: t.tested, basis: t.basis, papers: pp, practice: pr, mcq: mc, cards: cd, notyet: ny };
      });
      // marked work in a unit whose topics are not mapped to ideas yet is not counted: say so
      var counted = {}; topics.forEach(function (t) { t.ideas.forEach(function (i) { counted[i] = 1; }); });
      var uncounted = (R.partList || []).filter(function (p) { return p.unit === u.unit && !p.prim.some(function (i) { return counted[i]; }); }).length + skippedHere;
      return { unit: u.unit, name: U.n || u.unit, s: U.s || '', exam: u.exam || null, optional: !!u.optional, mapped: mapped, marked: marked, uncounted: uncounted,
        mappedTopics: topics.filter(function (t) { return t.ideas.length; }).length, topics: topics };
    });
  }

  // run() as of an earlier day, without its own self-check
  function runQuiet(input) { var i2 = {}; for (var k in input) if (k !== '_qi') i2[k] = input[k]; i2._noCheck = true; try { return run(i2); } catch (e) { return null; } }

  G.SC_ENGINE = { version: 1, run: run, curriculum: curriculum, topicLevel: topicLevel, LEVELS: LEVELS, parseTag: parseTag, tagsFor: tagsFor, unitIdeas: unitIdeas, W: W, BLAME: BLAME };
})(typeof globalThis !== 'undefined' ? globalThis : this);
