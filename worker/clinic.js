// Concept clinic: clear the misunderstanding behind the marks lost on one topic, then secure the topic with questions.
//
// 1. Understand. The tutor reads every question on the topic where the child lost marks (the question, their answer,
//    the correct answer and the marker's notes) and names the misunderstandings behind them: at most three, the one
//    costing most marks first. For each it says what their answers show, teaches the right idea at the level of the
//    course, works one new example and gives a rule to remember. A second call checks the lesson as a senior examiner
//    would (accuracy, the specification, that the diagnosis is what the answers show); if it finds problems the lesson
//    is revised once against them. Nothing unchecked is shown. The lesson is kept, so it is paid for once.
// 2. Practise. New questions on each misunderstanding, through the practice-question pipeline (written, solved again
//    and reviewed: practice.js), rising in difficulty with each full mark: a short direct question, then exam standard,
//    then a harder one. Three full marks in all, at least one on each misunderstanding.
// 3. Check, a week after a misunderstanding's practice is done: one new question on it at exam standard. Full marks
//    secures it; a miss sends it back to practise (one more full mark, then another check a week later).
// The topic is secured when every misunderstanding is. Only the child's own answers count. The questions are ordinary
// practice questions tagged with the clinic, so full marks also counts on the original question (Fix my mistakes,
// Where marks are lost, Exam readiness), and "Ask the tutor" works on them as on any practice question.
// Progress is worked out here from the questions and answers, so the page and the server always agree.
//
//   GET  /api/clinic?studentId=…                              the child's clinics, each with its lesson and progress
//   POST /api/clinic/new  { studentId, subject, topic, name }  the lesson for a topic (made once; about half a minute)
//   POST /api/clinic/next { clinic }                           the next question (or the one waiting to be answered)
// Costs count towards the tutor's monthly cap, like practice questions.

import { claude, cost, models, settingsFor, usageFor, addUsage, dubaiNow, STYLE, standards, BOUNDS } from "./chat.js";
import { specText, CONVENTIONS, COMMAND_WORDS, offSpec, unitPoints } from "./spec.js";
import { sourceFor, makeQuestion, publicQ, styleFor } from "./practice.js";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const clip = (v, n) => String(v == null ? "" : v).slice(0, n);
const canWrite = (s) => s && (s.role === "parent" || s.role === "student");
const newId = () => "cl_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);

export const CLINIC_DAILY = 4;   // new lessons a child can start a day
export const ACTIVE_MAX = 3;     // topics in the clinic at once, not yet secured
export const WAIT_DAYS = 7;      // from a misunderstanding's practice being done to its check
const NEED = { 1: [3], 2: [2, 1], 3: [1, 1, 1] };   // full marks needed on each misunderstanding: three in all
const LESSON_OPTS = { max_tokens: 16000, output_config: { effort: "high" } };
const LREVIEW_OPTS = { max_tokens: 8000, output_config: { effort: "high" } };
const TRIES = 3;                 // the lesson, and up to two revisions against the examiner's problems

export async function route(env, who, request, path, url, now = Date.now()) {
  const method = request.method;
  if (path === "/api/clinic" && method === "GET") return list(env, who, url, now);
  if (path === "/api/clinic/new" && method === "POST") return create(env, who, request, now);
  if (path === "/api/clinic/next" && method === "POST") return next(env, who, request, now);
  return null;
}

/* ---------- days (Dubai) ---------- */
const DAY = 864e5;
export function dayOfUtc(ts) {   // "2026-12-16 20:30:00" (UTC, as D1 stores it) -> the day in Dubai
  const t = Date.parse(String(ts || "").replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(ts) ? "" : "Z"));
  return isFinite(t) ? new Date(t + 4 * 3600e3).toISOString().slice(0, 10) : null;
}
export const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);

