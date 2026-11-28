/* SPBU Nusantara — logika permainan (tanpa tampilan).
   Dipakai oleh index.html lewat window.SPBU, dan oleh tes di folder tests/.
   Semua harga dibuat bulat ribuan supaya hitungannya cocok untuk kelas 3 SD:
   perkalian/pembagian sampai 100, penjumlahan & pengurangan dalam "ribu". */
(function (root) {
  'use strict';

  var SALDO_AWAL = 16000;
  var GAJI = 10000;               // gaji satu karyawan per hari

  /* ---------- format angka ---------- */
  function titik(n) { return String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function rupiah(n) { return (n < 0 ? '-' : '') + 'Rp' + titik(n); }          // 16000 -> "Rp16.000"
  function ribu(n) { return titik(n / 1000) + ' ribu'; }                       // 36000 -> "36 ribu"
  function satuan(n, u) { return n + ' ' + u; }

  /* ---------- acak (bisa diganti rng tetap untuk tes) ---------- */
  function ri(a, b, rng) { return a + Math.floor((rng || Math.random)() * (b - a + 1)); }
  function pick(arr, rng) { return arr[Math.floor((rng || Math.random)() * arr.length)]; }
  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor((rng || Math.random)() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ---------- data ---------- */
  // Harga di game sengaja dibulatkan (bukan harga resmi) supaya mudah dihitung anak.
  var FUELS = {
    b90: { n: 'Bensin 90', s: '90', c: '#157a42', p: 10000, u: 'liter', tier: 1 },
    b92: { n: 'Bensin 92', s: '92', c: '#1a5fb4', p: 12000, u: 'liter', tier: 2 },
    sol: { n: 'Solar', s: 'S', c: '#3d3d3d', p: 7000, u: 'liter', tier: 3 },
    b98: { n: 'Bensin 98', s: '98', c: '#c81e28', p: 14000, u: 'liter', tier: 4 },
    ev: { n: 'Listrik', s: 'EV', c: '#0b7480', p: 2000, u: 'kWh', tier: 4, needs: 'spklu' }
  };
  var VEH = [
    { id: 'bebek', n: 'Motor Bebek', k: 'motor', f: ['b90', 'b92'], tier: 1, max: 4 },
    { id: 'matic', n: 'Motor Matic', k: 'matic', f: ['b90', 'b92'], tier: 1, max: 5 },
    { id: 'mobil', n: 'Mobil Kecil', k: 'car', f: ['b90', 'b92'], tier: 1, max: 5 },
    { id: 'ojol', n: 'Ojek Online', k: 'ojol', f: ['b90', 'b92'], tier: 2, max: 4 },
    { id: 'angkot', n: 'Angkot', k: 'angkot', f: ['b90'], tier: 2, max: 8 },
    { id: 'bajaj', n: 'Bajaj', k: 'bajaj', f: ['b90'], tier: 2, max: 5 },
    { id: 'pickup', n: 'Mobil Bak', k: 'pickup', f: ['sol'], tier: 3, max: 9 },
    { id: 'truk', n: 'Truk', k: 'truck', f: ['sol'], tier: 3, max: 10 },
    { id: 'mpv', n: 'Mobil Keluarga', k: 'mpv', f: ['b92', 'b98'], tier: 3, max: 8 },
    { id: 'bus', n: 'Bus', k: 'bus', f: ['sol'], tier: 4, max: 10 },
    { id: 'sport', n: 'Mobil Sport', k: 'sport', f: ['b98'], tier: 4, max: 6 },
    { id: 'ev', n: 'Mobil Listrik', k: 'ev', f: ['ev'], tier: 4, max: 30, step: 5, needs: 'spklu' }
  ];
  // Jajanan. Nama toko di game dibuat sendiri (bukan merek asli).
  var SHOP_ITEMS = [
    { id: 'kopi', n: 'Kopi Susu', p: 8000, at: 'kopi' },
    { id: 'teh', n: 'Es Teh', p: 4000, at: 'kopi' },
    { id: 'roti', n: 'Roti', p: 5000, at: 'kopi' },
    { id: 'air', n: 'Air Mineral', p: 3000, at: 'mart' },
    { id: 'eskrim', n: 'Es Krim', p: 6000, at: 'mart' },
    { id: 'keripik', n: 'Keripik', p: 2000, at: 'mart' },
    { id: 'susu', n: 'Susu Kotak', p: 5000, at: 'mart' }
  ];
  var DIFF = {
    santai: { n: 'Pemula', d: 'Baru belajar', options: 3, tierStep: 3, tierBonus: 0, smartNozzle: true, len: 170, spawn: 17, pat: 80 },
    normal: { n: 'Biasa', d: 'Sudah lancar', options: 3, tierStep: 2, tierBonus: 0, smartNozzle: false, len: 150, spawn: 14, pat: 60 },
    jago: { n: 'Jago', d: 'Suka tantangan', options: 4, tierStep: 2, tierBonus: 1, smartNozzle: false, len: 150, spawn: 11, pat: 45 }
  };
  var TIER_INFO = {
    1: 'Bensin 90. Soal: menghitung harga.',
    2: 'Bensin 92 datang! Soal baru: menghitung liter dan uang kembalian.',
    3: 'Solar untuk truk dan mobil bak. Angkanya sedikit lebih besar.',
    4: 'Bensin 98 dan bus. Kamu sudah jadi petugas ahli!'
  };
  var STAFF_NAMES = ['Sari', 'Budi', 'Made', 'Ucok', 'Dewi', 'Rina', 'Asep', 'Tono', 'Lia', 'Yusuf', 'Nur', 'Joko'];

  function staffCount(s) { return ['p2', 'p3', 'shop'].filter(function (k) { return s.staff && s.staff[k]; }).length; }
  function wages(s) { return staffCount(s) * GAJI; }

  // Katalog "Bangun & Rekrut". get() = sudah dibeli berapa kali; req() = alasan terkunci ('' = boleh).
  var CATALOG = [
    { id: 'pump2', grp: 'bangun', n: 'Pompa 2', d: 'Jalur pompa kedua. Pelanggan jadi lebih banyak.', costs: [100000], day: 2,
      get: function (s) { return s.build.pumps >= 2 ? 1 : 0; }, apply: function (s) { s.build.pumps = Math.max(s.build.pumps, 2); } },
    { id: 'kopi', grp: 'bangun', n: 'Kedai Kopi', d: 'Jual kopi susu, es teh, dan roti.', costs: [80000], day: 2,
      get: function (s) { return s.build.kopi ? 1 : 0; }, apply: function (s) { s.build.kopi = 1; } },
    { id: 'mart', grp: 'bangun', n: 'Minimarket', d: 'Kedai jadi minimarket: ada air, es krim, keripik, susu.', costs: [200000], day: 4,
      req: function (s) { return s.build.kopi ? '' : 'Bangun Kedai Kopi dulu'; },
      get: function (s) { return s.build.mart ? 1 : 0; }, apply: function (s) { s.build.mart = 1; } },
    { id: 'pump3', grp: 'bangun', n: 'Pompa 3', d: 'Jalur pompa ketiga.', costs: [250000], day: 5,
      req: function (s) { return s.build.pumps >= 2 ? '' : 'Bangun Pompa 2 dulu'; },
      get: function (s) { return s.build.pumps >= 3 ? 1 : 0; }, apply: function (s) { s.build.pumps = 3; } },
    { id: 'spklu', grp: 'bangun', n: 'SPKLU Mobil Listrik', d: 'Mobil listrik bisa datang mengisi daya.', costs: [300000], day: 1, level: 7,
      get: function (s) { return s.build.spklu ? 1 : 0; }, apply: function (s) { s.build.spklu = 1; } },
    { id: 'staffShop', grp: 'rekrut', n: 'Kasir Kedai', d: 'Melayani pembeli jajanan otomatis. Gaji Rp10.000 per hari.', costs: [120000], day: 3, staff: 'shop',
      req: function (s) { return s.build.kopi ? '' : 'Bangun Kedai Kopi dulu'; },
      get: function (s) { return s.staff.shop ? 1 : 0; } },
    { id: 'staffP2', grp: 'rekrut', n: 'Petugas Pompa 2', d: 'Melayani Pompa 2 otomatis. Gaji Rp10.000 per hari.', costs: [150000], day: 3, staff: 'p2',
      req: function (s) { return s.build.pumps >= 2 ? '' : 'Bangun Pompa 2 dulu'; },
      get: function (s) { return s.staff.p2 ? 1 : 0; } },
    { id: 'staffP3', grp: 'rekrut', n: 'Petugas Pompa 3', d: 'Melayani Pompa 3 otomatis. Gaji Rp10.000 per hari.', costs: [200000], day: 5, staff: 'p3',
      req: function (s) { return s.build.pumps >= 3 ? '' : 'Bangun Pompa 3 dulu'; },
      get: function (s) { return s.staff.p3 ? 1 : 0; } },
    { id: 'train', grp: 'rekrut', n: 'Pelatihan Karyawan', d: 'Semua karyawan melayani lebih cepat.', costs: [100000, 200000], day: 4,
      req: function (s) { return staffCount(s) ? '' : 'Rekrut karyawan dulu'; },
      get: function (s) { return s.up.train; }, apply: function (s) { s.up.train++; } },
    { id: 'speed', grp: 'alat', n: 'Pompa Cepat', d: 'Bensin mengalir lebih cepat.', costs: [40000, 80000, 160000], day: 1,
      get: function (s) { return s.up.speed; }, apply: function (s) { s.up.speed++; } },
    { id: 'precise', grp: 'alat', n: 'Nozzle Pintar', d: 'Aliran melambat saat hampir sampai garis target.', costs: [60000], day: 1,
      get: function (s) { return s.up.precise; }, apply: function (s) { s.up.precise = 1; } },
    { id: 'decor', grp: 'alat', n: 'Umbul-umbul & Lampu Hias', d: 'SPBU makin meriah.', costs: [50000, 100000, 200000], day: 1,
      get: function (s) { return s.build.decor; }, apply: function (s) { s.build.decor++; } }
  ];
  function item(id) { for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].id === id) return CATALOG[i]; return null; }
  function itemState(s, it) {
    var l = it.get(s), max = it.costs.length;
    if (l >= max) return { done: true, level: l, max: max };
    var lock = s.day < (it.day || 1) ? 'Buka di Hari ' + it.day : (it.level && s.level < it.level) ? 'Buka di Level ' + it.level : (it.req ? it.req(s) : '');
    return { done: false, level: l, max: max, cost: it.costs[l], lock: lock, afford: s.money >= it.costs[l] };
  }
  function buy(s, id, rng) {
    var it = item(id); if (!it) return { ok: false, reason: 'Barang tidak ada.' };
    var st = itemState(s, it);
    if (st.done) return { ok: false, reason: 'Sudah dibeli.' };
    if (st.lock) return { ok: false, reason: st.lock };
    if (!st.afford) return { ok: false, reason: 'Kas belum cukup.' };
    var before = s.money; s.money -= st.cost;
    var name = null;
    if (it.staff) {
      var used = ['p2', 'p3', 'shop'].map(function (k) { return s.staff[k] && s.staff[k].name; });
      var free = STAFF_NAMES.filter(function (n) { return used.indexOf(n) < 0; });
      name = pick(free.length ? free : STAFF_NAMES, rng);
      s.staff[it.staff] = { name: name, day: s.day };
      s.stats.hired = (s.stats.hired || 0) + 1;
    } else it.apply(s);
    return { ok: true, before: before, cost: st.cost, after: s.money, name: name, item: it };
  }

  /* ---------- level, tingkat, hari ---------- */
  function xpFor(level) { return 5 * level * (level - 1); }      // bintang total untuk mencapai level
  function levelFromXp(xp) { var L = 1; while (L < 30 && xp >= xpFor(L + 1)) L++; return L; }
  function tierFor(level, diff) {
    var d = DIFF[diff] || DIFF.normal;
    return Math.max(1, Math.min(4, 1 + Math.floor((level - 1) / d.tierStep) + d.tierBonus));
  }
  function isMudik(day) { return day % 5 === 0; }
  function dayTarget(s) {
    var t = 50000 + 20000 * s.level + 40000 * (s.build.pumps - 1) + (s.build.kopi ? 20000 : 0) + (s.build.mart ? 20000 : 0);
    return Math.round(t / 10000) * 10000;
  }
  function dayStars(gained, target, avgStars) { return 1 + (gained >= target ? 1 : 0) + (avgStars >= 2.5 ? 1 : 0); }
  function staffServeTime(kind, train) { return (kind === 'shop' ? 6 : 9) / (1 + 0.3 * (train || 0)); }

  /* ---------- tugas pompa ---------- */
  function fuelOpen(id, tier, build) { var f = FUELS[id]; return f.tier <= tier && (!f.needs || !!(build && build[f.needs])); }

  // Urutan melayani seperti di SPBU sungguhan:
  // pilih nozzle → tunjukkan angka nol → hitung (harga / liter) → isi → terima pembayaran.
  function makeTask(o) {
    o = o || {};
    var rng = o.rng || Math.random, level = o.level || 1, diff = o.diff || 'normal', build = o.build || {};
    var kas = o.kas == null ? SALDO_AWAL : o.kas;
    var tier = tierFor(level, diff);
    var pool = VEH.filter(function (v) {
      return v.tier <= tier && (!v.needs || build[v.needs]) && v.f.some(function (id) { return fuelOpen(id, tier, build); });
    });
    var weighted = [];
    pool.forEach(function (v) { weighted.push(v); if (v.tier === tier) weighted.push(v); });
    var T = pick(weighted, rng);
    var fuel = pick(T.f.filter(function (id) { return fuelOpen(id, tier, build); }), rng);
    var F = FUELS[fuel], step = T.step || 1;
    var maxAmt = Math.min(tier === 1 ? 5 : T.max, Math.floor(100000 / F.p));
    var amount = step * ri(1, Math.max(1, Math.floor(maxAmt / step)), rng);
    var total = amount * F.p;
    var kind = tier === 1 ? 'liter' : (rng() < 0.5 ? 'liter' : 'rupiah');
    var pay = makePay(total, tier, kas, rng);
    var steps = ['nozzle', 'zero', kind === 'liter' ? 'total' : 'liter', 'fill', 'pay'];
    var say = kind === 'liter' ? F.n + ', ' + satuan(amount, F.u) + ' ya!' : F.n + ', ' + rupiah(total) + ' ya!';
    return { type: 'pump', veh: T, fuel: fuel, amount: amount, unit: F.u, price: F.p, total: total, kind: kind,
      pay: pay, bill: pay.bill, change: pay.change, steps: steps, say: say, tier: tier };
  }
  // Cara bayar: uang pas, QRIS, atau uang lebih besar (perlu kembalian, tidak melebihi kas).
  function makePay(total, tier, kas, rng) {
    var r = rng();
    if (tier >= 2 && r < 0.12) return { method: 'qris', bill: 0, change: 0 };
    var chance = tier === 1 ? 0.3 : tier === 2 ? 0.5 : 0.6;
    if (rng() < chance) {
      var bills = (tier === 1 ? [20000, 50000] : tier === 2 ? [10000, 20000, 50000] : [10000, 20000, 50000, 100000])
        .filter(function (b) { return b > total && b - total <= kas; });
      if (bills.length) { var b = bills[0]; return { method: 'tunai', bill: b, change: b - total }; }
    }
    return { method: 'pas', bill: 0, change: 0 };
  }

  /* ---------- pesanan kedai kopi / minimarket ---------- */
  function makeShopOrder(o) {
    o = o || {};
    var rng = o.rng || Math.random, build = o.build || {}, tier = tierFor(o.level || 1, o.diff || 'normal');
    var kas = o.kas == null ? SALDO_AWAL : o.kas;
    var avail = SHOP_ITEMS.filter(function (it) { return it.at === 'kopi' ? build.kopi : build.mart; });
    if (!avail.length) avail = SHOP_ITEMS.filter(function (it) { return it.at === 'kopi'; });
    var kinds = Math.min(avail.length, tier === 1 ? ri(1, 2, rng) : ri(1, 3, rng));
    var items = shuffle(avail, rng).slice(0, kinds).map(function (it) {
      return { id: it.id, n: it.n, p: it.p, qty: tier === 1 ? 1 : ri(1, 2, rng) };
    });
    var total = items.reduce(function (a, it) { return a + it.p * it.qty; }, 0);
    var pay = makePay(total, Math.max(tier, 2), kas, rng);
    if (pay.method === 'qris' && tier === 1) pay = { method: 'pas', bill: 0, change: 0 };
    var say = 'Saya mau ' + items.map(function (it) { return (it.qty > 1 ? it.qty + ' ' : '') + it.n; }).join(' dan ') + '.';
    return { type: 'shop', items: items, total: total, pay: pay, bill: pay.bill, change: pay.change,
      steps: ['scan', 'stotal', 'pay'], say: say, tier: tier };
  }

  /* ---------- soal ---------- */
  function options(answer, cands, n, rng) {
    var seen = {}; seen[answer] = 1;
    var pool = [];
    shuffle(cands, rng).forEach(function (x) { if (x > 0 && !seen[x]) { seen[x] = 1; pool.push(x); } });
    return shuffle([answer].concat(pool.slice(0, n - 1)), rng);
  }
  function itemText(it) { return (it.qty > 1 ? it.qty + ' × ' : '') + it.n + ' ' + rupiah(it.p); }

  function makeQuestion(task, kind, n, rng) {
    n = n || 3; rng = rng || Math.random;
    var t = task.total;
    if (kind === 'total') {
      var F = FUELS[task.fuel], p = task.price, u = task.unit, a = task.amount, pr = p / 1000;
      var add = a <= 5 ? ' Atau tambahkan: ' + Array(a).fill(pr).join(' + ') + '.' : '';
      return { kind: kind, unit: 'rp', answer: t,
        text: 'Pelanggan bertanya: ' + satuan(a, u) + ' ' + F.n + ' berapa harganya?',
        info: 'Harga 1 ' + u + ' = ' + rupiah(p),
        options: options(t, [t + p, t - p, t + 2000, t - 2000, t + 2 * p, t + 1000], n, rng),
        hint: 'Kalikan harga 1 ' + u + ' dengan ' + a + ': ' + pr + ' ribu × ' + a + ' = ?' + add,
        explain: pr + ' ribu × ' + a + ' = ' + ribu(t) + ', jadi harganya ' + rupiah(t) + '.' };
    }
    if (kind === 'liter') {
      var F2 = FUELS[task.fuel], p2 = task.price, u2 = task.unit, a2 = task.amount, pr2 = p2 / 1000;
      var st = u2 === 'kWh' ? 5 : 1;
      return { kind: kind, unit: u2, answer: a2,
        text: 'Uang ' + rupiah(t) + ' dapat berapa ' + u2 + ' ' + F2.n + '? Atur pompanya!',
        info: 'Harga 1 ' + u2 + ' = ' + rupiah(p2),
        options: options(a2, [a2 + st, a2 - st, a2 + 2 * st, a2 - 2 * st, a2 + 3 * st], n, rng),
        hint: 'Hitung loncat ' + pr2 + '-an sampai ' + (t / 1000) + ': ' + pr2 + ', ' + (pr2 * 2) + ', … Berapa kali loncatnya?',
        explain: (t / 1000) + ' ribu ÷ ' + pr2 + ' ribu = ' + a2 + ', jadi dapat ' + satuan(a2, u2) + '.' };
    }
    if (kind === 'stotal') {
      var parts = []; task.items.forEach(function (it) { for (var i = 0; i < it.qty; i++) parts.push(it.p / 1000); });
      var big = Math.max.apply(null, task.items.map(function (it) { return it.p; }));
      return { kind: kind, unit: 'rp', answer: t,
        text: 'Berapa total belanjanya?',
        info: task.items.map(itemText).join(' + '),
        options: options(t, [t + 1000, t - 1000, t + 2000, t - 2000, t + big, t - big], n, rng),
        hint: 'Jumlahkan satu per satu: ' + parts.join(' ribu + ') + ' ribu = ?',
        explain: parts.join(' + ') + ' = ' + ribu(t) + ', jadi totalnya ' + rupiah(t) + '.' };
    }
    // kembalian
    var ch = task.change, b = task.bill;
    return { kind: 'change', unit: 'rp', answer: ch,
      text: 'Pelanggan membayar ' + rupiah(b) + '. Berapa uang kembaliannya?',
      info: 'Harga = ' + rupiah(t),
      options: options(ch, [ch + 1000, ch - 1000, ch + 2000, ch - 2000, ch + 5000, ch - 5000, ch + 10000, t], n, rng),
      hint: 'Kembalian = uang yang dibayar − harga = ' + (b / 1000) + ' ribu − ' + (t / 1000) + ' ribu.',
      explain: (b / 1000) + ' ribu − ' + (t / 1000) + ' ribu = ' + ribu(ch) + ', jadi kembaliannya ' + rupiah(ch) + '.' };
  }
  function formatAnswer(q, v) { return q.unit === 'rp' ? rupiah(v) : satuan(v, q.unit); }

  /* ---------- mengisi ---------- */
  function fillTolerance(target) { return Math.max(0.1, target * 0.05); }
  function fillRate(target, filled, speedLv, smart) {
    var r = Math.max(target / 2.6, 0.9) * (1 + 0.3 * (speedLv || 0));
    if (smart && filled >= target * 0.82 && filled < target) r *= 0.3;
    return r;
  }
  function fillCap(target) { return target * 1.12 + 0.2; }       // pompa berhenti sendiri di sini
  function fillResult(filled, target) {
    var tol = fillTolerance(target);
    if (filled < target - tol) return 'kurang';
    if (filled > target + tol) return 'lebih';
    return 'pas';
  }

  /* ---------- nilai & uang ---------- */
  function starsFor(mistakes) { return Math.max(1, 3 - mistakes); }
  function extrasFor(o) {
    var list = [];
    if (o.pas) list.push({ label: 'tip karena isi pas', amount: 1000 });
    if (o.fast) list.push({ label: 'tip karena cepat', amount: 1000 });
    return list;
  }
  function payment(kas, total, extras) {
    var add = total + (extras || []).reduce(function (x, e) { return x + e.amount; }, 0);
    return { before: kas, total: total, extras: extras || [], add: add, after: kas + add };
  }

  /* ---------- simpanan ---------- */
  function newSave(name, diff) {
    return { v: 3, name: String(name || 'Pemain').slice(0, 20), diff: DIFF[diff] ? diff : 'santai', day: 1, money: SALDO_AWAL,
      xp: 0, level: 1, tut: false,
      build: { pumps: 1, kopi: 0, mart: 0, spklu: 0, decor: 0 },
      staff: { p2: null, p3: null, shop: null },
      up: { speed: 0, precise: 0, train: 0 },
      stats: { served: 0, correct: 0, wrong: 0, pas: 0, kemb: 0, rounds: 0, streak: 0, bestStreak: 0, best: 0, perfectDays: 0, retryRight: 0, shop: 0, hired: 0 },
      ach: {}, updated: Date.now() };
  }
  // Simpanan versi lama dimulai ulang dengan saldo Rp16.000 (nama & tingkat tetap).
  function normSave(s) {
    if (!s || typeof s !== 'object') return newSave('Pemain', 'santai');
    var b = newSave(s.name, s.diff);
    if (s.v !== 3) return b;
    var o = Object.assign(b, s);
    var d = newSave();
    o.build = Object.assign(d.build, s.build || {});
    o.staff = Object.assign(d.staff, s.staff || {});
    o.up = Object.assign(d.up, s.up || {});
    o.stats = Object.assign(d.stats, s.stats || {});
    o.ach = Object.assign({}, s.ach || {});
    o.money = Number.isFinite(+o.money) ? +o.money : SALDO_AWAL;
    o.xp = Math.max(0, +o.xp || 0);
    o.level = levelFromXp(o.xp);
    o.build.pumps = Math.max(1, Math.min(3, +o.build.pumps || 1));
    return o;
  }
  var ACH = [
    { id: 'first', n: 'Pelanggan Pertama', test: function (s) { return s.stats.served >= 1; } },
    { id: 'streak5', n: 'Jago Hitung', test: function (s) { return s.stats.bestStreak >= 5; } },
    { id: 'pas3', n: 'Isi Pas', test: function (s) { return s.stats.pas >= 3; } },
    { id: 'kemb5', n: 'Raja Kembalian', test: function (s) { return s.stats.kemb >= 5; } },
    { id: 'effort', n: 'Pantang Menyerah', test: function (s) { return s.stats.retryRight >= 1; } },
    { id: 'barista', n: 'Barista Cilik', test: function (s) { return s.stats.shop >= 5; } },
    { id: 'hire', n: 'Bos Kecil', test: function (s) { return s.stats.hired >= 1; } },
    { id: 'perfect', n: 'Hari Sempurna', test: function (s) { return s.stats.perfectDays >= 1; } },
    { id: 'pump3', n: 'Tiga Pompa', test: function (s) { return s.build.pumps >= 3; } },
    { id: 'rajin', n: 'Rajin Bekerja', test: function (s) { return s.stats.rounds >= 5; } },
    { id: 'ahli', n: 'Petugas Ahli', test: function (s) { return s.level >= 7; } }
  ];
  function evaluateAchievements(s, now) {
    var got = [];
    ACH.forEach(function (a) { if (!s.ach[a.id] && a.test(s)) { s.ach[a.id] = now || Date.now(); got.push(a); } });
    return got;
  }

  root.SPBU = { SALDO_AWAL: SALDO_AWAL, GAJI: GAJI, titik: titik, rupiah: rupiah, ribu: ribu, FUELS: FUELS, VEH: VEH, SHOP_ITEMS: SHOP_ITEMS,
    DIFF: DIFF, TIER_INFO: TIER_INFO, CATALOG: CATALOG, STAFF_NAMES: STAFF_NAMES, ACH: ACH,
    item: item, itemState: itemState, buy: buy, staffCount: staffCount, wages: wages,
    xpFor: xpFor, levelFromXp: levelFromXp, tierFor: tierFor, isMudik: isMudik, dayTarget: dayTarget, dayStars: dayStars, staffServeTime: staffServeTime,
    fuelOpen: fuelOpen, makeTask: makeTask, makeShopOrder: makeShopOrder, makeQuestion: makeQuestion, formatAnswer: formatAnswer,
    fillRate: fillRate, fillCap: fillCap, fillTolerance: fillTolerance, fillResult: fillResult,
    starsFor: starsFor, extrasFor: extrasFor, payment: payment, newSave: newSave, normSave: normSave, evaluateAchievements: evaluateAchievements,
    shuffle: shuffle, pick: pick, ri: ri };
})(typeof window !== 'undefined' ? window : globalThis);
