# Rencana: buku besar per site (Tahap 0)

Status (19 Des 2026): **dokumen desain, menunggu persetujuan owner.** Belum ada
migration atau kode. Setelah owner menyetujui (atau mengoreksi) dokumen ini,
langkah 2 membangunnya persis seperti tertulis di sini.

Sumber: rencana "Rencana sambungan marketplace dan panel site Cosystem"
(Tahap 0, keputusan K1, K2, K8, K9 — semuanya 19 Des 2026), System Reference
§13, §14, §20.7, §21, dan skema yang benar-benar ada (dibaca dari stack lokal
hasil replay semua migration, dan dari produksi untuk angka).

## Keputusan yang sudah diambil owner

| No | Keputusan (19 Des 2026) | Akibatnya di desain |
|---|---|---|
| K1 | Co&Co Lokalima dikelola untuk pihak lain | Lokalima site pihak ketiga; uangnya bukan milik Cosystem |
| K2 | Buku dipisah per site. Uang operator masuk buku site; buku Cosystem hanya mencatat 5% dan biaya layanannya. Dari kanal manual Cosystem tidak mengambil apa pun | Satu tabel buku besar, kolom "buku siapa"; tidak ada entri bagi hasil di kanal manual |
| K8 | RO10 dipindah: dibalik di buku Cosystem, diposting ulang di buku Lokalima dengan tanggal asli, sebelum 16 Jan 2027 | Koreksi di migration yang sama dengan kolom buku |
| K9 | Pemilik site boleh melihat pendapatan dan margin bukunya sendiri (`site.revenue`, hanya atas site-nya) | Peran `owner` mendapat `site.revenue` |

## Posisi hari ini (dibaca dari produksi, 19 Des 2026)

- Satu site: Co&Co Lokalima (`coco-lokalima`), **punya `owner_id`**.
- Entri buku besar yang menempel ke record site: **4 baris, semuanya RO10**
  (reservasi `CW-20261121-7C9C`). Membership, penjualan lepas dan folio: 0.

  | tanggal | event | akun | arah | jumlah |
  |---|---|---|---|---|
  | 16 Nov 2026 | `reservation_payment_received` (punya `reservation_payment_id`) | `cash` | debit | 7.000.000 |
  | 16 Nov 2026 | `reservation_payment_received` | `unearned_revenue` | kredit | 7.000.000 |
  | 16 Des 2026 | `reservation_revenue_earned` (punya `reservation_period_id`) | `unearned_revenue` | debit | 3.500.000 |
  | 16 Des 2026 | `reservation_revenue_earned` | `revenue_coworking` | kredit | 3.500.000 |

