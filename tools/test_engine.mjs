// Checks the study engine (site/engine): the ideas layer, the Pearson board layer, the paper index and the rules.
// node tools/test_engine.mjs
import { createRequire } from "node:module";
import { SPEC_POINTS } from "../worker/specdata.js";
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require("../site/data/questions.js");
require("../site/data/study.js");
require("../site/engine/ideas.js");
require("../site/engine/boards/pearson-ial.js");
require("../site/engine/boards/pearson-ial-papers.js");
require("../site/engine/engine.js");

let failed = 0, passed = 0;
const check = (name, ok, extra = "") => { if (ok) passed++; else { failed++; console.log("FAIL " + name + (extra ? "  " + extra : "")); } };
const { ideas, order, mistakeSkill } = globalThis.SC_IDEAS, B = globalThis.SC_BOARDS["pearson-ial"], E = globalThis.SC_ENGINE;

// ---- the ideas layer ----
check("ideas: ids are unique and listed once", order.length === Object.keys(ideas).length);
for (const id of order) {
  const I = ideas[id];
  check(`ideas: ${id} has a known kind and subject`, ["idea", "base", "skill"].includes(I.k) && ["Physics", "Chemistry", "Maths", "Skills"].includes(I.s));
  for (const p of I.pre) check(`ideas: ${id} builds on ${p}, which exists`, !!ideas[p] && p !== id);
  check(`ideas: ${id} has a name in sentence case without a full stop`, /^[A-Z0-9]/.test(I.n) && !/\.$/.test(I.n));
}
// no loops in "builds on"
const seen = {}, stack = {};
const loop = (id) => { if (stack[id]) return true; if (seen[id]) return false; seen[id] = stack[id] = 1; const r = ideas[id].pre.some(loop); stack[id] = 0; return r; };
check("ideas: nothing builds on itself, even through other ideas", !order.some(loop));
for (const sk of Object.values(mistakeSkill)) check(`ideas: the mistake skill ${sk} exists`, ideas[sk] && ideas[sk].k === "skill");

// ---- the board layer ----
const full = ["WPH11", "WCH11", "WST01", "WMA11"];
for (const u of full) {
  const spec = SPEC_POINTS[u].topics.flatMap((t) => t.points.map((p) => p[0])), mine = Object.keys(B.points[u]);
  check(`board: every ${u} specification point is mapped to ideas`, spec.every((n) => mine.includes(n)), spec.filter((n) => !mine.includes(n)).join(" "));
  check(`board: every mapped ${u} point is a real point`, mine.every((n) => spec.includes(n)), mine.filter((n) => !spec.includes(n)).join(" "));
  check(`board: ${u} is not listed as unmapped`, !B.unmapped.includes(u));
}
const spec12 = SPEC_POINTS.WCH12.topics.flatMap((t) => t.points.map((p) => p[0]));
check("board: WCH12's mapped points are real points", Object.keys(B.points.WCH12).every((n) => spec12.includes(n)));
for (const u of Object.keys(B.points)) for (const [n, ids] of Object.entries(B.points[u])) for (const i of ids) check(`board: ${u} ${n} -> ${i} exists and is an idea`, ideas[i] && ideas[i].k === "idea");
const covered = new Set(Object.values(B.points).flatMap((m) => Object.values(m).flat()));
for (const id of order) if (ideas[id].k === "idea") check(`board: the idea ${id} is covered by some specification point`, covered.has(id));
for (const u of Object.keys(B.units)) check(`board: unit ${u} is mapped or listed as not mapped yet`, !!B.points[u] !== B.unmapped.includes(u) || u === "WCH12");
for (const [k, ids] of Object.entries(B.topics)) { check(`board: question-log topic ${k} exists`, !!QLOG.topics[k]); for (const i of ids) check(`board: topic ${k} -> ${i} exists`, !!ideas[i]); }
for (const [k, t] of Object.entries(QLOG.topics)) if (t.who === "a" && t.chk) check(`board: MK's topic ${k} has ideas`, !!B.topics[k]);
const asUnits = Object.fromEntries(STUDY.alevel.as.map((u) => [u.code, u.topics.length]));
for (const [k, ids] of Object.entries(B.rated)) {
  const [u, i] = k.split(":");
  check(`board: rated topic ${k} is a topic on the AS topics page`, asUnits[u] > +i);
  for (const id of ids) check(`board: rated ${k} -> ${id} is in ${u}`, E.unitIdeas(B, u).includes(id));
}
for (const u of ["WPH11", "WCH11", "WST01", "WMA11"]) for (let i = 0; i < asUnits[u]; i++) check(`board: every topic of ${u} on the AS topics page is mapped (${i})`, !!B.rated[`${u}:${i}`]);

