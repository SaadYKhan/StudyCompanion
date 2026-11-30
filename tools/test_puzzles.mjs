// Generates thousands of puzzles of every kind and level and proves each one: the stated answer is
// right, it is the only answer, wrong answers are refused, the same seed gives the same puzzle,
// and nothing is slow to make. Usage: node tools/test_puzzles.mjs [seeds per kind and level]
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync(new URL("../site/data/puzzles.js", import.meta.url), "utf8");
const load = () => { const ctx = { console }; vm.createContext(ctx); vm.runInContext(SRC, ctx); return ctx.PUZZLES; };
const P = load(), P2 = load();
const N = Number(process.argv[2]) || 60;
let failed = 0, checks = 0;
const fail = (msg) => { failed++; if (failed < 40) console.log("FAIL " + msg); };
const ok = (cond, msg) => { checks++; if (!cond) fail(msg); };

/* ---------- independent checkers ---------- */
const ATTRS = { s: ["circle", "square", "triangle", "diamond"], c: [1, 2, 3], f: ["outline", "striped", "solid"] };
function ruleFits(v) {  // v: 9 values row by row
  const row = (i) => v.slice(i * 3, i * 3 + 3), col = (j) => [v[j], v[3 + j], v[6 + j]], uniq = (a) => new Set(a).size;
  if (uniq(v) === 1) return true;
  if ([0, 1, 2].every((i) => uniq(row(i)) === 1) && uniq([v[0], v[3], v[6]]) === 3) return true;
  if ([0, 1, 2].every((j) => uniq(col(j)) === 1) && uniq([v[0], v[1], v[2]]) === 3) return true;
  if ([0, 1, 2].every((i) => uniq(row(i)) === 3) && [0, 1, 2].every((j) => uniq(col(j)) === 3) && uniq(v) === 3) return true;
  return false;
}
function matAnswer(cells) {
  const out = {};
  for (const k of Object.keys(ATTRS)) {
    const fits = ATTRS[k].filter((x) => ruleFits(cells.map((c) => c[k]).concat([x])));
    if (fits.length !== 1) return null;
    out[k] = fits[0];
  }
  return out;
}

