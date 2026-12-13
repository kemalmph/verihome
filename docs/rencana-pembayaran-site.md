# Rencana: pembayaran member ke site

Status (13 Des 2026): **fase 2 (bukti bayar member) dibangun**, saklar
`MEMBER_FEATURES.paymentProof` masih mati — lihat "Fase 2: yang dibangun".
Fase 3 (Cosystem Pay) belum: menunggu keputusan #1, #4, #5.

Status (7 Des 2026): **fase 1 (kanal manual) dikerjakan** di branch
`claude/eager-pasteur-unau57`, migration `20261215090000_site_payment_channels.sql`
— lihat "Fase 1: yang dibangun" di bawah. Fase 2 dan seterusnya belum. Butir di
"Keputusan owner" harus dijawab sebelum fase 3; tarif Xendit dan usulan fee
dicek 7 Des 2026 (subbagian "Tarif Xendit dan usulan fee").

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
| `service_fee`, `service_fee_payer` | biaya layanan Cosystem Pay saat intent dibuat (`cosystem_pay_service_fee`) dan siapa yang membayar (`visitor` / `site`); dikunci (keputusan 8 Des 2026) |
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
| **2. Bukti bayar member** *(dibangun 13 Des 2026, saklar mati)* | `site_payment_claims`, unggah R2, antrean konfirmasi, notifikasi ke staf | tidak |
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

## Fase 2: yang dibangun (13 Des 2026)

Migration `20261230090000_site_payment_claims.sql` (produksi:
`20261213024859`). Penyesuaian terhadap rencana:

- **Dari panel member, bukan dari `/tagihan/[token]`.** Member mengirim bukti
  di `/account/site/[id]/tagihan` › "Sudah membayar?" (perlu login, jadi
  orangnya jelas). Tautan publik `/tagihan/[token]` belum punya formulir ini.
- **Target klaim** = salah satu tagihan member itu sendiri di site itu
  (`memberClaimTargets`, dari buku yang sama dengan halaman Tagihan): folio
  pribadi (sampai sisa), satu termin kontrak (pas), kontrak tanpa jadwal
  (sampai sisa), membership di luar folio (pas, seluruh sisa — aplikasi
  melunasi membership sekaligus). Browser hanya menerima token; id record
  tetap di server.
- **Kanal:** kolom baru `site_payment_channels.accepts_proof` (default mati,
  hanya untuk kanal manual yang tampil di tagihan; CHECK di database).
- **Terima** = `accept_payment_claim(claim, actor)`: kunci klaim → panggil
  `record_folio_payment_via` / `record_reservation_payment_via` /
  `settle_membership_payment_via` dengan kanal klaim → tandai `accepted`,
  dalam satu transaksi (dua klik mencatat sekali). Kalau pencatatan ditolak
  (lebih dari sisa, sudah lunas), klaim tetap `submitted` untuk ditolak
  dengan alasan. **Tolak** wajib alasan (dibaca member). Klaim yang sudah
  dicek tidak bisa diubah (trigger).
- **Site ber-`owner_id`:** hanya bukti untuk membership yang diterima — folio
  dan kontrak di site itu memang belum boleh dicatat (§20.7), jadi klaimnya
  ditolak sejak dikirim.
- **Antrean staf:** Billing › Konfirmasi pembayaran (bernama Finance sampai 13 Des 2026) (`site.billing`), foto
  lewat `/api/site/[id]/payment-proof?claim=` (R2 privat,
  `payment-proofs/<site>/…`). **Notifikasi:** email ke alamat email site
  (kalau diisi), best effort.
- Batas: maks 5 klaim menunggu per member per site, tanggal bayar maks 60
  hari lalu dan tidak di masa depan, foto JPG/PNG/WebP ≤ 900 KB (diperkecil
  di browser).