// ---- the paper index ----
const TYPES = ["mc", "calc", "exp", "rec", "ext", "graph", "draw", "prac", "eqn"];
let parts = 0;
for (const [ref, P] of Object.entries(B.papers)) {
  check(`index: ${ref} is a known unit`, !!B.units[P.unit]);
  const inUnit = E.unitIdeas(B, P.unit);
  for (const [q, tag] of Object.entries(P.q)) {
    parts++;
    const t = E.parseTag(tag);
    check(`index: ${ref} ${q} parses`, !!t, tag);
    if (!t) continue;
    check(`index: ${ref} ${q} has a known type`, TYPES.includes(t.type), t.type);
    check(`index: ${ref} ${q} has main ideas`, t.prim.length > 0);
    for (const i of t.prim) check(`index: ${ref} ${q} main idea ${i} is in ${P.unit}`, inUnit.includes(i), i);
    for (const i of t.sec) check(`index: ${ref} ${q} also-needs ${i} exists`, !!ideas[i], i);
    check(`index: ${ref} ${q} has a question label`, /^Q\d+/.test(q));
  }
}
check("index: the index holds parts", parts >= 275, String(parts));

// ---- the rules, on made-up evidence ----
const P = "P66393A", L = "Physics Unit 1 \u00b7 June 2021";
const mk = (q, m, x, w, extra) => Object.assign({ id: "ph21:" + q, paper: "ph21", ref: P, unit: "WPH11", subj: "Physics", label: L, kind: "paper", added: "2026-11-26", q, m, x, w, topic: "kin" }, extra || {});
const qs = Object.keys(B.papers[P].q).map((q, i, all) => mk(q, 0, 2, [], { pos: i, n: all.length }));
const run = (questions, more) => E.run(Object.assign({ asOf: "2026-12-17", board: "pearson-ial", units: [{ unit: "WPH11", exam: "2027-05-07" }, { unit: "WMA12" }], questions }, more || {}));

