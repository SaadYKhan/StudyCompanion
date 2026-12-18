// The study engine's server side (the Insights page). The engine itself runs in the page (site/engine/engine.js) on
// data the page already loads, and uses no AI; the Worker keeps only what each child is entered for (enrolments,
// migration 0016) and whether the child sees the page (engine_settings). Parents always see it.
//   GET /api/engine?studentId=   ->  { units: [{ board, unit, series, exam, optional, status }], show }
//   PUT /api/engine/show          { studentId, show }   (parents only; written to audit_log)
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export async function route(env, who, request, path, url) {
  if (path === "/api/engine" && request.method === "GET") return get(env, who, url.searchParams.get("studentId"));
  if (path === "/api/engine/show" && request.method === "PUT") return setShow(env, who, request);
  return null;
}

async function get(env, who, sid) {
  const s = who.byId[sid];
  if (!s) return json({ error: "not_found" }, 404);
  const rows = (await env.DB.prepare(
    `SELECT board, unit, series, exam_date, optional, status FROM enrolments WHERE student_id = ? AND status != 'dropped' ORDER BY exam_date, unit`).bind(s.id).all()).results;
  return json({ units: rows.map((r) => ({ board: r.board, unit: r.unit, series: r.series, exam: r.exam_date, optional: !!r.optional, status: r.status })), show: await shown(env, s.id) });
}

export async function shown(env, sid) {
  const r = await env.DB.prepare("SELECT show_child FROM engine_settings WHERE student_id = ?").bind(sid).first();
  return !!(r && r.show_child);
}

// For /api/me: which children have a set-up, and which see Insights.
export async function summary(env, ids) {
  if (!ids.length) return {};
  const ph = ids.map(() => "?").join(",");
  const n = (await env.DB.prepare(`SELECT student_id, COUNT(*) AS n FROM enrolments WHERE student_id IN (${ph}) AND status != 'dropped' GROUP BY student_id`).bind(...ids).all()).results;
  const s = (await env.DB.prepare(`SELECT student_id, show_child FROM engine_settings WHERE student_id IN (${ph})`).bind(...ids).all()).results;
  const out = {};
  for (const id of ids) out[id] = { units: 0, show: false };
  for (const r of n) out[r.student_id].units = r.n;
  for (const r of s) out[r.student_id].show = !!r.show_child;
  return out;
}

async function setShow(env, who, request) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad_json" }, 400); }
  const s = who.byId[b && b.studentId];
  if (!s || s.role !== "parent") return json({ error: "parents_only" }, 403);
  const show = b.show ? 1 : 0;
  await env.DB.prepare(
    `INSERT INTO engine_settings (student_id, show_child, updated_at, updated_by) VALUES (?, ?, datetime('now'), ?)
     ON CONFLICT (student_id) DO UPDATE SET show_child = excluded.show_child, updated_at = excluded.updated_at, updated_by = excluded.updated_by`)
    .bind(s.id, show, who.user.id).run();
  await env.DB.prepare(
    `INSERT INTO audit_log (family_id, actor_user_id, actor_kind, action, entity, entity_id, detail) VALUES (?, ?, 'user', 'insights_shown', 'student', ?, ?)`)
    .bind(s.family_id, who.user.id, s.id, JSON.stringify({ student: s.display_name, show: !!show })).run();
  return json({ ok: true, show: !!show });
}
