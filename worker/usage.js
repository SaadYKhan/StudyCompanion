// What the AI tutor has been used for and what it has cost, for a parent (the Family page).
//
//   GET /api/usage?studentId=…   parents only
//
// Money comes from chat_usage (what the limits use, a day at a time) and is split by what it was spent on from the
// cost kept on each item: tutor and puzzle chats (chat_messages), practice questions made (practice_questions, all the
// tries that made one), practice answers marked (practice_attempts), flash card checks (card_checks) and practice
// questions that could not be made (practice_failures, kept from 12 Dec 2026). What is left is older failed tries.
// Times are UTC ("YYYY-MM-DD HH:MM:SS"); the page shows them in the reader's own time.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export async function route(env, who, request, url, now = Date.now()) {
  if (request.method !== "GET") return null;
  const s = who.byId[url.searchParams.get("studentId")];
  if (!s) return json({ error: "not_found" }, 404);
  if (s.role !== "parent") return json({ error: "parents_only" }, 403);
  const id = s.id, D = env.DB;
  const one = (sql, ...b) => D.prepare(sql).bind(...b).first();
  const dub = new Date(now + 4 * 3600e3).toISOString(), day = dub.slice(0, 10), month = dub.slice(0, 7);
  const monthStart = new Date(Date.parse(month + "-01T00:00:00Z") - 4 * 3600e3).toISOString().slice(0, 19).replace("T", " ");   // the Dubai month, in UTC

  const money = await one(`SELECT COALESCE(SUM(cost_micros), 0) AS all_m, COALESCE(SUM(CASE WHEN day LIKE ? THEN cost_micros END), 0) AS month_m,
      COALESCE(SUM(CASE WHEN day = ? THEN cost_micros END), 0) AS today_m, MIN(day) AS first FROM chat_usage WHERE student_id = ?`, month + "%", day, id);
  const months = (await D.prepare(`SELECT substr(day, 1, 7) AS m, SUM(cost_micros) AS micros FROM chat_usage WHERE student_id = ? GROUP BY m ORDER BY m DESC LIMIT 12`).bind(id).all()).results;
  const chat = await one(`SELECT COUNT(CASE WHEN m.role = 'student' AND t.context_kind != 'puzzle' THEN 1 END) AS msgs,
      COUNT(CASE WHEN m.role = 'student' AND t.context_kind != 'puzzle' AND m.created_at >= ? THEN 1 END) AS msgs_month,
      COUNT(CASE WHEN m.role = 'student' AND t.context_kind = 'puzzle' THEN 1 END) AS puzzle, COUNT(DISTINCT CASE WHEN t.context_kind != 'puzzle' THEN t.id END) AS threads,
      COALESCE(SUM(CASE WHEN t.context_kind != 'puzzle' THEN m.cost_micros END), 0) AS chat_m, COALESCE(SUM(CASE WHEN t.context_kind = 'puzzle' THEN m.cost_micros END), 0) AS puzzle_m,
      MAX(CASE WHEN m.role = 'student' AND t.context_kind != 'puzzle' THEN m.created_at END) AS last, MAX(CASE WHEN m.role = 'student' AND t.context_kind = 'puzzle' THEN m.created_at END) AS last_puzzle
      FROM chat_messages m JOIN chat_threads t ON t.id = m.thread_id WHERE t.student_id = ?`, monthStart, id);
  const made = await one(`SELECT COUNT(*) AS n, COUNT(CASE WHEN created_at >= ? THEN 1 END) AS n_month, COALESCE(SUM(cost_micros), 0) AS micros, MAX(created_at) AS last
      FROM practice_questions WHERE student_id = ?`, monthStart, id);
  const ans = await one(`SELECT COUNT(CASE WHEN by_role = 'student' THEN 1 END) AS n, COUNT(CASE WHEN by_role = 'student' AND marks >= max_marks THEN 1 END) AS full,
      COALESCE(SUM(cost_micros), 0) AS micros, MAX(CASE WHEN by_role = 'student' THEN created_at END) AS last FROM practice_attempts WHERE student_id = ?`, id);
  const fail = await one(`SELECT COUNT(*) AS n, COUNT(CASE WHEN created_at >= ? THEN 1 END) AS n_month, COALESCE(SUM(cost_micros), 0) AS micros, MAX(created_at) AS last, MIN(created_at) AS first
      FROM practice_failures WHERE student_id = ?`, monthStart, id);
  const cards = await one(`SELECT COUNT(CASE WHEN by_role = 'student' THEN 1 END) AS n, COUNT(CASE WHEN by_role = 'student' AND created_at >= ? THEN 1 END) AS n_month,
      COALESCE(SUM(cost_micros), 0) AS micros, MAX(CASE WHEN by_role = 'student' THEN created_at END) AS last FROM card_checks WHERE student_id = ?`, monthStart, id);
  const lastPrac = await one(`SELECT q.created_at AS made_at, q.subject, q.topic, a.created_at AS answered_at, a.marks, a.max_marks, a.by_role
      FROM practice_questions q LEFT JOIN practice_attempts a ON a.question_id = q.id WHERE q.student_id = ? ORDER BY q.created_at DESC, q.id DESC LIMIT 1`, id);

  const split = [
    ["tutor", "Tutor chats", chat.chat_m], ["practice", "Practice questions made", made.micros], ["marking", "Practice answers marked", ans.micros],
    ["failed", "Practice questions that could not be made", fail.micros], ["cards", "Flash card checks", cards.micros], ["puzzle", "Puzzle help", chat.puzzle_m]];
  const known = split.reduce((a, r) => a + r[2], 0), rest = Math.max(0, money.all_m - known);
  if (rest >= 5000) split.push(["earlier", "Earlier tries that could not be made (before they were recorded)", rest]);   // 0.5¢ or more
  return json({
    since: money.first, money: { allMicros: money.all_m, monthMicros: money.month_m, todayMicros: money.today_m },
    months: months.map((r) => ({ month: r.m, micros: r.micros })),
    split: split.map(([k, label, micros]) => ({ k, label, micros })),
    counts: {
      chats: { messages: chat.msgs, month: chat.msgs_month, threads: chat.threads, last: chat.last },
      puzzle: { messages: chat.puzzle, last: chat.last_puzzle },
      practice: { made: made.n, month: made.n_month, answered: ans.n, full: ans.full, lastMade: made.last, lastAnswered: ans.last },
      failed: { n: fail.n, month: fail.n_month, last: fail.last, since: fail.first },
      cards: { checks: cards.n, month: cards.n_month, last: cards.last },
    },
    lastPractice: lastPrac ? { madeAt: lastPrac.made_at, subject: lastPrac.subject, topic: lastPrac.topic, answeredAt: lastPrac.answered_at,
      marks: lastPrac.marks, max: lastPrac.max_marks, byParent: lastPrac.by_role === "parent" } : null,
  });
}
