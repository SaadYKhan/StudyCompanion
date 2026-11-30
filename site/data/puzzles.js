/* Puzzles for both children (the Puzzles page).
   Seven areas: patterns, logic, spatial, numbers, estimation, code-breaking and trick questions.
   Generated puzzles come from a seed, so the same seed always gives the same puzzle, and every
   generator proves its own answer: sequences are rebuilt from their rule, logic puzzles are solved
   by trying every possibility, cube nets are folded in code, number puzzles are solved exactly with
   fractions, and the lock and number-grid puzzles are checked to have exactly one answer.
   Estimation and trick questions are hand-written. Loaded by the page and by tools/test_puzzles.mjs,
   which makes thousands of each kind and checks them. No IQ scores anywhere: levels only. */
(function (root) {
'use strict';

var AREAS = [
  { k: 'pat', n: 'Patterns', d: 'Number sequences and shape grids: spot the rule.', why: 'Finding rules, as in nth-term, series and SAT data questions.' },
  { k: 'log', n: 'Logic', d: 'Logic grids, truth-tellers and liars, and "All A are B".', why: 'Step-by-step deduction, the skill behind proofs and SAT reading.' },
  { k: 'spa', n: 'Spatial', d: 'Turned or flipped? Cube nets and folding.', why: 'Geometry, and force and vector diagrams in Physics.' },
  { k: 'num', n: 'Numbers', d: 'Make the target, number grids and 60-second sprints.', why: 'Number sense and speed for maths competitions and exams.' },
  { k: 'est', n: 'Estimation', d: 'Big questions answered with rough numbers.', why: 'Checking that an answer is a sensible size.' },
  { k: 'code', n: 'Code-breaking', d: 'Crack the lock, the code game and the take-away game.', why: 'Testing ideas, and spotting what never changes.' },
  { k: 'trick', n: 'Trick questions', d: 'The first answer that comes to mind is wrong.', why: 'Reading carefully: fewer careless mistakes in exams.' }
];
var KINDS = {
  seq: { ar: 'pat', n: 'Sequences', quick: 1 },
  mat: { ar: 'pat', n: 'Shape grids', quick: 1 },
  grid: { ar: 'log', n: 'Logic grid', quick: 2 },
  kn: { ar: 'log', n: 'Truth-tellers and liars', quick: 1 },
  syl: { ar: 'log', n: 'All A are B', quick: 1 },
  rot: { ar: 'spa', n: 'Turned or flipped?', quick: 1 },
  net: { ar: 'spa', n: 'Cube nets', quick: 1 },
  opp: { ar: 'spa', n: 'Opposite faces', quick: 1, min: 2 },
  m24: { ar: 'num', n: 'Make the target', quick: 1 },
  kk: { ar: 'num', n: 'Number grid' },
  est: { ar: 'est', n: 'Estimation', quick: 1 },
  lock: { ar: 'code', n: 'Crack the lock', quick: 1 },
  trk: { ar: 'trick', n: 'Trick questions', quick: 1 }
};
var GAMES = {
  sprint: { ar: 'num', n: '60-second sprint', d: 'As many as you can in a minute.' },
  mm: { ar: 'code', n: 'Code game', d: 'Find the hidden code from the clues each guess gives you.' },
  nim: { ar: 'code', n: 'Take-away game', d: 'Take counters in turn. Find the strategy that always wins.' }
};

/* ---------- seeded randomness and exact fractions ---------- */
function fnv(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function Rng(seed) {
  var a = fnv(seed);
  function f() { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  return {
    f: f,
    i: function (lo, hi) { return lo + Math.floor(f() * (hi - lo + 1)); },
    pick: function (arr) { return arr[Math.floor(f() * arr.length)]; },
    shuf: function (arr) { arr = arr.slice(); for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(f() * (i + 1)), t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; },
    chance: function (p) { return f() < p; }
  };
}
function range(n) { var o = []; for (var i = 0; i < n; i++) o.push(i); return o; }
function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a || 1; }
function fr(n, d) { if (d === undefined) d = 1; if (d < 0) { n = -n; d = -d; } var g = gcd(n, d); return [n / g, d / g]; }
function fadd(a, b) { return fr(a[0] * b[1] + b[0] * a[1], a[1] * b[1]); }
function fsub(a, b) { return fr(a[0] * b[1] - b[0] * a[1], a[1] * b[1]); }
function fmul(a, b) { return fr(a[0] * b[0], a[1] * b[1]); }
function fdiv(a, b) { return b[0] === 0 ? null : fr(a[0] * b[1], a[1] * b[0]); }
function feq(a, b) { return a[0] === b[0] && a[1] === b[1]; }
var WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function num(n) { return n < 0 ? '−' + num(-n) : (Math.round(n * 1000) / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 }); }
function signed(d) { return d < 0 ? '− ' + num(-d) : '+ ' + num(d); }
function letter(i) { return 'ABCDE'.charAt(i); }
function listAnd(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

/* ================= PATTERNS ================= */

/* --- number and letter sequences: each builder returns the terms shown, the next one, two hints and the rule --- */
var LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
var PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97];
function gaps(t) { var g = []; for (var i = 1; i < t.length; i++) g.push(t[i] - t[i - 1]); return g; }
function gapsTxt(t) { return gaps(t).map(function (g) { return signed(g).replace(' ', ''); }).join(', '); }
function upTo(t, n) { return t.slice(0, n); }
function seqOut(t, shown, h1, h2, rule) { return { t: upTo(t, shown), nx: t[shown], h1: h1, h2: h2, s: rule }; }
var SB = {
  arith: function (r) {
    var d = r.pick([2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 25]), down = r.chance(0.3), a = down ? r.i(5 * d + 2, 5 * d + 40) : r.i(1, 30), t = [];
    if (down) d = -d; for (var i = 0; i < 6; i++) t.push(a + i * d);
    return seqOut(t, 5, 'Find the gap between each number and the next.', 'Each number is ' + num(Math.abs(d)) + (d > 0 ? ' more' : ' less') + ' than the one before.',
      'The rule is ' + (d > 0 ? 'add ' : 'take away ') + num(Math.abs(d)) + ' each time: ' + num(t[4]) + ' ' + signed(d) + ' = ' + num(t[5]) + '.');
  },
  times: function (r) {
    var m = r.pick([2, 2, 3, 10]), a = m === 10 ? r.i(1, 9) : r.i(1, 7), t = [a];
    for (var i = 1; i < 6; i++) t.push(t[i - 1] * m);
    var w = m === 2 ? 'double' : m === 3 ? 'three times' : 'ten times';
    return seqOut(t, 5, 'Compare each number with the one before. Is something added, or is it multiplied?', 'Each number is ' + w + ' the one before.',
      'Each number is ' + w + ' the one before: ' + num(t[4]) + ' × ' + m + ' = ' + num(t[5]) + '.');
  },
  letters: function (r) {
    var d = r.i(2, 4), back = r.chance(0.3), s0 = back ? r.i(5 * d, 25) : r.i(0, 25 - 5 * d), t = [];
    for (var i = 0; i < 6; i++) t.push(LET.charAt(back ? s0 - i * d : s0 + i * d));
    var o = seqOut(t, 5, 'Turn the letters into numbers: A = 1, B = 2, C = 3 and so on.', 'Each letter is ' + d + ' places ' + (back ? 'back' : 'further on') + ' in the alphabet.',
      'Each step goes ' + d + ' letters ' + (back ? 'back' : 'forward') + ' (' + (s0 + 1) + ', ' + (back ? s0 + 1 - d : s0 + 1 + d) + ', … in numbers), so after ' + t[4] + ' comes ' + t[5] + '.');
    o.letter = 1; return o;
  },
  geom: function (r) {
    var m = r.pick([3, 4, 5]), a = r.i(1, 3), t = [a];
    for (var i = 1; i < 6; i++) t.push(t[i - 1] * m);
    return seqOut(t, 5, 'Is each number added to, or multiplied?', 'Each number is ' + m + ' times the one before.', num(t[4]) + ' × ' + m + ' = ' + num(t[5]) + '.');
  },
  alt: function (r) {
    var p = r.i(1, 9), q = r.i(1, 9); if (p === q) q = p === 9 ? 2 : p + 1;
    var a = r.i(1, 15), t = [a]; for (var i = 1; i < 7; i++) t.push(t[i - 1] + (i % 2 ? p : q));
    return seqOut(t, 6, 'Write down the gaps between the numbers. Are they all the same?', 'The gaps take turns: +' + p + ', +' + q + ', +' + p + ', +' + q + ' …',
      'The gaps take turns, +' + p + ' then +' + q + '. The next gap is +' + p + ', so ' + num(t[5]) + ' + ' + p + ' = ' + num(t[6]) + '.');
  },
  grow: function (r) {
    var g = r.i(1, 5), a = r.i(1, 20), t = [a]; for (var i = 1; i < 6; i++) t.push(t[i - 1] + g + i - 1);
    return seqOut(t, 5, 'Look at the gaps between the numbers.', 'The gaps are ' + gapsTxt(upTo(t, 5)) + ': each gap is 1 more than the last.',
      'The next gap is +' + (g + 4) + ', so ' + num(t[4]) + ' + ' + (g + 4) + ' = ' + num(t[5]) + '.');
  },
  squares: function (r) {
    var n0 = r.i(1, 6), t = []; for (var i = 0; i < 6; i++) t.push((n0 + i) * (n0 + i));
    return seqOut(t, 5, 'These are special numbers. Try 1 × 1, 2 × 2, 3 × 3 …', 'They are square numbers: ' + n0 + ' × ' + n0 + ' = ' + t[0] + ', then ' + (n0 + 1) + ' × ' + (n0 + 1) + ' = ' + t[1] + '.',
      'Square numbers: next is ' + (n0 + 5) + ' × ' + (n0 + 5) + ' = ' + t[5] + '.');
  },
  letgrow: function (r) {
    var s0 = r.i(0, 10), t = [], at = s0;
    for (var i = 0; i < 6; i++) { t.push(LET.charAt(at)); at += i + 1; }
    var o = seqOut(t, 5, 'Turn the letters into numbers (A = 1, B = 2, …) and look at the gaps.', 'The gaps grow by one each time: 1, 2, 3, 4 …',
      'The gaps are 1, 2, 3, 4, so the next gap is 5: ' + t[4] + ' + 5 letters = ' + t[5] + '.');
    o.letter = 1; return o;
  },
  neg: function (r) {
    var d = r.i(3, 9), a = 2 * d + r.i(1, d - 1), t = []; for (var i = 0; i < 6; i++) t.push(a - i * d);
    return seqOut(t, 5, 'The numbers go down by the same amount each time. Keep going below zero.', 'Each number is ' + d + ' less than the one before.',
      num(t[4]) + ' − ' + d + ' = ' + num(t[5]) + '.');
  },
  quad: function (r) {
    var p = r.i(1, 2), q = r.i(-3, 4), c = r.i(-2, 6), t = [];
    for (var n = 1; n <= 6; n++) t.push(p * n * n + q * n + c);
    if (t[0] <= 0 || t[1] <= t[0]) return null;
    var g = gaps(t);
    return seqOut(t, 5, 'Write the gaps, then the gaps between the gaps.', 'The gaps are ' + gapsTxt(upTo(t, 5)) + ': they go up by ' + 2 * p + ' each time.',
      'The next gap is ' + g[4] + ', so ' + num(t[4]) + ' + ' + g[4] + ' = ' + num(t[5]) + '.');
  },
  tri: function (r) {
    var k = r.i(1, 5), t = []; for (var i = 0; i < 6; i++) t.push((k + i) * (k + i + 1) / 2);
    return seqOut(t, 5, 'Look at the gaps.', 'The gaps are ' + gapsTxt(upTo(t, 5)) + ': each is one more than the last. These are triangle numbers.',
      'The next gap is ' + (k + 5) + ', so ' + t[4] + ' + ' + (k + 5) + ' = ' + t[5] + '.');
  },
  fib: function (r) {
    var t = [r.i(1, 6), r.i(1, 8)]; for (var i = 2; i < 7; i++) t.push(t[i - 1] + t[i - 2]);
    return seqOut(t, 6, 'Look at three numbers in a row. How is the third one made from the first two?', 'Each number is the sum of the two before it: ' + t[2] + ' = ' + t[0] + ' + ' + t[1] + '.',
      num(t[4]) + ' + ' + num(t[5]) + ' = ' + num(t[6]) + '.');
  },
  lin2: function (r) {
    var c = r.pick([-1, 1, 2, 3]), a = r.i(2, 6), t = [a]; for (var i = 1; i < 6; i++) t.push(2 * t[i - 1] + c);
    return seqOut(t, 5, 'Compare each number with double the one before.', 'Each number is double the one before, then ' + (c > 0 ? 'add ' + c : 'take away ' + -c) + '.',
      num(t[4]) + ' × 2 ' + signed(c) + ' = ' + num(t[5]) + '.');
  },
  cubes: function (r) {
    var n0 = r.i(1, 3), t = []; for (var i = 0; i < 6; i++) t.push(Math.pow(n0 + i, 3));
    return seqOut(t, 5, 'Try 1 × 1 × 1, 2 × 2 × 2 …', 'They are cube numbers: n × n × n.', 'Next is ' + (n0 + 5) + ' × ' + (n0 + 5) + ' × ' + (n0 + 5) + ' = ' + num(t[5]) + '.');
  },
  inter: function (r) {
    var a1 = r.i(1, 10), d1 = r.i(2, 6), a2 = r.i(20, 40), d2 = r.chance(0.5) ? -r.i(1, 4) : r.i(7, 11), t = [];
    for (var i = 0; i < 8; i++) t.push(i % 2 ? a2 + (i - 1) / 2 * d2 : a1 + i / 2 * d1);
    return seqOut(t, 7, 'Look at every other number: the 1st, 3rd, 5th … then the 2nd, 4th, 6th ….', 'Two sequences take turns: one goes ' + signed(d1) + ' each time, the other ' + signed(d2) + '.',
      'The next number belongs to the second sequence: ' + num(t[5]) + ' ' + signed(d2) + ' = ' + num(t[7]) + '.');
  },
  dbl: function (r) {
    var g = r.i(1, 3), a = r.i(1, 20), t = [a]; for (var i = 1; i < 6; i++) t.push(t[i - 1] + g * Math.pow(2, i - 1));
    return seqOut(t, 5, 'Look at the gaps.', 'The gaps are ' + gapsTxt(upTo(t, 5)) + ': they double each time.', 'The next gap is ' + g * 16 + ', so ' + t[4] + ' + ' + g * 16 + ' = ' + t[5] + '.');
  },
  primes: function (r) {
    var i0 = r.i(0, 8), t = PRIMES.slice(i0, i0 + 6);
    return seqOut(t, 5, 'What do these numbers have in common? Can any of them be divided exactly by a smaller number (other than 1)?', 'They are prime numbers: each can only be divided by 1 and itself.',
      'The next prime after ' + t[4] + ' is ' + t[5] + '.');
  },
  sqplus: function (r) {
    var c = r.pick([-1, 1, 2, 3, 5]), n0 = r.i(1, 5), t = []; for (var i = 0; i < 6; i++) t.push((n0 + i) * (n0 + i) + c);
    return seqOut(t, 5, 'Compare each number with the nearest square number (1, 4, 9, 16, 25 …).', 'Each number is a square number ' + (c > 0 ? 'plus ' + c : 'minus ' + -c) + '.',
      (n0 + 5) + ' × ' + (n0 + 5) + ' ' + signed(c) + ' = ' + t[5] + '.');
  },
  altops: function (r) {
    var m = r.pick([2, 3]), c = r.i(1, 5), t = [r.i(1, 5)]; for (var i = 1; i < 7; i++) t.push(i % 2 ? t[i - 1] * m : t[i - 1] + c);
    return seqOut(t, 6, 'Look at each step. Are all the steps the same kind?', 'The steps take turns: × ' + m + ', then + ' + c + '.', 'After × ' + m + ' comes + ' + c + ': ' + num(t[5]) + ' + ' + c + ' = ' + num(t[6]) + '.');
  },
  trib: function (r) {
    var t = [r.i(0, 2), r.i(1, 3), r.i(1, 4)]; for (var i = 3; i < 7; i++) t.push(t[i - 1] + t[i - 2] + t[i - 3]);
    return seqOut(t, 6, 'Try adding numbers that come before.', 'Each number is the sum of the three before it.', num(t[3]) + ' + ' + num(t[4]) + ' + ' + num(t[5]) + ' = ' + num(t[6]) + '.');
  },
  lin3: function (r) {
    var c = r.pick([-2, -1, 1]), a = c === -2 ? r.i(2, 4) : r.i(1, 4), t = [a]; for (var i = 1; i < 6; i++) t.push(3 * t[i - 1] + c);
    return seqOut(t, 5, 'Compare each number with three times the one before.', 'Each number is 3 times the one before, then ' + (c > 0 ? 'add ' + c : 'take away ' + -c) + '.', num(t[4]) + ' × 3 ' + signed(c) + ' = ' + num(t[5]) + '.');
  },
  fact: function (r) {
    var a = r.pick([1, 2, 3]), t = [a]; for (var i = 1; i < 6; i++) t.push(t[i - 1] * (i + 1));
    return seqOut(t, 5, 'Divide each number by the one before it.', 'You multiply by 2, then 3, then 4, then 5 …', 'Next you multiply by 6: ' + num(t[4]) + ' × 6 = ' + num(t[5]) + '.');
  },
  pgaps: function (r) {
    var a = r.i(1, 10), t = [a]; for (var i = 1; i < 6; i++) t.push(t[i - 1] + PRIMES[i - 1]);
    return seqOut(t, 5, 'Look at the gaps.', 'The gaps are 2, 3, 5, 7: prime numbers.', 'The next prime is 11, so ' + t[4] + ' + 11 = ' + t[5] + '.');
  },
  sgaps: function (r) {
    var a = r.i(1, 10), t = [a]; for (var i = 1; i < 6; i++) t.push(t[i - 1] + i * i);
    return seqOut(t, 5, 'Look at the gaps.', 'The gaps are 1, 4, 9, 16: square numbers.', 'The next gap is 25, so ' + t[4] + ' + 25 = ' + t[5] + '.');
  },
  intermix: function (r) {
    var a1 = r.i(1, 3), a2 = r.i(5, 15), d2 = r.i(3, 7), t = [];
    for (var i = 0; i < 8; i++) t.push(i % 2 ? a2 + (i - 1) / 2 * d2 : a1 * Math.pow(2, i / 2));
    return seqOut(t, 7, 'Look at every other number.', 'Two sequences take turns: one doubles, the other goes up by ' + d2 + '.', 'The next number is in the "+' + d2 + '" sequence: ' + t[5] + ' + ' + d2 + ' = ' + t[7] + '.');
  },
  pow2n: function (r) {
    var s = r.pick([1, -1]), t = []; for (var n = 1; n <= 6; n++) t.push(Math.pow(2, n) + s * n);
    return seqOut(t, 5, 'Compare each number with a power of 2 (2, 4, 8, 16, 32 …).', 'Each number is a power of 2 ' + (s > 0 ? 'plus' : 'minus') + ' its position: 2 ' + (s > 0 ? '+' : '−') + ' 1, 4 ' + (s > 0 ? '+' : '−') + ' 2, 8 ' + (s > 0 ? '+' : '−') + ' 3 …',
      'The 6th number is 64 ' + (s > 0 ? '+' : '−') + ' 6 = ' + t[5] + '.');
  },
  cubem: function (r) {
    var v = r.chance(0.5), t = [];
    for (var n = v ? 2 : 1, i = 0; i < 6; i++, n++) t.push(v ? n * n * n - n : n * n * n + 1);
    return seqOut(t, 5, 'Compare each number with a cube number (1, 8, 27, 64, 125 …).', v ? 'Each number is n × n × n − n: 2³ − 2 = 6, 3³ − 3 = 24 …' : 'Each number is a cube number plus 1.',
      v ? '7³ − 7 = 343 − 7 = ' + t[5] + '.' : '6³ + 1 = 216 + 1 = ' + t[5] + '.');
  }
};
var SEQ_LV = [['arith', 'arith', 'times', 'letters'], ['geom', 'alt', 'grow', 'squares', 'letgrow', 'neg'], ['quad', 'tri', 'fib', 'lin2', 'cubes', 'inter'],
  ['dbl', 'primes', 'sqplus', 'altops', 'trib', 'lin3'], ['fact', 'pgaps', 'sgaps', 'intermix', 'pow2n', 'cubem']];
function genSeq(r, l) {
  var o = null, b; for (var k = 0; k < 20 && !o; k++) { b = r.pick(SEQ_LV[l - 1]); o = SB[b](r); }
  var shown = o.t.map(function (x) { return typeof x === 'number' ? num(x) : x; });
  return { in: o.letter ? 'text' : 'num', q: 'What comes next?', big: shown.join(',  ') + ',  ?', a: o.nx, h: [o.h1, o.h2],
    s: 'The answer is ' + (typeof o.nx === 'number' ? num(o.nx) : o.nx) + '. ' + o.s, rule: b, tries: 3 };
}

/* --- 3 × 3 shape grids: each attribute follows a rule along the rows, down the columns, or "one of each" --- */
var SHAPES = ['circle', 'square', 'triangle', 'diamond'], FILLS = ['outline', 'striped', 'solid'];
var ATTR = { s: { n: 'shape', all: SHAPES }, c: { n: 'number of shapes', all: [1, 2, 3] }, f: { n: 'fill', all: FILLS } };
function cellTxt(x) { return x.c + ' ' + x.f + ' ' + x.s + (x.c > 1 ? 's' : ''); }
function cellKey(x) { return x.s + x.c + x.f; }
function latin3(r) { var p = r.shuf([0, 1, 2]), sh = r.pick([1, 2]), cols = r.shuf([0, 1, 2]), L = []; for (var i = 0; i < 3; i++) { L.push([]); for (var j = 0; j < 3; j++) L[i].push(p[(i * sh + cols[j]) % 3]); } return L; }
function genMat(r, l) {
  var keys = r.shuf(['s', 'c', 'f']), nv = [1, 2, 2, 3, 3][l - 1];
  var rules = [[r.pick(['row', 'col'])], r.shuf(['row', 'col']), r.shuf(['dist', r.pick(['row', 'col'])]), r.shuf(['dist', 'row', 'col']), r.shuf(['dist', 'dist', r.pick(['row', 'col'])])][l - 1];
  var spec = {}, grid = [], i, j;
  keys.forEach(function (k, n) {
    var all = ATTR[k].all, vals = k === 's' ? r.shuf(all).slice(0, 3) : (r.chance(0.5) ? all.slice() : all.slice().reverse());
    if (k !== 's' && r.chance(0.35)) vals = r.shuf(vals);
    spec[k] = n < nv ? { rule: rules[n], vals: vals, L: rules[n] === 'dist' ? latin3(r) : null } : { rule: 'fixed', v: r.pick(all) };
  });
  var dk = keys.filter(function (k) { return spec[k].L; });
  for (var g0 = 0; dk.length === 2 && g0 < 5 && JSON.stringify(spec[dk[0]].L) === JSON.stringify(spec[dk[1]].L); g0++) spec[dk[1]].L = latin3(r);
  function val(k, i, j) { var sp = spec[k]; return sp.rule === 'fixed' ? sp.v : sp.rule === 'row' ? sp.vals[i] : sp.rule === 'col' ? sp.vals[j] : sp.vals[sp.L[i][j]]; }
  for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) grid.push({ s: val('s', i, j), c: val('c', i, j), f: val('f', i, j) });
  var ans = grid[8], vary = keys.slice(0, nv), cands = [];
  keys.forEach(function (k) { ATTR[k].all.forEach(function (v) { if (v !== ans[k]) { var x = { s: ans.s, c: ans.c, f: ans.f }; x[k] = v; cands.push({ x: x, w: (vary.indexOf(k) >= 0 ? 2 : 1) + r.f() }); } }); });
  if (l >= 4) for (var t = 0; t < 4; t++) { var k1 = r.pick(vary), k2 = r.pick(vary.filter(function (k) { return k !== k1; })), y = { s: ans.s, c: ans.c, f: ans.f }; y[k1] = r.pick(ATTR[k1].all.filter(function (v) { return v !== ans[k1]; })); y[k2] = r.pick(ATTR[k2].all.filter(function (v) { return v !== ans[k2]; })); cands.push({ x: y, w: 1.5 + r.f() }); }
  cands.sort(function (a, b) { return b.w - a.w; });
  var seen = {}, opts = [ans]; seen[cellKey(ans)] = 1;
  cands.forEach(function (c) { if (opts.length < 5 && !seen[cellKey(c.x)]) { seen[cellKey(c.x)] = 1; opts.push(c.x); } });
  opts = r.shuf(opts);
  var ai = opts.indexOf(ans), desc = function (k) {
    var sp = spec[k], nm = ATTR[k].n, vs = sp.vals ? sp.vals.map(String) : [];
    if (sp.rule === 'row') return 'every picture in a row has the same ' + nm + ' (row by row: ' + vs.join(', ') + ')';
    if (sp.rule === 'col') return 'across each row the ' + nm + ' goes ' + vs.join(' → ');
    if (sp.rule === 'dist') return 'each row has one of each ' + nm + ' (' + vs.join(', ') + ')';
    return 'the ' + nm + ' never changes';
  };
  var rulesTxt = keys.map(desc);
  return {
    in: 'mc', q: 'Which picture completes the grid?', fig: { type: 'mat', cells: grid.slice(0, 8) },
    o: opts.map(function (x) { return { fig: { type: 'cell', cell: x }, alt: cellTxt(x) }; }), a: ai,
    h: ['Look along each row, then down each column. What changes, and what stays the same?', cap(desc(vary[0])) + '.'],
    s: 'The answer is ' + letter(ai) + ': ' + cellTxt(ans) + '. ' + cap(listAnd(rulesTxt)) + '.', tries: 2,
    txt: 'Grid, row by row (the last square is missing):\n' + [0, 1, 2].map(function (i) { return grid.slice(i * 3, i * 3 + 3).map(function (x, j) { return i === 2 && j === 2 ? '?' : cellTxt(x); }).join(' | '); }).join('\n')
  };
}

/* ================= LOGIC ================= */

/* --- logic grids: clues are added until exactly one answer fits, then any clue that is not needed is removed --- */
var NAMES = ['Amir', 'Bea', 'Cal', 'Dina', 'Eli', 'Farah', 'Gus', 'Hana', 'Isa', 'Jade', 'Kai', 'Lina', 'Max', 'Noor', 'Omar', 'Priya', 'Rui', 'Sara', 'Theo', 'Uma', 'Yusuf', 'Zoe'];
var CATS = [
  { k: 'pet', n: 'Pet', v: ['cat', 'dog', 'fish', 'parrot', 'rabbit'], has: function (v) { return 'has the ' + v; }, not: function (v) { return 'does not have the ' + v; }, np: function (v) { return 'the ' + v + ' owner'; }, either: function (a, b) { return 'has either the ' + a + ' or the ' + b; } },
  { k: 'col', n: 'Colour', v: ['red', 'blue', 'green', 'yellow', 'purple'], has: function (v) { return 'likes ' + v + ' best'; }, not: function (v) { return 'does not like ' + v + ' best'; }, np: function (v) { return 'the person who likes ' + v + ' best'; }, either: function (a, b) { return 'likes either ' + a + ' or ' + b + ' best'; } },
  { k: 'club', n: 'Club', v: ['chess', 'drama', 'robotics', 'art', 'debate'], has: function (v) { return 'is in the ' + v + ' club'; }, not: function (v) { return 'is not in the ' + v + ' club'; }, np: function (v) { return 'the ' + v + ' club member'; }, either: function (a, b) { return 'is in either the ' + a + ' or the ' + b + ' club'; } },
  { k: 'snack', n: 'Snack', v: ['apple', 'banana', 'grapes', 'mango', 'orange'], has: function (v) { return 'brought the ' + v; }, not: function (v) { return 'did not bring the ' + v; }, np: function (v) { return 'the person who brought the ' + v; }, either: function (a, b) { return 'brought either the ' + a + ' or the ' + b; } }
];
var PERMS = {};
function perms(n) {
  if (PERMS[n]) return PERMS[n];
  var out = [];
  (function rec(a, rest) { if (!rest.length) return out.push(a); rest.forEach(function (x, i) { rec(a.concat([x]), rest.slice(0, i).concat(rest.slice(i + 1))); }); })([], range(n));
  return (PERMS[n] = out);
}
function allAssign(N, C) { var P = perms(N), out = [[]]; for (var c = 0; c < C; c++) { var nx = []; out.forEach(function (a) { P.forEach(function (p) { nx.push(a.concat([p])); }); }); out = nx; } return out; }
function clueOk(cl, A) {
  if (cl.t === 'pos') return A[cl.c][cl.p] === cl.v;
  if (cl.t === 'neg') return A[cl.c][cl.p] !== cl.v;
  if (cl.t === 'either') return A[cl.c][cl.p] === cl.v || A[cl.c][cl.p] === cl.v2;
  var p = A[cl.c].indexOf(cl.v);
  return cl.t === 'link' ? A[cl.c2][p] === cl.v2 : A[cl.c2][p] !== cl.v2;
}
function countFit(all, clues, stop) { var n = 0; for (var i = 0; i < all.length; i++) { var ok = true; for (var j = 0; j < clues.length && ok; j++) ok = clueOk(clues[j], all[i]); if (ok && ++n >= stop) return n; } return n; }
function genGrid(r, l) {
  var N = [3, 3, 3, 4, 4][l - 1], C = [2, 2, 3, 2, 3][l - 1], maxC = [5, 6, 8, 8, 11][l - 1];
  var W = [{ pos: 4, neg: 3, link: 3, nlink: 0, either: 0 }, { pos: 1.5, neg: 3.5, link: 3, nlink: 2, either: 0 }, { pos: 1.5, neg: 3.5, link: 3, nlink: 2, either: 0 },
    { pos: 1, neg: 3, link: 2.5, nlink: 2, either: 1.5 }, { pos: 0.5, neg: 3, link: 3, nlink: 2, either: 1.5 }][l - 1];
  var cats = r.shuf(CATS).slice(0, C).map(function (c) { return { cat: c, vals: r.shuf(c.v).slice(0, N) }; });
  var people = r.shuf(NAMES).slice(0, N).sort();
  var sol = cats.map(function () { return r.shuf(range(N)); });
  var all = allAssign(N, C), pool = [], p, c, v, c2;
  for (p = 0; p < N; p++) for (c = 0; c < C; c++) {
    pool.push({ t: 'pos', p: p, c: c, v: sol[c][p] });
    for (v = 0; v < N; v++) if (v !== sol[c][p]) { pool.push({ t: 'neg', p: p, c: c, v: v }); pool.push({ t: 'either', p: p, c: c, v: sol[c][p], v2: v }); }
  }
  for (c = 0; c < C; c++) for (c2 = 0; c2 < C; c2++) if (c !== c2) for (p = 0; p < N; p++) {
    pool.push({ t: 'link', c: c, v: sol[c][p], c2: c2, v2: sol[c2][p] });
    for (v = 0; v < N; v++) if (v !== sol[c2][p]) pool.push({ t: 'nlink', c: c, v: sol[c][p], c2: c2, v2: v });
  }
  pool = pool.filter(function (cl) { return W[cl.t] > 0; });
  var best = null;
  for (var tries = 0; tries < 12; tries++) {
    var order = pool.map(function (cl) { return { cl: cl, k: r.f() * W[cl.t] }; }).sort(function (a, b) { return b.k - a.k; }).map(function (x) { return x.cl; });
    var rem = all, clues = [];
    for (var i = 0; i < order.length && rem.length > 1; i++) {
      var nr = rem.filter(function (A) { return clueOk(order[i], A); });
      if (nr.length < rem.length) { clues.push(order[i]); rem = nr; }
    }
    r.shuf(range(clues.length)).forEach(function (ix) {
      var cl = clues[ix]; if (!cl) return; clues[ix] = null;
      if (countFit(all, clues.filter(Boolean), 2) !== 1) clues[ix] = cl;
    });
    clues = clues.filter(Boolean);
    if (!best || clues.length < best.length) best = clues;
    if (best.length <= maxC) break;
  }
  best = r.shuf(best);
  var txt = function (cl) {
    var A = cats[cl.c], B = cats[cl.c2];
    if (cl.t === 'pos') return people[cl.p] + ' ' + A.cat.has(A.vals[cl.v]) + '.';
    if (cl.t === 'neg') return people[cl.p] + ' ' + A.cat.not(A.vals[cl.v]) + '.';
    if (cl.t === 'either') { var ab = r.chance(0.5) ? [cl.v, cl.v2] : [cl.v2, cl.v]; return people[cl.p] + ' ' + A.cat.either(A.vals[ab[0]], A.vals[ab[1]]) + '.'; }
    return cap(A.cat.np(A.vals[cl.v])) + ' ' + (cl.t === 'link' ? B.cat.has(B.vals[cl.v2]) : B.cat.not(B.vals[cl.v2])) + '.';
  };
  var lines = best.map(txt), given = {};
  best.forEach(function (cl) { if (cl.t === 'pos') given[cl.p + ':' + cl.c] = 1; });
  var free = []; for (p = 0; p < N; p++) for (c = 0; c < C; c++) if (!given[p + ':' + c]) free.push([p, c]);
  var hp = r.pick(free.length ? free : [[0, 0]]), fact = function (p, c) { return people[p] + ' ' + cats[c].cat.has(cats[c].vals[sol[c][p]]); };
  var per = people.map(function (nm, p) { return nm + ' ' + listAnd(cats.map(function (x, c) { return cats[c].cat.has(cats[c].vals[sol[c][p]]); })) + '.'; });
  return {
    in: 'grid', q: 'Use the clues to work out who goes with what. Each person has exactly one of each, and no two people share.',
    lines: lines, x: { people: people, cats: cats.map(function (x) { return { n: x.cat.n, v: x.vals }; }) }, a: sol, cl: best,
    h: [Object.keys(given).length ? 'Start with a clue that names a person and a thing directly. Then use the "not" clues to rule things out. A little table with ✓ and ✗ helps.'
      : 'Draw a table with the people down the side and the choices across the top. Put ✗ wherever a clue rules something out; when only one choice is left, it must be ✓.',
      'Here is one to get you started: ' + fact(hp[0], hp[1]) + '.'],
    s: per.join(' ') + ' Every clue is true for this answer, and no other answer fits them all.', tries: 3
  };
}

/* --- truth-tellers and liars: every possibility is tried, and the puzzle is kept only if exactly one fits --- */
var KNAMES = [['Ana', 'Ben', 'Cleo', 'Dev'], ['Amal', 'Bo', 'Chi', 'Dara'], ['Ari', 'Bilal', 'Cass', 'Dua'], ['Ada', 'Basil', 'Cyra', 'Duke']];
function knSay(st, T) {
  switch (st.ty) {
    case 'is': return T[st.x] === st.k;
    case 'same': return T[st.x] === T[st.y];
    case 'diff': return T[st.x] !== T[st.y];
    case 'both': return !T[st.sp] && !T[st.x];
    case 'atl1': return !T[st.x] || !T[st.y];
    case 'count': return T.filter(Boolean).length === st.k;
    case 'or': return !T[st.sp] || T[st.x];
  }
  return false;
}
function knTxt(st, nm) {
  var me = function (i) { return i === st.sp ? 'I' : nm[i]; }, pair = function (x, y) { return x === st.sp ? nm[y] + ' and I' : y === st.sp ? nm[x] + ' and I' : nm[x] + ' and ' + nm[y]; };
  switch (st.ty) {
    case 'is': return nm[st.x] + ' is a ' + (st.k ? 'truth-teller' : 'liar') + '.';
    case 'same': return pair(st.x, st.y) + ' are the same kind.';
    case 'diff': return pair(st.x, st.y) + ' are different kinds.';
    case 'both': return nm[st.x] + ' and I are both liars.';
    case 'atl1': return 'At least one of ' + (st.x === st.sp ? nm[st.y] + ' and me' : st.y === st.sp ? nm[st.x] + ' and me' : nm[st.x] + ' and ' + nm[st.y]) + ' is a liar.';
    case 'count': return st.k === 0 ? 'None of us is a truth-teller.' : 'Exactly ' + WORD[st.k] + ' of us ' + (st.k === 1 ? 'is a truth-teller.' : 'are truth-tellers.');
    case 'or': return 'Either I am a liar or ' + nm[st.x] + ' is a truth-teller.';
  }
  return me(st.sp);
}
function knSolutions(N, sts) {
  var out = [];
  for (var m = 0; m < (1 << N); m++) {
    var T = range(N).map(function (i) { return !!(m >> i & 1); });
    if (sts.every(function (st) { return T[st.sp] === knSay(st, T); })) out.push(T);
  }
  return out;
}
function genKn(r, l) {
  var N = [2, 2, 3, 3, 4][l - 1], S = [1, 2, r.i(2, 3), 3, r.i(3, 4)][l - 1];
  var TY = [['both', 'same', 'diff', 'count'], ['is', 'same', 'diff', 'both'], ['is', 'same', 'diff', 'both', 'atl1'], ['is', 'same', 'diff', 'both', 'atl1', 'count'], ['is', 'same', 'diff', 'atl1', 'count', 'or', 'both']][l - 1];
  var nm = r.pick(KNAMES).slice(0, N), sts, sols;
  for (var tries = 0; tries < 800; tries++) {
    var spk = r.shuf(range(N)); sts = [];
    for (var s = 0; s < S; s++) {
      var sp = spk[s % N], ty = r.pick(TY), o = range(N).filter(function (i) { return i !== sp; }), st = { sp: sp, ty: ty };
      if (ty === 'is' || ty === 'both' || ty === 'or') { st.x = r.pick(o); st.k = r.chance(0.5); }
      else if (ty === 'count') st.k = r.i(0, N);
      else { var pr = r.shuf(range(N)); st.x = pr[0]; st.y = pr[1]; if (N === 2 || r.chance(0.4)) { st.x = sp; st.y = r.pick(o); } }
      sts.push(st);
    }
    sols = knSolutions(N, sts);
    if (sols.length !== 1) continue;
    var T = sols[0], nT = T.filter(Boolean).length;
    if ((nT === 0 || nT === N) && r.chance(0.8)) continue;
    if (sts.some(function (a, i) { return sts.some(function (b, j) { return j > i && JSON.stringify(a) === JSON.stringify(b); }); })) continue;
    break;
  }
  if (!sols || sols.length !== 1) { nm = KNAMES[0].slice(0, 2); N = 2; sts = [{ sp: 0, ty: 'both', x: 1 }]; sols = knSolutions(2, sts); }
  T = sols[0];
  var who = r.pick(range(N)), kind = function (b) { return b ? 'a truth-teller' : 'a liar'; };
  var lines = sts.map(function (st) { return nm[st.sp] + ' says: “' + knTxt(st, nm) + '”'; });
  return {
    in: 'kn', q: 'Everyone here is either a truth-teller, who always tells the truth, or a liar, who always lies. Who is which?', lines: lines,
    x: { people: nm }, a: T, st: sts,
    h: ['Pick one person and suppose they are a truth-teller, so what they say is true. Follow that through. If you reach a contradiction, they must be a liar.',
      nm[who] + ' must be ' + kind(T[who]) + ': if ' + nm[who] + ' were ' + kind(!T[who]) + ', the statements could not all fit together.'],
    s: nm.map(function (n, i) { return n + ' is ' + kind(T[i]); }).join(', ') + '. ' + sts.map(function (st) { var v = knSay(st, T); return nm[st.sp] + '\'s statement is ' + (v ? 'true' : 'false') + ', as ' + (v ? 'a truth-teller\'s' : 'a liar\'s') + ' must be.'; }).join(' '),
    tries: [1, 1, 2, 2, 3][l - 1]
  };
}

/* --- "All A are B": checked by trying every way the three groups could overlap --- */
var SYL_WORDS = ['blips', 'zorks', 'flims', 'grobs', 'quins', 'trels', 'vambs', 'wugs', 'snibs', 'droks', 'plonts', 'yeebs'];
var SYL = [
  { l: 1, p: [['all', 'A', 'B']], c: ['all', 'B', 'A'], e: 'All the {A} are inside the {B} group, but the {B} group could be bigger, with some {B} that are not {A}.' },
  { l: 1, p: [['no', 'A', 'B']], c: ['no', 'B', 'A'], e: 'If no {A} are {B}, the two groups never overlap, so no {B} are {A} either.' },
  { l: 1, p: [['some', 'A', 'B']], c: ['some', 'B', 'A'], e: 'At least one thing is in both groups, so some {B} are {A} too.' },
  { l: 1, p: [['all', 'A', 'B'], ['all', 'B', 'C']], c: ['all', 'A', 'C'], e: 'The {A} sit inside the {B}, and the {B} sit inside the {C}, so the {A} are inside the {C}.' },
  { l: 1, p: [['all', 'A', 'B'], ['all', 'B', 'C']], c: ['all', 'C', 'A'], e: 'The {A} are inside the {C}, but the {C} group can be much bigger, with members that are not {A}.' },
  { l: 2, p: [['all', 'A', 'B'], ['all', 'B', 'C']], c: ['some', 'C', 'A'], e: 'There is at least one of the {A}, and every one of the {A} is one of the {C}, so some {C} are {A}.' },
  { l: 2, p: [['all', 'A', 'B'], ['no', 'B', 'C']], c: ['no', 'A', 'C'], e: 'The {A} are inside the {B}, and the {B} never touch the {C}, so no {A} can be {C}.' },
  { l: 2, p: [['all', 'A', 'B'], ['no', 'B', 'C']], c: ['some', 'A', 'C'], e: 'The {A} are inside the {B}, which never touch the {C}. So no {A} are {C}, and the statement is false.' },
  { l: 2, p: [['some', 'A', 'B']], c: ['somenot', 'A', 'B'], e: 'Knowing some {A} are {B} tells you nothing about the rest: it could be that all the {A} are {B}.' },
  { l: 2, p: [['no', 'A', 'B'], ['all', 'C', 'B']], c: ['no', 'C', 'A'], e: 'The {C} sit inside the {B}, and the {B} never touch the {A}, so no {C} are {A}.' },
  { l: 3, p: [['all', 'A', 'B'], ['no', 'C', 'A']], c: ['no', 'C', 'B'], e: 'The {C} stay away from the {A}, but the {B} group is bigger than the {A}, so some {C} could still be {B}.' },
  { l: 3, p: [['some', 'A', 'B'], ['all', 'B', 'C']], c: ['some', 'A', 'C'], e: 'The {A} that are {B} are also {C} (all the {B} are {C}), so some {A} are {C}.' },
  { l: 3, p: [['some', 'A', 'B'], ['some', 'B', 'C']], c: ['some', 'A', 'C'], e: 'The {B} that are {A} and the {B} that are {C} might be completely different ones.' },
  { l: 3, p: [['all', 'A', 'B'], ['some', 'B', 'C']], c: ['some', 'A', 'C'], e: 'The {B} that are {C} might all be outside the {A} group.' },
  { l: 3, p: [['no', 'A', 'B'], ['no', 'B', 'C']], c: ['no', 'A', 'C'], e: 'The {A} and the {C} both avoid the {B}, but nothing stops the {A} and the {C} overlapping each other.' },
  { l: 3, p: [['all', 'A', 'B'], ['all', 'A', 'C']], c: ['some', 'B', 'C'], e: 'There is at least one of the {A}, and it is one of the {B} and one of the {C} at the same time.' },
  { l: 3, p: [['all', 'A', 'B'], ['all', 'C', 'B']], c: ['some', 'A', 'C'], e: 'The {A} and the {C} are both inside the {B}, but they could sit in different parts of it.' },
  { l: 4, p: [['all', 'A', 'B'], ['somenot', 'C', 'B']], c: ['somenot', 'C', 'A'], e: 'The {C} outside the {B} are also outside the {A} (the {A} are all inside the {B}), so some {C} are not {A}.' },
  { l: 4, p: [['somenot', 'A', 'B'], ['all', 'C', 'B']], c: ['somenot', 'A', 'C'], e: 'The {A} outside the {B} must also be outside the {C}, because the {C} sit inside the {B}.' },
  { l: 4, p: [['no', 'A', 'B'], ['some', 'C', 'A']], c: ['somenot', 'C', 'B'], e: 'The {C} that are {A} can\'t be {B}, so some {C} are not {B}.' },
  { l: 4, p: [['all', 'A', 'B'], ['somenot', 'C', 'A']], c: ['somenot', 'C', 'B'], e: 'Being outside the {A} doesn\'t put a {C} outside the {B}: the {B} group is bigger than the {A}.' },
  { l: 4, p: [['all', 'B', 'A'], ['no', 'C', 'A']], c: ['no', 'C', 'B'], e: 'The {B} sit inside the {A}, and the {C} never touch the {A}, so the {C} never touch the {B}.' },
  { l: 4, p: [['all', 'A', 'B'], ['no', 'B', 'C']], c: ['all', 'A', 'C'], e: 'No {A} can be {C} at all, and there is at least one of the {A}, so "All {A} are {C}" is false.' },
  { l: 5, p: [['some', 'A', 'B'], ['no', 'B', 'C']], c: ['somenot', 'A', 'C'], e: 'The {A} that are {B} can\'t be {C}, so some {A} are not {C}.' },
  { l: 5, p: [['all', 'A', 'B'], ['some', 'A', 'C']], c: ['some', 'B', 'C'], e: 'The {A} that are {C} are also {B}, so some {B} are {C}.' },
  { l: 5, p: [['somenot', 'A', 'B'], ['somenot', 'B', 'C']], c: ['somenot', 'A', 'C'], e: 'Two "some … not" statements don\'t link up: they could be about completely different members.' },
  { l: 5, p: [['no', 'A', 'B'], ['all', 'C', 'A']], c: ['some', 'C', 'B'], e: 'The {C} are inside the {A}, which never touch the {B}; there is at least one of the {C}, so "Some {C} are {B}" is false.' },
  { l: 5, p: [['all', 'A', 'B'], ['all', 'B', 'C']], c: ['somenot', 'A', 'C'], e: 'All the {A} are {C}, so there are no {A} outside the {C}.' },
  { l: 5, p: [['some', 'A', 'B'], ['all', 'A', 'C']], c: ['some', 'C', 'B'], e: 'The {A} that are {B} are also {C}, so some {C} are {B}.' },
  { l: 5, p: [['no', 'A', 'B'], ['some', 'B', 'C']], c: ['somenot', 'C', 'A'], e: 'The {C} that are {B} can\'t be {A}, so some {C} are not {A}.' }
];
var SETBIT = { A: 1, B: 2, C: 4 };
function sylHolds(st, m) {
  var X = SETBIT[st[1]], Y = SETBIT[st[2]], q = st[0];
  for (var rg = 1; rg < 8; rg++) if (m >> rg & 1) {
    var inX = !!(rg & X), inY = !!(rg & Y);
    if (q === 'all' && inX && !inY) return false;
    if (q === 'no' && inX && inY) return false;
    if (q === 'some' && inX && inY) return true;
    if (q === 'somenot' && inX && !inY) return true;
  }
  return q === 'all' || q === 'no';
}
// 'must', 'false' or 'either', assuming every group has at least one member.
function sylVerdict(f) {
  var t = 0, fa = 0;
  for (var m = 0; m < 256; m += 2) {
    var ok = [1, 2, 4].every(function (b) { for (var rg = 1; rg < 8; rg++) if ((m >> rg & 1) && (rg & b)) return true; return false; });
    if (!ok || !f.p.every(function (p) { return sylHolds(p, m); })) continue;
    if (sylHolds(f.c, m)) t++; else fa++;
  }
  return !t && !fa ? 'none' : !fa ? 'must' : !t ? 'false' : 'either';
}
function sylSay(st, W) {
  var a = W[st[1]], b = W[st[2]];
  return st[0] === 'all' ? 'All ' + a + ' are ' + b + '.' : st[0] === 'no' ? 'No ' + a + ' are ' + b + '.' : st[0] === 'some' ? 'Some ' + a + ' are ' + b + '.' : 'Some ' + a + ' are not ' + b + '.';
}
var SYL_OPTS = ['It must be true', 'It must be false', 'It could be true or false'];
function genSyl(r, l) {
  var pool = SYL.filter(function (f) { return f.l === l || (f.l === l - 1 && r.chance(0.3)); }); if (!pool.length) pool = SYL.filter(function (f) { return f.l <= l; });
  var f = r.pick(pool), w = r.shuf(SYL_WORDS), W = { A: w[0], B: w[1], C: w[2] }, v = sylVerdict(f), ai = { must: 0, false: 1, either: 2 }[v];
  var ps = r.shuf(f.p).map(function (p) { return sylSay(p, W); }), con = sylSay(f.c, W);
  return {
    in: 'mc', q: 'Each group has at least one member. Use only what these statements say, not what you know about the world.', lines: ps, ask: 'Is this true? ' + con,
    o: SYL_OPTS.slice(), a: ai, v: v,
    h: ['Draw a circle for each group. "All X are Y" puts the X circle inside Y. "No X are Y" keeps them apart. "Some X are Y" means they overlap.',
      'Can you draw the circles so the statements are true but "' + con.replace(/\.$/, '') + '" is false? And so it is true? If you can do both, it isn\'t certain.'],
    s: SYL_OPTS[ai] + '. ' + f.e.replace(/\{([ABC])\}/g, function (m, k) { return W[k]; }), tries: 1
  };
}

/* ================= SPATIAL ================= */

/* --- shapes made of squares: turned (rotated) or flipped (mirrored)? --- */
function pnorm(cells) {
  var mx = Infinity, my = Infinity; cells.forEach(function (c) { mx = Math.min(mx, c[0]); my = Math.min(my, c[1]); });
  return cells.map(function (c) { return [c[0] - mx, c[1] - my]; }).sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
}
function pkey(cells) { return pnorm(cells).map(function (c) { return c[0] + ',' + c[1]; }).join(';'); }
function prot(cells) { return pnorm(cells.map(function (c) { return [-c[1], c[0]]; })); }   // a quarter turn clockwise (y points down)
function pflip(cells) { return pnorm(cells.map(function (c) { return [-c[0], c[1]]; })); }
function prots(cells) { var o = [pnorm(cells)]; for (var i = 1; i < 4; i++) o.push(prot(o[i - 1])); return o; }
function pconnected(cells) {
  var set = {}, seen = {}, st = [cells[0]]; cells.forEach(function (c) { set[c[0] + ',' + c[1]] = 1; }); seen[cells[0][0] + ',' + cells[0][1]] = 1;
  var n = 1; while (st.length) { var c = st.pop(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var k = (c[0] + d[0]) + ',' + (c[1] + d[1]); if (set[k] && !seen[k]) { seen[k] = 1; n++; st.push([c[0] + d[0], c[1] + d[1]]); } }); }
  return n === cells.length;
}
function pgrow(r, n) {
  var cells = [[0, 0]], set = { '0,0': 1 };
  while (cells.length < n) { var c = r.pick(cells), d = r.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]), x = c[0] + d[0], y = c[1] + d[1]; if (!set[x + ',' + y]) { set[x + ',' + y] = 1; cells.push([x, y]); } }
  return pnorm(cells);
}
function pmove(r, cells) {
  for (var t = 0; t < 50; t++) {
    var i = r.i(0, cells.length - 1), rest = cells.filter(function (c, j) { return j !== i; });
    if (!pconnected(rest)) continue;
    var c = r.pick(rest), d = r.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]), nc = [c[0] + d[0], c[1] + d[1]];
    if (rest.some(function (x) { return x[0] === nc[0] && x[1] === nc[1]; }) || (nc[0] === cells[i][0] && nc[1] === cells[i][1])) continue;
    return pnorm(rest.concat([nc]));
  }
  return null;
}
function asciiShape(cells) {
  var c = pnorm(cells), w = 0, h = 0; c.forEach(function (x) { w = Math.max(w, x[0] + 1); h = Math.max(h, x[1] + 1); });
  var rows = []; for (var y = 0; y < h; y++) { var s = ''; for (var x = 0; x < w; x++) s += c.some(function (q) { return q[0] === x && q[1] === y; }) ? '#' : '.'; rows.push(s); }
  return rows.join('\n');
}
var TURN = ['not turned', 'a quarter turn clockwise', 'half a turn', 'a quarter turn anticlockwise'];
function genRot(r, l) {
  var n = [5, 5, 6, 7, 8][l - 1], nOpt = l >= 4 ? 5 : 4, odd = l >= 3 && r.chance(0.5), S, R, Rk, M, Mk;
  for (var t = 0; t < 200; t++) {
    S = pgrow(r, n); R = prots(S); Rk = R.map(pkey); M = prots(pflip(S)); Mk = M.map(pkey);
    var distinctR = Rk.filter(function (k, i) { return Rk.indexOf(k) === i; }).length;
    if (Mk.some(function (k) { return Rk.indexOf(k) >= 0; })) continue;   // must be different from its mirror image
    if (odd && distinctR < nOpt - 1) continue;
    if (!odd && distinctR < 2) continue;
    break;
  }
  var opts = [], ai, why = [], seen = {};
  function add(c, tag) { var k = pkey(c); if (seen[k]) return false; seen[k] = 1; opts.push({ c: c, tag: tag }); return true; }
  if (odd) {
    r.shuf([0, 1, 2, 3]).forEach(function (i) { if (opts.length < nOpt - 1) add(R[i], 'turn' + i); });
    add(r.pick(M), 'flip');
  } else {
    var ks = r.shuf([1, 2, 3]).filter(function (i) { return Rk[i] !== Rk[0]; }), k = ks[0];
    seen[Rk[0]] = 1; add(R[k], 'turn' + k);
    var mir = r.shuf([0, 1, 2, 3]); mir.forEach(function (i) { if (opts.length < (l === 1 ? 3 : nOpt)) add(M[i], 'flip'); });
    for (var g = 0; g < 60 && opts.length < nOpt; g++) { var d = pmove(r, S); if (d && Rk.indexOf(pkey(d)) < 0 && Mk.indexOf(pkey(d)) < 0) add(prots(d)[r.i(0, 3)], 'other'); }
  }
  opts = r.shuf(opts);
  ai = opts.map(function (o) { return o.tag; }).indexOf(odd ? 'flip' : opts.filter(function (o) { return /^turn/.test(o.tag); })[0].tag);
  var wrong = range(opts.length).filter(function (i) { return i !== ai; }), el = r.pick(wrong), tagOf = function (i) { return opts[i].tag; };
  var two = r.shuf(wrong).slice(0, 2).sort(), hint2 = odd ? 'Options ' + letter(two[0]) + ' and ' + letter(two[1]) + ' are the same shape turned round, so neither is the flipped one.'
    : 'Option ' + letter(el) + (tagOf(el) === 'flip' ? ' is a mirror image, so it can\'t be the answer.' : ' is a different shape, so it can\'t be the answer.');
  var ans = odd ? 'Option ' + letter(ai) + ' is flipped: it is a mirror image, and no amount of turning can make it. The others are the shape turned.'
    : 'Option ' + letter(ai) + ' is the shape turned ' + TURN[+opts[ai].tag.slice(4)] + '. ' + (opts.some(function (o) { return o.tag === 'other'; }) ? 'The others are mirror images or different shapes.' : 'The others are mirror images.');
  return {
    in: 'mc', q: odd ? (nOpt - 1 === 3 ? 'Three' : 'Four') + ' of these are the same shape, just turned round. One has been flipped over. Which one is flipped?' : 'Which option is this shape turned round (not flipped over)?',
    fig: odd ? null : { type: 'poly', cells: S }, base: S, odd: odd, o: opts.map(function (o) { return { fig: { type: 'poly', cells: o.c }, alt: 'shape ' + asciiShape(o.c).replace(/\n/g, '/') }; }), a: ai,
    h: ['Turning keeps a shape the same way round; flipping makes its mirror image. Pick a distinctive part, like a corner or a square that sticks out, and follow it as you turn the shape in your head.', hint2],
    s: ans, tries: nOpt >= 5 ? 2 : 1,
    txt: (odd ? '' : 'Shape:\n' + asciiShape(S) + '\n') + opts.map(function (o, i) { return 'Option ' + letter(i) + ':\n' + asciiShape(o.c); }).join('\n')
  };
}

