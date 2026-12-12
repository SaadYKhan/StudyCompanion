// Makes thousands of SAT maths questions of every skill and level and proves each one: the stated
// answer is worked out again here a different way, multiple-choice options are four, distinct and
// (when numeric) in increasing order with exactly one right, typed answers fit the SAT's answer box
// and are accepted in every form, the markup is well formed, and the same id gives the same question.
// Usage: node tools/test_satmath.mjs [seeds per skill and level]
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync(new URL("../site/data/satmath.js", import.meta.url), "utf8");
const load = () => { const ctx = { console }; vm.createContext(ctx); vm.runInContext(SRC, ctx); return ctx.SATMATH; };
const S = load(), S2 = load();
const N = Number(process.argv[2]) || 150;
let failed = 0, checks = 0;
const fail = (msg) => { failed++; if (failed < 40) console.log("FAIL " + msg); };
const ok = (cond, msg) => { checks++; if (!cond) fail(msg); };
const near = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

/* ---------- reading answers and options back ---------- */
const plainOf = (h) => S.plain(h).replace(/−/g, "-");
function optVal(v) {  // option value -> number
  if (typeof v === "number") return v;
  if (Array.isArray(v)) return v[0] / v[1];
  if (v && v.rad != null) return S.val(v);
  if (v && v.pi != null) return S.val(v.pi);  // coefficient of pi
  return NaN;
}
function ans(q) { return q.in === "spr" ? q.a[0] / q.a[1] : optVal(q.ov[q.a]); }
// "3x - 4" -> {m:3, b:-4}; "x^2 ..." handled by poly()
function poly(text, v = "x") {
  const t = text.replace(/\s+/g, "").replace(/^[a-z]\([a-z]\)=|^y=/, "");
  const out = { 2: 0, 1: 0, 0: 0 };
  const re = new RegExp("([+-]?)(\\d*\\.?\\d*)(" + v + "(?:\\^\\(?2\\)?)?)?", "g");
  let m, any = false;
  while ((m = re.exec(t)) && m[0] !== "") {
    const coef = m[2] === "" ? (m[3] ? 1 : NaN) : Number(m[2]), sign = m[1] === "-" ? -1 : 1;
    const deg = !m[3] ? 0 : /\^/.test(m[3]) ? 2 : 1;
    if (Number.isNaN(coef)) return null;
    out[deg] += sign * coef; any = true;
  }
  return any ? out : null;
}
const evalPoly = (p, x) => p[2] * x * x + p[1] * x + p[0];
function solve2(a1, b1, c1, a2, b2, c2) { const d = a1 * b2 - a2 * b1; return d === 0 ? null : [(c1 * b2 - c2 * b1) / d, (a1 * c2 - a2 * c1) / d]; }
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const sdv = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length); };