- Akibatnya di buku Cosystem sekarang: `cash` 8.650.000, padahal 7.000.000
  di antaranya ada di rekening operator; `unearned_revenue` 3.500.000 yang
  seluruhnya milik Lokalima; `revenue_coworking` 3.500.000 yang bukan
  pendapatan Cosystem. Cek integritas §14 nomor 5 ("pendapatan diterima di
  muka sesuai layanan belum diberikan") membandingkan `unearned_revenue`
  hanya dengan booking properti dan konsultasi, jadi angka 3.500.000 itu
  hari ini membuatnya tidak cocok.
- Cron akan mengakui bulan kedua (3.500.000) pada malam 16 Jan 2027 — ke buku
  Cosystem, kalau Tahap 0 belum jalan.
- Angka ini dibaca ulang dari produksi tepat sebelum migration diterapkan
  (langkah 2); migration-nya tidak menulis angka tetap, ia membalik apa yang
  ditemukannya.

## Model

### Satu tabel, satu kolom buku

```
ledger_entries.book_site_id uuid NULL REFERENCES sites(id)
  -- NULL  = buku Cosystem
  -- <id>  = buku site pihak ketiga itu
```

Bukan tabel terpisah per site: semua penjaga §13 (append-only lewat trigger,
`post_ledger_entries` satu-satunya penulis, indeks sekali-saja, RLS tanpa
policy) berlaku tanpa disalin. Bagan akun tetap sama untuk semua buku —
`cash`, `unearned_revenue`, `revenue_coworking`, `revenue_membership`,
`revenue_sales`, `accounts_receivable`. Di buku site, `cash` berarti uang di
rekening/kasir operator, bukan rekening Cosystem.

Indeks: `(book_site_id, account, entry_date)` untuk laporan per buku.

### Buku ditentukan database, bukan pemanggil

Usulan saya: **buku tidak dipilih oleh fungsi uang, melainkan diturunkan dari
record yang dirujuk entri**, di satu tempat — trigger `BEFORE INSERT` pada
`ledger_entries` (`ledger_entry_set_book`).

1. Entri yang merujuk record site dicari site-nya:
   `reservation_id` / `reservation_payment_id` / `reservation_period_id` →
   reservasi → unit → site; `membership_id` / `membership_period_id` →
   membership → site; `site_sale_id` → site; `folio_charge_id` /
   `folio_payment_id` / `folio_adjustment_id` → site.
2. Bila site itu pihak ketiga (`site_is_third_party`), `book_site_id` = site
   itu; bila bukan, `NULL`.
3. Entri tanpa record site (booking properti, viewing, konsultasi, kredit,
   pengeluaran, prive) → `NULL`.
4. **Entri pembalik** (`reversed_by` terisi) mengikuti buku entri yang
   dibaliknya, apa pun record-nya. Ini yang membuat koreksi RO10 bisa
   membalik di buku Cosystem.
5. Nilai yang dikirim pemanggil untuk `book_site_id` diabaikan (ditimpa).
   Tahap 4 butuh pengecualian (lihat "Yang tidak dikerjakan Tahap 0").

Alasannya: brief meminta "semua fungsi uang site (`record_*`, `settle_*`,
`recognise_*`, folio, `*_via`, `accept_payment_claim`) memposting ke buku site
bila site itu pihak ketiga". Hari ini ada **15 fungsi** yang memposting entri
site (`record_reservation_payment` lewat `post_reservation_payment`,
`settle_unit_reservation_completion`, `_cancellation`,
`recognise_due_reservation_periods`, `settle_membership_period_payment`,
`settle_membership_period_revenue`, `settle_site_sale_payment`,
`charge_sale_to_folio`, `charge_reservation_to_folio` (pending, diposting saat
selesai), `charge_membership_to_folio`, `post_due_folio_membership_periods`,
`record_folio_payment`, `adjust_folio_charge`, plus pembungkus `*_by`/`*_via`
dan `accept_payment_claim` yang memanggil fungsi-fungsi itu). Mengubah 15
fungsi satu per satu berarti 15 tempat untuk lupa, dan fungsi ke-16 nanti
lupa juga. Dengan trigger, **tidak satu pun fungsi uang diubah**; semuanya
sudah mengisi id record-nya karena indeks sekali-saja membutuhkannya.

### `site_is_third_party(site_id)`

```
site_is_third_party(p_site_id uuid) RETURNS boolean  -- STABLE
  = sites.owner_id IS NOT NULL
```

Sama dengan aturan yang sudah dipakai semua penjaga §20.7 hari ini
(`owner_id` terisi = pihak lain). Cosystem tidak punya baris `owners` untuk
dirinya sendiri; site yang dijalankan Cosystem sendiri dibiarkan `owner_id`
kosong.

**Penjaga baru:** trigger pada `sites` menolak mengubah `owner_id` dari kosong
ke terisi atau sebaliknya **bila site itu sudah punya entri buku besar**
(`site_book_locked`). Tanpa ini, pembayaran bisa tercatat di buku Cosystem
lalu pengakuannya di buku site, dan kedua buku pincang. Mengganti pemilik
(terisi ke terisi lain) tetap boleh: bukunya tetap buku site yang sama.

### Setiap set entri seimbang di dalam satu buku

`post_ledger_entries` sudah menolak set yang tidak seimbang. Ditambah: setelah
insert, set yang berisi lebih dari satu `book_site_id` ditolak
(`mixed_books`) dan seluruh transaksi dibatalkan. Karena seimbang dan satu
buku, setiap buku seimbang sendiri-sendiri.

### Indeks sekali-saja