/* --- cube nets: each net is folded in code by rolling a cube across it --- */
var ROLL = { E: function (o) { return { D: o.E, E: o.U, U: o.W, W: o.D, N: o.N, S: o.S }; }, W: function (o) { return { D: o.W, W: o.U, U: o.E, E: o.D, N: o.N, S: o.S }; },
  N: function (o) { return { D: o.N, N: o.U, U: o.S, S: o.D, E: o.E, W: o.W }; }, S: function (o) { return { D: o.S, S: o.U, U: o.N, N: o.D, E: o.E, W: o.W }; } };
var OPP = [1, 0, 3, 2, 5, 4];
// The cube face each square lands on (0–5; 0/1, 2/3 and 4/5 are opposite), or null if two squares land on the same face.
function fold(cells) {
  var at = {}, lab = {}, q = [[cells[0], { D: 0, U: 1, N: 2, S: 3, E: 4, W: 5 }]];
  cells.forEach(function (c) { at[c[0] + ',' + c[1]] = 1; });
  lab[cells[0][0] + ',' + cells[0][1]] = 0;
  while (q.length) {
    var cur = q.shift(), c = cur[0], o = cur[1];
    [['E', 1, 0], ['W', -1, 0], ['N', 0, -1], ['S', 0, 1]].forEach(function (d) {
      var k = (c[0] + d[1]) + ',' + (c[1] + d[2]); if (!at[k] || k in lab) return;
      var no = ROLL[d[0]](o); lab[k] = no.D; q.push([[c[0] + d[1], c[1] + d[2]], no]);
    });
  }
  var out = cells.map(function (c) { return lab[c[0] + ',' + c[1]]; });
  return out.filter(function (x, i) { return out.indexOf(x) === i; }).length === 6 ? out : null;
}
function canon(cells) { var best = null, s = pnorm(cells); [s, pflip(s)].forEach(function (b) { prots(b).forEach(function (x) { var k = pkey(x); if (best === null || k < best) best = k; }); }); return best; }
var HEX = null;
function hexominoes() {
  if (HEX) return HEX;
  var cur = {}; cur[pkey([[0, 0]])] = [[0, 0]];
  for (var n = 2; n <= 6; n++) {
    var nx = {};
    Object.keys(cur).forEach(function (k) { var cs = cur[k]; cs.forEach(function (c) { [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var x = c[0] + d[0], y = c[1] + d[1]; if (cs.some(function (z) { return z[0] === x && z[1] === y; })) return; var nc = pnorm(cs.concat([[x, y]])), ck = canon(nc); if (!nx[ck]) nx[ck] = nc; }); }); });
    cur = nx;
  }
  var all = Object.keys(cur).sort().map(function (k) { return cur[k]; });
  HEX = { all: all, nets: all.filter(function (c) { return fold(c); }), bad: all.filter(function (c) { return !fold(c); }) };
  return HEX;
}
function has2x2(cells) { var s = {}; cells.forEach(function (c) { s[c[0] + ',' + c[1]] = 1; }); return cells.some(function (c) { return s[(c[0] + 1) + ',' + c[1]] && s[c[0] + ',' + (c[1] + 1)] && s[(c[0] + 1) + ',' + (c[1] + 1)]; }); }
function longRow(cells) { var best = 1; cells.forEach(function (c) { [[1, 0], [0, 1]].forEach(function (d) { var n = 1; while (cells.some(function (z) { return z[0] === c[0] + d[0] * n && z[1] === c[1] + d[1] * n; })) n++; best = Math.max(best, n); }); }); return best; }
function orient(r, cells) { var c = r.chance(0.5) ? pflip(cells) : pnorm(cells); return prots(c)[r.i(0, 3)]; }
function genNet(r, l) {
  var H = hexominoes(), notQ = l >= 4, nOpt = l === 3 || l === 5 ? 5 : 4;
  var easyBad = H.bad.filter(function (c) { return has2x2(c) || longRow(c) >= 5; }), hardBad = H.bad.filter(function (c) { return !has2x2(c) && longRow(c) < 5; });
  var picks = [];
  if (!notQ) {
    picks.push({ c: r.pick(H.nets), ok: 1 });
    var badPool = l === 1 ? r.shuf(easyBad).slice(0, 2).concat(r.shuf(hardBad).slice(0, 1)) : r.shuf(hardBad).slice(0, 3).concat(r.shuf(easyBad).slice(0, 2));
    badPool.slice(0, nOpt - 1).forEach(function (c) { picks.push({ c: c, ok: 0 }); });
  } else {
    r.shuf(H.nets).slice(0, nOpt - 1).forEach(function (c) { picks.push({ c: c, ok: 1 }); });
    picks.push({ c: r.pick(hardBad), ok: 0 });
  }
  picks = r.shuf(picks).map(function (p) { return { c: orient(r, p.c), ok: p.ok }; });
  var ai = picks.map(function (p) { return p.ok; }).indexOf(notQ ? 0 : 1);
  var el = r.pick(range(picks.length).filter(function (i) { return i !== ai; })), elc = picks[el].c;
  var h2 = notQ ? 'Option ' + letter(el) + ' does fold into a cube, so it isn\'t the answer.'
    : 'Option ' + letter(el) + ' can\'t be it: ' + (has2x2(elc) ? 'four squares in a 2 × 2 block would overlap at one corner.' : longRow(elc) >= 5 ? 'five squares in a row would wrap round onto each other.' : 'two of its squares would end up on the same face.');
  return {
    in: 'mc', q: notQ ? 'All but one of these fold up into a cube. Which one does NOT?' : 'Which of these flat shapes folds up into a cube?',
    o: picks.map(function (p) { return { fig: { type: 'poly', cells: p.c }, alt: 'net ' + asciiShape(p.c).replace(/\n/g, '/') }; }), a: ai,
    h: ['Imagine one square as the bottom of a box, and fold the squares next to it up. Every square must land on a different face of the cube.', h2],
    s: 'Option ' + letter(ai) + (notQ ? ' does not fold into a cube: two of its squares would land on the same face.' : ' folds into a cube: each of its six squares lands on a different face.') + ' Watch for 2 × 2 blocks and rows of five: they never work.',
    tries: nOpt >= 5 ? 2 : 1, txt: picks.map(function (p, i) { return 'Option ' + letter(i) + ':\n' + asciiShape(p.c); }).join('\n')
  };
}
function genOpp(r, l) {
  var H = hexominoes(), pool = H.nets.filter(function (c) { return l <= 3 ? longRow(c) >= 4 : longRow(c) <= 3; });
  if (!pool.length) pool = H.nets;
  var cells = orient(r, r.pick(pool)), f = fold(cells), nums = r.shuf([1, 2, 3, 4, 5, 6]), ix = r.i(0, 5);
  var oppIx = f.indexOf(OPP[f[ix]]), X = nums[ix], Y = nums[oppIx], others = nums.filter(function (n) { return n !== X; }).sort();
  var nb = []; cells.forEach(function (c, i) { if (i !== ix && Math.abs(c[0] - cells[ix][0]) + Math.abs(c[1] - cells[ix][1]) === 1) nb.push(nums[i]); });
  var pairs = []; [0, 2, 4].forEach(function (fc) { var a = nums[f.indexOf(fc)], b = nums[f.indexOf(fc + 1)]; if (a !== X && b !== X) pairs.push(Math.min(a, b) + ' & ' + Math.max(a, b)); });
  return {
    in: 'mc', q: 'This net is folded into a cube. Which number ends up opposite ' + X + '?',
    fig: { type: 'poly', cells: cells, labels: nums }, o: others.map(String), a: others.indexOf(Y),
    h: ['Squares that share an edge in the net end up next to each other on the cube, so they can\'t be opposite. In a straight line of three squares, the two end squares end up opposite each other.',
      nb.length ? 'So it isn\'t ' + listAnd(nb.sort().map(String)).replace(' and ', ' or ') + ': ' + (nb.length > 1 ? 'they touch' : 'it touches') + ' ' + X + ' in the net.' : 'Try folding the squares one at a time around ' + X + '.'],
    s: X + ' is opposite ' + Y + '. The other opposite pairs are ' + listAnd(pairs) + '.', tries: 2,
    txt: 'Net (numbers on the squares):\n' + (function () { var c = pnorm(cells), w = 0, h = 0; c.forEach(function (x) { w = Math.max(w, x[0] + 1); h = Math.max(h, x[1] + 1); }); var o = []; for (var y = 0; y < h; y++) { var s = ''; for (var x = 0; x < w; x++) { var k = -1; cells.forEach(function (q, i) { if (q[0] === x && q[1] === y) k = i; }); s += k >= 0 ? nums[k] : '.'; } o.push(s); } return o.join('\n'); })()
  };
}