// a slip counts against the skill, not the idea; a concept gap counts against the idea
const slip = run([mk("Q11(a)", 0, 2, ["arith"], { pos: 10, n: 34 }), mk("Q11(b)", 0, 2, ["arith"], { pos: 11, n: 34 })]);
const gap = run([mk("Q11(a)", 0, 2, ["concept"], { pos: 10, n: 34 }), mk("Q11(b)", 0, 2, ["concept"], { pos: 11, n: 34 })]);
check("rules: arithmetic slips leave the idea untouched", slip.ideas["p.mom"].apply.band === "secure", JSON.stringify(slip.ideas["p.mom"].apply));
check("rules: arithmetic slips count against accurate arithmetic", slip.ideas["k.arith"].apply.mean < 0.5);
check("rules: concept gaps count against the idea", gap.ideas["p.mom"].apply.band === "weak", JSON.stringify(gap.ideas["p.mom"].apply));
check("rules: one part is not enough evidence", run([mk("Q11(a)", 0, 2, ["concept"], { pos: 10, n: 34 })]).ideas["p.mom"].apply.band === "none");
const ny = run([mk("Q11(a)", 0, 2, ["notyet"], { pos: 10, n: 34 }), mk("Q11(b)", 0, 2, ["notyet"], { pos: 11, n: 34 })]);
check("rules: not tried yet counts for nothing", ny.ideas["p.mom"].apply.n === 0 && ny.ideas["p.mom"].notyet === 2);
check("rules: summaries without marks are not evidence", run([mk("Q11(a)", null, null, [])]).parts === 0);
// a part not in the index counts through its topic
const un = run([mk("Q99", 0, 4, ["concept"], { ref: "P00000X", topic: "proj", pos: 1, n: 3 }), mk("Q98", 0, 4, ["concept"], { ref: "P00000X", topic: "proj", pos: 2, n: 3 })]);
check("rules: an unindexed part counts through its topic", un.indexed === 0 && un.unindexed.length === 2 && un.ideas["p.proj"].apply.band === "weak");
// practice: full marks later lift the idea
const lifted = run([mk("Q14(a)", 0, 5, ["concept"], { pos: 18, n: 34 })], { practice: [1, 2, 3].map((k) => ({ source: "ph21:Q14(a)", date: "2026-12-1" + k, marks: 4, max: 4, fresh: true })) });
check("rules: full marks on practice questions lift the idea", lifted.ideas["p.proj"].apply.band === "secure", JSON.stringify(lifted.ideas["p.proj"].apply));
check("rules: a success a week or more after an earlier one counts as retained", run([mk("Q14(a)", 5, 5, [], { pos: 18, n: 34, added: "2026-11-01" })], { practice: [{ source: "ph21:Q14(a)", date: "2026-12-10", marks: 4, max: 4, fresh: true }, { source: "ph21:Q14(a)", date: "2026-12-12", marks: 4, max: 4, fresh: true }] }).ideas["p.proj"].retain.n > 0);
// cards: their specification points
const carded = run([], { cards: [{ id: "p01", u: "WPH11", sp: ["7"], n: 8, h: "rrrrrrrr", b: 4, r: 8, last: "2026-12-16" }] });
check("rules: flash cards count as understanding through their specification points", carded.ideas["p.proj"].know.band === "secure" && carded.ideas["p.proj"].apply.n === 0);
check("rules: a card that held counts as retained", carded.ideas["p.proj"].retain.n > 0);
// a whole paper: insights
const paper = qs.map((q) => {
  const t = E.parseTag(B.papers[P].q[q.q]);
  if (t.prim.includes("p.proj") || t.prim.includes("p.suvat")) return Object.assign(q, { m: 0, w: ["concept"] });
  if (t.type === "ext" || t.type === "exp") return Object.assign(q, { m: 0, w: ["wording"] });
  if (q.pos >= 30) return Object.assign(q, { m: 0, w: ["blank"] });
  if (t.type === "calc") return Object.assign(q, { m: q.x, w: [] });
  return Object.assign(q, { m: q.x - 1, w: ["units"] });
});
const second = paper.map((q) => Object.assign({}, q, { id: "ph22x:" + q.q, paper: "ph22x", label: "Physics Unit 1 \u00b7 copy", added: "2026-12-11" }));
const R = run(paper.concat(second), { rated: { "WPH11:1": 2 }, ratedNames: { "WPH11:1": "Projectiles" }, units: [{ unit: "WPH11", exam: "2027-05-07" }, { unit: "WMA12", exam: "2027-05-11" }] });
const kinds = R.insights.map((i) => i.k);
check("insights: the ideas losing the most marks come first", R.insights[0].k === "focus" && /a paper/.test(R.insights[0].t), JSON.stringify(R.insights[0]));
check("insights: written answers far below calculations are named", kinds.includes("says"));
check("insights: blank answers at the end of the paper read as time", R.insights.some((i) => i.k === "finish" && /end of the paper/.test(i.b)));
check("insights: a slip in many questions is a habit", R.insights.some((i) => i.k === "habit" && /units/i.test(i.t)));
check("insights: a topic rated secure with lost answers is flagged", R.insights.some((i) => i.k === "sure" && /Projectiles/i.test(i.t)));
check("insights: secure ideas on two papers are strengths", R.insights.some((i) => i.k === "strength"));
check("insights: every insight says what to do or how it is fixed, with a strength", R.insights.every((i) => i.t && i.b && ["strong", "some", "early"].includes(i.str)));
check("insights: evidence names real questions", R.insights.every((i) => (i.ev || []).every((e) => /Q\d/.test(e.label) && e.ref)));
check("coverage: each entered unit is listed with its exam date", R.coverage.length === 2 && R.coverage[0].exam === "2027-05-07" && R.coverage[0].mapped && R.coverage[0].known > 0);
check("coverage: a unit not mapped yet says so", R.coverage[1].mapped === false && R.coverage[1].unit === "WMA12");
check("self-check: a paper added later is checked against the day before", R.check.length === 1 && R.check[0].n > 0 && R.check[0].label === "Physics Unit 1 \u00b7 copy", JSON.stringify(R.check));
// a root cause: projectiles and Newton's second law both weak, and both build on resolving vectors
const rq = (ref, q, paper) => mk(q, 0, 4, ["concept"], { ref, id: paper + ":" + q, pos: 20, n: 35, paper, label: paper });
const RC = run([["P70968A", "Q18(b)"], ["P70968A", "Q18(c)"], ["P78753A", "Q11"], ["P78753A", "Q18(b)"]].flatMap(([r, q]) => [rq(r, q, "x" + r), rq(r, q, "y" + r)]));
const root = RC.insights.find((i) => i.k === "root");
check("insights: two weak ideas on one foundation point to it", root && root.ideas[0] === "p.resolve" && root.ideas.includes("p.proj") && root.ideas.includes("p.n2"), JSON.stringify(RC.insights.map((i) => i.t)));
check("rules: everything runs with no evidence at all", run([]).insights.length === 0 && run([]).coverage.length === 2);

