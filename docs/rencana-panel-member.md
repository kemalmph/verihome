# Rencana: panel & dashboard member site

Status (7 Des 2026): **rencana, belum ada kode atau migration.** Butir di
"Keputusan owner" sebaiknya dijawab sebelum fase 1 dikerjakan; semuanya punya
usulan bawaan, jadi pekerjaan bisa mulai dengan usulan itu bila owner setuju.

## Tujuan

Member site — user Cosystem yang punya baris di `site_members` untuk sebuah
site — punya panel sendiri untuk:

1. **Melihat informasi yang penting baginya** di site itu: status member,
   membership dan kuotanya, unit/kontrak, tagihan, event, peraturan, kontak site.
2. **Mengedit data pribadinya sendiri** tanpa harus minta staf.
3. **Melihat event** site yang memang ditujukan untuk member.
4. **Booking** dan **bayar online** — **disiapkan tempatnya, tapi dimatikan**
   untuk sementara. Tidak ada aksi server untuk keduanya di fase ini.

Panel ini untuk member, bukan staf: tidak ada data member lain, tidak ada
catatan internal staf, tidak ada angka keuangan site.

## Yang sudah ada (titik berangkat)

- **`site_members`** (20261201210000): satu baris per (site, user), `status`
  `active`/`inactive`, `company_name`, `notes` (catatan staf), `joined_on`,
  `group_id` (team), `gender`, `profession`, `nickname`, `birth_year`,
  `social_media`, `telegram` + `telegram_id`, `photo_key` (R2 privat).
  Service-role saja (RLS on, tanpa policy).
- **`public.users`**: `name`, `email` (login), `phone_whatsapp`, `username`.
  Dipakai lintas site — satu orang, satu profil.
- **`memberships`** → `site_member_id`; paket, periode, kuota per bulan
  (`day_passes_per_month`, `meeting_room_hours_per_month`), status bayar.
  Pemakaian kuota dihitung `membership_usage(membership_id, bulan)`.
- **`unit_reservations`** (`user_id`, `membership_id`, `event_id`): booking
  ruang dan kontrak hunian.
