import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');

test('skrip di index.html bisa di-parse tanpa error sintaks', () => {
  assert.ok(inline.length > 1000);
  assert.doesNotThrow(() => new Function(inline));
});

test('logic.js dimuat sebelum skrip game', () => {
  assert.ok(html.indexOf('<script src="logic.js"></script>') < html.indexOf('<script>\n{'));
});

test('setiap tombol data-a punya penangan', () => {
  const used = new Set([...inline.matchAll(/data-a="(\w+)"/g)].map(m => m[1]));
  const handled = new Set([...inline.matchAll(/(?:k|a)==='(\w+)'/g)].map(m => m[1]));
  // tombol dengan atribut data lain juga harus ditangani
  for (const attr of ['data-st', 'data-noz', 'data-opt', 'data-scan', 'data-buy', 'data-set', 'data-bt', 'data-del', 'data-d']) {
    if (inline.includes(attr + '="')) assert.ok(inline.includes("closest('[" + attr + "]')"), 'tidak ada penangan untuk ' + attr);
  }
  const missing = [...used].filter(x => !handled.has(x));
  assert.deepEqual(missing, [], 'tombol tanpa penangan: ' + missing.join(', '));
});

test('bahasa antarmuka: tidak ada format uang lama "Rp " dengan spasi', () => {
  assert.ok(!/'Rp\\u00a0'|'Rp '/.test(inline));
  assert.ok(!/toLocaleString\('id-ID'\)/.test(inline), 'format rupiah memakai L.rupiah, bukan toLocaleString');
});

test('ada pengaturan suara dan pengurangan animasi', () => {
  assert.match(inline, /data-set="mute:1"/);
  assert.match(inline, /data-set="calm:1"/);
  assert.match(html, /prefers-reduced-motion/);
});

test('ada dukungan 2.5D: proyeksi isometrik dan kotak 3D', () => {
  assert.match(inline, /const ISO=\(x,y,z=0\)=>/);
  assert.match(inline, /function box\(/);
});

test('masuk tanpa PIN: formulir nama + email, papan juara langsung & tanpa email', () => {
  assert.match(html, /id="je"[^>]*type="email"|type="email"[^>]*id="je"/, 'kolom email');
  assert.match(html, /input\[type=email\]/, 'kolom email diberi gaya');
  assert.match(html, /\/join/, 'memanggil /api/join');
  assert.ok(!/data-a="reg"/.test(html), 'tombol Daftar akun PIN dihapus');
  assert.match(html, /setTimeout\(boardTick,8000\)/, 'papan juara memperbarui diri tiap 8 detik');
  assert.match(html, /data-per="latihan"/, 'ada papan latihan');
});