/* ================= NUMBERS ================= */

/* --- make the target: every way of combining the numbers is tried, with exact fractions --- */
function allWays(nums) {
  var out = {};
  function rec(items) {
    if (items.length === 1) { var it = items[0], k = it.v[0] + '/' + it.v[1]; (out[k] = out[k] || []).push(it); return; }
    for (var i = 0; i < items.length; i++) for (var j = i + 1; j < items.length; j++) {
      var a = items[i], b = items[j], rest = items.filter(function (x, z) { return z !== i && z !== j; });
      combos(a, b).forEach(function (c) { rec(rest.concat([c])); });
    }
  }
  rec(nums.map(function (n) { return { v: fr(n), e: String(n), p: 3, fr: false, dv: false, st: [] }; }));
  return out;
}
function wrapE(x, need) { return x.p < need ? '(' + x.e + ')' : x.e; }
function combos(a, b) {
  var o = [], mk = function (v, e, p, op, x, y) {
    if (!v) return;
    var step = x.e.replace(/^\((.*)\)$/, '$1');
    o.push({ v: v, e: e, p: p, fr: a.fr || b.fr || v[1] !== 1, dv: a.dv || b.dv || op === '÷', st: a.st.concat(b.st, [wrapE(x, 3) + ' ' + op + ' ' + wrapE(y, 3) + ' = ' + (v[1] === 1 ? v[0] : v[0] + '/' + v[1])]), top: op });
  };
  var lo = a.e < b.e ? a : b, hi = lo === a ? b : a;
  mk(fadd(a.v, b.v), wrapE(hi, 1) + ' + ' + wrapE(lo, 1), 1, '+', hi, lo);
  mk(fmul(a.v, b.v), wrapE(hi, 2) + ' × ' + wrapE(lo, 2), 2, '×', hi, lo);
  mk(fsub(a.v, b.v), wrapE(a, 1) + ' − ' + wrapE(b, 2), 1, '−', a, b);
  mk(fsub(b.v, a.v), wrapE(b, 1) + ' − ' + wrapE(a, 2), 1, '−', b, a);
  mk(fdiv(a.v, b.v), wrapE(a, 2) + ' ÷ ' + wrapE(b, 3), 2, '÷', a, b);
  mk(fdiv(b.v, a.v), wrapE(b, 2) + ' ÷ ' + wrapE(a, 3), 2, '÷', b, a);
  return o;
}
function waysTo(nums, target) { var w = allWays(nums)[target + '/1'] || [], seen = {}; return w.filter(function (x) { if (seen[x.e]) return false; seen[x.e] = 1; return true; }); }
var M24_HARD = [[1, 3, 4, 6], [1, 4, 5, 6], [1, 5, 5, 5], [3, 3, 7, 7], [3, 3, 8, 8], [1, 6, 6, 8], [4, 4, 7, 7], [2, 5, 5, 10], [2, 2, 11, 11], [2, 3, 5, 12], [1, 2, 7, 7], [5, 5, 7, 11], [1, 8, 12, 12]];
function genM24(r, l) {
  var nums, target = 24, ways, t;
  if (l === 1) {
    for (t = 0; t < 300; t++) {
      nums = [r.i(1, 9), r.i(2, 9), r.i(2, 9)];
      var all = allWays(nums), ok = Object.keys(all).filter(function (k) { var p = k.split('/'), n = +p[0]; return p[1] === '1' && n >= 10 && n <= 36 && n !== nums[0] + nums[1] + nums[2] && all[k].some(function (x) { return !x.dv && !x.fr; }); });
      if (ok.length) { target = +r.pick(ok).split('/')[0]; break; }
    }
  } else if (l === 5) {
    var hard = M24_HARD.filter(function (s) { var w = waysTo(s, 24); return w.length && w.every(function (x) { return x.fr; }); });
    nums = r.pick(hard).slice();
  } else {
    for (t = 0; t < 400; t++) {
      nums = l === 4 ? [r.i(1, 10), r.i(1, 10), r.i(1, 10), r.i(1, 10)] : [r.i(1, 9), r.i(1, 9), r.i(1, 9), r.i(1, 9)];
      ways = waysTo(nums, 24); var plain = ways.filter(function (x) { return !x.fr; });
      if (l === 2 && ways.length >= 6 && ways.some(function (x) { return !x.fr && !x.dv; })) break;
      if (l === 3 && ways.length >= 2 && ways.length <= 5 && plain.length) break;
      if (l === 4 && ways.length && (ways.length <= 2 || ways.every(function (x) { return x.dv; }))) break;
    }
  }
  if (!waysTo(nums, target).length) { nums = [1, 2, 3, 4]; target = 24; }
  nums = r.shuf(nums); ways = waysTo(nums, target);
  var best = ways.filter(function (x) { return !x.fr && !x.dv; })[0] || ways.filter(function (x) { return !x.fr; })[0] || ways[0];
  var lastTip = { '×': 'Try making ' + target + ' by multiplying two numbers' + (target === 24 ? ', such as 4 × 6 or 3 × 8.' : '.'), '+': 'Try making ' + target + ' by adding two parts' + (target === 24 ? ', such as 20 + 4.' : '.'),
    '−': 'Try making a number bigger than ' + target + ', then taking away the difference.', '÷': 'Try dividing: ' + (target === 24 ? '24 can be 48 ÷ 2, or even 6 ÷ ¼.' : 'make a bigger number and share it out.') }[best.top];
  return {
    in: 'expr', q: 'Use each number exactly once, with + − × ÷ and brackets, to make ' + target + '.', big: nums.join('   ') + '   →   ' + target, x: { nums: nums, target: target }, a: best.e,
    h: [lastTip, 'One way starts with ' + best.st[0] + '.'],
    s: 'One answer: ' + best.e + ' = ' + target + '.' + (ways.length > 1 ? ' There ' + (ways.length === 2 ? 'is another way' : 'are other ways') + ' too.' : '') + (best.fr ? ' This one needs a fraction along the way, which is what makes it hard.' : ''), tries: 3, n: ways.length
  };
}
// Reads an answer such as "(8 − 2) × (7 − 3)". Returns { v, used } or { err }.
function parseExpr(str) {
  var s = String(str || '').replace(/[×xX*]/g, '*').replace(/[÷:]/g, '/').replace(/[−–—]/g, '-').replace(/[\[{]/g, '(').replace(/[\]}]/g, ')').replace(/\s+/g, ''), i = 0, used = [];
  function number() { var m = /^\d+/.exec(s.slice(i)); if (!m) throw new Error('n'); i += m[0].length; used.push(Number(m[0])); return fr(Number(m[0])); }
  function factor() { if (s.charAt(i) === '(') { i++; var v = expr(); if (s.charAt(i) !== ')') throw new Error('p'); i++; return v; } return number(); }
  function term() { var v = factor(); while (s.charAt(i) === '*' || s.charAt(i) === '/') { var op = s.charAt(i++), w = factor(); v = op === '*' ? fmul(v, w) : fdiv(v, w); if (!v) throw new Error('z'); } return v; }
  function expr() { var v = term(); while (s.charAt(i) === '+' || s.charAt(i) === '-') { var op = s.charAt(i++), w = term(); v = op === '+' ? fadd(v, w) : fsub(v, w); } return v; }
  if (!s) return { err: 'Type a calculation first.' };
  try { var v = expr(); if (i !== s.length) return { err: 'Use only the numbers, + − × ÷ and brackets.' }; return { v: v, used: used }; }
  catch (e) { return { err: e.message === 'z' ? 'That divides by zero.' : e.message === 'p' ? 'A bracket is missing.' : 'Use only the numbers, + − × ÷ and brackets.' }; }
}

