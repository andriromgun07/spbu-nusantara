import type { Config, Context } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";

// ---------- konfigurasi event (bisa diubah lewat Environment variables Netlify) ----------
const env = (k: string, d = "") => (globalThis as any).Netlify?.env?.get(k) ?? process.env[k] ?? d;
const EVENT_NAME = () => env("EVENT_NAME", "Event SPBU Nusantara");
const EVENT_START = () => new Date(env("EVENT_START", "2026-11-30T00:00:00+07:00"));
const EVENT_END = () => new Date(env("EVENT_END", "2026-12-06T23:59:59+07:00"));
const SESSION_DAYS = 30;
const MIN_SECONDS_BETWEEN_DAYS = 20; // satu hari = 4–7 pelanggan, paling cepat ±40 detik

let _db: ReturnType<typeof getDatabase> | null = null;
const db = () => (_db ??= getDatabase());

// ---------- util ----------
class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const hashPin = (pin: string, salt: string) => scryptSync(pin, salt, 32).toString("hex");
const cleanText = (v: unknown, max: number) =>
  String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const int = (v: unknown, min: number, max: number, name: string) => {
  const n = Number(v);
  if (!Number.isFinite(n) || Math.round(n) !== n || n < min || n > max) throw new HttpError(400, `Nilai ${name} tidak valid.`);
  return n;
};
const num = (v: unknown, min: number, max: number, name: string) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, `Nilai ${name} tidak valid.`);
  return n;
};
async function body(req: Request) {
  const t = await req.text();
  if (t.length > 40_000) throw new HttpError(413, "Data terlalu besar.");
  try { return t ? JSON.parse(t) : {}; } catch { throw new HttpError(400, "Format data salah."); }
}
function eventInfo() {
  const start = EVENT_START(), end = EVENT_END(), now = new Date();
  const status = now < start ? "upcoming" : now > end ? "ended" : "live";
  return { name: EVENT_NAME(), start: start.toISOString(), end: end.toISOString(), now: now.toISOString(), status };
}
const publicPlayer = (p: any) => ({ id: String(p.id), username: p.username, name: p.display_name, team: p.team });

async function createSession(playerId: number | string) {
  const token = randomBytes(32).toString("base64url");
  const exp = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db().sql`INSERT INTO sessions (token_hash, player_id, expires_at) VALUES (${sha256(token)}, ${playerId}, ${exp.toISOString()})`;
  return token;
}
async function auth(req: Request) {
  const h = req.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!token || token.length > 100) throw new HttpError(401, "Silakan masuk dulu.");
  const rows = await db().sql`
    SELECT p.* FROM sessions s JOIN players p ON p.id = s.player_id
    WHERE s.token_hash = ${sha256(token)} AND s.expires_at > NOW()`;
  if (!rows.length) throw new HttpError(401, "Sesi habis, silakan masuk lagi.");
  return { player: rows[0] as any, tokenHash: sha256(token) };
}

// ---------- handler ----------
async function register(req: Request) {
  const b = await body(req);
  const username = String(b.username ?? "").trim().toLowerCase();
  const pin = String(b.pin ?? "");
  const name = cleanText(b.name, 20);
  const team = cleanText(b.team, 24);
  if (!/^[a-z0-9_.]{3,20}$/.test(username)) throw new HttpError(400, "Username 3–20 karakter: huruf kecil, angka, titik atau garis bawah.");
  if (!/^\d{4,6}$/.test(pin)) throw new HttpError(400, "PIN harus 4–6 angka.");
  if (!name) throw new HttpError(400, "Nama panggilan wajib diisi.");
  const salt = randomBytes(16).toString("hex");
  const rows = await db().sql`
    INSERT INTO players (username, display_name, team, pin_hash, pin_salt)
    VALUES (${username}, ${name}, ${team}, ${hashPin(pin, salt)}, ${salt})
    ON CONFLICT (username) DO NOTHING RETURNING *`;
  if (!rows.length) throw new HttpError(409, "Username sudah dipakai, coba yang lain.");
  const p = rows[0] as any;
  return json({ token: await createSession(p.id), player: publicPlayer(p), save: null, event: eventInfo() }, 201);
}

async function login(req: Request) {
  const b = await body(req);
  const username = String(b.username ?? "").trim().toLowerCase();
  const pin = String(b.pin ?? "");
  const rows = await db().sql`SELECT * FROM players WHERE username = ${username}`;
  const p = rows[0] as any;
  if (!p) throw new HttpError(401, "Username atau PIN salah.");
  if (p.locked_until && new Date(p.locked_until) > new Date())
    throw new HttpError(429, "Terlalu banyak percobaan. Coba lagi 10 menit lagi.");
  const ok = /^\d{4,6}$/.test(pin) &&
    timingSafeEqual(Buffer.from(hashPin(pin, p.pin_salt), "hex"), Buffer.from(p.pin_hash, "hex"));
  if (!ok) {
    await db().sql`
      UPDATE players SET
        failed_logins = CASE WHEN failed_logins + 1 >= 8 THEN 0 ELSE failed_logins + 1 END,
        locked_until = CASE WHEN failed_logins + 1 >= 8 THEN NOW() + INTERVAL '10 minutes' ELSE locked_until END
      WHERE id = ${p.id}`;
    throw new HttpError(401, "Username atau PIN salah.");
  }
  await db().sql`UPDATE players SET failed_logins = 0, locked_until = NULL WHERE id = ${p.id}`;
  await db().sql`DELETE FROM sessions WHERE player_id = ${p.id} AND expires_at < NOW()`;
  const s = await db().sql`SELECT data FROM saves WHERE player_id = ${p.id}`;
  return json({ token: await createSession(p.id), player: publicPlayer(p), save: (s[0] as any)?.data ?? null, event: eventInfo() });
}

