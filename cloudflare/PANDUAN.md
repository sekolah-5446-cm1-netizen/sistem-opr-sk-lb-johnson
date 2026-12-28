# Panduan: Sistem OPR di Cloudflare (Worker + D1)

Cloudflare kini hanya menawarkan Worker (Pages disembunyikan). Projek ini ialah satu Worker yang menghidangkan laman (`public/`) dan API (`src/worker.js`), dengan D1 `opr-sklbj`. Konfigurasi: `wrangler.jsonc`. Pangkalan data D1 dicipta automatik oleh Cloudflare semasa deploy pertama (pengikat `DB` tanpa ID), dan jadual dicipta oleh kod pada permintaan pertama.

## Cara log masuk
- Guru: kod sekolah, sekali sahaja pada telefon. Pentadbir: butang Pentadbir dan PIN.
- Kod dan PIN ialah **Secret** dalam Cloudflare, bukan dalam repo.


## Menukar kod guru dan PIN pentadbir (dalam sistem)

Masuk sebagai pentadbir, tekan **Tetapan kod** di bawah kiri. Taip kod guru baharu atau PIN baharu (6 hingga 40 aksara, kedua-duanya mesti berbeza), tekan **Simpan** dan sahkan.

- Kod guru ditukar: semua guru perlu menaip kod baharu sekali lagi pada telefon masing-masing.
- PIN ditukar: PIN lama tak boleh digunakan lagi. Peranti pentadbir yang sedang digunakan terus guna PIN baharu, peranti lain perlu menaip semula.
- Nilai disimpan sebagai cincang (garam + PBKDF2-SHA256) dalam jadual `meta` D1, bukan teks biasa.
- Selagi belum pernah ditukar dalam sistem, nilai Secret Cloudflare (`KOD_SEKOLAH`, `ADMIN_PIN`) digunakan. Selepas ditukar, nilai dalam sistem diutamakan.

**Jika PIN pentadbir terlupa:** Cloudflare Dashboard > Storage & Databases > D1 > `opr-sklbj-baru-db` (nama sebenar mungkin lain) > Console, jalankan:

```sql
DELETE FROM meta WHERE k IN ('kod_h','pin_h');
```

Sistem kembali menggunakan Secret `KOD_SEKOLAH` dan `ADMIN_PIN` di Cloudflare. Tukar Secret itu dahulu jika perlu.

## Deploy
1. Workers & Pages > Create application > **Connect GitHub** > repo `sistem-opr-sk-lb-johnson`.
2. Name: `opr-sklbj-baru`. Production branch: `main`. **Root directory: `cloudflare`**. Deploy command biar `npx wrangler deploy`.
3. Deploy. Alamat: `opr-sklbj-baru.<subdomain>.workers.dev`.
4. Projek > Settings > Variables and Secrets > Add, jenis **Secret**: `KOD_SEKOLAH` dan `ADMIN_PIN`. Deploy semula (Retry) selepas itu.

## Masalah biasa
| Keadaan | Penyelesaian |
|---|---|
| KOD_BELUM_DITETAPKAN | Tambah Secret `KOD_SEKOLAH`, kemudian deploy semula |
| Ralat 500 | Binding D1 `DB` tiada; semak `wrangler.jsonc` dan log deploy |

Diuji dengan D1 tiruan (22 semakan pelayan, aliran penuh pelayar). Belum diuji di Cloudflare sebenar.