/* ---------- the independent answers, one per template ---------- */
const V = {
  lin1a: (q, x) => near(x.a * ans(q) + x.b, x.c),
  lin1b: (q, x) => near(x.a * ans(q) + x.b, x.c * ans(q) + x.d),
  lin1c: (q, x) => near(ans(q), x.p * (x.c - x.b) / x.a + x.q),
  lin1d: (q, x) => { const k = ans(q); return near(k, x.m) && !near(x.q - k * x.p, 0); },
  lin1e: (q, x) => near(ans(q), x.a * x.c),
  lin1f: (q, x) => q.a === (x.a !== x.c ? 1 : x.a * x.b === x.d ? 3 : 0),
  lin2a: (q, x) => near(x.a * x.p + x.b * ans(q), x.c),
  lin2b: (q, x) => near(x.A * x.na + x.C * ans(q), x.T),
  lin2c: (q, x) => near(x.a * ans(q), x.b * x.k),
  linfa: (q, x) => near(ans(q), x.m * x.k + x.b),
  linfb: (q, x) => near(x.m * ans(q) + x.b, x.t),
  linfc: (q, x) => near(ans(q), x.q1 - x.p1 * (x.q2 - x.q1) / (x.p2 - x.p1)),
  linfd: (q, x) => /each/.test(q.o[q.a]) === (x.ask === "rate") && /fixed/i.test(q.o[q.a]) === (x.ask === "fee"),
  linfe: (q, x) => q.o.filter((o, i) => { const p = poly(plainOf(o)); const fits = p && x.xs.every((t) => near(p[1] * t + p[0], x.m * t + x.b)); return fits !== (i === q.a); }).length === 0,
  linff: (q, x) => near((x.y2 - x.y1) * (ans(q) - x.x1), -x.y1 * (x.x2 - x.x1)),
  linfg: (q, x) => { const m = x.m[0] / x.m[1], s = x.par ? m : -1 / m; return near(x.b, s * x.a + ans(q)); },
  sysa: (q, x) => { const s = solve2(-x.m, 1, x.c, x.p, x.q, x.s); return s && near(ans(q), x.askY ? s[1] : s[0]); },
  sysb: (q, x) => { const s = solve2(x.a1, x.b1, x.c1, x.a2, x.b2, x.c2); return s && near(ans(q), x.ask === "x" ? s[0] : x.ask === "x-y" ? s[0] - s[1] : s[0] + s[1]); },
  sysc: (q, x) => { const k = ans(q); return near(k * x.q, x.t * x.q * x.p) && !near(x.c, x.t * x.s); },
  sysd: (q, x) => near(ans(q), (x.T - x.pa * x.N) / (x.pb - x.pa)),
  syse: (q, x) => { const d = x.p * x.b2 - x.a2 * x.q; const want = d !== 0 ? 1 : near(x.c2 * x.p, x.s * x.a2) && near(x.c2 * x.q, x.s * x.b2) ? 3 : 0; return q.a === want; },
  ineqa: (q, x) => q.ov.every((v, i) => { const l = x.a * v + x.b, t = x.op === ">" ? l > x.c : x.op === "<" ? l < x.c : x.op === "≥" ? l >= x.c : l <= x.c; return t === (i === q.a); }),
  ineqb: (q, x) => { const n = ans(q); return x.mx ? x.D + x.B * n <= x.W && x.D + x.B * (n + 1) > x.W : x.D + x.B * n >= x.W && x.D + x.B * (n - 1) < x.W; },
  ineqc: (q, x) => q.ov.every((p, i) => { const a = x.m1 * p[0] + x.c1, b = x.m2 * p[0] + x.c2; const t = (x.o1 === ">" ? p[1] > a : p[1] >= a) && (x.o2 === "<" ? p[1] < b : p[1] <= b); return t === (i === q.a); }),
  equiva: (q, x) => q.o.every((o, i) => { const p = poly(plainOf(o)); const f = (t) => x.a * (x.b * t + x.c) - x.d * (x.e * t + x.f); const eq = p && [0, 1, 2].every((t) => near(evalPoly(p, t), f(t))); return eq === (i === q.a); }),
  equivb: (q, x) => q.o.every((o, i) => { const p = poly(plainOf(o)); const f = (t) => (x.p * t + x.q) * (x.s * t + x.u); const eq = p && [0, 1, 2, 3].every((t) => near(evalPoly(p, t), f(t))); return eq === (i === q.a); }),
  equivc: (q, x) => q.o.every((o, i) => { const m = /^\(x([+-])(\d+)\)$/.exec(plainOf(o).replace(/\s/g, "")); if (!m) return false; const root = m[1] === "-" ? +m[2] : -m[2]; return (root * root + x.b * root + x.c === 0) === (i === q.a); }),
  equivd: (q, x) => near(ans(q), (x.p + x.q) * (x.r + x.s) - x.p * x.r - x.q * x.s),
  equive: (q, x) => q.o.every((o, i) => { const p = poly(plainOf(o)); const f = (t) => (t * t + (x.p + x.q) * t + x.p * x.q) / (t + x.p); const eq = p && [11, 13].every((t) => near(evalPoly(p, t), f(t))); return eq === (i === q.a); }),
  equivf: (q, x) => q.o.every((o, i) => { const m = /x\^\(?(\d+)\)?/.exec(plainOf(o)); return m && ((+m[1] === x.a + x.b - x.c) === (i === q.a)); }),
  nonlina: (q, x) => { const v = ans(q); return v > 0 && near((v - x.h) ** 2, x.k * x.k) && 2 * x.h - v < 0; },
  nonlinb: (q, x) => near(Math.sqrt(ans(q) + x.a), x.b),
  nonlinc: (q, x) => { const D = Math.sqrt(x.b * x.b - 4 * x.a * x.c), r1 = (-x.b + D) / (2 * x.a), r2 = (-x.b - D) / (2 * x.a); return near(ans(q), x.sum ? r1 + r2 : r1 * r2); },
  nonlind: (q, x) => { const B = x.b - x.m, C = x.c - x.n, D = Math.sqrt(B * B - 4 * C), r2 = (-B + D) / 2; return near(ans(q), x.askY ? x.m * r2 + x.n : r2); },
  nonline: (q, x) => { const k = ans(q); return k > 0 && near(k * k, 4 * x.A * x.C); },
  nonlinf: (q, x) => { const D = x.b * x.b - 4 * x.a * x.c; return q.a === (D > 0 ? 2 : D === 0 ? 1 : 0); },
  nonling: (q, x) => { const D = Math.sqrt(1 + 4 * x.c), roots = [(1 + D) / 2, (1 - D) / 2].filter((t) => near(Math.sqrt(t + x.c), t)); return roots.length === 1 && plainOf(q.o[q.a]).replace(/\s/g, "") === "{" + roots[0] + "}"; },
  nfuna: (q, x) => near(ans(q), x.a * x.k * x.k + x.b * x.k + x.c),
  nfunb: (q, x) => near(ans(q), x.a * x.b ** x.k),
  nfunc: (q, x) => plainOf(q.o[q.a]).includes("(" + String(+(x.up ? 1 + x.rate / 100 : 1 - x.rate / 100).toFixed(6)) + ")^"),
  nfund: (q, x) => { const v = ans(q), f = (t) => (t - x.p) * (t - x.q); return near(f(v - 0.37), f(v + 0.37)); },
  nfune: (q, x) => { let ext = x.a > 0 ? Infinity : -Infinity; for (let t = -20; t <= 20; t += 0.5) { const y = x.a * (t - x.h) ** 2 + x.k; ext = x.a > 0 ? Math.min(ext, y) : Math.max(ext, y); } return near(ans(q), ext); },
  nfunf: (q, x) => near(ans(q), x.b + x.k),
  nfung: (q, x) => { const A = x.c / (x.p * x.q); return near(ans(q), A * (x.k - x.p) * (x.k - x.q)); },
  nfunh: (q, x) => near(ans(q), (7 * x.b ** (1.5 + x.n)) / (7 * x.b ** 1.5)),
  ratioa: (q, x) => near(ans(q), x.u * x.g1 / x.g1 * x.g2),
  ratiob: (q, x) => near(ans(q), x.T * x.q / (x.p + x.q)),
  ratioc: (q, x) => near(ans(q), x.ms != null ? x.ms * 3600 / 1000 : x.kmh * 1000 / 3600),
  ratiod: (q, x) => near(ans(q), x.y1 * x.x2 / x.x1),
  ratioe: (q, x) => near(ans(q), x.d / x.s * x.u),
  ratiof: (q, x) => near(ans(q), (x.w / 3) * (x.h / 3)),
  ratiog: (q, x) => near(ans(q), x.dens * x.side ** 3, 0.001),
  pcta: (q, x) => near(ans(q), x.p * x.N / 100),
  pctb: (q, x) => near(ans(q), 100 * x.part / x.N),
  pctc: (q, x) => near(ans(q), 100 * Math.abs(x.nw - x.old) / x.old),
  pctd: (q, x) => near(ans(q), 100 * (1 + x.a / 100) * (1 - x.b / 100)),
  pcte: (q, x) => near(ans(q) * (1 - x.d / 100), x.sale),
  pctf: (q, x) => near(ans(q), x.a * x.b / 100),
  data1a: (q, x) => near(ans(q), mean(x.d)),
  data1b: (q, x) => near(ans(q), median(x.d)),
  data1c: (q, x) => near(mean(Array(x.n).fill(x.m1).concat([ans(q)])), x.m2),
  data1d: (q, x) => { const all = []; x.fq.forEach((f, v) => { for (let i = 0; i < f; i++) all.push(v); }); return near(ans(q), x.what === "median" ? median(all) : mean(all)); },
  data1e: (q, x) => { const d2 = x.d.concat([x.nv]), w = (v) => (Math.abs(v) < 1e-9 ? "stays the same" : v > 0 ? "increases" : "decreases"); const t = "The mean " + w(mean(d2) - mean(x.d)) + " and the median " + w(median(d2) - median(x.d)) + "."; return q.o.filter((o, i) => (o === t) !== (i === q.a)).length === 0; },
  data1f: (q, x) => { const a = sdv(x.A), b = sdv(x.B); return q.a === (near(a, b) ? 2 : a > b ? 0 : 1); },
  data2a: (q, x) => near(ans(q), x.m * x.k + x.b),
  data2b: (q, x) => { const p = poly(plainOf(q.o[q.a])); return p && near(p[1], x.m) && near(p[0], x.b) && q.o.filter((o) => { const z = poly(plainOf(o)); return z && near(z[1], x.m) && near(z[0], x.b); }).length === 1; },
  data2c: (q, x) => near(ans(q), x.pts.filter((p) => p[1] > x.m * p[0] + x.b).length) && x.pts.every((p) => Math.abs(p[1] - (x.m * p[0] + x.b)) >= 1.5),
  data2d: (q, x) => q.o[q.a].startsWith("For each increase of 1 in " + x.xp) && q.o[q.a].includes(String(Math.abs(x.m))),
  prob: (q, x) => { const c = x.c, rt = [c[0][0] + c[0][1], c[1][0] + c[1][1]], ct = [c[0][0] + c[1][0], c[0][1] + c[1][1]], Nn = rt[0] + rt[1];
    const want = x.kind === "row" ? rt[x.i] / Nn : x.kind === "col" ? ct[x.j] / Nn : x.kind === "cond" ? c[x.i][x.j] / rt[x.i] : c[x.i][x.j] / ct[x.j]; return near(ans(q), want); },
  infera: (q, x) => near(ans(q), x.N * x.k / x.n),
  inferb: (q, x) => { const t = plainOf(q.o[q.a]); return /^It is plausible/.test(t) && t.includes(String(+(x.e - x.md).toFixed(2)).replace("-", "")) && t.includes(String(+(x.e + x.md).toFixed(2))) && !/greater than/.test(t); },
  inferc: (q) => /^Increase the size/.test(q.o[q.a]),
  inferd: (q) => /^Randomly select/.test(q.o[q.a]),
  claims: (q, x) => q.a === (x.rs && x.ra ? 0 : x.ra ? 1 : x.rs ? 2 : 3),
  areaa: (q, x) => near(ans(q), x.a * x.b * x.c),
  areab: (q, x) => near(ans(q), x.b * x.h / 2),
  areac: (q, x) => near(ans(q), x.r * x.r * x.h),
  aread: (q, x) => near(ans(q), Math.sqrt(6 * x.s * x.s / 6) ** 3),
  areae: (q, x) => near(ans(q), x.L * (x.P / 2 - x.L)),
  areaf: (q, x) => near(ans(q), x.r),
  areaf2: (q, x) => near(ans(q), x.h),
  areag: (q, x) => near(ans(q), x.dim3 ? x.k ** 3 : x.k ** 2),
  anglesa: (q, x) => near(ans(q) + x.a + x.b, 180),
  anglesb: (q, x) => near((x.p + x.q) * ans(q) + x.c1 + x.c2, 180),
  anglesc: (q, x) => { const X = x.kind === "same" ? (180 - x.c1 - x.c2) / (x.p + x.q) : (x.c2 - x.c1) / (x.p - x.q); return near(ans(q), x.askAng ? x.p * X + x.c1 : X); },
  anglesd: (q, x) => near(2 * ans(q) + x.v, 180),
  anglesd2: (q, x) => near(ans(q), 180 - (180 - x.a - x.b)),
  anglese: (q, x) => near(ans(q) / x.bc, x.de / x.ab),
  anglesf: (q, x) => near((ans(q) - 2) * 180 / ans(q), x.ang),
  anglesf2: (q, x) => near(ans(q), (x.n - 2) * 180),
  triga: (q, x) => near(ans(q), x.askH ? Math.hypot(x.a, x.b) : Math.sqrt(x.c * x.c - x.a * x.a)),
  trigb: (q, x) => near(ans(q), x.fn === "sin" ? x.a / x.c : x.fn === "cos" ? x.b / x.c : x.a / x.b),
  trigc: (q, x) => near((x.p + x.q) * ans(q) + x.c1 + x.c2, 90),
  trigd: (q, x) => near(ans(q), { "30h": 2 * x.s, "30l": x.s * Math.sqrt(3), "45h": x.s * Math.SQRT2, "45l": x.s }[x.kind]),
  trige: (q, x) => { const k = x.m, sides = { bc: x.A * k, ac: x.B * k, ab: x.H * k }; return near(x.A * x.A + x.B * x.B, x.H * x.H) && near(ans(q), sides[x.ask]); },
  circa: (q, x) => near(ans(q), x.area ? x.r * x.r : 2 * x.r),
  circb: (q, x) => plainOf(q.o[q.a]).replace(/\s/g, "") === "(" + x.h + "," + x.k + ")",
  circc: (q, x) => near(ans(q), Math.sqrt(x.r2)),
  circd: (q, x) => near(ans(q), (x.th / 360) * 2 * x.r),
  circe: (q, x) => near(ans(q), (x.th / 360) * x.r * x.r),
  circf: (q, x) => near(ans(q), Math.sqrt(x.a * x.a / 4 + x.b * x.b / 4 - x.c)),
  circg: (q, x) => near(ans(q), x.d / 180),
  circh: (q, x) => near(ans(q), Math.hypot(x.px - x.h, x.py - x.k)),
  rtri: (q, x) => near(x.a * x.a + x.b * x.b, x.c * x.c) && near(ans(q), x.askH ? x.c : x.b)
};

