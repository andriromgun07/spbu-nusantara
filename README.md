# SPBU Nusantara — versi Netlify

Game edukasi SPBU untuk anak (sasaran utama kelas 3 SD) yang juga seru untuk orang dewasa: pemain menjadi petugas SPBU cilik, memilih nozzle, mengisi sampai garis target, lalu menghitung harga, jumlah liter, atau uang kembalian. Pemain masuk cukup dengan **nama + email** (tanpa password) dan skornya tersimpan di **Netlify Database (Postgres)** untuk papan juara.

## Cara bermain (ringkas)
- Tampilan 2,5D isometrik di kanvas (tanpa library 3D), jadi tetap ringan di HP.
- Kas awal **Rp16.000**, mulai sendirian dengan **1 pompa**. Satu hari = jam 06.00–21.00 (±2,5–3 menit). Pelanggan datang terus; mereka tidak pernah pergi karena menunggu, tapi pelanggan yang dilayani cepat memberi tip.
- Urutan melayani seperti SPBU asli: **pilih nozzle → tekan 0 ("Dimulai dari nol ya!") → hitung harga / atur liter → tahan tombol ISI → terima uang (uang pas, QRIS, atau hitung kembalian)**.
- Hari 2: bisa membangun **Pompa 2** dan **Kedai Kopi** (pindai barang → hitung total → terima uang). Hari 3: **rekrut karyawan** (petugas pompa, kasir kedai) yang melayani otomatis, gaji Rp10.000/hari dibayar saat tutup. Hari 4: Minimarket & pelatihan karyawan. Hari 5: Pompa 3. Level 7: SPKLU.
- Salah? Muncul petunjuk dan boleh mencoba lagi; setelah 2 kali salah, cara menghitungnya ditunjukkan. Bintang 1–3 per pelanggan (tidak pernah 0).
- Harga dibulatkan untuk kelas 3: Bensin 90 Rp10.000, Bensin 92 Rp12.000, Solar Rp7.000, Bensin 98 Rp14.000, listrik Rp2.000/kWh, jajanan Rp2.000–Rp8.000. Nama toko di game dibuat sendiri (bukan merek asli).
- `?uji=1` di alamat membuat satu hari hanya 40 detik (dipakai untuk pengujian).

## Isi folder

| Path | Fungsi |
|---|---|
| `public/index.html` | Tampilan & alur game (kanvas 2D, tanpa build) |
| `public/logic.js` | Logika permainan tanpa tampilan: tugas, soal, petunjuk, bintang, level, pencapaian, saldo awal |
| `tests/*.test.mjs` | Tes otomatis (`npm test`) |
| `netlify/functions/api.mts` | API `/api/*`: masuk nama + email (`/api/join`), akun PIN lama, simpan progres, kirim skor harian, papan juara, admin |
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

## Masuk tanpa password (nama + email)
- Pemain baru mengisi nama panggilan, email, dan tim/kelas (boleh kosong). Anak-anak memakai email orang tua.
- Nama + email yang sama (huruf besar/kecil tidak berpengaruh) = pemain yang sama, jadi progres bisa dilanjutkan di HP lain.
- Satu email boleh dipakai sampai 8 pemain dengan nama berbeda (misalnya anak dan teman-temannya).
- Email tidak pernah tampil di papan juara; hanya panitia yang melihatnya lewat CSV admin.
- Satu HP bisa menyimpan beberapa pemain ("Pilih pemain"), jadi anak dan teman bisa bergantian. "Lepas" hanya menghapus pemain dari HP itu, bukan dari server.
- Akun lama (username + PIN) masih bisa masuk lewat tautan "Akun PIN lama".
- Konsekuensi: siapa pun yang tahu nama + email seseorang bisa memakai akunnya. Cukup untuk event internal; jangan dipakai untuk hal penting.

## Aturan skor event
- Setiap kali pemain menyelesaikan 1 hari game, hasilnya disimpan di tabel `day_results` (`income` = kas yang terkumpul hari itu).
- Papan juara = **total kas yang dikumpulkan** dari semua hari yang selesai di antara `EVENT_START` dan `EVENT_END`. Ada juga papan per **tim/divisi**.
- Sebelum event mulai, skor masuk **papan latihan** (tab Latihan) dan tidak dihitung untuk event. Saat event berjalan, papan otomatis menampilkan tab Event.
- Papan juara memperbarui diri sendiri tiap 8 detik selama dibuka (tanpa reload). Kolom "Rekor 1 hari" = pendapatan tertinggi dalam satu hari.
- Server menolak skor tidak wajar (di luar batas) dan hari yang selesai < 20 detik dari hari sebelumnya.
- Catatan jujur: game berjalan di browser, jadi orang yang paham teknis tetap bisa memalsukan skor dalam batas wajar. Untuk hadiah, cek data mentah di tabel `day_results`.

## Tes
```bash
npm install
npm test      # logika hitung, cek tombol & sintaks index.html, dan API dengan Postgres lokal sementara
```
Main di komputer sendiri (perlu Netlify CLI): `npx netlify-cli@latest dev`.

## Admin (butuh `ADMIN_KEY`)
Reset PIN pemain akun lama yang lupa:
```bash
curl -X POST https://spbu-nusantara.netlify.app/api/admin/reset-pin \
  -H "x-admin-key: $ADMIN_KEY" -H "content-type: application/json" \
  -d '{"username":"budi","pin":"4321"}'
```
Unduh rekap event (CSV dengan kolom email, bisa dibuka di Excel):
```bash
curl -H "x-admin-key: $ADMIN_KEY" https://spbu-nusantara.netlify.app/api/admin/export -o spbu-event.csv
```

## Biaya
Netlify Database memakai kredit plan Netlify (compute & bandwidth; storage saat ini gratis). Untuk event kantor seminggu dengan puluhan pemain, pemakaian kecil, tapi pantau di dashboard Netlify → Usage.
