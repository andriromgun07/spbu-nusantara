# SPBU Nusantara — versi Netlify

Game simulator SPBU (HTML) + akun pemain (username + PIN) + skor event yang disimpan di **Netlify Database (Postgres)**.

## Isi folder

| Path | Fungsi |
|---|---|
| `public/index.html` | Game (satu file, tanpa build) |
| `netlify/functions/api.mts` | API `/api/*`: daftar, masuk, simpan progres, kirim skor harian, papan juara, admin |
| `netlify/database/migrations/20261127100000_init_spbu.sql` | Tabel `players`, `sessions`, `saves`, `day_results` — otomatis dijalankan Netlify saat deploy |
| `package.json` | `@netlify/database` (paket ini yang memicu Netlify membuat database) |

## Deploy

Project Netlify sudah dibuat: **spbu-nusantara** (https://spbu-nusantara.netlify.app).

### Opsi A — dari laptop (Netlify CLI)
```bash
cd spbu-nusantara
npm install
npx netlify-cli@latest login
npx netlify-cli@latest link --name spbu-nusantara
npx netlify-cli@latest deploy            # draft dulu: database dibuat & migrasi jalan
npx netlify-cli@latest deploy --prod     # kalau draft OK, rilis ke production
```
Tambahkan `.netlify` ke `.gitignore` (sudah ada).

### Opsi B — lewat GitHub
1. Push folder ini ke repo GitHub (mis. `spbu-nusantara`, boleh private).
2. Netlify → project **spbu-nusantara** → Project configuration → Build & deploy → **Link repository** → pilih repo.
3. Build command kosong, publish directory `public` (sudah diatur di `netlify.toml`).

Setelah deploy, cek log deploy ada tulisan `Netlify Database setup completed` dan migrasi `20261127100000_init_spbu` diterapkan.

## Pengaturan event (Environment variables, scope Functions)

| Key | Default | Keterangan |
|---|---|---|
| `EVENT_NAME` | `Event SPBU Nusantara` | Nama yang tampil di game |
| `EVENT_START` | `2026-11-30T00:00:00+07:00` | Mulai event (WIB) |
| `EVENT_END` | `2026-12-06T23:59:59+07:00` | Akhir event (WIB) |
| `ADMIN_KEY` | *(kosong = fitur admin mati)* | Minimal 12 karakter, tandai sebagai secret |

Nilai env var dibekukan per deploy — setelah mengubahnya, lakukan deploy ulang.

## Aturan skor event
- Setiap kali pemain menyelesaikan 1 hari game (±2 menit), hasilnya disimpan di tabel `day_results`.
- Papan juara = **total pendapatan** semua hari yang selesai di antara `EVENT_START` dan `EVENT_END`. Ada juga papan per **tim/divisi**.
- Sebelum event mulai, skor tetap tersimpan tapi tidak dihitung (mode latihan).
- Server menolak skor tidak wajar (di luar batas) dan hari yang selesai < 100 detik dari hari sebelumnya.
- Catatan jujur: game berjalan di browser, jadi orang yang paham teknis tetap bisa memalsukan skor dalam batas wajar. Untuk hadiah, cek data mentah di tabel `day_results`.

## Admin (butuh `ADMIN_KEY`)
Reset PIN pemain yang lupa:
```bash
curl -X POST https://spbu-nusantara.netlify.app/api/admin/reset-pin \
  -H "x-admin-key: $ADMIN_KEY" -H "content-type: application/json" \
  -d '{"username":"budi","pin":"4321"}'
```
Unduh rekap event (CSV, bisa dibuka di Excel):
```bash
curl -H "x-admin-key: $ADMIN_KEY" https://spbu-nusantara.netlify.app/api/admin/export -o spbu-event.csv
```

## Biaya
Netlify Database memakai kredit plan Netlify (compute & bandwidth; storage saat ini gratis). Untuk event kantor seminggu dengan puluhan pemain, pemakaian kecil, tapi pantau di dashboard Netlify → Usage.