/* --- number grids (like KenKen): checked to have exactly one answer; if not, a square is given away until it does --- */
function kkCheckCage(c, grid, n) {
  var vals = c.cells.map(function (i) { return grid[i]; }), f = vals.filter(Boolean), full = f.length === vals.length;
  if (c.op === '') return !full || vals[0] === c.t;
  if (c.op === '+') { var s = f.reduce(function (a, b) { return a + b; }, 0), rem = vals.length - f.length; return full ? s === c.t : s + rem <= c.t && s + rem * n >= c.t; }
  if (c.op === '×') { var p = f.reduce(function (a, b) { return a * b; }, 1); return full ? p === c.t : c.t % p === 0; }
  if (!full) return true;
  var hi = Math.max(vals[0], vals[1]), lo = Math.min(vals[0], vals[1]);
  return c.op === '−' ? hi - lo === c.t : hi === lo * c.t;
}
function kkSolve(n, cages, limit) {
  var cageOf = [], grid = [], rowM = [], colM = [], sols = [];
  cages.forEach(function (c, ci) { c.cells.forEach(function (i) { cageOf[i] = ci; }); });
  for (var i = 0; i < n * n; i++) grid.push(0); for (i = 0; i < n; i++) { rowM.push(0); colM.push(0); }
  (function rec(k) {
    if (sols.length >= limit) return;
    if (k === n * n) { sols.push(grid.slice()); return; }
    var ri = Math.floor(k / n), ci = k % n;
    for (var v = 1; v <= n; v++) {
      var bit = 1 << v; if (rowM[ri] & bit || colM[ci] & bit) continue;
      grid[k] = v; rowM[ri] |= bit; colM[ci] |= bit;
      if (kkCheckCage(cages[cageOf[k]], grid, n)) rec(k + 1);
      grid[k] = 0; rowM[ri] &= ~bit; colM[ci] &= ~bit;
      if (sols.length >= limit) return;
    }
  })(0);
  return sols;
}
function genKk(r, l) {
  var n = [3, 4, 4, 4, 5][l - 1], maxSz = [2, 3, 3, 3, 4][l - 1], OPS = [['+'], ['+', '−'], ['+', '−', '×'], ['+', '−', '×', '÷'], ['+', '−', '×', '÷']][l - 1];
  var rows = r.shuf(range(n)), cols = r.shuf(range(n)), syms = r.shuf(range(n)), sol = [], i, j;
  for (i = 0; i < n; i++) for (j = 0; j < n; j++) sol.push(syms[(rows[i] + cols[j]) % n] + 1);
  var id = range(n * n), find = function (x) { while (id[x] !== x) x = id[x] = id[id[x]]; return x; }, size = range(n * n).map(function () { return 1; }), edges = [];
  for (i = 0; i < n; i++) for (j = 0; j < n; j++) { if (j < n - 1) edges.push([i * n + j, i * n + j + 1]); if (i < n - 1) edges.push([i * n + j, (i + 1) * n + j]); }
  r.shuf(edges).forEach(function (e) { var a = find(e[0]), b = find(e[1]); if (a !== b && size[a] + size[b] <= maxSz && r.f() < 0.8) { id[b] = a; size[a] += size[b]; } });
  var groups = {}; for (i = 0; i < n * n; i++) (groups[find(i)] = groups[find(i)] || []).push(i);
  function mkCage(cells) {
    var v = cells.map(function (c) { return sol[c]; }), c = { cells: cells.slice().sort(function (a, b) { return a - b; }) };
    if (cells.length === 1) { c.op = ''; c.t = v[0]; return c; }
    var hi = Math.max.apply(null, v), lo = Math.min.apply(null, v), opts = OPS.filter(function (o) { return cells.length === 2 ? (o !== '÷' || hi % lo === 0) : (o === '+' || o === '×'); });
    if (cells.length === 2 && opts.indexOf('÷') >= 0 && r.chance(0.5)) c.op = '÷'; else c.op = r.pick(opts);
    c.t = c.op === '+' ? v.reduce(function (a, b) { return a + b; }, 0) : c.op === '×' ? v.reduce(function (a, b) { return a * b; }, 1) : c.op === '−' ? hi - lo : hi / lo;
    return c;
  }
  function parts(cells) {   // split a set of cells into the pieces that still touch
    var left = cells.slice(), out = [];
    while (left.length) { var st = [left.shift()], comp = []; while (st.length) { var x = st.pop(); comp.push(x); left.slice().forEach(function (y) { var ax = Math.floor(x / n), bx = x % n, ay = Math.floor(y / n), by = y % n; if (Math.abs(ax - ay) + Math.abs(bx - by) === 1) { left.splice(left.indexOf(y), 1); st.push(y); } }); } out.push(comp); }
    return out;
  }
  var cages = Object.keys(groups).map(function (k) { return mkCage(groups[k]); });
  for (var guard = 0; guard < n * n; guard++) {
    var s2 = kkSolve(n, cages, 2); if (s2.length === 1) break;
    var diff = range(n * n).filter(function (x) { return s2[0][x] !== s2[1][x]; }), cell = r.pick(diff), ci = -1;
    cages.forEach(function (c, z) { if (c.cells.indexOf(cell) >= 0) ci = z; });
    var rest = cages[ci].cells.filter(function (x) { return x !== cell; });
    cages.splice(ci, 1); cages.push(mkCage([cell])); parts(rest).forEach(function (p) { cages.push(mkCage(p)); });
  }
  cages.sort(function (a, b) { return a.cells[0] - b.cells[0]; });
  var given = []; cages.forEach(function (c) { if (c.op === '') given.push(c.cells[0]); });
  var free = range(n * n).filter(function (x) { return given.indexOf(x) < 0; }), hc = r.pick(free.length ? free : [0]);
  var lbl = function (c) { return c.t + c.op; };
  return {
    in: 'kk', q: 'Fill the grid so each row and each column has every number from 1 to ' + n + ' once. Each outlined cage shows a target and a sign: ' +
      listAnd(OPS.map(function (o) { return { '+': '"' + (n + 2) + '+" means its numbers add up to ' + (n + 2), '−': '"1−" means one number is 1 more than the other', '×': '"' + 2 * n + '×" means they multiply to ' + 2 * n, '÷': '"2÷" means one is double the other' }[o]; })) + '. A cage with one square just gives you its number.',
    x: { n: n, cages: cages, given: given }, a: sol,
    h: ['Cages with a single square are given. Then look for a cage with only one possible pair: in a ' + n + ' × ' + n + ' grid, ' + (n >= 4 ? '"3÷" can only be 1 and 3, and "7+" in two squares can only be 3 and 4.' : '"5+" in two squares can only be 2 and 3.'),
      'Here is one: row ' + (Math.floor(hc / n) + 1) + ', column ' + (hc % n + 1) + ' is ' + sol[hc] + '.'],
    s: 'The finished grid, row by row: ' + range(n).map(function (i) { return sol.slice(i * n, i * n + n).join(' '); }).join(' / ') + '.', tries: 3,
    txt: 'Grid ' + n + '×' + n + '. Cages (row, column from 1): ' + cages.map(function (c) { return lbl(c) + ' in ' + c.cells.map(function (x) { return 'r' + (Math.floor(x / n) + 1) + 'c' + (x % n + 1); }).join(' '); }).join('; ')
  };
}