- Tes: `scripts/test-payment-claims.js` (60/60, aturan + kode + database).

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
2. **Gateway:** ~~tetap Xendit atau yang lain (Midtrans, dll.)?~~
   **Diputuskan owner 7 Des 2026: tetap Xendit.** Perbandingan dengan
   Midtrans/DOKU (usulan 5 di bawah) tidak perlu lagi.
3. **Biaya gateway** ditanggung siapa? Apakah Cosystem mengambil fee?
   **Diputuskan owner 8 Des 2026:** biaya Xendit ditanggung site. Cosystem
   mengambil **biaya layanan Cosystem Pay 2%, minimum Rp2.000, maksimum
   Rp25.000**, yang bisa diubah di `/admin/settings`. Rinciannya ada di
   subbagian "Biaya layanan Cosystem Pay" di bawah.
4. **Instrumen** yang dibuka: VA, QRIS, e-wallet, kartu — semua, atau dipilih
   per site?
5. **Bayar sebagian lewat Cosystem Pay**: usulan tidak — hanya sisa tagihan
   penuh. Cicilan tetap lewat kanal manual.

### Biaya layanan Cosystem Pay (keputusan owner 8 Des 2026)

Menggantikan usulan "fee platform 1%" dan "tagihan minimum" di subbagian
tarif di bawah. Usulan tagihan minimum gugur: booking atau membership harian
Rp100 ribu yang dibayar sendiri oleh member justru paling butuh Cosystem Pay.

- **Biaya layanan.** Pendapatan Cosystem untuk setiap pembayaran lewat
  Cosystem Pay, dengan nama "Biaya layanan", bukan "biaya transaksi" atau
  "biaya admin".
  - Besarnya **persentase tagihan, dibatasi minimum dan maksimum, sama untuk
    semua metode bayar**. Karena tidak bergantung metode, biaya ini bukan
    *surcharge* atas biaya PJP (PBI 23/6/PBI/2021 Pasal 52). Bentuk ini tetap
    perlu dicek ke ahli hukum, bersama keputusan 1.
  - Tarif awalnya 2%, minimum Rp2.000, maksimum Rp25.000.
- **Diubah di `/admin/settings`** (izin `platform.settings`), kartu "Biaya
  layanan Cosystem Pay".
  - Disimpan di `platform_settings.service_fee_pct`, `service_fee_min` dan
    `service_fee_max` (migration `20261219090000_cosystem_pay_service_fee`).
  - CHECK-nya: 0–10%, minimum ≥ 0, maksimum ≥ minimum, maksimum ≤ Rp1.000.000.
  - Dihitung di satu tempat, fungsi `cosystem_pay_service_fee(amount)`, yang
    hanya bisa dijalankan `service_role`.
  - Diuji oleh `scripts/test-service-fee.js`, termasuk bahwa contoh di
    halaman admin sama dengan hasil fungsi.
- **Dikunci per tagihan.** Saat fase 3 dibangun, setiap
  `site_payment_intents` menyalin biaya layanan yang berlaku saat dibuat,
  seperti `bookings.commission_pct`. Perubahan tarif tidak mengubah tagihan
  yang sudah terbit.
- **Site memilih siapa yang membayar.**
  - *Pengunjung*: satu baris "Biaya layanan" di invoice; ini default.
  - *Site*: dipotong dari pembayaran, pengunjung tidak melihatnya.
  - Tarifnya tidak bisa diubah site.
- **Biaya Xendit ditanggung site** dan dipotong dari pembayaran. Pengunjung
  tidak pernah melihatnya.
- **Rincian ke owner**, per transaksi dan di simulasi. Contoh day pass
  Rp100.000 lewat QRIS, biaya layanan dibayar pengunjung:

  | | |
  |---|---|
  | Dibayar pengunjung | Rp102.000 |
  | − Biaya layanan Cosystem (2%, min. Rp2.000) | −Rp2.000 |
  | − Biaya Xendit: QRIS 0,7% | −Rp714 |
  | − Biaya Xendit: biaya tetap | −Rp4.000 |
  | − PPN 11% atas biaya Xendit | −Rp519 |
  | **Diterima site** | **Rp94.767** |

  Di buku besar: biaya layanan adalah pendapatan Cosystem (akun baru di fase
  3, mis. `revenue_service_fee`), biaya Xendit adalah `expense_payment_fee`
  milik site. Kalau Cosystem PKP, biaya layanan kena PPN.
