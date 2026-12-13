// Multiple choice practice: the Section A questions from the papers a child sat, exactly as printed (or, where there is
// no official copy, word for word from the copy they sat), marked straight away.
//
//   GET  /api/mcq?studentId=        the child's papers that have multiple choice questions: each question (images or
//                                   text, never the answer), how it went in the exam, and the child's answers here
//   POST /api/mcq/answer            { studentId, id, choice }  ->  { ok, key }. Saved only when the child answers.
//   GET  /mcq/<image>.png           a question image, only for a family whose child sat that paper
//
// The questions and answers are in mcqbank.js (built by tools/mcq/build_bank.py). The papers are Pearson's copyright, so
// a paper's questions go only to a family whose child sat it (matched by the paper's Pearson reference).
import { PAPERS } from "./mcqbank.js";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const BY_REF = new Map(PAPERS.map((p) => [p.ref, p]));
const BY_ID = new Map();
const IMG_REFS = new Map();   // image file -> the papers it belongs to
for (const p of PAPERS) for (const it of p.items) {
  BY_ID.set(it.id, { p, it });
  for (const f of (it.img || []).concat(it.fig || [])) { if (!IMG_REFS.has(f)) IMG_REFS.set(f, new Set()); IMG_REFS.get(f).add(p.ref); }
}
const LETTERS = "ABCDE";
const examLetter = (s) => { const m = /^\s*([A-E])(?=$|[\s(·:,.])/.exec(String(s || "")); return m ? m[1] : null; };

export async function route(env, who, request, path, url) {
  if (path === "/api/mcq" && request.method === "GET") return list(env, who, url.searchParams.get("studentId"));
  if (path === "/api/mcq/answer" && request.method === "POST") return answer(env, who, request);
  return null;
}

// The child's papers that are in the bank (by Pearson reference), with their marked questions.
async function papersFor(env, sid) {
  const rows = (await env.DB.prepare("SELECT id, code, label, subject, paper_ref, position FROM papers WHERE student_id = ? ORDER BY position").bind(sid).all()).results;
  return rows.filter((r) => BY_REF.has(r.paper_ref));
}

async function list(env, who, sid) {
  const s = who.byId[sid];
  if (!s) return json({ error: "not_found" }, 404);
  const mine = await papersFor(env, s.id);
  const out = [];
  for (const r of mine) {
    const p = BY_REF.get(r.paper_ref);
    const qs = Object.fromEntries((await env.DB.prepare("SELECT question, marks_scored, marks_max, answer FROM question_results WHERE paper_id = ?").bind(r.id).all()).results.map((q) => [q.question, q]));
    out.push({ ref: p.ref, slug: p.slug, code: r.code, label: r.label, subj: p.subj, unit: p.unit, series: p.series, n: p.n,
      items: p.items.map((it) => {
        const q = qs[it.q], ok = q && q.marks_scored != null ? (q.marks_scored >= (q.marks_max || 1) ? 1 : 0) : null;
        const o = { id: it.id, q: it.q, exam: { ok, choice: ok === 1 ? it.key : q ? examLetter(q.answer) : null } };
        if (it.img) Object.assign(o, { img: it.img.map((f) => "/mcq/" + f), full: it.full, w: it.w, h: it.h, alt: it.text });
        for (const k of ["intro", "stem", "opts", "table"]) if (it[k]) o[k] = it[k];
        if (it.fig) o.fig = it.fig.map((f) => "/mcq/" + f);
        return o;
      }) });
  }
  const attempts = (await env.DB.prepare("SELECT item_id, choice, ok, created_at FROM mcq_attempts WHERE student_id = ? ORDER BY id DESC LIMIT 5000").bind(s.id).all()).results
    .reverse().map((a) => [a.item_id, a.choice, a.ok, a.created_at]);
  return json({ papers: out, attempts });
}

async function answer(env, who, request) {
  let body; try { body = await request.json(); } catch { return json({ error: "bad_json" }, 400); }
  body = body || {};
  const s = who.byId[body.studentId];
  if (!s) return json({ error: "not_found" }, 404);
  const hit = BY_ID.get(String(body.id || ""));
  if (!hit) return json({ error: "question_not_found" }, 404);
  const choice = String(body.choice || "");
  if (choice.length !== 1 || LETTERS.slice(0, hit.p.n).indexOf(choice) < 0) return json({ error: "bad_choice" }, 400);
  // Only a paper the child sat.
  const sat = await env.DB.prepare("SELECT 1 FROM papers WHERE student_id = ? AND paper_ref = ? LIMIT 1").bind(s.id, hit.p.ref).first();
  if (!sat) return json({ error: "question_not_found" }, 404);
  const ok = choice === hit.it.key ? 1 : 0;
  if (s.role === "student") await env.DB.prepare("INSERT INTO mcq_attempts (student_id, item_id, choice, ok) VALUES (?, ?, ?, ?)").bind(s.id, hit.it.id, choice, ok).run();
  return json({ ok: !!ok, key: hit.it.key, saved: s.role === "student" });
}

// A question image: only for someone who can see a child that sat one of the papers it belongs to.
export async function image(env, who, request, url) {
  const f = url.pathname.slice("/mcq/".length);
  const refs = IMG_REFS.get(f);
  if (!refs || !who.students.length) return new Response("Not found", { status: 404 });
  const ids = who.students.map((s) => s.id), rs = [...refs];
  const sat = await env.DB.prepare(`SELECT 1 FROM papers WHERE student_id IN (${ids.map(() => "?").join(",")}) AND paper_ref IN (${rs.map(() => "?").join(",")}) LIMIT 1`)
    .bind(...ids, ...rs).first();
  if (!sat) return new Response("Not found", { status: 404 });
  const r = await env.ASSETS.fetch(new Request(new URL("/mcq/" + f, url).toString(), { method: "GET" }));
  if (!r.ok) return new Response("Not found", { status: 404 });
  return new Response(r.body, { headers: { "content-type": "image/png", "cache-control": "private, max-age=604800" } });
}

// For the tutor: a marked question's exact words, and its images, when it is one of the bank's questions.
export function itemFor(paperRef, question) {
  const p = BY_REF.get(paperRef); if (!p) return null;
  const it = p.items.find((x) => x.q === question); if (!it) return null;
  return { text: it.text, key: it.key, files: (it.img || []).concat(it.fig || []) };
}
export async function imagesForTutor(env, files) {
  const out = [];
  for (const f of files) {
    const r = await env.ASSETS.fetch(new Request("https://assets.local/mcq/" + f));
    if (!r.ok) continue;
    const b = new Uint8Array(await r.arrayBuffer());
    let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    out.push({ mime: "image/png", data: btoa(s) });
  }
  return out;
}