/* --- 60-second sprints --- */
function sprintQ(r, l) {
  var a, b, t;
  switch (l) {
    case 1: t = r.pick(['add', 'sub', 'mul', 'mul']);
      if (t === 'add') { a = r.i(10, 89); b = r.i(2, Math.min(40, 100 - a)); return { q: a + ' + ' + b, a: a + b }; }
      if (t === 'sub') { a = r.i(20, 99); b = r.i(2, 19); return { q: a + ' − ' + b, a: a - b }; }
      a = r.i(2, 10); b = r.i(2, 10); return { q: a + ' × ' + b, a: a * b };
    case 2: t = r.pick(['add', 'sub', 'mul', 'div']);
      if (t === 'add') { a = r.i(15, 79); b = r.i(15, 99 - a + 20); return { q: a + ' + ' + b, a: a + b }; }
      if (t === 'sub') { a = r.i(40, 99); b = r.i(11, a - 5); return { q: a + ' − ' + b, a: a - b }; }
      a = r.i(3, 12); b = r.i(3, 12); return t === 'mul' ? { q: a + ' × ' + b, a: a * b } : { q: a * b + ' ÷ ' + a, a: b };
    case 3: t = r.pick(['sq', 'pct', 'half', 'x11']);
      if (t === 'sq') { a = r.i(4, 15); return { q: a + '²', a: a * a }; }
      if (t === 'pct') { var p = r.pick([10, 25, 50, 20]); a = r.i(2, 20) * (p === 25 ? 4 : p === 20 ? 5 : 10); return { q: p + '% of ' + a, a: a * p / 100 }; }
      if (t === 'half') { a = r.i(51, 499) * 2; return r.chance(0.5) ? { q: 'half of ' + a, a: a / 2 } : { q: 'double ' + a / 2, a: a }; }
      a = r.i(12, 45); return { q: a + ' × 11', a: a * 11 };
    case 4: t = r.pick(['m21', 'frac', 'dec', 'negs']);
      if (t === 'm21') { a = r.i(13, 49); b = r.i(3, 9); return { q: a + ' × ' + b, a: a * b }; }
      if (t === 'frac') { var d = r.pick([3, 4, 5, 8]), nn = r.i(1, d - 1); while (gcd(nn, d) !== 1) nn = r.i(1, d - 1); a = d * r.i(3, 15); return { q: nn + '/' + d + ' of ' + a, a: a / d * nn }; }
      if (t === 'dec') { a = r.i(1, 19) / 10; b = r.i(5, 95) / 100; return { q: num(a) + ' + ' + num(b), a: Math.round((a + b) * 100) / 100 }; }
      a = r.i(2, 15); b = r.i(5, 20); return r.chance(0.5) ? { q: '−' + a + ' + ' + b, a: b - a } : { q: a + ' − ' + (a + b), a: -b };
    default: t = r.pick(['m22', 'pct', 'root', 'pow', 'negm']);
      if (t === 'm22') { a = r.i(11, 29); b = r.i(11, 19); return { q: a + ' × ' + b, a: a * b }; }
      if (t === 'pct') { var p2 = r.i(1, 19) * 5; a = r.i(2, 20) * 20; return { q: p2 + '% of ' + a, a: a * p2 / 100 }; }
      if (t === 'root') { a = r.i(11, 25); return { q: '√' + a * a, a: a }; }
      if (t === 'pow') { return r.chance(0.6) ? (a = r.i(5, 12), { q: '2^' + a, a: Math.pow(2, a) }) : (a = r.i(2, 6), { q: '3^' + a, a: Math.pow(3, a) }); }
      a = r.i(3, 12); b = r.i(3, 12); return r.chance(0.5) ? { q: '−' + a + ' × −' + b, a: a * b } : { q: '−' + a * b + ' ÷ ' + a, a: -b };
  }
}