async function me(req: Request) {
  const { player } = await auth(req);
  const s = await db().sql`SELECT data FROM saves WHERE player_id = ${player.id}`;
  return json({ player: publicPlayer(player), save: (s[0] as any)?.data ?? null, event: eventInfo() });
}

async function logout(req: Request) {
  const { tokenHash } = await auth(req);
  await db().sql`DELETE FROM sessions WHERE token_hash = ${tokenHash}`;
  return json({ ok: true });
}

async function putSave(req: Request) {
  const { player } = await auth(req);
  const b = await body(req);
  const s = b.save;
  if (!s || typeof s !== "object" || Array.isArray(s)) throw new HttpError(400, "Data progres kosong.");
  const level = int(s.level, 1, 30, "level");
  const xp = int(s.xp, 0, 1_000_000, "xp");
  int(s.day, 1, 100_000, "hari");
  num(s.money, -1e9, 1e12, "kas");
  const data = JSON.stringify(s);
  if (data.length > 30_000) throw new HttpError(413, "Data progres terlalu besar.");
  await db().sql`
    INSERT INTO saves (player_id, data, level, xp, updated_at)
    VALUES (${player.id}, ${data}::jsonb, ${level}, ${xp}, NOW())
    ON CONFLICT (player_id) DO UPDATE SET data = EXCLUDED.data, level = EXCLUDED.level, xp = EXCLUDED.xp, updated_at = NOW()`;
  return json({ ok: true });
}

async function postDay(req: Request) {
  const { player } = await auth(req);
  const b = await body(req);
  const served = int(b.served, 0, 150, "pelanggan");
  const r = {
    day: int(b.day, 1, 100_000, "hari"),
    served,
    goal: int(b.goal, 0, 300, "target"),
    income: int(Math.round(Number(b.income)), -5_000_000, 20_000_000, "pendapatan"),
    xp: int(b.xp, 0, 10_000, "xp"),
    perfect: int(b.perfect, 0, served, "pelanggan pas"),
    avg: num(b.avg, 0, 5, "rata-rata bintang"),
    level: int(b.level, 1, 30, "level"),
    diff: ["santai", "normal", "jago"].includes(b.diff) ? b.diff : "normal",
    mudik: !!b.mudik,
  };
  if (served > 0 && r.income > served * 400_000) throw new HttpError(400, "Skor tidak wajar, tidak dicatat.");
  const last = await db().sql`
    SELECT EXTRACT(EPOCH FROM (NOW() - MAX(created_at)))::float AS secs FROM day_results WHERE player_id = ${player.id}`;
  const secs = (last[0] as any)?.secs;
  if (secs != null && secs < MIN_SECONDS_BETWEEN_DAYS) throw new HttpError(429, "Hari selesai terlalu cepat, skor tidak dicatat.");
  await db().sql`
    INSERT INTO day_results (player_id, day_no, served, goal, income, xp, perfect, avg_stars, level_after, difficulty, mudik)
    VALUES (${player.id}, ${r.day}, ${r.served}, ${r.goal}, ${r.income}, ${r.xp}, ${r.perfect}, ${r.avg.toFixed(2)}, ${r.level}, ${r.diff}, ${r.mudik})`;
  const ev = eventInfo();
  const counted = ev.status === "live";
  const mine = await myStanding(player.id, ev);
  return json({ ok: true, counted, event: ev, ...mine }, 201);
}

async function myStanding(playerId: number | string, ev = eventInfo()) {
  const rows = await db().sql`
    WITH t AS (
      SELECT player_id, SUM(income)::bigint AS total
      FROM day_results WHERE created_at BETWEEN ${ev.start}::timestamptz AND ${ev.end}::timestamptz
      GROUP BY player_id
    )
    SELECT total, (SELECT COUNT(*) + 1 FROM t t2 WHERE t2.total > t.total)::int AS rank, (SELECT COUNT(*) FROM t)::int AS players
    FROM t WHERE player_id = ${playerId}`;
  const m = rows[0] as any;
  return m ? { total: Number(m.total), rank: m.rank, players: m.players } : { total: 0, rank: null, players: null };
}

