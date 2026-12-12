// "Report a mistake": anything on the site a child or parent thinks is wrong, and anything the checker spots in a
// flash card, is recorded here for a person to fix. A reported practice question leaves the child's tracking and is
// never handed out again; a reported flash card or similar question is taken out of the child's deck by the page.
//
//   POST /api/reports          { studentId, kind, ref, note }   kind: card | card_variant | practice | chat | question
//   GET  /api/reports          the open reports for a parent's children, with what each one is about
//   POST /api/reports/:id      { status: "fixed" | "dismissed" }   a parent closes one

import "../site/data/cards.js";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const clip = (v, n) => String(v == null ? "" : v).slice(0, n);
const CARDS = new Map(((globalThis.CARDS || {}).cards || []).map((c) => [c.id, c]));
const KINDS = ["card", "card_variant", "practice", "chat", "question"];

export async function route(env, who, request, path) {
  if (path === "/api/reports" && request.method === "POST") return add(env, who, request);
  if (path === "/api/reports" && request.method === "GET") return list(env, who);
  const m = /^\/api\/reports\/(\d{1,9})$/.exec(path);
  if (m && request.method === "POST") return close(env, who, request, Number(m[1]));
  return null;
}

// Does this thing exist, and does it belong to this child?
async function owns(env, s, kind, ref) {
  if (kind === "card") return CARDS.has(ref);
  if (kind === "card_variant") return /^cv_[a-f0-9]{16}$/.test(ref) && !!(await env.DB.prepare("SELECT 1 FROM card_variants WHERE id = ? AND student_id = ?").bind(ref, s.id).first());
  if (kind === "practice") return /^pq_[a-f0-9]{16}$/.test(ref) && !!(await env.DB.prepare("SELECT 1 FROM practice_questions WHERE id = ? AND student_id = ?").bind(ref, s.id).first());
  if (kind === "chat") return /^\d{1,12}$/.test(ref) && !!(await env.DB.prepare(
    "SELECT 1 FROM chat_messages m JOIN chat_threads t ON t.id = m.thread_id WHERE m.id = ? AND t.student_id = ? AND m.role = 'tutor'").bind(Number(ref), s.id).first());
  if (kind === "question") return !!(await env.DB.prepare(
    "SELECT 1 FROM question_results q JOIN papers p ON p.id = q.paper_id WHERE q.id = ? AND p.student_id = ?").bind(ref, s.id).first());
  return false;
}

async function add(env, who, request) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad_json" }, 400); }
  b = b || {};
  const s = who.byId[b.studentId];
  if (!s) return json({ error: "not_found" }, 404);
  if (s.role !== "parent" && s.role !== "student") return json({ error: "read_only" }, 403);
  const kind = clip(b.kind, 20), ref = clip(b.ref, 120).trim();
  if (!KINDS.includes(kind) || !ref) return json({ error: "bad_report" }, 400);
  if (!(await owns(env, s, kind, ref))) return json({ error: "not_found" }, 404);
  const role = s.role === "parent" ? "parent" : "student";
  const dup = await env.DB.prepare("SELECT id FROM reports WHERE student_id = ? AND kind = ? AND ref = ? AND status = 'open' AND source != 'checker'").bind(s.id, kind, ref).first();
  if (dup) return json({ ok: true, id: dup.id, already: true });
  const r = await env.DB.prepare("INSERT INTO reports (student_id, by_user, by_role, source, kind, ref, note) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id")
    .bind(s.id, who.user.id, role, role === "parent" ? "parent" : "child", kind, ref, clip(b.note, 600).trim() || null).first();
  return json({ ok: true, id: r.id });
}

// What a report is about, so a parent (and whoever fixes it) can see it without hunting.
async function about(env, r) {
  if (r.kind === "card") { const c = CARDS.get(r.ref); return c ? { title: `Flash card ${c.id} · ${c.t}`, q: c.q, a: c.a } : { title: `Flash card ${r.ref}` }; }
  if (r.kind === "card_variant") { const v = await env.DB.prepare("SELECT card_id, question, answer FROM card_variants WHERE id = ?").bind(r.ref).first();
    return v ? { title: `Similar question for flash card ${v.card_id}`, q: v.question, a: v.answer } : { title: "Similar question" }; }
  if (r.kind === "practice") { const p = await env.DB.prepare("SELECT question, answer FROM practice_questions WHERE id = ?").bind(r.ref).first();
    if (!p) return { title: "Practice question" };
    let q = {}, a = {}; try { q = JSON.parse(p.question) || {}; a = JSON.parse(p.answer) || {}; } catch { /* shown as far as it reads */ }
    return { title: "Practice question", q: clip(q.stem, 1200), a: clip([a.display, a.solution].filter(Boolean).join("\n"), 1500) }; }
  if (r.kind === "chat") { const m = await env.DB.prepare("SELECT content FROM chat_messages WHERE id = ?").bind(Number(r.ref)).first();
    return { title: "Tutor's answer in a chat", a: m ? clip(m.content, 1500) : "(this chat has since been deleted)" }; }
  if (r.kind === "question") { const q = await env.DB.prepare("SELECT question, prompt, correct, fix FROM question_results WHERE id = ?").bind(r.ref).first();
    return q ? { title: `Marking of ${q.question} (${r.ref.split(":")[1] || ""})`, q: clip(q.prompt, 800), a: clip([q.correct, q.fix].filter(Boolean).join("\n"), 1200) } : { title: "Marked question" }; }
  return { title: r.kind };
}

async function list(env, who) {
  const kids = who.students.filter((s) => s.role === "parent").map((s) => s.id);
  if (!kids.length) return json({ error: "parents_only" }, 403);
  const rows = (await env.DB.prepare(`SELECT * FROM reports WHERE student_id IN (${kids.map(() => "?").join(",")}) AND status = 'open' ORDER BY id DESC LIMIT 100`)
    .bind(...kids).all()).results;
  const out = [];
  for (const r of rows) out.push({ id: r.id, studentId: r.student_id, child: (who.byId[r.student_id] || {}).display_name || "", source: r.source, kind: r.kind, ref: r.ref,
    note: r.note || "", at: r.created_at, ...(await about(env, r)) });
  return json({ reports: out });
}

async function close(env, who, request, id) {
  let b; try { b = await request.json(); } catch { b = {}; }
  const status = b && b.status === "fixed" ? "fixed" : b && b.status === "dismissed" ? "dismissed" : "";
  if (!status) return json({ error: "bad_status" }, 400);
  const r = await env.DB.prepare("SELECT * FROM reports WHERE id = ?").bind(id).first();
  const s = r && who.byId[r.student_id];
  if (!s) return json({ error: "not_found" }, 404);
  if (s.role !== "parent") return json({ error: "parents_only" }, 403);
  await env.DB.prepare("UPDATE reports SET status = ?, resolved_at = datetime('now') WHERE id = ?").bind(status, id).run();
  return json({ ok: true });
}