Kunci indeks sekali-saja hari ini `(event_type, <record>, account, direction)`.
Pemostingan ulang RO10 di buku Lokalima akan mengulang persis kunci itu
(`reservation_payment_received`, `reservation_payment_id` yang sama, `cash`,
debit) dan ditolak. Jadi semua indeks sekali-saja yang menyentuh record site
(`ledger_once_per_reservation`, `_reservation_payment`, `_reservation_period`,
`_membership_period`, `_site_sale`, `_folio_charge`, `_folio_payment`,
`_folio_adjustment`) dibuat ulang dengan kolom tambahan
`COALESCE(book_site_id, '00000000-0000-0000-0000-000000000000')`.

Ini tidak melemahkan penjaga: buku sebuah record ditentukan database, jadi
posting ganda yang sungguhan selalu jatuh ke buku yang sama dan tetap ditolak.
Satu-satunya cara satu record punya entri di dua buku adalah koreksi
(pembalik di buku lama, posting ulang di buku baru). Indeks booking, viewing
dan konsultasi tidak disentuh.

## Pembaca buku besar yang harus ikut berubah

### Laporan Cosystem: hanya buku `NULL`

| Pembaca | Perubahan |
|---|---|
| `ledger_balances(p_from, p_to)` (posisi keuangan, dashboard, `getLedgerBalances`) | tambah `WHERE book_site_id IS NULL` |
| `ledger_gbv`, `ledger_revenue_by_stream`, `ledger_monthly_revenue`, `ledger_property_performance` (Sales report admin) | sama |
| `src/lib/ledger/integrity.ts` (cek §14 di `/admin`) | baca `.is("book_site_id", null)`; cek 1 (seimbang) dijalankan **per buku** |
| `src/app/api/admin/reports/export/route.ts` (CSV akuntan) | ekspor ledger dan "transaksi" menambah kolom `buku` (Cosystem / nama site); "pendapatan per bulan" hanya buku Cosystem |
| `src/app/admin/expenses/page.tsx`, posisi `/admin/reports/position` | lewat `getLedgerBalances`, ikut otomatis |

Tanda tangan fungsi SQL tidak diubah dan **tidak ada overload baru** dengan
parameter default (jebakan §19.2). Pembacaan per buku memakai fungsi bernama
baru.

### Pembaca per record: dibuat netral terhadap pembalik

Tiga tempat menghitung "sudah dibayar" sebagai jumlah debit `cash`
`reservation_payment_received` saja: `reservation_paid_total` (SQL),
`site-finance-actions.ts` (daftar tagihan Billing) dan
`reservation-detail-actions.ts` (halaman booking). Setelah koreksi RO10, debit
`cash` ada dua (asli + posting ulang) dan kredit `cash` satu (pembalik), jadi
cara hitung sekarang membaca **14.000.000** dibayar. Ketiganya diubah menjadi
**debit dikurangi kredit** untuk event itu. `reservation_unearned_balance`
sudah netto, tidak perlu diubah. Langkah cron `settle-short-reservations`
(`src/lib/cron/steps.ts`) hanya mengecek *ada tidaknya* entri; tetap benar.

Ini harus masuk **migration dan deploy yang sama** dengan koreksi RO10, kalau
tidak halaman booking RO10 menampilkan dobel.

### Pembaca baru: buku site

- `ledger_balances_for_site(p_site_id, p_from, p_to)` — sama dengan
  `ledger_balances`, untuk satu buku site.
- `ledger_revenue_by_month_for_site(p_site_id, p_months)` — pendapatan per
  bulan per aliran (`revenue_coworking`, `revenue_membership`,
  `revenue_sales`).
- Keduanya `SECURITY INVOKER`, `EXECUTE` hanya untuk `service_role` (pola
  §19.15). Pemeriksaan izin di server (`requireSiteAccess(siteId,
  "site.revenue")`), bukan di SQL.
- Halaman **Buku site** `/site/[id]/buku` di kelompok menu Back office, izin
  `site.revenue`: posisi (kas operator, pendapatan diterima di muka, piutang
  folio), pendapatan per aliran per bulan, dan tautan ekspor CSV buku itu.
  Hanya tampil untuk site pihak ketiga; site Cosystem sendiri tidak punya
  buku terpisah.

## Cek integritas §14, per buku

Hari ini lima cek, semua dihitung atas seluruh tabel. Setelah Tahap 0:

- **Buku Cosystem** (`NULL`): lima cek yang ada, membaca buku `NULL` saja.
  Cek 5 (`unearned_revenue`) jadi cocok lagi karena 3.500.000 milik Lokalima
  keluar.
- **Tiap buku site**, tiga cek baru:
  1. debit = kredit di buku itu;
  2. `unearned_revenue` buku site = jumlah `reservation_unearned_balance`
     reservasi site itu + saldo periode membership yang dibayar tapi belum
     diakui;
  3. `accounts_receivable` buku site = yang masih terutang di folio site itu
     (`folio_balance` untuk semua pemegang folio di site), seperti yang sudah
     diasersikan `scripts/test-folio.js`.
- Ditampilkan di `/admin` (izin `finance.view`, seperti sekarang) dengan nama
  site di tiap cek. Pemilik site tidak melihat cek integritas.

## Penjaga §20.7 yang dilepas, dan urutannya

Semua penolakan di bawah ada karena uang site pihak ketiga akan masuk buku
Cosystem. Setelah trigger buku jalan, alasan itu hilang.

| Penjaga | File | Menolak |
|---|---|---|
| `takePayment` | `src/lib/actions/site-booking-actions.ts` (~571) | catat pembayaran booking |
| penolakan folio booking | `site-booking-actions.ts` (~108) | tagih booking ke folio |
| `settleSiteSale` | `src/lib/actions/site-sale-actions.ts` (~275) | lunasi penjualan lepas |
| penolakan folio penjualan | `site-sale-actions.ts` (~172) | tagih penjualan ke folio |
| aksi folio | `src/lib/actions/folio-actions.ts` (~108, ~165) | pembayaran, koreksi, refund folio |
| tagih membership ke folio | `src/lib/actions/membership-actions.ts` (~288) | |
| `chargeGroupMembershipsToFolio` | `src/lib/actions/member-group-actions.ts` (~273) | folio grup massal |
| `payableHere` | `src/lib/member/booking-rules.ts` | booking member berbayar di panel member |
| `claimableAtSite` | `src/lib/member/claim-rules.ts` | klaim bayar selain membership |
| cek ulang saat klaim diterima | `src/lib/actions/payment-claim-actions.ts` (~136) | |
| `isThirdPartySite` | `src/lib/member/booking-read.ts` (~100) | teks dan tombol di panel member |

Plus teks "Site ini milik pihak lain. Tagihan folio belum bisa dicatat…" di
UI, dan komentar `§20.7` di kode yang tidak lagi benar.

**Urutan:**

1. Migration diterapkan ke produksi (`apply_migration`): kolom, trigger buku,
   penjaga `owner_id`, indeks, pembaca, koreksi RO10 — satu migration, satu
   transaksi.
2. Dicek di produksi: RO10 ada di buku Lokalima, buku Cosystem tanpa entri
   Lokalima, semua buku seimbang, `reservation_paid_total(RO10)` = 7.000.000.
3. Baru kemudian deploy kode yang melepas penjaga. Kalau urutannya terbalik,
   ada jendela di mana staf bisa mencatat uang Lokalima ke buku Cosystem.
4. Penjaga dilepas semua sekaligus, satu PR, bersama halaman Buku site dan
   `site.revenue` untuk pemilik.

## `site.revenue` untuk pemilik site (K9)

- `SITE_ROLE_PERMISSIONS.owner` di `src/lib/auth/site-permissions.ts` memegang
  `site.revenue`. `superstaff` tidak (bisa ditambah nanti, kata owner).
- Izin site memang per site (`requireSiteAccess`), jadi "hanya atas buku
  site-nya" sudah dijamin. Global `sites.finance_all` dan superadmin tetap
  memegangnya untuk semua site.
- Yang ikut terbuka bagi pemilik: kartu pendapatan dan margin di Dashboard
  site, HPP/margin di halaman booking dan Sales Report, halaman Buku site.
- Matriks tulisan tangan di `scripts/test-site-isolation.js` diperbarui:
  owner memegang `site.revenue`; peran lain tidak.

## Koreksi RO10 (K8)

Bagian dari migration yang sama, setelah trigger dan indeks dibuat:

1. Fungsi sekali pakai `rebook_third_party_site_entries()` mencari semua entri
   yang **merujuk record site pihak ketiga, ada di buku `NULL`, dan belum
   dibalik** (tidak ada entri lain yang `reversed_by`-nya menunjuk ke situ).
   Hari ini: 4 baris RO10.
2. Per entri, satu set pembalik di buku Cosystem: arah dibalik, jumlah sama,
   `reversed_by` = id asli, kolom record sama, `entry_date` = tanggal asli,
   deskripsi "Koreksi: dipindah ke buku <site> (keputusan owner 19 Des 2026)".
3. Per entri, satu salinan di buku site: arah dan jumlah asli,
   `reversed_by` kosong, kolom record sama, `entry_date` = tanggal asli.
4. Lewat `post_ledger_entries`, dikelompokkan per event asli supaya setiap set
   tetap seimbang dalam satu buku.
5. Migration menghitung dan `RAISE NOTICE` jumlah baris yang dipindah serta
   total per akun per buku, lalu **gagal** bila setelahnya masih ada entri
   record site pihak ketiga di buku `NULL` yang belum dibalik. Fungsinya
   di-`DROP` di akhir migration.

Hasil yang diharapkan (dengan angka hari ini):

- Buku Cosystem: `cash` 1.650.000, `unearned_revenue` 0, `revenue_coworking`
  0. Entri asli tetap ada (append-only), dinetralkan pembaliknya.
- Buku Lokalima: `cash` 7.000.000, `unearned_revenue` 3.500.000,
  `revenue_coworking` 3.500.000.
- Malam 16 Jan 2027 cron mengakui bulan kedua; trigger mengarahkannya ke buku
  Lokalima. `unearned_revenue` Lokalima jadi 0.

**Pertanyaan untuk owner (satu):** tanggal entri pembalik. Usulan saya
**tanggal asli** (16 Nov dan 16 Des 2026), sehingga laporan Cosystem
November dan Desember dihitung ulang tanpa uang Lokalima, seolah tidak pernah
salah. Alternatifnya tanggal koreksi (hari migration diterapkan): laporan
yang sudah pernah dibaca tetap sama, dan koreksinya tampil di bulan
Desember/Januari. Belum ada laporan yang diserahkan ke pihak luar, jadi saya
pilih tanggal asli. Brief menyebut "diposting ulang di buku Lokalima dengan
tanggal asli" dan tidak menyebut tanggal pembalik.

## Yang tidak dikerjakan Tahap 0

- **Komisi 5% dan Cosystem Pay** (Tahap 4). Uang yang dibayar online masuk
  rekening Cosystem, jadi satu pembayaran menyentuh dua buku. Rencananya: dua
  set entri, masing-masing seimbang dalam bukunya — buku Cosystem `cash` debit
  / akun utang ke site kredit; buku site akun piutang ke Cosystem debit /
  `unearned_revenue` kredit — lalu komisi 5% sebagai pendapatan Cosystem saat
  pencairan. Itu butuh dua akun baru dan jalur pengecualian dari aturan
  "buku ditentukan database"; diputuskan dan dibangun di Tahap 4. Desain
  Tahap 0 tidak menghalanginya.
- Refund membership (§20.8) tetap belum ada.
- Pencairan dan laporan komisi terutang (Tahap 4).
- Membership yang dibayar tunai di site pihak ketiga tidak pernah dijaga
  (§20.7, "Memberships paid in cash are not yet guarded"). Produksi hari ini:
  0 entri membership, jadi tidak ada yang perlu dikoreksi; setelah Tahap 0
  pembayaran itu otomatis masuk buku site.

## Tes

Baru: `scripts/test-site-books.js` (stack lokal, `seed-test-admin`):

1. **Seimbang per buku** — setelah semua skenario di bawah, debit = kredit di
   setiap `book_site_id`, dan di buku `NULL`.
2. **Site pihak ketiga** — pembayaran reservasi, penyelesaian booking per jam,
   bulan kontrak, pembayaran membership dan pengakuannya, penjualan lepas,
   folio (tagih, bayar, koreksi, refund), bukti bayar yang diterima: semua
   entrinya ber-`book_site_id` = site itu, dan saldo semua akun buku `NULL`
   **tidak berubah** (dibandingkan sebelum dan sesudah).