async function leaderboard() {
  const ev = eventInfo();
  const rows = await db().sql`
    SELECT p.id, p.display_name, p.team, COALESCE(s.level, 1) AS level,
      COUNT(d.id)::int AS days, SUM(d.income)::bigint AS total, MAX(d.income)::bigint AS best,
      SUM(d.perfect)::int AS perfect, SUM(d.served)::int AS served
    FROM day_results d
    JOIN players p ON p.id = d.player_id
    LEFT JOIN saves s ON s.player_id = p.id
    WHERE d.created_at BETWEEN ${ev.start}::timestamptz AND ${ev.end}::timestamptz
    GROUP BY p.id, s.level
    ORDER BY total DESC, best DESC
    LIMIT 100`;
  const teams = await db().sql`
    SELECT p.team, COUNT(DISTINCT p.id)::int AS players, SUM(d.income)::bigint AS total
    FROM day_results d JOIN players p ON p.id = d.player_id
    WHERE p.team <> '' AND d.created_at BETWEEN ${ev.start}::timestamptz AND ${ev.end}::timestamptz
    GROUP BY p.team ORDER BY total DESC LIMIT 30`;
  const count = await db().sql`SELECT COUNT(*)::int AS n FROM players`;
  return json({
    event: ev,
    registered: (count[0] as any).n,
    rows: rows.map((r: any) => ({ id: String(r.id), name: r.display_name, team: r.team, level: r.level, days: r.days,
      total: Number(r.total), best: Number(r.best), perfect: r.perfect, served: r.served })),
    teams: teams.map((t: any) => ({ team: t.team, players: t.players, total: Number(t.total) })),
  });
}

// ---------- admin (butuh ADMIN_KEY di environment variables) ----------
function requireAdmin(req: Request) {
  const key = env("ADMIN_KEY");
  const got = req.headers.get("x-admin-key") || "";
  if (!key || key.length < 12) throw new HttpError(404, "Tidak ditemukan.");
  const a = Buffer.from(sha256(got)), b = Buffer.from(sha256(key));
  if (!timingSafeEqual(a, b)) throw new HttpError(403, "Kunci admin salah.");
}
async function adminResetPin(req: Request) {
  requireAdmin(req);
  const b = await body(req);
  const username = String(b.username ?? "").trim().toLowerCase();
  const pin = String(b.pin ?? "");
  if (!/^\d{4,6}$/.test(pin)) throw new HttpError(400, "PIN baru harus 4–6 angka.");
  const salt = randomBytes(16).toString("hex");
  const rows = await db().sql`
    UPDATE players SET pin_hash = ${hashPin(pin, salt)}, pin_salt = ${salt}, failed_logins = 0, locked_until = NULL
    WHERE username = ${username} RETURNING id`;
  if (!rows.length) throw new HttpError(404, "Username tidak ditemukan.");
  await db().sql`DELETE FROM sessions WHERE player_id = ${(rows[0] as any).id}`;
  return json({ ok: true });
}
async function adminExport(req: Request) {
  requireAdmin(req);
  const ev = eventInfo();
  const rows = await db().sql`
    SELECT p.username, p.display_name, p.team, COALESCE(s.level, 1) AS level,
      COUNT(d.id)::int AS days, COALESCE(SUM(d.income), 0)::bigint AS total, COALESCE(MAX(d.income), 0)::bigint AS best,
      COALESCE(SUM(d.served), 0)::int AS served, COALESCE(SUM(d.perfect), 0)::int AS perfect, p.created_at
    FROM players p
    LEFT JOIN saves s ON s.player_id = p.id
    LEFT JOIN day_results d ON d.player_id = p.id AND d.created_at BETWEEN ${ev.start}::timestamptz AND ${ev.end}::timestamptz
    GROUP BY p.id, s.level ORDER BY total DESC`;
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`;
  const head = "peringkat,username,nama,tim,level,hari_event,total_pendapatan,rekor_harian,pelanggan,pas_banget,daftar\n";
  const csv = head + rows.map((r: any, i: number) =>
    [i + 1, r.username, r.display_name, r.team, r.level, r.days, r.total, r.best, r.served, r.perfect, new Date(r.created_at).toISOString()].map(q).join(",")).join("\n");
  return new Response("﻿" + csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="spbu-event.csv"', "cache-control": "no-store" },
  });
}

const routes: Record<string, (req: Request) => Promise<Response>> = {
  "POST /api/register": register,
  "POST /api/login": login,
  "POST /api/logout": logout,
  "GET /api/me": me,
  "PUT /api/save": putSave,
  "POST /api/day": postDay,
  "GET /api/leaderboard": leaderboard,
  "GET /api/event": async () => json({ event: eventInfo() }),
  "POST /api/admin/reset-pin": adminResetPin,
  "GET /api/admin/export": adminExport,
};

export default async (req: Request, _context: Context) => {
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  const fn = routes[`${req.method} ${path}`];
  if (!fn) return json({ error: "Tidak ditemukan." }, 404);
  try {
    return await fn(req);
  } catch (e: any) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Server sedang bermasalah, coba lagi sebentar." }, 500);
  }
};

export const config: Config = { path: "/api/*" };
