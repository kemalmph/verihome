# Rencana: pembayaran member ke site

Status (7 Des 2026): **fase 1 (kanal manual) dikerjakan** di branch
`claude/eager-pasteur-unau57`, migration `20261215090000_site_payment_channels.sql`
— lihat "Fase 1: yang dibangun" di bawah. Fase 2 dan seterusnya belum. Butir di
"Keputusan owner" harus dijawab sebelum fase 3.

## Tujuan

Site owner bisa mengatur **beberapa kanal pembayaran** untuk member-nya:

1. **Cosystem Pay** — member membayar lewat sistem Cosystem (payment gateway).
   Transaksi **tercatat otomatis**: tagihan jadi lunas dan buku besar terisi
   tanpa staf mengetik apa pun.
2. **Kanal manual** — rekening bank site sendiri, QRIS statis di kasir, EDC,
   tunai, e-wallet pribadi, dan sebagainya. Uangnya tidak lewat Cosystem, jadi
   **staf mencatat** pembayarannya (seperti sekarang), dengan opsi member
   mengirim bukti dulu untuk dikonfirmasi.

Satu site boleh punya Cosystem Pay saja, manual saja, atau keduanya.

## Yang sudah ada (titik berangkat)

- **Metode bayar** (PR #39): `sites.payment_methods text[]` dengan lima nilai
  tetap (`cash`, `transfer`, `qris`, `card`, `ewallet`), kolom
  `payment_method` di `reservation_payments`, `folio_payments`, `site_sales`,
  `membership_periods`; `check_payment_method()` dan pembungkus `*_by(p_method,
  …)` di atas fungsi uang. Semua tetap debit `cash`. Keuangan site punya kartu
  "Uang masuk per metode" (`site_payments_by_method`).
- **Fungsi uang idempoten** `settle_*` / `record_*` (folio, reservasi,
  membership, penjualan lepas) — satu-satunya jalan ke buku besar.
- **Tagihan publik** `/tagihan/[token]` (folio member), dikirim lewat email,
  WA (wa.me) dan Telegram. Belum ada tombol bayar.
- **Abstraksi gateway** `src/lib/payment/` (`manual` | `xendit`), dipilih
  global lewat `PAYMENT_PROVIDER` — saat ini hanya untuk marketplace
  (booking, viewing, konsultasi). `PAYMENT_PROVIDER=manual` di produksi.
- **Webhook Xendit** `/api/xendit/webhook`: cek `x-callback-token`, hanya
  memahami konsultasi/booking/viewing marketplace, langsung `UPDATE` tabel
  (tidak lewat fungsi buku besar, tidak tahu tentang site).
- **Penghalang §20.7:** site ber-`owner_id` (pihak ketiga) ditolak
  pembayarannya, karena bagi hasil belum diputuskan (PROGRESS "Berikutnya"
  butir 3). Rencana ini **tidak** membuka penghalang itu dengan sendirinya.

## Konsep: kanal vs metode

- **Metode** = bentuk uangnya (tunai, transfer, QRIS, kartu, e-wallet). Tetap
  lima nilai tetap, tetap untuk laporan.
- **Kanal** = *ke mana* uangnya masuk dan *siapa* yang mencatatnya. Dibuat
  operator, mis. "BCA 123… a.n. PT Lokalima", "QRIS kasir lantai 1",
  "Cosystem Pay". Setiap kanal manual punya satu metode; Cosystem Pay
  menurunkan metodenya dari instrumen yang dipakai member (VA → `transfer`,
  QRIS → `qris`, dst.).

`sites.payment_methods` menjadi turunan dari kanal yang aktif (atau dihapus
setelah semua pembacanya pindah) — tidak lagi diatur langsung.

## Model data (usulan)

Semua lewat migration di `supabase/migrations/`, RLS on, tanpa grant
anon/authenticated, ditulis lewat fungsi SQL seperti tabel uang lainnya.

### `site_payment_channels`

| kolom | catatan |
|---|---|
| `id`, `site_id` | FK komposit seperti tabel site lain |
| `kind` | `cosystem` \| `manual` |
| `method` | salah satu dari lima metode; NULL untuk `cosystem` |
| `label` | nama tampil, mis. "BCA Lokalima" |
| `bank_name`, `account_number`, `account_holder` | opsional, untuk transfer |
| `instructions` | teks bebas yang tampil di tagihan |
| `qr_image_key` | QRIS statis, disimpan di R2 (`src/lib/r2/`) |
| `show_on_invoice` | tampil di `/tagihan` untuk member, atau hanya untuk kasir |
| `accepts_proof` | member boleh kirim bukti bayar lewat kanal ini |
| `is_active`, `sort_order`, `created_at`, `created_by` | |

Unique parsial: satu kanal `cosystem` per site. Kanal tidak dihapus bila sudah
dipakai transaksi — hanya dinonaktifkan.

**Migrasi data:** untuk tiap site, buat satu kanal manual per nilai di
`payment_methods` yang sekarang (label = label metode). Transaksi lama
`payment_channel_id` tetap NULL ("sebelum kanal").

### Kolom baru di tabel pembayaran

`payment_channel_id uuid NULL` di `reservation_payments`, `folio_payments`,
`site_sales`, `membership_periods`, FK komposit ke kanal di site yang sama.
`payment_method` tetap diisi (disalin dari kanal) supaya laporan lama jalan.
Pembungkus baru `*_via(p_channel_id, …)` memeriksa kanal milik site itu dan
aktif, lalu memanggil `*_by(method, …)` yang ada — pola yang sama dengan PR #39
(fungsi lama tidak diubah; cocokkan md5 produksi sebelum diganti).

### `site_payment_intents` (khusus Cosystem Pay)

Satu baris per permintaan bayar ke gateway.

| kolom | catatan |
|---|---|
| `id`, `site_id`, `channel_id` | |
| `target_kind` | `folio` (member/grup), `reservation`, `membership_period`, `sale` |
| `target_id` | id holder/reservasi/periode/penjualan |
| `amount` | dikunci saat dibuat; tagihan berubah → intent lama dibatalkan |
| `provider`, `external_id` | `external_id` **UNIQUE** |
| `checkout_url`, `expires_at` | |
| `status` | `pending` → `paid` \| `expired` \| `failed` \| `cancelled` |
| `paid_amount`, `fee_amount`, `instrument`, `paid_at` | dari callback |
| `settled_payment_id` | baris pembayaran yang dibuat; UNIQUE → sekali-saja |
| `raw_callback jsonb` | untuk audit |

### `site_payment_claims` (bukti bayar manual dari member)

`id`, `site_id`, `channel_id`, target, `amount`, `paid_on`, `proof_key` (R2),
`status` (`submitted` → `accepted` \| `rejected`), `reviewed_by`,
`reject_reason`, `payment_id`. Menerima klaim = memanggil fungsi `record_*`
biasa dengan kanal itu; klaim sendiri tidak pernah menyentuh buku besar.

## Alur

### Kanal manual (staf mencatat)

1. Staf membuka booking / folio / membership / kasir → "Catat pembayaran" →
   pilih **kanal** (menggantikan `PaymentMethodSelect`) → jumlah, tanggal.
2. Fungsi `*_via` memposting jurnal seperti sekarang (debit `cash`).
3. Opsional: member di `/tagihan/[token]` memilih kanal yang
   `accepts_proof`, mengunggah bukti → muncul di antrean "Konfirmasi
   pembayaran" di Keuangan site → staf terima/tolak.

### Cosystem Pay (otomatis)

1. Member membuka `/tagihan/[token]` (atau tautan bayar booking) → "Bayar
   sekarang".
2. Server membuat `site_payment_intents` + invoice gateway untuk **sisa
   tagihan saat itu** (bukan jumlah bebas). Intent `pending` yang masih
   berlaku untuk target yang sama dan jumlah yang sama dipakai ulang.
3. Member membayar di halaman gateway (VA / QRIS / e-wallet / kartu).
4. Webhook: verifikasi token (perbandingan waktu-konstan), **ambil ulang
   status invoice dari API gateway** (jangan percaya isi callback saja), lalu
   satu fungsi SQL `settle_payment_intent(p_external_id, …)` yang di dalam
   satu transaksi: kunci intent → bila sudah `paid`, selesai (idempoten) →
   panggil `record_*`/`settle_*` yang sesuai dengan kanal Cosystem Pay →
   simpan `settled_payment_id`.
5. Member diarahkan kembali ke `/tagihan/[token]` yang kini menunjukkan lunas;
   email/Telegram tanda terima opsional.

Kasus tepi yang harus ditangani:

- **Bayar lebih dari sisa** (staf sudah mencatat pembayaran manual sementara
  invoice terbuka): selisihnya jadi kredit di folio atau ditandai untuk
  refund — jangan ditolak, uangnya sudah masuk.
- **Callback datang dua kali / urutan terbalik**: unique index menahan
  posting ganda; status `expired` tidak boleh menimpa `paid`.
- **Tagihan dibatalkan setelah invoice dibuat**: intent dibatalkan dan
  invoice di-expire lewat API.
- **Site dinonaktifkan Cosystem Pay-nya**: intent `pending` tetap bisa
  diselesaikan (uang tetap masuk), tapi intent baru tidak dibuat.

### Buku besar untuk Cosystem Pay

Uang dari gateway belum ada di rekening siapa pun sampai dicairkan, jadi:

- Saat lunas: **Dr `gateway_clearing`** (akun aset baru), Cr piutang /
  pendapatan seperti biasa.
- Biaya gateway: Dr `expense_payment_fee` (atau ditanggung member — lihat
  keputusan 3), Cr `gateway_clearing`.
- Saat dicairkan ke rekening: Dr `cash`, Cr `gateway_clearing`.
- Rekonsiliasi: saldo `gateway_clearing` harus sama dengan saldo di dashboard
  gateway; selisih = masalah.

Kanal manual tetap debit `cash` seperti sekarang.

## UI

- **Pengaturan site → Pembayaran** (baru, izin `site.settings`): daftar kanal,
  tambah/edit/nonaktifkan kanal manual, unggah QRIS, urutkan; kartu Cosystem
  Pay dengan status *belum aktif / menunggu verifikasi / aktif* dan tombol
  aktifkan. Menggantikan pilihan metode bayar di Detail site.
- **Form "Catat pembayaran"** di booking, folio, membership, kasir: pilih kanal
  (izin `site.billing`, seperti sekarang). Cosystem Pay tidak bisa dipilih di
  sini — ia hanya tercatat lewat webhook.
- **`/tagihan/[token]`**: tombol "Bayar sekarang" bila Cosystem Pay aktif; di
  bawahnya instruksi kanal manual yang `show_on_invoice` (nomor rekening, QR),
  dan "Saya sudah bayar" + unggah bukti bila `accepts_proof`.
- **Keuangan site**: "Uang masuk per kanal" (menggantikan per metode, metode
  tetap bisa dilihat), lencana *otomatis* / *manual* per transaksi, antrean
  konfirmasi bukti, dan untuk Cosystem Pay: saldo belum cair, biaya, pencairan.
- Bilingual lewat `src/lib/i18n/strings.ts`; token dari `DESIGN.md`.

## Fase

| fase | isi | butuh keputusan? |
|---|---|---|
| **1. Kanal manual** | `site_payment_channels`, `payment_channel_id`, fungsi `*_via`, migrasi data dari `payment_methods`, panel Pengaturan → Pembayaran, form pilih kanal, instruksi kanal di `/tagihan`, laporan per kanal | tidak — bisa mulai sekarang |
| **2. Bukti bayar member** | `site_payment_claims`, unggah R2, antrean konfirmasi, notifikasi ke staf | tidak |
| **3. Cosystem Pay untuk folio** | `site_payment_intents`, webhook baru per site (terpisah dari webhook marketplace), `gateway_clearing`, tombol bayar di `/tagihan`. **Hanya site tanpa `owner_id`** dulu | ya: 1, 2, 3, 4 |
| **4. Cosystem Pay untuk booking & membership** | tautan bayar booking / periode membership, pengingat dengan payment link (ROADMAP §2) | — |
| **5. Site pihak ketiga** | akun per site (sub-account), bagi hasil, pencairan | ya: §20.7 |

Fase 1 dan 2 berdiri sendiri dan berguna tanpa gateway. Klaim "pembayaran
otomatis" di halaman publik baru boleh muncul setelah fase 3 jalan dan ada
tesnya (aturan ROADMAP).

## Fase 1: yang dibangun

Sesuai rencana, dengan beberapa penyesuaian:

- Tabel `site_payment_channels` dengan `kind` (`manual` | `cosystem`; yang
  `cosystem` belum bisa dibuat dari aplikasi dan ditolak oleh fungsi `*_via`).
- Kolom `payment_channel_id` di empat tabel pembayaran; FK komposit (kanal
  harus satu site) di `folio_payments` dan `site_sales`.
- Data lama: tiap site mendapat satu kanal per metode di `payment_methods`
  (aktif), plus kanal nonaktif untuk metode yang pernah dipakai tapi sudah
  dimatikan; pembayaran lama diisi `payment_channel_id`-nya. Site baru
  mendapat lima kanal bawaan lewat trigger.
- Fungsi `record_reservation_payment_via`, `record_folio_payment_via`,
  `settle_site_sale_payment_via`, `settle_membership_payment_via` membungkus
  fungsi uang yang sama dengan `*_by`; laporan `site_payments_by_channel`.
- `sites.payment_methods` dan `*_by` **dibiarkan** supaya kode lama tetap jalan
  di jendela antara migration diterapkan dan deploy; tidak lagi dibaca
  aplikasi. Dihapus di migration berikutnya.
- UI: halaman **Back office → Kanal Pembayaran** (`/site/[id]/payment-channels`,
  `site.settings`; semula panel di Dashboard, dipindah atas permintaan owner;
  tambah, ubah, nonaktifkan/aktifkan, urutkan), semua form
  "Catat pembayaran" / "Tandai lunas" memilih kanal, Finance "Uang masuk per
  kanal", dan blok **Cara membayar** di tagihan (`/tagihan/[token]` dan
  halaman tagihan staf) untuk kanal yang dicentang "Tampilkan di tagihan".
  Pilihan metode bayar di Detail site dihapus.