/* ================= CODE-BREAKING ================= */
function score(g, c) {   // [right digit, right place] and [right digit, wrong place]; repeats allowed
  var right = 0, tot = 0, cg = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], cc = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (var i = 0; i < g.length; i++) { var a = g.charCodeAt(i) - 48, b = c.charCodeAt(i) - 48; if (a === b) right++; cg[a]++; cc[b]++; }
  for (var d = 0; d < 10; d++) tot += cg[d] < cc[d] ? cg[d] : cc[d];
  return [right, tot - right];
}
var CODES = {};
function codes(m, digits, rep) {
  var key = m + ':' + digits + ':' + (rep ? 1 : 0); if (CODES[key]) return CODES[key];
  var out = [];
  (function rec(s) { if (s.length === m) return out.push(s); for (var i = 0; i < digits.length; i++) { var d = digits.charAt(i); if (!rep && s.indexOf(d) >= 0) continue; rec(s + d); } })('');
  return (CODES[key] = out);
}
function fbText(f) {
  if (!f[0] && !f[1]) return 'Nothing is correct.';
  var p = [];
  if (f[0]) p.push(cap(WORD[f[0]]) + ' number' + (f[0] > 1 ? 's are' : ' is') + ' correct and in the right place');
  if (f[1]) p.push((f[0] ? WORD[f[1]] : cap(WORD[f[1]])) + ' number' + (f[1] > 1 ? 's are' : ' is') + ' correct but in the wrong place');
  return p.join('; ') + '.';
}
function genLock(r, l) {
  var m = [3, 3, 4, 4, 4][l - 1], maxC = [5, 5, 6, 6, 7][l - 1], needNothing = l <= 3, U = codes(m, '0123456789', false), secret, clues;
  for (var t = 0; t < 40; t++) {
    secret = r.pick(U); clues = []; var rem = U;
    if (needNothing) { var miss = r.shuf('0123456789'.split('').filter(function (d) { return secret.indexOf(d) < 0; })).slice(0, m).join(''); clues.push({ g: miss, f: [0, 0] }); rem = rem.filter(function (c) { return score(miss, c).join() === '0,0'; }); }
    while (rem.length > 1 && clues.length < maxC + 3) {
      var best = null;
      for (var s = 0; s < 40; s++) {
        var g = r.pick(U), f = score(g, secret);
        if (f[0] + f[1] === 0 && (!needNothing || clues.length)) continue;
        if (f[0] + f[1] > Math.min(2, m - 1) && r.chance(0.7)) continue;
        var nr = rem.filter(function (c) { var x = score(g, c); return x[0] === f[0] && x[1] === f[1]; });
        if (nr.length < rem.length && (!best || nr.length < best.n.length || (nr.length === best.n.length && r.chance(0.5)))) best = { g: g, f: f, n: nr };
      }
      if (!best) break;
      clues.push({ g: best.g, f: best.f }); rem = best.n;
    }
    if (rem.length !== 1) continue;
    r.shuf(range(clues.length)).forEach(function (ix) {
      var cl = clues[ix]; clues[ix] = null;
      var left = clues.filter(Boolean), n = U.filter(function (c) { return left.every(function (q) { var x = score(q.g, c); return x[0] === q.f[0] && x[1] === q.f[1]; }); }).length;
      if (n !== 1) clues[ix] = cl;
    });
    clues = clues.filter(Boolean);
    if (clues.length <= maxC) break;
  }
  clues = r.shuf(clues);
  var nothing = clues.some(function (c) { return !c.f[0] && !c.f[1]; }), pos = r.i(0, m - 1);
  return {
    in: 'digits', q: 'Crack the ' + m + '-digit lock. No digit is used twice. Each guess below comes with a clue.', lines: clues.map(function (c) { return c.g.split('').join(' ') + ' — ' + fbText(c.f); }),
    x: { m: m }, a: secret, cl: clues,
    h: [nothing ? 'Start with the guess where nothing is correct: none of those digits is in the code. Cross them out everywhere.' : 'Compare two guesses that share a digit. If one says "right place" and the other has the same digit somewhere else, what does that tell you?',
      'The ' + ['first', 'second', 'third', 'fourth'][pos] + ' digit is ' + secret.charAt(pos) + '.'],
    s: 'The code is ' + secret.split('').join(' ') + '. Check it against each guess: every clue fits, and no other code does.', tries: 3
  };
}
var MM = [{ m: 3, d: '1234', rep: false }, { m: 4, d: '12345', rep: false }, { m: 4, d: '123456', rep: false }, { m: 4, d: '123456', rep: true }, { m: 5, d: '1234567', rep: true }];
function mmSecret(r, l) { var c = MM[l - 1]; return r.pick(codes(c.m, c.d, c.rep)); }
function mmLeft(l, hist) { var c = MM[l - 1]; return codes(c.m, c.d, c.rep).filter(function (x) { return hist.every(function (h) { var f = score(h.g, x); return f[0] === h.f[0] && f[1] === h.f[1]; }); }).length; }

