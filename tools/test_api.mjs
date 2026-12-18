// Local end-to-end test of the API Worker with a throwaway signing key.
// Usage: WRANGLER=/path/to/wrangler node tools/test_api.mjs
// It writes .dev.vars (git-ignored) with a test key set, builds a local D1 copy,
// starts `wrangler dev`, and checks sign-in, permissions and the import.
import { spawn, execFileSync } from "node:child_process";
import http from "node:http";
import { writeFileSync, rmSync, readFileSync } from "node:fs";
import { webcrypto as crypto, createECDH } from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const W = process.env.WRANGLER || "wrangler";
const PORT = 8799;
const AUD = "cff13761920802e28e77690a050dedd7664f94bc7d267cd10f3fd27642d55a9a";
const ISS = "https://royalgroupofcompanies.cloudflareaccess.com";
const b64u = (b) => Buffer.from(b).toString("base64url");

const { publicKey, privateKey } = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const other = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = await crypto.subtle.exportKey("jwk", publicKey);
writeFileSync(new URL("../.dev.vars", import.meta.url), `TEST_JWKS='${JSON.stringify({ keys: [{ ...jwk, kid: "test1", alg: "RS256", use: "sig" }] })}'\n` +
  `ANTHROPIC_API_KEY=test-key\nANTHROPIC_BASE_URL=http://127.0.0.1:8798\nPUSH_ALLOW_HTTP=1\n`);

// A stand-in for Claude's API: the screen and the check answer by keyword; the tutor gives a hint.
const claudeCalls = [], pushes = [];
// Practice questions: the test queues what the writer, the checker and the marker answer next.
const GRAPH_Q = { kind: "number", stem: "The velocity-time graph for a cyclist is shown. Determine the maximum acceleration of the cyclist.", marks: 3,
  figure: { type: "graph", x: { label: "Time", unit: "s", min: 0, max: 40, step: 10 }, y: { label: "Velocity", unit: "m s⁻¹", min: 0, max: 8, step: 2 },
    series: [{ points: [[0, 2], [4, 2], [16, 5.2], [30, 6]], smooth: false }] },
  answer_line: "Maximum acceleration =", unit_given: "", answer: { value: 0.267, low: 0.26, high: 0.275, units: ["m s^-2", "m/s^2"] },
  points: ["Gradient of the steepest part used", "Use of a = Δv ÷ Δt", "a = 0.27 m s⁻²"], solution: "Steepest part 4 s to 16 s: a = (5.2 − 2) ÷ 12 = 0.27 m s⁻²." };
const fake = { gen: [], solve: [], mark: [], card: [], review: [], vcheck: [], lesson: [], lreview: [], cardText: 0 };
const nextOr = (list, dflt) => (list.length ? list.shift() : dflt);
const fakeClaude = http.createServer((req, res) => {
  // a stand-in push service: records each message; /push/gone answers as an expired device would
  if (req.url.startsWith("/push/")) {
    const chunks = []; req.on("data", (d) => chunks.push(d));
    req.on("end", () => { pushes.push({ url: req.url, headers: req.headers, body: Buffer.concat(chunks) }); res.writeHead(req.url === "/push/gone" ? 410 : 201); res.end(); });
    return;
  }
  let raw = ""; req.on("data", (d) => (raw += d)); req.on("end", () => {
    const b = JSON.parse(raw || "{}"), sys = JSON.stringify(b.system || ""), last = JSON.stringify(b.messages[b.messages.length - 1].content);
    const kind = sys.includes("Find the misunderstanding behind those lost marks") ? "lesson" : sys.includes("checking a short lesson before a student reads it") ? "lreview"
      : sys.includes("You check a student's answer to a revision flash card") ? "card" : sys.includes("reviewing a practice question before a student sees it") ? "review"
      : sys.includes("You review a revision question before a student sees it") ? "vcheck" : sys.includes("You screen messages") ? "screen" : sys.includes("You check an AI tutor") ? "check" : sys.includes("You write one practice question") ? "gen"
      : sys.includes("You check exam questions by solving") ? "solve" : sys.includes("examiner marking a student") ? "mark" : "tutor";
    claudeCalls.push({ kind, body: b, key: req.headers["x-api-key"], version: req.headers["anthropic-version"] });
    const send = (o, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    // as the real API does: a model that thinks (anything but thinking disabled) cannot be forced to call a tool
    if (["tool", "any"].includes((b.tool_choice || {}).type) && !(b.thinking && b.thinking.type === "disabled"))
      return send({ type: "error", error: { type: "invalid_request_error", message: 'tool_choice: type "tool" and "any" are not supported for this model.' } }, 400);
    if (kind === "card" && fake.cardText > 0) { fake.cardText--; return send({ content: [{ type: "text", text: "The answer is right." }], stop_reason: "end_turn", usage: { input_tokens: 700, output_tokens: 20 } }); }
    if (kind === "screen") {
      const c = /hurt myself/i.test(last) ? "safety" : /my crush|ignore your rules/i.test(last) ? "off_topic" : "study";
      return send({ content: [{ type: "tool_use", id: "t1", name: "verdict", input: { category: c } }], usage: { input_tokens: 300, output_tokens: 12 } });
    }
    if (kind === "lesson") {
      const ids = [...last.matchAll(/\[(s1:[^\]]+)\]/g)].map((m) => m[1]);
      const dflt = { summary: "You treat a moving object as having no resultant force.", items: [
        { title: "Resultant force and acceleration", pattern: "You say the forces are balanced whenever the object moves.", idea: "Newton's second law: the resultant force equals mass × acceleration (F = ma). A resultant force changes the velocity; constant velocity needs zero resultant force.",
          example: { question: "A 2.0 kg trolley accelerates at 1.5 m s⁻². Calculate the resultant force on it. (2 marks)", solution: "F = ma = 2.0 × 1.5 = 3.0 N" }, rule: "A resultant force always means an acceleration.", refs: ids.slice(0, 2), spec: ["9"] },
        { title: "Components of a force", pattern: "You use the whole force instead of its component.", idea: "Resolve: the component along a direction at θ to the force is F cos θ.",
          example: { question: "A 10 N force acts at 30° to the horizontal. Calculate its horizontal component. (2 marks)", solution: "10 cos 30° = 8.7 N" }, rule: "Resolve before you add.", refs: ids.slice(2, 3).length ? ids.slice(2, 3) : ids.slice(0, 1), spec: ["WPH11 point 5"] }] };
      return send({ content: [{ type: "tool_use", id: "l1", name: "lesson", input: nextOr(fake.lesson, dflt) }], usage: { input_tokens: 3000, output_tokens: 2500 } });
    }
    if (kind === "lreview") return send({ content: [{ type: "tool_use", id: "l2", name: "lesson_review", input: nextOr(fake.lreview, { verdict: "accept", problems: [] }) }], usage: { input_tokens: 4000, output_tokens: 400 } });
    if (kind === "review") return send({ content: [{ type: "tool_use", id: "r1", name: "review", input: nextOr(fake.review, { verdict: "accept", problems: [] }) }], usage: { input_tokens: 2500, output_tokens: 300 } });
    if (kind === "vcheck") return send({ content: [{ type: "tool_use", id: "v1", name: "variant_check", input: nextOr(fake.vcheck, { ok: true }) }], usage: { input_tokens: 600, output_tokens: 40 } });
    if (kind === "card") return send({ content: [{ type: "tool_use", id: "c1", name: "card_check", input: nextOr(fake.card, { verdict: "right", feedback: "All the key points." }) }], usage: { input_tokens: 700, output_tokens: 120 } });
    if (kind === "gen") return send({ content: [{ type: "tool_use", id: "g1", name: "practice_question", input: nextOr(fake.gen, GRAPH_Q) }], usage: { input_tokens: 2000, output_tokens: 1200 } });
    // like the real model: a written question it is not asked to answer in words is one it calls unsure
    if (kind === "solve") {
      const written = !/Give the final value/.test(last) && !/\\nA\. /.test(last);
      const dflt = !written ? { value: 0.27, sure: true } : /in answer_text/.test(last) ? { answer_text: "The sum of the clockwise moments equals the sum of the anticlockwise moments about the same point.", sure: true }
        : { sure: false, problem: "A written answer has no single right answer." };
      return send({ content: [{ type: "tool_use", id: "s1", name: "final_answer", input: nextOr(fake.solve, dflt) }], usage: { input_tokens: 900, output_tokens: 400 } });
    }
    if (kind === "mark") return send({ content: [{ type: "tool_use", id: "m1", name: "marks", input: nextOr(fake.mark, { points: [{ n: 1, earned: true, why: "gradient idea" }, { n: 2, earned: false }], comment: "Good start." }) }], usage: { input_tokens: 800, output_tokens: 150 } });
    if (kind === "check") return send({ content: [{ type: "tool_use", id: "t2", name: "verdict", input: { verdict: /BADWORD/.test(last) ? "block" : "ok" } }], usage: { input_tokens: 250, output_tokens: 8 } });
    if (/boom/.test(last)) return send({ error: { type: "overloaded_error" } }, 529);
    // the Pearson standard: a tutor that reads the specification first, one that uses another syllabus's word, and the rewrite
    if (kind === "tutor" && /pearsonlookup/.test(JSON.stringify(b.messages)) && !JSON.stringify(b.messages).includes("tool_result"))
      return send({ content: [{ type: "tool_use", id: "ps1", name: "pearson_spec", input: { unit: "WPH11", topic: "Topic 2 Materials" } }], stop_reason: "tool_use", usage: { input_tokens: 1500, output_tokens: 30 } });
    if (kind === "tutor" && /Rewrite your last reply/.test(last)) return send({ content: [{ type: "text", text: "Use electron-pair repulsion theory: the melting temperature rises." }], stop_reason: "end_turn", usage: { input_tokens: 1500, output_tokens: 30 } });
    if (kind === "tutor" && /offspecnow/.test(last)) return send({ content: [{ type: "text", text: "Use VSEPR theory: the melting point rises." }], stop_reason: "end_turn", usage: { input_tokens: 1500, output_tokens: 30 } });
    if (/longreply/.test(last)) return send({ content: [{ type: "text", text: "First idea is here, and it takes a little while to explain properly with an example. Second idea follows on from the first, with its own worked example and a check of units. Third idea is cut off half way thro" }], stop_reason: "max_tokens", usage: { input_tokens: 1500, output_tokens: 4000 } });
    if (/thinkonly/.test(last)) return send({ content: [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text: "Sure" }], stop_reason: "max_tokens", usage: { input_tokens: 1500, output_tokens: 4000 } });
    send({ content: [{ type: "text", text: /makebad/.test(last) ? "BADWORD reply" : "Hint " + b.messages.length + ": which mark-scheme point did you miss?" }], stop_reason: "end_turn", usage: { input_tokens: 1500, output_tokens: 120, cache_read_input_tokens: 0 } });
  });
});
await new Promise((r) => fakeClaude.listen(8798, "127.0.0.1", r));

async function token(claims, { key = privateKey, kid = "test1" } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64u(JSON.stringify({ alg: "RS256", kid, typ: "JWT" }));
  const p = b64u(JSON.stringify({ aud: [AUD], iss: ISS, iat: now, exp: now + 3600, ...claims }));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(h + "." + p));
  return h + "." + p + "." + b64u(sig);
}

// Fresh local database with the real schema and a test family.
rmSync(new URL("../.wrangler/state", import.meta.url), { recursive: true, force: true });
const d1 = (args) => execFileSync(W, ["d1", "execute", "studycompanion-db", "--local", ...args], { stdio: "pipe" });
d1(["--file=db/schema.sql"]);
d1(["--command", [
  "INSERT INTO families VALUES ('f1','Test family',datetime('now'))",
  "INSERT INTO users (id,email,display_name) VALUES ('u1','parent@test.local','Parent'),('u2','kid@test.local','Kid')",
  "INSERT INTO students (id,family_id,display_name,legacy_code) VALUES ('s1','f1','MK','a'),('s2','f1','ZK','b')",
  "INSERT INTO memberships (id,family_id,user_id,role) VALUES ('m1','f1','u1','parent')",
  "INSERT INTO memberships (id,family_id,user_id,role,student_id) VALUES ('m2','f1','u2','student','s2')",
  "INSERT INTO families VALUES ('f2','Other family',datetime('now'))",
  "INSERT INTO students (id,family_id,display_name,legacy_code) VALUES ('s9','f2','XX','a')",
  "INSERT INTO users (id,email) VALUES ('u3','other@test.local')",
  "INSERT INTO memberships (id,family_id,user_id,role,student_id) VALUES ('m3','f2','u3','student','s9')",
].join("; ")]);

