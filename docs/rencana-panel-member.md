# Rencana: akun Cosystem & panel member site

Status (13 Des 2026): **fase 1–7 sudah dikerjakan, kecuali Cosystem Pay.**
Fase 1 (profil jadi akun, PR #69), fase 2 (penyewa = member,
`20261217090000_residents_become_members.sql`, PR #71), fase 3 (beranda &
subhalaman site, PR #72), fase 4 (Tagihan & Membership per site, PR #73).
Fase 5 (booking, **saklar nyala**), fase 6 (bukti bayar, **saklar mati**) dan
fase 7 (hapus kolom lama) dikerjakan 13 Des 2026 — lihat "Catatan pembangunan
fase 5–7". Bayar online lewat Cosystem Pay belum dibangun: menunggu keputusan
#1, #4, #5 di `docs/rencana-pembayaran-site.md`.

Keputusan owner yang sudah ada (7 Des 2026, sesi yang sama):

- **A. Semua disatukan di `/account`.** Satu akun, satu tempat. Dari sana orang
  bisa masuk ke **subhalaman per site** tempat ia member.
- **B. Data member jadi data akun.** Nama panggilan, foto, Telegram, dan
  seterusnya milik orangnya, bukan milik site — diisi sekali, dipakai di semua
  site.
- **C. Penyewa hunian otomatis jadi member site itu**, kecuali hunian/property
  itu tidak punya pengelola site.
- **D. Booking dan bayar online** disiapkan tempatnya tapi **dimatikan dulu**.

Butir lain di "Keputusan owner (sisa)" juga sudah diputuskan: owner
mengikuti semua usulan (7 Des 2026, "ikut semua usulmu"). Rencana siap
dikerjakan mulai fase 1.

## Tujuan

Cosystem adalah satu ekosistem: satu orang bisa **menyewa kamar di sebuah
coliving dan sekaligus member di sebuah coworking**, plus menyewa unit lewat
marketplace. `/account` adalah rumahnya di ekosistem itu:

1. **Beranda** yang menggabungkan semua tempat dan semua tagihannya.
2. **Profil** yang ia atur sendiri, berlaku di semua site.
3. **Subhalaman per site**: info penting site itu — membership dan kuota,
   kamar/kontrak, tagihan, event, peraturan, kontak.
4. Booking dan bayar online: tempatnya ada, fiturnya mati (D).

Panel ini milik orangnya, bukan staf: tidak ada data member lain, tidak ada
catatan internal staf, tidak ada angka keuangan site.

## Yang sudah ada (titik berangkat)

- **`/account`** (dulu `/dashboard`), dengan `AccountSidebar`:
  - **nyata:** `/account/unit` (sewa marketplace dari tabel `bookings`,
    `src/lib/guest/unit.ts`), `/account/bookings`, `/account/viewings`,
    `/account/statement` (laporan akun + kredit/cashback), `/account/receipts`;
  - **placeholder:** halaman beranda `/account` (angka contoh, konsultasi
    palsu), `/account/appointments`, sebagian `/account/saved`;
  - **tautan mati:** `/account/settings` di sidebar, halamannya tidak ada.
  - `landingPath` sudah mengirim orang yang bukan staf/pemilik ke `/account`.
- **`site_members`**: satu baris per (site, user). Selain kolom hubungan
  (`status`, `joined_on`, `group_id`, `company_name`, `notes`, `added_by`),
  saat ini juga menyimpan **data pribadi per site**: `nickname`, `gender`,
  `profession`, `birth_year`, `social_media`, `telegram`, `telegram_id`,
  `photo_key`. Baris dibuat hanya lewat formulir pendaftaran atau staf.
- **`public.users`**: `name`, `email`, `phone_whatsapp`, `username`.
- **`memberships`**, **`unit_reservations`** (`user_id`, `letting_mode`
  `hourly`/`daily`/`monthly`/`lease`), **folio** (`folio-read.ts`,
  `StatementSheet`, `/tagihan/[token]` dengan "Cara membayar" dari
  `site_payment_channels`), **`events`** (`visibility`
  `internal`/`members`/`public`), **peraturan**, banner & kontak site,
  `TelegramConnect`.
- **`properties.site_id`**: listing marketplace bisa ditautkan ke site;
  hampir semuanya `NULL`.
- Aksi staf `updateSiteMember` dan persetujuan formulir
  (`member-form-actions.ts`) — sumber aturan validasi. Persetujuan formulir
  **hanya mengisi field yang kosong** pada member yang sudah ada.

## Struktur `/account`

```
/account                         Beranda ekosistem
/account/profil                  Profil (data akun, termasuk ex-data member) + password
/account/site/[id]               Dashboard site (subhalaman member)
/account/site/[id]/event         Event site itu (+ /event/[eventId])
/account/site/[id]/tagihan       Tagihan & riwayat bayar di site itu
/account/site/[id]/membership    Membership, kuota, booking & kontrak (baca saja)
/account/site/[id]/peraturan     Peraturan site
/account/unit, /bookings, /viewings, /statement, /receipts, /saved   tetap (marketplace)
/api/account/photo               foto profil sendiri (link R2 berumur pendek)
```

- `/account/settings` (tautan mati) diganti `/account/profil`.
- `/account/appointments` dan isi placeholder beranda **dibuang**.
- `landingPath` tidak perlu diubah: sudah ke `/account`. Staf/pemilik yang juga
  member masuk ke `/account` lewat menu akun di header (`accountAreas`).

### Sidebar (`AccountSidebar`)

```
Beranda
Profil
── Site saya ─────────
  Lokalima Coliving        → /account/site/<id>
  Co&co Coworking          → /account/site/<id>
── Marketplace ───────
  Unit Saya · Bookings · Viewings · Tersimpan
Laporan akun
```

Grup "Site saya" hanya muncul bila ada site; "Marketplace" hanya item yang
berisi. Di dalam subhalaman site, sub-menu site (Dashboard, Event, Tagihan,
Membership, Peraturan) tampil di bawah nama site yang aktif. Di ponsel jadi
bilah bawah + pemilih site.

### Beranda (`/account`)

Gabungan semua yang dimiliki orang itu, urut dari yang paling mendesak:

1. **Sapaan** (nama panggilan, fallback nama depan) dan foto.
2. **Tagihan** dari semua site — **per site, tidak pernah dijumlah jadi satu
   tombol bayar**, karena setiap site penerima uang yang berbeda (pemilik,
   kanal, buku besar sendiri): "Lokalima Coliving — Rp X · Co&co — Rp Y",
   masing-masing ke `/account/site/[id]/tagihan`.
3. **Kartu per site**, wajahnya sesuai jenis site:
   - hunian → kamar/unit, kontrak sampai kapan, sisa hari;
   - workspace → paket membership, periode, sisa kuota bulan ini.
4. **Sewa marketplace** yang tidak punya site (property tanpa `site_id`) —
   kartu dari `/account/unit`.
5. **Event mendatang dari semua site** dalam satu linimasa, berlabel nama site.
6. Nanti: "Jelajahi site lain" (`/search-site`); booking lintas site (ikut
   saklar booking).

Orang tanpa site dan tanpa sewa melihat beranda kosong yang jujur ("Belum ada
tempat") dengan tautan ke `/search-site` — bukan angka contoh.

### Subhalaman site (`/account/site/[id]`)

- **Dashboard:** banner site, status member, team, "member sejak"; tagihan
  site ini; membership aktif + kuota (`membership_usage`), peringatan bila
  berakhir ≤ 14 hari; kamar/kontrak berjalan; 3 event terdekat; info site
  (jam, alamat + Maps, kontak, peraturan).
- **Event:** `visibility IN ('members','public')` dan `status = 'confirmed'`;
  tab "Sudah lewat" (90 hari); `internal`/`draft` tidak pernah tampil; event
  batal ≤ 7 hari lagi tampil berlabel "Dibatalkan". Detail tanpa
  `expected_attendees`/`notes`. Tombol "Tambahkan ke kalender" (`.ics`).
  Belum ada RSVP.
- **Tagihan:** folio pribadi (holder `member`), lembar per periode
  (`buildStatement` + `StatementSheet`), "Cara membayar" dari kanal manual,
  cetak/unduh.
- **Membership:** riwayat membership, kuota, booking/kontrak milik orang ini di
  site ini — baca saja.
- **Peraturan:** `HouseRulesView`.

### Catatan pembangunan fase 3

- Guard: `src/lib/auth/member-access.ts` — `requireAccountUser`,
  `siteMembership` (route handler) dan `requireSiteMember(id, { activeOnly })`.
  Id site hanya uuid; slug, site draft/tutup, dan bukan member semuanya 404.
- Bacaan: `src/lib/member/account-read.ts` (kolom eksplisit, bukan server
  action); aturan event + `.ics` di `src/lib/member/event-rules.ts` (murni,
  dites `scripts/test-member-site-pages.js`).
- Gambar banner untuk member lewat **route baru**
  `/api/account/site/[id]/photo?brand=logo|header` (cek keanggotaan), karena
  `/api/site/[id]/photo` mensyaratkan `site.view` staf. `SiteBanner` mendapat
  prop `imageBase`. `.ics` di `/api/account/site/[id]/event/[eventId]/ics`.
- Sidebar menyebut grupnya **"Tempat saya"** (bukan "Site saya": kata yang
  dipakai beranda dan direktori). Tagihan per site belum tampil di beranda —
  itu fase 4.
- Member `inactive`: dashboard hanya menampilkan pemberitahuan + kontak site;
  Event dan Peraturan 404; tanpa sub-menu. Fase 4 menambah Tagihan dan
  Membership (item `inactive: true` di `MEMBER_SITE_NAV`).
- `/account/appointments` jadi redirect ke `/account` (email lama dan form
  konsultasi masih menautnya); dibuang dari sidebar dan menu akun.
  `/account/support` (placeholder) tidak lagi di sidebar, halamannya tetap
  (ditaut dari detail unit).

### Catatan pembangunan fase 4

- **Tagihan tidak hanya folio.** Rencana menyebut folio pribadi, tetapi uang
  member ke site lewat tiga buku: folio (holder `member`), **termin kontrak**
  (`reservation_instalments`; kontrak tanpa termin = `total_price` −
  `reservation_payments`) dan **bulan membership di luar folio**
  (`membership_periods` belum `paid_at`). Kalau hanya folio, penghuni coliving
  melihat "Rp0" padahal sewanya jatuh tempo. Jadi "harus dibayar" per site =
  folio terbuka + termin/bulan yang tanggalnya ≤ hari ini; sisanya "akan
  ditagihkan". Yang sudah ada di folio (`folio_charges.reservation_id` /
  `membership_period_id`) tidak dihitung dua kali. Aturan murni di
  `src/lib/member/bill-rules.ts`, bacaan di `src/lib/member/bills-read.ts`.
- Kontrak batal/kedaluwarsa dan pembayaran `refunded` tidak menagih; kontrak
  `completed` yang masih punya termin `due` tetap menagih. Membership batal
  tidak menagih; membership `expired` dengan bulan belum lunas tetap.
- **`/account/site/[id]/tagihan`**: ringkasan (harus dibayar, lewat jatuh
  tempo, akan ditagihkan), daftar "Di luar folio", lalu lembar folio yang
  sama dengan staf dan tautan kirim (`StatementSheet` + "Cara membayar"),
  per bulan (`?bulan=YYYY-MM`, dari bulan bergabung, maks 24 bulan), cetak /
  simpan PDF. `credit_limit` dikosongkan sebelum dirender. Member yang punya
  team diberi catatan bahwa pemakaian team ditagih ke team (keputusan #4).
- **`/account/site/[id]/membership`**: yang berjalan (kartu kontrak +
  membership dengan kuota), riwayat membership (status, lunas/belum),
  semua kontrak dengan statusnya, booking per jam/harian atas nama orang itu
  (90 hari + mendatang). Baca saja.
- Member `inactive`: menu Dashboard (pemberitahuan + tagihan + kontak),
  Tagihan, Membership. Event dan Peraturan tetap 404.
- Beranda: bagian **Tagihan** di atas, satu baris per site yang masih harus
  dibayar (termasuk site tempat ia sudah tidak aktif), tidak pernah
  dijumlah. Dashboard site: kartu tagihan di kolom kanan.
- Saat cetak, sidebar dan bilah bawah disembunyikan (`print:hidden`).
- Tidak ada tombol atau rute bayar (`MEMBER_FEATURES.onlinePayment`).

### Catatan pembangunan fase 5–7 (13 Des 2026)

Owner: "Jalankan fase 5,6,7", lalu "Fase 5 saja dulu. Apakah bisa jalan
dengan pembayaran manual?" dan "Bukti bayar saja". Dibaca: saklar booking
dinyalakan, bukti bayar dibangun tapi saklarnya mati, Cosystem Pay ditunda.

**Fase 5 — booking (`MEMBER_FEATURES.booking = true`).**

- `/account/site/[id]/booking` (member aktif saja; 404 kalau saklar mati):
  unit per jam/harian yang `available` dan berharga di site itu — unit yang
  sama dengan yang dibooking front office. Bulanan/sewa tetap kontrak staf.
- Harga dihitung di server, urutannya sama dengan front office: tarif ×
  lama → bagian yang ditanggung kuota (`passKind`, kini dipakai bersama di
  `src/lib/member/booking-rules.ts`) gratis → diskon member → voucher. Tidak
  ada diskon manual. Satu kursi, atas nama orangnya (`user_id`), dengan
  membership miliknya yang mencakup tanggal itu (yang kuotanya paling banyak
  menanggung, lalu diskon terbesar). Tombol "Cek harga" lalu "Booking
  sekarang".
- Batas: per 30 menit, di dalam jam operasional, maks 12 jam / 14 hari, maks
  60 hari ke depan, tidak di masa lalu.
- **Pembayaran manual:** sisa yang harus dibayar masuk **folio pribadi**
  member (`charge_reservation_to_folio`, booking jadi `confirmed`), lalu
  dibayar lewat kanal di Tagihan › Cara membayar dan dicatat staf seperti
  folio biasa. **Site ber-`owner_id`** (termasuk Co&Co Lokalima): aplikasi
  belum boleh mencatat folio/pembayaran booking di sana (§20.7), jadi dari
  panel hanya booking yang **Rp0** (ditanggung membership); booking berbayar
  tetap di meja front office.
- Batal sendiri: sebelum mulai, belum dibayar, bukan milik event; tagihan
  folio yang masih `pending` otomatis `void` (`folio_reservation_status_guard`).
- Aksi: `src/lib/actions/member-booking-actions.ts` (`quoteMyBooking`,
  `bookMyUnit`, `cancelMyBooking`), semuanya cek saklar + `siteMembership`
  di server. Menu "Booking" di sub-menu site (aktif saja); tautan dari judul
  Membership di dashboard site.

**Fase 6 — bukti bayar (`MEMBER_FEATURES.paymentProof = false`).** Fase 2
rencana pembayaran; rinciannya di `docs/rencana-pembayaran-site.md`
("Fase 2: yang dibangun"). Sisi member (Tagihan › "Sudah membayar?") dan
kotak "Terima bukti bayar" di kanal tersembunyi selama saklar mati; antrean
staf di Finance tampil kalau saklar nyala atau ada klaim. Cosystem Pay
(`onlinePayment`) belum dibangun.

**Fase 7 — bersih-bersih.** `20261229090000_drop_member_profile_columns.sql`
(produksi: `20261213024454`): delapan kolom profil lama di `site_members` dan
dua fungsi backfill dihapus, dengan guard yang menolak bila ada nilai yang
belum ada di `users` (di produksi: 0 baris berisi). `discardPhotoIfUnused`
tidak lagi mencari di `site_members`. `test-member-profile-account` diganti
isinya: memeriksa hasil fase 7 (backfill-nya sudah dites 24/24 di PR #69).

## B. Data member jadi data akun

### Pembagian kolom

| tetap di `site_members` (hubungan dengan site) | pindah ke `users` (milik orangnya) |
|---|---|
| `status`, `joined_on`, `group_id`, `notes` (catatan staf), `added_by`, `credit_limit`, `company_name` (perusahaan penagih bisa beda per site) | `nickname`, `gender`, `profession`, `birth_year`, `social_media`, `telegram`, `telegram_id`, `photo_key` |

`name`, `phone_whatsapp`, `username` memang sudah di `users`.

### Migration (`…_member_profile_to_account.sql`)

1. Tambah kolom di `users` dengan CHECK yang sama dengan di `site_members`.
2. **Backfill**: per user dan per kolom, ambil nilai tidak-`NULL` dari baris
   `site_members` yang **terakhir diperbarui**, hanya bila kolom di `users`
   masih kosong. `telegram_id` terverifikasi menang atas `telegram` ketikan.
   Jumlah konflik (orang dengan nilai berbeda di dua site) dicek sebelum dan
   sesudah, seperti pola migration kanal pembayaran.
3. Kolom lama di `site_members` **dibiarkan** selama jendela deploy, ditandai
   deprecated; dihapus di migration berikutnya setelah semua pembaca pindah
   (pola `sites.payment_methods`).
4. Kolom `users.profile_updated_at` (kapan orangnya terakhir mengubah profil).
5. `site_member_applications` tidak berubah — itu isian formulir; persetujuan
   menyalinnya ke `users`.

Foto: kunci R2 lama (berawalan id site) tetap sah, cukup dipindah
penunjuknya; unggahan baru disimpan dengan awalan akun. Route staf
`/api/site/[id]/member-photo` membaca `users.photo_key` — tetap dengan syarat
`site.members.view` **dan** orang itu member site tersebut.

### Siapa boleh mengubah data akun

- **Orangnya sendiri**, kapan saja, di `/account/profil`.
- **Persetujuan formulir pendaftaran** tetap **hanya mengisi yang kosong**.
  Ini penting: formulir publik bisa diisi siapa saja dengan email orang lain;
  kalau persetujuan boleh menimpa, orang asing bisa mengubah profil akun
  korban di semua site.
- **Staf site** hanya boleh mengedit data akun selama **akun itu belum pernah
  login** (akun yang dibuat staf untuk member yang belum aktif). Setelah
  orangnya pernah login, profil miliknya: staf melihatnya baca-saja dengan
  catatan "diatur oleh member". Alasannya: data ini kini tampil di semua site,
  jadi staf site A tidak boleh mengubah apa yang dilihat site B. Aturan
  "akun staf/pemilik tidak diubah dari sini" (`isPlainMember`) tetap.
  Cara ini tidak membocorkan ke staf bahwa orangnya juga member di site lain.
- Email tetap tidak bisa diganti dari mana pun di fase ini.

## C. Penyewa hunian otomatis jadi member

> **Dibangun (fase 2)** di `20261217090000_residents_become_members.sql`, dengan
> tiga penyesuaian terhadap rencana di bawah: (1) lewat **trigger** AFTER
> INSERT/UPDATE di `unit_reservations` dan `bookings`, bukan di dalam tiap fungsi
> pembuat kontrak — supaya jalur mana pun (RPC, impor register, akun yang
> ditautkan belakangan) kena aturan yang sama; (2) sewa marketplace hanya
> `booking_type = 'long_term'` yang **`confirmed`** — `pending` di marketplace
> adalah tahanan belum bayar yang kedaluwarsa sendiri dalam 48 jam, dan
> `short_stay` setara menginap harian; (3) `added_by` NULL karena kedua tabel
> tidak mencatat siapa pembuat kontraknya — catatan "Otomatis dari kontrak
> <kode>" / "Otomatis dari sewa <kode>" yang menandai asalnya. Perubahan
> pending → confirmed tidak mengaktifkan lagi member yang dinonaktifkan staf.
> Tes: `scripts/test-residents-become-members.js`.
>
> Supaya aturan ini berbuah, kontrak perlu akun: subpanel **Kontrak**
> (`/site/[id]/kontrak`, `create_unit_contract` di `20261218090000`) membuat
> kontrak dengan akun penyewa, dan "Tautkan akun" di halaman kontrak menautkan
> akun ke kontrak lama dari register.

**Aturan:** orang yang menyewa unit hunian di sebuah **site** otomatis punya
baris `site_members` aktif di site itu.

- **Pemicu:** `unit_reservations` dengan `letting_mode IN ('monthly','lease')`
  di site berjenis hunian (kelompok `residence`: kos, coliving, apartemen —
  `taxonomy.ts`), status `pending`/`confirmed`. Juga sewa marketplace
  (`bookings`) pada property yang `site_id`-nya terisi.
- **Pengecualian ("tidak ada pengelola site"):** property marketplace dengan
  `site_id IS NULL` — tidak ada site, jadi tidak ada keanggotaan; sewanya
  tetap tampil di `/account/unit` seperti sekarang.
- **Bukan pemicu:** booking per jam/harian (ruang rapat, day pass) oleh tamu
  di coworking — tamu tidak otomatis jadi member.
- **Cara:** di database, dalam fungsi pembuat reservasi/kontrak (bukan di kode
  aplikasi), `INSERT … ON CONFLICT (site_id, user_id) DO UPDATE SET status =
  'active'` bila baris lama `inactive`. Dengan begitu front office, formulir,
  dan jalur mana pun yang membuat kontrak ikut. `added_by` = staf yang membuat
  kontrak; `notes` = "Otomatis dari kontrak <kode>".
- **Backfill** di migration yang sama: semua kontrak hunian yang masih
  berjalan.
- **Saat kontrak berakhir:** tidak ada yang otomatis; status tetap urusan
  operator, seperti aturan `site_members` sekarang ("status is the operator's,
  not a date") — Keputusan sisa #3.

## D. Fitur yang dimatikan: booking & bayar online

- `src/lib/member/features.ts`:
  `export const MEMBER_FEATURES = { booking: false, onlinePayment: false } as const;`
  Konstanta kode — mematikannya tanpa migration, menyalakannya butuh deploy
  yang disengaja beserta tesnya. Nanti bisa naik jadi pengaturan per site.
- Selama `false`: tombol, kartu, dan rute **tidak dirender**; tidak ada server
  action. Saat dibangun, setiap aksi wajib memeriksa saklar di server.
- Booking nanti lewat `create_unit_reservation_if_available`, unit khusus
  member, potong kuota `membership_usage`. Bayar online mengikuti
  `docs/rencana-pembayaran-site.md` (fase 2 bukti bayar, lalu Cosystem Pay);
  §20.7 tetap berlaku.

## Akses & keamanan

- `requireAccountUser()` untuk semua `/account/**`; `requireSiteMember(siteId)`
  (`src/lib/auth/member-access.ts`) untuk `/account/site/[id]/**`: baris
  `site_members` milik sesi di site itu, site aktif; bukan member →
  `notFound()`.
- Bacaan lewat admin client, **selalu difilter** `user_id` sesi (dan
  `site_id`). Tidak ada id member/folio/membership dari URL atau form yang
  dipercaya tanpa dicocokkan ke sesi.
- Tipe data untuk client dipilih kolomnya secara eksplisit (`AccountSiteView`
  dsb.) — `notes`, `credit_limit`, `added_by` tidak pernah terserialisasi.
- Aksi `updateMyProfile(fd)` (`src/lib/actions/account-actions.ts`): daftar
  putih field; validasi dipakai bersama dengan aksi staf lewat
  `src/lib/coworking/member-fields.ts`; password lewat Supabase Auth dengan
  password lama.
- **Privasi antar site:** hanya orangnya yang melihat gabungan. Staf site A
  tidak melihat keanggotaan, kontrak, atau tagihannya di site B. Data akun
  (nama panggilan, foto, dll.) memang terlihat oleh semua site tempat ia
  member — halaman Profil menjelaskan ini.

## UI

- Token dan aturan dari `DESIGN.md`, tanpa hex. Mobile-first.
- Dwibahasa lewat `src/lib/i18n/strings.ts` (`account.*`, `member.*`).
- `/account` sekarang campuran bahasa Inggris ("My Account", "Saved Listings");
  ikut dirapikan ke i18n.

## Fase

| fase | isi | migration? |
|---|---|---|
| **1. Profil jadi akun** | migration B (kolom `users`, backfill, `profile_updated_at`), semua pembaca/penulis pindah (panel staf Members, formulir, persetujuan, foto, Telegram), aturan edit staf, `/account/profil` | ya |
| **2. Penyewa = member** | migration C (fungsi kontrak, backfill), tes jalur front office & marketplace | ya |
| **3. Beranda & subhalaman site** *(selesai)* | `requireSiteMember`, beranda baru (buang placeholder), sidebar "Site saya", Dashboard/Event/Peraturan site, `MEMBER_FEATURES` | tidak |
| **4. Tagihan & riwayat** *(selesai)* | Tagihan dan Membership per site, tagihan per site di beranda | tidak |
| **5. Booking** *(selesai, nyala)* | booking dari subhalaman site | tidak |
| **6. Bayar online** *(bukti bayar selesai, mati; Cosystem Pay belum)* | bukti bayar, lalu Cosystem Pay | ya (`20261230090000`) |
| **7. Bersih-bersih** *(selesai)* | hapus kolom profil lama di `site_members` | ya (`20261229090000`) |

Fase 1 dulu karena mengubah tempat data; halaman yang dibangun sesudahnya
langsung membaca dari `users`.

## Keputusan owner (sisa) — diputuskan 7 Des 2026: semua usulan

1. **URL site pakai id**: `/account/site/[id]`.
2. **Member `inactive`**: subhalaman site tetap bisa dibuka, **hanya Tagihan
   dan Membership** (untuk melunasi sisa tagihan); tanpa event dan dashboard.
3. **Kontrak hunian berakhir**: keanggotaan **tetap aktif sampai staf
   menonaktifkan**; tidak ada yang otomatis.
4. **Folio team**: member **hanya melihat folio pribadinya**; folio team
   dilihat staf saja.
5. **Booking & bayar online selama mati**: **disembunyikan total**.
6. **Event**: `members` **dan `public`** ditampilkan; RSVP belum (fase nanti).
7. **Staf mengedit profil member**: **hanya selama akun belum pernah login**;
   sesudahnya baca-saja "diatur oleh member".

## Tes

- `scripts/test-account-portal.js` (Playwright, pola `test-site-isolation`):
  - orang yang member di X dan Y melihat keduanya di beranda, tagihan per
    site; staf X tidak melihat apa pun tentang Y;
  - `/account/site/[Y]` untuk bukan member Y → 404, lewat id apa pun;
  - event `internal`/`draft` tidak tampil; `notes`/`credit_limit` tidak ada di
    HTML/payload RSC;
  - `updateMyProfile` mengabaikan `status`, `group_id`, `notes`, `user_id`
    sisipan; username bentrok ditolak;
  - formulir dengan email orang lain tidak menimpa profilnya;
  - staf tidak bisa mengedit profil akun yang pernah login;
  - kontrak hunian baru → baris `site_members` aktif; booking per jam tamu →
    tidak; property tanpa `site_id` → tidak;
  - tidak ada tombol/rute booking dan bayar online selama saklar `false`.
- Level database (pola `test-payment-channels.js`): backfill B (konflik antar
  site, `telegram_id` menang), pemicu C dan backfill-nya.
- `test-admin-nav`, `test-members-ui`, `test-site-isolation` disesuaikan
  (data profil kini dibaca dari `users`).

## System Reference

Tidak diubah oleh rencana ini. Bila dikerjakan: §2 (kolom pindah dari
`site_members` ke `users`, pemicu keanggotaan), §21 (akun & subhalaman
member, penyewa = member), aturan akses, daftar rute. Owner yang memutuskan
isinya.