/* ---------- progress ---------- */
// rows: the clinic's questions (practice_questions joined with their attempt), any order. Each misunderstanding goes
// practise -> wait (a week) -> check -> secure; a missed check sends it back to practise for one more full mark.
export function progressOf(lesson, rows, today) {
  const n = lesson.items.length, need0 = NEED[n] || NEED[3];
  const items = lesson.items.map((it, i) => ({ i, state: "practise", fulls: 0, need: need0[i] || 1, readyAt: null, securedAt: null, again: false, tried: 0 }));
  let pending = null, totalFull = 0;
  // in the order answered (two answers in the same second: in the order saved)
  const answered = rows.filter((r) => r.marks != null).sort((a, b) => (a.answered_at < b.answered_at ? -1 : a.answered_at > b.answered_at ? 1 : (a.arow || 0) - (b.arow || 0)));
  rows.filter((r) => r.marks == null).sort((a, b) => (a.created_at > b.created_at ? -1 : 1)).forEach((r) => { if (!pending && items[r.clinic_item]) pending = r.id; });
  answered.forEach((r) => {
    const it = items[r.clinic_item]; if (!it || r.by_role !== "student") return;
    const full = r.marks >= r.max_marks, day = dayOfUtc(r.answered_at) || today;
    it.tried++;
    if (r.clinic_phase === "c") {
      if (it.state === "secure") return;
      if (full) { it.state = "secure"; it.securedAt = day; }
      else { it.state = "practise"; it.need = it.fulls + 1; it.readyAt = null; it.again = true; }
      return;
    }
    if (full) { it.fulls++; totalFull++; }
    if (it.state === "practise" && it.fulls >= it.need) { it.state = "wait"; it.readyAt = addDays(day, WAIT_DAYS); }
  });
  items.forEach((it) => { if (it.state === "wait" && it.readyAt <= today) it.state = "check"; });
  const secure = items.every((it) => it.state === "secure");
  const prac = items.filter((it) => it.state === "practise").sort((a, b) => a.fulls - b.fulls || a.i - b.i)[0];
  const chk = items.filter((it) => it.state === "check")[0];
  const nxt = prac ? { item: prac.i, phase: "p", level: prac.again ? 2 : Math.min(3, 1 + totalFull) } : chk ? { item: chk.i, phase: "c", level: 2 } : null;
  const waits = items.filter((it) => it.state === "wait").map((it) => it.readyAt).sort();
  return {
    items: items.map((it) => ({ state: it.state, fulls: it.fulls, need: it.need, readyAt: it.readyAt, securedAt: it.securedAt, tried: it.tried })),
    state: secure ? "secure" : pending ? "question" : nxt ? (nxt.phase === "c" ? "check" : "practise") : "wait",
    next: secure ? null : nxt, due: !secure && !nxt ? waits[0] || null : null, pending,
    practised: totalFull, toPractise: need0.slice(0, n).reduce((a, b) => a + b, 0),
    securedAt: secure ? items.map((it) => it.securedAt).sort().pop() : null,
  };
}

async function clinicRows(env, studentId, clinicId) {
  return (await env.DB.prepare(
    `SELECT q.id, q.clinic_id, q.clinic_item, q.clinic_phase, q.clinic_level, q.source_ref, q.created_at, q.question,
            a.marks, a.max_marks, a.by_role, a.created_at AS answered_at, a.rowid AS arow
       FROM practice_questions q LEFT JOIN practice_attempts a ON a.question_id = q.id
      WHERE q.student_id = ? AND q.clinic_id ${clinicId ? "= ?" : "IS NOT NULL"}
        AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.kind = 'practice' AND r.ref = q.id AND r.status != 'dismissed')`)
    .bind(...(clinicId ? [studentId, clinicId] : [studentId])).all()).results;
}
function clinicOut(c, rows, today) {
  let lesson = {}, sources = [];
  try { lesson = JSON.parse(c.lesson) || {}; } catch { lesson = { items: [] }; }
  try { sources = JSON.parse(c.sources) || []; } catch { sources = []; }
  const p = progressOf(lesson, rows, today);
  return { id: c.id, subject: c.subject, unit: c.unit, topic: c.topic, name: c.topic_name, at: c.created_at, lesson, sources, ...p,
    questions: rows.slice().sort((a, b) => (a.created_at < b.created_at ? -1 : 1)).map((r) => {
      let q = {}; try { q = JSON.parse(r.question) || {}; } catch { q = {}; }
      return { id: r.id, item: r.clinic_item, phase: r.clinic_phase, level: r.clinic_level, source: r.source_ref, at: r.created_at, kind: q.kind, marks: q.marks,
        stem: clip(q.stem, 140), attempt: r.marks == null ? null : { marks: r.marks, max: r.max_marks, by: r.by_role, at: r.answered_at } };
    }) };
}