/* ================= HAND-WRITTEN: ESTIMATION ================= */
var EST = [
  { id: 'e01', l: 1, q: 'About how many seconds are there in one day?', a: 86400, h: ['Break it into steps: hours in a day, minutes in an hour, seconds in a minute.', '24 × 60 × 60. Round to 25 × 60 × 60 if that is easier.'], s: '24 hours × 60 minutes × 60 seconds = 86,400 seconds. Rounding gives about 90,000.' },
  { id: 'e02', l: 1, q: 'About how many times does your heart beat in one day?', a: 100000, h: ['A resting heart beats about 70 times a minute.', 'There are 24 × 60 = 1,440 minutes in a day.'], s: 'About 70 beats a minute × 1,440 minutes ≈ 100,000 beats a day.' },
  { id: 'e03', l: 1, q: 'About how many breaths do you take in a day?', a: 20000, h: ['How many breaths a minute when you are resting? Roughly 12 to 16.', 'There are 1,440 minutes in a day.'], s: 'About 14 breaths a minute × 1,440 minutes ≈ 20,000 breaths.' },
  { id: 'e04', l: 1, q: 'About how many hours do you sleep in a whole year?', a: 3000, h: ['How many hours a night?', 'Multiply by the 365 days in a year.'], s: 'About 8 to 9 hours × 365 ≈ 3,000 hours: about a third of the year.' },
  { id: 'e05', l: 1, q: 'About how many school days are there from Year 1 to Year 13?', a: 2400, h: ['About how many weeks of school are in a year? Roughly 37.', 'About 37 weeks × 5 days ≈ 185 days a year, for 13 years.'], s: 'About 185 days × 13 years ≈ 2,400 school days.' },
  { id: 'e06', l: 1, q: 'About how many steps would it take an adult to walk 1 kilometre?', a: 1350, h: ['How long is one adult step? A bit less than a metre.', '1 km is 1,000 m. Divide by the length of one step, about 0.75 m.'], s: '1,000 ÷ 0.75 ≈ 1,300 steps.' },
  { id: 'e07', l: 1, q: 'About how many words are in a 300-page novel?', a: 90000, h: ['How many words on one page? Count the words in a line and the lines on a page.', 'About 10 words a line and 30 lines a page: 300 words a page.'], s: 'About 300 words a page × 300 pages ≈ 90,000 words.' },
  { id: 'e08', l: 1, q: 'How many days would it take to count to one million, saying one number every second without stopping?', u: 'days', a: 11.6, h: ['One million seconds: how many is that in hours, then days?', 'There are 3,600 seconds in an hour and 86,400 in a day.'], s: '1,000,000 ÷ 86,400 ≈ 11.6 days. (Big numbers take longer than a second to say, so really it would take longer.)' },
  { id: 'e25', l: 1, q: 'About how many kilograms does the water in a full bath weigh?', u: 'kg', a: 180, h: ['Think of the water as a box: about 1.5 m long, 0.6 m wide and 0.2 m deep.', 'A 1 m³ box holds 1,000 litres, and 1 litre of water weighs 1 kg.'], s: '1.5 × 0.6 × 0.2 = 0.18 m³ = 180 litres ≈ 180 kg.' },
  { id: 'e26', l: 1, q: 'About how many days old are you on your 13th birthday?', u: 'days', a: 4748, h: ['Days in a year × years.', '13 × 365, plus one extra day for each leap year (about 3).'], s: '13 × 365 = 4,745, plus about 3 leap days: about 4,748 days.' },
  { id: 'e09', l: 2, q: 'About how many litres of water fill an Olympic swimming pool?', u: 'litres', a: 2500000, h: ['Volume = length × width × depth. An Olympic pool is 50 m long and 25 m wide.', 'It is about 2 m deep, and 1 cubic metre holds 1,000 litres.'], s: '50 × 25 × 2 = 2,500 m³ = 2,500,000 litres (2.5 million).' },
  { id: 'e10', l: 2, q: 'About how many sheets of A4 paper would cover a football pitch?', a: 114000, h: ['A pitch is about 100 m by 70 m.', 'An A4 sheet is about 0.2 m by 0.3 m: 0.06 m².'], s: 'About 7,000 m² ÷ 0.06 m² ≈ 115,000 sheets.' },
  { id: 'e11', l: 2, q: 'About how much does the air in a classroom weigh, in kilograms?', u: 'kg', a: 170, h: ['Find the volume of the room: length × width × height, about 8 m × 6 m × 3 m.', '1 cubic metre of air has a mass of about 1.2 kg.'], s: '8 × 6 × 3 = 144 m³; × 1.2 kg ≈ 170 kg — heavier than two adults.' },
  { id: 'e12', l: 2, q: 'How many times does a car wheel turn when the car drives 1 km?', a: 500, h: ['In one turn, the car moves forward by the wheel\'s circumference.', 'A car wheel is about 0.65 m across; circumference = π × diameter ≈ 2 m.'], s: '1,000 m ÷ 2 m ≈ 500 turns.' },
  { id: 'e13', l: 2, q: 'About how many people could stand on a football pitch, packed as tightly as at a busy concert?', a: 28000, h: ['How many people fit in one square metre when they stand close? About 4.', 'A pitch is about 100 m × 70 m = 7,000 m².'], s: '7,000 m² × 4 people ≈ 28,000 people.' },
  { id: 'e14', l: 2, q: 'About how many grains of rice are in a 1 kg bag?', a: 45000, h: ['One grain weighs about 20 to 25 milligrams (thousandths of a gram).', '1 kg = 1,000,000 milligrams.'], s: '1,000,000 mg ÷ about 22 mg ≈ 45,000 grains.' },
  { id: 'e15', l: 2, q: 'About how many drops of water are in a 1.5-litre bottle?', a: 30000, h: ['A drop is about 0.05 millilitres: 20 drops make 1 ml.', '1.5 litres = 1,500 ml.'], s: '1,500 ml × 20 drops ≈ 30,000 drops.' },
  { id: 'e16', l: 2, q: 'How many hours would it take to walk all the way round the equator, without stopping?', u: 'hours', a: 8000, h: ['The equator is about 40,000 km long.', 'People walk at about 5 km an hour.'], s: '40,000 ÷ 5 = 8,000 hours: almost a whole year without a break.' },
  { id: 'e17', l: 2, q: 'Imagine you could fold a sheet of paper in half as often as you like. About how many folds until it is as thick as the distance to the Moon?', u: 'folds', a: 42, tol: [[38, 46], [34, 50]], h: ['Paper is about 0.1 mm thick, and each fold doubles the thickness.', 'The Moon is about 384,000 km away. Every 10 folds multiplies the thickness by about 1,000 (2¹⁰ = 1,024).'], s: 'The distance is about 3.8 × 10¹¹ mm, which is 3.8 × 10¹² sheets. 40 folds gives about ×10¹², and 2 more give ×4: about 42 folds.' },
  { id: 'e18', l: 2, q: 'How many minutes does sunlight take to reach the Earth?', u: 'minutes', a: 8.3, h: ['The Sun is about 150 million km away.', 'Light travels about 300,000 km every second.'], s: '150,000,000 ÷ 300,000 = 500 seconds ≈ 8 minutes.' },
  { id: 'e27', l: 2, q: 'About how many footballs would fit inside a classroom?', a: 14000, h: ['Find the volume of the room: about 8 m × 6 m × 3 m.', 'A football is about 22 cm across, so each one takes up roughly a 22 cm cube: about 0.01 m³.'], s: '144 m³ ÷ 0.01 m³ ≈ 14,000 footballs.' },
  { id: 'e30', l: 2, q: 'About how many times do you blink in a day?', a: 15000, h: ['About how many times do you blink in a minute? Roughly 15.', 'You are awake about 16 hours: 960 minutes.'], s: '15 × 960 ≈ 14,400: about 15,000 blinks.' },
  { id: 'e19', l: 3, q: 'A ball is dropped from the top of a 10-storey building. Ignoring air resistance, about how fast is it going when it hits the ground, in m/s?', u: 'm/s', a: 24, h: ['How tall is a 10-storey building? About 3 m a storey.', 'Use v² = u² + 2as with u = 0 and a = 9.8 m/s².'], s: 's ≈ 30 m, so v² = 2 × 9.8 × 30 ≈ 590 and v ≈ 24 m/s (about 87 km/h).' },
  { id: 'e20', l: 3, q: 'About how much energy does it take to heat 1 litre of tap water to boiling, in kilojoules?', u: 'kJ', a: 336, h: ['Use E = m c ΔT. 1 litre of water has a mass of 1 kg.', 'Water\'s specific heat capacity is about 4,200 J per kg per °C, and it warms from about 20 °C to 100 °C.'], s: '1 × 4,200 × 80 = 336,000 J ≈ 340 kJ.' },
  { id: 'e21', l: 3, q: 'About how many AA batteries store as much energy as 1 litre of petrol?', a: 3400, h: ['An AA battery stores about 10 kJ.', '1 litre of petrol stores about 34 million joules.'], s: '34,000 kJ ÷ 10 kJ ≈ 3,400 batteries. Petrol packs a lot of energy into a small space.' },
  { id: 'e22', l: 3, q: 'How many Earths could you line up across the Sun?', a: 109, h: ['The Earth is about 12,700 km across.', 'The Sun is about 1.4 million km across.'], s: '1,400,000 ÷ 12,700 ≈ 110 Earths.' },
  { id: 'e23', l: 3, q: 'About how many hairs are on a person\'s head?', a: 100000, h: ['The hairy part of the scalp is about 600 square centimetres.', 'There are about 150 to 200 hairs in each square centimetre.'], s: '600 × about 170 ≈ 100,000 hairs.' },
  { id: 'e24', l: 3, q: 'About how many tennis balls would fill a school bus?', a: 280000, h: ['Treat the inside of the bus as a box: about 12 m × 2.5 m × 2.5 m.', 'A tennis ball is about 6.7 cm across, so each takes up roughly a 7 cm cube: 0.0003 m³.'], s: '75 m³ ÷ 0.0003 m³ ≈ 250,000. Balls pack a little better than cubes, so about 250,000 to 300,000.' },
  { id: 'e28', l: 3, q: 'About how many kilometres does the Earth travel round the Sun in one day?', u: 'km', a: 2600000, h: ['The orbit is close to a circle with a radius of 150 million km.', 'Circumference = 2πr, and one lap takes 365 days.'], s: '2 × 3.14 × 150 million ≈ 940 million km a year; ÷ 365 ≈ 2.6 million km a day (about 30 km every second).' },
  { id: 'e29', l: 3, q: 'About how many grains of sand would fill a 1-litre jug?', a: 8000000, h: ['A sand grain is about half a millimetre across: think of a tiny cube 0.5 mm on each side.', '1 litre = 1,000,000 cubic millimetres.'], s: 'Each grain takes about 0.5 × 0.5 × 0.5 = 0.125 mm³, so 1,000,000 ÷ 0.125 ≈ 8 million grains (a few million, depending on the sand).' },
  { id: 'e31', l: 3, q: 'If everyone in the world stood close together in one square, about how long would each side be, in km?', u: 'km', a: 45, h: ['There are about 8 billion people, and about 4 fit in a square metre.', 'Area ÷ 4 gives square metres; the side is the square root.'], s: '8,000,000,000 ÷ 4 = 2,000,000,000 m². √(2 × 10⁹) ≈ 45,000 m: a square about 45 km on each side.' }
];
function parseAmount(str) {
  var s = String(str || '').toLowerCase().replace(/,/g, '').replace(/[−–]/g, '-').trim(), m;
  for (var k = 0; k < 3; k++) s = s.replace(/^(about|around|roughly|approx\.?|approximately|aed|dhs?|usd|\$|£|€|~|≈)\s*/, '');
  if ((m = /^10\s*\^\s*(-?\d+)/.exec(s))) return Math.pow(10, +m[1]);
  if ((m = /^(-?\d*\.?\d+)\s*\/\s*(\d*\.?\d+)$/.exec(s))) return +m[2] ? +m[1] / +m[2] : null;
  m = /^(-?\d*\.?\d+)\s*(?:e\s*([+-]?\d+)|(?:x|×|\*)\s*10\s*(?:\^|\*\*)\s*([+-]?\d+))?\s*(thousand|million|billion|trillion|mn|bn|k|m|b)?(?![a-z])/.exec(s);
  if (!m) return null;
  var v = parseFloat(m[1]); if (m[2] || m[3]) v *= Math.pow(10, +(m[2] || m[3]));
  v *= { thousand: 1e3, k: 1e3, million: 1e6, mn: 1e6, m: 1e6, billion: 1e9, bn: 1e9, b: 1e9, trillion: 1e12 }[m[4]] || 1;
  return isFinite(v) ? v : null;
}
function estGrade(item, g) {
  if (item.tol) return g >= item.tol[0][0] && g <= item.tol[0][1] ? (Math.abs(g - item.a) <= 1 ? 'spot' : 'great') : g >= item.tol[1][0] && g <= item.tol[1][1] ? 'ball' : 'far';
  if (!(g > 0)) return 'far';
  var ratio = Math.max(g / item.a, item.a / g);
  return ratio <= 1.5 ? 'spot' : ratio <= 3 ? 'great' : ratio <= 10 ? 'ball' : 'far';
}