/* ---------- run ---------- */
const BAD = /undefined|NaN|Infinity|\[object|null/;
function balanced(h) { for (const t of ["span", "sup", "sub", "i", "table", "tr", "td", "th", "svg"]) { const o = (h.match(new RegExp("<" + t + "[ >]", "g")) || []).length, c = (h.match(new RegExp("</" + t + ">", "g")) || []).length; if (o !== c) return t; } return null; }
const seenTp = {}, perSkill = {}, total2 = {}, spr2 = {};
const COUNT = { anglesf: 1, sysd: 1, lin2b: 1, lin2c: 1, ratioa: 1 }, PCT = { pctb: 1, pctc: 1, pctd: 1, pctf: 1 };
let spr = 0, total = 0, maxMs = 0;
const exTp = { sat: {}, p89: {} };
for (const ex of Object.keys(S.EXAMS)) for (const k of S.EXAMS[ex].skills) { const sk = S.SK[k];
  ok(!!S.INTRO[k], "skill " + k + " has an introduction");
  for (const l of [1, 2, 3]) {
    for (let i = 0; i < 2 * N; i++) {
      const sd = (i % 2 ? "b" : "t") + (i >> 1), id = (ex === "sat" ? "" : ex + ".") + sk.k + ":" + l + ":" + sd, t0 = performance.now();
      let q;
      try { q = S.make(sk.k, l, sd, ex); } catch (e) { fail(id + " threw " + e.message); continue; }
      const v2 = sd.charAt(0) === "b"; total2[ex + v2] = (total2[ex + v2] || 0) + 1; if (q.in === "spr") spr2[ex + v2] = (spr2[ex + v2] || 0) + 1;
      if (v2 && q.in === "mc" && q.ov && COUNT[q.tp]) ok(q.ov.every((z) => Number.isInteger(Array.isArray(z) ? z[0] / z[1] : z)), id + " counting question has whole-number options: " + q.o.map(plainOf).join(" | "));
      if (v2 && q.in === "mc" && PCT[q.tp]) ok(q.o.every((z) => /%$/.test(plainOf(z))), id + " percent options show %: " + q.o.map(plainOf).join(" | "));
      if (v2 && q.in === "mc" && q.tp === "pcte") ok(q.o.every((z) => /^\$\d[\d,]*(\.\d\d)?$/.test(plainOf(z))), id + " money options show $ and cents: " + q.o.map(plainOf).join(" | "));
      if (v2 && q.tp === "equivf") ok(!/\^\(?1\)?(?!\d)|<sup>1<\/sup>/.test(q.o.join(" ")) && q.x.c >= 2, id + " no first powers in the exponent question");
      if (q.in === "spr") ok(q.forms.length >= 1 && q.forms.every((f) => f.length <= (f.charAt(0) === "-" ? 6 : 5)), id + " every answer shown fits the box: " + q.forms);
      exTp[ex][q.tp] = 1;
      ok(q.ex === ex && S.exOf(q.id) === ex && S.skOf(q.id) === sk.k, id + " exam recorded");
      if (ex === "p89") ok(!(S.EXAMS.p89.skip || {})[q.tp], id + " PSAT 8/9 question type it leaves out: " + q.tp);
      maxMs = Math.max(maxMs, performance.now() - t0);
      total++; seenTp[q.tp] = (seenTp[q.tp] || 0) + 1; perSkill[sk.k] = perSkill[sk.k] || new Set(); perSkill[sk.k].add(q.tp);
      ok(q.id === id && q.sk === sk.k && q.dm === sk.d && q.l === l, id + " identity");
      ok(JSON.stringify(S2.fromId(id)) === JSON.stringify(q), id + " same id, same question");
      const all = [q.q, q.tab || "", q.fig || ""].concat(q.o || []).concat(q.s).join(" ");
      ok(!BAD.test(all.replace(/<svg[\s\S]*?<\/svg>/g, "")), id + " bad text: " + (all.match(BAD) || [])[0] + " in " + S.plain(all).slice(0, 200));
      const bt = balanced(all); ok(!bt, id + " unbalanced <" + bt + ">");
      ok(q.s.length >= 1 && q.s.every((x) => typeof x === "string" && x.length > 10), id + " solution");
      if (q.in === "mc") {
        ok(q.o.length === 4 && q.a >= 0 && q.a < 4, id + " four options: " + JSON.stringify(q.o));
        ok(new Set(q.o.map(plainOf)).size === 4, id + " options distinct: " + q.o.map(plainOf).join(" | "));
        if (q.ov && typeof q.ov[0] !== "object" || (q.ov && (Array.isArray(q.ov[0]) || q.ov[0].pi != null || q.ov[0].rad != null))) {
          const vs = q.ov.map((v) => (Array.isArray(v) && Array.isArray(v[0]) ? NaN : Array.isArray(v) && v.length === 2 && typeof v[0] === "number" && q.tp !== "ineqc" ? v[0] / v[1] : optVal(v)));
          if (q.tp !== "ineqc") { ok(vs.every((v, k) => k === 0 || v > vs[k - 1] + 1e-12), id + " numeric options increase and differ: " + vs.join(", ")); }
        }
      } else {
        spr++;
        ok(S.fitsGrid(q.a), id + " typed answer fits the SAT box: " + q.forms);
        for (const f of q.forms) ok(S.check(q, f).ok, id + " form accepted: " + f);
        ok(!S.check(q, String(q.a[0] / q.a[1] + 1)).ok, id + " wrong typed answer refused");
      }
      const v = V[q.tp];
      ok(!!v, id + " has an independent check (" + q.tp + ")");
      if (v) { let res = false; try { res = v(q, q.x); } catch (e) { res = false; } ok(res, id + " answer verified (" + q.tp + "): " + JSON.stringify({ x: q.x, a: q.a, o: q.o && q.o.map(plainOf), ans: q.in === "mc" ? null : q.forms })); }
    }
  }
}
for (const tp of Object.keys(V)) ok(seenTp[tp] > 0, "template never made: " + tp);
for (const sk of S.SKILLS) ok(perSkill[sk.k] && perSkill[sk.k].size >= 1, "skill " + sk.k + " makes questions");
ok(S.make("trig", 2, "x", "p89") === null && S.make("circ", 2, "x", "p89") === null && S.make("infer", 2, "x", "p89") === null && S.make("rtri", 2, "x", "sat") === null, "each test makes only its own skills");
const path = S.EXAMS.p89.path.flatMap((st) => st.sk);
ok(path.length === S.EXAMS.p89.skills.length && new Set(path).size === path.length && path.every((k) => S.EXAMS.p89.skills.includes(k)), "the PSAT 8/9 path covers each of its skills once");
ok(!Object.keys(S.EXAMS.p89.skip).some((tp) => exTp.p89[tp]), "PSAT 8/9 never makes the question types it leaves out");
const rate = spr / total;
ok(rate > 0.12 && rate < 0.4, "typed-answer share " + rate.toFixed(2));
// College Board: about 25% of Math questions are student-produced responses. Checked on new seeds, in module proportions.
for (const ex of ["sat", "p89"]) {
  let n = 0, t = 0; const rnd = ((a) => () => (a = (a * 1103515245 + 12345) % 2147483648) / 2147483648)(7);
  for (let m = 0; m < 400; m++) S.moduleMix(22, rnd, ex).forEach((k, j) => { const q = S.make(k, 1 + (j % 3), "bm" + m + "x" + j, ex); t++; if (q.in === "spr") n++; });
  ok(n / t > 0.2 && n / t < 0.31, ex + " typed-answer share in a module " + (n / t).toFixed(3) + " (College Board: about 0.25)");
  console.log(ex + " typed answers in a module: " + (100 * n / t).toFixed(1) + "%");
}
ok(maxMs < 50, "slowest question " + maxMs.toFixed(1) + " ms");

/* typed answers, as the SAT reads them */
const q23 = { in: "spr", a: [2, 3] }, q72 = { in: "spr", a: [7, 2] }, qn = { in: "spr", a: [-5, 4] };
const tcase = (q, s, want) => ok(!!S.check(q, s).ok === want, "typed '" + s + "' for " + q.a.join("/") + " should be " + (want ? "right" : "wrong"));
tcase(q23, "2/3", true); tcase(q23, ".6666", true); tcase(q23, ".6667", true); tcase(q23, "0.666", true); tcase(q23, "0.667", true); tcase(q23, "0.67", false); tcase(q23, ".66", false); tcase(q23, "4/6", true);
tcase(q72, "7/2", true); tcase(q72, "3.5", true); tcase(q72, "3.50", true); tcase(q72, "14/4", true); tcase(q72, "7/3", false);
tcase(qn, "-5/4", true); tcase(qn, "−1.25", true); tcase(qn, "-1.2", false);
// The answer box takes 5 characters, or 6 with a minus sign (Bluebook directions).
ok(!!S.parseTyped("0.6667").err && !!S.parseTyped("13/125").err && !!S.parseTyped("-0.6667").err, "too-long entries are refused, as the box would");
ok(!S.parseTyped("-.6667").err && !S.parseTyped("1,248").err && !S.parseTyped("10.67").err, "entries that fit are read");
ok(JSON.stringify(S.sprForms([2, 3])) === '["2/3",".6667"]' && JSON.stringify(S.sprForms([13, 125])) === '[".104"]' && JSON.stringify(S.sprForms([32, 3])) === '["32/3","10.67"]', "answers shown in forms that fit the box");
for (const [a, f] of [[[2, 3], ".6667"], [[32, 3], "10.67"], [[1, 32], ".0313"], [[-2, 3], "-.6667"]]) ok(!!S.check({ in: "spr", a }, f).ok, "the shown form " + f + " is marked right");
ok(!!S.check(q72, "3 1/2").err, "mixed numbers refused with a message");
ok(!!S.check(q72, "").err && !!S.check(q72, "abc").err, "empty or text refused with a message");
ok(S.check(q23, "0.67").short === true, "a too-short decimal gets a hint");
/* a module's mix */
const mixOf = (ex) => { const c = {}; const m = S.moduleMix(22, S.Rng("m" + ex).f, ex); m.forEach((k) => { c[S.SK[k].d] = (c[S.SK[k].d] || 0) + 1; ok(S.EXAMS[ex].skills.includes(k), ex + " module uses its own skills: " + k); }); return [m.length, c]; };
let [mn, cnt] = mixOf("sat"); ok(mn === 22 && cnt.alg === 8 && cnt.adv === 8 && cnt.psda === 3 && cnt.geo === 3, "SAT module mix " + JSON.stringify(cnt));
[mn, cnt] = mixOf("p89"); ok(mn === 22 && cnt.alg === 9 && cnt.adv === 4 && cnt.psda === 6 && cnt.geo === 3, "PSAT 8/9 module mix " + JSON.stringify(cnt));
ok(S.domName("geo", "p89") === "Geometry" && S.domName("geo", "sat") === "Geometry and Trigonometry", "area names per test");

console.log(failed ? failed + " of " + checks + " checks FAILED" : "all " + checks + " SAT maths checks passed (" + total + " questions, " + Object.keys(seenTp).length + " templates, " + (100 * rate).toFixed(0) + "% typed answers)");
process.exit(failed ? 1 : 0);
