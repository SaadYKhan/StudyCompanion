/* SAT maths practice (the SAT maths page).
   Questions are made from a seed, so the same id always gives the same question, and there is no
   end to them. They follow the College Board's four Math areas and their skills, at three levels.
   About 1 in 4 are typed-in answers ("student-produced responses"; the College Board says about 25%), the
   rest are multiple choice with four options, numeric options in increasing order, as on the digital SAT.
   Wrong options come from the mistakes students actually make. Checked against the College Board's
   Math specifications for the SAT and the PSAT 8/9 (domains, skills, shares, timing) on 12 Dec 2026.
   Questions whose seed starts with "b" (made from that date) follow the stricter option rules below:
   a whole-number answer has only whole-number options, percent answers show %, money answers show $,
   and the PSAT 8/9 has typed answers about 1 time in 4. Older seeds keep their original options, so a
   past module's review still matches what was answered. Every question carries its worked solution.
   Loaded by the page and by tools/test_satmath.mjs, which makes thousands of each and checks the
   answers a second, independent way. */
(function (root) {
'use strict';

var DOMAINS = [
  { k: 'alg', n: 'Algebra', share: 0.35, d: 'Linear equations, linear functions, systems and inequalities.' },
  { k: 'adv', n: 'Advanced Math', share: 0.35, d: 'Equivalent expressions, quadratics, exponentials and other nonlinear equations and functions.' },
  { k: 'psda', n: 'Problem-Solving and Data Analysis', share: 0.15, d: 'Ratios, rates, percentages, data, probability and statistical reasoning.' },
  { k: 'geo', n: 'Geometry and Trigonometry', share: 0.15, d: 'Area and volume, angles and triangles, right-triangle trigonometry and circles.' }
];
var SKILLS = [
  { k: 'lin1', d: 'alg', n: 'Linear equations in one variable' },
  { k: 'lin2', d: 'alg', n: 'Linear equations in two variables' },
  { k: 'linf', d: 'alg', n: 'Linear functions' },
  { k: 'sys', d: 'alg', n: 'Systems of linear equations' },
  { k: 'ineq', d: 'alg', n: 'Linear inequalities' },
  { k: 'equiv', d: 'adv', n: 'Equivalent expressions' },
  { k: 'nonlin', d: 'adv', n: 'Nonlinear equations and systems' },
  { k: 'nfun', d: 'adv', n: 'Nonlinear functions' },
  { k: 'ratio', d: 'psda', n: 'Ratios, rates, proportions and units' },
  { k: 'pct', d: 'psda', n: 'Percentages' },
  { k: 'data1', d: 'psda', n: 'One-variable data' },
  { k: 'data2', d: 'psda', n: 'Two-variable data and scatterplots' },
  { k: 'prob', d: 'psda', n: 'Probability' },
  { k: 'infer', d: 'psda', n: 'Samples and margin of error' },
  { k: 'claims', d: 'psda', n: 'Studies and experiments' },
  { k: 'area', d: 'geo', n: 'Area and volume' },
  { k: 'angles', d: 'geo', n: 'Lines, angles and triangles' },
  { k: 'trig', d: 'geo', n: 'Right triangles and trigonometry' },
  { k: 'circ', d: 'geo', n: 'Circles' },
  { k: 'rtri', d: 'geo', n: 'Right triangles (Pythagorean theorem)' }
];
var SK = {}; SKILLS.forEach(function (s) { SK[s.k] = s; });
// What each skill is about, in a sentence or two, shown above practice questions.
var INTRO = {
  lin1: 'Find the value that makes both sides equal. Do the same thing to both sides, one step at a time, until the letter is on its own.',
  lin2: 'An equation such as 3x + 2y = 18 links two amounts. Put in the one you know and solve for the other.',
  linf: 'A linear function goes up (or down) by the same amount every time x goes up by 1: that amount is the slope. Its value at x = 0 is where it starts.',
  sys: 'Two equations with the same two unknowns. Find the one pair of values that makes both true: substitute one into the other, or add or subtract the equations to remove a letter.',
  ineq: 'Like an equation but with <, >, ≤ or ≥. Solve it the same way, but flip the sign if you multiply or divide both sides by a negative number.',
  equiv: 'Rewrite an expression without changing its value: expand brackets, collect like terms, factorise, and use the rules for powers.',
  nonlin: 'Equations with x² or other powers. The main tools are square roots, factorising, and a few facts about quadratics.',
  nfun: 'Functions that curve. A quadratic (with x²) makes a U shape; an exponential multiplies by the same number at each step.',
  ratio: 'A ratio compares amounts; a rate is an amount per unit, such as per hour. Work out the amount for 1, then scale up.',
  pct: 'Percent means out of 100, so 35% of a number is 0.35 times it. A percent change is always compared with the original amount.',
  data1: 'The mean is the total divided by how many values there are; the median is the middle value once they are in order.',
  data2: 'A scatterplot shows pairs of values as points. A line of best fit shows the trend and lets you predict values.',
  prob: 'Probability = the number of outcomes you want ÷ the number of possible outcomes. In a table, first decide which row or column counts as all of them.',
  infer: 'A random sample lets you estimate something about a whole population; the margin of error gives the range the true value plausibly lies in.',
  claims: 'Random assignment to groups lets you say one thing causes another; random selection lets you apply the result to the whole population.',
  area: 'Area counts the squares that fit inside a flat shape; volume counts the cubes that fit inside a solid. Each shape has its own formula.',
  angles: 'Angles on a straight line add up to 180°, and so do the angles in a triangle. Parallel lines crossed by another line make equal angles.',
  trig: 'In a right triangle, sine, cosine and tangent compare two sides as seen from one of the acute angles. Pythagoras links all three sides.',
  circ: 'Area πr² and circumference 2πr. An arc or sector is a fraction of the whole circle: the central angle over 360°.',
  rtri: 'In a right triangle the two shorter sides squared add up to the longest side squared: a² + b² = c². The longest side, opposite the right angle, is the hypotenuse.'
};
// The tests. Each lists its skills, its mix of areas (from the College Board's specifications) and any question types it leaves out.
// For the PSAT 8/9 the path runs from topics usually met in Year 7 to ones usually met in Year 9 or later.
var EXAMS = {
  sat: { name: 'SAT', spr: 0.37, skills: ['lin1', 'lin2', 'linf', 'sys', 'ineq', 'equiv', 'nonlin', 'nfun', 'ratio', 'pct', 'data1', 'data2', 'prob', 'infer', 'claims', 'area', 'angles', 'trig', 'circ'],
    mix: { alg: 8, adv: 8, psda: 3, geo: 3 }, pct: { alg: 35, adv: 35, psda: 15, geo: 15 }, dom: { geo: 'Geometry and Trigonometry' } },
  p89: { name: 'PSAT 8/9', spr: 0.34, skills: ['lin1', 'lin2', 'linf', 'sys', 'ineq', 'equiv', 'nonlin', 'nfun', 'ratio', 'pct', 'data1', 'data2', 'prob', 'area', 'angles', 'rtri'],
    mix: { alg: 9, adv: 4, psda: 6, geo: 3 }, pct: { alg: 42.5, adv: 20, psda: 25, geo: 12.5 }, dom: { geo: 'Geometry' }, skip: { nonlinb: 1, nonling: 1, equive: 1 },
    path: [{ n: 'Start here', d: 'Topics usually met in Year 7', sk: ['ratio', 'pct', 'data1', 'area', 'angles', 'lin1', 'prob'] },
      { n: 'Next', d: 'Topics usually met in Year 8', sk: ['lin2', 'linf', 'ineq', 'equiv', 'data2', 'rtri'] },
      { n: 'Stretch', d: 'Topics usually met in Year 9 or later', sk: ['sys', 'nonlin', 'nfun'] }] }
};
var LEVELS = ['', 'Easier', 'Medium', 'Harder'];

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
function nz(r, lo, hi) { var v = 0; while (!v) v = r.i(lo, hi); return v; }
function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a || 1; }
function fr(n, d) { if (d === undefined) d = 1; if (d < 0) { n = -n; d = -d; } var g = gcd(n, d); return [n / g, d / g]; }
function isRat(v) { return Object.prototype.toString.call(v) === '[object Array]'; }
function toRat(v) {
  if (isRat(v)) return fr(v[0], v[1]);
  var d = 1; while (Math.abs(v * d - Math.round(v * d)) > 1e-9 && d < 1e7) d *= 10;
  return fr(Math.round(v * d), d);
}
function val(v) {
  if (typeof v === 'number') return v;
  if (isRat(v)) return v[0] / v[1];
  if (v && v.rad != null) return val(v.c) * Math.sqrt(v.rad);
  if (v && v.pi != null) return val(v.pi) * Math.PI;
  return NaN;
}

/* ---------- writing maths ---------- */
var MI = '−', PI = 'π', DEG = '°';
function num(x) {
  if (Math.abs(x - Math.round(x)) < 1e-9) x = Math.round(x);
  var s = String(+(+x).toFixed(6));
  if (Math.abs(x) >= 1000) { var pr = s.replace('-', '').split('.'); s = pr[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (pr[1] ? '.' + pr[1] : ''); }
  return (x < 0 ? MI : '') + s.replace('-', '');
}
function V(x) { return '<i>' + x + '</i>'; }
var X = V('x'), Y = V('y');
function F(a, b) { return '<span class="sm-f"><span>' + a + '</span><span>' + b + '</span></span>'; }
function RQ(q) { q = toRat(q); if (q[1] === 1) return num(q[0]); return (q[0] < 0 ? MI : '') + F(Math.abs(q[0]), q[1]); }
function SQ(x) { return '√<span class="sm-rt">' + x + '</span>'; }
function P(x) { return '<sup>' + x + '</sup>'; }
function PIQ(q) {  // q·π, q rational
  q = toRat(q); var s = q[0] < 0 ? MI : '', n = Math.abs(q[0]);
  if (q[1] === 1) return s + (n === 1 ? '' : n) + PI;
  return s + F((n === 1 ? '' : n) + PI, q[1]);
}
function RAD(c, rad) {
  for (var f = Math.floor(Math.sqrt(rad)); f >= 2; f--) if (rad % (f * f) === 0) { c *= f; rad /= f * f; break; }
  return rad === 1 ? num(c) : (c === 1 ? '' : c === -1 ? MI : num(c)) + SQ(rad);
}
function SHOW(v) {
  if (typeof v === 'number') return num(v);
  if (isRat(v)) return RQ(v);
  if (v && v.rad != null) return RAD(v.c, v.rad);
  if (v && v.pi != null) return PIQ(v.pi);
  return String(v);
}
// A sum of terms: [[coefficient, variable part], …]. Coefficients may be fractions; zero terms are left out.
function T(list) {
  var out = '';
  list.forEach(function (t) {
    var c = t[0], vh = t[1] || '', q = toRat(c);
    if (q[0] === 0) return;
    var neg = q[0] < 0, a = [Math.abs(q[0]), q[1]], one = a[0] === 1 && a[1] === 1;
    var body = (one && vh ? '' : RQ(a)) + vh;
    out += out ? (neg ? ' ' + MI + ' ' : ' + ') + body : (neg ? MI : '') + body;
  });
  return out || '0';
}
function lin(a, b, v) { return T([[a, v || X], [b]]); }
function decLin(m, b) { return (m === 1 ? '' : m === -1 ? MI : num(m)) + X + (b ? pm(b) : ''); }  // decimals, as best-fit lines are written
function quad(a, b, c, v) { v = v || X; return T([[a, v + P(2)], [b, v], [c]]); }
function pt(x, y) { return '(' + SHOW(x) + ', ' + SHOW(y) + ')'; }
function fx(f, arg) { return V(f || 'f') + '(' + (arg == null ? X : arg) + ')'; }
function money(x) { return '$' + (Math.abs(x - Math.round(x)) < 1e-9 ? num(x) : num(Math.floor(x)) + '.' + String(Math.round((x - Math.floor(x)) * 100) + 100).slice(1)); }  // $39.10, not $39.1
function pm(n) { return n < 0 ? ' ' + MI + ' ' + num(-n) : ' + ' + num(n); }
function pn(n) { return n < 0 ? '(' + num(n) + ')' : num(n); }  // a negative number in brackets, for arithmetic
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

/* ---------- figures ---------- */
function niceTop(v) { var s = [5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200]; for (var i = 0; i < s.length; i++) if (v <= s[i]) return s[i]; return Math.ceil(v / 50) * 50; }
function scatter(pts, m, b, lab) {
  var W = 320, H = 240, L = 40, B = 34, Tp = 12, R = 14, xmax = 10, ymax = niceTop(Math.max.apply(null, pts.map(function (p) { return p[1]; }).concat([b, m * xmax + b])) + 1);
  var ystep = ymax <= 20 ? 5 : ymax <= 60 ? 10 : 20;
  var X0 = function (x) { return L + (W - L - R) * x / xmax; }, Y0 = function (y) { return Tp + (H - Tp - B) * (1 - y / ymax); }, g = '', i;
  for (i = 0; i <= ymax; i += ystep) g += '<line class="sm-gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y0(i) + '" y2="' + Y0(i) + '"/><text class="sm-tk" x="' + (L - 6) + '" y="' + (Y0(i) + 4) + '" text-anchor="end">' + i + '</text>';
  for (i = 0; i <= xmax; i += 1) g += (i ? '<line class="sm-gl" x1="' + X0(i) + '" x2="' + X0(i) + '" y1="' + Tp + '" y2="' + (H - B) + '"/>' : '') + '<text class="sm-tk" x="' + X0(i) + '" y="' + (H - B + 15) + '" text-anchor="middle">' + i + '</text>';
  g += '<line class="sm-ax" x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - B) + '" y2="' + (H - B) + '"/><line class="sm-ax" x1="' + L + '" x2="' + L + '" y1="' + Tp + '" y2="' + (H - B) + '"/>';
  var x1 = 0, y1 = b, x2 = xmax, y2 = m * xmax + b;
  if (y1 > ymax) { x1 = (ymax - b) / m; y1 = ymax; } if (y1 < 0) { x1 = -b / m; y1 = 0; }
  if (y2 > ymax) { x2 = (ymax - b) / m; y2 = ymax; } if (y2 < 0) { x2 = -b / m; y2 = 0; }
  g += '<line class="sm-fit" x1="' + X0(x1) + '" y1="' + Y0(y1) + '" x2="' + X0(x2) + '" y2="' + Y0(y2) + '"/>';
  pts.forEach(function (p) { g += '<circle class="sm-pt" cx="' + X0(p[0]) + '" cy="' + Y0(p[1]) + '" r="4"/>'; });
  g += '<text class="sm-al" x="' + ((L + W - R) / 2) + '" y="' + (H - 3) + '" text-anchor="middle">' + lab[0] + '</text><text class="sm-al" transform="translate(11 ' + ((Tp + H - B) / 2) + ') rotate(-90)" text-anchor="middle">' + lab[1] + '</text>';
  return '<svg class="sm-fig" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Scatterplot of ' + pts.length + ' points with a line of best fit: ' + pts.map(function (p) { return '(' + p[0] + ', ' + p[1] + ')'; }).join(', ') + '">' + g + '</svg>';
}
// Right triangle ABC with the right angle at C: AC along the bottom, BC up the left side, AB the hypotenuse.
function rtri(lab) {
  var C = [50, 160], A = [270, 160], B = [50, 40], g = '';
  g += '<path class="sm-tri" d="M' + C + 'L' + A + 'L' + B + 'Z"/><path class="sm-ra" d="M50,146H64V160"/>';
  g += '<text class="sm-vx" x="38" y="176">C</text><text class="sm-vx" x="276" y="176">A</text><text class="sm-vx" x="38" y="36">B</text>';
  if (lab.ac) g += '<text class="sm-sd" x="160" y="178" text-anchor="middle">' + lab.ac + '</text>';
  if (lab.bc) g += '<text class="sm-sd" x="40" y="104" text-anchor="end">' + lab.bc + '</text>';
  if (lab.ab) g += '<text class="sm-sd" x="168" y="92">' + lab.ab + '</text>';
  return '<svg class="sm-fig sm-small" viewBox="0 0 300 190" role="img" aria-label="Right triangle ABC with the right angle at C' +
    (lab.ac ? ', AC = ' + lab.ac : '') + (lab.bc ? ', BC = ' + lab.bc : '') + (lab.ab ? ', AB = ' + lab.ab : '') + '">' + g + '</svg>';
}
function table(head, rows) {
  return '<table class="sm-tab"><thead><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
    rows.map(function (rw) { return '<tr>' + rw.map(function (c, i) { return i ? '<td>' + c + '</td>' : '<th>' + c + '</th>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
}

/* ---------- the generators ---------- */
var G = {};

G.lin1 = function (r, l) {
  var t = l === 1 ? r.pick(['a', 'a', 'c']) : l === 2 ? r.pick(['b', 'c']) : r.pick(['d', 'e', 'f']), a, b, c, x, p, q, m;
  if (t === 'a') {
    a = r.i(2, 9); x = r.i(-6, 14); b = nz(r, -25, 25); c = a * x + b;
    return { tp: 'lin1a', x: { a: a, b: b, c: c }, q: 'If ' + lin(a, b) + ' = ' + num(c) + ', what is the value of ' + X + '?',
      num: { right: x, wrong: [fr(c + b, a), c - b, fr(c, a), -x] },
      s: [(b > 0 ? 'Subtract ' + b + ' from' : 'Add ' + (-b) + ' to') + ' both sides: ' + T([[a, X]]) + ' = ' + num(c - b) + '.', 'Divide both sides by ' + a + ': ' + X + ' = ' + num(x) + '.'] };
  }
  if (t === 'b') {
    a = r.i(2, 9); c = r.i(-5, 9); while (c === a || c === 0 || c === -a) c = r.i(-5, 9);
    x = r.i(-8, 12); b = nz(r, -20, 20); var d = (a - c) * x + b;
    return { tp: 'lin1b', x: { a: a, b: b, c: c, d: d }, q: 'What value of ' + X + ' satisfies the equation ' + lin(a, b) + ' = ' + lin(c, d) + '?',
      num: { right: x, wrong: [fr(d - b, a + c), fr(d + b, a - c), -x, fr(d - b, a)] },
      s: ['Collect the ' + X + ' terms on the left and the numbers on the right: ' + T([[a - c, X]]) + ' = ' + num(d) + (b > 0 ? ' ' + MI + ' ' + b : ' + ' + (-b)) + ' = ' + num(d - b) + '.',
        'Divide by ' + num(a - c) + ': ' + X + ' = ' + num(x) + '.'] };
  }
  if (t === 'c') {
    p = r.i(2, 5); m = r.i(2, 4); a = p * m; x = r.i(-5, 10); b = nz(r, -20, 20); c = a * x + b; q = nz(r, -12, 12);
    return { tp: 'lin1c', x: { a: a, b: b, c: c, p: p, q: q }, q: 'If ' + lin(a, b) + ' = ' + num(c) + ', what is the value of ' + lin(p, q) + '?',
      num: { right: p * x + q, wrong: [x, p * x, p * x - q, a * x + q] },
      s: ['Solve for ' + X + ': ' + T([[a, X]]) + ' = ' + num(c - b) + ', so ' + X + ' = ' + num(x) + '.', 'Substitute: ' + lin(p, q) + ' = ' + p + '(' + num(x) + ')' + pm(q) + ' = ' + num(p * x + q) + '.',
        'Watch out: the question asks for ' + lin(p, q) + ', not ' + X + '.'] };
  }
  if (t === 'd') {
    m = r.i(2, 9); p = nz(r, -9, 9); q = nz(r, -30, 30); if (q === m * p) q += (q > 0 ? 1 : -1);
    var K = V('k');
    return { tp: 'lin1d', x: { m: m, p: p, q: q }, q: 'In the equation ' + K + '(' + lin(1, p) + ') = ' + lin(m, q) + ', ' + K + ' is a constant. If the equation has no solution, what is the value of ' + K + '?',
      num: { right: m, wrong: [fr(q, p), m * p, -m, q - m] },
      s: ['Expand the left side: ' + K + X + ' + ' + num(p) + K + ' = ' + lin(m, q) + '.', 'An equation like this has no solution when the ' + X + ' terms are the same on both sides but the numbers are different.',
        'So ' + K + ' = ' + m + '. Check: the left side becomes ' + lin(m, m * p) + ', and ' + num(m * p) + ' ≠ ' + num(q) + ', so there is no solution.'] };
  }
  if (t === 'e') {
    a = r.i(2, 7); b = r.i(2, 6); c = nz(r, -9, 9); var K2 = V('k');
    return { tp: 'lin1e', x: { a: a, b: b, c: c }, q: 'In the equation ' + a + '(' + lin(b, c) + ') = ' + T([[a * b, X]]) + ' + ' + K2 + ', ' + K2 + ' is a constant. If the equation has infinitely many solutions, what is the value of ' + K2 + '?',
      num: { right: a * c, wrong: [c, a + c, a * b, b * c] },
      s: ['Expand the left side: ' + lin(a * b, a * c) + '.', 'Infinitely many solutions means both sides are the same expression, so ' + K2 + ' must equal ' + num(a * c) + '.'] };
  }
  // f: how many solutions
  a = r.i(2, 8); b = nz(r, -9, 9); var kind = r.pick([0, 1, 2]), cc = kind === 0 ? r.pick([a + r.i(1, 3), a - r.i(1, Math.min(3, a - 1))]) : a, dd = kind === 2 ? a * b : a * b + nz(r, -6, 6);
  var opts = ['Zero', 'Exactly one', 'Exactly two', 'Infinitely many'], ans = kind === 0 ? 1 : kind === 1 ? 0 : 3;
  return { tp: 'lin1f', x: { a: a, b: b, c: cc, d: dd }, q: 'How many solutions does the equation ' + a + '(' + lin(1, -b) + ') = ' + lin(cc, -dd) + ' have?',
    mc: { fixed: opts, a: ans },
    s: ['Expand the left side: ' + lin(a, -a * b) + '.', kind === 0 ? 'The ' + X + ' terms are different (' + a + X + ' and ' + cc + X + '), so there is exactly one solution.'
      : kind === 1 ? 'The ' + X + ' terms match but the numbers differ (' + num(-a * b) + ' and ' + num(-dd) + '): no value of ' + X + ' works, so there are zero solutions.'
      : 'Both sides are the same expression, so every value of ' + X + ' works: infinitely many solutions.'] };
};

G.lin2 = function (r, l) {
  var t = l === 1 ? 'a' : l === 2 ? r.pick(['a', 'b']) : r.pick(['b', 'c']), a, b, c, p, k;
  if (t === 'a') {
    a = nz(r, -6, 9); b = r.pick([1, -1]) * r.i(2, 6); p = r.i(-5, 8); k = r.i(-6, 10); c = a * p + b * k;
    return { tp: 'lin2a', x: { a: a, b: b, c: c, p: p }, q: 'The point ' + pt(p, V('k')) + ' lies on the graph of ' + T([[a, X], [b, Y]]) + ' = ' + num(c) + ' in the ' + X + Y + '-plane. What is the value of ' + V('k') + '?',
      num: { right: k, wrong: [fr(c + a * p, b), fr(c, b), fr(c - b * p, a), -k] },
      s: ['Substitute ' + X + ' = ' + num(p) + ': ' + T([[a * p], [b, V('k')]]) + ' = ' + num(c) + '.', 'So ' + T([[b, V('k')]]) + ' = ' + num(c - a * p) + ' and ' + V('k') + ' = ' + num(k) + '.'] };
  }
  if (t === 'b') {
    var A = r.i(9, 16), C = r.i(4, 8), na = r.i(20, 60), nc = r.i(15, 70), Tt = A * na + C * nc, av = V('a'), cv = V('c');
    return { tp: 'lin2b', x: { A: A, C: C, T: Tt, na: na }, q: 'A theater sold adult tickets for ' + money(A) + ' each and child tickets for ' + money(C) + ' each. The equation ' + T([[A, av], [C, cv]]) + ' = ' + num(Tt) +
      ' represents the total ticket sales, where ' + av + ' is the number of adult tickets and ' + cv + ' is the number of child tickets sold. If ' + na + ' adult tickets were sold, how many child tickets were sold?',
      num: { right: nc, whole: 1, w2: [na, nc + na, Math.floor(Tt / C)], wrong: [fr(Tt - C * na, A), fr(Tt, C) , fr(Tt - na, C), nc + na] },
      s: ['Substitute ' + av + ' = ' + na + ': ' + A + '(' + na + ') + ' + C + cv + ' = ' + num(Tt) + ', so ' + C + cv + ' = ' + num(Tt - A * na) + '.', 'Divide by ' + C + ': ' + cv + ' = ' + nc + '.'] };
  }
  var ctx = r.pick([['small boxes', 'large boxes', 'packs a truck'], ['hours on project A', 'hours on project B', 'plans a work week'], ['bags of soil', 'bags of gravel', 'loads a trailer'], ['chairs', 'tables', 'fills a storage room']]);
  a = r.i(3, 12); b = r.i(3, 12); while (b === a) b = r.i(3, 12); k = r.i(2, 6) * a / gcd(a, b); c = a * b * r.i(10, 30);
  var dx = fr(b * k, a);
  return { tp: 'lin2c', x: { a: a, b: b, k: k }, q: 'A company ' + ctx[2] + ' using the equation ' + T([[a, X], [b, Y]]) + ' = ' + num(c) + ', where ' + X + ' is the number of ' + ctx[0] + ' and ' + Y + ' is the number of ' + ctx[1] +
    '. If ' + Y + ' increases by ' + k + ', by how much does ' + X + ' decrease?',
    num: { right: dx, whole: 1, w2: [b * k, k, a * k], wrong: [fr(a * k, b), b * k, k] },
    s: ['Each extra unit of ' + Y + ' uses up ' + b + ' of the total, which is worth ' + RQ(fr(b, a)) + ' of a unit of ' + X + '.', 'So ' + X + ' decreases by ' + RQ(fr(b, a)) + ' × ' + k + ' = ' + RQ(dx) + '.'] };
};

G.linf = function (r, l) {
  var t = l === 1 ? r.pick(['a', 'b']) : l === 2 ? r.pick(['c', 'd', 'e']) : r.pick(['f', 'g']), m, b, k, f = V('f');
  if (t === 'a') {
    m = nz(r, -6, 9); b = nz(r, -15, 15); k = nz(r, -6, 9);
    return { tp: 'linfa', x: { m: m, b: b, k: k }, q: 'The function ' + f + ' is defined by ' + fx() + ' = ' + lin(m, b) + '. What is the value of ' + fx('f', num(k)) + '?',
      num: { right: m * k + b, wrong: [m * k - b, m * (k + b), m + b * k, k + b] },
      s: ['Substitute ' + X + ' = ' + num(k) + ': ' + fx('f', num(k)) + ' = ' + m + '(' + num(k) + ')' + pm(b) + ' = ' + num(m * k + b) + '.'] };
  }
  if (t === 'b') {
    m = nz(r, -6, 9); b = nz(r, -15, 15); var xx = r.i(-6, 10), tv = m * xx + b;
    return { tp: 'linfb', x: { m: m, b: b, t: tv }, q: 'The function ' + f + ' is defined by ' + fx() + ' = ' + lin(m, b) + '. For what value of ' + X + ' does ' + fx() + ' = ' + num(tv) + '?',
      num: { right: xx, wrong: [m * tv + b, fr(tv + b, m), fr(tv, m), -xx] },
      s: ['Set ' + lin(m, b) + ' = ' + num(tv) + '.', T([[m, X]]) + ' = ' + num(tv - b) + ', so ' + X + ' = ' + num(xx) + '.'] };
  }
  if (t === 'c') {
    m = nz(r, -5, 7); b = nz(r, -12, 12); var p1 = r.i(1, 4), p2 = p1 + r.i(2, 5), q1 = m * p1 + b, q2 = m * p2 + b;
    return { tp: 'linfc', x: { p1: p1, q1: q1, p2: p2, q2: q2 }, q: 'For the linear function ' + f + ', ' + fx('f', p1) + ' = ' + num(q1) + ' and ' + fx('f', p2) + ' = ' + num(q2) + '. What is the value of ' + fx('f', 0) + '?',
      num: { right: b, wrong: [m, q1 - p1, q1 - m, q2 - q1] },
      s: ['The slope is (' + num(q2) + ' ' + MI + ' ' + (q1 < 0 ? '(' + num(q1) + ')' : num(q1)) + ') ÷ (' + p2 + ' ' + MI + ' ' + p1 + ') = ' + num(m) + '.',
        'Go back ' + p1 + ' step' + (p1 === 1 ? '' : 's') + ' from ' + X + ' = ' + p1 + ': ' + fx('f', 0) + ' = ' + num(q1) + ' ' + MI + ' ' + p1 + '(' + num(m) + ') = ' + num(b) + '.'] };
  }
  if (t === 'd') {
    var C = r.pick([
      { w: 'renting a kayak', u: 'hour', us: 'hours', v: 'h' }, { w: 'a taxi ride', u: 'mile', us: 'miles', v: 'm' }, { w: 'a phone plan for one month', u: 'gigabyte of data used', us: 'gigabytes of data used', v: 'g' },
      { w: 'a gym membership', u: 'month', us: 'months', v: 'n' }, { w: 'hiring a moving van', u: 'mile driven', us: 'miles driven', v: 'd' }]);
    var fee = r.i(3, 12) * 5, rate = r.i(2, 15), ask = r.pick(['rate', 'fee']), cv = V('C'), vv = V(C.v);
    var oRate = 'The cost, in dollars, for each ' + C.u, oFee = 'A fixed fee, in dollars, that does not depend on the number of ' + C.us,
      oOne = 'The total cost, in dollars, for 1 ' + C.u, oNum = 'The number of ' + C.us + ' included in the price';
    return { tp: 'linfd', x: { ask: ask }, q: 'The total cost ' + cv + ', in dollars, of ' + C.w + ' is given by ' + cv + ' = ' + fee + ' + ' + rate + vv + ', where ' + vv + ' is the number of ' + C.us + '. What is the best interpretation of ' + (ask === 'rate' ? rate : fee) + ' in this context?',
      mc: { right: ask === 'rate' ? oRate : oFee, wrong: ask === 'rate' ? [oFee, oOne, oNum] : [oRate, oOne, oNum] },
      s: [ask === 'rate' ? 'The ' + rate + ' is multiplied by ' + vv + ', so it is added once for every ' + C.u + ': it is the cost per ' + C.u + '.' : 'The ' + fee + ' is not multiplied by ' + vv + ', so it is paid whatever ' + vv + ' is: a fixed fee.'] };
  }
  if (t === 'e') {
    m = nz(r, -5, 6); b = nz(r, -10, 10); var xs = r.pick([[0, 1, 2], [1, 2, 3], [0, 2, 4], [1, 3, 5], [2, 4, 6]]);
    var tab = table([X, fx()], xs.map(function (x) { return [num(x), num(m * x + b)]; }));
    var cand = [[m, b], [b, m], [m, -b], [-m, b], [m, b + m]].filter(function (o, i, all) { return !(o[0] === 0) && all.findIndex(function (z) { return z[0] === o[0] && z[1] === o[1]; }) === i; });
    var right2 = fx() + ' = ' + lin(m, b);
    return { tp: 'linfe', x: { m: m, b: b, xs: xs }, q: 'The table shows three values of ' + X + ' and their corresponding values of ' + fx() + ' for a linear function ' + f + '. Which equation defines ' + f + '?', tab: tab,
      mc: { right: right2, wrong: cand.slice(1, 4).map(function (o) { return fx() + ' = ' + lin(o[0], o[1]); }) },
      s: ['The slope is the change in ' + fx() + ' divided by the change in ' + X + ': ' + num(m) + '.', 'Put ' + X + ' = ' + xs[0] + ' and solve for the constant: ' + fx() + ' = ' + lin(m, b) + '. Check it against every row.'] };
  }
  if (t === 'f') {
    var x1 = r.i(-4, 4), y1 = nz(r, -8, 8), dxv = r.i(1, 6), dyv = nz(r, -9, 9), x2 = x1 + dxv, y2 = y1 + dyv;
    var xi = fr(x1 * dyv - y1 * dxv, dyv);
    return { tp: 'linff', x: { x1: x1, y1: y1, x2: x2, y2: y2 }, q: 'In the ' + X + Y + '-plane, a line passes through the points ' + pt(x1, y1) + ' and ' + pt(x2, y2) + '. What is the ' + X + '-coordinate of the point where the line crosses the ' + X + '-axis?',
      num: { right: xi, wrong: [fr(y1 * dxv - x1 * dyv, dyv), fr(x1 * dyv + y1 * dxv, dyv), fr(y1 * dyv - x1 * dxv, dxv)] },
      s: ['The slope is (' + num(y2) + ' ' + MI + ' ' + (y1 < 0 ? '(' + num(y1) + ')' : num(y1)) + ') ÷ (' + num(x2) + ' ' + MI + ' ' + (x1 < 0 ? '(' + num(x1) + ')' : num(x1)) + ') = ' + RQ(fr(dyv, dxv)) + '.', 'The line crosses the ' + X + '-axis where ' + Y + ' = 0. From ' + pt(x1, y1) + ', ' + Y + ' must change by ' + num(-y1) + ', which takes a change in ' + X + ' of ' + num(-y1) + ' ÷ ' + (dyv < 0 ? '(' + RQ(fr(dyv, dxv)) + ')' : RQ(fr(dyv, dxv))) + ' = ' + RQ(fr(-y1 * dxv, dyv)) + '.',
        'So ' + X + ' = ' + num(x1) + ' + ' + (xi[0] * dyv - x1 * dyv < 0 ? '(' + RQ(fr(-y1 * dxv, dyv)) + ')' : RQ(fr(-y1 * dxv, dyv))) + ' = ' + RQ(xi) + '.'] };
  }
  var pp = r.i(1, 5), qq = r.i(1, 5); while (qq === pp) qq = r.i(1, 5); var s0 = r.pick([1, -1]), a0 = r.i(-6, 6), b0 = r.i(-8, 8), c0 = nz(r, -9, 9);
  var mm = fr(s0 * pp, qq), mp = fr(-s0 * qq, pp), yint = fr(b0 * pp + s0 * qq * a0, pp), par = r.chance(0.35);
  var slope = par ? mm : mp, yi = par ? fr(b0 * qq - s0 * pp * a0, qq) : yint;
  return { tp: 'linfg', x: { m: mm, a: a0, b: b0, par: par }, q: 'Line ' + V('ℓ') + ' is ' + (par ? 'parallel' : 'perpendicular') + ' to the line ' + Y + ' = ' + T([[mm, X], [c0]]) + ' and passes through the point ' + pt(a0, b0) + '. What is the ' + Y + '-intercept of line ' + V('ℓ') + '?',
    num: { right: yi, wrong: par ? [yint, fr(b0 * qq + s0 * pp * a0, qq), c0] : [fr(b0 * qq - s0 * pp * a0, qq), fr(b0 * pp - s0 * qq * a0, pp), c0] },
    s: [(par ? 'Parallel lines have the same slope: ' : 'Perpendicular slopes multiply to ' + MI + '1, so the slope of ' + V('ℓ') + ' is ') + RQ(slope) + '.',
      'Use ' + Y + ' = ' + T([[slope, X]]) + ' + ' + V('b') + ' with ' + pt(a0, b0) + ': ' + num(b0) + ' = ' + RQ(slope) + '(' + num(a0) + ') + ' + V('b') + ', so ' + V('b') + ' = ' + RQ(yi) + '.'] };
};

G.sys = function (r, l) {
  var t = l === 1 ? 'a' : l === 2 ? r.pick(['b', 'b', 'd']) : r.pick(['c', 'd', 'e']), x, y, m, c, p, q, s;
  if (t === 'a') {
    x = r.i(-5, 9); y = r.i(-5, 12); m = nz(r, -4, 5); c = y - m * x; p = r.i(1, 4); q = r.pick([1, 2, 3]); while (p === -m * q) p = r.i(1, 4) + (p === 4 ? 1 : 0); s = p * x + q * y; var askY = r.chance(0.4);
    return { tp: 'sysa', x: { m: m, c: c, p: p, q: q, s: s, askY: askY }, q: Y + ' = ' + lin(m, c) + '<br>' + T([[p, X], [q, Y]]) + ' = ' + num(s) + '<br>The solution to the system of equations is ' + pt(X, Y) + '. What is the value of ' + (askY ? Y : X) + '?',
      num: { right: askY ? y : x, wrong: askY ? [x, x + y, -y, s - y] : [y, x + y, -x, s - x] },
      s: ['Substitute the first equation into the second: ' + T([[p, X]]) + ' + ' + (q === 1 ? '' : q) + '(' + lin(m, c) + ') = ' + num(s) + '.', 'So ' + T([[p + q * m, X]]) + pm(q * c) + ' = ' + num(s) + ', giving ' + X + ' = ' + num(x) + (askY ? ', and ' + Y + ' = ' + m + '(' + num(x) + ')' + pm(c) + ' = ' + num(y) : '') + '.'] };
  }
  if (t === 'b') {
    x = r.i(-6, 9); y = r.i(-6, 9); var a1 = nz(r, -5, 6), b1 = nz(r, -5, 6), a2 = nz(r, -5, 6), b2 = nz(r, -5, 6);
    while (a1 * b2 - a2 * b1 === 0) { b2 = nz(r, -5, 6); }
    var c1 = a1 * x + b1 * y, c2 = a2 * x + b2 * y, ask = r.pick(['x', 'x-y', 'x+y']), ans = ask === 'x' ? x : ask === 'x-y' ? x - y : x + y;
    return { tp: 'sysb', x: { a1: a1, b1: b1, c1: c1, a2: a2, b2: b2, c2: c2, ask: ask }, q: T([[a1, X], [b1, Y]]) + ' = ' + num(c1) + '<br>' + T([[a2, X], [b2, Y]]) + ' = ' + num(c2) +
      '<br>The solution to the system of equations is ' + pt(X, Y) + '. What is the value of ' + (ask === 'x' ? X : ask === 'x-y' ? X + ' ' + MI + ' ' + Y : X + ' + ' + Y) + '?',
      num: { right: ans, wrong: [x, y, x + y, x - y, y - x] },
      s: ['Eliminate one variable: multiply the equations so the ' + Y + ' coefficients match, then subtract.', 'This gives ' + X + ' = ' + num(x) + ' and ' + Y + ' = ' + num(y) + '.', ask === 'x' ? 'So ' + X + ' = ' + num(x) + '.' : 'So ' + (ask === 'x-y' ? X + ' ' + MI + ' ' + Y : X + ' + ' + Y) + ' = ' + num(ans) + '.',
        'Desmos check: graph both lines and read off where they cross.'] };
  }
  if (t === 'c') {
    p = nz(r, -6, 7); q = r.i(2, 6); var tt = r.i(2, 4); s = nz(r, -15, 15); var cc = tt * s + nz(r, -5, 5), K = V('k');
    return { tp: 'sysc', x: { p: p, q: q, t: tt, s: s, c: cc }, q: T([[1, K + X], [tt * q, Y]]) + ' = ' + num(cc) + '<br>' + T([[p, X], [q, Y]]) + ' = ' + num(s) + '<br>In the system of equations, ' + K + ' is a constant. If the system has no solution, what is the value of ' + K + '?',
      num: { right: tt * p, wrong: [p, tt, fr(p, tt), tt + p] },
      s: ['No solution means the two lines are parallel: same slope, different intercepts.', 'The ' + Y + ' coefficient in the first equation is ' + tt + ' times the second, so the ' + X + ' coefficient must be too: ' + K + ' = ' + tt + ' × ' + num(p) + ' = ' + num(tt * p) + '.',
        'The right sides are not in the same ratio (' + num(cc) + ' ≠ ' + tt + ' × ' + num(s) + '), so the lines are parallel, not the same line.'] };
  }
  if (t === 'd') {
    var CTX = r.pick([['shirts', 'cotton shirts', 'silk shirts'], ['tickets', 'student tickets', 'general tickets'], ['plants', 'small plants', 'large plants'], ['books', 'paperback books', 'hardcover books']]);
    var pa = r.i(4, 14), pb = pa + r.i(3, 12), n1 = r.i(10, 50), n2 = r.i(10, 50), N = n1 + n2, Tt = pa * n1 + pb * n2;
    return { tp: 'sysd', x: { pa: pa, pb: pb, N: N, T: Tt }, q: 'A store sold ' + N + ' ' + CTX[0] + ': ' + CTX[1] + ' for ' + money(pa) + ' each and ' + CTX[2] + ' for ' + money(pb) + ' each. The total sales were ' + money(Tt) + '. How many ' + CTX[2] + ' did the store sell?',
      num: { right: n2, whole: 1, w2: [n1, Math.round(N / 2), Math.floor(Tt / pb)], wrong: [n1, fr(Tt, pb), fr(N, 2), fr(Tt - pb * N, pa - pb)] },
      s: ['Let ' + V('c') + ' and ' + V('s') + ' be the numbers of each. ' + V('c') + ' + ' + V('s') + ' = ' + N + ' and ' + pa + V('c') + ' + ' + pb + V('s') + ' = ' + num(Tt) + '.',
        'Replace ' + V('c') + ' with ' + N + ' ' + MI + ' ' + V('s') + ': ' + pa + '(' + N + ' ' + MI + ' ' + V('s') + ') + ' + pb + V('s') + ' = ' + num(Tt) + ', so ' + (pb - pa) + V('s') + ' = ' + num(Tt - pa * N) + ' and ' + V('s') + ' = ' + n2 + '.'] };
  }
  var kind = r.pick([0, 1, 2]); p = nz(r, -5, 6); q = nz(r, -5, 6); s = nz(r, -12, 12); var mu = r.pick([2, 3, -2]);
  var a2b = kind === 0 ? p + r.pick([1, -1, 2]) : p * mu, b2b = q * mu, c2b = kind === 2 ? s * mu : s * mu + nz(r, -4, 4);
  while (kind === 0 && (a2b * q === p * b2b || a2b === 0)) a2b++;
  return { tp: 'syse', x: { p: p, q: q, s: s, a2: a2b, b2: b2b, c2: c2b }, q: 'How many solutions does the following system of equations have?<br>' + T([[p, X], [q, Y]]) + ' = ' + num(s) + '<br>' + T([[a2b, X], [b2b, Y]]) + ' = ' + num(c2b),
    mc: { fixed: ['Zero', 'Exactly one', 'Exactly two', 'Infinitely many'], a: kind === 0 ? 1 : kind === 1 ? 0 : 3 },
    s: [kind === 0 ? 'The coefficients are not in the same ratio, so the lines have different slopes and cross once.' : 'The second equation\'s ' + X + ' and ' + Y + ' coefficients are ' + num(mu) + ' times the first\'s, so the lines are parallel.',
      kind === 1 ? 'But ' + num(c2b) + ' is not ' + num(mu) + ' × ' + num(s) + ', so they are different lines: no solution.' : kind === 2 ? 'And ' + num(c2b) + ' = ' + num(mu) + ' × ' + num(s) + ', so they are the same line: infinitely many solutions.' : 'Exactly one solution.'] };
};

G.ineq = function (r, l) {
  var t = l === 1 ? 'a' : l === 2 ? r.pick(['a', 'b']) : r.pick(['c', 'a']);
  if (t === 'a') {
    var a = l === 1 ? r.i(2, 7) : nz(r, -6, 6), bnd = r.i(-6, 9), b = nz(r, -20, 20), c = a * bnd + b, op = r.pick(['>', '<', '≥', '≤']);
    var test = function (x) { var v = a * x + b; return op === '>' ? v > c : op === '<' ? v < c : op === '≥' ? v >= c : v <= c; };
    var cands = []; for (var x = bnd - 5; x <= bnd + 5; x++) cands.push(x);
    var good = r.shuf(cands.filter(test)), bad = r.shuf(cands.filter(function (x) { return !test(x); }));
    if (bad.indexOf(bnd) >= 0) { bad.splice(bad.indexOf(bnd), 1); bad.unshift(bnd); }
    var opts = [good[0]].concat(bad.slice(0, 3)).sort(function (u, v) { return u - v; });
    return { tp: 'ineqa', x: { a: a, b: b, c: c, op: op }, q: 'Which of the following values of ' + X + ' is a solution to the inequality ' + lin(a, b) + ' ' + op + ' ' + num(c) + '?',
      mc: { fixed: opts.map(num), a: opts.indexOf(good[0]), vals: opts },
      s: [(b > 0 ? 'Subtract ' + b : 'Add ' + (-b)) + ': ' + T([[a, X]]) + ' ' + op + ' ' + num(c - b) + '.',
        'Divide by ' + num(a) + (a < 0 ? ', and flip the sign because you divided by a negative number' : '') + ': ' + X + ' ' + (a < 0 ? { '>': '<', '<': '>', '≥': '≤', '≤': '≥' }[op] : op) + ' ' + num(bnd) + '.',
        'Of the options, only ' + num(good[0]) + ' fits.'] };
  }
  if (t === 'b') {
    var C = r.pick([
      { s: 'A delivery van can carry at most {W} kilograms. The driver weighs {D} kilograms and each box weighs {B} kilograms. What is the greatest number of boxes the van can carry on one trip?', mx: 1, W: [900, 1500], D: [60, 95], B: [18, 45] },
      { s: 'An elevator can carry at most {W} pounds. An operator weighing {D} pounds rides with crates that weigh {B} pounds each. What is the greatest number of crates that can go in one trip?', mx: 1, W: [1800, 3000], D: [140, 220], B: [55, 95] },
      { s: 'Maya has saved {D} dollars and saves {B} dollars each week. What is the least number of weeks until she has at least {W} dollars?', mx: 0, W: [600, 1400], D: [40, 180], B: [25, 60] },
      { s: 'A club has raised {D} dollars and raises {B} dollars at each bake sale. What is the least number of bake sales needed to raise a total of at least {W} dollars?', mx: 0, W: [900, 2000], D: [100, 300], B: [55, 120] }]);
    var W = r.i(C.W[0], C.W[1]), D = r.i(C.D[0], C.D[1]), B = r.i(C.B[0], C.B[1]), ex = (W - D) / B, ans = C.mx ? Math.floor(ex) : Math.ceil(ex);
    if (ans === ex) { W += r.i(1, B - 1); ex = (W - D) / B; ans = C.mx ? Math.floor(ex) : Math.ceil(ex); }
    return { tp: 'ineqb', x: { W: W, D: D, B: B, mx: C.mx }, q: C.s.replace('{W}', num(W)).replace('{D}', num(D)).replace('{B}', num(B)).replace(/(\d+) dollars/g, '$$$1'),
      num: { right: ans, wrong: C.mx ? [ans + 1, Math.floor(W / B), ans - 1] : [ans - 1, Math.ceil(W / B), ans + 1] },
      s: ['Write the inequality: ' + D + ' + ' + B + V('n') + (C.mx ? ' ≤ ' : ' ≥ ') + num(W) + '.', 'So ' + V('n') + (C.mx ? ' ≤ ' : ' ≥ ') + num(W - D) + ' ÷ ' + B + ' ≈ ' + num(Math.round(ex * 100) / 100) + '.',
        C.mx ? 'The number must be a whole number no bigger than that: ' + ans + '. (' + (ans + 1) + ' would go over the limit.)' : 'It must be a whole number at least that big: ' + ans + '. (' + (ans - 1) + ' would fall short.)'] };
  }
  var m1 = nz(r, -3, 3), c1 = r.i(-4, 4), m2 = nz(r, -3, 3), c2 = r.i(-3, 6); while (m2 === m1) m2 = nz(r, -3, 3);
  var o1 = r.pick(['>', '≥']), o2 = r.pick(['<', '≤']);
  var ok1 = function (p) { var v = m1 * p[0] + c1; return o1 === '>' ? p[1] > v : p[1] >= v; }, ok2 = function (p) { var v = m2 * p[0] + c2; return o2 === '<' ? p[1] < v : p[1] <= v; };
  var pts = []; for (var px = -5; px <= 5; px++) for (var py = -8; py <= 8; py++) pts.push([px, py]);
  var sat = r.shuf(pts.filter(function (p) { return ok1(p) && ok2(p); })), half = r.shuf(pts.filter(function (p) { return ok1(p) !== ok2(p); }));
  if (!sat.length) return G.ineq(r, 2);
  var ch = [sat[0]].concat(half.slice(0, 3)).sort(function (u, v) { return u[0] - v[0] || u[1] - v[1]; });
  return { tp: 'ineqc', x: { m1: m1, c1: c1, o1: o1, m2: m2, c2: c2, o2: o2 }, q: Y + ' ' + o1 + ' ' + lin(m1, c1) + '<br>' + Y + ' ' + o2 + ' ' + lin(m2, c2) + '<br>Which point ' + pt(X, Y) + ' is a solution to the system of inequalities?',
    mc: { fixed: ch.map(function (p) { return pt(p[0], p[1]); }), a: ch.indexOf(sat[0]), vals: ch },
    s: ['Test each point in both inequalities; it must satisfy both.', 'For ' + pt(sat[0][0], sat[0][1]) + ': ' + num(m1 * sat[0][0] + c1) + ' and ' + num(m2 * sat[0][0] + c2) + ' are the two boundary values, and ' + num(sat[0][1]) + ' is ' + o1 + ' the first and ' + o2 + ' the second.',
      'Each of the other points fails one of the two inequalities.', 'Desmos check: graph both inequalities and look for the point in the overlap.'] };
};

G.equiv = function (r, l, v2) {
  var t = l === 1 ? 'a' : l === 2 ? r.pick(['b', 'c']) : r.pick(['d', 'e', 'f']);
  if (t === 'a') {
    var a = r.i(2, 6), b = r.i(1, 6), c = nz(r, -9, 9), d = r.i(2, 6), e = r.i(1, 5), f = nz(r, -9, 9); if (a * b === d * e) e++;
    var X1 = a * b - d * e, C1 = a * c - d * f;
    var mk = function (p, q) { return lin(p, q); };
    var wrongs = [[X1, a * c + d * f], [X1, a * c - f], [a * b + d * e, C1], [X1, c - f]].filter(function (o) { return !(o[0] === X1 && o[1] === C1); });
    var seen = {}; wrongs = wrongs.filter(function (o) { var k = o.join(); if (seen[k]) return false; seen[k] = 1; return true; });
    while (wrongs.length < 3) { var nw = [X1, C1 + wrongs.length + 1]; wrongs.push(nw); }
    return { tp: 'equiva', x: { a: a, b: b, c: c, d: d, e: e, f: f }, q: 'Which expression is equivalent to ' + a + '(' + lin(b, c) + ') ' + MI + ' ' + d + '(' + lin(e, f) + ')?',
      mc: { right: mk(X1, C1), wrong: wrongs.slice(0, 3).map(function (o) { return mk(o[0], o[1]); }) },
      s: ['Distribute both: ' + lin(a * b, a * c) + ' and ' + lin(-d * e, -d * f) + ' (the minus sign applies to both terms in the second bracket).',
        'Combine like terms: ' + mk(X1, C1) + '.'] };
  }
  if (t === 'b') {
    var p = r.i(1, 5), q = nz(r, -9, 9), s2 = r.i(1, 5), u = nz(r, -9, 9);
    var A = p * s2, B = p * u + q * s2, C = q * u, cands = [[A, 0, C], [A, p * u - q * s2, C], [A, B, -C], [p + s2, B, C], [A, q + u, C], [A, q * s2 - p * u, C], [A, -B, C], [A, B + 2 * (B >= 0 ? 1 : -1), C]];
    var right = quad(A, B, C), ws = []; cands.forEach(function (o) { var h = quad(o[0], o[1], o[2]); if (h !== right && ws.indexOf(h) < 0) ws.push(h); });
    return { tp: 'equivb', x: { p: p, q: q, s: s2, u: u }, q: 'Which expression is equivalent to (' + lin(p, q) + ')(' + lin(s2, u) + ')?',
      mc: { right: right, wrong: ws.slice(0, 3) },
      s: ['Multiply every term in the first bracket by every term in the second.', 'First terms: ' + T([[A, X + P(2)]]) + '. Outer and inner: ' + T([[p * u, X]]) + ' and ' + T([[q * s2, X]]) + ', which make ' + T([[B, X]]) + '. Last terms: ' + num(C) + '.', 'So the product is ' + right + '.'] };
  }
  if (t === 'c') {
    var r1 = nz(r, -9, 9), r2 = nz(r, -9, 9); while (r2 === r1 || r2 === -r1) r2 = nz(r, -9, 9);
    var bb = -(r1 + r2), cc = r1 * r2, poly = function (x) { return x * x + bb * x + cc; };
    var cand = [-r1, -r2, r1 + r2, cc, -cc, r1 - r2, r2 - r1, 2 * r1].filter(function (z, i, all) { return z !== 0 && poly(z) !== 0 && all.indexOf(z) === i; });
    var picks = r.shuf(cand).slice(0, 3), fac = function (root) { return '(' + lin(1, -root) + ')'; };
    return { tp: 'equivc', x: { b: bb, c: cc }, q: 'Which of the following is a factor of ' + quad(1, bb, cc) + '?',
      mc: { right: fac(r1), wrong: picks.map(fac) },
      s: ['Find two numbers that multiply to ' + num(cc) + ' and add to ' + num(bb) + ': ' + num(-r1) + ' and ' + num(-r2) + '.', 'So ' + quad(1, bb, cc) + ' = ' + fac(r1) + fac(r2) + ', and ' + fac(r1) + ' is a factor.'] };
  }
  if (t === 'd') {
    var p3 = r.i(2, 5), q3 = nz(r, -7, 7), r3 = r.i(2, 5), s3 = nz(r, -7, 7), bv = V('b'), kv = V('k');
    while (p3 * s3 + q3 * r3 === 0) s3 = nz(r, -7, 7);
    var k = p3 * s3 + q3 * r3;
    return { tp: 'equivd', x: { p: p3, q: q3, r: r3, s: s3 }, q: 'In the equation (' + lin(p3, q3) + ')(' + T([[1, bv + X], [s3]]) + ') = ' + T([[p3 * r3, X + P(2)], [1, kv + X], [q3 * s3]]) + ', ' + bv + ' and ' + kv + ' are constants. What is the value of ' + kv + '?',
      num: { right: k, wrong: [p3 * s3, q3 * r3, p3 * s3 - q3 * r3, p3 * r3 + q3 * s3] },
      s: ['Compare the ' + X + P(2) + ' terms: ' + p3 + bv + ' = ' + p3 * r3 + ', so ' + bv + ' = ' + r3 + '.', 'The ' + X + ' term comes from the outer and inner products: ' + p3 + '(' + num(s3) + ') + ' + (q3 < 0 ? '(' + num(q3) + ')' : num(q3)) + '(' + r3 + ') = ' + num(k) + '.', 'So ' + kv + ' = ' + num(k) + '.'] };
  }
  if (t === 'e') {
    var pa = nz(r, -8, 8), qa = nz(r, -8, 8); while (qa === pa) qa = nz(r, -8, 8);
    var top = quad(1, pa + qa, pa * qa), right2 = lin(1, qa), w2 = [lin(1, -qa), lin(1, pa), lin(1, pa * qa), lin(1, pa + qa), lin(1, -pa), lin(1, qa - pa), lin(1, 2 * qa)].filter(function (z, i, all) { return z !== right2 && all.indexOf(z) === i; });
    return { tp: 'equive', x: { p: pa, q: qa }, q: 'Which expression is equivalent to ' + F(top, lin(1, pa)) + ', for ' + X + ' ≠ ' + num(-pa) + '?',
      mc: { right: right2, wrong: w2.slice(0, 3) },
      s: ['Factor the top: ' + quad(1, pa + qa, pa * qa) + ' = (' + lin(1, pa) + ')(' + lin(1, qa) + ').', 'Cancel the common factor (' + lin(1, pa) + '): the result is ' + right2 + '.'] };
  }
  var lo = v2 ? 2 : 1, ea = r.i(2, 7), eb = r.i(2, 7), ec = r.i(lo, 6); if (ea === 2 && eb === 2) eb = 3; while (ea + eb - ec <= (v2 ? 1 : 0)) ec = r.i(lo, 6);
  var e1 = ea + eb - ec, opts = [e1, ea * eb - ec, ea + eb + ec, ea * eb + ec, e1 + 1].filter(function (z, i, all) { return z > 0 && all.indexOf(z) === i; });
  return { tp: 'equivf', x: { a: ea, b: eb, c: ec }, q: 'Which expression is equivalent to ' + F(X + P(ea) + ' · ' + X + P(eb), X + P(ec)) + ', for ' + X + ' &gt; 0?',
    mc: { right: X + P(e1), wrong: opts.slice(1, 4).map(function (z) { return X + P(z); }) },
    s: ['Multiplying powers of the same base adds the exponents: ' + X + P(ea) + ' · ' + X + P(eb) + ' = ' + X + P(ea + eb) + '.', 'Dividing subtracts them: ' + X + P(ea + eb) + ' ÷ ' + X + P(ec) + ' = ' + X + P(e1) + '.'] };
};

G.nonlin = function (r, l) {
  var t = l === 1 ? r.pick(['a', 'b']) : l === 2 ? r.pick(['c', 'd']) : r.pick(['e', 'f', 'g']);
  if (t === 'a') {
    var k = r.i(2, 12), h = r.i(-k + 1, k - 1);
    return { tp: 'nonlina', x: { h: h, k: k }, q: 'What is the positive solution to the equation (' + lin(1, -h) + ')' + P(2) + ' = ' + k * k + '?',
      num: { right: h + k, wrong: [h - k, k, k - h, k * k + h] },
      s: ['Take the square root of both sides: ' + lin(1, -h) + ' = ' + k + ' or ' + lin(1, -h) + ' = ' + MI + k + '.', 'So ' + X + ' = ' + num(h + k) + ' or ' + X + ' = ' + num(h - k) + '. The positive one is ' + num(h + k) + '.'] };
  }
  if (t === 'b') {
    var b = r.i(2, 11), a = nz(r, -15, 20);
    return { tp: 'nonlinb', x: { a: a, b: b }, q: 'What is the solution to the equation ' + SQ(lin(1, a)) + ' = ' + b + '?',
      num: { right: b * b - a, wrong: [b - a, b * b + a, (b - a) * (b - a), b * b] },
      s: ['Square both sides: ' + lin(1, a) + ' = ' + b * b + '.', 'So ' + X + ' = ' + num(b * b - a) + '. Check: ' + SQ(num(b * b)) + ' = ' + b + '.'] };
  }
  if (t === 'c') {
    var a2 = r.i(2, 6), r1 = nz(r, -8, 8), r2 = nz(r, -8, 8), sum = r.chance(0.6), bq = -a2 * (r1 + r2), cq = a2 * r1 * r2;
    return { tp: 'nonlinc', x: { a: a2, b: bq, c: cq, sum: sum }, q: 'What is the ' + (sum ? 'sum' : 'product') + ' of the solutions to the equation ' + quad(a2, bq, cq) + ' = 0?',
      num: { right: sum ? r1 + r2 : r1 * r2, wrong: sum ? [-(r1 + r2), bq, fr(cq, a2) , r1 * r2] : [-(r1 * r2), cq, r1 + r2, fr(bq, a2)] },
      s: ['Divide by ' + a2 + ': ' + quad(1, -(r1 + r2), r1 * r2) + ' = 0.', sum ? 'For ' + X + P(2) + ' + ' + V('b') + X + ' + ' + V('c') + ' = 0, the solutions add up to ' + MI + V('b') + ': here ' + num(r1 + r2) + '.' : 'For ' + X + P(2) + ' + ' + V('b') + X + ' + ' + V('c') + ' = 0, the solutions multiply to ' + V('c') + ': here ' + num(r1 * r2) + '.',
        'Check by factoring: ' + a2 + '(' + lin(1, -r1) + ')(' + lin(1, -r2) + ') = 0, so the solutions are ' + num(r1) + ' and ' + num(r2) + '.'] };
  }
  if (t === 'd') {
    var p1 = r.i(-6, 2), p2 = p1 + r.i(2, 7), m = nz(r, -3, 4), n = r.i(-6, 6), b2 = m - (p1 + p2), c2 = n + p1 * p2, askY = r.chance(0.4);
    return { tp: 'nonlind', x: { b: b2, c: c2, m: m, n: n, askY: askY }, q: Y + ' = ' + quad(1, b2, c2) + '<br>' + Y + ' = ' + lin(m, n) + '<br>The graphs of the equations intersect at two points, ' + pt(V('x') + '<sub>1</sub>', V('y') + '<sub>1</sub>') + ' and ' + pt(V('x') + '<sub>2</sub>', V('y') + '<sub>2</sub>') + ', where ' + V('x') + '<sub>1</sub> &lt; ' + V('x') + '<sub>2</sub>. What is the value of ' + (askY ? V('y') + '<sub>2</sub>' : V('x') + '<sub>2</sub>') + '?',
      num: { right: askY ? m * p2 + n : p2, wrong: askY ? [m * p1 + n, p2, m * p2 - n] : [p1, -p2, m * p2 + n, -p1] },
      s: ['Set the right sides equal: ' + quad(1, b2, c2) + ' = ' + lin(m, n) + ', so ' + quad(1, b2 - m, c2 - n) + ' = 0.', 'Factor: (' + lin(1, -p1) + ')(' + lin(1, -p2) + ') = 0, so ' + X + ' = ' + num(p1) + ' or ' + num(p2) + '. The larger is ' + num(p2) + '.',
        askY ? 'Then ' + V('y') + '<sub>2</sub> = ' + num(m) + '(' + num(p2) + ')' + pm(n) + ' = ' + num(m * p2 + n) + '.' : 'Desmos check: graph both and click the right-hand intersection.'] };
  }
  if (t === 'e') {
    var ta = r.i(1, 4), ub = r.i(1, 6), A = ta * ta, C = ub * ub, k2 = 2 * ta * ub, kv = V('k');
    return { tp: 'nonline', x: { A: A, C: C }, q: 'In the equation ' + T([[A, X + P(2)], [1, kv + X], [C]]) + ' = 0, ' + kv + ' is a positive constant. If the equation has exactly one real solution, what is the value of ' + kv + '?',
      num: { right: k2, wrong: [ta * ub, 4 * ta * ub, A + C, 4 * A * C] },
      s: ['A quadratic has exactly one real solution when the discriminant is zero: ' + kv + P(2) + ' ' + MI + ' 4(' + A + ')(' + C + ') = 0.', 'So ' + kv + P(2) + ' = ' + 4 * A * C + ' and ' + kv + ' = ' + k2 + ' (positive).'] };
  }
  if (t === 'f') {
    var a3 = r.i(1, 5), b3 = nz(r, -9, 9), c3 = nz(r, -9, 9), D = b3 * b3 - 4 * a3 * c3, kind = D > 0 ? 2 : D === 0 ? 1 : 0;
    if (r.chance(0.3) && kind === 2) { c3 = Math.floor(b3 * b3 / (4 * a3)) + r.i(1, 4); D = b3 * b3 - 4 * a3 * c3; kind = D > 0 ? 2 : D === 0 ? 1 : 0; }
    return { tp: 'nonlinf', x: { a: a3, b: b3, c: c3 }, q: 'How many distinct real solutions does the equation ' + quad(a3, b3, c3) + ' = 0 have?',
      mc: { fixed: ['Zero', 'Exactly one', 'Exactly two', 'Infinitely many'], a: kind },
      s: ['Use the discriminant ' + V('b') + P(2) + ' ' + MI + ' 4' + V('a') + V('c') + ' = (' + num(b3) + ')' + P(2) + ' ' + MI + ' 4(' + a3 + ')(' + num(c3) + ') = ' + num(D) + '.',
        D > 0 ? 'It is positive, so there are two real solutions.' : D === 0 ? 'It is zero, so there is exactly one real solution.' : 'It is negative, so there are no real solutions.'] };
  }
  var rr = r.i(2, 7), cg = rr * (rr - 1), other = 1 - rr;
  return { tp: 'nonling', x: { c: cg }, q: 'What is the solution set of the equation ' + SQ(lin(1, cg)) + ' = ' + X + '?',
    mc: { fixed: ['{' + num(other) + '}', '{' + num(rr) + '}', '{' + num(other) + ', ' + num(rr) + '}', 'There are no solutions.'], a: 1 },
    s: ['Square both sides: ' + lin(1, cg) + ' = ' + X + P(2) + ', so ' + quad(1, -1, -cg) + ' = 0 and (' + lin(1, -rr) + ')(' + lin(1, -other) + ') = 0.', 'That gives ' + X + ' = ' + rr + ' or ' + X + ' = ' + num(other) + '.',
      'Check in the original: a square root is never negative, so ' + X + ' = ' + num(other) + ' does not work (' + SQ(num(cg + other)) + ' = ' + num(-other) + ', not ' + num(other) + '). Only ' + rr + ' remains.'] };
};

G.nfun = function (r, l) {
  var t = l === 1 ? r.pick(['a', 'b']) : l === 2 ? r.pick(['c', 'd', 'e']) : r.pick(['f', 'g', 'h']), f = V('f');
  if (t === 'a') {
    var a = nz(r, -3, 4), b = r.i(-6, 6), c = r.i(-10, 10), k = nz(r, -4, 5);
    return { tp: 'nfuna', x: { a: a, b: b, c: c, k: k }, q: 'The function ' + f + ' is defined by ' + fx() + ' = ' + quad(a, b, c) + '. What is the value of ' + fx('f', num(k)) + '?',
      num: { right: a * k * k + b * k + c, wrong: [-a * k * k + b * k + c, a * 2 * k + b * k + c, a * k * k - b * k + c, (a * k) * (a * k) + b * k + c] },
      s: ['Substitute ' + X + ' = ' + num(k) + ', squaring first: ' + a + '(' + num(k) + ')' + P(2) + ' = ' + num(a * k * k) + '.', 'Then ' + num(a * k * k) + pm(b * k) + pm(c) + ' = ' + num(a * k * k + b * k + c) + '.'] };
  }
  if (t === 'b') {
    var a1 = r.i(2, 9), b1 = r.i(2, 5), k1 = r.i(2, 4);
    return { tp: 'nfunb', x: { a: a1, b: b1, k: k1 }, q: 'The function ' + f + ' is defined by ' + fx() + ' = ' + a1 + '(' + b1 + ')' + P(X) + '. What is the value of ' + fx('f', k1) + '?',
      num: { right: a1 * Math.pow(b1, k1), wrong: [Math.pow(a1 * b1, k1), a1 * b1 * k1, a1 + Math.pow(b1, k1)] },
      s: ['Work out the power first: ' + b1 + P(k1) + ' = ' + Math.pow(b1, k1) + '.', 'Then multiply: ' + a1 + ' × ' + Math.pow(b1, k1) + ' = ' + a1 * Math.pow(b1, k1) + '.'] };
  }
  if (t === 'c') {
    var P0 = r.i(12, 90) * 100, rate = r.pick([2, 3, 4, 5, 6, 8, 12, 15]), up = r.chance(0.5), gr = up ? 1 + rate / 100 : 1 - rate / 100, tv = V('t');
    var TH = r.pick(up ? [['the population of a town', 0], ['the number of members of an online club', 0], ['the value of an investment', 1]] : [['the value of a car', 1], ['the number of fish in a lake', 0], ['the value of a computer', 1]]), thing = TH[0];
    var form = function (base) { return num(P0) + '(' + num(base) + ')' + P(tv); };
    return { tp: 'nfunc', x: { up: up, rate: rate }, q: 'In 2020, ' + thing + ' was ' + (TH[1] ? money(P0) : num(P0)) + '. Each year it ' + (up ? 'increases' : 'decreases') + ' by ' + rate + '% of the previous year\'s value. Which function gives the value ' + tv + ' years after 2020?',
      mc: { right: form(gr), wrong: [form(up ? 1 - rate / 100 : 1 + rate / 100), form(rate / 100), num(P0) + ' + ' + num(rate / 100 * P0) + tv] },
      s: [(up ? 'Increasing' : 'Decreasing') + ' by ' + rate + '% means multiplying by ' + (up ? '1 + ' : '1 ' + MI + ' ') + num(rate / 100) + ' = ' + num(gr) + ' each year.', 'After ' + tv + ' years: ' + form(gr) + '.'] };
  }
  if (t === 'd') {
    var p = r.i(-8, 4), q = p + 2 * r.i(1, 5), vx = (p + q) / 2;
    return { tp: 'nfund', x: { p: p, q: q }, q: 'What is the ' + X + '-coordinate of the vertex of the graph of ' + Y + ' = (' + lin(1, -p) + ')(' + lin(1, -q) + ') in the ' + X + Y + '-plane?',
      num: { right: vx, wrong: [-vx, p + q, p * q, (vx - p) * (vx - q)] },
      s: ['The zeros are ' + X + ' = ' + num(p) + ' and ' + X + ' = ' + num(q) + '.', 'A parabola is symmetric, so the vertex is halfway between them: (' + num(p) + ' + ' + num(q) + ') ÷ 2 = ' + num(vx) + '.'] };
  }
  if (t === 'e') {
    var a2 = r.pick([1, 2, 3, -1, -2]), h = r.i(-6, 6), k = r.i(-9, 9), mn = a2 > 0;
    return { tp: 'nfune', x: { a: a2, h: h, k: k }, q: 'The function ' + f + ' is defined by ' + fx() + ' = ' + (a2 === 1 ? '' : a2 === -1 ? MI : num(a2)) + '(' + lin(1, -h) + ')' + P(2) + pm(k) + '. What is the ' + (mn ? 'minimum' : 'maximum') + ' value of ' + fx() + '?',
      num: { right: k, wrong: [h, -k, a2 * k, k - h].filter(function (z) { return z !== k; }) },
      s: ['A square is never negative, so (' + lin(1, -h) + ')' + P(2) + ' is smallest (zero) when ' + X + ' = ' + num(h) + '.', mn ? 'Since the coefficient is positive, the smallest value of ' + fx() + ' is ' + num(k) + '.' : 'The coefficient is negative, so the largest value of ' + fx() + ' is ' + num(k) + '.'] };
  }
  if (t === 'f') {
    var hh = r.i(1, 6), kk = nz(r, -8, 8), a3 = r.i(-5, 8), b3 = r.i(-10, 15), g = V('g');
    return { tp: 'nfunf', x: { h: hh, k: kk, a: a3, b: b3 }, q: 'The function ' + g + ' is defined by ' + fx('g') + ' = ' + fx('f', lin(1, -hh)) + pm(kk) + '. If ' + fx('f', num(a3)) + ' = ' + num(b3) + ', what is the value of ' + fx('g', num(a3 + hh)) + '?',
      num: { right: b3 + kk, wrong: [b3 - kk, b3 + hh + kk, b3, b3 + hh] },
      s: [fx('g', num(a3 + hh)) + ' = ' + fx('f', num(a3 + hh) + ' ' + MI + ' ' + hh) + pm(kk) + ' = ' + fx('f', num(a3)) + pm(kk) + '.', 'So ' + fx('g', num(a3 + hh)) + ' = ' + num(b3) + pm(kk) + ' = ' + num(b3 + kk) + '.'] };
  }
  if (t === 'g') {
    var pz = nz(r, -6, 6), qz = nz(r, -6, 6); while (qz === pz) qz = nz(r, -6, 6);
    var cz = nz(r, -24, 24), kz = r.i(-6, 8); while (kz === pz || kz === qz || kz === 0) kz = r.i(-6, 8);
    var A = fr(cz, pz * qz), fk = fr(A[0] * (kz - pz) * (kz - qz), A[1]), plain = (kz - pz) * (kz - qz);
    return { tp: 'nfung', x: { p: pz, q: qz, c: cz, k: kz }, q: 'A quadratic function ' + f + ' has zeros at ' + X + ' = ' + num(pz) + ' and ' + X + ' = ' + num(qz) + ', and ' + fx('f', 0) + ' = ' + num(cz) + '. What is the value of ' + fx('f', num(kz)) + '?',
      num: { right: fk, wrong: [plain, plain + cz, fr(-A[0] * plain, A[1]), fr(cz * plain, pz + qz || 1)] },
      s: ['With those zeros, ' + fx() + ' = ' + V('a') + '(' + lin(1, -pz) + ')(' + lin(1, -qz) + ') for some constant ' + V('a') + '.', 'Use ' + fx('f', 0) + ': ' + V('a') + '(' + num(-pz) + ')(' + num(-qz) + ') = ' + num(cz) + ', so ' + V('a') + ' = ' + RQ(A) + '.',
        'Then ' + fx('f', num(kz)) + ' = ' + RQ(A) + '(' + num(kz - pz) + ')(' + num(kz - qz) + ') = ' + RQ(fk) + '.'] };
  }
  var bb = r.i(2, 5), nn = r.i(2, 3), ab = r.i(2, 9), kv = V('k');
  return { tp: 'nfunh', x: { b: bb, n: nn }, q: 'The function ' + f + ' is defined by ' + fx() + ' = ' + ab + '(' + bb + ')' + P(X) + '. For all ' + X + ', ' + fx('f', lin(1, nn)) + ' = ' + kv + fx() + '. What is the value of ' + kv + '?',
    num: { right: Math.pow(bb, nn), wrong: [bb * nn, ab * Math.pow(bb, nn), bb + nn, Math.pow(nn, bb)] },
    s: [fx('f', lin(1, nn)) + ' = ' + ab + '(' + bb + ')' + P(X + ' + ' + nn) + ' = ' + ab + '(' + bb + ')' + P(X) + ' · ' + bb + P(nn) + '.', 'So ' + fx('f', lin(1, nn)) + ' = ' + bb + P(nn) + ' · ' + fx() + ', and ' + kv + ' = ' + Math.pow(bb, nn) + '.'] };
};

G.ratio = function (r, l) {
  var t = l === 1 ? r.pick(['a', 'b']) : l === 2 ? r.pick(['c', 'd']) : r.pick(['e', 'f', 'g']);
  if (t === 'a') {
    var C = r.pick([['A car travels', 'miles', 'on', 'gallons of gas'], ['A printer prints', 'pages', 'in', 'minutes'], ['A machine fills', 'bottles', 'in', 'hours'], ['A cyclist rides', 'kilometers', 'in', 'hours']]);
    var unit = r.i(3, 40), g1 = r.i(2, 9), g2 = r.i(4, 25); while (g2 === g1) g2 = r.i(4, 25);
    return { tp: 'ratioa', x: { u: unit, g1: g1, g2: g2 }, q: C[0] + ' ' + unit * g1 + ' ' + C[1] + ' ' + C[2] + ' ' + g1 + ' ' + C[3] + '. At this rate, how many ' + C[1] + ' ' + (C[2] === 'on' ? 'can it travel on' : 'in') + ' ' + g2 + ' ' + C[3] + '?',
      num: { right: unit * g2, whole: 1, wrong: [unit * g1 * g2, unit * g1 + g2, fr(g2 * g1, unit), unit * (g2 - g1)] },
      s: ['Rate: ' + unit * g1 + ' ÷ ' + g1 + ' = ' + unit + ' ' + C[1] + ' per ' + C[3].split(' ')[0].replace(/s$/, '') + '.', 'For ' + g2 + ': ' + unit + ' × ' + g2 + ' = ' + unit * g2 + '.'] };
  }
  if (t === 'b') {
    var p = r.i(1, 7), q = r.i(2, 9); while (q === p || gcd(p, q) > 1) q = r.i(2, 9); var k = r.i(3, 15), Tt = (p + q) * k, aa = V('a'), bv = V('b');
    return { tp: 'ratiob', x: { p: p, q: q, T: Tt }, q: 'The ratio of ' + aa + ' to ' + bv + ' is ' + p + ' to ' + q + '. If ' + aa + ' + ' + bv + ' = ' + Tt + ', what is the value of ' + bv + '?',
      num: { right: q * k, wrong: [p * k, fr(Tt * q, p), Tt - q, fr(Tt, q)] },
      s: ['Together there are ' + p + ' + ' + q + ' = ' + (p + q) + ' parts, so each part is ' + Tt + ' ÷ ' + (p + q) + ' = ' + k + '.', bv + ' is ' + q + ' parts: ' + q + ' × ' + k + ' = ' + q * k + '.'] };
  }
  if (t === 'c') {
    var toKmh = r.chance(0.5), ms = toKmh ? r.i(2, 30) : null, kmh = toKmh ? null : 18 * r.i(1, 8);
    if (toKmh) return { tp: 'ratioc', x: { ms: ms }, q: 'An object moves at a constant speed of ' + ms + ' meters per second. What is its speed in kilometers per hour? (1 kilometer = 1,000 meters)',
      num: { right: ms * 3.6, wrong: [ms * 60 / 1000 , ms * 1000 / 3600 , ms * 36, ms * 60] },
      s: ['In one hour there are 3,600 seconds: ' + ms + ' × 3,600 = ' + num(ms * 3600) + ' meters per hour.', 'Divide by 1,000 to get kilometers: ' + num(ms * 3.6) + ' kilometers per hour.'] };
    return { tp: 'ratioc', x: { kmh: kmh }, q: 'A train travels at a constant speed of ' + kmh + ' kilometers per hour. What is its speed in meters per second? (1 kilometer = 1,000 meters)',
      num: { right: kmh / 3.6, wrong: [kmh * 3.6, kmh * 1000 / 60, kmh / 60] },
      s: [kmh + ' kilometers per hour is ' + num(kmh * 1000) + ' meters in 3,600 seconds.', num(kmh * 1000) + ' ÷ 3,600 = ' + num(kmh / 3.6) + ' meters per second.'] };
  }
  if (t === 'd') {
    var x1 = r.i(2, 12), y1 = x1 * r.i(2, 6) / r.pick([1, 2]), x2 = r.i(3, 20); while (x2 === x1) x2 = r.i(3, 20);
    var y2 = fr(Math.round(y1 * 2) * x2, x1 * 2), yv = V('y');
    return { tp: 'ratiod', x: { x1: x1, y1: y1, x2: x2 }, q: 'The quantity ' + yv + ' is directly proportional to ' + X + '. When ' + X + ' = ' + x1 + ', ' + yv + ' = ' + num(y1) + '. What is the value of ' + yv + ' when ' + X + ' = ' + x2 + '?',
      num: { right: y2, wrong: [fr(Math.round(x1 * 2) * x2, Math.round(y1 * 2)), y1 + (x2 - x1), fr(Math.round(y1 * 2) * x1, x2 * 2)] },
      s: ['Directly proportional means ' + yv + ' = ' + V('k') + X + '. Here ' + V('k') + ' = ' + num(y1) + ' ÷ ' + x1 + ' = ' + RQ(fr(Math.round(y1 * 2), x1 * 2)) + '.', 'So ' + yv + ' = ' + RQ(fr(Math.round(y1 * 2), x1 * 2)) + ' × ' + x2 + ' = ' + RQ(y2) + '.'] };
  }
  if (t === 'e') {
    var s = r.pick([0.5, 1.5, 2, 2.5, 4]), u = r.pick([5, 10, 20, 25, 50]), n = r.i(3, 18), d = s * n / 2, ans = u * n / 2;
    if (ans !== Math.round(ans)) { n++; d = s * n / 2; ans = u * n / 2; }
    return { tp: 'ratioe', x: { s: s, u: u, d: d }, q: 'On a map, ' + num(s) + ' centimeters represents ' + u + ' kilometers. Two towns are ' + num(d) + ' centimeters apart on the map. What is the actual distance, in kilometers, between the towns?',
      num: { right: ans, wrong: [d * u, fr(Math.round(s * 10) * u, Math.round(d * 10)), u + d, d * s * u] },
      s: ['Each centimeter represents ' + u + ' ÷ ' + num(s) + ' = ' + num(u / s) + ' kilometers.', num(d) + ' × ' + num(u / s) + ' = ' + num(ans) + ' kilometers.'] };
  }
  if (t === 'f') {
    var w = r.i(4, 15) * r.pick([1, 3]), h = r.i(5, 18) * 3; var area = w * h;
    return { tp: 'ratiof', x: { w: w, h: h }, q: 'A rectangular floor is ' + w + ' feet wide and ' + h + ' feet long. What is the area of the floor, in square yards? (1 yard = 3 feet)',
      num: { right: fr(area, 9), wrong: [fr(area, 3), area * 9, fr(area, 27), area] },
      s: ['In yards the floor is ' + RQ(fr(w, 3)) + ' by ' + RQ(fr(h, 3)) + '.', 'Area: ' + RQ(fr(w, 3)) + ' × ' + RQ(fr(h, 3)) + ' = ' + RQ(fr(area, 9)) + ' square yards. (A square yard is 3 × 3 = 9 square feet, so you divide by 9, not 3.)'] };
  }
  var dens = r.pick([2.7, 7.8, 8.9, 11.3, 19.3, 0.9, 1.2]), side = r.i(2, 6), mass = Math.round(dens * side * side * side * 10) / 10;
  return { tp: 'ratiog', x: { dens: dens, side: side }, q: 'A material has a density of ' + num(dens) + ' grams per cubic centimeter. What is the mass, in grams, of a solid cube of the material with edges ' + side + ' centimeters long?',
    num: { right: mass, wrong: [Math.round(dens * side * side * 10) / 10, Math.round(dens * side * 30) / 10, Math.round(side * side * side / dens * 10) / 10], spr: mass < 1000 && String(mass).length <= 5 },
    s: ['Volume of the cube: ' + side + P(3) + ' = ' + side * side * side + ' cubic centimeters.', 'Mass = density × volume = ' + num(dens) + ' × ' + side * side * side + ' = ' + num(mass) + ' grams.'] };
};

G.pct = function (r, l) {
  var t = l === 1 ? r.pick(['a', 'b']) : l === 2 ? r.pick(['c', 'd']) : r.pick(['e', 'f']);
  if (t === 'a') {
    var p = r.pick([5, 12, 15, 20, 25, 30, 35, 40, 45, 60, 75, 120, 150]), N = r.i(2, 30) * 20; if (N === 100) N = 120;
    return { tp: 'pcta', x: { p: p, N: N }, q: 'What is ' + p + '% of ' + N + '?',
      num: { right: p * N / 100, wrong: [fr(N, p), p * N / 10, N - p * N / 100, N + p * N / 100].filter(function (z) { return z !== p * N / 100; }) },
      s: [p + '% means ' + p + ' out of 100, so multiply by ' + num(p / 100) + ': ' + num(p / 100) + ' × ' + N + ' = ' + num(p * N / 100) + '.'] };
  }
  if (t === 'b') {
    var pc = r.pick([4, 8, 15, 24, 35, 45, 55, 64, 72, 85, 125, 140]), N2 = r.pick([25, 50, 75, 200, 250, 300, 400, 500, 800]);
    if ((pc * N2) % 100) N2 = 100 * r.i(2, 9);
    var part = pc * N2 / 100;
    return { tp: 'pctb', x: { part: part, N: N2 }, q: num(part) + ' is what percent of ' + num(N2) + '?',
      num: { right: pc, unit: '%', w2: [pc / 100, Math.round(N2 / part * 1000) / 10, part, N2 - part], wrong: [fr(N2 * 100, part), part, fr(part, N2 * 100)] },
      s: ['Divide the part by the whole: ' + num(part) + ' ÷ ' + num(N2) + ' = ' + num(pc / 100) + '.', 'As a percent: ' + num(pc / 100) + ' × 100 = ' + pc + '%.'] };
  }
  if (t === 'c') {
    var old = r.i(4, 40) * 5, ch = r.pick([10, 20, 25, 30, 40, 50, 60, 15, 35]), up = r.chance(0.55), nw = old * (up ? 100 + ch : 100 - ch) / 100;
    if (nw !== Math.round(nw)) { old = 20 * r.i(2, 15); nw = old * (up ? 100 + ch : 100 - ch) / 100; }
    return { tp: 'pctc', x: { old: old, nw: nw }, q: 'The price of an item changed from ' + money(old) + ' to ' + money(nw) + '. By what percent did the price ' + (up ? 'increase' : 'decrease') + '?',
      num: { right: ch, unit: '%', wrong: [Math.abs(nw - old), up ? 100 + ch : 100 - ch, Math.round(Math.abs(nw - old) / nw * 1000) / 10] },
      s: ['Change: ' + money(Math.abs(nw - old)) + '.', 'Percent change is the change divided by the ORIGINAL price: ' + num(Math.abs(nw - old)) + ' ÷ ' + num(old) + ' = ' + num(ch / 100) + ', which is ' + ch + '%.'] };
  }
  if (t === 'd') {
    var a = r.pick([10, 20, 25, 40, 50, 60]), b = r.pick([10, 20, 25, 40, 50]), fin = (100 + a) * (100 - b) / 100;
    return { tp: 'pctd', x: { a: a, b: b }, q: 'The price of a jacket was increased by ' + a + '%. Later, the new price was decreased by ' + b + '%. The final price is what percent of the original price?',
      num: { right: fin, unit: '%', wrong: [100 + a - b, 100 - a + b, (100 - a) * (100 + b) / 100] },
      s: ['An increase of ' + a + '% multiplies by ' + num(1 + a / 100) + '; a decrease of ' + b + '% multiplies by ' + num(1 - b / 100) + '.', num(1 + a / 100) + ' × ' + num(1 - b / 100) + ' = ' + num(fin / 100) + ', so the final price is ' + num(fin) + '% of the original.',
        'The two changes do not simply add: the second percent is taken of a different price.'] };
  }
  if (t === 'e') {
    var d = r.pick([10, 15, 20, 25, 30, 40]), orig = 20 * r.i(2, 15), sale = orig * (100 - d) / 100;
    return { tp: 'pcte', x: { d: d, sale: sale }, q: 'After a ' + d + '% discount, the sale price of a bicycle is ' + money(sale) + '. What was the price before the discount?',
      num: { right: orig, unit: '$', wrong: [sale * (100 + d) / 100, sale + d, Math.round(sale / (d / 100) * 100) / 100] },
      s: ['The sale price is ' + (100 - d) + '% of the original: ' + num((100 - d) / 100) + V('p') + ' = ' + num(sale) + '.', 'So ' + V('p') + ' = ' + num(sale) + ' ÷ ' + num((100 - d) / 100) + ' = ' + money(orig) + '. (Adding ' + d + '% back on to the sale price gives the wrong answer, because the ' + d + '% was taken from the original price.)'] };
  }
  var a2 = r.pick([20, 40, 50, 60, 75, 80, 120, 150, 200, 250]), b2 = r.pick([20, 30, 40, 50, 60, 80, 120, 150]), pv = V('p'), qv = V('q'), rv = V('r');
  if ((a2 * b2) % 100) b2 = 40;
  return { tp: 'pctf', x: { a: a2, b: b2 }, q: pv + ' is ' + a2 + '% of ' + qv + ', and ' + qv + ' is ' + b2 + '% of ' + rv + '. ' + pv + ' is what percent of ' + rv + '?',
    num: { right: a2 * b2 / 100, unit: '%', wrong: [a2 + b2, Math.abs(a2 - b2), a2 * b2] },
    s: [pv + ' = ' + num(a2 / 100) + qv + ' and ' + qv + ' = ' + num(b2 / 100) + rv + '.', 'So ' + pv + ' = ' + num(a2 / 100) + ' × ' + num(b2 / 100) + rv + ' = ' + num(a2 * b2 / 10000) + rv + ', which is ' + num(a2 * b2 / 100) + '% of ' + rv + '.'] };
};

function mean(a) { return a.reduce(function (s, x) { return s + x; }, 0) / a.length; }
function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
function sd(a) { var m = mean(a); return Math.sqrt(a.reduce(function (s, x) { return s + (x - m) * (x - m); }, 0) / a.length); }
G.data1 = function (r, l) {
  var t = l === 1 ? r.pick(['a', 'b']) : l === 2 ? r.pick(['c', 'd']) : r.pick(['e', 'f']), i, d;
  if (t === 'a') {
    var n = r.i(5, 7), m = r.i(8, 40); d = []; for (i = 0; i < n - 1; i++) d.push(m + r.i(-9, 9)); d.push(n * m - d.reduce(function (s, x) { return s + x; }, 0));
    if (d[n - 1] < 1) return G.data1(r, 1);
    return { tp: 'data1a', x: { d: d }, q: 'What is the mean of the data set ' + d.join(', ') + '?',
      num: { right: m, wrong: [median(d), fr(n * m, n - 1), Math.max.apply(null, d) - Math.min.apply(null, d)].filter(function (z) { return val(z) !== m; }) },
      s: ['Add the values: ' + d.join(' + ') + ' = ' + n * m + '.', 'Divide by the number of values (' + n + '): ' + n * m + ' ÷ ' + n + ' = ' + m + '.'] };
  }
  if (t === 'b') {
    var n2 = r.pick([7, 8, 9]); d = []; while (d.length < n2) d.push(r.i(2, 40));
    var md = median(d), mid = d[Math.floor((n2 - 1) / 2)];
    return { tp: 'data1b', x: { d: d }, q: 'What is the median of the data set ' + d.join(', ') + '?',
      num: { right: md, wrong: [mid, Math.round(mean(d) * 10) / 10, d.slice().sort(function (x, y) { return x - y; })[Math.floor(n2 / 2) + 1]] },
      s: ['Put the values in order: ' + d.slice().sort(function (x, y) { return x - y; }).join(', ') + '.', n2 % 2 ? 'The middle (' + (n2 + 1) / 2 + 'th) value is ' + num(md) + '.' : 'There are two middle values; the median is their mean: ' + num(md) + '.',
        'Taking the middle of the list without sorting it first is the usual mistake.'] };
  }
  if (t === 'c') {
    var n3 = r.i(4, 9), m1 = r.i(10, 40), m2 = m1 + nz(r, -4, 6), add = (n3 + 1) * m2 - n3 * m1;
    if (add < 0) { m2 = m1 + r.i(1, 5); add = (n3 + 1) * m2 - n3 * m1; }
    return { tp: 'data1c', x: { n: n3, m1: m1, m2: m2 }, q: 'The mean of ' + n3 + ' numbers is ' + m1 + '. When one more number is added, the mean of the ' + (n3 + 1) + ' numbers is ' + m2 + '. What is the number that was added?',
      num: { right: add, wrong: [m2 - m1, m2, n3 * (m2 - m1), (n3 + 1) * (m2 - m1)].filter(function (z) { return z !== add; }) },
      s: ['The ' + n3 + ' numbers add up to ' + n3 + ' × ' + m1 + ' = ' + n3 * m1 + '.', 'The ' + (n3 + 1) + ' numbers add up to ' + (n3 + 1) + ' × ' + m2 + ' = ' + (n3 + 1) * m2 + '.', 'The added number is the difference: ' + num(add) + '.'] };
  }
  if (t === 'd') {
    var vals = [0, 1, 2, 3, 4, 5], fq = vals.map(function () { return r.i(1, 9); }), what = r.pick(['median', 'mean']), all = [];
    vals.forEach(function (v, j) { for (var k = 0; k < fq[j]; k++) all.push(v); });
    var sum = all.reduce(function (z, x) { return z + x; }, 0);
    if (what === 'mean' && (sum * 100) % all.length) what = 'median';
    var ans = what === 'median' ? median(all) : sum / all.length;
    var ctx = r.pick(['books read last month by students in a class', 'pets owned by families on a street', 'goals scored by a team in each game this season', 'siblings of students in a club']);
    return { tp: 'data1d', x: { fq: fq, what: what }, q: 'The frequency table shows the numbers of ' + ctx + '. What is the ' + what + ' of the data?', tab: table(['Number', 'Frequency'], vals.map(function (v, j) { return [v, fq[j]]; })),
      num: { right: ans, wrong: [what === 'median' ? fr(sum, all.length) : median(all), vals[fq.indexOf(Math.max.apply(null, fq))], 2.5, median(fq)].filter(function (z) { return z !== ans; }), spr: false },
      s: ['There are ' + all.length + ' values in all (add the frequencies).', what === 'median' ? 'The median is the ' + (all.length % 2 ? ((all.length + 1) / 2) + 'th value' : 'mean of the ' + all.length / 2 + 'th and ' + (all.length / 2 + 1) + 'th values') + ' when they are in order: ' + num(ans) + '.'
        : 'The mean is (each number × its frequency, added up) ÷ ' + all.length + ' = ' + all.reduce(function (s, x) { return s + x; }, 0) + ' ÷ ' + all.length + ' = ' + num(ans) + '.'] };
  }
  if (t === 'e') {
    var n4 = r.pick([5, 7]); d = []; while (d.length < n4) { var v = r.i(10, 40); if (d.indexOf(v) < 0) d.push(v); }
    d.sort(function (x, y) { return x - y; });
    var kind = r.pick(['high', 'low', 'mid']), nv = kind === 'high' ? d[n4 - 1] + r.i(25, 60) : kind === 'low' ? Math.max(0, d[0] - r.i(8, 9)) : null;
    if (kind === 'mid') { nv = Math.round(mean(d)); }
    var d2 = d.concat([nv]), dm = mean(d2) - mean(d), dmed = median(d2) - median(d);
    var word = function (x) { return Math.abs(x) < 1e-9 ? 0 : x > 0 ? 1 : -1; }, wm = word(dm), wd = word(dmed);
    var st = function (a, b) { return 'The mean ' + ['decreases', 'stays the same', 'increases'][a + 1] + ' and the median ' + ['decreases', 'stays the same', 'increases'][b + 1] + '.'; };
    var others = []; [-1, 0, 1].forEach(function (a) { [-1, 0, 1].forEach(function (b) { if (a !== wm || b !== wd) others.push([a, b]); }); });
    others = r.shuf(others).slice(0, 3);
    return { tp: 'data1e', x: { d: d, nv: nv }, q: 'A data set consists of the values ' + d.join(', ') + '. The value ' + nv + ' is added to the data set. Which statement best describes how the mean and the median change?',
      mc: { right: st(wm, wd), wrong: others.map(function (o) { return st(o[0], o[1]); }) },
      s: ['Mean before: ' + num(Math.round(mean(d) * 100) / 100) + '; after: ' + num(Math.round(mean(d2) * 100) / 100) + '.', 'Median before: ' + num(median(d)) + '; after: ' + num(median(d2)) + ' (with ' + d2.length + ' values, the mean of the middle two).',
        'An extreme value moves the mean a lot but the median only a little.'] };
  }
  var base = r.i(20, 60), sm = [], lg = []; for (i = 0; i < 6; i++) { sm.push(base + r.i(-3, 3)); lg.push(base + r.pick([-1, 1]) * r.i(8, 18)); }
  var same = r.chance(0.3), shift = r.i(5, 20), A = sm, B = same ? sm.map(function (x) { return x + shift; }) : lg;
  if (r.chance(0.5) && !same) { var tmp = A; A = B; B = tmp; }
  var sa = sd(A), sb = sd(B), ansI = Math.abs(sa - sb) < 1e-9 ? 2 : sa > sb ? 0 : 1;
  return { tp: 'data1f', x: { A: A, B: B }, q: 'Data set A: ' + A.join(', ') + '<br>Data set B: ' + B.join(', ') + '<br>Which statement about the standard deviations of the two data sets is true?',
    mc: { fixed: ['The standard deviation of data set A is greater.', 'The standard deviation of data set B is greater.', 'The standard deviations are equal.', 'There is not enough information to compare them.'], a: ansI },
    s: ['Standard deviation measures how spread out values are from their mean.', ansI === 2 ? 'Data set B is data set A with ' + shift + ' added to every value: the values move but their spread does not change, so the standard deviations are equal.'
      : 'Data set ' + (ansI === 0 ? 'A' : 'B') + '\'s values are much further from their mean, so its standard deviation is greater.'] };
};

G.data2 = function (r, l) {
  var C = r.pick([
    { x: 'hours studied', y: 'quiz score', xl: 'Hours studied', yl: 'Score', ms: [2, 2.5, 3, 4], b: [5, 20], per: 'point' },
    { x: 'temperature above 15°C', y: 'cold drinks sold (dozens)', xl: 'Degrees above 15°C', yl: 'Dozens sold', ms: [1.5, 2, 2.5, 3], b: [2, 12], per: 'dozen' },
    { x: 'months since opening', y: 'members (tens)', xl: 'Months', yl: 'Members (tens)', ms: [1.5, 2, 3, 3.5], b: [4, 15], per: 'ten members' },
    { x: 'distance from the city center (km)', y: 'rent (hundreds of dollars)', xl: 'Distance (km)', yl: 'Rent ($100s)', ms: [-1.5, -2, -2.5], b: [30, 38], per: 'hundred dollars' }]);
  var m = r.pick(C.ms), b = r.i(C.b[0], C.b[1]); if (b === m) b++;
  var xs = r.shuf([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).slice(0, 9).sort(function (u, v) { return u - v; }), pts = xs.map(function (x) { var e = r.pick([-4, -3.5, -3, -2.5, -2, 2, 2.5, 3, 3.5, 4]); return [x, Math.max(0.5, Math.round((m * x + b + e) * 2) / 2)]; });
  pts.forEach(function (p) { if (Math.abs(p[1] - (m * p[0] + b)) < 1.9) p[1] = m * p[0] + b + 2.5; });
  var fig = scatter(pts, m, b, [C.xl, C.yl]), intro = 'The scatterplot shows ' + C.x + ', ' + X + ', and ' + C.y + ', ' + Y + ', for ' + pts.length + ' observations. A line of best fit is shown.';
  var t = l === 1 ? 'a' : l === 2 ? r.pick(['a', 'b']) : r.pick(['c', 'd']);
  if (t === 'a') {
    var k = r.i(1, 10); if ((m * k) % 1) k = k % 2 ? k + 1 : k; if (k > 10) k = 10;
    var pred = m * k + b, near = pts.filter(function (p) { return p[0] === k; })[0];
    return { tp: 'data2a', x: { m: m, b: b, k: k }, fig: fig, q: intro + ' Based on the line of best fit, what is the predicted value of ' + Y + ' when ' + X + ' = ' + k + '?',
      num: { right: pred, wrong: [near ? near[1] : pred + 3, m * k, pred + (m > 0 ? 5 : -5), b + k] , spr: false },
      s: ['Read the line, not the nearest point: at ' + X + ' = ' + k + ' the line is at ' + Y + ' = ' + num(pred) + '.', 'The line here is ' + Y + ' = ' + decLin(m, b) + ', so ' + num(m) + '(' + k + ') + ' + b + ' = ' + num(pred) + '.'] };
  }
  if (t === 'b') {
    return { tp: 'data2b', x: { m: m, b: b }, fig: fig, q: intro + ' Which equation best represents the line of best fit?',
      mc: { right: Y + ' = ' + decLin(m, b), wrong: [Y + ' = ' + decLin(b, m), Y + ' = ' + decLin(-m, b), Y + ' = ' + decLin(m, -b)] },
      s: ['The line crosses the ' + Y + '-axis at about ' + b + ', so the constant is ' + b + '.', 'It ' + (m > 0 ? 'rises' : 'falls') + ' about ' + num(Math.abs(m)) + ' for each 1 across, so the slope is ' + num(m) + '.'] };
  }
  if (t === 'c') {
    var above = pts.filter(function (p) { return p[1] > m * p[0] + b; }).length;
    return { tp: 'data2c', x: { m: m, b: b, pts: pts }, fig: fig, q: intro + ' For how many of the observations is the actual value of ' + Y + ' greater than the value predicted by the line of best fit?',
      num: { right: above, wrong: [pts.length - above, above + 1, above - 1].filter(function (z) { return z >= 0 && z !== above; }) },
      s: ['A point above the line has a larger actual value than the line predicts.', 'Count the points above the line: ' + above + '.'] };
  }
  var unitX = C.x.replace(/ \(.*\)$/, ''), dir = m > 0 ? 'increases' : 'decreases';
  return { tp: 'data2d', x: { m: m, xp: unitX }, fig: fig, q: intro + ' Which is the best interpretation of the slope of the line of best fit in this context?',
    mc: { right: 'For each increase of 1 in ' + unitX + ', the predicted ' + C.y + ' ' + dir + ' by ' + num(Math.abs(m)) + '.', wrong: [
      'For each increase of 1 in ' + unitX + ', the predicted ' + C.y + ' ' + dir + ' by ' + b + '.',
      'The predicted ' + C.y + ' when ' + unitX + ' is 0 is ' + num(Math.abs(m)) + '.',
      'For each increase of 1 in ' + C.y + ', the predicted ' + unitX + ' ' + dir + ' by ' + num(Math.abs(m)) + '.'] },
    s: ['The slope is the change in ' + Y + ' for each increase of 1 in ' + X + ': ' + num(m) + '.', 'The number where the line meets the ' + Y + '-axis (' + b + ') is the predicted value when ' + X + ' = 0, not the slope.'] };
};

G.prob = function (r, l) {
  var C = r.pick([
    { title: 'A survey asked juniors and seniors whether school should start later.', rows: ['Juniors', 'Seniors'], cols: ['Yes', 'No'], unit: 'student',
      rowIs: ['a junior', 'a senior'], rowG: ['the juniors', 'the seniors'], colDoes: ['answered yes', 'answered no'], colG: ['the students who answered yes', 'the students who answered no'] },
    { title: 'A factory inspected items made by two machines.', rows: ['Machine A', 'Machine B'], cols: ['Passed', 'Failed'], unit: 'item',
      rowIs: ['made by Machine A', 'made by Machine B'], rowG: ['the items made by Machine A', 'the items made by Machine B'], colDoes: ['passed', 'failed'], colG: ['the items that passed', 'the items that failed'] },
    { title: 'A cafe recorded the drinks ordered in the morning and in the evening.', rows: ['Morning', 'Evening'], cols: ['Coffee', 'Tea'], unit: 'order',
      rowIs: ['from the morning', 'from the evening'], rowG: ['the morning orders', 'the evening orders'], colDoes: ['was for coffee', 'was for tea'], colG: ['the coffee orders', 'the tea orders'] },
    { title: 'A study recorded whether participants in two age groups exercise regularly.', rows: ['Under 40', '40 and over'], cols: ['Exercise regularly', 'Do not'], unit: 'participant',
      rowIs: ['under 40', '40 or over'], rowG: ['the participants under 40', 'the participants 40 or over'], colDoes: ['exercises regularly', 'does not exercise regularly'], colG: ['the participants who exercise regularly', 'the participants who do not exercise regularly'] }]);
  var c = [[r.i(12, 80), r.i(12, 80)], [r.i(12, 80), r.i(12, 80)]], rt = [c[0][0] + c[0][1], c[1][0] + c[1][1]], ct = [c[0][0] + c[1][0], c[0][1] + c[1][1]], N = rt[0] + rt[1];
  var tab = table(['', C.cols[0], C.cols[1], 'Total'], [[C.rows[0], c[0][0], c[0][1], rt[0]], [C.rows[1], c[1][0], c[1][1], rt[1]], ['Total', ct[0], ct[1], N]]);
  var i = r.i(0, 1), j = r.i(0, 1), right, wrong, ask, step, kind = l === 1 ? (r.chance(0.5) ? 'row' : 'col') : l === 2 ? 'cond' : 'rev';
  if (kind === 'row') { right = [rt[i], N]; wrong = [[rt[i], rt[1 - i]], [c[i][j], N], [ct[j], N]]; ask = 'If one ' + C.unit + ' is chosen at random, what is the probability that the ' + C.unit + ' is ' + C.rowIs[i] + '?'; step = rt[i] + ' of the ' + N + ' are ' + C.rowIs[i] + '.'; }
  else if (kind === 'col') { right = [ct[j], N]; wrong = [[ct[j], ct[1 - j]], [c[i][j], N], [rt[i], N]]; ask = 'If one ' + C.unit + ' is chosen at random, what is the probability that the ' + C.unit + ' ' + C.colDoes[j] + '?'; step = ct[j] + ' of the ' + N + ' ' + C.colDoes[j].replace(/^was /, 'were ').replace(/s regularly$/, ' regularly').replace(/^does not/, 'do not') + '.'; }
  else if (l === 2) { right = [c[i][j], rt[i]]; wrong = [[c[i][j], N], [c[i][j], ct[j]], [rt[i], N]]; ask = (/^[aeiou]/.test(C.unit) ? 'An ' : 'A ') + C.unit + ' is chosen at random from ' + C.rowG[i] + '. What is the probability that the ' + C.unit + ' ' + C.colDoes[j] + '?'; step = 'Only the ' + C.rows[i] + ' row counts: ' + c[i][j] + ' out of its ' + rt[i] + '.'; }
  else { right = [c[i][j], ct[j]]; wrong = [[c[i][j], rt[i]], [c[i][j], N], [ct[j], N]]; ask = (/^[aeiou]/.test(C.unit) ? 'An ' : 'A ') + C.unit + ' is chosen at random from ' + C.colG[j] + '. What is the probability that the ' + C.unit + ' is ' + C.rowIs[i] + '?'; step = 'Only the ' + C.cols[j] + ' column counts: ' + c[i][j] + ' out of its ' + ct[j] + '.'; }
  return { tp: 'prob', x: { c: c, l: l, i: i, j: j, kind: kind }, tab: tab, q: C.title + ' The results are shown in the table. ' + ask,
    num: { right: right, wrong: wrong, show: function (v) { return F(v[0], v[1]); }, spr: l > 1 },
    s: [step, 'So the probability is ' + F(right[0], right[1]) + '.', l > 1 ? 'The group named after "chosen at random from" is the whole: use its total as the denominator.' : 'Probability = favorable outcomes ÷ all outcomes.'] };
};

G.infer = function (r, l) {
  var C = r.pick([
    { pop: 'students at a large high school', popThe: 'students at the school', who: 'student', m: 'number of hours of sleep on a school night', u: 'hours', e: [62, 78], d: 10, md: [2, 6] },
    { pop: 'households in a city', popThe: 'households in the city', who: 'household', m: 'monthly electricity bill', u: 'dollars', e: [85, 140], d: 1, md: [4, 12] },
    { pop: 'adults in a town', popThe: 'adults in the town', who: 'adult', m: 'daily commuting time', u: 'minutes', e: [24, 48], d: 1, md: [2, 6] }]);
  var t = l === 1 ? 'a' : l === 2 ? 'b' : r.pick(['c', 'd']);
  if (t === 'a') {
    var Np = r.pick([2000, 2500, 4000, 5000, 6000, 8000, 12000]), n = r.pick([100, 200, 250, 400, 500]), kk = r.i(Math.round(n * 0.12), Math.round(n * 0.6));
    while ((Np * kk) % n) kk++;
    var thing = r.pick([['students', 'said they walk to school'], ['voters', 'said they support a new park'], ['customers', 'said they would buy a new product'], ['residents', 'said they recycle every week']]);
    return { tp: 'infera', x: { N: Np, n: n, k: kk }, q: 'A random sample of ' + n + ' ' + thing[0] + ' was selected from a population of ' + num(Np) + ' ' + thing[0] + '. Of those in the sample, ' + kk + ' ' + thing[1] + '. Based on the sample, about how many of the ' + num(Np) + ' ' + thing[0] + ' ' + thing[1].replace('said they ', 'would say they ') + '?',
      num: { right: Np * kk / n, wrong: [kk, Np - Np * kk / n, Np * kk / 100], spr: false },
      s: ['The sample proportion is ' + kk + ' ÷ ' + n + ' = ' + num(kk / n) + '.', 'Apply it to the whole population: ' + num(kk / n) + ' × ' + num(Np) + ' = ' + num(Np * kk / n) + '.'] };
  }
  if (t === 'b') {
    var e = r.i(C.e[0], C.e[1]) / C.d, md = r.i(C.md[0], C.md[1]) / C.d, lo = num(Math.round((e - md) * 100) / 100), hi = num(Math.round((e + md) * 100) / 100);
    return { tp: 'inferb', x: { e: e, md: md }, q: 'Researchers took a random sample of ' + C.pop + '. Based on the sample, they estimated that the mean ' + C.m + ' for all ' + C.popThe + ' is ' + num(e) + ' ' + C.u + ', with an associated margin of error of ' + num(md) + ' ' + C.u + '. Which conclusion is most appropriate?',
      mc: { right: 'It is plausible that the mean ' + C.m + ' for all ' + C.popThe + ' is between ' + lo + ' and ' + hi + ' ' + C.u + '.', wrong: [
        'The mean ' + C.m + ' for all ' + C.popThe + ' is exactly ' + num(e) + ' ' + C.u + '.',
        'Every ' + C.who + ' in the town has a ' + C.m + ' between ' + lo + ' and ' + hi + ' ' + C.u + '.'.replace('in the town', C.popThe.indexOf('school') >= 0 ? 'at the school' : C.popThe.indexOf('city') >= 0 ? 'in the city' : 'in the town'),
        'It is plausible that the mean ' + C.m + ' for all ' + C.popThe + ' is greater than ' + hi + ' ' + C.u + '.'] },
      s: ['A margin of error gives a range of plausible values for the population mean: ' + num(e) + ' ± ' + num(md) + ', which is ' + lo + ' to ' + hi + '.', 'It says nothing about every individual, and the estimate is not exact.'] };
  }
  if (t === 'c') {
    return { tp: 'inferc', x: {}, q: 'Researchers want to estimate the mean ' + C.m + ' for ' + C.pop + '. They plan to survey a random sample. Which change would most likely decrease the margin of error of their estimate?',
      mc: { right: 'Increase the size of the random sample', wrong: ['Decrease the size of the random sample', 'Survey only ' + C.who + 's who volunteer', 'Survey the same ' + C.who + 's twice'] },
      s: ['Larger random samples give more precise estimates, so the margin of error shrinks as the sample size grows.', 'Volunteers are not a random sample: that adds bias rather than precision.'] };
  }
  var S = r.pick([
    { pop: 'all students at a school', right: 'Randomly select 150 students from a list of all students at the school', wrong: ['Survey the first 150 students who arrive at the library', 'Survey 150 students who are members of the school\'s sports teams', 'Post a survey online and use the first 150 responses'] },
    { pop: 'all residents of a city', right: 'Randomly select 500 residents from a list of all city addresses', wrong: ['Survey 500 people at a downtown shopping mall', 'Survey 500 people who call in to a radio show', 'Survey 500 residents of the neighborhood nearest city hall'] },
    { pop: 'all employees of a large company', right: 'Randomly select 200 employees from the company\'s list of all employees', wrong: ['Survey 200 employees who eat in the company cafeteria', 'Survey 200 employees in the sales department', 'Email all employees and use the first 200 replies'] }]);
  return { tp: 'inferd', x: {}, q: 'A researcher wants survey results that can be generalized to ' + S.pop + '. Which sampling method is most appropriate?',
    mc: { right: S.right, wrong: S.wrong },
    s: ['To generalize to a population, every member must have the same chance of being chosen: a random sample from the whole population.', 'The other methods only reach certain kinds of people, so their results may be biased.'] };
};

G.claims = function (r, l) {
  var C = r.pick([
    { pop: 'adults in a city', all: 'all adults in the city', units: 'adults', tr: 'drinking green tea daily', armT: 'drink green tea daily', armC: 'drink no green tea', obs: 'already drank green tea daily', those: 'Those who drank green tea daily', o: 'lower blood pressure', meas: 'their blood pressure' },
    { pop: 'students at a large school', all: 'all students at the school', units: 'students', tr: 'using a flashcard app', armT: 'use a flashcard app for 20 minutes a day', armC: 'study as usual', obs: 'already used a flashcard app', those: 'Those who used the app', o: 'higher test scores', meas: 'their test scores' },
    { pop: 'tomato plants on a large farm', all: 'all tomato plants on the farm', units: 'plants', tr: 'the new fertilizer', armT: 'receive the new fertilizer', armC: 'receive the usual fertilizer', obs: 'had already been given the new fertilizer', those: 'Plants given the new fertilizer', o: 'greater height', meas: 'their height' },
    { pop: 'employees at a large company', all: 'all employees at the company', units: 'employees', tr: 'a four-day work week', armT: 'work a four-day week', armC: 'work a five-day week', obs: 'already worked a four-day week', those: 'Those working a four-day week', o: 'higher productivity', meas: 'their productivity' }]);
  var rs = r.chance(0.5), ra = r.chance(0.5), n = r.pick([200, 300, 400, 500]), plants = C.units === 'plants';
  var sel = rs ? 'Researchers randomly selected ' + n + ' ' + C.pop + '.' : plants ? 'Researchers chose ' + n + ' plants from one field on a large farm.' : 'Researchers recruited ' + n + ' volunteers from among ' + C.pop + '.';
  var des = ra ? ' Half of the ' + C.units + ', chosen at random, were assigned to ' + C.armT + ', and the rest were assigned to ' + C.armC + '. ' + C.those + ' had ' + C.o + '.'
    : ' The researchers recorded which ' + C.units + ' ' + C.obs + ' and measured ' + C.meas + '. ' + C.those + ' had ' + C.o + '.';
  var opts = [
    cap(C.tr) + ' causes ' + C.o + ' for ' + C.all + '.',
    cap(C.tr) + ' causes ' + C.o + ' for ' + C.units + ' like those in the study, but the result may not apply to ' + C.all + '.',
    'There is an association between ' + C.tr + ' and ' + C.o + ' for ' + C.all + ', but it cannot be concluded that ' + C.tr + ' causes ' + C.o + '.',
    'There is an association between ' + C.tr + ' and ' + C.o + ' for the ' + C.units + ' studied, but no cause, and no result for ' + C.all + ', can be concluded.'];
  var ans = rs && ra ? 0 : ra ? 1 : rs ? 2 : 3;
  return { tp: 'claims', x: { rs: rs, ra: ra }, q: sel + des + ' Which conclusion is best supported by the study?',
    mc: { fixed: opts, a: ans },
    s: ['Random assignment to groups ' + (ra ? 'was used, so a cause-and-effect conclusion is allowed.' : 'was not used, so only an association can be concluded, not a cause.'),
      'Random selection from the population ' + (rs ? 'was used, so the results can be generalized to ' + C.all + '.' : 'was not used, so the results apply only to ' + C.units + ' like those studied.')] };
};

G.area = function (r, l) {
  var t = l === 1 ? r.pick(['a', 'b']) : l === 2 ? r.pick(['c', 'd', 'e']) : r.pick(['f', 'g']);
  if (t === 'a') {
    var a = r.i(2, 12), b = r.i(2, 12), c = r.i(2, 12);
    return { tp: 'areaa', x: { a: a, b: b, c: c }, q: 'A rectangular box has a length of ' + a + ' inches, a width of ' + b + ' inches, and a height of ' + c + ' inches. What is the volume of the box, in cubic inches?',
      num: { right: a * b * c, wrong: [a + b + c, 2 * (a * b + b * c + a * c), a * b + c] },
      s: ['Volume = length × width × height = ' + a + ' × ' + b + ' × ' + c + ' = ' + a * b * c + ' cubic inches.'] };
  }
  if (t === 'b') {
    var bs = r.i(2, 20), h = r.i(2, 16); if ((bs * h) % 2) h++;
    return { tp: 'areab', x: { b: bs, h: h }, q: 'A triangle has a base of ' + bs + ' centimeters and a height of ' + h + ' centimeters. What is the area of the triangle, in square centimeters?',
      num: { right: bs * h / 2, wrong: [bs * h, bs + h, bs * h / 4] },
      s: ['Area = ½ × base × height = ½ × ' + bs + ' × ' + h + ' = ' + bs * h / 2 + ' square centimeters.'] };
  }
  if (t === 'c') {
    var rr = r.i(2, 9), hh = r.i(2, 12);
    return { tp: 'areac', x: { r: rr, h: hh }, q: 'A right circular cylinder has a radius of ' + rr + ' and a height of ' + hh + '. What is the volume of the cylinder?',
      num: { right: { pi: rr * rr * hh }, wrong: [{ pi: 2 * rr * hh }, { pi: rr * hh * hh }, { pi: 2 * rr * rr * hh }], spr: false },
      s: ['Volume of a cylinder = ' + PI + V('r') + P(2) + V('h') + ' (on the SAT reference sheet).', PI + '(' + rr + ')' + P(2) + '(' + hh + ') = ' + PIQ(rr * rr * hh) + '.'] };
  }
  if (t === 'd') {
    var s = r.i(2, 9), SA = 6 * s * s;
    return { tp: 'aread', x: { s: s }, q: 'A cube has a total surface area of ' + SA + ' square meters. What is the volume of the cube, in cubic meters?',
      num: { right: s * s * s, wrong: [s * s, SA * s, SA / 2 * s, s * 6] },
      s: ['A cube has 6 equal square faces: each has area ' + SA + ' ÷ 6 = ' + s * s + ', so each edge is ' + s + '.', 'Volume = ' + s + P(3) + ' = ' + s * s * s + ' cubic meters.'] };
  }
  if (t === 'e') {
    var L = r.i(5, 20), W = r.i(2, L - 1), Pm = 2 * (L + W);
    return { tp: 'areae', x: { L: L, P: Pm }, q: 'A rectangle has a perimeter of ' + Pm + ' feet and a length of ' + L + ' feet. What is the area of the rectangle, in square feet?',
      num: { right: L * W, wrong: [L * (Pm - L), L * (Pm / 2), (Pm - 2 * L) * L * 2] },
      s: ['Perimeter = 2(length + width): ' + Pm + ' = 2(' + L + ' + ' + V('w') + '), so ' + V('w') + ' = ' + W + '.', 'Area = ' + L + ' × ' + W + ' = ' + L * W + ' square feet.'] };
  }
  if (t === 'f') {
    var R3 = r.pick([3, 6, 9]), Vs = 4 * R3 * R3 * R3 / 3;
    if (r.chance(0.5)) return { tp: 'areaf', x: { r: R3 }, q: 'A sphere has a volume of ' + PIQ(Vs) + ' cubic units. What is the radius of the sphere?',
      num: { right: R3, wrong: [R3 * R3, R3 * 2, R3 * R3 * R3] },
      s: ['Volume of a sphere = ' + F('4', '3') + PI + V('r') + P(3) + '. So ' + F('4', '3') + V('r') + P(3) + ' = ' + Vs + '.', V('r') + P(3) + ' = ' + Vs + ' × ' + F('3', '4') + ' = ' + R3 * R3 * R3 + ', so ' + V('r') + ' = ' + R3 + '.'] };
    var rc = r.i(2, 6) , hc = 3 * r.i(1, 5), Vc = rc * rc * hc / 3;
    return { tp: 'areaf2', x: { r: rc, h: hc }, q: 'A right circular cone has a volume of ' + PIQ(Vc) + ' cubic centimeters and a radius of ' + rc + ' centimeters. What is the height of the cone, in centimeters?',
      num: { right: hc, wrong: [hc / 3, Vc / rc, fr(Vc, rc * rc)] },
      s: ['Volume of a cone = ' + F('1', '3') + PI + V('r') + P(2) + V('h') + '.', F('1', '3') + '(' + rc + ')' + P(2) + V('h') + ' = ' + Vc + ', so ' + V('h') + ' = ' + Vc + ' × 3 ÷ ' + rc * rc + ' = ' + hc + '.'] };
  }
  var k = r.i(2, 5), dim3 = r.chance(0.6);
  return { tp: 'areag', x: { k: k, dim3: dim3 }, q: dim3 ? 'Each edge of a rectangular prism is multiplied by ' + k + ' to make a larger prism. The volume of the larger prism is how many times the volume of the original prism?'
      : 'Each side of a triangle is multiplied by ' + k + ' to make a larger, similar triangle. The area of the larger triangle is how many times the area of the original triangle?',
    num: { right: dim3 ? k * k * k : k * k, wrong: dim3 ? [k, k * k, 3 * k] : [k, 2 * k, k * k * k] },
    s: [dim3 ? 'Volume uses three lengths, each multiplied by ' + k + ': ' + k + ' × ' + k + ' × ' + k + ' = ' + k * k * k + '.' : 'Area uses two lengths, each multiplied by ' + k + ': ' + k + ' × ' + k + ' = ' + k * k + '.'] };
};

G.angles = function (r, l) {
  var t = l === 1 ? r.pick(['a', 'b']) : l === 2 ? r.pick(['c', 'd']) : r.pick(['e', 'f']);
  if (t === 'a') {
    var a = r.i(20, 100), b = r.i(15, 150 - a);
    return { tp: 'anglesa', x: { a: a, b: b }, q: 'In triangle ' + V('ABC') + ', the measure of angle ' + V('A') + ' is ' + a + DEG + ' and the measure of angle ' + V('B') + ' is ' + b + DEG + '. What is the measure, in degrees, of angle ' + V('C') + '?',
      num: { right: 180 - a - b, wrong: [360 - a - b, a + b, 90 - Math.abs(a - b) > 0 ? 90 - Math.abs(a - b) : 3] },
      s: ['The angles of a triangle add up to 180' + DEG + '.', '180 ' + MI + ' ' + a + ' ' + MI + ' ' + b + ' = ' + (180 - a - b) + DEG + '.'] };
  }
  if (t === 'b') {
    var p, q, x, c1, c2, n = 0;
    do { p = r.i(2, 6); q = r.i(2, 6); x = r.i(8, 30); c1 = r.i(-20, 30); c2 = 180 - (p + q) * x - c1; n++; }
    while ((c2 < -30 || c2 > 40 || p * x + c1 <= 0 || q * x + c2 <= 0) && n < 300);
    if (n >= 300) { p = 2; q = 3; x = 30; c1 = 10; c2 = 20; }
    var wr = [p * x + c1, q * x + c2, (90 - c1 - c2) / (p + q), (180 + c1 + c2) / (p + q), (360 - c1 - c2) / (p + q)].filter(function (z) { return z > 0 && z === Math.round(z) && z !== x; });
    return { tp: 'anglesb', x: { p: p, q: q, c1: c1, c2: c2 }, q: 'Two angles form a straight line (they are supplementary). Their measures are (' + lin(p, c1) + ')' + DEG + ' and (' + lin(q, c2) + ')' + DEG + '. What is the value of ' + X + '?',
      num: { right: x, wrong: wr },
      s: ['Supplementary angles add up to 180' + DEG + ': ' + lin(p + q, c1 + c2) + ' = 180.', T([[p + q, X]]) + ' = ' + (180 - c1 - c2) + ', so ' + X + ' = ' + x + '.', 'Check: the angles are ' + (p * x + c1) + DEG + ' and ' + (q * x + c2) + DEG + ', which add up to 180' + DEG + '. (The question asks for ' + X + ', not the angle.)'] };
  }
  if (t === 'c') {
    var kind = r.pick(['same', 'alt', 'corr']), pp = r.i(2, 7), qq = r.i(2, 7), xx = r.i(8, 25), cc1 = r.i(-20, 30), cc2;
    if (kind === 'same') cc2 = 180 - (pp + qq) * xx - cc1; else { if (qq === pp) qq++; cc2 = pp * xx + cc1 - qq * xx; }
    var A1 = pp * xx + cc1, A2 = qq * xx + cc2;
    if (A1 <= 0 || A2 <= 0 || A1 >= 180 || A2 >= 180) return G.angles(r, 1);
    var name = { same: 'same-side interior angles', alt: 'alternate interior angles', corr: 'corresponding angles' }[kind], askAng = r.chance(0.35);
    return { tp: 'anglesc', x: { kind: kind, p: pp, q: qq, c1: cc1, c2: cc2, askAng: askAng }, q: 'Lines ' + V('ℓ') + ' and ' + V('m') + ' are parallel and are crossed by a transversal. Two of the angles formed are ' + name + ', with measures (' + lin(pp, cc1) + ')' + DEG + ' and (' + lin(qq, cc2) + ')' + DEG + '. ' +
      (askAng ? 'What is the measure, in degrees, of the first angle?' : 'What is the value of ' + X + '?'),
      num: askAng ? { right: A1, wrong: [180 - A1, xx, A2 === A1 ? 90 : A2] } : { right: xx, wrong: kind === 'same' ? [fr(cc2 - cc1, pp - qq || 1), fr(90 - cc1 - cc2, pp + qq), fr(360 - cc1 - cc2, pp + qq)] : [fr(180 - cc1 - cc2, pp + qq), fr(cc2 + cc1, pp - qq), xx + 10] },
      s: [kind === 'same' ? 'Same-side interior angles between parallel lines add up to 180' + DEG + '.' : 'With parallel lines, ' + name + ' are equal.', kind === 'same' ? lin(pp + qq, cc1 + cc2) + ' = 180, so ' + X + ' = ' + xx + '.' : lin(pp, cc1) + ' = ' + lin(qq, cc2) + ', so ' + X + ' = ' + xx + '.',
        askAng ? 'The first angle is ' + pp + '(' + xx + ')' + pm(cc1) + ' = ' + A1 + DEG + '.' : ''].filter(Boolean) };
  }
  if (t === 'd') {
    var iso = r.chance(0.5);
    if (iso) { var v = 2 * r.i(10, 70); return { tp: 'anglesd', x: { v: v }, q: 'In isosceles triangle ' + V('PQR') + ', ' + V('PQ') + ' = ' + V('PR') + ' and the measure of angle ' + V('P') + ' is ' + v + DEG + '. What is the measure, in degrees, of angle ' + V('Q') + '?',
      num: { right: (180 - v) / 2, wrong: [v, 180 - v, (180 - v / 2) / 2] },
      s: ['Equal sides face equal angles, so angles ' + V('Q') + ' and ' + V('R') + ' are equal.', 'They share 180 ' + MI + ' ' + v + ' = ' + (180 - v) + DEG + ', so each is ' + (180 - v) / 2 + DEG + '.'] }; }
    var a2 = r.i(25, 80), b2 = r.i(25, 80);
    return { tp: 'anglesd2', x: { a: a2, b: b2 }, q: 'In triangle ' + V('ABC') + ', angle ' + V('A') + ' measures ' + a2 + DEG + ' and angle ' + V('B') + ' measures ' + b2 + DEG + '. Side ' + V('BC') + ' is extended past ' + V('C') + ' to point ' + V('D') + '. What is the measure, in degrees, of exterior angle ' + V('ACD') + '?',
      num: { right: a2 + b2, wrong: [180 - a2 - b2, 180 - a2, 180 - b2] },
      s: ['An exterior angle of a triangle equals the sum of the two interior angles that are not next to it.', a2 + ' + ' + b2 + ' = ' + (a2 + b2) + DEG + '.'] };
  }
  if (t === 'e') {
    var ab = r.i(3, 12), bc = r.i(3, 14), k = r.pick([[3, 2], [5, 2], [4, 3], [2, 1], [3, 1], [5, 3], [7, 4]]), de = ab * k[0] / k[1];
    if (de !== Math.round(de)) { ab = ab * k[1]; de = ab * k[0] / k[1]; }
    var ef = fr(bc * k[0], k[1]);
    return { tp: 'anglese', x: { ab: ab, bc: bc, de: de }, q: 'Triangle ' + V('ABC') + ' is similar to triangle ' + V('DEF') + ', where ' + V('A') + ', ' + V('B') + ' and ' + V('C') + ' correspond to ' + V('D') + ', ' + V('E') + ' and ' + V('F') + '. If ' + V('AB') + ' = ' + ab + ', ' + V('BC') + ' = ' + bc + ' and ' + V('DE') + ' = ' + num(de) + ', what is the length of ' + V('EF') + '?',
      num: { right: ef, wrong: [fr(bc * ab, de), bc + (de - ab), fr(de * de, bc)] },
      s: ['Similar triangles have proportional sides. Scale factor: ' + V('DE') + ' ÷ ' + V('AB') + ' = ' + num(de) + ' ÷ ' + ab + ' = ' + RQ(fr(k[0], k[1])) + '.', V('EF') + ' = ' + bc + ' × ' + RQ(fr(k[0], k[1])) + ' = ' + RQ(ef) + '.'] };
  }
  var n = r.pick([5, 6, 8, 9, 10, 12, 15, 18, 20]), ang = (n - 2) * 180 / n;
  if (r.chance(0.5)) return { tp: 'anglesf', x: { ang: ang }, q: 'Each interior angle of a regular polygon measures ' + ang + DEG + '. How many sides does the polygon have?',
    num: { right: n, whole: 1, w2: [n % 2 ? n + 1 : n / 2, n + 2, 2 * n], wrong: [Math.round(360 / ang * 10) / 10, n + 2, Math.round(180 / (180 - ang) * 10) / 10] },
    s: ['Each exterior angle is 180 ' + MI + ' ' + ang + ' = ' + (180 - ang) + DEG + ', and the exterior angles of any polygon add up to 360' + DEG + '.', 'Number of sides = 360 ÷ ' + (180 - ang) + ' = ' + n + '.'] };
  return { tp: 'anglesf2', x: { n: n }, q: 'What is the sum, in degrees, of the interior angles of a polygon with ' + n + ' sides?',
    num: { right: (n - 2) * 180, wrong: [n * 180, 360, (n - 1) * 180] },
    s: ['A polygon with ' + n + ' sides splits into ' + (n - 2) + ' triangles from one corner.', 'Sum = (' + n + ' ' + MI + ' 2) × 180 = ' + (n - 2) * 180 + DEG + '.'] };
};

var TRIPLES = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29], [9, 40, 41]];
G.trig = function (r, l) {
  var t = l === 1 ? 'a' : l === 2 ? r.pick(['b', 'c']) : r.pick(['d', 'e']), tr = r.pick(TRIPLES), k = r.i(1, tr[0] > 7 ? 1 : 4), a = tr[0] * k, b = tr[1] * k, c = tr[2] * k;
  if (r.chance(0.5)) { var tmp = a; a = b; b = tmp; }
  if (t === 'a') {
    var askH = r.chance(0.5);
    return { tp: 'triga', x: { a: a, b: b, c: c, askH: askH }, fig: rtri(askH ? { bc: a, ac: b } : { bc: a, ab: c }), q: askH ? 'In right triangle ' + V('ABC') + ', the right angle is at ' + V('C') + ', ' + V('BC') + ' = ' + a + ' and ' + V('AC') + ' = ' + b + '. What is the length of ' + V('AB') + '?'
      : 'In right triangle ' + V('ABC') + ', the right angle is at ' + V('C') + ', ' + V('BC') + ' = ' + a + ' and ' + V('AB') + ' = ' + c + '. What is the length of ' + V('AC') + '?',
      num: askH ? { right: c, wrong: [a + b, { c: 1, rad: Math.abs(b * b - a * a) }, Math.round((a + b) / 2)] } : { right: b, wrong: [c - a, { c: 1, rad: a * a + c * c }, c + a] },
      s: ['Pythagorean theorem: ' + V('AC') + P(2) + ' + ' + V('BC') + P(2) + ' = ' + V('AB') + P(2) + '.', askH ? b + P(2) + ' + ' + a + P(2) + ' = ' + (a * a + b * b) + ', so ' + V('AB') + ' = ' + SQ(a * a + b * b) + ' = ' + c + '.' : c + P(2) + ' ' + MI + ' ' + a + P(2) + ' = ' + (c * c - a * a) + ', so ' + V('AC') + ' = ' + SQ(c * c - a * a) + ' = ' + b + '.'] };
  }
  if (t === 'b') {
    var fn = r.pick(['sin', 'cos', 'tan']), ans = fn === 'sin' ? [a, c] : fn === 'cos' ? [b, c] : [a, b];
    var opts = [[a, c], [b, c], [a, b], [b, a]];
    return { tp: 'trigb', x: { a: a, b: b, c: c, fn: fn }, fig: rtri({ bc: a, ac: b, ab: c }), q: 'In right triangle ' + V('ABC') + ', the right angle is at ' + V('C') + ', ' + V('BC') + ' = ' + a + ', ' + V('AC') + ' = ' + b + ' and ' + V('AB') + ' = ' + c + '. What is the value of ' + fn + ' ' + V('A') + '?',
      num: { right: ans, wrong: opts.filter(function (o) { return !(o[0] === ans[0] && o[1] === ans[1]); }), show: function (v) { return F(v[0], v[1]); }, raw: true },
      s: ['From angle ' + V('A') + ': the opposite side is ' + V('BC') + ' = ' + a + ', the adjacent side is ' + V('AC') + ' = ' + b + ', and the hypotenuse is ' + V('AB') + ' = ' + c + '.',
        fn + ' ' + V('A') + ' = ' + (fn === 'sin' ? 'opposite ÷ hypotenuse' : fn === 'cos' ? 'adjacent ÷ hypotenuse' : 'opposite ÷ adjacent') + ' = ' + F(ans[0], ans[1]) + '.'] };
  }
  if (t === 'c') {
    var p = r.i(2, 5), q = r.i(2, 5), xx = r.i(5, 15), c1 = r.i(-10, 20); var c2 = 90 - (p + q) * xx - c1;
    if (p * xx + c1 <= 0 || q * xx + c2 <= 0) return G.trig(r, 1);
    return { tp: 'trigc', x: { p: p, q: q, c1: c1, c2: c2 }, q: 'In a right triangle, the two acute angles measure (' + lin(p, c1) + ')' + DEG + ' and (' + lin(q, c2) + ')' + DEG + '. What is the value of ' + X + '?',
      num: { right: xx, wrong: [fr(180 - c1 - c2, p + q), fr(90 + c1 + c2, p + q), p * xx + c1] },
      s: ['The two acute angles of a right triangle add up to 90' + DEG + ' (so the sine of one equals the cosine of the other).', lin(p + q, c1 + c2) + ' = 90, so ' + X + ' = ' + xx + '.'] };
  }
  if (t === 'd') {
    var s = r.i(2, 12), kind = r.pick(['30h', '30l', '45h', '45l']), q2, right, wrong;
    if (kind === '30h') { q2 = 'In a right triangle with angles 30' + DEG + ', 60' + DEG + ' and 90' + DEG + ', the side opposite the 30' + DEG + ' angle has length ' + s + '. What is the length of the hypotenuse?'; right = 2 * s; wrong = [{ c: s, rad: 3 }, { c: s, rad: 2 }, { c: 2 * s, rad: 3 }]; }
    else if (kind === '30l') { q2 = 'In a right triangle with angles 30' + DEG + ', 60' + DEG + ' and 90' + DEG + ', the side opposite the 30' + DEG + ' angle has length ' + s + '. What is the length of the side opposite the 60' + DEG + ' angle?'; right = { c: s, rad: 3 }; wrong = [2 * s, { c: s, rad: 2 }, { c: 2 * s, rad: 3 }]; }
    else if (kind === '45h') { q2 = 'An isosceles right triangle has legs of length ' + s + '. What is the length of the hypotenuse?'; right = { c: s, rad: 2 }; wrong = [2 * s, { c: s, rad: 3 }, { c: 2 * s, rad: 2 }]; }
    else { q2 = 'An isosceles right triangle has a hypotenuse of length ' + s + SQ(2) + '. What is the length of each leg?'; right = s; wrong = [{ c: s, rad: 2 }, 2 * s, { c: 2 * s, rad: 2 }]; }
    return { tp: 'trigd', x: { s: s, kind: kind }, q: q2, num: { right: right, wrong: wrong, spr: false },
      s: [kind.charAt(0) === '3' ? 'In a 30' + DEG + '-60' + DEG + '-90' + DEG + ' triangle the sides are in the ratio 1 : ' + SQ(3) + ' : 2 (short leg : long leg : hypotenuse).' : 'In a 45' + DEG + '-45' + DEG + '-90' + DEG + ' triangle the sides are in the ratio 1 : 1 : ' + SQ(2) + '.',
        'So the answer is ' + SHOW(right) + '.'] };
  }
  var giv = r.pick(['ac', 'bc', 'ab']), m = r.i(2, 6), A = tr[0], B = tr[1], H = tr[2];
  var sides = { bc: A * m, ac: B * m, ab: H * m }, ask = r.pick(['ac', 'bc', 'ab'].filter(function (z) { return z !== giv; }));
  var nm = { ac: V('AC'), bc: V('BC'), ab: V('AB') };
  return { tp: 'trige', x: { A: A, B: B, H: H, m: m, giv: giv, ask: ask }, fig: rtri({}), q: 'In right triangle ' + V('ABC') + ', the right angle is at ' + V('C') + ' and sin ' + V('A') + ' = ' + F(A, H) + '. If ' + nm[giv] + ' = ' + sides[giv] + ', what is the length of ' + nm[ask] + '?',
    num: { right: sides[ask], wrong: [A * m, B * m, H * m, A * (m + 1)].filter(function (z) { return z !== sides[ask]; }) },
    s: ['sin ' + V('A') + ' = opposite ÷ hypotenuse = ' + V('BC') + ' ÷ ' + V('AB') + ' = ' + F(A, H) + ', so the sides are in the ratio ' + V('BC') + ' : ' + V('AC') + ' : ' + V('AB') + ' = ' + A + ' : ' + B + ' : ' + H + ' (Pythagorean theorem gives the middle one).',
      nm[giv] + ' = ' + sides[giv] + ' is ' + m + ' times its ratio number, so ' + nm[ask] + ' = ' + m + ' × ' + { ac: B, bc: A, ab: H }[ask] + ' = ' + sides[ask] + '.'] };
};

// Right triangles without trigonometry (the PSAT 8/9's geometry): Pythagorean theorem, smaller numbers first.
G.rtri = function (r, l) {
  var tr = l === 1 ? TRIPLES[0] : r.pick(l === 2 ? TRIPLES.slice(0, 3) : TRIPLES), k = l === 1 ? r.i(1, 4) : l === 2 ? r.i(1, tr[0] > 7 ? 1 : 3) : 1, a = tr[0] * k, b = tr[1] * k, c = tr[2] * k, askH = l === 1 || r.chance(0.5);
  if (r.chance(0.5)) { var tmp = a; a = b; b = tmp; }
  return { tp: 'rtri', x: { a: a, b: b, c: c, askH: askH }, fig: rtri(askH ? { bc: a, ac: b } : { bc: a, ab: c }), q: askH ? 'In right triangle ' + V('ABC') + ', the right angle is at ' + V('C') + ', ' + V('BC') + ' = ' + a + ' and ' + V('AC') + ' = ' + b + '. What is the length of ' + V('AB') + '?'
    : 'In right triangle ' + V('ABC') + ', the right angle is at ' + V('C') + ', ' + V('BC') + ' = ' + a + ' and ' + V('AB') + ' = ' + c + '. What is the length of ' + V('AC') + '?',
    num: askH ? { right: c, wrong: [a + b, { c: 1, rad: Math.abs(b * b - a * a) }, Math.round((a + b) / 2)] } : { right: b, wrong: [c - a, { c: 1, rad: a * a + c * c }, c + a] },
    s: ['Pythagorean theorem: ' + V('AC') + P(2) + ' + ' + V('BC') + P(2) + ' = ' + V('AB') + P(2) + ' (' + V('AB') + ' is the hypotenuse, opposite the right angle).', askH ? b + P(2) + ' + ' + a + P(2) + ' = ' + b * b + ' + ' + a * a + ' = ' + (a * a + b * b) + ', so ' + V('AB') + ' = ' + SQ(a * a + b * b) + ' = ' + c + '.' : c + P(2) + ' ' + MI + ' ' + a + P(2) + ' = ' + c * c + ' ' + MI + ' ' + a * a + ' = ' + (c * c - a * a) + ', so ' + V('AC') + ' = ' + SQ(c * c - a * a) + ' = ' + b + '.'] };
};

G.circ = function (r, l) {
  var t = l === 1 ? r.pick(['a', 'b']) : l === 2 ? r.pick(['c', 'd', 'e']) : r.pick(['f', 'g', 'h']);
  if (t === 'a') {
    var rr = r.i(2, 15), dia = r.chance(0.5), area = r.chance(0.5);
    return { tp: 'circa', x: { r: rr, area: area }, q: 'A circle has a ' + (dia ? 'diameter of ' + 2 * rr : 'radius of ' + rr) + '. What is the ' + (area ? 'area' : 'circumference') + ' of the circle?',
      num: area ? { right: { pi: rr * rr }, wrong: [{ pi: 2 * rr }, { pi: 4 * rr * rr }, { pi: rr }], spr: false } : { right: { pi: 2 * rr }, wrong: [{ pi: rr * rr }, { pi: rr }, { pi: 4 * rr }], spr: false },
      s: [dia ? 'The radius is half the diameter: ' + rr + '.' : 'The radius is ' + rr + '.', area ? 'Area = ' + PI + V('r') + P(2) + ' = ' + PIQ(rr * rr) + '.' : 'Circumference = 2' + PI + V('r') + ' = ' + PIQ(2 * rr) + '.'] };
  }
  if (t === 'b') {
    var h = nz(r, -9, 9), k = nz(r, -9, 9), R = r.i(2, 9);
    var cen = function (a, b) { return pt(a, b); };
    return { tp: 'circb', x: { h: h, k: k }, q: 'In the ' + X + Y + '-plane, a circle has equation (' + lin(1, -h) + ')' + P(2) + ' + (' + lin(1, -k, Y) + ')' + P(2) + ' = ' + R * R + '. What are the coordinates of the center of the circle?',
      mc: { right: cen(h, k), wrong: [cen(-h, -k), cen(-h, k), cen(h, -k)] },
      s: ['The equation (' + X + ' ' + MI + ' ' + V('h') + ')' + P(2) + ' + (' + Y + ' ' + MI + ' ' + V('k') + ')' + P(2) + ' = ' + V('r') + P(2) + ' has center ' + pt(V('h'), V('k')) + '.', 'Here ' + lin(1, -h) + ' is ' + X + ' ' + MI + ' (' + num(h) + ') and ' + lin(1, -k, Y) + ' is ' + Y + ' ' + MI + ' (' + num(k) + '), so the center is ' + cen(h, k) + '.'] };
  }
  if (t === 'c') {
    var h2 = nz(r, -6, 6), k2 = nz(r, -6, 6), r2 = r.pick([8, 12, 18, 20, 27, 28, 32, 45, 48, 50, 75]), sq = Math.floor(Math.sqrt(r2)), cc = 1, rad = r2;
    for (var f = sq; f >= 2; f--) if (r2 % (f * f) === 0) { cc = f; rad = r2 / (f * f); break; }
    return { tp: 'circc', x: { r2: r2 }, q: 'In the ' + X + Y + '-plane, the graph of (' + lin(1, -h2) + ')' + P(2) + ' + (' + lin(1, -k2, Y) + ')' + P(2) + ' = ' + r2 + ' is a circle. What is the radius of the circle?',
      num: { right: { c: cc, rad: rad }, wrong: [r2, fr(r2, 2), { c: 2 * cc, rad: rad }], spr: false },
      s: ['The number on the right is the radius squared: ' + V('r') + P(2) + ' = ' + r2 + '.', V('r') + ' = ' + SQ(r2) + ' = ' + RAD(cc, rad) + '.'] };
  }
  if (t === 'd') {
    var R4 = r.i(2, 12), th = r.pick([30, 40, 45, 60, 72, 90, 120, 135, 150, 240]), arc = fr(th * R4, 180);
    return { tp: 'circd', x: { r: R4, th: th }, q: 'A circle has a radius of ' + R4 + ' centimeters. What is the length, in centimeters, of an arc with a central angle of ' + th + DEG + '?',
      num: { right: { pi: arc }, wrong: [{ pi: fr(th * R4, 360) }, { pi: fr(th * R4 * R4, 360) }, { pi: fr(th, R4) }], spr: false },
      s: ['The arc is ' + th + '/360 of the whole circumference, 2' + PI + '(' + R4 + ') = ' + PIQ(2 * R4) + '.', F(th, 360) + ' × ' + PIQ(2 * R4) + ' = ' + PIQ(arc) + '.'] };
  }
  if (t === 'e') {
    var R5 = r.i(2, 12), th2 = r.pick([30, 36, 40, 45, 60, 72, 90, 120, 135, 150, 270]), sec = fr(th2 * R5 * R5, 360);
    return { tp: 'circe', x: { r: R5, th: th2 }, q: 'A circle has a radius of ' + R5 + '. What is the area of a sector of the circle with a central angle of ' + th2 + DEG + '?',
      num: { right: { pi: sec }, wrong: [{ pi: fr(th2 * R5, 180) }, { pi: fr(th2 * R5 * R5, 180) }, { pi: R5 * R5 }], spr: false },
      s: ['The sector is ' + th2 + '/360 of the whole circle, whose area is ' + PI + '(' + R5 + ')' + P(2) + ' = ' + PIQ(R5 * R5) + '.', F(th2, 360) + ' × ' + PIQ(R5 * R5) + ' = ' + PIQ(sec) + '.'] };
  }
  if (t === 'f') {
    var h3 = nz(r, -7, 7), k3 = nz(r, -7, 7), R3 = r.i(2, 9), a = -2 * h3, b = -2 * k3, c = h3 * h3 + k3 * k3 - R3 * R3;
    return { tp: 'circf', x: { a: a, b: b, c: c }, q: 'The equation ' + T([[1, X + P(2)], [1, Y + P(2)], [a, X], [b, Y], [c]]) + ' = 0 defines a circle in the ' + X + Y + '-plane. What is the radius of the circle?',
      num: { right: R3, wrong: [R3 * R3, Math.abs(c), Math.abs(h3) + Math.abs(k3)].filter(function (z) { return z !== R3; }) },
      s: ['Complete the square for ' + X + ' and ' + Y + ': (' + lin(1, -h3) + ')' + P(2) + ' ' + MI + ' ' + h3 * h3 + ' + (' + lin(1, -k3, Y) + ')' + P(2) + ' ' + MI + ' ' + k3 * k3 + pm(c) + ' = 0.',
        'So (' + lin(1, -h3) + ')' + P(2) + ' + (' + lin(1, -k3, Y) + ')' + P(2) + ' = ' + R3 * R3 + ', and the radius is ' + SQ(R3 * R3) + ' = ' + R3 + '.'] };
  }
  if (t === 'g') {
    var d = r.pick([15, 18, 20, 30, 36, 40, 45, 60, 72, 75, 90, 100, 108, 120, 135, 144, 150, 210, 225, 240, 270, 300, 315, 330]), q = fr(d, 180);
    return { tp: 'circg', x: { d: d }, q: 'What is the measure, in radians, of an angle of ' + d + DEG + '?',
      num: { right: { pi: q }, wrong: [{ pi: fr(d, 360) }, { pi: fr(180, d) }, { pi: fr(d, 90) }], spr: false },
      s: ['180' + DEG + ' is ' + PI + ' radians, so multiply by ' + F(PI, '180') + '.', d + ' × ' + F(PI, '180') + ' = ' + PIQ(q) + '.'] };
  }
  var hh = nz(r, -5, 5), kk = nz(r, -5, 5), R6 = r.i(3, 10), tr6 = r.pick([[3, 4, 5], [6, 8, 10], [5, 12, 13], [0, 1, 1]]), sc = R6 / tr6[2];
  if (sc !== Math.round(sc) || tr6[0] === 0) { tr6 = [0, 1, 1]; }
  var dx = tr6[0] * Math.round(R6 / tr6[2]) || 0, dy = tr6[1] * Math.round(R6 / tr6[2]) || R6, Rr = Math.round(Math.sqrt(dx * dx + dy * dy));
  return { tp: 'circh', x: { h: hh, k: kk, px: hh + dx, py: kk + dy }, q: 'A circle in the ' + X + Y + '-plane has its center at ' + pt(hh, kk) + ' and passes through the point ' + pt(hh + dx, kk + dy) + '. What is the radius of the circle?',
    num: { right: Rr, wrong: [Rr * Rr, dx + dy, Math.abs(hh + dx) + Math.abs(kk + dy)].filter(function (z) { return z !== Rr; }) },
    s: ['The radius is the distance from the center to the point.', 'Distance = ' + SQ('(' + num(dx) + ')' + P(2) + ' + (' + num(dy) + ')' + P(2)) + ' = ' + SQ(dx * dx + dy * dy) + ' = ' + Rr + '.'] };
};

/* ---------- options, typed answers and checking ---------- */
function sprStrings(q) {  // the forms a typed answer can take, shortest first
  q = toRat(q); var out = [];
  var dec = q[0] / q[1], term = true, d = q[1]; while (d % 2 === 0) d /= 2; while (d % 5 === 0) d /= 5; if (d !== 1) term = false;
  if (q[1] === 1) out.push(String(q[0]));
  else { out.push(q[0] + '/' + q[1]); if (term) out.push(String(+dec.toFixed(6)).replace(/^(-?)0\./, '$1.')); }
  return out;
}
// What to show as the right typed answer: the forms that fit the answer box (5 characters, 6 with a minus sign),
// and, when no exact decimal fits, the decimal rounded at the last place that fits (2/3 → .6667), as the directions say.
function sprForms(q) {
  q = toRat(q); var lim = q[0] < 0 ? 6 : 5, fit = function (z) { return z.length <= lim; };
  var out = sprStrings(q).filter(fit);
  if (q[1] !== 1 && !out.some(function (z) { return z.indexOf('/') < 0; })) {
    var v = Math.abs(q[0] / q[1]), ip = Math.floor(v), room = lim - (q[0] < 0 ? 1 : 0) - (ip ? String(ip).length : 0) - 1;
    if (room >= 1) { var t = v.toFixed(room).replace(/^0\./, '.'), z = (q[0] < 0 ? '-' : '') + t; if (fit(z) && +z !== q[0] / q[1]) out.push(z); }
  }
  return out.length ? out : sprStrings(q);
}
function fitsGrid(q) { return sprStrings(q).some(function (s) { return s.length <= (s.charAt(0) === '-' ? 6 : 5); }); }
function finish(r, g, opt) {
  opt = opt || {};
  var o = { tp: g.tp, q: g.q, s: g.s, x: g.x };
  if (g.fig) o.fig = g.fig; if (g.tab) o.tab = g.tab;
  if (g.mc) {
    if (g.mc.fixed) { o.o = g.mc.fixed.slice(); o.a = g.mc.a; if (g.mc.vals) o.ov = g.mc.vals; }
    else { var all = r.shuf([g.mc.right].concat(g.mc.wrong.slice(0, 3))); o.o = all; o.a = all.indexOf(g.mc.right); }
    o.in = 'mc'; return o;
  }
  var N = g.num, right = N.right, rv = val(right), vals = [right], seen = [rv];
  // New seeds: when the answer counts things (sides, tickets, chairs), every option is a whole number, as on the real test.
  var wholeOnly = opt.v2 && N.whole && Math.abs(rv - Math.round(rv)) < 1e-9;
  var okv = function (x) { var v = val(x); if (typeof x === 'number' && Math.abs(x * 10000 - Math.round(x * 10000)) > 1e-6) return false;
    if (wholeOnly && Math.abs(v - Math.round(v)) > 1e-9) return false;
    return isFinite(v) && seen.every(function (s) { return Math.abs(s - v) > 1e-9; }); };
  // New seeds try w2 first: wrong answers from real mistakes that still look like a possible answer (whole counts, decimal percents).
  ((opt.v2 && N.w2) ? N.w2.concat(N.wrong) : N.wrong).forEach(function (x) { if (vals.length < 4 && okv(x)) { vals.push(x); seen.push(val(x)); } });
  var step = 1;
  while (vals.length < 4) {
    var cand = right && right.pi != null ? { pi: fadd(toRat(right.pi), [step, 1]) } : right && right.rad != null ? { c: right.c + step, rad: right.rad } : isRat(right) ? fadd(toRat(right), [step % 2 ? (step + 1) / 2 : -step / 2, 1]) : rv + (step % 2 ? (step + 1) / 2 : -step / 2);
    if (okv(cand)) { vals.push(cand); seen.push(val(cand)); } step++;
  }
  var plainNum = typeof right === 'number' || isRat(right);
  var spr = N.spr !== false && plainNum && r.chance(opt.v2 ? opt.spr || 0.4 : 0.4) && fitsGrid(toRat(right));
  var show = (opt.v2 && N.unit === '%') ? function (v) { return SHOW(v) + '%'; } : (opt.v2 && N.unit === '$') ? money : (N.show || SHOW);
  if (spr) { o.in = 'spr'; o.a = toRat(right); o.forms = sprForms(o.a); o.ans = show(right); return o; }
  vals.sort(function (u, v) { return val(u) - val(v); });
  o.in = 'mc'; o.o = vals.map(show); o.ov = vals; o.a = vals.indexOf(right);
  return o;
}
function fadd(a, b) { return fr(a[0] * b[1] + b[0] * a[1], a[1] * b[1]); }

// Ids are 'skill:level:seed' for the SAT and 'p89.skill:level:seed' for the PSAT 8/9.
function make(sk, l, seed, ex) {
  ex = EXAMS[ex] ? ex : 'sat';
  var S = SK[sk], E = EXAMS[ex]; if (!S || E.skills.indexOf(sk) < 0) return null;
  l = Math.max(1, Math.min(3, Math.round(+l) || 2));
  var v2 = /^b/.test(String(seed)), id = (ex === 'sat' ? '' : ex + '.') + sk + ':' + l + ':' + seed, r = Rng(id), g = G[sk](r, l, v2), n = 0;
  while (E.skip && E.skip[g.tp] && ++n < 60) g = G[sk](r, l, v2);
  var q = finish(r, g, { v2: v2, spr: E.spr });
  q.id = id; q.sk = sk; q.dm = S.d; q.l = l; q.ex = ex;
  return q;
}
function exOf(id) { var m = /^([a-z0-9]+)\./.exec(String(id)); return m && EXAMS[m[1]] ? m[1] : 'sat'; }
function skOf(id) { return String(id).replace(/^[a-z0-9]+\./, '').split(':')[0]; }
function fromId(id) { var ex = exOf(id), a = String(id).replace(/^[a-z0-9]+\./, '').split(':'); return make(a[0], +a[1], a.slice(2).join(':'), ex); }

// A typed answer, the way the SAT reads it: whole numbers, fractions like 7/2, decimals like 3.5 or .75.
// Mixed numbers are not allowed ("3 1/2" would be read as 31/2). A long decimal is accepted if it fills
// the space (5 characters, 6 with a minus sign) or has at least 4 decimal places.
function parseTyped(s) {
  s = String(s == null ? '' : s).trim().replace(/[−–]/g, '-').replace(/[,$%]/g, '');
  if (!s) return { err: 'Type your answer first.' };
  if (/^-?\d+\s+\d+\/\d+$/.test(s)) return { err: 'Mixed numbers are not allowed on the SAT. Write it as an improper fraction like 7/2 or a decimal like 3.5.' };
  s = s.replace(/\s+/g, '');
  if (s.length > (s.charAt(0) === '-' ? 6 : 5)) return { err: 'Too long for the answer box: it takes 5 characters, or 6 with a minus sign. Enter a fraction that does not fit as a decimal, and cut a long decimal at the fourth digit (like .6667).' };
  var m = /^(-?)(\d+)\/(\d+)$/.exec(s);
  if (m) { if (+m[3] === 0) return { err: 'A fraction cannot have 0 on the bottom.' }; return { q: fr((m[1] ? -1 : 1) * +m[2], +m[3]), s: s }; }
  m = /^(-?)(\d*)\.?(\d*)$/.exec(s);
  if (m && (m[2] || m[3])) return { v: parseFloat(s), dp: m[3].length, s: s };
  return { err: 'Use a number, a fraction like 3/4, or a decimal like 0.75.' };
}
function check(q, inp) {
  if (q.in === 'mc') { var i = +inp; return { ok: i === q.a, pick: i }; }
  var p = parseTyped(inp); if (p.err) return p;
  var a = q.a, av = a[0] / a[1];
  if (p.q) return { ok: p.q[0] * a[1] === a[0] * p.q[1] };
  if (Math.abs(p.v - av) < 1e-9) return { ok: true };
  var exactFits = sprStrings(a).some(function (z) { return z.indexOf('/') < 0 && z.length <= (z.charAt(0) === '-' ? 6 : 5); });
  if (!exactFits && Math.abs(p.v - av) < Math.pow(10, -p.dp) && (p.s.length >= (p.s.charAt(0) === '-' ? 6 : 5) || p.dp >= 4)) return { ok: true };
  if (!exactFits && Math.abs(p.v - av) < 0.01) return { ok: false, short: true };
  return { ok: false };
}
// Plain text of a question, for the tutor.
function plain(h) {
  return String(h).replace(/<span class="sm-f"><span>(.*?)<\/span><span>(.*?)<\/span><\/span>/g, '($1)/($2)').replace(/<sup>(.*?)<\/sup>/g, '^($1)').replace(/<sub>(.*?)<\/sub>/g, '_$1')
    .replace(/√<span class="sm-rt">(.*?)<\/span>/g, '√($1)').replace(/<br\s*\/?>/g, '\n').replace(/<\/(tr|p|li)>/g, '\n').replace(/<\/t[hd]>/g, ' | ').replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/\^\((\w)\)/g, '^$1').replace(/[ \t]+\n/g, '\n').trim();
}
function answerText(q) { return q.in === 'spr' ? q.forms.join(' or ') : 'ABCD'.charAt(q.a) + ') ' + plain(q.o[q.a]); }

// The skills for a 22-question module in the test's proportions (SAT: 8 Algebra, 8 Advanced Math, 3 and 3;
// PSAT 8/9: 9, 4, 6 and 3, from about 42.5%, 20%, 25% and 12.5%).
function moduleMix(n, rnd, ex) {
  var E = EXAMS[EXAMS[ex] ? ex : 'sat'], out = [];
  DOMAINS.forEach(function (D) { var sks = E.skills.filter(function (k) { return SK[k].d === D.k; }); for (var i = 0; i < E.mix[D.k]; i++) out.push(sks[Math.floor(rnd() * sks.length)]); });
  return out;
}
function domName(dk, ex) { var E = EXAMS[EXAMS[ex] ? ex : 'sat']; return (E.dom && E.dom[dk]) || DOMAINS.filter(function (d) { return d.k === dk; })[0].n; }

root.SATMATH = {
  DOMAINS: DOMAINS, SKILLS: SKILLS, SK: SK, LEVELS: LEVELS, EXAMS: EXAMS, INTRO: INTRO, make: make, fromId: fromId, sprForms: sprForms, exOf: exOf, skOf: skOf, domName: domName, check: check, parseTyped: parseTyped,
  plain: plain, answerText: answerText, moduleMix: moduleMix, Rng: Rng, fnv: fnv, val: val, toRat: toRat, sprStrings: sprStrings, fitsGrid: fitsGrid,
  mean: mean, median: median, sd: sd
};
})(typeof window !== 'undefined' ? window : globalThis);
