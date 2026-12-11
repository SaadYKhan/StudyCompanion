// Photos of exam questions that a child adds to Fix my mistakes.
//
// The child picks a photo of a marked paper in the browser and draws a box around each question. Only the
// part inside the box is uploaded, already shrunk to a JPEG of about 100-300 KB; the whole page never leaves
// the device. Photos are kept in D1 (as base64 text) with the child they belong to, and follow the same
// rules as progress: a child sees and changes only their own, a parent their children's.
//
//   POST   /api/photos?studentId=…   the image bytes as the body (image/jpeg, image/png or image/webp)
//   GET    /api/photos/:id           the image
//   DELETE /api/photos/:id           remove it (done when the question is deleted)
//
// A photo can also belong to a question on a marked paper (question_results.extra = {"img": id}); those are
// added when a paper is marked from photos. A photo that no saved or marked question points to is removed by
// the nightly clean-up after two days.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export const MAX_BYTES = 700_000;   // one cropped question; the page sends about 100-300 KB
export const MAX_PER_CHILD = 300;
const TYPES = ["image/jpeg", "image/png", "image/webp"];
const canWrite = (s) => s && (s.role === "parent" || s.role === "student");

// What the first bytes say the file is (the content-type header alone is not trusted).
function sniff(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}
function toB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64) {
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
const dim = (v) => { const n = Math.round(Number(v)); return n > 0 && n < 20000 ? n : null; };

export async function route(env, who, request, path, url) {
  const method = request.method;
  if (path === "/api/photos" && method === "POST") return upload(env, who, request, url);
  const m = /^\/api\/photos\/(ph_[a-f0-9]{16})$/.exec(path);
  if (m && method === "GET") return read(env, who, m[1]);
  if (m && method === "DELETE") return remove(env, who, m[1]);
  return null;
}

async function upload(env, who, request, url) {
  const s = who.byId[url.searchParams.get("studentId")];
  if (!s) return json({ error: "not_your_child" }, 403);
  if (!canWrite(s)) return json({ error: "read_only" }, 403);
  const declared = String(request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!TYPES.includes(declared)) return json({ error: "not_an_image" }, 415);
  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_BYTES) return json({ error: "too_large", max: MAX_BYTES }, 413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (!bytes.length) return json({ error: "empty" }, 400);
  if (bytes.length > MAX_BYTES) return json({ error: "too_large", max: MAX_BYTES }, 413);
  const mime = sniff(bytes);
  if (!mime) return json({ error: "not_an_image" }, 415);
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM photos WHERE student_id = ?").bind(s.id).first();
  if (n.n >= MAX_PER_CHILD) return json({ error: "too_many_photos", max: MAX_PER_CHILD }, 409);
  const id = "ph_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  await env.DB.prepare(`INSERT INTO photos (id, student_id, added_by, mime, bytes, width, height, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, s.id, who.user.id, mime, bytes.length, dim(url.searchParams.get("w")), dim(url.searchParams.get("h")), toB64(bytes)).run();
  return json({ ok: true, id, bytes: bytes.length });
}

async function read(env, who, id) {
  const row = await env.DB.prepare("SELECT student_id, mime, data FROM photos WHERE id = ?").bind(id).first();
  if (!row || !who.byId[row.student_id]) return json({ error: "not_found" }, 404);
  return new Response(fromB64(row.data), {
    headers: {
      "content-type": row.mime,
      "cache-control": "private, max-age=31536000, immutable",   // a photo never changes; a new crop gets a new id
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "content-disposition": "inline",
    },
  });
}

async function remove(env, who, id) {
  const row = await env.DB.prepare("SELECT student_id FROM photos WHERE id = ?").bind(id).first();
  if (!row) return json({ ok: true, gone: true });
  const s = who.byId[row.student_id];
  if (!s) return json({ error: "not_found" }, 404);
  if (!canWrite(s)) return json({ error: "read_only" }, 403);
  await env.DB.prepare("DELETE FROM photos WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

// For the tutor: the photo of a question, if it is this child's.
export async function forTutor(env, studentId, id) {
  if (!/^ph_[a-f0-9]{16}$/.test(String(id || ""))) return null;
  const row = await env.DB.prepare("SELECT mime, data FROM photos WHERE id = ? AND student_id = ?").bind(id, studentId).first();
  return row ? { mime: row.mime, data: row.data } : null;
}

// Nightly: remove photos older than two days that no saved question uses (an upload whose question was
// never saved, or a question deleted on a device that was offline).
export async function cleanup(env) {
  const kids = (await env.DB.prepare(
    "SELECT DISTINCT student_id FROM photos WHERE created_at < datetime('now', '-2 days')").all()).results;
  for (const k of kids) {
    const p = await env.DB.prepare("SELECT value FROM progress WHERE student_id = ? AND kind = 'myq'").bind(k.student_id).first();
    let used;
    try { used = new Set((JSON.parse(p ? p.value : "[]") || []).map((q) => q && q.img).filter(Boolean)); }
    catch { continue; }   // can't read the saved questions: delete nothing for this child
    // photos of questions on marked papers (question_results.extra = {"img": …}) are in use too
    const marked = (await env.DB.prepare(
      "SELECT r.extra FROM question_results r JOIN papers pa ON pa.id = r.paper_id WHERE pa.student_id = ? AND r.extra LIKE '%\"img\"%'").bind(k.student_id).all()).results;
    let bad = false;
    for (const r of marked) { try { const id = (JSON.parse(r.extra) || {}).img; if (id) used.add(id); } catch { bad = true; } }
    if (bad) continue;
    const old = (await env.DB.prepare(
      "SELECT id FROM photos WHERE student_id = ? AND created_at < datetime('now', '-2 days')").bind(k.student_id).all()).results;
    const gone = old.map((r) => r.id).filter((id) => !used.has(id));
    if (gone.length) await env.DB.batch(gone.map((id) => env.DB.prepare("DELETE FROM photos WHERE id = ?").bind(id)));
  }
}