- **Site milik Cosystem** tetap menagih biaya layanan bila memilih
  "pengunjung". Bila memilih "site", biaya layanan hanya perpindahan di dalam
  Cosystem sendiri, sehingga tidak diposting.

### Kartu Cosystem Pay di Back office › Kanal Pembayaran (fase 3)

Yang diatur owner site (`site.settings`):

1. **Aktivasi.** Status: belum aktif → menunggu verifikasi → aktif.
   - Site pihak ketiga mengisi data usaha untuk verifikasi Xendit (xenPlatform,
     fase 5): KTP/NPWP pemilik, NIB atau akta, dan rekening.
   - Site milik Cosystem langsung aktif.
2. **Rekening pencairan.** Bank, nomor, dan nama pemilik; nama harus sama
   dengan data verifikasi. Jadwalnya mingguan dan hanya ditampilkan, tidak
   dipilih.
3. **Metode yang dibuka.** QRIS (default aktif) dan Virtual Account dengan
   pilihan bank, mengikuti yang tersedia di Xendit. E-wallet dan kartu
   "belum tersedia". Minimal satu metode aktif.
4. **Biaya layanan dibayar oleh**: pengunjung (default) atau site.
5. **Dipakai untuk**: booking online, link tagihan/folio, membership dari
   panel member — ketiganya default aktif; kasir (QR dinamis di layar) default
   mati, karena QRIS statis bank site lebih murah di kasir.
6. **Simulasi.** Owner memasukkan nilai tagihan, lalu tampil yang dibayar
   pengunjung, biaya layanan, biaya Xendit, dan yang diterima site.

Bukan pilihan owner site: tarif biaya layanan (Cosystem, `/admin/settings`)
dan biaya Xendit.

### Tarif Xendit dan usulan fee (dicek 7 Des 2026, untuk keputusan 2 dan 3)

**Sumbernya belum resmi.** Halaman harga Xendit (`xendit.co`) tidak bisa dibuka
dari session ini (host tidak diizinkan jaringan), jadi angka di bawah diambil
dari hasil pencarian: blog, kalkulator, dan dokumentasi Xendit sejauh yang
dikutip mesin pencari. **Cocokkan dengan halaman harga di dashboard Xendit
sebelum diputuskan.**

| Komponen | Angka yang dilaporkan | Keyakinan |
|---|---|---|
| **Biaya pemrosesan tetap** (baru, sejak 1 Okt 2026) | **Rp4.000 per transaksi**, di luar biaya metode | tinggi — banyak sumber |
| QRIS | 0,7% (MDR, diatur BI) | tinggi |
| Virtual account | Rp4.000–4.500 (sumber lama) atau Rp9.000 (sumber baru); total dengan biaya tetap ± Rp13.000 | sedang — sumber berbeda |
| E-wallet | ± 1,5–3% tergantung dompet dan jenis merchant | rendah |
| Kartu | ± 2,9% + Rp2.000 | sedang |
| PPN | 11% atas biaya Xendit | sedang |
| Minimum bulanan | USD 50 sejak 1 Okt 2026 | rendah — satu-dua sumber |
| xenPlatform | Rp25.000 per sub-account aktif per bulan; potongan yang dipindah ke akun Cosystem kena biaya transfer (± 0,5%, satu sumber: maks. Rp10.000) | sedang |

Belum jelas: apakah biaya tetap untuk kartu dihitung per percobaan, termasuk
yang gagal. Ada sumber yang menyebut begitu; untuk QRIS dan e-wallet hanya
transaksi yang berhasil.