// ---- the curriculum and Topic mastery ----
for (const u of ["WPH11", "WCH11", "WST01", "WMA11"]) { const inTopics = new Set(Object.entries(B.rated).filter(([k]) => k.startsWith(u + ":")).flatMap(([, v]) => v));
  for (const i of E.unitIdeas(B, u)) check(`curriculum: ${u}'s idea ${i} belongs to one of its topics, so its marks are counted`, inTopics.has(i)); }
for (const u of STUDY.alevel.as) check(`curriculum: ${u.code}'s topics match the AS topics page word for word`, JSON.stringify(B.curriculum[u.code]) === JSON.stringify(u.topics));
check("curriculum: every AS unit is in it", Object.keys(B.curriculum).length === STUDY.alevel.as.length);
for (const k of Object.keys(B.rated)) { const [u, i] = k.split(":"); check(`curriculum: ${k} is a topic of ${u}`, (B.curriculum[u] || []).length > +i); }
const CU = [{ unit: "WPH11", exam: "2027-05-07" }, { unit: "WPH12", exam: "2027-05-12" }];
const cur = (questions, more) => { const inp = Object.assign({ asOf: "2026-12-17", board: "pearson-ial", units: CU, questions }, more || {}); return E.curriculum(inp, E.run(inp)); };
const proj = (q, m, x, w, extra) => mk(q, m, x, w, Object.assign({ pos: 18, n: 34 }, extra || {}));
let C = cur([]);
check("mastery: every topic of each unit she is entered for is listed", C.length === 2 && C[0].topics.length === B.curriculum.WPH11.length && C[1].topics.length === B.curriculum.WPH12.length);
check("mastery: with no evidence every topic says so", C.every((u) => u.topics.every((t) => t.level === "none")));
check("mastery: a unit not mapped yet says so", C[1].mapped === false && C[1].mappedTopics === 0 && C[0].mapped === true);
C = cur([proj("Q14(a)", 0, 5, ["concept"]), proj("Q14(a)", 0, 5, ["concept"], { id: "b:Q14(a)", paper: "b" })]);
const pj = C[0].topics[1];
check("mastery: lost exam questions on a topic make it weak, with the marks behind it", pj.name === "Projectiles" && pj.level === "weak" && pj.papers.m === 0 && pj.papers.x === 10 && pj.papers.n === 2 && pj.basis === "exam", JSON.stringify(pj));
check("mastery: other topics stay without evidence", C[0].topics[7].level === "none");
C = cur([proj("Q14(a)", 5, 5, [], { added: "2026-11-01" }), proj("Q14(a)", 5, 5, [], { id: "b:Q14(a)", paper: "b", added: "2026-11-01" })],
  { practice: [{ source: "ph21:Q14(a)", date: "2026-12-10", marks: 4, max: 4, fresh: true }, { source: "ph21:Q14(a)", date: "2026-12-12", marks: 4, max: 4, fresh: true }] });
check("mastery: secure in exam questions and right again a week later is mastered", C[0].topics[1].level === "mastered" && C[0].topics[1].practice.m === 8, JSON.stringify(C[0].topics[1]));
C = cur([proj("Q14(a)", 5, 5, []), proj("Q14(a)", 5, 5, [], { id: "b:Q14(a)", paper: "b" })]);
check("mastery: secure without a later check stays secure, not mastered", C[0].topics[1].level === "secure", C[0].topics[1].level);
C = cur([], { cards: [{ id: "p01", u: "WPH11", sp: ["7"], n: 8, h: "rrrrrrrr", b: 4, r: 8, last: "2026-12-16" }] });
check("mastery: a level from flash cards alone says it rests on recall", C[0].topics[1].level !== "none" && C[0].topics[1].basis === "recall" && C[0].topics[1].cards.k === 1 && C[0].topics[1].cards.n === 1);
C = cur([mk("Q1", 0, 2, ["concept"], { unit: "WPH12", ref: "P99999X", topic: "zz", id: "w:Q1", paper: "w", pos: 0, n: 1 })]);
check("mastery: marked work in a unit not mapped yet is listed as not counted, never dropped quietly", C[1].marked === 1 && C[1].uncounted === 1, JSON.stringify([C[1].marked, C[1].uncounted]));

console.log(failed ? `${failed} engine checks FAILED (${passed} passed)` : `all engine checks passed (${passed})`);
process.exit(failed ? 1 : 0);