/* ---------- reading ---------- */
async function list(env, who, url, now) {
  const s = who.byId[url.searchParams.get("studentId")];
  if (!s) return json({ error: "not_found" }, 404);
  const cls = (await env.DB.prepare("SELECT * FROM clinics WHERE student_id = ? ORDER BY created_at DESC LIMIT 60").bind(s.id).all()).results;
  const rows = cls.length ? await clinicRows(env, s.id, null) : [], today = dubaiNow(now).day;
  return json({ today, waitDays: WAIT_DAYS, clinics: cls.map((c) => clinicOut(c, rows.filter((r) => r.clinic_id === c.id), today)) });
}

/* ---------- the lesson ---------- */
const LESSON_TOOL = { name: "lesson", description: "Record the lesson.", input_schema: { type: "object", properties: {
  summary: { type: "string", description: "One or two sentences, to the student: what is going wrong on this topic and what this lesson fixes." },
  items: { type: "array", minItems: 1, maxItems: 3, description: "The misunderstandings, the one costing most marks first.", items: { type: "object", properties: {
    title: { type: "string", description: "A few words naming the idea." },
    pattern: { type: "string", description: "What the student's answers show they do, to the student (\"you ...\"), one to three sentences." },
    idea: { type: "string", description: "The right idea, taught: 80 to 220 words." },
    example: { type: "object", properties: { question: { type: "string" }, solution: { type: "string" } }, required: ["question", "solution"] },
    rule: { type: "string", description: "One sentence to remember." },
    refs: { type: "array", items: { type: "string" }, description: "The ids, in square brackets in the list, of the questions this misunderstanding explains." },
    spec: { type: "array", items: { type: "string" }, description: "The numbers of the Pearson specification points this misunderstanding is about, from the list given (e.g. \"9\" or \"3.18\")." } },
    required: ["title", "pattern", "idea", "example", "rule", "refs", "spec"] } } }, required: ["summary", "items"] } };
const LREVIEW_TOOL = { name: "lesson_review", description: "Record the review.", input_schema: { type: "object", properties: {
  verdict: { type: "string", enum: ["accept", "reject"] },
  problems: { type: "array", items: { type: "string" }, description: "Every problem found; empty when accepted." } }, required: ["verdict", "problems"] } };