**Akibatnya: biaya tetap mendominasi tagihan kecil.** Total biaya Xendit,
dengan PPN, per tagihan:

| Tagihan | QRIS: (0,7% + Rp4.000) × 1,11 | VA: Rp13.000 × 1,11 |
|---|---|---|
| Rp50.000 (kopi, day pass) | Rp4.830 — **9,7%** | Rp14.430 — 29% |
| Rp250.000 | Rp6.383 — 2,6% | Rp14.430 — 5,8% |
| Rp1.000.000 (membership) | Rp12.210 — 1,2% | Rp14.430 — 1,4% |
| Rp5.000.000 | Rp43.290 — 0,9% | Rp14.430 — 0,3% |
| Rp50.000.000 (kontrak) | QRIS biasanya tidak sampai sebesar ini | Rp14.430 — 0,03% |

**Usulan (menggantikan usulan di chat sebelum tarif dicek):**

1. **Biaya gateway ditanggung site, tidak pernah dibebankan ke member.**
   Pasal 52 PBI 23/6/PBI/2021 melarang merchant mengenakan *surcharge* ke
   pembeli atas biaya yang dipungut penyedia jasa pembayaran. Larangan ini
   berlaku untuk biaya PJP pada umumnya, bukan hanya QRIS, dan BI
   menegaskannya lagi pada 2026. Jadi opsi "biaya layanan ditambahkan ke
   tagihan" di keputusan 3 dicoret. Pastikan dengan ahli hukum, bersama
   keputusan 1. Site boleh memasukkan biayanya ke harga jual, tapi bukan
   sebagai baris biaya terpisah.
2. ~~**Tagihan minimum Cosystem Pay Rp250.000.**~~ *Gugur 8 Des 2026:
   tidak ada minimum (lihat "Biaya layanan Cosystem Pay").* Di bawah itu, tagihan hanya
   lewat kanal manual (QRIS statis milik bank site sendiri, tunai). Penjualan
   kecil di kasir tidak masuk Cosystem Pay.
3. **Instrumen mengikuti besar tagihan** (keputusan 4). Tagihan ≥ Rp2.000.000
   ditawarkan VA lebih dulu, karena biayanya flat. Kartu baru dibuka setelah
   cakupan biaya tetapnya jelas.
4. ~~**Fee platform Cosystem**~~ *Diganti biaya layanan 8 Des 2026.* Usulan semula: hanya untuk site pihak ketiga (fase 5,
   xenPlatform): **1% dari tagihan, minimum Rp1.000, maksimum Rp25.000**.
   - Batas atas: transfer manual gratis bagi site. Tanpa batas, kontrak
     besar akan selalu dibayar manual.
   - Fee platform di atas biaya Xendit membuat total site sekitar 2,2% untuk
     tagihan Rp1 juta lewat QRIS.
   - Iuran xenPlatform Rp25.000 per site per bulan ditanggung Cosystem dan
     tertutup oleh fee dari beberapa transaksi.
   - Site milik Cosystem (fase 3) tidak dikenai fee platform.
5. ~~**Bandingkan dengan gateway lain** sebelum keputusan 2 dikunci.~~
   Selesai: owner memilih tetap Xendit (7 Des 2026). Biaya
   tetap Rp4.000 adalah perubahan besar sejak integrasi Xendit dimulai.
   Midtrans dan DOKU belum dicek di sini.
6. **Tampilkan ke site sebelum mengaktifkan** (fase 3, kartu Cosystem Pay):
   biaya per instrumen dan contoh perhitungan seperti tabel di atas.

#### Total yang dipotong dari owner (biaya Xendit + fee Cosystem)

*Tabel ini memakai usulan lama, fee 1% yang selalu dipotong dari owner. Sejak
8 Des 2026 yang berlaku biaya layanan 2% (minimum Rp2.000, maksimum
Rp25.000), dan site bisa membebankannya ke pengunjung. Bila dibebankan ke
pengunjung, potongan ke site tinggal biaya Xendit (tabel sebelumnya).*