const time = {};
for (const k of Object.keys(P.KINDS)) for (let l = 1; l <= 5; l++) {
  const reps = ["grid", "lock", "m24"].includes(k) ? Math.ceil(N / 3) : N;
  for (let i = 0; i < reps; i++) {
    const sd = "test:" + i + (k === "est" || k === "trk" ? "#" + i : "");
    const t0 = Date.now(); let p;
    try { p = P.make(k, l, sd); } catch (e) { fail(`${k} L${l} ${sd} threw ${e.stack}`); continue; }
    const ms = Date.now() - t0, tk = k + l; time[tk] = Math.max(time[tk] || 0, ms);
    if (i < 5) ok(JSON.stringify(P2.make(k, l, sd)) === JSON.stringify(p), `${k} L${l} ${sd} not repeatable`);
    ok(p.h && p.h.length === 2 && p.h.every((h) => typeof h === "string" && h.length > 10 && !/undefined|NaN|null/.test(h)), `${k} L${l} hints ${JSON.stringify(p.h)}`);
    ok(typeof p.s === "string" && p.s.length > 5 && !/undefined|NaN|\[object/.test(p.s), `${k} L${l} solution ${p.s}`);
    ok(!/undefined|NaN|\[object/.test(JSON.stringify([p.q, p.lines, p.big, p.ask, p.o])), `${k} L${l} text has undefined: ${JSON.stringify([p.q, p.lines, p.big, p.o])}`);
    ok(p.tx.length > 40 && p.tx.length <= 3500 && /Answer: /.test(p.tx), `${k} L${l} tutor text`);
    if (p.in === "mc") {
      ok(p.a >= 0 && p.a < p.o.length && p.o.length >= 2, `${k} L${l} mc answer index`);
      const keys = p.o.map((o) => JSON.stringify(typeof o === "string" ? o : o.fig));
      ok(new Set(keys).size === keys.length, `${k} L${l} ${sd} duplicate options`);
      ok(P.check(p, p.a).ok && !P.check(p, (p.a + 1) % p.o.length).ok, `${k} L${l} mc check`);
    }
    switch (k) {
      case "seq": {
        ok(p.big.split(",").length >= 5, "seq shows terms");
        if (p.in === "num") ok(Number.isInteger(p.a) && Math.abs(p.a) < 1e6, `seq answer ${p.a}`);
        else ok(/^[A-Z]$/.test(p.a), `seq letter ${p.a}`);
        ok(P.check(p, String(p.a)).ok && !P.check(p, String(p.in === "num" ? p.a + 1 : "?")).ok, "seq check");
        break;
      }
      case "mat": {
        const ans = matAnswer(p.fig.cells), a = p.o[p.a].fig.cell;
        ok(ans && ans.s === a.s && ans.c === a.c && ans.f === a.f, `mat ${sd} L${l} answer not forced by the rules ${JSON.stringify(ans)} vs ${JSON.stringify(a)}`);
        p.o.forEach((o, j) => { if (j !== p.a) ok(!(o.fig.cell.s === a.s && o.fig.cell.c === a.c && o.fig.cell.f === a.f), "mat distractor equals answer"); });
        break;
      }
      case "grid": {
        const NN = p.x.people.length, C = p.x.cats.length, all = P.allAssign(NN, C);
        ok(P.countFit(all, p.cl, 3) === 1, `grid ${sd} L${l} not unique`);
        ok(p.cl.every((c) => P.clueOk(c, p.a)), `grid ${sd} answer breaks a clue`);
        ok(P.check(p, p.a).ok && !P.check(p, p.a.map((x) => x.slice().reverse())).ok, "grid check");
        ok(p.lines.length === p.cl.length && p.lines.length <= [5, 6, 8, 8, 11][l - 1] + 3, `grid L${l} has ${p.lines.length} clues`);
        break;
      }
      case "kn": {
        const sols = P.knSolutions(p.x.people.length, p.st);
        ok(sols.length === 1 && JSON.stringify(sols[0]) === JSON.stringify(p.a), `kn ${sd} not unique`);
        ok(P.check(p, p.a).ok && !P.check(p, p.a.map((b) => !b)).ok, "kn check");
        break;
      }
      case "syl": ok(["must", "false", "either"].includes(p.v) && p.a === { must: 0, false: 1, either: 2 }[p.v], "syl verdict"); break;
      case "rot": {
        const R = P.prots(p.base).map(P.pkey), M = P.prots(P.pflip(p.base)).map(P.pkey);
        p.o.forEach((o, j) => {
          const key = P.pkey(o.fig.cells);
          if (p.odd) ok(j === p.a ? M.includes(key) : R.includes(key), `rot odd ${sd} option ${j}`);
          else ok(j === p.a ? R.includes(key) : !R.includes(key), `rot match ${sd} option ${j}`);
        });
        break;
      }
      case "net": {
        const notQ = /NOT/.test(p.q);
        p.o.forEach((o, j) => ok(!!P.fold(o.fig.cells) === (j === p.a ? !notQ : notQ), `net ${sd} L${l} option ${j}`));
        break;
      }
      case "opp": {
        const f = P.fold(p.fig.cells), lab = p.fig.labels, X = +/opposite (\d)/.exec(p.q)[1], ix = lab.indexOf(X), opp = [1, 0, 3, 2, 5, 4][f[ix]];
        ok(String(lab[f.indexOf(opp)]) === p.o[p.a], `opp ${sd} answer`);
        break;
      }
      case "m24": {
        const r = P.parseExpr(p.a.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-"));
        ok(!r.err && r.v[0] === p.x.target && r.v[1] === 1, `m24 answer ${p.a}`);
        ok(P.check(p, p.a).ok, `m24 check ${p.a}`);
        const ways = P.waysTo(p.x.nums, p.x.target);
        if (l === 5) ok(ways.length && ways.every((w) => w.fr), `m24 L5 ${p.x.nums} should need fractions`);
        if (l === 2) ok(ways.length >= 6, `m24 L2 ${p.x.nums} ways ${ways.length}`);
        ok(P.check(p, p.x.nums.join("+")).ok === (p.x.nums.reduce((a, b) => a + b) === p.x.target), "m24 plain sum");
        ok(!!P.check(p, "1+1").err, "m24 must use the numbers");
        break;
      }
      case "kk": {
        const n = p.x.n, cov = {};
        p.x.cages.forEach((c) => c.cells.forEach((x) => { cov[x] = (cov[x] || 0) + 1; }));
        ok(Object.keys(cov).length === n * n && Object.values(cov).every((v) => v === 1), "kk cages cover the grid once");
        const sols = P.kkSolve(n, p.x.cages, 2);
        ok(sols.length === 1 && sols[0].join() === p.a.join(), `kk ${sd} L${l} not unique`);
        ok(P.check(p, p.a).ok && P.check(p, p.a.map((v, i) => (i ? v : v % n + 1))).wrong === 1, "kk check");
        break;
      }
      case "lock": {
        const left = P.codes(p.x.m, "0123456789", false).filter((c) => p.cl.every((q) => { const f = P.score(q.g, c); return f[0] === q.f[0] && f[1] === q.f[1]; }));
        ok(left.length === 1 && left[0] === p.a, `lock ${sd} L${l} has ${left.length} answers`);
        ok(p.lines.length <= [5, 5, 6, 6, 7][l - 1], `lock L${l} ${p.lines.length} clues`);
        ok(P.check(p, p.a).ok && !P.check(p, p.a.split("").reverse().join("")).ok, "lock check");
        break;
      }
      case "est": ok(P.check(p, String(p.a)).grade === "spot" && P.check(p, String(p.a * 100)).grade === "far", `est ${p.item}`); break;
      case "trk": if (p.in === "num") ok(P.check(p, String(p.a)).ok && !P.check(p, String(p.a + 3)).ok && (p.w.length === 0 || P.check(p, String(p.w[0])).tempt), `trk ${p.item}`); break;
    }
  }
}

/* ---------- banks, parsers, games ---------- */
ok(new Set(P.EST.map((e) => e.id)).size === P.EST.length && new Set(P.TRK.map((e) => e.id)).size === P.TRK.length, "bank ids unique");
for (const l of [1, 2, 3, 4, 5]) { const seen = new Set(); for (let i = 0; i < 40; i++) seen.add(P.make("est", l, "fp#" + i).item); ok(seen.size >= 9, `est L${l} cycles through ${seen.size} questions`); }
const verdicts = P.SYL.map((f) => P.sylVerdict(f));
ok(verdicts.every((v) => ["must", "false", "either"].includes(v)), "every syllogism form is consistent");
console.log("syllogism verdicts:", ["must", "false", "either"].map((v) => v + " " + verdicts.filter((x) => x === v).length).join(", "));
const pe = (s) => { const r = P.parseExpr(s); return r.err ? "err" : r.v[0] + "/" + r.v[1]; };
ok(pe("(8-2)*(7-3)") === "24/1" && pe("8÷(3−8÷3)") === "24/1" && pe("8 x 3") === "24/1" && pe("2(3)") === "err" && pe("8/0") === "err" && pe("-3+5") === "err" && pe("((1+2)") === "err", "expression reader");
const pa = (s) => P.parseAmount(s);
ok(pa("2.5 million") === 2.5e6 && pa("3e6") === 3e6 && pa("3 x 10^6") === 3e6 && pa("10^6") === 1e6 && pa("2,500,000") === 2.5e6 && pa("about 5000") === 5000 && pa("45k") === 45000 && pa("1/2") === 0.5 && pa("−1") === -1 && pa("AED 0.5") === 0.5 && pa("12 kg") === 12 && pa("abc") === null, "number reader");
for (let l = 1; l <= 5; l++) { const r = P.Rng("sprint" + l); for (let i = 0; i < 400; i++) { const q = P.sprintQ(r, l); ok(typeof q.q === "string" && Number.isFinite(q.a) && Math.abs(q.a * 100 - Math.round(q.a * 100)) < 1e-6, `sprint L${l} ${JSON.stringify(q)}`); } }
for (let l = 1; l <= 5; l++) { const s = P.mmSecret(P.Rng("mm" + l), l), c = P.MM[l - 1]; ok(s.length === c.m && P.mmLeft(l, []) === P.codes(c.m, c.d, c.rep).length && P.mmLeft(l, [{ g: s, f: [c.m, 0] }]) === 1, `code game L${l}`); }
ok(P.fbText([0, 0]) === "Nothing is correct." && P.fbText([1, 1]) === "One number is correct and in the right place; one number is correct but in the wrong place.", "clue wording");

console.log("slowest per kind and level (ms):", Object.entries(time).filter(([, v]) => v > 40).map(([k, v]) => k + " " + v).join(", ") || "all under 40");
const slow = Object.entries(time).filter(([, v]) => v > 900);
ok(!slow.length, "nothing takes more than 0.9 s to make: " + JSON.stringify(slow));
console.log(failed ? `${failed} of ${checks} checks FAILED` : `all ${checks} puzzle checks passed`);
process.exit(failed ? 1 : 0);
