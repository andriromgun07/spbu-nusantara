import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadLogic, seeded } from './_load.mjs';
const L = loadLogic();
const B0 = { pumps: 1, kopi: 0, mart: 0, spklu: 0, decor: 0 };

test('saldo awal tepat Rp16.000 dan format rupiah konsisten', () => {
  assert.equal(L.SALDO_AWAL, 16000);
  assert.equal(L.rupiah(16000), 'Rp16.000');
  assert.equal(L.rupiah(0), 'Rp0');
  assert.equal(L.rupiah(1234567), 'Rp1.234.567');
  assert.equal(L.rupiah(-5000), '-Rp5.000');
  assert.equal(L.ribu(36000), '36 ribu');
  const s = L.newSave('Dinda', 'santai');
  assert.equal(s.money, 16000);
  assert.equal(s.build.pumps, 1, 'mulai dengan satu pompa');
  assert.equal(L.staffCount(s), 0, 'mulai tanpa karyawan');
});

test('tugas pompa: urutan seperti SPBU asli dan angka ramah kelas 3', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const rng = seeded(seed);
    for (const diff of ['santai', 'normal', 'jago']) for (const level of [1, 3, 5, 7, 12]) {
      const kas = [16000, 30000, 200000][seed % 3];
      const build = seed % 2 ? { ...B0, spklu: 1 } : B0;
      const t = L.makeTask({ level, diff, kas, build, rng });
      assert.ok(Number.isInteger(t.amount) && t.amount >= 1);
      assert.equal(t.total, t.amount * t.price);
      assert.equal(t.total % 1000, 0);
      assert.ok(t.total <= 100000);
      assert.ok(t.veh.f.includes(t.fuel));
      assert.deepEqual([...t.steps], ['nozzle', 'zero', t.kind === 'liter' ? 'total' : 'liter', 'fill', 'pay']);
      if (t.pay.method === 'tunai') {
        assert.ok(t.bill > t.total && t.change === t.bill - t.total && t.change <= kas);
      } else assert.equal(t.bill, 0);
      if (t.tier === 1) { assert.equal(t.fuel, 'b90'); assert.equal(t.kind, 'liter'); assert.ok(t.amount <= 5); assert.notEqual(t.pay.method, 'qris'); }
      if (t.fuel === 'ev') assert.ok(build.spklu);
    }
  }
});

test('pesanan kedai & minimarket: barang sesuai bangunan, total dijumlah benar', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const rng = seeded(seed);
    for (const build of [{ ...B0, kopi: 1 }, { ...B0, kopi: 1, mart: 1 }]) for (const level of [1, 5]) {
      const o = L.makeShopOrder({ level, diff: 'normal', kas: 50000, build, rng });
      assert.ok(o.items.length >= 1 && o.items.length <= 3);
      assert.equal(o.total, o.items.reduce((a, it) => a + it.p * it.qty, 0));
      assert.ok(o.total <= 40000, 'belanja jajan tidak terlalu besar');
      assert.deepEqual([...o.steps], ['scan', 'stotal', 'pay']);
      if (!build.mart) assert.ok(o.items.every(it => ['kopi', 'teh', 'roti'].includes(it.id)), 'kedai kopi hanya jual kopi, teh, roti');
      if (o.pay.method === 'tunai') assert.ok(o.change > 0 && o.change <= 50000);
      const q = L.makeQuestion(o, 'stotal', 3, rng);
      assert.equal(q.answer, o.total);
      assert.ok(q.options.includes(o.total) && new Set(q.options).size === 3);
    }
  }
});

test('soal: pilihan unik, ada jawaban benar, petunjuk & penjelasan', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const rng = seeded(seed);
    const t = L.makeTask({ level: 7, diff: 'normal', kas: 200000, build: B0, rng });
    const kinds = ['total', 'liter'].concat(t.bill ? ['change'] : []);
    for (const k of kinds) for (const n of [3, 4]) {
      const q = L.makeQuestion(t, k, n, rng);
      assert.equal(q.options.length, n);
      assert.equal(new Set(q.options).size, n);
      assert.ok(q.options.includes(q.answer) && q.options.every(x => x > 0));
      assert.equal(q.answer, k === 'total' ? t.total : k === 'liter' ? t.amount : t.change);
      assert.ok(q.explain.includes(L.formatAnswer(q, q.answer)));
    }
  }
});

test('contoh hitungan nyata', () => {
  const t = { fuel: 'b92', amount: 3, unit: 'liter', price: 12000, total: 36000, bill: 50000, change: 14000 };
  assert.match(L.makeQuestion(t, 'total', 3, seeded(1)).explain, /12 ribu × 3 = 36 ribu/);
  assert.match(L.makeQuestion(t, 'liter', 3, seeded(2)).explain, /36 ribu ÷ 12 ribu = 3/);
  assert.equal(L.makeQuestion(t, 'change', 3, seeded(3)).answer, 14000);
  const o = { items: [{ id: 'kopi', n: 'Kopi Susu', p: 8000, qty: 1 }, { id: 'roti', n: 'Roti', p: 5000, qty: 2 }], total: 18000 };
  const q = L.makeQuestion(o, 'stotal', 3, seeded(4));
  assert.equal(q.info, 'Kopi Susu Rp8.000 + 2 × Roti Rp5.000');
  assert.match(q.hint, /8 ribu \+ 5 ribu \+ 5 ribu/);
  assert.match(q.explain, /= 18 ribu/);
});