Owner biasanya hanya ingin tahu total. Rumusnya: biaya Xendit dengan PPN
ditambah fee Cosystem 1% (minimum Rp1.000, maksimum Rp25.000). QRIS dihitung
(0,7% + Rp4.000) × 1,11, VA Rp13.000 × 1,11. Kalau Cosystem PKP, fee
Cosystem kena PPN 11% juga.

| Tagihan | Total lewat QRIS | Total lewat VA |
|---|---|---|
| Rp250.000 | Rp8.883 (3,6%) | Rp16.930 (6,8%) |
| Rp500.000 | Rp13.325 (2,7%) | Rp19.430 (3,9%) |
| Rp1.000.000 | Rp22.210 (2,2%) | Rp24.430 (2,4%) |
| Rp2.500.000 | Rp48.865 (2,0%) | Rp39.430 (1,6%) |
| Rp5.000.000 | Rp68.290 (1,4%) | Rp39.430 (0,8%) |
| Rp50.000.000 | — | Rp39.430 (0,08%) |

Untuk disampaikan ke owner: *sekitar 2% untuk tagihan sekitar Rp1 juta, makin
kecil untuk tagihan besar; paling mahal Rp39.430 per tagihan lewat VA,
berapa pun nilainya.*

Usulan untuk sistem:

- **Tampilkan total, bukan rinciannya.** Kartu Cosystem Pay di Back office ›
  Kanal Pembayaran memuat kalkulator: masukkan nilai tagihan, tampil total
  biaya dan yang diterima. Di laporan dan Finance, tiap transaksi Cosystem Pay
  menunjukkan tiga angka: dibayar, biaya, diterima (`paid_amount`,
  `fee_amount` + fee platform, sisanya).
- **Arahkan ke instrumen termurah.** QRIS lebih murah sampai sekitar Rp1,3
  juta (titik impas: 0,777% × tagihan + Rp4.440 = Rp14.430). Di atasnya VA
  lebih murah. Halaman bayar menawarkan yang termurah lebih dulu.
- ~~**Tagihan kecil sebaiknya tetap manual.**~~ *Gugur 8 Des 2026: tidak
  ada minimum. Di kasir, kanal manual tetap pilihan default (kartu Cosystem
  Pay, butir 5).*

**Dua jenis owner, dua aturan fee.**

- **Owner properti (marketplace):** Cosystem menjual sewanya dan sudah
  mengambil komisi (default 15%, `platform_settings`). Usulan: biaya Xendit
  ditanggung dari komisi itu. Owner tetap menerima 85% bersih, tanpa
  potongan lain.
- **Owner site:** dikenai total pada tabel di atas.
- **Site milik Cosystem:** hanya biaya Xendit, tanpa fee platform.

Yang **tidak** diambil:

- biaya tambahan ke member (Pasal 52 PBI 23/6/PBI/2021);
- hasil dari uang yang mengendap sebelum dicairkan;
- biaya pencairan per transaksi. Pencairan dibatch mingguan, dan biayanya
  ditanggung Cosystem. Tarif pencairan Xendit belum dicek.

Sumber yang dipakai (pihak ketiga kecuali disebut):
checkoutflow.co (panduan tarif Xendit 2026), feeflowcalculator.com/xendit,
matthewswong.com (perbandingan fee gateway), pay.kasera.id (biaya pemrosesan
Xendit 1 Okt 2026), pintarhr.com (biaya QRIS Xendit Okt 2026), dokumentasi
Xendit `docs.xendit.co/xenplatform/fees` dan help center "How Much is
XenPlatform Fee", liputan6.com dan sulsel.suara.com (larangan surcharge QRIS,
PBI 23/6/PBI/2021 Pasal 52).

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