function course(subject, unit, st) {
  return st.kind === "pearson"
    ? `Pearson Edexcel International AS ${subject}${unit ? ` (${unit})` : ""}`
    : `${subject} for a ${st.year} student${st.curriculum ? ` (${st.curriculum})` : ""}`;
}
function syllabus(subject, unit, st, topic) {
  return st.kind === "pearson" ? `${specText(unit, topic) || ""}
Conventions
${CONVENTIONS[subject] || CONVENTIONS.Physics}
${COMMAND_WORDS}` : "Stay within what a student in this year is taught.";
}
function lessonSystem(subject, unit, name, st, topic) {
  const pearson = st.kind === "pearson";
  return `You are an expert teacher of ${course(subject, unit, st)}. A student has lost marks on the questions below, all on one topic: ${name}. Find the misunderstanding behind those lost marks and teach it, so that they get the idea right and can answer any question on it, not only these.

What to write (with the lesson tool)
- items: the misunderstandings behind the lost marks, at most three, the one costing most marks first. A misunderstanding is an idea the student has wrong or is missing (for example "treats the resultant force as zero whenever the object moves"), not a one-off slip: leave out arithmetic and misreading.
- Evidence: name a misunderstanding only from answers that actually show it, and say what in those answers shows it. A blank or barely started answer shows only that they could not start: never build a misunderstanding on blank answers alone, and never claim a blank answer shows a particular wrong idea. Do not split one fault into two items, and do not use the same answer as evidence for two different faults unless it clearly shows both. refs lists only the questions whose answers show this misunderstanding.
- For each one:
  title: a few words naming the idea${pearson ? ", in the specification's own terms" : ""}, e.g. "Resultant force and acceleration".
  pattern: what their answers show they do, in one to three sentences, speaking to them ("you ..."). Only what the answers below show; never invent.
  idea: the right idea, taught clearly at the level of the course in 80 to 220 words: the principle, why it is true, how to use it in a question, and how it differs from what they have been doing.${pearson ? " Exactly as the specification points below and Pearson's mark schemes have it: Pearson's own terms, definitions, symbols and equation forms, and nothing beyond the specification." : ""}
  example: one worked example: a short new question (not one of theirs: a new situation and new numbers) with its marks, and its solution set out step by step the way a mark scheme gives the marks, ending with the answer and its unit. Choose values that give clean working. State any sign convention at the start (for example "taking upwards as positive") and keep to it. Every value in the working must agree with the final answer, given to the significant figures the data justify. Write the question and the solution once, cleanly: no notes to yourself, no corrections or alternatives inside the text.
  rule: one sentence to remember, worded the way a mark scheme rewards it.
  refs: the ids (in square brackets below) of the questions this misunderstanding explains.${pearson ? `
  spec: the numbers of the specification points below that this misunderstanding is about.` : ""}
- summary: one or two sentences, speaking to them, on what is going wrong on this topic and what this lesson fixes.
- Plain text, with **bold** for key words; maths inline (v = u + at, x², ½mv², 3.2 × 10⁻³), never LaTeX. Short paragraphs.
- Accuracy matters more than anything here: if you are not completely sure something is right for this course, leave it out. Use your own words; do not copy mark scheme text.
- Before you record the lesson, check it against the student's answers, the specification and your own working once more.

${syllabus(subject, unit, st, topic)}`;
}
function lessonReviewSystem(subject, unit, st, topic) {
  const pearson = st.kind === "pearson";
  return `You are a senior examiner and teacher of ${course(subject, unit, st)}, checking a short lesson before a student reads it. The student must never be taught anything wrong.
Reject the lesson if any of these is true:
- Anything in it is wrong or misleading: a statement in an explanation, a rule, a step or the answer in the worked example (work the example yourself), a value, a unit, a sign or a significant figure that does not follow from the working.${pearson ? `
- Any term, definition, symbol, equation form or method is not the one Pearson's specification points below (in Pearson's own words) and Pearson's mark schemes use: a term from another syllabus or a synonym where the specification has its own term, an equation in another form or with other symbols, or anything outside the specification. Check every technical term against the points.
- A misunderstanding's spec numbers are not specification points that cover it.` : `
- It teaches a definition, method, symbol or convention that the student's course does not use, or goes beyond what they are taught.`}
- A misunderstanding it names is not what the student's answers show (compare it with the questions and answers), a question it lists does not show it, or it rests on blank or barely started answers.
- The worked example is one of the student's own questions, cannot be answered from what it gives, or is not written cleanly (drafting notes, corrections or alternatives in the text).
Only these are reasons to reject; wording or style you would merely prefer is not. List every problem you find, each in one or two sentences, saying exactly what to change. Record your review with the lesson_review tool.