- **Belum:** gambar QRIS statis per kanal (`qr_image_key` di rencana) — butuh
  unggahan R2; untuk sekarang nomor/instruksi berupa teks.

## Keputusan owner (sebelum fase 3)

1. **Siapa yang memegang uang Cosystem Pay?**
   - (a) Satu akun gateway milik Cosystem, lalu Cosystem mencairkan ke site.
     Sederhana, tapi Cosystem memegang uang orang lain — untuk site pihak
     ketiga ini menyentuh soal perizinan penyelenggara jasa pembayaran dan
     perlu dicek ke ahli hukum/BI, bukan diputuskan dari kode.
   - (b) **Sub-account per site** (mis. Xendit xenPlatform): uang masuk ke
     akun site sendiri, Cosystem mengambil potongan otomatis. Site harus
     lulus KYC gateway sendiri.
   - **Usulan:** (a) hanya untuk site milik Cosystem (tanpa `owner_id`) di
     fase 3; site pihak ketiga hanya lewat (b), di fase 5.
2. **Gateway:** tetap Xendit (integrasi sudah setengah jadi) atau yang lain
   (Midtrans, dll.)?
3. **Biaya gateway** ditanggung siapa: site, member (biaya layanan
   ditambahkan ke tagihan), atau Cosystem? Apakah Cosystem mengambil fee
   platform di atasnya?