- **Folio** (`folio_charges`/`folio_payments`, `src/lib/coworking/folio-read.ts`,
  holder `member` atau `group`), lembar tagihan `StatementSheet`, tagihan
  publik bertoken `/tagihan/[token]` yang sudah menampilkan "Cara membayar"
  dari `site_payment_channels` (PR #62).
- **`events`**: `visibility` `internal` / `members` / `public`, `status`
  `draft` / `confirmed` / `cancelled` / `done`; ruangnya lewat
  `unit_reservations.event_id`.
- **Peraturan** (`house-rules-read.ts`, `HouseRulesView`), banner site
  (header + logo), kontak site (PR #49), `TelegramConnect`.
- **Aksi staf** `updateSiteMember` (`src/lib/actions/site-member-actions.ts`)
  — sumber aturan validasi (`parseTelegram`, `parseBirthYear`,
  `parseUsername`, `claimUsername`, `readPhoto`/`storePhoto`).
- **Login**: email atau username (`src/lib/auth/username.ts`); member baru
  dari formulir pendaftaran memilih username + password.
- **Masalah sekarang:** user yang hanya member (bukan staf/pemilik) mendarat
  di `/account` (`landingPath` → fallback), yang isinya masih placeholder
  marketplace VeriHome lama. Member belum punya tempat apa pun.

## Bentuk panel

### Rute

```
/member                      Beranda ekosistem: semua site orang ini (lihat bagian berikut)
/member/[id]                 Dashboard
/member/[id]/profil          Data pribadi (bisa diedit)
/member/[id]/event           Event (daftar) — /event/[eventId] untuk detail
/member/[id]/tagihan         Tagihan & riwayat bayar
/member/[id]/membership      Membership, kuota, booking & kontrak (baca saja)
/member/[id]/peraturan       Peraturan site
/api/member/[id]/photo       foto profil sendiri (link R2 berumur pendek)
```

`[id]` = id site, sejajar dengan `/site/[id]` milik staf.

### Navigasi

- Sidebar sendiri (pola `AppSidebar`/`DashboardUserMenu`), di ponsel jadi
  bilah bawah — member lebih banyak membuka dari HP.
- `MenuInput` mendapat `memberSites`. Orang yang juga staf/pemilik melihat grup
  tambahan "Membership saya" di sidebar biasa; yang hanya member tidak melihat
  menu staf sama sekali.
- `landingPath`: bila tidak ada menu staf/pemilik tetapi ada site member aktif
  → `/member` (bukan `/account`).
- Banner site (foto header + logo bulat) di atas setiap halaman, seperti panel
  staf.

### Dashboard (`/member/[id]`)

Urutan dari yang paling sering dicari:

1. **Sapaan** pakai `nickname` (fallback nama depan), foto, status member,
   team (bila ada), "member sejak `joined_on`".
2. **Tagihan** — sisa yang harus dibayar (folio `owed`), jatuh tempo terdekat,
   tombol "Lihat tagihan". Bila lunas: "Tidak ada tagihan".
   Tombol **Bayar online** tidak tampil (lihat "Fitur yang dimatikan").
3. **Membership aktif** — nama paket, periode, sisa hari, status bayar periode;
   kuota bulan ini: jam ruang rapat terpakai/jatah, day pass terpakai/jatah
   (`membership_usage`). Peringatan bila berakhir ≤ 14 hari.
4. **Unit / kontrak** (bila punya reservasi berjalan di site ini): unit,
   periode kontrak, tanggal berakhir. Untuk hunian ini kartu utama.
5. **Event mendatang** — 3 terdekat, tautan ke semua event.
6. **Info site** — jam buka, alamat + Maps, kontak (email, WhatsApp,
   Telegram, media sosial), tautan Peraturan.
7. Kartu **Booking ruang** — hanya bila fitur aktif (sekarang tidak).

### Profil (`/member/[id]/profil`)

Dibagi dua, dan halaman menjelaskan bedanya:

| bagian | field | berlaku untuk | bisa diedit member? |
|---|---|---|---|
| **Akun** (`users`) | nama, nomor WhatsApp | semua site | ya |
| | username | login | ya (unik, aturan `parseUsername`) |
| | password | login | ya (password lama + baru, lewat Supabase Auth) |
| | email | login | **tidak** di fase ini — tampil saja, "hubungi pengelola" |
| **Di site ini** (`site_members`) | nama panggilan, jenis kelamin, profesi, tahun lahir, media sosial, perusahaan penagihan | site ini | ya |
| | Telegram | site ini | ya, lewat `TelegramConnect` (menghasilkan `telegram_id` terverifikasi); mengetik username baru menghapus `telegram_id` seperti di aksi staf |
| | foto | site ini | ya (unggah/ganti/hapus, `readPhoto`/`storePhoto`) |
| | status, team, tanggal bergabung, batas kredit | — | **tidak** — tampil saja |
| | `notes` | — | **tidak ditampilkan sama sekali** (catatan staf) |

Aksi baru `updateMyMemberProfile(siteId, fd)` di
`src/lib/actions/member-self-actions.ts`:

- Penjaga `requireSiteMember(siteId)` dulu, baru validasi; `site_member` dicari
  dari `user_id` sesi + `site_id` — **tidak pernah dari id yang dikirim form**.
- Hanya field di tabel atas yang dibaca dari `FormData`; field lain diabaikan
  (daftar putih, bukan daftar hitam).
- Validasi dipakai ulang dari `site-member-actions.ts` (dipindah ke modul
  bersama `src/lib/coworking/member-fields.ts` agar staf dan member memakai
  aturan yang sama).
- Mengubah nama/telepon akun yang juga staf/pemilik **boleh** di sini, karena
  yang mengubah orangnya sendiri (berbeda dengan aksi staf yang menolak).
- Belum ada jejak perubahan (audit trail) untuk `site_members`/`users` —
  migration `20261121143013` hanya audit paparan tabel ke anon. Usulan:
  kolom `site_members.self_updated_at` (kapan member terakhir mengubah
  profilnya), ditampilkan ke staf sebagai "diubah oleh member, <tanggal>".
  Itu satu migration kecil di fase 2; riwayat isi perubahan lengkap tidak
  dibuat kecuali owner minta.

### Event (`/member/[id]/event`)

- Yang tampil: `visibility IN ('members','public')` dan `status = 'confirmed'`
  (mendatang); tab "Sudah lewat" untuk `done`/`confirmed` yang lewat 90 hari
  terakhir. `internal` dan `draft` **tidak pernah** tampil.
- Event yang dibatalkan tetap tampil dengan label "Dibatalkan" bila tanggalnya
  ≤ 7 hari lagi, supaya member yang sudah berencana datang tahu.
- Detail: judul, deskripsi, waktu (zona Jakarta), ruang (nama unit dari
  reservasi event), penyelenggara (`host_name`). Tidak menampilkan
  `expected_attendees` dan `notes`.
- Tombol "Tambahkan ke kalender" (file `.ics`, tanpa akun Google).
- **Belum:** daftar ikut / RSVP — tabel `events` memang belum punya
  pendaftaran. Bisa jadi fase lanjutan.

### Tagihan (`/member/[id]/tagihan`)

- Folio member sendiri (holder `member`): tagihan terbuka, pembayaran,
  saldo; lembar per periode memakai `buildStatement` + `StatementSheet`
  (yang sama dengan `/tagihan/[token]`).
- Blok "Cara membayar" dari kanal manual yang ditampilkan di tagihan
  (sama dengan `/tagihan`), dengan catatan "Setelah transfer, kabari pengelola".
- Tombol unduh/cetak.
- Folio **team** (holder `group`): lihat Keputusan owner #3.

### Membership & booking (`/member/[id]/membership`)

Baca saja: riwayat membership (paket, periode, status, status bayar), kuota
per bulan, daftar booking/kontrak milik user ini di site ini (unit, waktu,
status, kode). Tombol "Booking baru" tidak tampil selama fitur dimatikan.

## Fitur yang dimatikan: booking & bayar online

- Satu modul `src/lib/member/features.ts`:

  ```ts
  export const MEMBER_FEATURES = { booking: false, onlinePayment: false } as const;
  ```

  Konstanta di kode, bukan env var dan bukan kolom database: mematikannya tidak
  butuh migration, dan menyalakannya butuh deploy yang disengaja (beserta
  tesnya). Ketika fiturnya benar-benar dibangun, saklar ini bisa naik jadi
  pengaturan per site (owner site memilih) — itu keputusan nanti.
- **Selama `false`:** tombol, kartu, dan rute untuk keduanya **tidak dirender**
  sama sekali; tidak ada server action untuk keduanya. Saat dibangun nanti,
  setiap aksi wajib memeriksa saklar di server, bukan hanya menyembunyikan
  tombol.
- **Booking** nanti memakai `create_unit_reservation_if_available` (penjaga
  double-booking), unit khusus member (PR #32), dan memotong kuota
  `membership_usage` — sama dengan front office.
- **Bayar online** nanti mengikuti `docs/rencana-pembayaran-site.md`: fase 2
  (member mengunggah bukti bayar — bisa dinyalakan lebih dulu karena tidak
  butuh gateway) lalu fase 3 Cosystem Pay. Penghalang §20.7 (site pihak
  ketiga) tetap berlaku.

## Satu orang, banyak site (arah ekosistem)

Arah Cosystem: satu orang hidup di satu ekosistem — misalnya **menyewa kamar di
sebuah coliving dan sekaligus member di sebuah coworking**. Panel ini
dirancang untuk kasus itu sejak awal, bukan untuk "satu site" yang kebetulan
bisa lebih dari satu.

### Beranda ekosistem (`/member`)

Halaman pertama setelah login, **selalu** (juga bila baru satu site — supaya
tidak berubah bentuk saat site kedua datang). Isinya gabungan semua site:

- **Kartu per site**, dengan wajah yang sesuai jenisnya: hunian → kamar/unit,
  kontrak sampai kapan; workspace → paket membership, sisa kuota bulan ini.
  Klik → dashboard site itu (`/member/[id]`).
- **Tagihan dari semua site**, tetapi **per site, tidak pernah dijumlah jadi
  satu tombol bayar**: setiap site penerima uang yang berbeda (pemilik, kanal,
  buku besar sendiri). Ditampilkan sebagai daftar "Lokalima Coliving — Rp X ·
  Co&co Coworking — Rp Y".
- **Event dari semua site** dalam satu linimasa, berlabel nama site.
- **Profil akun** (nama, WhatsApp, username, password) diedit **sekali** di
  sini, berlaku di semua site.
- Nanti: "Jelajahi site lain" ke `/search-site`, dan booking lintas site
  (mis. penghuni coliving pesan day pass di coworking) — ikut saklar booking.

Pemilih site di sidebar / bilah bawah untuk pindah antar dashboard site.

### Data profil: sekali untuk semua, atau per site

Nama panggilan, foto, Telegram, profesi, media sosial kini disimpan per site
(`site_members`). Di ekosistem, mengisinya ulang di setiap site itu
merepotkan. Fase 2 (tanpa migration): form Profil punya pilihan
**"Pakai untuk semua site saya"** yang menulis nilai yang sama ke semua baris
`site_members` milik orang itu. Memindahkan field ini ke tingkat akun
(`users`) adalah perubahan skema yang lebih besar — Keputusan #10.

### Privasi antar site

Hanya **orangnya sendiri** yang melihat gabungan. Staf site A tetap tidak
melihat bahwa orang itu juga di site B, apalagi tagihan atau kontraknya di
sana — panel staf tidak berubah. Setiap bacaan di beranda tetap dijaga per
site (`requireSiteMember` untuk tiap site yang ditampilkan).

### Siapa yang dihitung "member" sebuah site

Sekarang baris `site_members` hanya dibuat lewat formulir pendaftaran atau
staf menambah member. **Penyewa hunian yang kontraknya dibuat lewat front
office tidak otomatis jadi `site_members`** — hanya punya
`unit_reservations.user_id`. Kalau dibiarkan, penghuni coliving tidak melihat
site tempat ia tinggal. Usulan: kontrak/booking jangka panjang di site hunian
otomatis membuat (atau mengaktifkan) baris `site_members` untuk penyewanya —
Keputusan #9.

## Akses & keamanan

- `requireSiteMember(siteId)` di `src/lib/auth/member-access.ts`: sesi wajib;
  `site_members` dengan `user_id = sesi` dan `site_id = siteId`; site aktif.
  Bukan member → `notFound()` (tidak membocorkan bahwa site itu ada). Dipakai
  di setiap halaman, route dan aksi `/member/**`.
- Member `inactive`: lihat Keputusan owner #2.
- Semua bacaan lewat admin client (tabel-tabel ini service-role saja), **selalu
  difilter** `site_id` + `site_member_id`/`user_id` milik sesi. Tidak ada id
  member/folio/membership dari URL atau form yang dipercaya tanpa dicocokkan
  ke sesi.
- Tipe data untuk member dibuat terpisah (mis. `MemberSelfView`) dan dipilih
  kolomnya secara eksplisit — jangan `select("*")` lalu mengirim ke client,
  supaya `notes`, `credit_limit`, `added_by` tidak ikut terserialisasi ke
  komponen client.
- Foto: route baru `/api/member/[id]/photo` hanya untuk foto sendiri; route
  staf `/api/site/[id]/member-photo` tidak diubah.
- Staf yang juga member: izin staf tidak membuka data member lain di panel
  member — panel member selalu "diri sendiri".

## Model data

**Fase 1 dan 3 tidak butuh migration**: semua kolom sudah ada. Fase 2 hanya
butuh `site_members.self_updated_at` (lihat Profil). Bila Keputusan #6
(email bisa diganti) atau RSVP event diambil, migration menyusul lewat
`supabase/migrations/` seperti biasa.

## UI

- Token dan aturan dari `DESIGN.md` (`@theme` di `globals.css`), tanpa hex.
- Mobile-first; kartu dashboard satu kolom di ponsel, dua kolom di desktop.
- Dwibahasa lewat `src/lib/i18n/strings.ts`, kunci `member.*`; nama halaman
  ID: Dashboard, Profil, Event, Tagihan, Membership, Peraturan.

## Fase

| fase | isi | migration? |
|---|---|---|
| **1. Kerangka & baca** | `requireSiteMember`, beranda ekosistem `/member` (kartu per site, tagihan per site, linimasa event gabungan), pemilih site, layout + sidebar/bilah bawah, landing member, Dashboard, Event, Peraturan, `MEMBER_FEATURES` | tidak |
| **2. Profil** | halaman Profil, `updateMyMemberProfile`, modul validasi bersama, ganti password, foto sendiri, Telegram | kecil: `self_updated_at` |
| **3. Tagihan & riwayat** | Tagihan (folio + lembar + cara membayar), Membership & booking (baca saja) | tidak |
| **4. Booking** *(dimatikan)* | booking ruang dari panel, potong kuota | mungkin |
| **5. Bayar online** *(dimatikan)* | bukti bayar (fase 2 rencana pembayaran), lalu Cosystem Pay | ya, lewat rencana pembayaran |

## Keputusan owner

Usulan bawaan dicetak tebal.

1. **URL** pakai id site (`/member/[id]`, **usulan**) atau slug site
   (`/member/co-co-lokalima`, lebih enak dibaca, tapi slug bisa berubah)?
2. **Member `inactive`**: **masih bisa masuk, tapi hanya melihat Profil dan
   Tagihan** (supaya bisa melunasi sisa tagihan), tanpa event dan info member;
   atau ditolak sepenuhnya?
3. **Folio team**: **member hanya melihat folio pribadinya**; folio team
   dilihat staf saja — atau semua anggota team boleh melihat tagihan team?
   (Belum ada penanda "PIC team".)
4. **Booking & bayar online selama dimatikan**: **disembunyikan total**
   (usulan), atau tampil sebagai tombol abu-abu "Segera hadir"?
5. **Edit profil langsung tersimpan** (**usulan**, staf melihat tanggal
   terakhir diubah member) atau perlu disetujui staf dulu?
6. **Email**: **tidak bisa diganti member di fase ini** (usulan; email = login
   dan alamat tagihan, ganti email butuh verifikasi) — atau langsung dibuat
   alur ganti email terverifikasi?
7. **Event**: tampilkan event `public` juga (**usulan: ya**) atau hanya
   `members`? Perlu RSVP "Saya ikut" di fase berikutnya?
8. **`/account` lama** (placeholder marketplace): dibiarkan untuk pengguna
   marketplace, member diarahkan ke `/member` (**usulan**) — atau `/account`
   dirombak jadi pintu untuk semuanya?

9. **Penyewa hunian = member site itu?** **Usulan: ya, otomatis** saat
   kontrak dibuat (dan untuk kontrak yang sudah berjalan, diisi lewat
   migration backfill). Alternatif: staf menambahkannya manual seperti sekarang.
10. **Profil ekosistem**: fase 2 pakai pilihan **"Pakai untuk semua site
    saya"** (usulan, tanpa migration), atau langsung pindahkan nama panggilan,
    foto, dan Telegram ke tingkat akun (migration, dan panel staf ikut berubah)?

## Tes

- `scripts/test-member-portal.js` (Playwright, pola `test-site-isolation`):
  - member A site X melihat datanya; member B tidak bisa membuka
    `/member/[X]` milik A lewat id apa pun; bukan member → 404;
  - member site X tidak bisa membuka `/member/[Y]`;
  - orang yang member di X dan Y melihat keduanya di beranda; tagihan tetap
    per site; staf X tidak melihat apa pun tentang keanggotaannya di Y;
  - "Pakai untuk semua site saya" hanya menulis baris milik orang itu;
  - event `internal`/`draft` tidak tampil, `members`/`public` tampil;
  - `notes` dan `credit_limit` tidak muncul di HTML/payload RSC;
  - `updateMyMemberProfile` mengabaikan `status`, `group_id`, `notes`,
    `site_member_id` yang disisipkan ke form; username bentrok ditolak;
  - member `inactive` sesuai Keputusan #2;
  - tidak ada tombol/rute booking dan bayar online selama saklar `false`;
  - landing: user yang hanya member → `/member`; staf + member → menu staf,
    grup "Membership saya" ada.
- `test-admin-nav` disesuaikan untuk grup sidebar baru.

## System Reference

Tidak diubah oleh rencana ini. Bila dikerjakan, bagian yang terkena: §21
(subbagian baru panel member), aturan akses/peran (gerbang member di luar
izin staf), dan daftar rute. Owner yang memutuskan isinya.