3. **Site Cosystem sendiri** (`owner_id` kosong) — entri yang sama masuk buku
   `NULL`, seperti hari ini.
4. **Cron** — `recognise_due_reservation_periods`,
   `recognise_due_membership_periods`, `post_due_folio_membership_periods`
   mengakui ke buku yang benar.
5. **Set campuran ditolak** — `post_ledger_entries` dengan entri dua buku →
   `mixed_books`, tidak ada baris yang tertulis.
6. **Nilai pemanggil diabaikan** — entri yang mengirim `book_site_id` lain
   tetap masuk buku hasil turunan.
7. **`owner_id` terkunci** — mengubah `owner_id` kosong↔terisi pada site yang
   punya entri → `site_book_locked`; pada site tanpa entri → boleh.
8. **Sekali-saja tetap jalan** — insert duplikat langsung untuk tiap indeks
   yang dibuat ulang → 23505.
9. **Koreksi RO10** — fixture berbentuk RO10 (akhir 23:59:59, §19.23),
   dibayar dan satu bulan diakui di buku `NULL` sebelum migration; setelah
   migration: buku Cosystem netral, buku site benar, `reservation_paid_total`
   = 7.000.000, migration kedua kalinya tidak memindah apa pun.
10. **Pembaca** — `ledger_balances` tidak memuat buku site;
    `ledger_balances_for_site` memuatnya; cek integritas per buku hijau.

Diperbarui: `test-site-isolation` (matriks `site.revenue` owner; halaman dan
aksi Buku site ditolak untuk site lain dan peran tanpa izin;
penolakan §20.7 yang lama diganti dengan asersi "diterima dan masuk buku
site"), `test-walk-in-sales` (butir 5 terbalik), `test-folio`,
`test-payment-channels`, `test-membership-ledger`, `test-unit-reservations`.
Plus `check-migration-completeness` dan `audit-anon-exposure --verify`.

Uji lokal: `npx supabase migration up --local`, lalu `npx supabase db reset`
sekali untuk memastikan seluruh riwayat masih bisa di-replay. Produksi lewat
`apply_migration`. **Tidak pernah `supabase db push`.**

## Risiko migrasi

- **Trigger di jalur panas.** Setiap insert ke `ledger_entries` mencari site
  dari record-nya (paling jauh dua join). Volume hari ini puluhan baris per
  hari; dapat diabaikan. Dicek dengan `EXPLAIN` di stack lokal.
- **Indeks sekali-saja dibuat ulang.** `DROP INDEX` + `CREATE UNIQUE INDEX`
  di dalam satu transaksi migration; tabelnya kecil (14 baris di produksi),
  jadi kuncinya sebentar. Selama transaksi, tidak ada jendela tanpa penjaga.
- **Fungsi uang tidak diubah**, jadi risiko §19.2 (overload) dan §19.7 (file
  migration yang tidak melakukan yang ditulisnya) kecil; perbandingan md5
  badan fungsi uang sebelum dan sesudah migration dijadikan langkah cek.
- **Deploy kode sebelum migration** akan melepas penjaga sebelum buku terpisah
  — dicegah dengan urutan di atas.
- **Membalik entri yang salah.** Fungsi koreksi hanya menyentuh entri yang
  record-nya milik site ber-`owner_id`; angka dicetak `NOTICE` dan dicocokkan
  dengan tabel di atas sebelum PR di-merge.
- **`owner_id` Lokalima dikosongkan suatu hari** — sesudah Tahap 0 ditolak
  oleh `site_book_locked`, sengaja. Bila Cosystem mengambil alih site itu,
  perlu keputusan dan koreksi tersendiri.

## Bagian System Reference yang perlu diperbarui owner

Tidak diubah oleh sesi ini (AGENTS.md). Setelah langkah 2 selesai: §13
(kolom buku, trigger, indeks sekali-saja yang baru, koreksi RO10), §14
(laporan hanya buku Cosystem, cek integritas per buku, Buku site), §20.7
(ditutup: buku per site; `site.revenue` untuk pemilik), §21 (halaman Buku
site, penjaga yang dilepas).