4. **Instrumen** yang dibuka: VA, QRIS, e-wallet, kartu — semua, atau dipilih
   per site?
5. **Bayar sebagian lewat Cosystem Pay**: usulan tidak — hanya sisa tagihan
   penuh. Cicilan tetap lewat kanal manual.

## Keamanan & aturan yang harus dipegang

- Webhook site **terpisah** dari webhook marketplace dan wajib: token
  waktu-konstan, re-fetch status dari API, unique `external_id`, dan settle di
  satu fungsi SQL bertransaksi. Celah di ROADMAP §1 (idempotensi, verifikasi)
  harus tertutup sebelum kunci produksi dipasang.
- Kanal dan intent hanya ditulis lewat server action/fungsi dengan penjaga
  akses site; urutan: penjaga akses **lalu** validasi kanal (pelajaran
  PR #39, dicek `test-site-isolation`).
- `/tagihan/[token]` tidak pernah menerima jumlah dari klien; jumlah dihitung
  ulang di server.
- Nomor rekening dan QR di tagihan publik hanya untuk kanal yang
  `show_on_invoice`.
- Tidak ada secret di repo; nama env baru (mis. kunci gateway per lingkungan)
  dicatat di `PROGRESS.md`.

## Tes

- Fase 1: `test-payment-channels` (kanal CRUD, kanal site lain ditolak, kanal
  nonaktif ditolak, migrasi data, laporan per kanal); perbarui
  `test-pricing`, `test-site-isolation`, `test-staff-permissions`.
- Fase 3: tes webhook dengan payload tiruan — callback ganda memposting sekali,
  token salah 401, `expired` setelah `paid` diabaikan, bayar lebih jadi
  kredit, site ber-`owner_id` tidak bisa membuat intent, saldo
  `gateway_clearing` cocok.

## System Reference

Read-only kecuali owner minta. Bila rencana ini dikerjakan, bagian yang perlu
diperbarui: §2 (tabel baru), §13 (`gateway_clearing`, biaya gateway,
peristiwa baru), §20.7 (dampak pada site pihak ketiga), §21 (*Prices,
discounts, payment methods and cost* → kanal pembayaran).