${syllabus(subject, unit, st, topic)}`;
}
function lessonText(L) {
  return (L.items || []).map((it, i) => `Misunderstanding ${i + 1}: ${it.title}\nWhat their answers show: ${it.pattern}\nThe idea: ${it.idea}\nWorked example: ${it.example && it.example.question}\nSolution: ${it.example && it.example.solution}\nRule: ${it.rule}\nQuestions: ${(it.refs || []).join(", ")}\nSpecification points: ${(it.spec || []).join(", ") || "(none given)"}`).join("\n\n") +
    `\n\nSummary: ${L.summary || ""}`;
}
function askText(qsText, prev) {
  if (prev && prev.problems) return `The questions:\n\n${qsText}\n\nYour last lesson (below) did not pass the examiner's check. Revise it so that every problem listed is fixed; change anything else only if it needs changing. Record the revised lesson with the lesson tool.\n\nYour lesson:\n${lessonText(prev.lesson)}\n\nThe examiner's problems:\n${prev.problems.map((p) => "- " + p).join("\n")}`;
  return `The questions:\n\n${qsText}\n\n${prev ? `Your last try was not usable (${prev.check}). ` : ""}Write the lesson now and record it with the lesson tool.`;
}
const DRAFTY = /\((use instead|wait|correction|actually|note to self)\b|\bTODO\b|\.\.\. ?\(|\[\s*(fix|check)\b/i;
// The lesson's shape, checked before the examiner sees it: every part present, each misunderstanding tied to the
// student's questions and to real specification points, no words from other syllabuses, no drafting left in.
function checkLesson(L, ids, subject, unit) {
  if (!L || typeof L !== "object" || !Array.isArray(L.items) || !L.items.length) return "no items";
  const pts = unitPoints(unit);
  for (const it of L.items.slice(0, 3)) {
    if (!it || !it.title || !it.pattern || !it.idea || !it.rule || !it.example || !it.example.question || !it.example.solution) return "an item is incomplete";
    if (!(it.refs || []).some((r) => ids.includes(String(r).replace(/^\[|\]$/g, "")))) return "an item names none of the questions";
    if (pts.length && !(it.spec || []).map(specNum).some((n) => pts.includes(n))) return `"${clip(it.title, 60)}" gives no specification point from the list`;
    if (DRAFTY.test(it.example.question + " " + it.example.solution)) return `the worked example for "${clip(it.title, 60)}" has drafting notes left in it`;
  }
  const off = offSpec(subject, lessonText(L));
  if (off.length) return "it uses words that are not Pearson's: " + off.join("; ");
  return "";
}
const specNum = (v) => String(v || "").replace(/^(point|WPH1\d|WCH1\d|WST0\d)\s*/i, "").replace(/^point\s*/i, "").trim();
function cleanLesson(L, ids, unit) {
  const pts = unitPoints(unit);
  const t = (v, n) => clip(String(v || "").trim(), n);
  return { summary: t(L.summary, 600), items: L.items.slice(0, 3).map((it) => ({
    title: t(it.title, 80), pattern: t(it.pattern, 700), idea: t(it.idea, 2200),
    example: { question: t(it.example.question, 1200), solution: t(it.example.solution, 2000) }, rule: t(it.rule, 300),
    refs: [...new Set((it.refs || []).map((r) => String(r).replace(/^\[|\]$/g, "")).filter((r) => ids.includes(r)))].slice(0, 12),
    spec: [...new Set((it.spec || []).map(specNum).filter((n) => !pts.length || pts.includes(n)))].slice(0, 6) })) };
}
async function reviewLesson(env, subject, unit, st, qsText, L, model, earlier, topic) {
  const text = `The student's questions:\n\n${qsText}\n\nThe lesson:\n${lessonText(L)}` +
    (earlier && earlier.length ? `\n\nThis is a revision. A review of the earlier version found:\n${earlier.map((p) => "- " + p).join("\n")}\nCheck that these are fixed. Do not reject the lesson for following that advice unless the advice itself was wrong.` : "");
  const res = await claude(env, { model, ...LREVIEW_OPTS, system: lessonReviewSystem(subject, unit, st, topic), messages: [{ role: "user", content: text }], tools: [LREVIEW_TOOL], tool_choice: { type: "auto" } });
  const out = ((res.content || []).find((c) => c.type === "tool_use") || {}).input || {};
  const problems = (Array.isArray(out.problems) ? out.problems : []).filter(Boolean).slice(0, 6).map((p) => clip(p, 600));
  return { ok: out.verdict === "accept" && !problems.length, problems, micros: cost(model, res.usage) };
}

