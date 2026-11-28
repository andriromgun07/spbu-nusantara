// Memuat public/logic.js (skrip browser biasa) ke dalam konteks terpisah untuk dites.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
export function loadLogic() {
  const code = readFileSync(new URL('../public/logic.js', import.meta.url), 'utf8');
  // dijalankan di realm yang sama supaya array/objek bisa dibandingkan dengan deepEqual
  vm.runInThisContext(code, { filename: 'public/logic.js' });
  return globalThis.SPBU;
}
// rng tetap supaya tes bisa diulang
export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