/* ================= HAND-WRITTEN: TRICK QUESTIONS ================= */
var TRK = [
  { id: 't01', l: 1, q: 'A notebook and a pen cost AED 11 altogether. The notebook costs AED 10 more than the pen. How much does the pen cost, in AED?', a: 0.5, w: [1], h: ['Check the quick answer: if the pen cost AED 1, the notebook would cost AED 11, and together they would cost AED 12.', 'Call the pen p. The notebook is p + 10, and p + (p + 10) = 11.'], s: '2p + 10 = 11, so p = 0.5. The pen costs AED 0.50 and the notebook AED 10.50.' },
  { id: 't02', l: 1, q: '6 printers print 6 pages in 6 minutes. How many minutes would 60 printers take to print 60 pages?', a: 6, w: [60], h: ['How long does one printer take to print one page?', 'Each printer prints 1 page in 6 minutes, and they all work at the same time.'], s: 'Each printer prints one page in 6 minutes. 60 printers print 60 pages at once, in the same 6 minutes.' },
  { id: 't03', l: 1, q: 'In a race, you overtake the person in 2nd place. What place are you in now?', a: 2, w: [1], h: ['Who is still ahead of you?', 'You took their place, not first place.'], s: 'You are 2nd: the person in 1st is still ahead.' },
  { id: 't04', l: 1, q: 'A fence is 10 metres long, with a post every metre including both ends. How many posts are there?', a: 11, w: [10], h: ['Try a shorter fence: 2 metres long with a post every metre.', 'A 2 m fence needs 3 posts: at 0 m, 1 m and 2 m.'], s: 'Posts at 0, 1, 2, … 10 m: 11 posts. There is always one more post than gap.' },
  { id: 't05', l: 1, q: 'A farmer has 17 sheep. All but 9 run away. How many are left?', a: 9, w: [8], h: ['Read it slowly: "all but 9".', '"All but 9 run away" means 9 did not run away.'], s: '9 are left.' },
  { id: 't06', l: 1, q: 'Sam has 3 sisters. Each sister has 1 brother. How many children are in the family?', a: 4, w: [6, 7], h: ['Who is the sisters\' brother?', 'Sam is the brother of every one of the sisters.'], s: '3 sisters + Sam = 4 children. They all share the same one brother.' },
  { id: 't07', l: 1, q: 'Water lilies on a pond double in area every day. They cover the whole pond on day 30. On which day did they cover half of it?', a: 29, w: [15], h: ['Work backwards from day 30.', 'If they double every day, the day before full they were half.'], s: 'Day 29: one doubling later, on day 30, the pond is full.' },
  { id: 't23', l: 1, q: 'Which is bigger: 2¹⁰ or 10³?', o: ['2¹⁰', '10³', 'They are equal'], a: 0, h: ['Work out 2¹⁰ by doubling: 2, 4, 8, 16 …', '2¹⁰ = 1,024.'], s: '2¹⁰ = 1,024 and 10³ = 1,000, so 2¹⁰ is a little bigger.' },
  { id: 't26', l: 1, q: 'If you write all the numbers from 1 to 100, how many times do you write the digit 9?', a: 20, w: [10, 11, 19], h: ['Count the 9s in the units place and the 9s in the tens place separately.', 'Units: 9, 19, 29 … 99. Tens: 90 to 99.'], s: '10 in the units place + 10 in the tens place = 20. (99 has two.)' },
  { id: 't28', l: 1, q: 'I light one candle, then another one every 30 minutes until 3 candles are lit. How many minutes from lighting the first to lighting the last?', a: 60, w: [90], h: ['Count the gaps between lighting candles.', '3 candles have 2 gaps.'], s: '2 gaps × 30 minutes = 60 minutes.' },
  { id: 't08', l: 2, q: 'A clock chimes 6 times at 6 o\'clock. From the first chime to the last takes 5 seconds. How many seconds from the first chime to the last at 12 o\'clock?', a: 11, w: [10], h: ['Count the gaps between the chimes, not the chimes.', '6 chimes have 5 gaps, so each gap is 1 second.'], s: '12 chimes have 11 gaps of 1 second: 11 seconds.' },
  { id: 't09', l: 2, q: 'Cutting a log into 4 pieces takes 12 minutes. At the same speed, how many minutes does cutting it into 8 pieces take?', a: 28, w: [24], h: ['How many cuts make 4 pieces?', '4 pieces need 3 cuts, so each cut takes 4 minutes.'], s: '8 pieces need 7 cuts × 4 minutes = 28 minutes.' },
  { id: 't10', l: 2, q: 'A price goes up by 10%. Then the new price goes down by 10%. Overall, by what percentage has it changed? (Use a minus sign for a fall.)', a: -1, w: [0], h: ['Try it with a price of 100.', '100 goes up to 110. Then 10% of 110 is 11.'], s: '100 → 110 → 99. Overall it is 1% lower.' },
  { id: 't11', l: 2, q: 'You drive to the beach at 60 km/h and back along the same road at 40 km/h. What is your average speed for the whole trip, in km/h?', a: 48, w: [50], h: ['Average speed = total distance ÷ total time. Pick a distance, say 120 km each way.', 'There takes 2 hours, back takes 3 hours.'], s: '240 km in 5 hours = 48 km/h. You spend longer at the slower speed, so the average is below 50.' },
  { id: 't12', l: 2, q: 'Bacteria in a jar double every minute. The jar is full after 60 minutes. After how many minutes was it a quarter full?', a: 58, w: [15, 30], h: ['Work backwards from full.', 'One minute before full, it was half full.'], s: 'Full at 60, half at 59, a quarter at 58.' },
  { id: 't13', l: 2, q: 'A snail is at the bottom of a 10 m well. Each day it climbs 3 m, and each night it slips back 2 m. On which day does it reach the top?', a: 8, w: [10], h: ['On the last day, does it slip back after reaching the top?', 'After 7 days and nights it is 7 m up.'], s: 'Each day-and-night it gains 1 m, so after 7 it is at 7 m. On day 8 it climbs 3 m to the top and is out.' },
  { id: 't14', l: 2, q: 'A dark drawer holds 10 black socks and 10 white socks, mixed up. How many must you take out, without looking, to be sure of a matching pair?', a: 3, w: [11, 2], h: ['What is the worst luck you could have with your first two socks?', 'Two socks could be one of each colour.'], s: 'With 3 socks, at least two must be the same colour, because there are only two colours.' },
  { id: 't15', l: 2, q: 'Same drawer: 10 black and 10 white socks. How many must you take out to be sure of a pair of BLACK socks?', a: 12, w: [3, 11], h: ['Imagine the worst luck: the white socks all come out first.', 'That is 10 white socks before any black one.'], s: '10 white + 2 black = 12.' },
  { id: 't16', l: 2, q: '6 friends each shake hands once with every other friend. How many handshakes are there?', a: 15, w: [30, 36], h: ['How many hands does each person shake?', 'Each shakes 5 hands: 6 × 5 = 30, but that counts every handshake twice.'], s: '6 × 5 ÷ 2 = 15.' },
  { id: 't24', l: 2, q: 'One shop offers "buy 2, get 1 free". Another sells the same thing at 30% off. You want 3. Which is the better deal?', o: ['Buy 2, get 1 free', '30% off', 'They cost the same'], a: 0, h: ['With "buy 2, get 1 free", what fraction of the full price do you pay?', 'You pay for 2 out of 3: that is like 33⅓% off.'], s: 'Buy 2, get 1 free is 33⅓% off, which beats 30% off.' },
  { id: 't27', l: 2, q: 'What is the mean (average) of all the whole numbers from 1 to 100?', a: 50.5, w: [50], h: ['Pair them up: 1 + 100, 2 + 99 …', 'Each pair adds to 101, and there are 50 pairs.'], s: 'Total = 50 × 101 = 5,050, and 5,050 ÷ 100 = 50.5.' },
  { id: 't29', l: 2, q: 'In 3 years, Ali will be twice as old as he was 3 years ago. How old is he now?', a: 9, w: [6], h: ['Call his age now a. In 3 years he is a + 3; 3 years ago he was a − 3.', 'Solve a + 3 = 2(a − 3).'], s: 'a + 3 = 2a − 6, so a = 9. Check: in 3 years he is 12, and 3 years ago he was 6.' },
  { id: 't17', l: 3, q: 'A rope ladder hangs over a ship\'s side, its bottom rung just touching the water. The rungs are 30 cm apart. The tide rises by 1.2 m. How many rungs are under water now?', a: 0, w: [4], h: ['What happens to the ship when the tide rises?', 'The ship floats.'], s: 'None: the ship rises with the water, and the ladder rises with the ship.' },
  { id: 't18', l: 3, q: 'A 4 cm cube is painted on the outside, then cut into 1 cm cubes. How many of the small cubes have no paint on them?', a: 8, w: [0, 16, 24], h: ['The unpainted cubes are hidden inside. What shape is the inside part?', 'Take away the outer layer and a 2 × 2 × 2 cube is left.'], s: '2 × 2 × 2 = 8 small cubes have no paint.' },
  { id: 't19', l: 3, q: 'At 3:15, what is the angle between the hour hand and the minute hand, in degrees?', a: 7.5, w: [0], h: ['Where is the hour hand at 3:15? It has moved since 3:00.', 'The hour hand moves 30° every hour, so 7.5° every 15 minutes.'], s: 'The minute hand points at the 3. The hour hand is a quarter of the way from 3 to 4, which is 7.5° further on. The angle is 7.5°.' },
  { id: 't20', l: 3, q: 'A hen and a half lays an egg and a half in a day and a half. How many eggs does one hen lay in 6 days?', a: 4, w: [6], h: ['First work out how many eggs one hen lays in a day and a half.', '1.5 hens lay 1.5 eggs, so 1 hen lays 1 egg in a day and a half.'], s: 'One hen lays 1 egg every 1.5 days, so in 6 days: 6 ÷ 1.5 = 4 eggs.' },
  { id: 't21', l: 3, q: 'Two trains 100 km apart head towards each other at 50 km/h each. A bird flies back and forth between them at 75 km/h until they meet. How far does the bird fly, in km?', a: 75, w: [50, 100], h: ['Don\'t follow the bird. How long until the trains meet?', 'They close the gap at 100 km/h, so they meet after 1 hour.'], s: 'The bird flies for 1 hour at 75 km/h: 75 km.' },
  { id: 't22', l: 3, q: 'How many squares of any size are there on a chessboard (8 × 8)?', a: 204, w: [64, 65], h: ['Count the 1 × 1 squares, then the 2 × 2, then the 3 × 3 …', 'There are 64 of size 1, 49 of size 2, 36 of size 3: square numbers.'], s: '64 + 49 + 36 + 25 + 16 + 9 + 4 + 1 = 204.' },
  { id: 't25', l: 3, q: 'In a group of 23 people, is it more likely than not that two of them share a birthday?', o: ['Yes, more likely than not', 'No, it is unlikely', 'It is exactly 50–50'], a: 0, h: ['Don\'t count people; count pairs of people. How many pairs are there among 23?', '23 × 22 ÷ 2 = 253 pairs, and each pair is a chance of a match.'], s: 'With 23 people the chance is about 51%. There are 253 pairs, so a match is likelier than it feels.' },
  { id: 't30', l: 3, q: 'A book costs AED 20 plus half its own price. How much does the book cost, in AED?', a: 40, w: [30], h: ['Call the price b. Then b = 20 + b ÷ 2.', 'Half the price must be AED 20.'], s: 'b − b ÷ 2 = 20, so half the price is 20 and the book costs AED 40. Check: 20 + 20 = 40.' }
];
function tierOf(l) { return l <= 2 ? 1 : l === 3 ? 2 : 3; }
function bankPick(bank, l, sd) {
  var tier = tierOf(l), list = bank.filter(function (x) { return x.l === tier || (l === 2 && x.l === 2) || (l === 4 && x.l === 2); });
  var m = /#(\d+)$/.exec(String(sd)), order = Rng('bank:' + tier + ':' + l).shuf(list);
  return m ? order[+m[1] % order.length] : order[fnv(sd) % order.length];
}
function genEst(r, l, sd) {
  var it = bankPick(EST, l, sd);
  return { in: 'est', q: it.q, u: it.u || '', a: it.a, item: it.id, h: it.h, s: 'A good estimate is about ' + num(it.a) + (it.u ? ' ' + it.u : '') + '. ' + it.s, tries: 0 };
}
function genTrk(r, l, sd) {
  var it = bankPick(TRK, l, sd);
  return { in: it.o ? 'mc' : 'num', q: it.q, o: it.o, a: it.a, w: it.w || [], item: it.id, h: it.h, s: 'The answer is ' + (it.o ? it.o[it.a] : num(it.a)) + '. ' + it.s, tries: it.o ? 1 : 2 };
}

/* ================= making and checking ================= */
var GEN = { seq: genSeq, mat: genMat, grid: genGrid, kn: genKn, syl: genSyl, rot: genRot, net: genNet, opp: genOpp, m24: genM24, kk: genKk, est: genEst, lock: genLock, trk: genTrk };
var CACHE = {};
function make(k, l, sd) {
  l = Math.max(1, Math.min(5, l | 0 || 1)); if (KINDS[k].min && l < KINDS[k].min) l = KINDS[k].min;
  var id = k + ':' + l + ':' + sd; if (CACHE[id]) return CACHE[id];
  var p = GEN[k](Rng(id), l, sd);
  p.id = id; p.k = k; p.ar = KINDS[k].ar; p.l = l; p.t = KINDS[k].n; p.sd = sd;
  p.tx = tutorText(p);
  var keys = Object.keys(CACHE); if (keys.length > 60) delete CACHE[keys[0]];
  return (CACHE[id] = p);
}
function answerText(p) {
  if (p.in === 'mc') return letter(p.a) + (typeof p.o[p.a] === 'string' ? ' (' + p.o[p.a] + ')' : p.o[p.a].alt ? ' (' + p.o[p.a].alt + ')' : '');
  if (p.in === 'grid') return p.x.people.map(function (nm, i) { return nm + ': ' + p.x.cats.map(function (c, ci) { return c.v[p.a[ci][i]]; }).join(', '); }).join('; ');
  if (p.in === 'kn') return p.x.people.map(function (nm, i) { return nm + ' ' + (p.a[i] ? 'truth-teller' : 'liar'); }).join(', ');
  if (p.in === 'kk') return range(p.x.n).map(function (i) { return p.a.slice(i * p.x.n, i * p.x.n + p.x.n).join(' '); }).join(' / ');
  return typeof p.a === 'number' ? num(p.a) + (p.u ? ' ' + p.u : '') : String(p.a);
}
function tutorText(p) {
  var o = [p.t + ' (level ' + p.l + ')', p.q];
  if (p.big) o.push(p.big);
  if (p.lines) o.push(p.lines.join('\n'));
  if (p.ask) o.push(p.ask);
  if (p.txt) o.push(p.txt);
  if (p.in === 'mc' && !/Option A:/.test(p.txt || '')) o.push('Options: ' + p.o.map(function (x, i) { return letter(i) + ') ' + (typeof x === 'string' ? x : x.alt); }).join('; '));
  if (p.in === 'grid') o.push('Choices: ' + p.x.cats.map(function (c) { return c.n + ': ' + c.v.join(', '); }).join('; '));
  o.push('Answer: ' + answerText(p));
  o.push('Worked answer: ' + p.s);
  o.push('Hints already in the app: 1) ' + p.h[0] + ' 2) ' + p.h[1]);
  return o.join('\n').slice(0, 3500);
}
// Checks an answer. inp is the option index, the typed text, or the filled-in grid. Returns { ok, ... }.
function check(p, inp) {
  var v;
  switch (p.in) {
    case 'mc': return { ok: Number(inp) === p.a };
    case 'text': v = String(inp || '').trim().toUpperCase(); return v ? { ok: v === String(p.a).toUpperCase() } : { err: 'Type your answer first.' };
    case 'num': v = parseAmount(inp); if (v === null) return { err: 'Type a number.' };
      return { ok: Math.abs(v - p.a) < 1e-6 * Math.max(1, Math.abs(p.a)), tempt: (p.w || []).some(function (w) { return Math.abs(v - w) < 1e-9; }), v: v };
    case 'digits': v = String(inp || '').replace(/\D/g, ''); if (v.length !== p.x.m) return { err: 'Type all ' + p.x.m + ' digits.' }; return { ok: v === p.a };
    case 'expr': v = parseExpr(inp); if (v.err) return { err: v.err };
      if (v.used.slice().sort(function (a, b) { return a - b; }).join() !== p.x.nums.slice().sort(function (a, b) { return a - b; }).join()) return { err: 'Use each number exactly once: ' + listAnd(p.x.nums.map(String)) + '.' };
      return { ok: feq(v.v, fr(p.x.target)), got: v.v[1] === 1 ? num(v.v[0]) : v.v[0] + '/' + v.v[1] };
    case 'est': v = parseAmount(inp); if (v === null || !(v > 0)) return { err: 'Type a number, such as 5000, 2.5 million or 3e6.' };
      var item = EST.filter(function (e) { return e.id === p.item; })[0], g = estGrade(item, v); return { ok: g === 'spot' || g === 'great', grade: g, v: v };
    case 'grid': var right = 0, tot = 0;
      p.a.forEach(function (perm, c) { perm.forEach(function (val, i) { tot++; if (inp && inp[c] && +inp[c][i] === val) right++; }); });
      return { ok: right === tot, right: right, of: tot };
    case 'kn': var r2 = 0; p.a.forEach(function (b, i) { if (inp && inp[i] === b) r2++; }); return { ok: r2 === p.a.length, right: r2, of: p.a.length };
    case 'kk': var wrong = 0, blank = 0; p.a.forEach(function (val, i) { var x = inp && +inp[i]; if (!x) blank++; else if (x !== val) wrong++; });
      return blank ? { err: 'Fill every square first (' + blank + ' empty).' } : { ok: !wrong, wrong: wrong };
  }
  return { ok: false };
}

root.PUZZLES = {
  AREAS: AREAS, KINDS: KINDS, GAMES: GAMES, EST: EST, TRK: TRK, MM: MM, SYL: SYL,
  make: make, check: check, sprintQ: sprintQ, Rng: Rng, fnv: fnv, score: score, fbText: fbText, mmSecret: mmSecret, mmLeft: mmLeft, codes: codes,
  parseExpr: parseExpr, parseAmount: parseAmount, estGrade: estGrade, sylVerdict: sylVerdict, fold: fold, hexominoes: hexominoes, kkSolve: kkSolve,
  knSolutions: knSolutions, waysTo: waysTo, countFit: countFit, allAssign: allAssign, clueOk: clueOk, prots: prots, pflip: pflip, pkey: pkey, answerText: answerText, num: num
};
})(typeof window !== 'undefined' ? window : globalThis);