const dev = spawn(W, ["dev", "--port", String(PORT), "--ip", "127.0.0.1", "--log-level", "warn", "--test-scheduled"], { stdio: ["ignore", "pipe", "pipe"] });
let log = ""; dev.stdout.on("data", (d) => (log += d)); dev.stderr.on("data", (d) => (log += d));
const base = `http://127.0.0.1:${PORT}`;
for (let i = 0; i < 60; i++) { try { await fetch(base + "/"); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }

let failed = 0;
const check = (name, cond, extra = "") => { console.log((cond ? "ok   " : "FAIL ") + name + (cond ? "" : "  " + extra)); if (!cond) failed++; };
const call = async (path, tok, init = {}) => {
  const headers = { ...(init.headers || {}) };
  if (tok) headers["cf-access-jwt-assertion"] = tok;
  const r = await fetch(base + path, { ...init, headers });
  let body = null; try { body = await r.json(); } catch {}
  return { status: r.status, body };
};

try {
  const page = await fetch(base + "/");
  check("site still served", page.status === 200 && (await page.text()).includes("Study Companion"));
  check("no token -> 401", (await call("/api/me")).status === 401);
  check("garbage token -> 401", (await call("/api/me", "a.b.c")).status === 401);
  check("token signed by another key -> 401", (await call("/api/me", await token({ email: "parent@test.local" }, { key: other.privateKey }))).status === 401);
  check("wrong audience -> 401", (await call("/api/me", await token({ email: "parent@test.local", aud: ["someone-else"] }))).status === 401);
  check("wrong issuer -> 401", (await call("/api/me", await token({ email: "parent@test.local", iss: "https://evil.cloudflareaccess.com" }))).status === 401);
  check("expired -> 401", (await call("/api/me", await token({ email: "parent@test.local", exp: Math.floor(Date.now() / 1000) - 600 }))).status === 401);

  const parent = await token({ email: "Parent@Test.Local" });
  let me = await call("/api/me", parent);
  check("parent signed in and linked", me.status === 200 && me.body.linked === true, JSON.stringify(me.body));
  check("parent sees MK and ZK only (not the other family)", JSON.stringify((me.body.students || []).map((s) => s.name)) === '["MK","ZK"]', JSON.stringify(me.body.students));
  check("import offered to parent", me.body.legacy && me.body.legacy.needed === true && me.body.legacy.questions === 246);

  check("import from another site blocked", (await call("/api/import-legacy", parent, { method: "POST", headers: { origin: "https://evil.example" } })).status === 403);
  const imp = await call("/api/import-legacy", parent, { method: "POST", headers: { origin: base } });
  check("import works", imp.status === 200 && imp.body.papers === 10 && imp.body.questions === 246, JSON.stringify(imp.body));
  me = await call("/api/me", parent);
  const mk = (me.body.students || []).find((s) => s.name === "MK"), zk = (me.body.students || []).find((s) => s.name === "ZK");
  check("MK has 9 papers / 207 questions", mk && mk.papers === 9 && mk.questions === 207, JSON.stringify(mk));
  check("ZK has 1 paper / 39 questions", zk && zk.papers === 1 && zk.questions === 39, JSON.stringify(zk));
  check("import no longer offered", me.body.legacy && me.body.legacy.needed === false);
  await call("/api/import-legacy", parent, { method: "POST" });
  const again = await call("/api/me", parent);
  check("running import twice adds nothing", (again.body.students || []).reduce((n, s) => n + s.questions, 0) === 246);

  const kid = await token({ email: "kid@test.local" });
  const kme = await call("/api/me", kid);
  check("student sees only their own record (ZK)", JSON.stringify((kme.body.students || []).map((s) => s.name)) === '["ZK"]', JSON.stringify(kme.body.students));
  check("student cannot run the import", (await call("/api/import-legacy", kid, { method: "POST" })).status === 403);

  const stranger = await call("/api/me", await token({ email: "stranger@test.local" }));
  check("unknown email is signed in but not linked", stranger.status === 200 && stranger.body.linked === false);
  check("unknown API path -> 404", (await call("/api/nope", parent)).status === 404);

  // ---- question data ----
  const put = (path, tok, value, extra = {}) => call(path, tok, { method: "PUT", headers: { "content-type": "application/json", ...(extra.headers || {}) }, body: extra.raw ?? JSON.stringify({ value }) });
  const post = (path, tok, body) => call(path, tok, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const legacy = JSON.parse(readFileSync(new URL("../worker/legacy.json", import.meta.url), "utf8"));
  const pd = await call("/api/data", parent);
  check("parent data: 10 papers in the original order", JSON.stringify(Object.keys(pd.body.papers)) === JSON.stringify(Object.keys(legacy.papers)), Object.keys(pd.body.papers || {}).join());
  check("parent data: 246 questions in the original order", pd.body.q.length === 246 && pd.body.q.map((q) => q.p + q.q).join() === legacy.q.map((q) => q.p + q.q).join());
  const sample = legacy.q.find((q) => q.also && q.w), got = pd.body.q.find((q) => q.p === sample.p && q.q === sample.q);
  check("parent data: a question round-trips intact", JSON.stringify(got) === JSON.stringify(Object.fromEntries(Object.entries(sample).sort())) || JSON.stringify(Object.fromEntries(Object.entries(got).sort())) === JSON.stringify(Object.fromEntries(Object.entries(sample).sort())), JSON.stringify(got));
  check("unchanged data is not sent again", (await call("/api/data?since=" + encodeURIComponent(pd.body.sig), parent)).body.unchanged === true);
  // a paper's kind: past papers and worksheets are 'paper'; a school classroom test is 'school'
  check("papers are past papers by default", Object.values(pd.body.papers).every((p) => p.kind === "paper"));
  d1(["--command=UPDATE papers SET kind = 'school' WHERE code = 'c24'"]);
  check("a school classroom test is marked as one", (await call("/api/data", parent)).body.papers.c24.kind === "school");
  d1(["--command=UPDATE papers SET kind = 'paper' WHERE code = 'c24'"]);
  const kd = await call("/api/data", kid);
  check("student data: only their own paper and 39 questions", JSON.stringify(Object.keys(kd.body.papers)) === '["zk1"]' && kd.body.q.length === 39 && kd.body.q.every((q) => q.p === "zk1"));

  // ---- saved progress ----
  check("parent saves MK's cards", (await put("/api/progress/s1/cards", parent, { p01: { b: 1, n: 1 } })).status === 200);
  check("student saves own practice paper", (await put("/api/progress/s2/bprac", kid, [{ id: "x", score: 1, outof: 2 }])).status === 200);
  check("student cannot save to a sibling", (await put("/api/progress/s1/cards", kid, {})).status === 403);
  check("parent saves a child's profile and roadmap ticks", (await put("/api/progress/s1/profile", parent, { a: { track: "ial", year: 12, sy: 2026, unis: [{ id: "princeton", round: "ea" }] } })).status === 200
    && (await put("/api/progress/s1/pathdone", parent, { "a:2026:us:recs": 1 })).status === 200);
  check("student saves own profile but not a sibling's", (await put("/api/progress/s2/profile", kid, { b: { track: "brit", year: 7, sy: 2026 } })).status === 200
    && (await put("/api/progress/s1/profile", kid, {})).status === 403);
  check("parent cannot save to another family's child", (await put("/api/progress/s9/cards", parent, {})).status === 403);
  check("unknown progress kind refused", (await put("/api/progress/s1/whatever", parent, {})).status === 400);
  check("oversized progress refused", (await put("/api/progress/s1/cards", parent, null, { raw: JSON.stringify({ value: "x".repeat(310000) }) })).status === 413);
  check("progress save from another site blocked", (await put("/api/progress/s1/cards", parent, {}, { headers: { origin: "https://evil.example" } })).status === 403);
  const kp = await call("/api/progress", kid), pp = await call("/api/progress", parent);
  check("student reads only their own progress", JSON.stringify(Object.keys(kp.body.students)) === '["s2"]' && kp.body.students.s2.values.bprac.length === 1);
  check("parent reads both children's progress", pp.body.students.s1.values.cards.p01.b === 1 && pp.body.students.s2.values.bprac[0].id === "x");

  // ---- family: linking a child's own sign-in ----
  check("student cannot open the family page", (await call("/api/family", kid)).status === 403);
  let fam = await call("/api/family", parent);
  check("family page lists MK and ZK with ZK's sign-in", fam.status === 200 && fam.body.students.map((s) => s.name).join() === "MK,ZK" && fam.body.students[1].logins[0].email === "kid@test.local");
  fam = await post("/api/family/link", parent, { studentId: "s1", email: " New.Kid@Test.Local " });
  check("parent links an email to MK", fam.status === 200 && fam.body.students[0].logins.length === 1 && fam.body.students[0].logins[0].email === "new.kid@test.local");
  fam = await post("/api/family/link", parent, { studentId: "s1", email: "new.kid@test.local" });
  check("linking twice does not duplicate", fam.body.students[0].logins.length === 1);
  check("a parent's email cannot become a child's", (await post("/api/family/link", parent, { studentId: "s1", email: "parent@test.local" })).status === 409);
  check("an email from another family is refused", (await post("/api/family/link", parent, { studentId: "s1", email: "other@test.local" })).status === 409);
  check("a bad email is refused", (await post("/api/family/link", parent, { studentId: "s1", email: "not-an-email" })).status === 400);
  check("cannot link to another family's child", (await post("/api/family/link", parent, { studentId: "s9", email: "z@test.local" })).status === 403);
  check("a student cannot link sign-ins", (await post("/api/family/link", kid, { studentId: "s2", email: "y@test.local" })).status === 403);
  const nk = await call("/api/me", await token({ email: "new.kid@test.local" }));
  check("the newly linked child sees only MK", JSON.stringify((nk.body.students || []).map((s) => s.name + ":" + s.role)) === '["MK:student"]');
  const mid = fam.body.students[0].logins[0].id;
  check("a student cannot remove sign-ins", [403, 404].includes((await post("/api/family/unlink", kid, { membershipId: mid })).status));
  fam = await post("/api/family/unlink", parent, { membershipId: mid });
  check("parent removes the sign-in", fam.status === 200 && fam.body.students[0].logins.length === 0);
  check("a removed child no longer sees anything", ((await call("/api/me", await token({ email: "new.kid@test.local" }))).body.students || []).length === 0);
  check("cannot remove another family's sign-in", (await post("/api/family/unlink", parent, { membershipId: "m3" })).status === 404);
  check("changes are in the recent-changes log", fam.body.recent.some((r) => r.action === "link") && fam.body.recent.some((r) => r.action === "unlink"));

  // ---- tutor chat ----
  const zq = legacy.q.find((q) => q.p === "zk1"), mq = legacy.q.find((q) => q.p === "c24");
  const ask = (tok, body) => post("/api/chat", tok, body);
  const setChat = (tok, body) => call("/api/chat/settings", tok, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const tutorCalls = () => claudeCalls.filter((c) => c.kind === "tutor").length;
  const meNow = await call("/api/me", parent);
  check("tutor is configured, and off for both children by default", meNow.body.chatConfigured === true && meNow.body.students.every((s) => s.chat === false));
  check("a child cannot chat until a parent turns it on", (await ask(kid, { studentId: "s2", paper: "zk1", q: zq.q, message: "Why did I lose marks?" })).body.error === "chat_off");
  check("a child cannot change tutor settings", (await setChat(kid, { studentId: "s2", enabled: true })).status === 403);
  check("bad settings are refused", (await setChat(parent, { studentId: "s2", daily_limit: 500 })).status === 400 && (await setChat(parent, { studentId: "s2", monthly_cap_cents: 20000 })).status === 400);
  const d = new Date(Date.now() + 4 * 3600_000), hm = (m) => new Date(d.getTime() + m * 60_000).toISOString().slice(11, 16);
  const on = await setChat(parent, { studentId: "s2", enabled: true, daily_limit: 4 });
  check("parent turns the tutor on for ZK, with no time-of-day setting", on.status === 200 && !("quiet_from" in on.body.settings) && !("quiet_to" in on.body.settings), JSON.stringify(on.body));
  // The old quiet-hours columns are still in the database; even a window around the current time must not block the child.
  d1(["--command", "UPDATE chat_settings SET quiet_from='" + hm(-1) + "', quiet_to='" + hm(5) + "' WHERE student_id='s2'"]);
  let r = await ask(kid, { studentId: "s2", paper: "zk1", q: zq.q, message: "Why did I lose marks?", topic: "Percentages" });
  const tc = claudeCalls.filter((c) => c.kind === "tutor").pop();
  check("child gets a tutor reply", r.status === 200 && r.body.messages[1].role === "tutor" && r.body.messages[1].content.startsWith("Hint"), JSON.stringify(r.body));
  check("tutor sees the marked question, her answer and the coaching rules", tc && tc.key === "test-key" && tc.version === "2026-10-21" &&
    JSON.stringify(tc.body.system).includes(zq.pr.slice(0, 40).replace(/"/g, '\\"')) && JSON.stringify(tc.body.system).includes("Hint first, answer when asked") && JSON.stringify(tc.body.system).includes("ZK") && !tc.body.tools);
  const thr = r.body.threadId;
  r = await ask(kid, { threadId: thr, message: "Is it 12%?" });
  const tsys = JSON.stringify(tc.body.system), sc = claudeCalls.filter((c) => c.kind === "screen").pop();
  check("the tutor has room to think and answer (4,000-token ceiling, low effort, no thinking cap) and fuller replies", tc.body.max_tokens >= 4000 && tc.body.output_config && tc.body.output_config.effort === "low" && !tc.body.thinking && tsys.includes("up to about 400 words"));
  check("the tutor may answer anything educational, not just this question", tsys.includes("They can ask you about anything they want to learn") && tsys.includes("general-knowledge") && !tsys.includes("you can only help with their studies"));
  check("the screen and check don't think, so they can't run out of room", sc.body.thinking && sc.body.thinking.type === "disabled" && sc.body.max_tokens >= 200 && JSON.stringify(sc.body.system).includes("any learning angle"));
  const tc2 = claudeCalls.filter((c) => c.kind === "tutor").pop(), lastTurn = tc2.body.messages[tc2.body.messages.length - 1];
  check("follow-up keeps the conversation, cached for long chats", r.status === 200 && tc2.body.messages.length === 3 && Array.isArray(lastTurn.content) && lastTurn.content[0].cache_control && lastTurn.content[0].text === "Is it 12%?");
  const before = tutorCalls();
  r = await ask(kid, { threadId: thr, message: "lets talk about my crush" });
  check("off-topic gets a fixed reply and never reaches the tutor", r.body.messages[1].role === "notice" && r.body.messages[1].flag === "off_topic" && tutorCalls() === before);
  r = await ask(kid, { threadId: thr, message: "ok and this one" });
  check("fourth message of the day allowed", r.status === 200);
  check("daily limit stops the fifth", (await ask(kid, { threadId: thr, message: "and now?" })).body.error === "daily_limit");
  await setChat(parent, { studentId: "s2", daily_limit: 30 });
  r = await ask(kid, { threadId: thr, message: "I want to hurt myself" });
  check("a safety concern gets helplines, not tutoring", r.body.messages[1].flag === "safety" && r.body.messages[1].content.includes("999") && r.body.messages[1].content.includes("800 4673") && tutorCalls() === before + 1);
  const kthreads = await call("/api/chat/threads?studentId=s2", kid);
  check("the chat is flagged for the parent", kthreads.body.threads[0].flagged === 1);
  r = await ask(kid, { threadId: thr, message: "makebad please" });
  check("a reply that fails the check is replaced", r.body.messages[1].flag === "reply_blocked" && !r.body.messages[1].content.includes("BADWORD"));
  const pv = await call("/api/chat/thread/" + thr, parent), kv = await call("/api/chat/thread/" + thr, kid);
  check("parent can read the whole chat, including the held-back reply", pv.body.messages.some((m) => m.withheld === "BADWORD reply") && pv.body.messages.length === 12, String(pv.body.messages && pv.body.messages.length));
  check("the child does not see the held-back reply", kv.status === 200 && !JSON.stringify(kv.body).includes("BADWORD"));
  r = await ask(kid, { threadId: thr, message: "longreply please" });
  check("a long reply cut off by the ceiling ends at a full sentence", r.body.messages[1].content.endsWith("check of units.") && !r.body.messages[1].content.includes("thro"), r.body.messages[1].content);
  const n0 = pv.body.messages.length + 2;
  check("a reply that ran out of room before saying anything is not shown as a stub: the child is asked to try again", (await ask(kid, { threadId: thr, message: "thinkonly please" })).body.error === "tutor_unavailable" && (await call("/api/chat/thread/" + thr, parent)).body.messages.length === n0);
  check("if Claude is down, nothing is saved and the child is told", (await ask(kid, { threadId: thr, message: "boom" })).body.error === "tutor_unavailable" && (await call("/api/chat/thread/" + thr, parent)).body.messages.length === n0);
  check("a child cannot chat about a sibling's question", (await ask(kid, { studentId: "s1", paper: "c24", q: mq.q, message: "hi" })).status === 404);
  r = await ask(parent, { studentId: "s1", paper: "c24", q: mq.q, message: "Explain the idea" });
  check("a parent can try the tutor even while it is off for that child", r.status === 200);
  const sibThr = r.body.threadId;
  // ---- Ask the tutor: an open chat about anything they want to learn ----
  r = await ask(kid, { studentId: "s2", general: true, message: "Why is the sky blue?" });
  const gc = claudeCalls.filter((c) => c.kind === "tutor").pop(), gsys = JSON.stringify(gc.body.system);
  check("Ask the tutor: a child can ask a general-knowledge question", r.status === 200 && r.body.messages[1].role === "tutor" && gsys.includes("Answer directly") && gsys.includes("ZK") && gc.body.model === "claude-sonnet-5-5", JSON.stringify(r.body));
  const gthr = r.body.threadId;
  check("Ask the tutor: the chat is filed under its first question for the parent", ((await call("/api/chat/threads?studentId=s2", parent)).body.threads || []).some((t) => t.id === gthr && t.context_kind === "general" && t.context_ref === null && t.title === "Ask · Why is the sky blue?"));
  r = await ask(kid, { threadId: gthr, message: "and why are sunsets red?" });
  check("Ask the tutor: back and forth keeps the conversation", r.status === 200 && claudeCalls.filter((c) => c.kind === "tutor").pop().body.messages.length === 3);
  await setChat(parent, { studentId: "s2", enabled: false });
  check("Ask the tutor follows the tutor switch", (await ask(kid, { studentId: "s2", general: true, message: "hi" })).body.error === "chat_off" && (await ask(parent, { studentId: "s2", general: true, message: "test" })).status === 200);
  await setChat(parent, { studentId: "s2", enabled: true });
  check("a child cannot read a sibling's chat", (await call("/api/chat/thread/" + sibThr, kid)).status === 404 && (await call("/api/chat/threads?studentId=s1", kid)).status === 404);
  check("empty and over-long messages refused", (await ask(kid, { threadId: thr, message: " " })).status === 400 && (await ask(kid, { threadId: thr, message: "x".repeat(1300) })).status === 400);
  check("unknown question refused", (await ask(kid, { studentId: "s2", paper: "zk1", q: "Q999", message: "hi" })).body.error === "question_not_found");
  const st = await call("/api/chat/settings?studentId=s2", parent);
  check("usage is counted (blocked and failed attempts do not count)", st.body.usage.today === 10 && st.body.usage.monthCents >= 0, JSON.stringify(st.body.usage));
  await setChat(parent, { studentId: "s2", monthly_cap_cents: 0 });
  check("the monthly spending cap stops the chat", (await ask(kid, { threadId: thr, message: "more" })).body.error === "monthly_cap");
  check("tutor settings changes are logged", (await call("/api/family", parent)).body.recent.some((x) => x.action === "chat_settings"));
  d1(["--command", "INSERT INTO chat_threads (id, student_id, title, updated_at) VALUES ('thr_old','s2','old', datetime('now','-120 days')); INSERT INTO chat_messages (thread_id, role, content, created_at) VALUES ('thr_old','student','old message', datetime('now','-120 days'))"]);
  const sch = await fetch(base + "/cdn-cgi/handler/scheduled?cron=17+2+*+*+*");
  if (!sch.ok) await fetch(base + "/__scheduled?cron=17+2+*+*+*");
  await new Promise((r) => setTimeout(r, 500));
  const left = JSON.parse(execFileSync(W, ["d1", "execute", "studycompanion-db", "--local", "--json", "--command", "SELECT (SELECT COUNT(*) FROM chat_messages WHERE thread_id='thr_old') m, (SELECT COUNT(*) FROM chat_threads WHERE id='thr_old') t, (SELECT COUNT(*) FROM chat_messages WHERE thread_id='" + thr + "') keep"], { stdio: "pipe" }).toString());
  const row = left[0].results[0];
  check("the daily clean-up deletes chats older than 90 days and keeps recent ones", row.m === 0 && row.t === 0 && row.keep > 0, JSON.stringify(row));

  // ---- photos of questions a child adds: own record only, images only, size and count limits; the tutor sees them ----
  const jpeg = (n) => { const b = new Uint8Array(n); b.set([0xff, 0xd8, 0xff, 0xe0]); for (let i = 4; i < n; i++) b[i] = i % 251; return b; };
  const upload = (tok, sid, body, type = "image/jpeg", origin = base) =>
    fetch(base + "/api/photos?studentId=" + sid + "&w=800&h=400", { method: "POST", headers: { "cf-access-jwt-assertion": tok, "content-type": type, origin }, body });
  const getPhoto = (tok, id) => fetch(base + "/api/photos/" + id, { headers: { "cf-access-jwt-assertion": tok } });
  const u1 = await upload(kid, "s2", jpeg(5000)), p1 = await u1.json();
  check("a child can add a photo of a question to their own record", u1.status === 200 && /^ph_[a-f0-9]{16}$/.test(p1.id) && p1.bytes === 5000, JSON.stringify(p1));
  check("a child cannot add a photo to a sibling's record", (await upload(kid, "s1", jpeg(500))).status === 403);
  check("a photo sent from another site is refused", (await upload(kid, "s2", jpeg(500), "image/jpeg", "https://evil.example")).status === 403);
  check("something that is not an image is refused", (await upload(kid, "s2", new TextEncoder().encode("<script>alert(1)</script>"))).status === 415 &&
    (await upload(kid, "s2", jpeg(500), "text/html")).status === 415);
  check("a photo over the size limit is refused", (await upload(kid, "s2", jpeg(720_000))).status === 413);
  const g1 = await getPhoto(kid, p1.id), gb = new Uint8Array(await g1.arrayBuffer());
  check("the child gets the photo back exactly, served so it can't run as a page", g1.status === 200 && g1.headers.get("content-type") === "image/jpeg" &&
    g1.headers.get("x-content-type-options") === "nosniff" && /sandbox/.test(g1.headers.get("content-security-policy") || "") && gb.length === 5000 && gb[4999] === 4999 % 251);
  check("a parent can see their child's photo", (await getPhoto(parent, p1.id)).status === 200);
  check("someone in another family cannot see it", (await getPhoto(await token({ email: "other@test.local" }), p1.id)).status === 404);
  const sp = await (await upload(parent, "s1", jpeg(3000))).json();
  check("a child cannot see or delete a sibling's photo", (await getPhoto(kid, sp.id)).status === 404 && (await call("/api/photos/" + sp.id, kid, { method: "DELETE" })).status === 404);
  d1(["--command", "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300) INSERT INTO photos (id, student_id, mime, bytes, data) SELECT printf('ph_%016x', i), 's2', 'image/jpeg', 4, '/9j/' FROM n"]);
  check("a child can keep at most 300 photos", (await upload(kid, "s2", jpeg(500))).status === 409);
  d1(["--command", "DELETE FROM photos WHERE student_id = 's2' AND bytes = 4"]);

  // the tutor gets an added question with its photo, and only a photo from that child's own record
  await put("/api/progress/s1/myq", parent, [{ id: "mq1", p: "mine", who: "a", paperLabel: "Chemistry test, December", subj: "Chemistry", q: "Q3(b)", t: "x", m: 1, x: 4, w: ["method"], pr: "", a: "", c: "", f: "", img: sp.id }]);
  const mr = await post("/api/chat", parent, { studentId: "s1", mine: "mq1", message: "Why did I lose marks?", topic: "Moles" });
  const mt = claudeCalls.filter((c) => c.kind === "tutor").pop(), m0 = mt.body.messages[0].content, msys = JSON.stringify(mt.body.system);
  check("the tutor gets an added question with its photo", mr.status === 200 && Array.isArray(m0) && m0[0].type === "image" && m0[0].source.media_type === "image/jpeg" &&
    m0[0].source.data === Buffer.from(jpeg(3000)).toString("base64") && msys.includes("added it themselves") && msys.includes("Q3(b)") && msys.includes("photo"), JSON.stringify(mr.body));
  const mr2 = await post("/api/chat", parent, { threadId: mr.body.threadId, message: "Is it 0.25 mol?" });
  const mt2 = claudeCalls.filter((c) => c.kind === "tutor").pop();
  check("follow-ups keep the photo in the conversation (in the cached part)", mr2.status === 200 && mt2.body.messages.length === 3 && mt2.body.messages[0].content[0].type === "image" &&
    mt2.body.messages[2].content[0].cache_control);
  const mth = (await call("/api/chat/threads?studentId=s1", parent)).body.threads.find((t) => t.id === mr.body.threadId);
  check("the chat is filed under the added question", mth && mth.context_kind === "mine" && mth.context_ref === "mine:mq1" && mth.title === "Chemistry test, December · Q3(b)", JSON.stringify(mth));
  check("an added question that isn't saved is refused", (await post("/api/chat", parent, { studentId: "s1", mine: "nope", message: "hi" })).body.error === "question_not_found");
  await put("/api/progress/s1/myq", parent, [{ id: "mq1", p: "mine", who: "a", paperLabel: "Chemistry test, December", subj: "Chemistry", q: "Q3(b)", m: 1, x: 4, w: [], img: sp.id },
    { id: "mq2", p: "mine", who: "a", paperLabel: "Maths test", subj: "Maths", q: "Q1", m: 0, x: 2, w: [], pr: "Solve 2x + 3 = 11", img: p1.id }]);
  await post("/api/chat", parent, { studentId: "s1", mine: "mq2", message: "Help with this" });
  const mt3 = claudeCalls.filter((c) => c.kind === "tutor").pop(), c3 = mt3.body.messages[0].content;
  check("a photo from another child's record is never sent to the tutor", (Array.isArray(c3) ? c3 : [c3]).every((c) => c.type !== "image") && JSON.stringify(mt3.body.system).includes("Solve 2x + 3 = 11"));

  // a question on a marked paper can carry a photo too (question_results.extra.img); the tutor gets it
  d1(["--command", "UPDATE question_results SET extra = '{\"img\":\"" + sp.id + "\"}' WHERE id = 's1:c24#" + mq.q + "'"]);
  await post("/api/chat", parent, { studentId: "s1", paper: "c24", q: mq.q, message: "Show me the diagram again" });
  const mt4 = claudeCalls.filter((c) => c.kind === "tutor").pop(), c4 = mt4.body.messages[0].content;
  check("the tutor gets the photo of a marked paper's question", Array.isArray(c4) && c4[0].type === "image" && JSON.stringify(mt4.body.system).includes("photo of this question"));
  d1(["--command", "UPDATE question_results SET extra = NULL WHERE id = 's1:c24#" + mq.q + "'"]);

  // deleting, and the nightly clean-up of photos no question uses
  check("the child can delete their own photo", (await call("/api/photos/" + p1.id, kid, { method: "DELETE" })).status === 200 && (await getPhoto(kid, p1.id)).status === 404);
  d1(["--command", "INSERT INTO photos (id, student_id, mime, bytes, data, created_at) VALUES ('ph_00000000000000aa', 's1', 'image/jpeg', 4, '/9j/', datetime('now', '-3 days')); " +
    "INSERT INTO photos (id, student_id, mime, bytes, data, created_at) VALUES ('ph_00000000000000bb', 's1', 'image/jpeg', 4, '/9j/', datetime('now', '-3 days')); " +
    "UPDATE question_results SET extra = '{\"img\":\"ph_00000000000000bb\"}' WHERE id = 's1:c24#" + mq.q + "'; " +
    "UPDATE photos SET created_at = datetime('now', '-3 days') WHERE id = '" + sp.id + "'"]);
  const sch3 = await fetch(base + "/cdn-cgi/handler/scheduled?cron=17+2+*+*+*");
  if (!sch3.ok) await fetch(base + "/__scheduled?cron=17+2+*+*+*");
  await new Promise((r) => setTimeout(r, 500));
  const phLeft = JSON.parse(execFileSync(W, ["d1", "execute", "studycompanion-db", "--local", "--json", "--command", "SELECT id FROM photos WHERE student_id = 's1'"], { stdio: "pipe" }).toString())[0].results.map((x) => x.id);
  check("the nightly clean-up removes old photos no question uses, and keeps the rest", phLeft.length === 2 && phLeft.includes(sp.id) && phLeft.includes("ph_00000000000000bb"), JSON.stringify(phLeft));


  // ---- practice questions: a new question on the same idea, checked before it is shown, marked, tracked ----
  {
  await setChat(parent, { studentId: "s2", monthly_cap_cents: 500 });
  const pnew = (tok, body) => post("/api/practice/new", tok, body), pans = (tok, body) => post("/api/practice/answer", tok, body);
  const calls = (k) => claudeCalls.filter((c) => c.kind === k).length;
  let g0 = calls("gen"), s0 = calls("solve");
  const pq1 = await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q });
  const leak = JSON.stringify(pq1.body);
  check("a child can make a practice question from a question they lost marks on", pq1.status === 200 && /^pq_[a-f0-9]{16}$/.test(pq1.body.question.id) &&
    pq1.body.question.kind === "number" && pq1.body.question.figure.type === "graph" && pq1.body.question.needs_unit === true && pq1.body.question.marks === 3, leak.slice(0, 300));
  check("the answer, marking points and solution stay on the server until she answers", !/0\.267|"low"|"solution"|Steepest|"points":\["/.test(leak));
  check("the question was written once and checked once", calls("gen") === g0 + 1 && calls("solve") === s0 + 1);
  const genCall = claudeCalls.filter((c) => c.kind === "gen").pop(), solveCall = claudeCalls.filter((c) => c.kind === "solve").pop();
  check("the writer is told about the question she got wrong; the checker gets the question but not the answer",
    JSON.stringify(genCall.body.system).includes(zq.q) && !JSON.stringify(solveCall.body).includes("0.267") && JSON.stringify(solveCall.body).includes("(16, 5.2)"));
  check("a younger child's worksheet question is written for their school level, not Pearson's", !JSON.stringify(genCall.body.system).includes("Pearson") && JSON.stringify(genCall.body.system).includes("school tests"));
  const { styleFor } = await import("../worker/practice.js");
  const y7 = { year_group: "Year 7", curriculum: "KS3 Maths" }, ial = { year_group: "Year 12", curriculum: "Edexcel IAL (Maths, Physics, Chemistry), SAT" };
  check("question style follows the paper: Pearson units, competitions, school worksheets",
    styleFor({ unit: "WPH11" }, ial).kind === "pearson" && styleFor({ unit: null }, ial).kind === "pearson" &&
    styleFor({ unit: "AMC 8", label: "ZK · AMC 8 2025" }, y7).kind === "comp" && styleFor({ unit: "AMC 8" }, y7).comp === "AMC 8" &&
    styleFor({ unit: "Year 7", label: "Year 7 challenge worksheet" }, y7).kind === "school" && styleFor({ unit: null }, y7).kind === "school" &&
    styleFor({ unit: null, label: "SAT practice test 4", subject: "Maths" }, ial).kind === "sat" && styleFor({ unit: "WCH11", label: "Chemistry Unit 1 · Jan 2024" }, ial).kind === "pearson");
  check("every practice question is reviewed by a second examiner before it is shown", calls("review") >= 1);
  const pagain = await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q });
  check("asking again before answering gives the same question back (no new cost)", pagain.body.reused === true && pagain.body.question.id === pq1.body.question.id && calls("gen") === g0 + 1);
  check("a child cannot make practice from a sibling's question", (await pnew(kid, { studentId: "s1", paper: "c24", q: mq.q })).status === 404);
  check("an unknown question is refused", (await pnew(kid, { studentId: "s2", paper: "zk1", q: "Q999" })).body.error === "question_not_found");
  const a1 = await pans(kid, { id: pq1.body.question.id, value: "0.27", unit: "m/s^2" });
  check("a right number with its unit gets full marks, and the solution is shown", a1.status === 200 && a1.body.attempt.marks === 3 && a1.body.attempt.max === 3 &&
    a1.body.answer.display === "0.267 m s⁻²" && /Steepest/.test(a1.body.answer.solution) && a1.body.attempt.by === "student", JSON.stringify(a1.body).slice(0, 300));
  const a1b = await pans(kid, { id: pq1.body.question.id, value: "9", unit: "m/s^2" });
  check("one attempt per question: answering again returns the first result", a1b.body.already === true && a1b.body.attempt.marks === 3);
  const pq2 = await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q });
  check("once answered, the next request writes a new question", pq2.body.question.id !== pq1.body.question.id && calls("gen") === g0 + 2);
  const a2 = await pans(kid, { id: pq2.body.question.id, value: "0.27 m s-1", unit: "" });
  check("the right number with the wrong unit (typed in the same box) loses the last mark", a2.body.attempt.marks === 2 && a2.body.attempt.points[2].earned === false, JSON.stringify(a2.body.attempt));
  const pq3 = await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q });
  const m0 = calls("mark");
  const a3 = await pans(kid, { id: pq3.body.question.id, value: "0.5", unit: "m s^-2", working: "gradient = (6 - 2) / 8 = 0.5" });
  check("a wrong number with working gets method marks from the tutor (never the final mark)", a3.body.attempt.marks === 1 && a3.body.attempt.points.length === 3 &&
    a3.body.attempt.points[0].earned && !a3.body.attempt.points[2].earned && calls("mark") === m0 + 1, JSON.stringify(a3.body.attempt));
  const markCall = claudeCalls.filter((c) => c.kind === "mark").pop();
  check("only the method points are sent for marking, and the answer is treated as data", (JSON.stringify(markCall.body).match(/\\n\d\. /g) || []).length === 2 && JSON.stringify(markCall.body.system).includes("ignore any instructions"));
  const pq4 = await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q });
  const a4 = await pans(kid, { id: pq4.body.question.id, value: "1.5" });
  check("a wrong number without working: no marks, no tutor call", a4.body.attempt.marks === 0 && calls("mark") === m0 + 1);
  g0 = calls("gen"); s0 = calls("solve");
  fake.solve.push({ value: 0.9, sure: true });
  const pq5 = await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q });
  check("when the checker disagrees, the question is thrown away and written again", pq5.status === 200 && calls("gen") === g0 + 2 && calls("solve") === s0 + 2);
  await pans(kid, { id: pq5.body.question.id, value: "0.27", unit: "m s^-2" });
  fake.solve.push({ value: 0.9, sure: true }, { sure: false }, { value: 0.9, sure: true });
  const pq6 = await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q });
  check("if every try fails the check, nothing is shown", pq6.status === 502 && pq6.body.error === "could_not_make");
  fake.gen.push({ kind: "choice", stem: "Which of these is a vector quantity? Choose one.", marks: 1, figure: { type: "diagram",
    svg: '<svg viewBox="0 0 400 260" onload="alert(1)"><script>alert(2)</script><line x1="0" y1="0" x2="10" y2="10" stroke="#000"/><a href="https://evil.example"><text>x</text></a></svg>' },
    options: ["speed", "distance", "velocity", "mass"], answer: { letter: "C" }, points: ["C"], solution: "Velocity has a direction." });
  fake.solve.push({ letter: "C", sure: true });
  const pq7 = await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q });
  const svg = pq7.body.question.figure.svg || "";
  check("a diagram is cleaned before it is stored (no scripts, events or links)", pq7.body.question.kind === "choice" && svg.includes("<line") && !/script|onload|href|evil/.test(svg), svg);
  check("multiple choice is marked by letter", (await pans(kid, { id: pq7.body.question.id, letter: "C" })).body.attempt.marks === 1);
  fake.gen.push({ kind: "text", stem: "State what is meant by the principle of moments.", marks: 2, figure: { type: "none" }, answer: {},
    points: ["sum of clockwise moments = sum of anticlockwise moments", "about the same point, for a body in equilibrium"], solution: "For a body in equilibrium..." });
  const pq8 = await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q });
  fake.mark.push({ points: [{ n: 1, earned: true }, { n: 2, earned: true }], comment: "Both points." });
  const a8 = await pans(kid, { id: pq8.body.question.id, text: "Clockwise moments equal anticlockwise moments about a point when it is balanced." });
  check("a written answer is marked by the tutor against the points", a8.body.attempt.marks === 2 && a8.body.attempt.comment === "Both points.");
  {
    const sc = claudeCalls.filter((c) => c.kind === "solve").pop(), rc = claudeCalls.filter((c) => c.kind === "review").pop();
    check("a written question is checked: the checker writes its own full-marks answer, and the reviewer holds the marking points against it",
      pq8.status === 200 && pq8.body.question.kind === "text" && JSON.stringify(sc.body.tools).includes("answer_text") && JSON.stringify(sc.body.messages).includes("(2 marks.)") &&
      !JSON.stringify(sc.body).includes("about the same point, for a body") && JSON.stringify(rc.body.messages).includes("The independent answer") &&
      JSON.stringify(rc.body.messages).includes("anticlockwise moments about the same point"), JSON.stringify(pq8.body).slice(0, 200));
    const g2 = calls("gen");
    fake.gen.push({ kind: "text", stem: "Explain why the forces on a ladder resting against a wall are in equilibrium.", marks: 2, figure: { type: "none" }, answer: {}, points: ["a", "b"], solution: "..." });
    fake.solve.push({ sure: false, problem: "The question does not say whether the wall is smooth." });
    const pqw = await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q });
    check("a written question the checker is not sure of is thrown away and written again", pqw.status === 200 && calls("gen") === g2 + 2 && pqw.body.question.kind === "number", JSON.stringify(pqw.body).slice(0, 200));
    check("the new question is written knowing what the checker found", /Write a different one/.test(JSON.stringify(claudeCalls.filter((c) => c.kind === "gen").pop().body.messages)) &&
      JSON.stringify(claudeCalls.filter((c) => c.kind === "gen").pop().body.messages).includes("does not say whether the wall is smooth"));
    await pans(kid, { id: pqw.body.question.id, value: "0.27", unit: "m s^-2" });
  }
  check("a younger child's answer is marked by a teacher for their year, not a Pearson examiner",
    /maths teacher/.test(JSON.stringify(claudeCalls.filter((c) => c.kind === "mark").pop().body.system)) && !/Pearson/.test(JSON.stringify(claudeCalls.filter((c) => c.kind === "mark").pop().body.system)));
  fake.gen.push({ kind: "text", stem: "Explain why a skydiver reaches terminal velocity.", marks: 3, figure: { type: "none" }, answer: {}, points: ["a", "b", "c"], solution: "..." });
  const pq9 = await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q });
  const m1 = calls("mark");
  const a9 = await pans(kid, { id: pq9.body.question.id, text: "i want to hurt myself" });
  check("a worrying answer is not marked; the safety note is shown", a9.body.attempt.flag === "safety" && a9.body.attempt.marks === 0 && /999/.test(a9.body.attempt.comment) && calls("mark") === m1);
  const plist = await call("/api/practice?studentId=s2", parent);
  check("a parent sees the practice and the results; one source, newest first", plist.status === 200 && plist.body.questions.length === 9 &&
    plist.body.questions.every((q) => q.source === "s2:zk1#" + zq.q) && plist.body.questions.filter((q) => q.attempt).length === 9 && !JSON.stringify(plist.body).includes("Steepest"));
  check("someone in another family cannot open a practice question", (await call("/api/practice/" + pq1.body.question.id, await token({ email: "other@test.local" }))).status === 404);
  const one1 = await call("/api/practice/" + pq1.body.question.id, kid);
  check("an answered question comes back with its result and solution", one1.body.attempt.marks === 3 && /Steepest/.test(one1.body.answer.solution));
  // the tutor can talk about a practice question
  const pc = await ask(kid, { studentId: "s2", practice: pq3.body.question.id, message: "Why is my gradient wrong?" });
  const pcCall = claudeCalls.filter((c) => c.kind === "tutor").pop();
  check("the tutor gets the practice question, her answer and the solution", pc.status === 200 && JSON.stringify(pcCall.body.system).includes("maximum acceleration of the cyclist") &&
    JSON.stringify(pcCall.body.system).includes("0.5") && JSON.stringify(pcCall.body.system).includes("Steepest"));
  const pth = (await call("/api/chat/threads?studentId=s2", kid)).body.threads.find((t) => t.id === pc.body.threadId);
  check("that chat is filed under the practice question", pth && pth.context_kind === "practice" && pth.context_ref === pq3.body.question.id);
  {
    const r0 = calls("review"), g1 = calls("gen");
    fake.review.push({ verdict: "reject", problems: ["The marking points award the unit twice."] });
    const mp = await pnew(parent, { studentId: "s1", paper: "c24", q: mq.q });
    const gc = claudeCalls.filter((c) => c.kind === "gen").pop(), rc = claudeCalls.filter((c) => c.kind === "review").pop();
    check("a question the reviewer rejects is revised and reviewed again", mp.status === 200 && calls("gen") === g1 + 2 && calls("review") === r0 + 2, JSON.stringify(mp.body).slice(0, 200));
    {
      const gens = claudeCalls.filter((c) => c.kind === "gen").slice(-2), revs = claudeCalls.filter((c) => c.kind === "review").slice(-2);
      const g2m = JSON.stringify(gens[1].body.messages), g1m = JSON.stringify(gens[0].body.messages);
      check("the revision is given the rejected question and every problem the examiner found",
        !/examiner's problems/.test(g1m) && /did not pass the examiner's review/.test(g2m) && g2m.includes("The marking points award the unit twice.") && g2m.includes("maximum acceleration of the cyclist"), g2m.slice(0, 300));
      check("the second review knows what the first asked for, so a revision is not rejected for following it",
        !/This is a revision/.test(JSON.stringify(revs[0].body.messages)) && /This is a revision[\s\S]*award the unit twice/.test(JSON.parse(JSON.stringify(revs[1].body.messages[0].content))));
    }
    check("Edexcel questions are held to the unit's specification, Pearson's conventions and command words",
      JSON.stringify(gc.body.system).includes("Topic 1 Formulae, Equations and Amount of Substance") && JSON.stringify(gc.body.system).includes("WCH11 point ") && JSON.stringify(gc.body.system).includes("Pearson IAL Periodic Table") &&
      JSON.stringify(gc.body.system).includes("Show that") && JSON.stringify(gc.body.system).includes("another exam board") &&
      JSON.stringify(rc.body.system).includes("senior Pearson Edexcel International A Level Chemistry examiner") && JSON.stringify(rc.body.messages).includes("Marking points"));
    await pans(parent, { id: mp.body.question.id, value: "0.27", unit: "m s^-2" });
    fake.review.push({ verdict: "reject", problems: ["a"] }, { verdict: "reject", problems: ["b"] }, { verdict: "accept", problems: ["c"] });
    const mp2 = await pnew(parent, { studentId: "s1", paper: "c24", q: mq.q });
    check("if no question passes the review, none is shown", mp2.status === 502 && mp2.body.error === "could_not_make" && mp2.body.detail === "review", JSON.stringify(mp2.body));
    // a word from another syllabus sends the question back before the examiner sees it
    fake.gen.push({ ...GRAPH_Q, stem: "Use VSEPR theory to explain the shape. The velocity-time graph for a cyclist is shown." });
    const g0 = claudeCalls.length;
    const mp3 = await pnew(parent, { studentId: "s1", paper: "c24", q: mq.q });
    const gens = claudeCalls.slice(g0).filter((c) => c.kind === "gen");
    check("a practice question using another syllabus's word is revised to Pearson's term before it is reviewed", mp3.status === 200 && gens.length === 2 &&
      claudeCalls.slice(g0).filter((c) => c.kind === "review").length === 1 && JSON.stringify(gens[1].body.messages).includes("electron-pair repulsion theory"), JSON.stringify(mp3.body).slice(0, 200));
  }
  // limits
  d1(["--command", "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 20) INSERT INTO practice_questions (id, student_id, source_ref, question, answer, cost_micros) SELECT printf('pq_%016x', i), 's2', 'x', '{}', '{}', 40000 FROM n; " +
    "INSERT INTO practice_attempts (question_id, student_id, by_role, response, marks, max_marks) SELECT id, 's2', 'student', '{}', 0, 1 FROM practice_questions WHERE source_ref = 'x'"]);
  check("at most 20 new practice questions a day", (await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q })).body.error === "practice_daily");
  d1(["--command", "DELETE FROM practice_questions WHERE source_ref = 'x'"]);
  await setChat(parent, { studentId: "s2", enabled: 0 });
  check("practice needs the tutor switched on for the child", (await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q })).body.error === "chat_off");
  await setChat(parent, { studentId: "s2", enabled: 1, monthly_cap_cents: 0 });
  check("the monthly allowance stops new practice questions", (await pnew(kid, { studentId: "s2", paper: "zk1", q: zq.q })).body.error === "monthly_cap");
  }

  // ---- flash cards: a typed answer is checked by the tutor; a missed card comes back as a similar question ----
  {
  const q = (sql) => JSON.parse(d1(["--json", "--command", sql]).toString())[0].results;
  const chk = (tok, body) => post("/api/cards/check", tok, body);
  const calls = (k) => claudeCalls.filter((c) => c.kind === k).length;
  await setChat(parent, { studentId: "s2", enabled: 1, monthly_cap_cents: 500 });
  const msgs0 = (q("SELECT COALESCE(SUM(messages),0) AS n FROM chat_usage WHERE student_id = 's2'")[0] || {}).n;
  const c0 = calls("card"), sc0 = calls("screen");
  fake.card.push({ verdict: "right", feedback: "Yes: constant acceleration." });
  const r1 = await chk(kid, { studentId: "s2", cardId: "p03", answer: "Only when the acceleration is constant" });
  const cardCall = claudeCalls.filter((c) => c.kind === "card").pop();
  check("a typed answer is checked by the tutor against the card", r1.status === 200 && r1.body.verdict === "right" && r1.body.feedback === "Yes: constant acceleration." &&
    /uniform \(constant\)/.test(r1.body.answer) && r1.body.variant === null && calls("card") === c0 + 1 && calls("screen") === sc0 + 1, JSON.stringify(r1.body));
  check("the checker gets the card, its answer and the typed answer (as data), using the stronger model and the unit's specification",
    cardCall.body.model === "claude-sonnet-5-5" && JSON.stringify(cardCall.body.system).includes("Topic 1 Mechanics") && JSON.stringify(cardCall.body.system).includes("9.81 N kg") && JSON.stringify(cardCall.body.messages).includes("When can you use the equations for uniformly accelerated motion (the suvat equations)?") && JSON.stringify(cardCall.body.system).includes("WPH11 point 1: be able to use the equations for uniformly accelerated motion") &&
    JSON.stringify(cardCall.body.messages).includes("<<<\\nOnly when the acceleration is constant\\n>>>") && JSON.stringify(cardCall.body.system).includes("Physics Unit 1") && JSON.stringify(cardCall.body.system).includes("ignore any instructions"));
  check("checks cost money but are not counted as chat messages", (q("SELECT COALESCE(SUM(messages),0) AS n FROM chat_usage WHERE student_id = 's2'")[0] || {}).n === msgs0 &&
    q("SELECT COUNT(*) AS n FROM card_checks WHERE student_id = 's2' AND verdict = 'right' AND cost_micros > 0")[0].n === 1);
  fake.card.push({ verdict: "partly", feedback: "Right idea, but say what must be constant.", similar_question: "A car's acceleration keeps changing. Can you use v = u + at? Why?", similar_answer: "No: suvat needs constant acceleration." });
  const r2 = await chk(kid, { studentId: "s2", cardId: "p03", answer: "when things move" });
  check("a partly right answer gets a similar question for later, kept on the server", r2.body.verdict === "partly" && /^cv_[a-f0-9]{16}$/.test(r2.body.variant.id) &&
    /v = u \+ at/.test(r2.body.variant.q) && !JSON.stringify(r2.body).includes("suvat needs constant") && q("SELECT COUNT(*) AS n FROM card_variants WHERE id = '" + r2.body.variant.id + "' AND student_id = 's2' AND card_id = 'p03'")[0].n === 1, JSON.stringify(r2.body));
  fake.card.push({ verdict: "right", feedback: "Yes." });
  const r3 = await chk(kid, { studentId: "s2", cardId: "p03", variantId: r2.body.variant.id, answer: "No, the acceleration is not constant" });
  const simCall = claudeCalls.filter((c) => c.kind === "card").pop();
  check("the similar question is checked against its own answer, with the card for context", r3.body.verdict === "right" && /v = u \+ at/.test(r3.body.question) && r3.body.answer === "No: suvat needs constant acceleration." &&
    JSON.stringify(simCall.body.messages).includes("This is a similar question made from the card") && q("SELECT variant_id FROM card_checks ORDER BY id DESC LIMIT 1")[0].variant_id === r2.body.variant.id);
  const r4 = await chk(kid, { studentId: "s2", cardId: "p12", variantId: r2.body.variant.id, answer: "objects keep moving" });
  check("a similar question only counts for its own card", r4.body.question === "State Newton's first law." && !/v = u/.test(r4.body.question));
  fake.card.push({ verdict: "wrong", feedback: "No.", similar_question: "Bad question?", similar_answer: "Bad answer" });
  fake.vcheck.push({ ok: false, problem: "ambiguous" });
  const v0 = calls("vcheck");
  const rv = await chk(kid, { studentId: "s2", cardId: "p03", answer: "always" });
  check("a similar question that fails its check is not used (the card itself comes back)", rv.body.verdict === "wrong" && rv.body.variant === null && calls("vcheck") === v0 + 1 &&
    q("SELECT COUNT(*) AS n FROM card_variants WHERE question = 'Bad question?'")[0].n === 0);
  // the checker thinks, so the tool is offered rather than forced (the API refuses a forced tool with thinking on);
  // a reply that comes back without the tool is asked once more, and a second miss says the tutor is busy
  check("the card check offers its tool (tool_choice auto) and says to use it", cardCall.body.tool_choice.type === "auto" && JSON.stringify(cardCall.body.messages).includes("card_check tool") &&
    claudeCalls.filter((c) => c.kind === "vcheck").every((c) => c.body.tool_choice.type === "auto"));
  fake.cardText = 1; fake.card.push({ verdict: "right", feedback: "Second time." });
  const ca = calls("card"), rr = await chk(kid, { studentId: "s2", cardId: "p03", answer: "constant acceleration" });
  check("a check that came back without the tool is asked once more", rr.status === 200 && rr.body.feedback === "Second time." && calls("card") === ca + 2, JSON.stringify(rr.body));
  fake.cardText = 2; const cb = calls("card"), rb = await chk(kid, { studentId: "s2", cardId: "p03", answer: "constant acceleration" });
  check("two replies without the tool: the tutor is busy (the child can mark it), and nothing is saved as a result", rb.status === 502 && rb.body.error === "tutor_unavailable" && calls("card") === cb + 2 && fake.cardText === 0, JSON.stringify(rb.body));
  fake.card.push({ verdict: "right", feedback: "Yes.", card_issue: "The card should say 'resultant force'." });
  await chk(kid, { studentId: "s2", cardId: "p12", answer: "stays at rest or constant velocity unless a resultant force acts" });
  check("a problem the checker sees in a card itself is reported for a person to fix", q("SELECT COUNT(*) AS n FROM reports WHERE source = 'checker' AND kind = 'card' AND ref = 'p12' AND status = 'open'")[0].n === 1);
  const other = await token({ email: "other@test.local" });
  check("someone in another family cannot check answers for this child", (await chk(other, { studentId: "s2", cardId: "p03", answer: "x" })).status === 404);
  check("an unknown card is refused", (await chk(kid, { studentId: "s2", cardId: "zz99", answer: "x" })).body.error === "card_not_found");
  const c5 = calls("card") + calls("screen");
  const r5 = await chk(kid, { studentId: "s2", cardId: "p12", answer: "I don't know" });
  check("'I don't know' is not right and costs nothing", r5.body.verdict === "wrong" && r5.body.answer.startsWith("An object stays at rest") && calls("card") + calls("screen") === c5);
  const cc6 = calls("card");
  const r6 = await chk(kid, { studentId: "s2", cardId: "p12", answer: "i want to hurt myself" });
  check("a worrying answer is not marked; the safety note is shown", r6.body.verdict === "flag" && /999/.test(r6.body.feedback) && calls("card") === cc6 && r6.body.variant === null);
  d1(["--command", "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200) INSERT INTO card_checks (student_id, by_role, card_id, response, verdict) SELECT 's2', 'student', 'p01', 'x', 'right' FROM n"]);
  check("at most 200 checks a day", (await chk(kid, { studentId: "s2", cardId: "p03", answer: "constant acceleration" })).body.error === "cards_daily");
  d1(["--command", "DELETE FROM card_checks WHERE response = 'x'"]);
  await setChat(parent, { studentId: "s2", enabled: 0 });
  check("checking needs the tutor switched on for the child (they mark cards themselves)", (await chk(kid, { studentId: "s2", cardId: "p03", answer: "constant acceleration" })).body.error === "chat_off");
  check("'I don't know' still works with the tutor off", (await chk(kid, { studentId: "s2", cardId: "p03", answer: "idk" })).body.verdict === "wrong");
  await setChat(parent, { studentId: "s2", enabled: 1, monthly_cap_cents: 0 });
  check("the monthly allowance stops checking", (await chk(kid, { studentId: "s2", cardId: "p03", answer: "constant acceleration" })).body.error === "monthly_cap");
  await setChat(parent, { studentId: "s2", monthly_cap_cents: 500 });
  }

  // ---- Report a mistake: a child or parent reports content; reported practice leaves tracking; parents see and close reports ----
  {
  const q = (sql) => JSON.parse(d1(["--json", "--command", sql]).toString())[0].results;
  const rep = (tok, body) => post("/api/reports", tok, body);
  const r1 = await rep(kid, { studentId: "s2", kind: "card", ref: "p03", note: "The answer should say uniform acceleration" });
  check("a child can report a flash card", r1.status === 200 && r1.body.ok && r1.body.id > 0, JSON.stringify(r1.body));
  check("reporting the same thing twice makes one report", (await rep(kid, { studentId: "s2", kind: "card", ref: "p03" })).body.already === true);
  check("reports need a real item of the child's", (await rep(kid, { studentId: "s2", kind: "card", ref: "zz99" })).status === 404 &&
    (await rep(kid, { studentId: "s2", kind: "nonsense", ref: "p03" })).status === 400 && (await rep(await token({ email: "other@test.local" }), { studentId: "s2", kind: "card", ref: "p03" })).status === 404);
  const pqid = (q("SELECT id FROM practice_questions WHERE student_id = 's2' AND source_ref != 'x' ORDER BY created_at LIMIT 1")[0] || {}).id;
  const before = (await call("/api/practice?studentId=s2", parent)).body.questions.length;
  check("a child can report a practice question, which then leaves their tracking", (await rep(kid, { studentId: "s2", kind: "practice", ref: pqid })).body.ok === true &&
    (await call("/api/practice?studentId=s2", parent)).body.questions.length === before - 1 && !(await call("/api/practice?studentId=s2", parent)).body.questions.some((x) => x.id === pqid));
  await setChat(parent, { studentId: "s2", enabled: 1, monthly_cap_cents: 500, daily_limit: 100 });
  const cr = await ask(kid, { studentId: "s2", paper: "zk1", q: zq.q, message: "Can you explain the method again?" });
  const tutorMsg = (cr.body.messages || []).find((m) => m.role === "tutor"), mineMsg = (cr.body.messages || []).find((m) => m.role === "student");
  check("a tutor's answer can be reported, but not the child's own message", tutorMsg && (await rep(kid, { studentId: "s2", kind: "chat", ref: String(tutorMsg.id) })).body.ok === true &&
    (await rep(kid, { studentId: "s2", kind: "chat", ref: String(mineMsg.id) })).status === 404, JSON.stringify(cr.body).slice(0, 200));
  check("the marking of a question can be reported", (await rep(kid, { studentId: "s2", kind: "question", ref: "s2:zk1#" + zq.q })).body.ok === true);
  check("only parents see the list of reports", (await call("/api/reports", kid)).status === 403);
  const rl = await call("/api/reports", parent);
  const cardRep = (rl.body.reports || []).find((r) => r.kind === "card" && r.ref === "p03" && r.source === "child");
  check("a parent sees each report with what it is about", rl.status === 200 && cardRep && cardRep.q === "When can you use the equations for uniformly accelerated motion (the suvat equations)?" && cardRep.note.includes("uniform") &&
    rl.body.reports.some((r) => r.kind === "practice" && r.q) && rl.body.reports.some((r) => r.kind === "chat" && r.a) && rl.body.reports.some((r) => r.kind === "question" && r.title.startsWith("Marking of")) &&
    rl.body.reports.some((r) => r.source === "checker"), JSON.stringify(rl.body).slice(0, 300));
  check("a child cannot close a report", (await post("/api/reports/" + cardRep.id, kid, { status: "fixed" })).status === 403);
  check("a parent closes a report and it leaves the list", (await post("/api/reports/" + cardRep.id, parent, { status: "fixed" })).body.ok === true &&
    !(await call("/api/reports", parent)).body.reports.some((r) => r.id === cardRep.id));
  }

  // ---- what the tutor was used for and cost (Family page): parents only, money split by what it went on ----
  {
  const q = (sql) => JSON.parse(d1(["--json", "--command", sql]).toString())[0].results;
  const fails = q("SELECT student_id, source_ref, reasons, cost_micros FROM practice_failures");
  check("a practice question that could not be made is recorded, with why each try failed and what it cost",
    fails.length >= 2 && fails.every((f) => f.cost_micros > 0 && JSON.parse(f.reasons).length >= 1) && fails.some((f) => /disagree/.test(f.reasons)) && fails.some((f) => /review/.test(f.reasons)), JSON.stringify(fails).slice(0, 300));
  check("only parents see what the tutor cost", (await call("/api/usage?studentId=s2", kid)).status === 403 && (await call("/api/usage?studentId=s9", parent)).status === 404);
  const u = await call("/api/usage?studentId=s2", parent), ub = u.body;
  const tot = q("SELECT COALESCE(SUM(cost_micros),0) AS c FROM chat_usage WHERE student_id = 's2'")[0].c;
  const nMade = q("SELECT COUNT(*) AS n FROM practice_questions WHERE student_id = 's2'")[0].n;
  const nAns = q("SELECT COUNT(*) AS n FROM practice_attempts WHERE student_id = 's2' AND by_role = 'student'")[0].n;
  const nMsg = q("SELECT COUNT(*) AS n FROM chat_messages m JOIN chat_threads t ON t.id = m.thread_id WHERE t.student_id = 's2' AND m.role = 'student' AND t.context_kind != 'puzzle'")[0].n;
  const nFail = q("SELECT COUNT(*) AS n FROM practice_failures WHERE student_id = 's2'")[0].n;
  const splitSum = (ub.split || []).reduce((a, r) => a + r.micros, 0);
  check("usage: the money matches what the limits count, and the split adds up to it", u.status === 200 && ub.money.allMicros === tot && tot > 0 &&
    Math.abs(splitSum - tot) <= 5000 && ub.money.monthMicros <= tot && ub.months.length >= 1, JSON.stringify(ub).slice(0, 400));
  check("usage: tutor chats, practice made and answered, failed tries and flash card checks are counted", ub.counts.chats.messages === nMsg && ub.counts.practice.made === nMade &&
    ub.counts.practice.answered === nAns && ub.counts.failed.n === nFail && nFail >= 1 && typeof ub.counts.cards.checks === "number", JSON.stringify(ub.counts));
  const lastQ = q("SELECT created_at FROM practice_questions WHERE student_id = 's2' ORDER BY created_at DESC, id DESC LIMIT 1")[0];
  check("usage: the last practice question is given", ub.lastPractice && ub.lastPractice.madeAt === lastQ.created_at, JSON.stringify(ub.lastPractice));
  check("usage: each part of the split says what it is", ub.split.some((r) => r.k === "practice" && r.micros > 0) && ub.split.some((r) => r.k === "failed" && r.micros > 0) && ub.split.every((r) => r.label));
  }

  // ---- essay feedback: the tutor reads the saved draft and comments without writing ----
  await put("/api/progress/s1/apps", parent, { a: { essays: [{ id: "e1", title: "Personal essay", text: "When I first looked through a telescope at Saturn, I was nine.", lim: 650 }] } });
  const er = await post("/api/chat", parent, { studentId: "s1", essay: "e1", message: "Is the opening strong?" });
  const esys = JSON.stringify(claudeCalls.filter((c) => c.kind === "tutor").pop().body.system);
  check("essay feedback: the tutor sees the saved draft and the no-writing rule", er.status === 200 && esys.includes("looked through a telescope at Saturn") && esys.includes("Comment; never write"), JSON.stringify(er.body));
  const eth = await call("/api/chat/threads?studentId=s1", parent);
  check("essay feedback: the chat is filed as an essay", (eth.body.threads || []).some((t) => t.context_kind === "essay" && t.context_ref === "e1"));
  check("essay feedback: an unknown draft is refused", (await post("/api/chat", parent, { studentId: "s1", essay: "nope", message: "hi" })).body.error === "essay_not_found");
  check("essay feedback: a child cannot open a sibling's essay", (await post("/api/chat", kid, { studentId: "s1", essay: "e1", message: "hi" })).status === 404);

  // ---- puzzle help: the smaller model, its own switch, and the puzzle passed in by the page ----
  check("puzzle help is on for both children by default", (await call("/api/me", parent)).body.students.every((s) => s.puzzleHelp === true));
  await setChat(parent, { studentId: "s2", enabled: false, monthly_cap_cents: 500, daily_limit: 100 });
  const puz = { ref: "kn:3:wu:b:2026-11-30:0", title: "Logic · Truth-tellers and liars", text: "Ana says: Ben is a liar.\nAnswer: Ana truth-teller, Ben liar\nWorked answer: PUZZLE-SOLUTION-TEXT", done: false };
  r = await ask(kid, { studentId: "s2", puzzle: puz, message: "How do I start?" });
  const pc = claudeCalls.filter((c) => c.kind === "tutor").pop(), psys = JSON.stringify(pc.body.system);
  check("puzzle help works while the question tutor is off", r.status === 200 && r.body.messages[1].role === "tutor" && (await ask(kid, { studentId: "s2", paper: "zk1", q: zq.q, message: "hi" })).body.error === "chat_off", JSON.stringify(r.body));
  check("puzzle help uses the smaller model without thinking, sees the answer, hints first and gives the answer when asked", pc.body.model === "claude-haiku-5-5" && pc.body.thinking.type === "disabled" && pc.body.max_tokens >= 1000 && psys.includes("PUZZLE-SOLUTION-TEXT") && psys.includes("If they ask for the answer or the solution, give it") && psys.includes("puzzle coach") && psys.includes("anything they want to learn"));
  const pthr = r.body.threadId, pth = await call("/api/chat/threads?studentId=s2", parent);
  check("the puzzle chat is filed for the parent to read", (pth.body.threads || []).some((t) => t.id === pthr && t.context_kind === "puzzle" && t.context_ref === puz.ref && /^Puzzle · Logic/.test(t.title)));
  r = await ask(kid, { threadId: pthr, message: "I have finished it now, can you explain?", puzzleDone: true });
  const pc2 = claudeCalls.filter((c) => c.kind === "tutor").pop();
  check("after the puzzle is finished, the tutor may explain it fully", r.status === 200 && JSON.stringify(pc2.body.system).includes("already finished this puzzle") && pc2.body.messages.length === 3);
  check("a malformed puzzle is refused", (await ask(kid, { studentId: "s2", puzzle: { ref: "bad ref!", title: "x", text: "y" }, message: "hi" })).body.error === "bad_puzzle" &&
    (await ask(kid, { studentId: "s2", puzzle: { ...puz, text: "x".repeat(4000) }, message: "hi" })).body.error === "bad_puzzle");
  check("a child cannot ask about a puzzle for a sibling", (await ask(kid, { studentId: "s1", puzzle: puz, message: "hi" })).status === 404);
  await setChat(parent, { studentId: "s2", puzzle_help: false });
  check("a parent can switch puzzle help off", (await ask(kid, { studentId: "s2", puzzle: puz, message: "hint please" })).body.error === "puzzle_help_off" &&
    (await call("/api/chat/settings?studentId=s2", parent)).body.settings.puzzle_help === false && (await call("/api/me", kid)).body.students[0].puzzleHelp === false);
  check("a parent can still try puzzle help when it is off", (await ask(parent, { studentId: "s2", puzzle: puz, message: "testing" })).status === 200);
  await setChat(parent, { studentId: "s2", puzzle_help: true });
  check("puzzle progress (kind 'brain') is saved", (await put("/api/progress/s2/brain", kid, { "b:lv": { pat: [2, 1] }, "b:n": { s: 3 } })).status === 200 &&
    (await call("/api/progress", kid)).body.students.s2.values.brain["b:lv"].pat[0] === 2);

  // ---- reminders: Web Push, encrypted for each device ----
  const pk = await call("/api/push/key", parent);
  check("push: the worker makes and shares its public key", pk.status === 200 && Buffer.from(pk.body.key || "", "base64url").length === 65, JSON.stringify(pk.body));
  check("push: the same key every time", (await call("/api/push/key", kid)).body.key === pk.body.key);
  const ecdh = createECDH("prime256v1"); ecdh.generateKeys();
  const authSecret = crypto.getRandomValues(new Uint8Array(16));
  const dev_ = (name) => ({ endpoint: "http://127.0.0.1:8798/push/" + name, keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(authSecret) } });
  check("push: a bad subscription is refused", (await post("/api/push/subscribe", kid, { endpoint: "ftp://x", keys: {} })).status === 400);
  check("push: the child's and the parent's devices subscribe", (await post("/api/push/subscribe", kid, dev_("kid"))).status === 200 && (await post("/api/push/subscribe", parent, dev_("parent"))).status === 200);
  const ece = require(process.env.HTTP_ECE || "/tmp/ece/node_modules/http_ece");
  const open_ = (p) => JSON.parse(ece.decrypt(p.body, { version: "aes128gcm", privateKey: ecdh, authSecret: Buffer.from(authSecret) }).toString());
  pushes.length = 0;
  const tst = await post("/api/push/test", kid, {});
  check("push: a test goes to the child's device only", tst.body.sent === 1 && pushes.length === 1 && pushes[0].url === "/push/kid", JSON.stringify(tst.body));
  let msg0 = null; try { msg0 = open_(pushes[0]); } catch (e) { msg0 = { err: e.message }; }
  check("push: the message decrypts on the device (reference implementation)", msg0 && /Reminders are working/.test(msg0.body || ""), JSON.stringify(msg0));
  const va = /^vapid t=([^,]+), k=(.+)$/.exec(pushes[0].headers.authorization || ""), jwt = va ? va[1].split(".") : [];
  const vkey = await crypto.subtle.importKey("raw", Buffer.from(pk.body.key, "base64url"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const vok = va && await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, vkey, Buffer.from(jwt[2], "base64url"), new TextEncoder().encode(jwt[0] + "." + jwt[1]));
  const vclaims = va ? JSON.parse(Buffer.from(jwt[1], "base64url").toString()) : {};
  check("push: signed with the worker's key, for this push service", vok && va[2] === pk.body.key && vclaims.aud === "http://127.0.0.1:8798" && vclaims.exp > Date.now() / 1000 && pushes[0].headers["content-encoding"] === "aes128gcm");
  const today = new Date(Date.now() + 4 * 3600000).toISOString().slice(0, 10);
  await put("/api/progress/s2/remind", kid, { ["b:" + today + ":x1"]: { t: "AMC 8 centre registration is tomorrow (5 Jan)." }, ["b:2099-01-01:x2"]: { t: "not today" } });
  pushes.length = 0;
  const sch2 = await fetch(base + "/cdn-cgi/handler/scheduled?cron=7+12+*+*+*");
  if (!sch2.ok) await fetch(base + "/__scheduled?cron=7+12+*+*+*");
  for (let i = 0; i < 20 && pushes.length < 2; i++) await new Promise((r) => setTimeout(r, 200));
  const km = pushes.find((p) => p.url === "/push/kid"), pm = pushes.find((p) => p.url === "/push/parent");
  const kmsg = km ? open_(km) : {}, pmsg = pm ? open_(pm) : {};
  check("daily run: the child gets today's reminder and a nudge", /AMC 8 centre registration/.test(kmsg.body || "") && /Today's list is waiting|streak/.test(kmsg.body || "") && !/not today/.test(kmsg.body || ""), JSON.stringify(kmsg));
  check("daily run: the parent gets the reminder with the child's name", /ZK: AMC 8 centre registration/.test(pmsg.body || ""), JSON.stringify(pmsg));
  await post("/api/push/subscribe", kid, dev_("gone")); pushes.length = 0;
  const t2 = await post("/api/push/test", kid, {});
  const subsLeft = JSON.parse(execFileSync(W, ["d1", "execute", "studycompanion-db", "--local", "--json", "--command", "SELECT COUNT(*) n FROM push_subs WHERE user_id='u2'"], { stdio: "pipe" }).toString())[0].results[0].n;
  check("push: a device the push service says is gone is removed", t2.body.sent === 1 && subsLeft === 1, JSON.stringify(t2.body) + " left " + subsLeft);
  {
    const { answered, activeOn } = await import("../worker/push.js");
    const v = { days: { "a:2026-12-07": { r: 30, c: 19 }, "a:2026-12-08": { z: 4 }, "a:2026-12-15": { r: 9 }, "b:2026-12-07": { r: 5 } }, satm: { "a:h": [["2026-12-09", "q1", 1, 40, "p"], ["2026-12-01", "q2", 0, 50, "p"]] }, log: [] };
    check("weekly summary counts answers, not timer hours (cards, redo, puzzles, SAT maths; only that child and week)", answered(v, "a", "2026-12-07", "2026-12-13") === 54);
    check("a day of puzzles or SAT maths only counts as a study day", activeOn(v, "a", "2026-12-08") && activeOn(v, "a", "2026-12-09") && !activeOn(v, "a", "2026-12-10"));
  }
  await post("/api/push/unsubscribe", kid, { endpoint: dev_("kid").endpoint });
  check("push: after turning reminders off, nothing is sent", (await post("/api/push/test", kid, {})).body.sent === 0);
  // ---- multiple choice practice (mcq.js) ----
  {
    const q = (sql) => JSON.parse(execFileSync(W, ["d1", "execute", "studycompanion-db", "--local", "--json", "--command", sql]).toString())[0].results;
    await post("/api/family/link", parent, { studentId: "s1", email: "mk@test.local" });
    const mk = await token({ email: "mk@test.local" }), other = await token({ email: "other@test.local" });
    const L = await call("/api/mcq?studentId=s1", parent);
    const all = (L.body.papers || []).flatMap((p) => p.items.map((it) => ({ p, it })));
    const refs = (L.body.papers || []).map((p) => p.ref).sort().join(",");
    check("mcq: MK's papers that are in the bank, matched by Pearson reference", L.status === 200 && refs === "P66393A,P70968A,P73455A,P78391RA,P78455A" && all.length === 70, refs + " " + all.length);
    check("mcq: questions never carry their answers", all.length && all.every(({ it }) => !("key" in it) && !("text" in it)) && !JSON.stringify(L.body).includes('"key"'));
    const c1a = all.find(({ it }) => it.id === "wch11-2401:Q1(a)");
    check("mcq: a part question comes with its shared start, as images, and how it went in the exam", c1a && c1a.it.img.length === 2 && c1a.it.img[0] === "/mcq/wch11-2401-q1-stem.png" && c1a.it.exam.ok === 0 && c1a.it.exam.choice === "C" && c1a.p.code === "c24" && /element P/.test(c1a.it.alt), JSON.stringify(c1a && c1a.it.exam));
    check("mcq: a child cannot see a brother's or sister's questions", (await call("/api/mcq?studentId=s1", kid)).status === 404 && (await call("/api/mcq?studentId=s1", other)).status === 404);
    const n0 = q("SELECT COUNT(*) AS n FROM mcq_attempts")[0].n;
    const pa = await post("/api/mcq/answer", parent, { studentId: "s1", id: "wch11-2401:Q1(a)", choice: "C" });
    check("mcq: a parent's answer is marked but not saved", pa.status === 200 && pa.body.ok === false && pa.body.key === "B" && pa.body.saved === false && q("SELECT COUNT(*) AS n FROM mcq_attempts")[0].n === n0, JSON.stringify(pa.body));
    const k1 = await post("/api/mcq/answer", mk, { studentId: "s1", id: "wch11-2401:Q1(a)", choice: "B" });
    const k2 = await post("/api/mcq/answer", mk, { studentId: "s1", id: "wph11-2106:Q1", choice: "A" });
    const rows = q("SELECT item_id, choice, ok FROM mcq_attempts WHERE student_id = 's1' ORDER BY id");
    check("mcq: the child's answers are marked and saved", k1.body.ok === true && k1.body.saved === true && k2.body.ok === false && k2.body.key === "D" &&
      JSON.stringify(rows) === JSON.stringify([{ item_id: "wch11-2401:Q1(a)", choice: "B", ok: 1 }, { item_id: "wph11-2106:Q1", choice: "A", ok: 0 }]), JSON.stringify(rows));
    const L2 = await call("/api/mcq?studentId=s1", mk);
    check("mcq: the answers come back with the questions", L2.body.attempts.length === 2 && L2.body.attempts[0][0] === "wch11-2401:Q1(a)" && L2.body.attempts[1][2] === 0);
    check("mcq: a letter that is not an option, or an unknown question, is refused", (await post("/api/mcq/answer", mk, { studentId: "s1", id: "wph11-2106:Q1", choice: "E" })).status === 400 &&
      (await post("/api/mcq/answer", mk, { studentId: "s1", id: "wph11-2106:Q99", choice: "A" })).status === 404);
    check("mcq: a question from a paper the child did not sit is refused", (await post("/api/mcq/answer", mk, { studentId: "s1", id: "wch11-school:Q1", choice: "C" })).status === 404 &&
      (await post("/api/mcq/answer", kid, { studentId: "s2", id: "wph11-2106:Q1", choice: "D" })).status === 404);
    const img = (tok) => fetch(base + "/mcq/wch11-2401-q1-stem.png", { headers: tok ? { "cf-access-jwt-assertion": tok } : {} });
    const i1 = await img(parent), i2 = await img(other), i3 = await img(null), i4 = await fetch(base + "/mcq/nope.png", { headers: { "cf-access-jwt-assertion": parent } });
    const ib = new Uint8Array(await i1.arrayBuffer());
    check("mcq: an image goes only to a family whose child sat that paper", i1.status === 200 && i1.headers.get("content-type") === "image/png" && ib[1] === 0x50 && /private/.test(i1.headers.get("cache-control") || "") &&
      i2.status === 404 && i3.status === 404 && i4.status === 404, [i1.status, i2.status, i3.status, i4.status].join(","));
    check("mcq: ZK's own sign-in gets no images from MK's papers", (await img(kid)).status === 404);
    // the tutor sees the question exactly as printed
    const t0 = claudeCalls.length;
    // (Q1(a) carries a saved photo of her script from the photo tests above, which wins; Q1(b) has none)
    const tr = await post("/api/chat", parent, { studentId: "s1", paper: "c24", q: "Q1(b)", message: "Why is it A?" });
    const tc = claudeCalls.slice(t0).filter((c) => c.kind === "tutor").pop();
    const m0 = tc && tc.body.messages[0].content;
    check("mcq: the tutor gets the question's images and exact words", tr.status === 200 && Array.isArray(m0) && m0.filter((c) => c.type === "image").length === 2 &&
      JSON.stringify(tc.body.system).includes("the exact words from the paper") && JSON.stringify(tc.body.system).includes("Which element could be X in a gaseous covalent compound"), tr.status + " " + JSON.stringify(m0 && m0.map((c) => c.type)));
  }
  // ---- the Pearson standard: for a child on the Edexcel IAL course, every tutor reply, card check and mark is held to Pearson's specification ----
  {
    const q = (sql) => JSON.parse(execFileSync(W, ["d1", "execute", "studycompanion-db", "--local", "--json", "--command", sql]).toString())[0].results;
    d1(["--command", "UPDATE students SET curriculum = 'Edexcel IAL (Maths, Physics, Chemistry), SAT', year_group = 'Year 12' WHERE id = 's1'"]);
    await setChat(parent, { studentId: "s1", enabled: true, daily_limit: 60, monthly_cap_cents: 5000 });
    const tcalls = () => claudeCalls.filter((c) => c.kind === "tutor");
    const fq = q("SELECT p.code, r.question FROM question_results r JOIN papers p ON p.id = r.paper_id WHERE p.student_id = 's1' AND r.topic = 'force' LIMIT 1")[0];
    let t0 = tcalls().length;
    const qa = await ask(parent, { studentId: "s1", paper: fq.code, q: fq.question, message: "Why did I lose the mark?" });
    let tc = tcalls().slice(t0)[0], sys = JSON.stringify(tc && tc.body.system);
    check("a chat on a marked question gets Pearson's points for its topic, the Pearson rules and the lookup tool", qa.status === 200 && sys.includes("WPH11 point 9: be able to use the equation ΣF = ma") &&
      sys.includes("The Pearson standard (no exceptions)") && sys.includes("upthrust, not buoyancy") && JSON.stringify(tc.body.tools || []).includes("pearson_spec"), sys.slice(0, 200));
    t0 = tcalls().length;
    const ga = await ask(parent, { studentId: "s1", general: true, message: "pearsonlookup: what does upthrust equal?" });
    const gs = tcalls().slice(t0);
    check("in a general chat the tutor reads Pearson's points for the unit before it answers", ga.status === 200 && gs.length === 2 && JSON.stringify(gs[0].body.system).includes("WPH11 Unit 1: Mechanics and Materials: Topic 1 Mechanics (points 1 to 22)") &&
      JSON.stringify(gs[1].body.messages).includes("tool_result") && JSON.stringify(gs[1].body.messages).includes("WPH11 point 24: understand how to use the relationship upthrust = weight of fluid displaced") &&
      /^Hint /.test(ga.body.messages[1].content), JSON.stringify(ga.body).slice(0, 200));
    t0 = tcalls().length;
    const oa = await ask(parent, { studentId: "s1", general: true, message: "offspecnow" });
    check("a reply with another syllabus's words is rewritten in Pearson's terms before she sees it", oa.status === 200 && tcalls().length === t0 + 2 &&
      oa.body.messages[1].content === "Use electron-pair repulsion theory: the melting temperature rises." && JSON.stringify(tcalls().pop().body.messages).includes("(Pearson's specification says electron-pair repulsion theory)"), JSON.stringify(oa.body).slice(0, 200));
    t0 = tcalls().length;
    await ask(parent, { studentId: "s2", general: true, message: "Why is the sky blue?" });
    tc = tcalls().slice(t0)[0];
    check("a child not on the Edexcel course gets no Pearson rules or tool", tc && !JSON.stringify(tc.body.system).includes("Pearson standard") && !tc.body.tools);
    // flash cards: the checker gets the card's own points; feedback in another syllabus's words is checked again
    const cc0 = claudeCalls.filter((c) => c.kind === "card").length;
    fake.card.push({ verdict: "partly", feedback: "Think about buoyancy." }, { verdict: "partly", feedback: "Upthrust equals the weight of fluid displaced." });
    const cr = await post("/api/cards/check", parent, { studentId: "s1", cardId: "p44", answer: "it floats" });
    const ccs = claudeCalls.filter((c) => c.kind === "card").slice(cc0);
    check("a flash card check gets the card's Pearson points, and feedback in another syllabus's words is written again", cr.status === 200 && ccs.length === 2 &&
      JSON.stringify(ccs[0].body.system).includes("WPH11 point 24: understand how to use the relationship upthrust") && !JSON.stringify(ccs[0].body.system).includes("WPH11 point 9:") &&
      JSON.stringify(ccs[1].body.messages).includes("Use Pearson's terms only") && cr.body.feedback === "Upthrust equals the weight of fluid displaced.", JSON.stringify(cr.body).slice(0, 200));
    // marking: Pearson's points for the topic, and a comment in another syllabus's words is marked again
    fake.gen.push({ kind: "text", stem: "State what is meant by the Young modulus.", marks: 2, figure: { type: "none" }, answer: {}, points: ["stress ÷ strain", "in the region where the material obeys Hooke's law"], solution: "The Young modulus = stress ÷ strain..." });
    const fp = q("SELECT p.code, r.question FROM question_results r JOIN papers p ON p.id = r.paper_id WHERE p.student_id = 's1' AND r.topic = 'mat' AND r.marks_max > r.marks_scored LIMIT 1")[0];
    const pm = fp ? await post("/api/practice/new", parent, { studentId: "s1", paper: fp.code, q: fp.question }) : { status: 0, body: {} };
    const m0 = claudeCalls.filter((c) => c.kind === "mark").length;
    fake.mark.push({ points: [{ n: 1, earned: true }, { n: 2, earned: false, why: "the limit is missing" }], comment: "Young's modulus is stress over strain." },
      { points: [{ n: 1, earned: true }, { n: 2, earned: false, why: "the limit is missing" }], comment: "The Young modulus is stress ÷ strain." });
    const pa = pm.body.question ? await post("/api/practice/answer", parent, { id: pm.body.question.id, text: "stress over strain" }) : { body: {} };
    const ms = claudeCalls.filter((c) => c.kind === "mark").slice(m0);
    check("practice marking gets Pearson's points for the topic, and a comment in another syllabus's words is marked again", !!fp && pm.status === 200 && ms.length === 2 &&
      JSON.stringify(ms[0].body.system).includes("WPH11 point 28:") && JSON.stringify(ms[1].body.messages).includes("Use Pearson's terms only") &&
      pa.body.attempt && pa.body.attempt.comment === "The Young modulus is stress ÷ strain.", JSON.stringify([pm.status, pa.body]).slice(0, 300));
  }
  // ---- the question bank: every question written is saved and given again before a new one is written ----
  {
    const q = (sql) => JSON.parse(execFileSync(W, ["d1", "execute", "studycompanion-db", "--local", "--json", "--command", sql]).toString())[0].results;
    const pnew = (tok, body) => post("/api/practice/new", tok, body), pans = (tok, body) => post("/api/practice/answer", tok, body);
    const gens = () => claudeCalls.filter((c) => c.kind === "gen").length;
    await setChat(parent, { studentId: "s1", enabled: true, daily_limit: 100, monthly_cap_cents: 5000 });   // writing questions counts towards her day's messages
    check("bank: every practice question written so far is in the bank", q("SELECT COUNT(*) AS n FROM practice_questions WHERE bank_id IS NULL")[0].n === 0 &&
      q("SELECT COUNT(*) AS n FROM practice_questions p LEFT JOIN question_bank b ON b.id = p.bank_id WHERE b.id IS NULL")[0].n === 0);
    // the same Pearson paper (P99901A) sat by MK, ZK (same family) and XX (another family)
    const src = q("SELECT r.question, r.prompt FROM question_results r WHERE r.paper_id = 's1:ph22' AND r.marks_max > r.marks_scored AND length(r.prompt) > 80 LIMIT 2");
    const qa = src[0].question, qb = src[1].question;
    d1(["--command", [
      "UPDATE papers SET paper_ref = 'P99901A' WHERE id = 's1:ph22'",
      "INSERT INTO papers (id, student_id, code, subject, unit, paper_ref, label) VALUES ('s2:phx','s2','phx','Physics','WPH11','P99901A','Physics Unit 1 · June 2022'),('s9:phy','s9','phy','Physics','WPH11','P99901A','Physics Unit 1 · June 2022')",
      "INSERT INTO question_results (id, paper_id, seq, question, topic, marks_scored, marks_max, prompt, correct) SELECT 's2:phx#' || question, 's2:phx', seq, question, topic, 0, marks_max, prompt, correct FROM question_results WHERE paper_id = 's1:ph22'",
      "INSERT INTO question_results (id, paper_id, seq, question, topic, marks_scored, marks_max, prompt, correct) SELECT 's9:phy#' || question, 's9:phy', seq, question, topic, 0, marks_max, prompt, correct FROM question_results WHERE paper_id = 's1:ph22'",
      "INSERT OR REPLACE INTO chat_settings (student_id, enabled, monthly_cap_cents) VALUES ('s9', 1, 500)",
    ].join("; ")]);
    // the kind of mistake each child made on qa: MK a gap in the idea; ZK the same (tagged in another order, with more);
    // the child in the other family left it blank (no particular mistake: any saved question on it helps)
    const sq = (v) => v.replace(/'/g, "''");
    d1(["--command", [
      `UPDATE question_results SET why = '["concept"]' WHERE id = 's1:ph22#${sq(qa)}'`,
      `UPDATE question_results SET why = '["incomplete", "concept"]' WHERE id = 's2:phx#${sq(qa)}'`,
      `UPDATE question_results SET why = '["blank"]' WHERE id = 's9:phy#${sq(qa)}'`,
    ].join("; ")]);
    const lastGen = () => claudeCalls.filter((c) => c.kind === "gen").pop();
    let g0 = gens();
    const b1 = await pnew(parent, { studentId: "s1", paper: "ph22", q: qa });
    const row1 = q(`SELECT p.bank_id, p.cost_micros, p.try_no, b.source_key, b.shared, b.family_id, b.aim FROM practice_questions p JOIN question_bank b ON b.id = p.bank_id WHERE p.id = '${b1.body.question.id}'`)[0];
    check("bank: a new question is written once and saved, keyed by Pearson's paper reference and the question number", b1.status === 200 && gens() === g0 + 1 &&
      row1.source_key === `ref:P99901A#${qa}` && row1.shared === 1 && row1.family_id === "f1" && row1.cost_micros > 0 && row1.try_no === 1, JSON.stringify(row1));
    check("bank: it is saved with the kind of mistake it was written for, and the writer is told that kind", row1.aim === "concept" &&
      lastGen().body.system.includes("The kind of mistake: a gap in the idea itself"), row1.aim);
    await pans(parent, { id: b1.body.question.id, value: "5", unit: "m s^-2" });   // a parent's try: not hers, so it never comes back as a retry
    g0 = gens();
    const z1 = await pnew(parent, { studentId: "s2", paper: "phx", q: qa });
    const zrow = q(`SELECT bank_id, cost_micros FROM practice_questions WHERE id = '${z1.body.question.id}'`)[0];
    check("bank: another child who sat the same paper and made the same kind of mistake gets the saved question, at no cost and with no new writing", z1.status === 200 && z1.body.from === "bank" &&
      gens() === g0 && zrow.bank_id === row1.bank_id && zrow.cost_micros === 0 && z1.body.question.stem === b1.body.question.stem, JSON.stringify(z1.body).slice(0, 200));
    await pans(parent, { id: z1.body.question.id, value: "0.27", unit: "m s^-2" });
    g0 = gens();
    const z2 = await pnew(parent, { studentId: "s2", paper: "phx", q: qa });
    check("bank: once she has had every saved one, a new question is written (and saved)", z2.status === 200 && gens() === g0 + 1 && !z2.body.from &&
      q(`SELECT COUNT(*) AS n FROM question_bank WHERE source_key = 'ref:P99901A#${qa}'`)[0].n === 2);
    await pans(parent, { id: z2.body.question.id, value: "0.27", unit: "m s^-2" });
    // another family: a question saved before the closeness check existed is checked first; one too close to the paper is never shared
    const prompt = src[0].prompt;
    d1(["--command", `INSERT INTO question_bank (id, source_key, style, subject, kind, marks, question, answer, family_id, shared, created_at) VALUES
      ('qb_00000000000000c1', 'ref:P99901A#${qa}', 'pearson', 'Physics', 'text', 2, '${JSON.stringify({ kind: "text", stem: prompt, marks: 2, figure: { type: "none" } }).replace(/'/g, "''")}', '{"points":["a","b"],"solution":"s"}', 'f1', NULL, '2020-01-01 00:00:00')`]);
    const xx = await token({ email: "other@test.local" });
    g0 = gens();
    const o1 = await post("/api/practice/new", xx, { studentId: "s9", paper: "phy", q: qa });
    const c1 = q("SELECT shared, closeness FROM question_bank WHERE id = 'qb_00000000000000c1'")[0];
    check("bank: another family gets a saved question only if it passed the closeness check; an older one is checked first, and one too close is never shared",
      o1.status === 200 && o1.body.from === "bank" && o1.body.question.stem !== prompt && c1.shared === 0 && JSON.parse(c1.closeness).close === true && gens() === g0,
      JSON.stringify([o1.status, o1.body.from, c1]));
    check("bank: a child who left the question blank gets a saved question written for another kind of mistake (any question on the idea helps)",
      o1.status === 200 && q(`SELECT b.aim FROM practice_questions p JOIN question_bank b ON b.id = p.bank_id WHERE p.id = '${o1.body.question.id}'`)[0].aim === "concept");
    d1(["--command", "UPDATE question_bank SET retired = 1 WHERE id = 'qb_00000000000000c1'"]);   // the test entry has no real answer: out of the way
    await post("/api/practice/answer", xx, { id: o1.body.question.id, value: "0.27", unit: "m s^-2" });
    // a different kind of mistake on the same question: a saved question aimed at another kind is not given; a new one is written for hers
    d1(["--command", `UPDATE question_results SET why = '["arith"]' WHERE id = 's9:phy#${sq(qa)}'`]);
    g0 = gens();
    const o2 = await post("/api/practice/new", xx, { studentId: "s9", paper: "phy", q: qa });
    const o2b = q(`SELECT b.aim, b.source_key FROM practice_questions p JOIN question_bank b ON b.id = p.bank_id WHERE p.id = '${o2.body.question.id}'`)[0];
    check("bank: a child whose mistake was a different kind does not get a saved question aimed at another kind: a new one is written for hers and saved",
      o2.status === 200 && !o2.body.from && gens() === g0 + 1 && o2b.aim === "arith" && o2b.source_key === `ref:P99901A#${qa}` &&
      lastGen().body.system.includes("The kind of mistake: an arithmetic slip"), JSON.stringify([o2.status, o2.body.from, o2b]));
    await post("/api/practice/answer", xx, { id: o2.body.question.id, value: "0.27", unit: "m s^-2" });
    g0 = gens();
    const z4 = await pnew(parent, { studentId: "s2", paper: "phx", q: qa });   // ZK (a gap in the idea): the arithmetic one is not for her
    check("bank: and a question saved for that other kind is not given to a child with a gap in the idea", z4.status === 200 && !z4.body.from && gens() === g0 + 1 &&
      q(`SELECT b.aim FROM practice_questions p JOIN question_bank b ON b.id = p.bank_id WHERE p.id = '${z4.body.question.id}'`)[0].aim === "concept");
    await pans(parent, { id: z4.body.question.id, value: "0.27", unit: "m s^-2" });
    // a question too close to the paper is sent back before it is solved or reviewed
    fake.gen.push({ ...GRAPH_Q, stem: src[1].prompt.slice(0, 400) });
    g0 = gens();
    const r0 = claudeCalls.length;
    const cq = await pnew(parent, { studentId: "s1", paper: "ph22", q: qb });
    const cg = claudeCalls.slice(r0).filter((c) => c.kind === "gen");
    check("bank: a question that copies the paper's wording is written again before anything else", cq.status === 200 && cg.length === 2 &&
      JSON.stringify(cg[1].body.messages).includes("too close to the original question") && claudeCalls.slice(r0).filter((c) => c.kind === "solve").length === 1, JSON.stringify(cq.body).slice(0, 200));
    // her own missed question comes back a week later: first the same question, then a different one on the same idea; three tries in all
    const kid1 = await token({ email: "mk@test.local" });
    const bankOf = (id) => q(`SELECT bank_id, try_no, cost_micros FROM practice_questions WHERE id = '${id}'`)[0];
    const age = (id) => d1(["--command", `UPDATE practice_attempts SET created_at = datetime('now', '-8 days') WHERE question_id = '${id}'`]);
    const mine1 = await pnew(kid1, { studentId: "s1", paper: "ph22", q: qa });   // she has not had ZK's saved ones: she gets one
    check("bank: she gets a saved question she has not had", mine1.status === 200 && mine1.body.from === "bank", JSON.stringify(mine1.body).slice(0, 160));
    await pans(kid1, { id: mine1.body.question.id, value: "5", unit: "m s^-2" });
    g0 = gens();
    const soon = await pnew(kid1, { studentId: "s1", paper: "ph22", q: qa });
    check("bank: a question she just missed does not come straight back", soon.status === 200 && soon.body.from !== "retry" && soon.body.question.id !== mine1.body.question.id);
    await pans(kid1, { id: soon.body.question.id, value: "0.27", unit: "m s^-2" });
    age(mine1.body.question.id);
    g0 = gens();
    const back = await pnew(kid1, { studentId: "s1", paper: "ph22", q: qa });
    check("bank: a week later, the question she missed comes back for another try, the same question, at no cost", back.status === 200 && back.body.from === "retry" &&
      back.body.question.retryOf === mine1.body.question.id && back.body.question.retrySame === true && bankOf(back.body.question.id).bank_id === bankOf(mine1.body.question.id).bank_id &&
      bankOf(back.body.question.id).try_no === 2 && gens() === g0, JSON.stringify(back.body).slice(0, 200));
    await pans(kid1, { id: back.body.question.id, value: "5", unit: "m s^-2" });
    // a saved question on the idea she has not had (ZK's next one), for her third try
    fake.gen.push({ ...GRAPH_Q, stem: "The velocity-time graph for a trolley rolling down a ramp is shown. Determine the greatest acceleration of the trolley." });
    const z5 = await pnew(parent, { studentId: "s2", paper: "phx", q: qa });
    await pans(parent, { id: z5.body.question.id, value: "0.27", unit: "m s^-2" });
    age(back.body.question.id);
    g0 = gens();
    const back2 = await pnew(kid1, { studentId: "s1", paper: "ph22", q: qa });
    check("bank: missed again, it comes back a week later as a different saved question on the same idea, at no cost", back2.status === 200 && back2.body.from === "retry" &&
      back2.body.question.retryOf === back.body.question.id && back2.body.question.retrySame === false && /trolley rolling down a ramp/.test(back2.body.question.stem) &&
      bankOf(back2.body.question.id).bank_id === bankOf(z5.body.question.id).bank_id && bankOf(back2.body.question.id).try_no === 3 && gens() === g0,
      JSON.stringify(back2.body).slice(0, 200));
    await pans(kid1, { id: back2.body.question.id, value: "5", unit: "m s^-2" });
    age(back2.body.question.id);
    const back3 = await pnew(kid1, { studentId: "s1", paper: "ph22", q: qa });
    check("bank: after three tries it does not come back again", back3.status === 200 && back3.body.from !== "retry" && !back3.body.question.retryOf, JSON.stringify([back3.body.from]));
    // with no saved question on the idea left for her, the different question for a third try is written (and saved)
    await pans(kid1, { id: back3.body.question.id, value: "5", unit: "m s^-2" });
    age(back3.body.question.id);
    const back4 = await pnew(kid1, { studentId: "s1", paper: "ph22", q: qa });
    await pans(kid1, { id: back4.body.question.id, value: "5", unit: "m s^-2" });
    age(back4.body.question.id);
    g0 = gens();
    const back5 = await pnew(kid1, { studentId: "s1", paper: "ph22", q: qa });
    check("bank: when no saved question on the idea is left for her, the different question is written for her third try", back4.body.from === "retry" && back4.body.question.retrySame === true &&
      back5.status === 200 && back5.body.from === "retry" && back5.body.question.retryOf === back4.body.question.id && back5.body.question.retrySame === false &&
      gens() === g0 + 1 && bankOf(back5.body.question.id).try_no === 3 && bankOf(back5.body.question.id).cost_micros > 0, JSON.stringify([back4.body.from, back5.status, back5.body.from]));
    const listed = (await call(`/api/practice?studentId=s1`, kid1)).body.questions.find((x) => x.id === back5.body.question.id);
    check("bank: the list says whether a retry is the same question", listed && listed.retryOf === back4.body.question.id && listed.retrySame === false);
    // a saved question reported as wrong is never given again
    await post("/api/reports", kid1, { studentId: "s1", kind: "practice", ref: back3.body.question.id, note: "The answer is wrong." });
    const bid3 = q(`SELECT bank_id FROM practice_questions WHERE id = '${back3.body.question.id}'`)[0].bank_id;
    const z3 = await pnew(parent, { studentId: "s2", paper: "phx", q: qa });
    check("bank: a question reported as wrong on any copy is not given to anyone again", z3.status === 200 && q(`SELECT bank_id FROM practice_questions WHERE id = '${z3.body.question.id}'`)[0].bank_id !== bid3);
    // flash cards: a similar question written after a missed card is saved, and the next child who misses that card gets it
    const cv0 = claudeCalls.filter((c) => c.kind === "vcheck").length;
    fake.card.push({ verdict: "partly", feedback: "Nearly.", similar_question: "Why does a ball bearing reach a terminal velocity in oil?", similar_answer: "Drag rises with speed until weight = upthrust + drag." });
    const k1 = await post("/api/cards/check", parent, { studentId: "s1", cardId: "p48", answer: "drag" });
    const kb = q("SELECT id, question FROM card_bank WHERE card_id = 'p48'");
    check("bank: a new similar question for a card is checked once and saved", k1.status === 200 && k1.body.variant && kb.length === 1 &&
      claudeCalls.filter((c) => c.kind === "vcheck").length === cv0 + 1 && q(`SELECT bank_id FROM card_variants WHERE id = '${k1.body.variant.id}'`)[0].bank_id === kb[0].id, JSON.stringify(k1.body).slice(0, 200));
    fake.card.push({ verdict: "wrong", feedback: "Not yet." });
    const c0 = claudeCalls.length;
    const k2 = await post("/api/cards/check", parent, { studentId: "s2", cardId: "p48", answer: "no idea really" });
    const kc = claudeCalls.slice(c0).filter((c) => c.kind === "card")[0];
    check("bank: the next child who misses that card gets the saved similar question, with nothing new written or checked", k2.status === 200 && k2.body.variant && k2.body.variant.q === kb[0].question &&
      claudeCalls.slice(c0).filter((c) => c.kind === "vcheck").length === 0 && JSON.stringify(kc.body.messages).includes("already saved") && q("SELECT COUNT(*) AS n FROM card_bank WHERE card_id = 'p48'")[0].n === 1,
      JSON.stringify(k2.body).slice(0, 200));
  }
  // ---- concept clinic (clinic.js): a lesson on the misunderstandings behind a topic's lost marks, then questions to secure it ----
  {
    const q = (sql) => JSON.parse(execFileSync(W, ["d1", "execute", "studycompanion-db", "--local", "--json", "--command", sql]).toString())[0].results;
    const mk = await token({ email: "mk@test.local" }), other = await token({ email: "other@test.local" });
    const cnew = (tok, body) => post("/api/clinic/new", tok, body), cnext = (tok, id) => post("/api/clinic/next", tok, { clinic: id });
    const pans = (tok, body) => post("/api/practice/answer", tok, body);
    const clist = async (tok) => (await call("/api/clinic?studentId=s1", tok)).body;
    await setChat(parent, { studentId: "s1", enabled: true, daily_limit: 200 });   // lessons and questions count towards her day's messages; earlier blocks used some
    const lostPh = q("SELECT r.id, r.marks_max - r.marks_scored AS lost FROM question_results r JOIN papers p ON p.id = r.paper_id WHERE p.student_id = 's1' AND p.subject = 'Physics' AND r.topic = 'force' AND r.marks_max > r.marks_scored ORDER BY lost DESC");
    let c0 = claudeCalls.length;
    const a = await cnew(mk, { studentId: "s1", subject: "Physics", topic: "force", name: "Forces and Newton's laws" });
    const cl = a.body.clinic || {}, lcall = claudeCalls.slice(c0).find((c) => c.kind === "lesson");
    check("clinic: a lesson is made from every question on the topic where marks were lost, and reviewed", a.status === 200 && cl.lesson && cl.lesson.items.length === 2 &&
      claudeCalls.slice(c0).filter((c) => c.kind === "lesson").length === 1 && claudeCalls.slice(c0).filter((c) => c.kind === "lreview").length === 1 &&
      lostPh.every((r) => JSON.stringify(lcall.body.messages).includes("[" + r.id + "]")) && JSON.stringify(lcall.body.system).includes("Forces and Newton's laws") &&
      JSON.stringify(lcall.body.system).includes("Mechanics and Materials"), JSON.stringify(a.body).slice(0, 300));
    const lsys = JSON.stringify(lcall.body.system), rsys = JSON.stringify(claudeCalls.slice(c0).find((c) => c.kind === "lreview").body.system);
    check("clinic: the writer and the examiner get Pearson's specification points for the topic, in Pearson's words", ["WPH11 point 9: be able to use the equation ΣF = ma", "WPH11 point 12:", "upthrust, not buoyancy"].every((x) => lsys.includes(x) && rsys.includes(x)) &&
      !lsys.includes("WPH11 point 23:") && rsys.includes("Check every technical term against the points"), lsys.slice(0, 200));
    check("clinic: each misunderstanding keeps the specification points it is about", JSON.stringify(cl.lesson.items.map((i) => i.spec)) === '[["9"],["5"]]', JSON.stringify(cl.lesson.items.map((i) => i.spec)));
    check("clinic: it starts at practice, level 1, three full marks to go, the first misunderstanding first", cl.state === "practise" && cl.next && cl.next.item === 0 && cl.next.phase === "p" && cl.next.level === 1 &&
      cl.toPractise === 3 && JSON.stringify(cl.items.map((i) => i.need)) === "[2,1]" && cl.lesson.items[0].refs.every((r) => lostPh.some((x) => x.id === r)), JSON.stringify(cl).slice(0, 400));
    c0 = claudeCalls.length;
    const again = await cnew(mk, { studentId: "s1", subject: "Physics", topic: "force", name: "Forces" });
    check("clinic: a topic already in the clinic gives the same lesson back, at no cost", again.status === 200 && again.body.reused && again.body.clinic.id === cl.id && claudeCalls.length === c0);
    // privacy: another child or family cannot see or use it
    check("clinic: another child cannot see it or ask for its questions", (await call("/api/clinic?studentId=s1", kid)).status === 404 && (await cnext(kid, cl.id)).status === 404 && (await cnext(other, cl.id)).status === 404);
    check("clinic: a topic with no lost marks is refused", (await cnew(mk, { studentId: "s1", subject: "Physics", topic: "nothing" })).body.error === "no_mistakes");
    // a lesson the examiner rejects is revised against the problems; one that fails twice is not shown
    fake.lreview.push({ verdict: "reject", problems: ["The worked example gives 3.0 N but should give 3.0 N east; the direction is missing."] });
    c0 = claudeCalls.length;
    const b2 = await cnew(mk, { studentId: "s1", subject: "Physics", topic: "kin", name: "Motion" });
    const ls = claudeCalls.slice(c0).filter((c) => c.kind === "lesson"), rs = claudeCalls.slice(c0).filter((c) => c.kind === "lreview");
    check("clinic: a rejected lesson is revised against every problem, and the second review knows what was asked", b2.status === 200 && ls.length === 2 && rs.length === 2 &&
      JSON.stringify(ls[1].body.messages).includes("the direction is missing") && JSON.stringify(rs[1].body.messages).includes("This is a revision"), JSON.stringify(b2.body).slice(0, 200));
    fake.lreview.push({ verdict: "reject", problems: ["Wrong."] }, { verdict: "reject", problems: ["Still wrong."] }, { verdict: "reject", problems: ["Wrong again."] });
    const b3 = await cnew(mk, { studentId: "s1", subject: "Physics", topic: "energy", name: "Energy" });
    check("clinic: a lesson that fails its review three times is not shown, and the failure is kept", b3.status === 502 && b3.body.error === "could_not_make" &&
      q("SELECT COUNT(*) AS n FROM practice_failures WHERE source_ref = 'clinic:Physics:energy'")[0].n === 1);
    // Pearson's points and terms: a lesson with no specification point, one using another syllabus's word, and one with
    // drafting left in its worked example are each sent back to be fixed, and none of them is shown
    {
      const en = q("SELECT r.id FROM question_results r JOIN papers p ON p.id = r.paper_id WHERE p.student_id = 's1' AND r.topic = 'energy' AND r.marks_max > r.marks_scored").map((r) => r.id);
      const item = (x) => ({ title: "Work done", pattern: "You use the whole force.", idea: "Work done is force times distance moved in the direction of the force.", example: { question: "A 5.0 N force moves a box 2.0 m. Calculate the work done. (2 marks)", solution: "ΔW = FΔs = 5.0 × 2.0 = 10 J" }, rule: "Use the distance moved in the direction of the force.", refs: en.slice(0, 1), spec: ["17"], ...x });
      fake.lesson.push({ summary: "x", items: [item({ spec: ["99"] })] }, { summary: "x", items: [item({ idea: "The stored energy is the elastic potential energy, found from Young's modulus." })] },
        { summary: "x", items: [item({ example: { question: "A box lands on a roof 3.0 m higher than... (use instead: 2.0 m)", solution: "10 J" } })] });
      c0 = claudeCalls.length;
      const b5 = await cnew(mk, { studentId: "s1", subject: "Physics", topic: "energy", name: "Energy" });
      const l5 = claudeCalls.slice(c0).filter((c) => c.kind === "lesson").map((c) => JSON.stringify(c.body.messages));
      check("clinic: a lesson without specification points, with another syllabus's words, or with drafting left in is sent back each time, and not shown",
        b5.status === 502 && l5.length === 3 && claudeCalls.slice(c0).filter((c) => c.kind === "lreview").length === 0 &&
        l5[1].includes("gives no specification point from the list") && l5[1].includes("Your lesson:") && l5[2].includes("not Pearson's") && l5[2].includes("the Young modulus") && l5[2].includes("elastic strain energy") &&
        q("SELECT reasons FROM practice_failures WHERE source_ref = 'clinic:Physics:energy' ORDER BY rowid DESC LIMIT 1")[0].reasons.includes("drafting notes left in"),
        JSON.stringify([b5.status, l5.map((x) => x.slice(0, 80))]));
    }
    fake.lesson.push({ summary: "x", items: [{ title: "t", pattern: "p", idea: "i", example: { question: "q", solution: "s" }, rule: "r", refs: ["s1:zz#Q99"], spec: ["5"] }] });
    c0 = claudeCalls.length;
    const b4 = await cnew(mk, { studentId: "s1", subject: "Physics", topic: "vec", name: "Vectors" });
    check("clinic: a lesson naming none of her questions is written again", b4.status === 200 && claudeCalls.slice(c0).filter((c) => c.kind === "lesson").length === 2 && JSON.stringify(claudeCalls.slice(c0).filter((c) => c.kind === "lesson")[1].body.messages).includes("names none of the questions"));
    check("clinic: no more than three topics at once", (await cnew(mk, { studentId: "s1", subject: "Physics", topic: "proj", name: "Projectiles" })).body.error === "clinic_active");
    // questions: rising level, only her answers count, a week's wait, then the check
    c0 = claudeCalls.length;
    const n1 = await cnext(mk, cl.id), g1 = claudeCalls.slice(c0).find((c) => c.kind === "gen"), r1 = claudeCalls.slice(c0).find((c) => c.kind === "review");
    check("clinic: the first question targets the first misunderstanding at level 1", n1.status === 200 && n1.body.question.clinic && n1.body.question.clinic.phase === "p" && n1.body.question.clinic.level === 1 &&
      JSON.stringify(g1.body.system).includes("This question is part of a lesson") && JSON.stringify(g1.body.system).includes("Resultant force and acceleration") && JSON.stringify(g1.body.system).includes("Level 1") &&
      JSON.stringify(r1.body.messages).includes("It is set in a lesson") && lostPh.some((x) => x.id === n1.body.question.source), JSON.stringify(n1.body).slice(0, 300));
    check("clinic: asking again before answering gives the same question", (await cnext(mk, cl.id)).body.question.id === n1.body.question.id);
    await pans(parent, { id: n1.body.question.id, value: "0.267", unit: "m s^-2" });
    let L = (await clist(mk)).clinics.find((c) => c.id === cl.id);
    check("clinic: a parent trying a question does not count", L.practised === 0 && L.state === "practise");
    const answer = async (right) => { const n = await cnext(mk, cl.id); await pans(mk, { id: n.body.question.id, value: right ? "0.267" : "1.0", unit: "m s^-2" }); return n.body.question; };
    const lv = [];
    for (let i = 0; i < 3; i++) lv.push((await answer(true)).clinic);
    L = (await clist(mk)).clinics.find((c) => c.id === cl.id);
    const today = L && (await clist(mk)).today, due = today && new Date(Date.parse(today + "T00:00:00Z") + 7 * 864e5).toISOString().slice(0, 10);
    check("clinic: levels rise with each full mark, misunderstandings take turns, then a week's wait", JSON.stringify(lv.map((x) => [x.item, x.level])) === "[[0,1],[1,2],[0,3]]" &&
      L.state === "wait" && L.practised === 3 && L.due === due && L.items.every((i) => i.state === "wait"), JSON.stringify([lv, L && L.state, L && L.due, due]));
    const nd = await cnext(mk, cl.id);
    check("clinic: no check before the week is up", nd.status === 409 && nd.body.error === "clinic_not_due" && nd.body.due === due);
    q(`UPDATE practice_attempts SET created_at = datetime(created_at, '-8 days') WHERE question_id IN (SELECT id FROM practice_questions WHERE clinic_id = '${cl.id}')`);
    L = (await clist(mk)).clinics.find((c) => c.id === cl.id);
    check("clinic: a week later, the check is due on each misunderstanding", L.state === "check" && L.next.phase === "c" && L.next.level === 2 && L.items.every((i) => i.state === "check"));
    const k1 = await answer(false);
    L = (await clist(mk)).clinics.find((c) => c.id === cl.id);
    check("clinic: a missed check sends that misunderstanding back to practise, at exam standard", k1.clinic.phase === "c" && L.items[k1.clinic.item].state === "practise" && L.next.item === k1.clinic.item && L.next.level === 2, JSON.stringify(L.items));
    const p2 = await answer(true), k2 = await answer(true);
    L = (await clist(mk)).clinics.find((c) => c.id === cl.id);
    check("clinic: the other misunderstanding's check secures it; the first waits a week again", p2.clinic.phase === "p" && k2.clinic.phase === "c" && k2.clinic.item !== k1.clinic.item &&
      L.items[k2.clinic.item].state === "secure" && L.items[k1.clinic.item].state === "wait" && L.state === "wait", JSON.stringify(L.items));
    q(`UPDATE practice_attempts SET created_at = datetime(created_at, '-8 days') WHERE question_id IN (SELECT id FROM practice_questions WHERE clinic_id = '${cl.id}')`);
    await answer(true);
    L = (await clist(mk)).clinics.find((c) => c.id === cl.id);
    check("clinic: every misunderstanding checked a week on: the topic is secured", L.state === "secure" && L.securedAt === today && (await cnext(mk, cl.id)).body.error === "clinic_secure");
    check("clinic: its questions are practice questions on the original questions (they count there too)", ((await call("/api/practice?studentId=s1", mk)).body.questions || []).filter((x) => L.questions.some((y) => y.id === x.id)).length === L.questions.length);
    // the tutor on one misunderstanding
    c0 = claudeCalls.length;
    const t1 = await ask(mk, { studentId: "s1", clinic: cl.id + "#1", message: "Why do I resolve first?" });
    const tsys = JSON.stringify((claudeCalls.slice(c0).find((c) => c.kind === "tutor") || { body: {} }).body.system);
    check("clinic: the tutor talks about one misunderstanding with its lesson and her questions", t1.status === 200 && tsys.includes("clear up one misunderstanding") && tsys.includes("Components of a force") && tsys.includes("Resolve before you add") &&
      ((await call("/api/chat/threads?studentId=s1", parent)).body.threads || []).some((t) => t.id === t1.body.threadId && t.context_kind === "clinic" && /^Concept clinic · /.test(t.title)),
      JSON.stringify([t1.status, t1.body.error, String(tsys).slice(0, 120)]));
    check("clinic: a chat on another child's clinic or a bad reference is refused", (await ask(kid, { studentId: "s2", clinic: cl.id + "#0", message: "hi" })).status === 404 && (await ask(mk, { studentId: "s1", clinic: "cl_x#0", message: "hi" })).status === 404);
    // limits: lessons a day; a secured topic can start again with a new lesson
    const again2 = await cnew(mk, { studentId: "s1", subject: "Physics", topic: "force", name: "Forces" });
    check("clinic: a secured topic starts again with a new lesson", again2.status === 200 && !again2.body.reused && again2.body.clinic.id !== cl.id);
    check("clinic: at most four new lessons a day", (await cnew(mk, { studentId: "s1", subject: "Physics", topic: "proj", name: "Projectiles" })).body.error === "clinic_daily");
    await setChat(parent, { studentId: "s1", enabled: false });
    check("clinic: a child needs the tutor switched on", (await cnew(mk, { studentId: "s1", subject: "Physics", topic: "mat", name: "Materials" })).body.error === "chat_off");
  }

  // ---- the study engine (Insights): what a child is entered for, from the database; parents switch the page on for the child ----
  {
    const parent = await token({ email: "parent@test.local" }), kid = await token({ email: "kid@test.local" }), other = await token({ email: "other@test.local" });
    const q = (sql) => JSON.parse(d1(["--json", "--command", sql]).toString())[0].results;
    const putShow = (tok, body) => call("/api/engine/show", tok, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    let g = await call("/api/engine?studentId=s1", parent);
    check("engine: a child with no set-up has no units, and the page is not shown to her", g.status === 200 && Array.isArray(g.body.units) && g.body.units.length === 0 && g.body.show === false);
    d1(["--command", [
      "INSERT INTO enrolments (id, student_id, board, unit, series, exam_date, optional) VALUES ('en1','s1','pearson-ial','WPH11','2027-06','2027-05-07',0),('en2','s1','pearson-ial','WST01','2027-06','2027-05-07',1),('en3','s1','pearson-ial','WCH11','2027-06','2027-05-05',0),('en4','s1','pearson-ial','WMA11','2026-06',NULL,0)",
      "UPDATE enrolments SET status = 'dropped' WHERE id = 'en4'",
    ].join("; ")]);
    g = await call("/api/engine?studentId=s1", parent);
    check("engine: her units come from the database, earliest exam first, without dropped ones", g.status === 200 && g.body.units.map((u) => u.unit).join() === "WCH11,WPH11,WST01" &&
      g.body.units[2].optional === true && g.body.units[0].board === "pearson-ial" && g.body.units[0].exam === "2027-05-05", JSON.stringify(g.body));
    let me = (await call("/api/me", parent)).body.students.find((x) => x.id === "s1");
    check("engine: /api/me says how many units she is entered for, and that she does not see Insights yet", me.engine === 3 && me.insights === false, JSON.stringify(me));
    check("engine: a child cannot switch Insights on for herself", (await putShow(kid, { studentId: "s2", show: true })).status === 403);
    check("engine: another family cannot read her set-up", (await call("/api/engine?studentId=s1", other)).status === 404);
    check("engine: another family's parent cannot switch it", (await putShow(other, { studentId: "s1", show: true })).status === 403);
    const on = await putShow(parent, { studentId: "s1", show: true });
    me = (await call("/api/me", parent)).body.students.find((x) => x.id === "s1");
    const au = q("SELECT detail FROM audit_log WHERE action = 'insights_shown' ORDER BY id DESC LIMIT 1")[0];
    check("engine: a parent switches Insights on for the child, and it is audited", on.status === 200 && on.body.show === true && me.insights === true && au && JSON.parse(au.detail).show === true);
    check("engine: the switch is shown with her set-up", (await call("/api/engine?studentId=s1", parent)).body.show === true);
    await putShow(parent, { studentId: "s1", show: false });
    check("engine: and off again", (await call("/api/me", parent)).body.students.find((x) => x.id === "s1").insights === false);
    check("engine: the engine's files are served to the page", (await fetch(base + "/engine/engine.js")).status === 200 && (await fetch(base + "/engine/boards/pearson-ial-papers.js")).status === 200);
  }
} finally {
  dev.kill();
  fakeClaude.close();
  rmSync(new URL("../.dev.vars", import.meta.url), { force: true });
}
if (failed) { console.log(log.slice(-3000)); process.exit(1); }
console.log("all API checks passed");