const lostOf = (q) => Number(q.marks_max) - Number(q.marks_scored);
async function create(env, who, request, now) {
  let body; try { body = await request.json(); } catch { return json({ error: "bad_json" }, 400); }
  body = body || {};
  const s = who.byId[body.studentId];
  if (!s) return json({ error: "not_found" }, 404);
  if (!canWrite(s)) return json({ error: "read_only" }, 403);
  const subject = clip(body.subject, 30), topic = clip(body.topic, 20), name = clip(body.name, 80) || topic;
  if (!subject || !topic) return json({ error: "bad_topic" }, 400);
  const today = dubaiNow(now).day;

  // A lesson on this topic that is not secured yet: give that one back.
  const all = (await env.DB.prepare("SELECT * FROM clinics WHERE student_id = ? ORDER BY created_at DESC LIMIT 60").bind(s.id).all()).results;
  const rows = all.length ? await clinicRows(env, s.id, null) : [];
  const outs = all.map((c) => clinicOut(c, rows.filter((r) => r.clinic_id === c.id), today));
  const same = outs.find((c) => c.subject === subject && c.topic === topic && c.state !== "secure");
  if (same) return json({ clinic: same, reused: true });

  if (!env.ANTHROPIC_API_KEY) return json({ error: "chat_not_configured" }, 503);
  const set = await settingsFor(env, s.id);
  if (s.role !== "parent" && !set.enabled) return json({ error: "chat_off" }, 403);
  const use = await usageFor(env, s.id, now);
  if (use.monthMicros >= set.monthly_cap_cents * 10_000) return json({ error: "monthly_cap" }, 429);
  if (all.filter((c) => dayOfUtc(c.created_at) === today).length >= CLINIC_DAILY) return json({ error: "clinic_daily", limit: CLINIC_DAILY }, 429);
  const open = outs.filter((c) => c.state !== "secure");
  if (open.length >= ACTIVE_MAX) return json({ error: "clinic_active", limit: ACTIVE_MAX, open: open.map((c) => c.name) }, 429);

  // Every question on the topic where marks were lost, most marks first.
  const qs = (await env.DB.prepare(
    `SELECT r.id, r.question, r.section, r.marks_scored, r.marks_max, r.prompt, r.answer, r.correct, r.mistake, r.fix, r.why, p.label, p.unit
       FROM question_results r JOIN papers p ON p.id = r.paper_id
      WHERE p.student_id = ? AND p.subject = ? AND (r.topic = ? OR r.also_topics LIKE ?)
        AND r.marks_max IS NOT NULL AND r.marks_scored IS NOT NULL AND r.marks_max > r.marks_scored
      ORDER BY (r.marks_max - r.marks_scored) DESC, r.position LIMIT 14`).bind(s.id, subject, topic, `%"${topic}"%`).all()).results;
  if (!qs.length) return json({ error: "no_mistakes" }, 404);
  const units = {}; qs.forEach((q) => { if (q.unit) units[q.unit] = (units[q.unit] || 0) + lostOf(q); });
  const unit = Object.keys(units).sort((a, b) => units[b] - units[a])[0] || null;
  const st = styleFor({ unit, label: qs[0].label, subject }, s), ids = qs.map((q) => q.id), m = models(env);
  const tags = (q) => { try { return JSON.parse(q.why || "[]") || []; } catch { return []; } };
  const whyOf = (q) => tags(q).join(", ");
  // A blank answer says nothing about which idea is wrong: it is marked as such, so no misunderstanding is built on it.
  const answerOf = (q) => tags(q).includes("blank") || !String(q.answer || "").trim() ? "(left blank or not attempted: this shows only that they could not start)" : q.answer;
  const qsText = qs.map((q) => `[${q.id}] ${q.label} · Question ${q.question} (${q.marks_scored} out of ${q.marks_max} marks)\nQuestion: ${q.prompt || "(not recorded)"}\n` +
    `Their answer: ${answerOf(q)}\nCorrect answer / mark scheme: ${q.correct || "(not recorded)"}\nWhat went wrong: ${q.mistake || "(none)"}\nAdvice: ${q.fix || "(none)"}` +
    (whyOf(q) ? `\nKind of mistake: ${whyOf(q)}` : "")).join("\n\n");

  let micros = 0, lesson = null, prev = null, err = "";
  const why = [];
  for (let i = 0; i < TRIES && !lesson; i++) {
    try {
      const res = await claude(env, { model: m.tutor, ...LESSON_OPTS, system: lessonSystem(subject, unit, name, st, topic), messages: [{ role: "user", content: askText(qsText, prev) }],
        tools: [LESSON_TOOL], tool_choice: { type: "auto" } });
      micros += cost(m.tutor, res.usage);
      const L = ((res.content || []).find((c) => c.type === "tool_use") || {}).input;
      const bad = checkLesson(L, ids, subject, unit);
      // a lesson with a fixable fault is revised like one the examiner sent back; one with parts missing is rewritten
      if (bad) { why.push("check: " + bad); prev = L && Array.isArray(L.items) && L.items.length ? { lesson: L, problems: ["Fix this: " + bad + "."] } : { check: bad }; continue; }
      const rv = await reviewLesson(env, subject, unit, st, qsText, L, m.tutor, prev && prev.problems, topic);
      micros += rv.micros;
      if (!rv.ok) { why.push("review: " + clip(rv.problems[0] || "", 160)); console.log("clinic lesson rejected in review", JSON.stringify(rv.problems)); prev = { lesson: L, problems: rv.problems.length ? rv.problems : ["The reviewer did not accept it."] }; continue; }
      lesson = cleanLesson(L, ids, unit);
    } catch (e) {
      err = e.message; why.push("error: " + clip(e.message, 60)); console.error("clinic lesson failed", e.message);
      if (!/\b(429|500|502|503|529)\b|overloaded/i.test(e.message) || i === TRIES - 1) break;   // a busy API: wait a moment and try again
      await new Promise((r) => setTimeout(r, 2000)); err = "";
    }
  }
  if (micros) await addUsage(env, s.id, micros, now);
  if (!lesson) {
    console.log("clinic lesson not made", JSON.stringify({ subject, topic, why }));
    try { await env.DB.prepare("INSERT INTO practice_failures (student_id, source_ref, style, reasons, cost_micros) VALUES (?, ?, ?, ?, ?)").bind(s.id, `clinic:${subject}:${topic}`, "clinic", JSON.stringify(why).slice(0, 2000), micros).run(); }
    catch (e) { console.error("could not record the failed lesson", e.message); }
    return json({ error: err ? "tutor_unavailable" : "could_not_make" }, 502);
  }
  const id = newId(), sources = qs.map((q) => ({ id: q.id, lost: lostOf(q) }));
  await env.DB.prepare(`INSERT INTO clinics (id, student_id, subject, unit, topic, topic_name, lesson, sources, cost_micros, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, s.id, subject, unit, topic, name, JSON.stringify(lesson), JSON.stringify(sources), micros, who.user.id).run();
  const row = await env.DB.prepare("SELECT * FROM clinics WHERE id = ?").bind(id).first();
  return json({ clinic: clinicOut(row, [], today) });
}

/* ---------- the next question ---------- */
async function next(env, who, request, now) {
  let body; try { body = await request.json(); } catch { return json({ error: "bad_json" }, 400); }
  const c = await env.DB.prepare("SELECT * FROM clinics WHERE id = ?").bind(clip(body && body.clinic, 40)).first();
  const s = c && who.byId[c.student_id];
  if (!s) return json({ error: "not_found" }, 404);
  if (!canWrite(s)) return json({ error: "read_only" }, 403);
  const today = dubaiNow(now).day, rows = await clinicRows(env, s.id, c.id), out = clinicOut(c, rows, today);
  if (out.pending) {
    const row = await env.DB.prepare("SELECT * FROM practice_questions WHERE id = ?").bind(out.pending).first();
    return json({ question: publicQ(row), reused: true });
  }
  if (out.state === "secure") return json({ error: "clinic_secure" }, 409);
  if (!out.next) return json({ error: "clinic_not_due", due: out.due }, 409);
  const it = out.lesson.items[out.next.item];
  // The question it is based on: this misunderstanding's questions, most marks lost first, taking turns.
  const lost = Object.fromEntries((out.sources || []).map((x) => [x.id, x.lost]));
  const refs = (it.refs || []).slice().sort((a, b) => (lost[b] || 0) - (lost[a] || 0));
  const done = rows.filter((r) => r.clinic_item === out.next.item).length;
  let src = null;
  for (let k = 0; k < refs.length && !src; k++) {
    const ref = refs[(done + k) % refs.length], m = /^[^:]+:([^#]+)#(.+)$/.exec(ref);
    if (m) src = await sourceFor(env, s, { paper: m[1], q: m[2] });
  }
  if (!src) return json({ error: "question_not_found" }, 404);
  const avoid = rows.filter((r) => r.clinic_item === out.next.item).map((r) => { try { return clip(JSON.parse(r.question).stem, 160).replace(/\s+/g, " "); } catch { return ""; } }).filter(Boolean).slice(-6);
  return makeQuestion(env, who, s, src, { id: c.id, item: out.next.item, phase: out.next.phase, level: out.next.level, title: it.title, pattern: it.pattern, idea: clip(it.idea, 1600), avoid }, now);
}

/* ---------- the tutor on one misunderstanding ---------- */
// ref: "<clinic id>#<item>". The lesson item and the questions it came from, for this child only.
export async function forTutor(env, studentId, ref) {
  const m = /^(cl_[a-f0-9]{16})#([0-2])$/.exec(String(ref || ""));
  if (!m) return null;
  const c = await env.DB.prepare("SELECT * FROM clinics WHERE id = ? AND student_id = ?").bind(m[1], studentId).first();
  if (!c) return null;
  let lesson = {}; try { lesson = JSON.parse(c.lesson) || {}; } catch { return null; }
  const it = (lesson.items || [])[+m[2]]; if (!it) return null;
  const ids = (it.refs || []).slice(0, 6);
  const qs = ids.length ? (await env.DB.prepare(`SELECT r.id, r.question, r.marks_scored, r.marks_max, r.prompt, r.answer, r.correct, p.label FROM question_results r JOIN papers p ON p.id = r.paper_id
      WHERE p.student_id = ? AND r.id IN (${ids.map(() => "?").join(",")})`).bind(studentId, ...ids).all()).results : [];
  return { ref: `${m[1]}#${m[2]}`, subject: c.subject, unit: c.unit, topic: c.topic, name: c.topic_name || c.topic, item: it, qs };
}
export function tutorSystem(ctx) {
  const c = ctx.clin, it = c.item, st = ctx.student;
  return `You are the Study Companion tutor: an AI tutor, not a person. You are helping ${st.display_name}, a ${st.year_group || "secondary school"} student (${st.curriculum || "British curriculum"}), clear up one misunderstanding on ${c.name} in ${c.subject} that has been costing them marks. They have just read a short lesson on it (below).

How you teach
- Answer what they ask, building on the lesson rather than repeating it. When it helps, check the idea with one short question of your own.
- If they are still confused, explain it a different way: an everyday example, a picture in words, or the steps on a simpler case.
- When they try something, say what is right first, then what is missing, as an examiner would see it.
- Keep to this idea and topic unless they ask about something else.

${STYLE}

${standards(st)}

${BOUNDS}

The lesson they read
The misunderstanding: ${it.title}
What their answers showed: ${it.pattern}
The right idea: ${it.idea}
Worked example: ${it.example && it.example.question}
Its solution: ${it.example && it.example.solution}
Rule to remember: ${it.rule}

The questions it came from
${c.qs.map((q) => `${q.label} · Question ${q.question} (${q.marks_scored} out of ${q.marks_max} marks)\nQuestion: ${q.prompt || "(not recorded)"}\nTheir answer: ${q.answer || "(not recorded)"}\nCorrect answer / mark scheme: ${q.correct || "(not recorded)"}`).join("\n\n") || "(none recorded)"}${c.unit && specText(c.unit, c.topic) ? `

Pearson's specification
Keep to the specification's own terms, definitions, symbols and equation forms in everything you say; never a term from another syllabus.
${specText(c.unit, c.topic)}
${CONVENTIONS[c.subject] || ""}` : ""}`;
}