test('mulai sendiri, karyawan baru bisa direkrut setelah beberapa hari', () => {
  const s = L.newSave('Raka', 'santai');
  s.money = 1000000;
  assert.equal(L.buy(s, 'staffP2').ok, false, 'hari 1 belum bisa rekrut');
  assert.match(L.itemState(s, L.item('pump2')).lock, /Hari 2/);
  s.day = 2;
  assert.equal(L.buy(s, 'pump2').ok, true);
  assert.equal(L.buy(s, 'kopi').ok, true);
  assert.equal(L.buy(s, 'staffP2').ok, false, 'hari 2 belum bisa rekrut');
  s.day = 3;
  const r = L.buy(s, 'staffP2', seeded(9));
  assert.equal(r.ok, true);
  assert.ok(L.STAFF_NAMES.includes(r.name));
  assert.equal(s.staff.p2.name, r.name);
  assert.equal(r.after, r.before - r.cost, 'kas berkurang sesuai harga');
  const k = L.buy(s, 'staffShop', seeded(10));
  assert.notEqual(k.name, r.name, 'nama karyawan tidak kembar');
  assert.equal(L.staffCount(s), 2);
  assert.equal(L.wages(s), 20000);
  assert.equal(L.buy(s, 'staffP3').ok, false, 'perlu pompa 3 dulu');
  const poor = L.newSave('X', 'santai'); poor.day = 5;
  assert.equal(L.buy(poor, 'pump2').reason, 'Kas belum cukup.');
  assert.equal(poor.money, 16000, 'kas tidak berubah kalau gagal');
});

test('target harian, bintang hari, dan waktu kerja karyawan', () => {
  const s = L.newSave('A', 'santai');
  assert.equal(L.dayTarget(s), 70000);
  s.build.pumps = 2; s.build.kopi = 1;
  assert.equal(L.dayTarget(s), 130000);
  assert.equal(L.dayStars(50000, 70000, 2.0), 1);
  assert.equal(L.dayStars(80000, 70000, 2.0), 2);
  assert.equal(L.dayStars(80000, 70000, 2.8), 3);
  assert.ok(L.staffServeTime('pump', 2) < L.staffServeTime('pump', 0), 'pelatihan membuat karyawan lebih cepat');
});

test('tingkat kesulitan naik bertahap', () => {
  assert.equal(L.tierFor(1, 'santai'), 1);
  assert.equal(L.tierFor(4, 'santai'), 2);
  assert.equal(L.tierFor(3, 'normal'), 2);
  assert.equal(L.tierFor(7, 'normal'), 4);
  assert.equal(L.tierFor(1, 'jago'), 2);
  assert.equal(L.levelFromXp(10), 2);
});

test('bintang tidak pernah nol, kas dijumlah benar', () => {
  assert.deepEqual([0, 1, 2, 9].map(L.starsFor), [3, 2, 1, 1]);
  const ex = L.extrasFor({ pas: true, fast: true });
  assert.deepEqual(ex.map(e => e.amount), [1000, 1000]);
  const p = L.payment(16000, 20000, ex);
  assert.deepEqual([p.before, p.add, p.after], [16000, 22000, 38000]);
});

test('mengisi: pas, kurang, lebih, nozzle pintar melambat', () => {
  assert.equal(L.fillResult(3, 3), 'pas');
  assert.equal(L.fillResult(2.5, 3), 'kurang');
  assert.equal(L.fillResult(3.4, 3), 'lebih');
  assert.ok(L.fillRate(5, 4.5, 0, true) < L.fillRate(5, 4.5, 0, false));
  assert.ok(L.fillCap(3) > 3 + L.fillTolerance(3));
});

test('simpanan lama dimulai ulang dengan Rp16.000, simpanan v3 dipertahankan', () => {
  const old = L.normSave({ v: 2, name: 'Budi', diff: 'normal', money: 900000, xp: 400 });
  assert.equal(old.money, 16000);
  assert.equal(old.name, 'Budi');
  assert.equal(old.build.pumps, 1);
  const cur = L.normSave({ v: 3, name: 'Sari', diff: 'santai', money: 52000, xp: 31, build: { pumps: 2, kopi: 1 }, staff: { p2: { name: 'Made' } } });
  assert.equal(cur.money, 52000);
  assert.equal(cur.level, 3);
  assert.equal(cur.build.pumps, 2);
  assert.equal(cur.build.mart, 0);
  assert.equal(cur.staff.p2.name, 'Made');
  assert.equal(cur.staff.shop, null);
});

test('pencapaian diberikan sekali saja', () => {
  const s = L.newSave('A', 'santai');
  s.stats.served = 1;
  assert.deepEqual(L.evaluateAchievements(s, 1).map(x => x.id), ['first']);
  assert.equal(L.evaluateAchievements(s, 2).length, 0);
  s.stats.hired = 1;
  assert.deepEqual(L.evaluateAchievements(s, 3).map(x => x.id), ['hire']);
});
