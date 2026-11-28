// Menguji API dengan Postgres lokal sementara (@netlify/database-dev), tanpa layanan eksternal.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { build } from 'esbuild';
import { NetlifyDB } from '@netlify/database-dev';

const root = new URL('../', import.meta.url);
let ndb, handler;
before(async () => {
  ndb = new NetlifyDB({ logger: () => {} });
  process.env.NETLIFY_DB_URL = await ndb.start();
  await ndb.applyMigrations(new URL('netlify/database/migrations', root).pathname);
  process.env.EVENT_START = new Date(Date.now() - 3600e3).toISOString();
  process.env.EVENT_END = new Date(Date.now() + 86400e3).toISOString();
  process.env.ADMIN_KEY = 'kunci-admin-uji-123';
  mkdirSync(new URL('tests/.tmp', root), { recursive: true });
  const out = new URL('tests/.tmp/api.mjs', root).pathname;
  await build({ entryPoints: [new URL('netlify/functions/api.mts', root).pathname], bundle: true, platform: 'node', format: 'esm', outfile: out, packages: 'external', logLevel: 'silent' });
  handler = (await import(out + '?t=' + Date.now())).default;
});
// Database lokal dibiarkan hidup sampai proses tes selesai (npm test memakai --test-force-exit),
// supaya koneksi pool di dalam fungsi tidak terputus di tengah jalan.
after(() => {});

async function call(method, path, body, token, headers = {}) {
  const r = await handler(new Request('http://x' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }), {});
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { j = t; }
  return [r.status, j];
}

test('daftar, simpan progres v2, kirim hasil hari, papan juara', async () => {
  let [s, j] = await call('POST', '/api/register', { username: 'Dinda', pin: '1234', name: 'Dinda', team: '' });
  assert.equal(s, 201);
  const tok = j.token;
  const save = { v: 2, name: 'Dinda', diff: 'santai', day: 1, money: 16000, xp: 0, level: 1, up: {}, stats: {}, ach: {} };
  [s] = await call('PUT', '/api/save', { save }, tok);
  assert.equal(s, 200);
  [s, j] = await call('GET', '/api/me', null, tok);
  assert.equal(j.save.money, 16000);
  const day = { day: 1, served: 4, goal: 4, income: 98000, xp: 10, perfect: 2, avg: 2.5, level: 2, diff: 'santai', mudik: false };
  [s, j] = await call('POST', '/api/day', day, tok);
  assert.equal(s, 201);
  assert.equal(j.counted, true);
  assert.equal(j.total, 98000);
  assert.equal(j.rank, 1);
  [s, j] = await call('POST', '/api/day', day, tok);
  assert.equal(s, 429, 'hari kedua terlalu cepat ditolak');
  [s, j] = await call('POST', '/api/day', { ...day, income: 99_000_000 }, tok);
  assert.equal(s, 400);
  [s, j] = await call('GET', '/api/leaderboard');
  assert.equal(s, 200);
  assert.equal(j.rows[0].name, 'Dinda');
  assert.equal(j.rows[0].total, 98000);
});

test('login salah memberi pesan jelas, login benar mengembalikan progres', async () => {
  let [s, j] = await call('POST', '/api/login', { username: 'dinda', pin: '0000' });
  assert.equal(s, 401);
  assert.equal(j.error, 'Username atau PIN salah.');
  [s, j] = await call('POST', '/api/login', { username: 'DINDA', pin: '1234' });
  assert.equal(s, 200);
  assert.equal(j.save.money, 16000);
});

test('admin terkunci tanpa kunci yang benar', async () => {
  const [s] = await call('GET', '/api/admin/export', null, null, { 'x-admin-key': 'salah' });
  assert.equal(s, 403);
  const [s2, csv] = await call('GET', '/api/admin/export', null, null, { 'x-admin-key': 'kunci-admin-uji-123' });
  assert.equal(s2, 200);
  assert.match(csv, /dinda/);
});

test('main tanpa PIN: nama + email membuat pemain, nama + email sama melanjutkan progres', async () => {
  let [s, j] = await call('POST', '/api/join', { name: 'Raka', email: ' Ortu.Raka@Gmail.com ', team: 'Kelas 3' });
  assert.equal(s, 201);
  assert.equal(j.created, true);
  assert.equal(j.player.name, 'Raka');
  assert.equal(j.player.email, 'or***@gmail.com', 'email disamarkan');
  const tok = j.token;
  const save = { v: 3, name: 'Raka', diff: 'santai', day: 2, money: 30000, xp: 5, level: 1 };
  [s] = await call('PUT', '/api/save', { save }, tok);
  assert.equal(s, 200);
  // perangkat lain: huruf besar/kecil boleh beda
  [s, j] = await call('POST', '/api/join', { name: 'raka', email: 'ortu.raka@gmail.com' });
  assert.equal(s, 200);
  assert.equal(j.created, false);
  assert.equal(j.save.money, 30000);
  // teman memakai email orang tua yang sama = pemain lain
  [s, j] = await call('POST', '/api/join', { name: 'Bima', email: 'ortu.raka@gmail.com' });
  assert.equal(s, 201);
  assert.equal(j.save, null);
  // validasi
  [s, j] = await call('POST', '/api/join', { name: 'Raka', email: 'bukan-email' });
  assert.equal(s, 400);
  [s, j] = await call('POST', '/api/join', { name: '', email: 'a@b.co' });
  assert.equal(s, 400);
  // akun tanpa PIN tidak bisa dimasuki lewat login PIN
  [s] = await call('POST', '/api/login', { username: 'raka', pin: '1234' });
  assert.equal(s, 401);
});

test('papan juara: email tidak pernah tampil, ada papan latihan sebelum event', async () => {
  const [, a] = await call('POST', '/api/join', { name: 'Sari', email: 'sari@contoh.id' });
  const day = { day: 1, served: 5, goal: 5, income: 120000, xp: 10, perfect: 3, avg: 2.6, level: 2, diff: 'santai', mudik: false };
  let [s, j] = await call('POST', '/api/day', day, a.token);
  assert.equal(s, 201);
  assert.equal(j.period, 'event');
  assert.equal(j.rank, 1, 'Sari 120.000 di atas Dinda 98.000');
  [s, j] = await call('GET', '/api/leaderboard');
  assert.equal(j.period, 'event');
  assert.deepEqual(j.rows.slice(0, 2).map(r => r.name), ['Sari', 'Dinda']);
  assert.equal(j.rows[0].best, 120000);
  assert.ok(!JSON.stringify(j).includes('@'), 'tidak ada email di papan juara');
  [s, j] = await call('GET', '/api/leaderboard?period=latihan');
  assert.equal(s, 200);
  assert.equal(j.period, 'latihan');
  assert.equal(j.rows.length, 0, 'semua skor uji dibuat setelah event mulai');
  const [, csv] = await call('GET', '/api/admin/export', null, null, { 'x-admin-key': 'kunci-admin-uji-123' });
  assert.match(csv, /sari@contoh\.id/, 'panitia tetap bisa melihat email untuk menghubungi pemenang');
});
