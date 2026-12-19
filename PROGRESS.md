# Progres

Posisi terakhir pekerjaan, untuk disambung session berikutnya.
Dokumen pendamping: `AGENTS.md` (aturan), `HANDOFF.md` (catatan teknis yang
lebih dalam), `ROADMAP.md` (fitur yang belum ada).

Terakhir diperbarui: 2026-12-19 (**System Reference diperbarui** untuk PR #109–#121 atas permintaan owner — seq 74–75, versi `1797666003-172d`; tanpa kode atau migration; branch `claude/magical-ptolemy-blq97v`, **PR #123**; lihat "Sesi 19 Des 2026 (System Reference)") · sebelumnya 2026-12-19 (**daftar unit rapi di iPad** — baris unit di Units & Facilities berdampingan menurut lebar daftar (container query `@3xl`), bukan lebar layar; tanpa migration; branch `claude/beautiful-mccarthy-2ar48p`, **PR #122**; lihat "Sesi 19 Des 2026 (daftar unit di iPad)") · sebelumnya 2026-12-19 (**booking langsung dari marketplace** — Tahap 3: unit per jam/harian dibooking dari `/p/[slug]` oleh akun dengan email terkonfirmasi, menunggu persetujuan staf (Reception + halaman booking), notifikasi email + Telegram sekali, kedaluwarsa melepas unit, bukti transfer dari tamu, badge Marketplace, kolom Sumber di Sales Report; migration `20270104090000_marketplace_bookings` di produksi sebagai `20261219040713`; branch `claude/magical-ptolemy-blq97v`, **PR #121**; lihat "Sesi 19 Des 2026 (booking langsung marketplace)") · sebelumnya 2026-12-19 (**buku besar per site** — Tahap 0 langkah 2: kolom `ledger_entries.book_site_id` diisi trigger, koreksi RO10 ke buku Lokalima dengan tanggal asli, penjaga §20.7 dilepas, `site.revenue` untuk pemilik site, halaman Buku `/site/<slug>/buku` + CSV; migration `20270103090000_site_books` di produksi sebagai `20261219025311`; branch `claude/magical-ptolemy-blq97v`, **PR #118**; lihat "Sesi 19 Des 2026 (buku per site)") · sebelumnya 2026-12-19 (**Lokalima tayang di marketplace** — data production: site, 7 paket, 13 unit dicentang (12 harga estimasi dijadikan final atas keputusan owner), deskripsi publik, email site untuk notifikasi; tanpa kode; unit tampil setelah ada foto; branch `claude/magical-ptolemy-blq97v`, **PR #118**; lihat "Sesi 19 Des 2026 (Lokalima tayang)") · sebelumnya 2026-12-19 (**permintaan dari marketplace** — Tahap 2: form tanpa akun di `/p/[slug]`, notifikasi email + Telegram sekali, halaman Permintaan masuk, booking/kontrak dari permintaan, migration `20270102090000_site_inquiries`; branch `claude/tahap2-permintaan` di atas PR #119, **PR #120**; lihat "Sesi 19 Des 2026 (permintaan marketplace)") · sebelumnya 2026-12-19 (**etalase site di marketplace** — Tahap 1 rencana marketplace: `/p/[slug]`, centang tayang per unit dan paket dengan gerbang harga/deskripsi/foto, migration `20270101090000_marketplace_storefront`; branch `claude/tahap1-etalase`, **PR #119**; lihat "Sesi 19 Des 2026 (etalase marketplace)") · sebelumnya 2026-12-19 (**rencana buku besar per site** — Tahap 0 langkah 1 rencana marketplace, dokumen desain `docs/rencana-buku-per-site.md` menunggu persetujuan owner; tanpa migration, tanpa kode; branch `claude/magical-ptolemy-blq97v`, **PR #118**; lihat "Sesi 19 Des 2026 (rencana buku per site)") · sebelumnya 2026-12-18 (**panel staf lebih cepat** — panggilan Supabase per halaman dipangkas lewat `cache()` per request, `getClaims()` dan query paralel; tanpa migration, tanpa perubahan izin; branch `claude/loving-ritchie-3r6b7o`, **PR #117**; lihat "Sesi 18 Des 2026 (panel lebih cepat)") · sebelumnya 2026-12-14 (**foto hero home office diganti** — `hero-living-room.webp`; branch `claude/determined-ritchie-dgo0cd`, tanpa migration, **PR #116**; lihat "Sesi 14 Des 2026 (foto hero home office diganti)") · sebelumnya 2026-12-14 (**foto hero keempat diganti lagi** — pantai/yoga, `hero-beach-yoga.webp`; branch `claude/determined-ritchie-dgo0cd`, tanpa migration, **PR #115**; lihat "Sesi 14 Des 2026 (foto hero keempat diganti lagi)") · sebelumnya 2026-12-14 (**foto hero keempat diganti** — pantai/jogging, `hero-beach-jogging.webp`; branch `claude/determined-ritchie-dgo0cd`, tanpa migration, **PR #114**; lihat "Sesi 14 Des 2026 (foto hero keempat diganti)") · sebelumnya 2026-12-14 (**foto hero keempat** — pantai/yoga, `hero-beach-community.webp`; branch `claude/determined-ritchie-dgo0cd`, tanpa migration, **PR #113**; lihat "Sesi 14 Des 2026 (foto hero keempat)") · sebelumnya 2026-12-14 (**foto hero homepage acak** — tiga foto, dipilih di server tiap kunjungan, plus hero ponsel tidak lagi buram; branch `claude/determined-ritchie-dgo0cd`, tanpa migration, **PR #112**; lihat "Sesi 14 Des 2026 (foto hero homepage acak)") · sebelumnya 2026-12-14 (**status hunian di daftar unit** Units & Facilities — Kosong/Terisi/kursi terisi, nama penyewa dan sampai kapan, booking berikutnya, filter Semua/Kosong/Terisi/Perbaikan; tanpa migration; branch `claude/gracious-brahmagupta-997ch8`, **PR #111**; lihat "Sesi 14 Des 2026 (status hunian unit)") · sebelumnya 2026-12-14 (enam **jenis fasilitas standar workspace** — Meja kerja dan kursi kerja (+ eksklusif), Komputer, Direct internet, Direct electricity, VR Headset; migration `20261231090000` di produksi sebagai `20261214001836`; branch `claude/ecstatic-ramanujan-e2f14k`, **PR #110**; lihat "Sesi 14 Des 2026 (jenis fasilitas workspace)") · sebelumnya 2026-12-13 (**Front office jadi Reception** — alamat `/site/<slug>/reception`, `/front-office` dialihkan — dan menu site jadi tiga kelompok: Dashboard, Front Office, Back office (Contracts dan Sales Report masuk Back office); branch `claude/ecstatic-ramanujan-e2f14k`, tanpa migration, **PR #109**; lihat "Sesi 13 Des 2026 (Front office jadi Reception, kelompok menu site)") · sebelumnya 2026-12-13 (**Finance jadi Billing**, alamat ikut: `/site/<slug>/billing`, `/finance` dialihkan; uang masuk per metode bayar dan margin pindah dari halaman itu ke Sales Report; branch `claude/elegant-hamilton-4c8iej`, tanpa migration, **PR #107**, System Reference `1797157306-eceb` (seq 72); lihat "Sesi 13 Des 2026 (Finance jadi Billing)") · sebelumnya 2026-12-13 (**Sales Report per site** `/site/<slug>/sales-report` — tampilan Ringkas dan Detail, bisa dicetak/simpan PDF; menu baru di bawah Finance, izin `site.billing`, HPP/margin hanya `site.revenue`; branch `claude/elegant-hamilton-4c8iej`, tanpa migration, **PR #106**, System Reference **versi 68** (`1797156318-05f0`); lihat "Sesi 13 Des 2026 (Sales Report)") · sebelumnya 2026-12-13 (label ringkasan di Laporan akun `/account/statement`: "Jaminan ditahan Cosystem" jadi "Deposit", dan `test-residents-become-members` diselaraskan dengan aturan PR #96 (27/27); branch `claude/vigilant-pascal-3hsp1j`, tanpa migration, **PR #105**; lihat "Sesi 13 Des 2026 (label Deposit, tes residen)") · sebelumnya 2026-12-13 (fase 5–7 rencana panel member: **booking dari panel member** — saklar nyala; **bukti bayar** — dibangun, saklar mati; **kolom profil lama `site_members` dihapus**; migration `20261229090000` dan `20261230090000` di produksi sebagai `20261213024454` dan `20261213024859`; System Reference **versi 67** (`1797132650-58de`); branch `claude/vigilant-pascal-3hsp1j`, **PR #104**; lihat "Sesi 13 Des 2026 (fase 5–7 panel member)") · sebelumnya 2026-12-12 (tab meja membership Front office jadi "Member terdaftar" / "Member baru" / "Daftar dengan QR", judul form di tab Member terdaftar jadi "Paket untuk member terdaftar"; branch `claude/nifty-maxwell-sqetx2`, tanpa migration, **PR #103**; lihat "Sesi 12 Des 2026 (label tab meja membership)") · sebelumnya 2026-12-12 (formulir tamu bisa diubah seperti formulir member — judul, pengantar, status, pertanyaan tambahan, pratinjau; migration `20261228090000` di produksi sebagai `20261212132726`; branch `claude/kind-johnson-ryj4nb`, **PR #101**; lihat "Sesi 12 Des 2026 (formulir tamu bisa diubah)") · sebelumnya 2026-12-12 (tombol pengaturan formulir tamu disamakan dengan formulir member di Registration form; branch `claude/kind-johnson-ryj4nb`, tanpa migration, **PR #101**; lihat "Sesi 12 Des 2026 (tombol formulir tamu = member)") · sebelumnya 2026-12-12 (menu site baru **Registration form** `/site/<slug>/formulir` — formulir member dan tamu diedit, dilihat, dan dicetak di satu halaman; branch `claude/kind-johnson-ryj4nb`, tanpa migration, **PR #100**; lihat "Sesi 12 Des 2026 (menu Registration form)") · sebelumnya 2026-12-12 (formulir pendaftaran member dan tamu disatukan: satu kartu dengan tab Member/Tamu, tab awal mengikuti tautan/QR yang dipakai; branch `claude/kind-johnson-ryj4nb`, tanpa migration, **PR #100**; lihat "Sesi 12 Des 2026 (formulir member + tamu bertab)") · sebelumnya 2026-12-12 (Front office: tombol "Buka formulir tamu lewat QR", field Diskon + Kode voucher selalu tampil di tiap transaksi, "Booking baru" terbuka seperti tombol lain; branch `claude/kind-johnson-ryj4nb`, tanpa migration, **PR #99**; lihat "Sesi 12 Des 2026 (QR tamu, diskon, Booking baru)") · sebelumnya 2026-12-11 (System Reference **versi 65** (`1796973669-b353`) untuk PR #95–#96, atas permintaan owner, setelah PR #96 di-merge; **PR #97**; lihat "Sesi 11 Des 2026 (System Reference v65)") · sebelumnya 2026-12-11 ("Hot desk termasuk" = hot desk **setiap hari** tanpa biaya, kecuali Day pass/bulan diisi sebagai batas — migration `20261223090000` di produksi sebagai `20261211054952`; PR #96 belum di-merge; lihat "Sesi 11 Des 2026 (hot desk setiap hari)") · sebelumnya 2026-12-11 (paket **Mingguan** (periode `weekly`) dan kuota day pass/jam rapat dihitung per **bulan keanggotaan**, bukan bulan kalender — migration `20261222090000` di produksi sebagai `20261211054140`; paket produksi Co&Co Lokalima: Day Pass Rp100.000, Mingguan Rp400.000, Day Pass 10 Rp700.000, Hot Desk Flex dipensiunkan; **PR #96 belum di-merge** (owner: "nanti dulu"); lihat "Sesi 11 Des 2026 (Mingguan dan Day Pass 10)") · sebelumnya 2026-12-11 (**Day Pass** — periode membership `daily`, satu periode per hari harga penuh, jatah hot desk 1 hari per hari berlaku, tombol booking hot desk di meja Front office; migration `20261221090000` di produksi sebagai `20261211051005`; paket "Day Pass" Rp75.000/hari dibuat di Co&Co Lokalima; branch `claude/charming-cori-2d66vl`, **PR #96**; lihat "Sesi 11 Des 2026 (Day Pass)") · sebelumnya 2026-12-11 (Front office: meja "Jual membership" tiga jalur — member terdaftar, daftar di meja, scan QR — lalu bayar di tempat; branch `claude/charming-cori-2d66vl`, tanpa migration, **PR #95**; lihat "Sesi 11 Des 2026 (meja membership)") · sebelumnya 2026-12-10 ("Tentang Kami" jadi tautan paling kiri di footer; branch `claude/inspiring-cannon-i674to`, tanpa migration, **PR #94**; lihat "Sesi 10 Des 2026 (About di kiri footer)") · sebelumnya 2026-12-10 (halaman **About us** di `/about`, ditautkan dari footer sebagai "Tentang Kami"; System Reference **versi 64** (`1796875773-65d4`); branch `claude/inspiring-cannon-i674to`, tanpa migration, **PR #93**; lihat "Sesi 10 Des 2026 (About us)") · sebelumnya 2026-12-10 (System Reference **versi 63** (`1796870593-9a70`) untuk semua perubahan PR #76–#91, atas permintaan owner; branch `claude/inspiring-feynman-40uyvk`, tanpa kode/migration, **PR #92**; lihat "Sesi 10 Des 2026 (System Reference v63)") · sebelumnya 2026-12-10 (tagline "An ecosystem of spaces and communities" dihapus dari footer; branch `claude/inspiring-feynman-40uyvk`, tanpa migration, **PR #91**; lihat "Sesi 10 Des 2026 (footer tanpa tagline)") · sebelumnya 2026-12-10 (navbar: "Listings" dihapus dari bar, Pricing dan Marketplace (alpha) masuk dropdown Product; branch `claude/inspiring-feynman-40uyvk`, tanpa migration, **PR #90**; lihat "Sesi 10 Des 2026 (navbar)") · sebelumnya 2026-12-10 (homepage disederhanakan jadi satu hero layar penuh dengan navbar transparan, logo footer dihapus, lima foto tak terpakai dihapus; branch `claude/inspiring-feynman-40uyvk`, tanpa migration, **PR #89**; lihat "Sesi 10 Des 2026 (homepage satu hero)") · sebelumnya 2026-12-10 (bagian "space models" di `/for-operators` memakai empat kategori homepage — Coworking, Creative Hub, Co-living, Hunian Terkelola — dengan deskripsi sudut pandang operator; branch `claude/inspiring-feynman-40uyvk`, tanpa migration, **PR #88**; lihat "Sesi 10 Des 2026 (space models)") · sebelumnya 2026-12-09 (tombol "Jelajahi listing" dan "Jelajahi komunitas" di homepage dinonaktifkan, link footer tetap; branch `claude/pensive-mendel-7vrjjd`, tanpa migration, **PR #87**; lihat "Sesi 9 Des 2026 (tombol jelajahi nonaktif)") · sebelumnya 2026-12-09 (panel login langsung di `/account` dan `/site` untuk pengunjung yang belum masuk; branch `claude/pensive-mendel-7vrjjd`, tanpa migration, **PR #86**; juga tombol hero ke `/account`/`/site`, info login setelah pendaftaran member, dan tanda "member menunggu konfirmasi" di Dashboard/Front office; lihat "Sesi 9 Des 2026 (panel login /account dan /site)") · sebelumnya 2026-12-08 (biaya layanan Cosystem Pay 2%/min Rp2.000/maks Rp25.000, bisa diubah di `/admin/settings`; gateway tetap Xendit; biaya Xendit ditanggung site — migration `20261219090000` di produksi sebagai `20261208044959`, **PR #75**, System Reference v62 (`1796705461-6101`), branch `claude/eager-pasteur-unau57`; lihat "Sesi 8 Des 2026 (biaya layanan Cosystem Pay)") · sebelumnya 2026-12-07 (tarif Xendit dicek dan usulan fee Cosystem Pay ditulis di `docs/rencana-pembayaran-site.md`, subbagian "Tarif Xendit dan usulan fee", termasuk tabel total potongan ke owner — dokumen saja, tanpa migration, branch `claude/eager-pasteur-unau57`, **PR #74**; System Reference tidak diubah) · sebelumnya 2026-12-08 (fase 4 rencana panel member — Tagihan & Membership per site, tagihan per site di beranda; tanpa migration; branch `claude/fase-4-panel-member`, **PR #73**, System Reference v60; lihat "Sesi 8 Des 2026 (fase 4 panel member)") · sebelumnya 2026-12-07 (fase 3 rencana panel member — beranda `/account` baru, subhalaman site member `/account/site/[id]` (Dashboard, Event, Peraturan), sidebar "Tempat saya", `requireSiteMember`, `MEMBER_FEATURES`; tanpa migration; branch `claude/fase-3-panel-member-b0u19z`, **PR #72**, System Reference v59; lihat "Sesi 7 Des 2026 (fase 3 panel member)") · sebelumnya 2026-12-07 (subpanel **Kontrak** di panel site + "Tautkan akun" + fungsi `create_unit_contract`, dan fase 2 rencana panel member — penyewa hunian otomatis jadi member; migration `20261217090000` dan `20261218090000` di produksi sebagai `20261207150125` dan `20261207150202`; System Reference v58; branch `claude/nifty-lamport-7gkk9j`, **PR #71**; lihat "Sesi 7 Des 2026 (subpanel Kontrak)" dan "Sesi 7 Des 2026 (penyewa jadi member)") · sebelumnya 2026-12-07 (fase 1 rencana panel member — profil member jadi data akun, `/account/profil`; migration `20261216090000` di produksi sebagai `20261207141644`; branch `claude/elegant-volta-9huphj`, **PR #69**; lihat "Sesi 7 Des 2026 (profil jadi akun)") · sebelumnya 2026-12-07 (rencana akun & panel member site di `/account` — `docs/rencana-panel-member.md`; branch `claude/festive-knuth-mh32z4`, tanpa kode/migration, **PR #68**; lihat "Sesi 7 Des 2026 (rencana panel member)") · sebelumnya 2026-12-07 (judul bagian daftar ruang di homepage jadi "Find a place to work, live, and connect."; branch `claude/upbeat-knuth-8jvqe5`, tanpa migration, **PR #67**) · sebelumnya 2026-12-07 (foto tak terpakai `eco-hero-community.jpg` dihapus; branch `claude/upbeat-knuth-8jvqe5`, tanpa migration, **PR #66**) · sebelumnya 2026-12-07 (hero `/for-operators` sekarang `eco-hero-people.webp`, bekas hero homepage; foto kotak "Great spaces bring people together" di homepage diganti `eco-community-table.webp`; branch `claude/upbeat-knuth-8jvqe5`, tanpa migration, **PR #65**) · sebelumnya 2026-12-07 (tagline situs — judul tab dan footer — jadi "An ecosystem of spaces and communities"; headline hero `/for-operators` tetap "Run Your Space."; judul hero homepage lebih besar dan lebih sempit (max 560px, 40px ponsel / s.d. 88px desktop); branch `claude/upbeat-knuth-8jvqe5`, tanpa migration, **PR #64**) · sebelumnya 2026-12-07 (hero homepage memakai foto hero `/for-operators` — `hero-coworking.jpg`; branch `claude/upbeat-knuth-8jvqe5`, tanpa migration, **PR #63**) · sebelumnya 2026-12-07 (kanal pembayaran manual per site — fase 1 rencana pembayaran; migration `20261215090000` di produksi sebagai `20261207122745`, **PR #62**, System Reference v56, branch `claude/eager-pasteur-unau57`; lihat "Sesi 7 Des 2026 (kanal pembayaran manual)") · sebelumnya 2026-12-07 (rencana pembayaran member ke site — `docs/rencana-pembayaran-site.md`) · sebelumnya 2026-12-07 (homepage baru "An ecosystem for spaces and communities"; homepage lama pindah ke `/for-operators` — branch `claude/gallant-fermat-ygolf8`, **PR #59**, tanpa migration; lihat "Sesi 7 Des 2026 (homepage ekosistem)") · sebelumnya 2026-12-07 (Resend aktif di production, tinggal tes kirim — **PR #58**) · sebelumnya 2026-12-07 (Resend tersambung: domain `cosystem.co` + DMARC, semua email keluar dari `team@cosystem.co` lewat `EMAIL_FROM` — **PR #57**, tanpa migration; lihat "Sesi 7 Des 2026") · sebelumnya 2026-12-07 (semua email kontak sistem jadi `team@cosystem.co` — **PR #56**, tanpa migration; lihat "Sesi 7 Des 2026") · sebelumnya 2026-12-06 (direktori publik pindah dari `/tempat` ke
`/search-site`, `/tempat` dialihkan — branch `claude/funny-hamilton-u1nq2q`,
**PR #55**, tanpa migration; lihat "Sesi 6 Des 2026 (lanjutan 17)"; System Reference versi 53) ·
sebelumnya ("Aturan rumah" jadi "Peraturan"; peraturan
di formulir pendaftaran publik, lembar cetak A4 + lampiran kontrak,
direktori publik `/tempat` dengan filter putra/putri, pasutri, hewan —
branch `claude/funny-hamilton-u1nq2q`, **PR #54**, migration
`20261214090000` di produksi sebagai versi `20261206152507`; lihat
"Sesi 6 Des 2026 (lanjutan 16)") · sebelumnya (aturan rumah / house rules per site —
branch `claude/funny-hamilton-u1nq2q`, **PR #53**, migration
`20261213090000` di produksi sebagai versi `20261206143931`, lihat "Sesi
6 Des 2026 (lanjutan 15)"; System Reference versi 52) · sebelumnya (jenis site workspace/hunian, batch
fasilitas dan jenis unit per kelompok — branch
`claude/facility-type-add-edit-w8my5s`, **PR #52**, migration
`20261212090000` di produksi sebagai versi `20261206141051`, lihat "Sesi 6
Des 2026 (lanjutan 14)") · sebelumnya (jenis fasilitas bisa ditambah dan diedit
per site — branch `claude/facility-type-add-edit-w8my5s`, **PR #51**,
migration `20261211090000` di produksi sebagai versi `20261206105502`, lihat "Sesi 6 Des 2026
(lanjutan 13)") · sebelumnya (poster QR dibuat pas satu halaman A4 —
branch `claude/zen-hypatia-sjdjdc`, **PR #50**, lihat "Sesi 6 Des 2026
(lanjutan 12)") · sebelumnya (email, akun media sosial dan kontak di
Detail Site; logo dashboard di kiri-bawah dengan nama di sampingnya; logo
di tengah + nama site besar di formulir publik dan poster QR — branch
`claude/zen-hypatia-sjdjdc`, **PR #49**, migration `20261210090000` di
produksi sebagai versi `20261206084620`, lihat "Sesi 6 Des 2026 (lanjutan
11)"; System Reference versi 51)
· sebelumnya (Detail site pindah ke Dashboard, tempat
denah di Facilities — branch `claude/zen-hypatia-sjdjdc`, **PR #48**,
lihat "Sesi 6 Des 2026 (lanjutan 10)"; tanpa migration; System Reference versi 50) · sebelumnya (banner site — foto header + logo bulat di
tengah — di semua panel dan halaman detail; placeholder logo bulat — branch
`claude/zen-hypatia-sjdjdc`, **PR #47**, lihat "Sesi 6 Des 2026 (lanjutan 9)";
tanpa migration; System Reference versi 49) · sebelumnya (menu Back office "Foto & Denah", foto unit &
fasilitas di dalam form-nya, layout dashboard site baru — branch
`claude/sharp-knuth-xhw8z1`, **PR #46**, lihat "Sesi 6 Des 2026
(lanjutan 8)"; tanpa migration; System Reference versi 48) · sebelumnya (Telegram untuk undangan/tagihan/pengingat,
login username, username+password di formulir, "team", foto site/unit/
fasilitas/denah/hero — **PR #45**, lihat "Sesi 6 Des 2026 (lanjutan 7)";
migration `20261209090000` di produksi sebagai versi `20261206052200`;
System Reference versi 47) · sebelumnya (pratinjau formulir, "Powered by", data
standar tambahan, akun & tombol Telegram — **PR #44**, lihat "Sesi 6 Des 2026
(lanjutan)" s.d. "(lanjutan 6)"; migration `20261208090000` di produksi
sebagai versi `20261206035907`; System Reference versi 46; sebelumnya kode QR formulir — **PR #43**,
lihat "Sesi 6 Des 2026"; System Reference versi 45) · sebelumnya 2026-12-05, branch kerja
`claude/practical-heisenberg-2dlem1` (formulir pendaftaran member, folio grup
massal, kirim tagihan email/WA — **PR #42**, lihat "Sesi 5 Des 2026 (sore)"
di bawah; migration `20261207090000` dan `20261207100000` di produksi sebagai
versi `20261205222642` dan `20261205222720`; System Reference versi 44).
Sebelumnya: paket bundling multi-komponen + rincian HPP — **PR #41**,
migration `20261206090000` di produksi sebagai versi `20261205110056`;
harga, Flex, diskon/voucher, metode bayar, HPP — **PR #39**; System
Reference versi 43.
Posisi sebenarnya selalu dari `git log -15 --oneline` — hash yang ditulis
tangan di sini akan basi pada commit berikutnya.

### Sesi 19 Des 2026 (System Reference) — PR #123

Owner: "Update system reference" (diminta di session ini, jadi boleh diubah
sesuai `AGENTS.md`). Dua penyuntingan, seq **74** (`1797665928-b0e4`) dan
**75** (`1797666003-172d`, versi terakhir). Mencakup semua yang di-merge
sejak revisi terakhir (seq 73, PR #108):

- **Masthead:** tanggal revisi 19 Des, fakta Books "a book per site",
  migration 60 file; baris skema footer → `20270104090000_marketplace_bookings`.
- **§2:** kolom `listed_publicly`/`public_description` (unit, paket),
  `unit_reservations.source` + kolom approval (dan kenapa `approval_by` tanpa
  FK), `site_guests.source` marketplace, klaim tanpa member; baris baru
  `site_inquiries`, `reservation_notices`, buku per site; dua baris RLS.
- **§8/§9:** booking marketplace memakai kunci unit yang sama; alur menunggu →
  disetujui / ditolak / kedaluwarsa, batas jawab, `marketplace_approval_guard`,
  sapuan cron + sapuan malas.
- **§13:** subbagian baru *One book per site* (trigger, `mixed_books`,
  `site_book_locked`, pembaca, `reservation_paid_total` netto, koreksi RO10).
- **§14:** laporan posisi = buku Cosystem saja; tiga cek per buku site; kolom
  Buku di ekspor.
- **§16:** *Booking ruang* di `/account/bookings`; batasan site ber-`owner_id`
  di panel member dicatat sudah dicabut.
- **§17:** langkah 2 `expire-marketplace-holds`, kini 11 langkah.
- **§20.7 ditutup** (catatan penutup; isi lama disimpan), lede §20.
- **§21:** Reception + tiga kelompok menu (#109), hunian unit (#111), enam
  jenis fasilitas (#110), baris menu Inquiries dan Book, pemilik memegang
  `site.revenue`, penolakan §20.7 di tabel meja/penjualan lepas dicatat sudah
  dicabut, subbagian baru *On the marketplace* (etalase, gerbang tayang,
  permintaan, booking langsung, persetujuan, pembayaran, tes, data produksi)
  dan *The site's own book*; catatan harga ESTIMASI diperbarui.
- **Footer:** catatan revisi 19 Des.

PR #112–#117 dan #122 tidak mengubah bagian mana pun (foto hero, kecepatan
panel, tata letak daftar unit di iPad). Tahap 4 (Xendit, 5%) tetap ditahan.

### Sesi 19 Des 2026 (daftar unit di iPad) — PR #122

Branch `claude/beautiful-mccarthy-2ar48p`, tanpa migration.

- Laporan owner: daftar unit Units & Facilities rapi di desktop dan ponsel,
  berantakan di iPad potret — kolom nama terjepit satu kata per baris, harga
  menimpa chip fasilitas. Penyebab: baris berdampingan mulai `sm` (lebar
  layar), padahal sidebar memakan sebagian layar sehingga daftarnya sendiri
  hanya ~550–600px.
- `src/app/site/[id]/facilities/UnitManager.tsx`: pembungkus daftar diberi
  `@container`; baris, kolom nama, dan thumbnail memakai `@3xl:` (lebar
  daftar ≥ 48rem) alih-alih `sm:`; kelompok harga/status `@3xl:shrink-0`.
  Di bawah 48rem baris bertumpuk seperti di ponsel.
- Dicek dengan Playwright memakai CSS hasil build `globals.css` pada
  400/600/900/1300px. Pola ini berguna untuk daftar lain di panel site yang
  memakai breakpoint layar.

### Sesi 19 Des 2026 (booking langsung marketplace) — PR #121

Tahap 3 rencana marketplace ("Continue to tahap 3"). Tamu dengan akun
membooking unit per jam atau per hari dari `/p/[slug]`; staf menyetujui;
tidak ada pembayaran online.

- **Migration `20270104090000_marketplace_bookings`:**
  - `unit_reservations.source` (`desk` | `member` | `marketplace`, default
    `desk`), hanya untuk laporan, tanpa komisi. Diisi mundur: booking panel
    member dari catatannya, booking/kontrak dari permintaan marketplace.
  - `approval` (`awaiting` | `approved` | `rejected`), `approval_at`,
    `approval_by` (tanpa FK ke `users` — FK kedua membuat embed `users(...)`
    di PostgREST ambigu), `reject_reason`. Constraint
    `unit_reservations_approval_rules`; trigger `marketplace_approval_guard`
    menolak bayar/konfirmasi selama menunggu (`awaiting_approval`).
  - `expire_due_marketplace_bookings()` (service_role): status `expired`
    untuk yang lewat `expires_at`, unit lepas.
  - Tabel `reservation_notices` (PK booking + jenis): tiap pesan sekali.
  - `site_payment_claims.site_member_id` boleh kosong untuk klaim booking
    (`site_payment_claims_holder_check`); `site_payment_claim_guard` diganti:
    tanpa member hanya untuk booking marketplace milik pengirim yang sudah
    disetujui.
- **Publik:** rute `/api/p/[slug]/availability` (hanya kosong/terisi per 30
  menit atau per hari; unit yang tidak tayang, members-only, bulanan, atau
  site lain = 404). Kartu unit per jam/harian punya tombol **Booking** ke
  form `#booking`: cek harga (tarif × durasi, tanpa diskon/voucher), kirim
  booking (akun + email terkonfirmasi, maks 3 menunggu per orang per site).
  Batas jawab staf: 24 jam setelah booking atau 2 jam sebelum mulai, mana yang
  lebih dulu; kurang dari 30 menit ditolak ("hubungi site"). Tidak ada klaim
  "bayar online".
- **Staf:** kotak **Menunggu persetujuan** di Reception (setujui / tolak
  dengan alasan), panel yang sama di `/site/booking/<kode>`, izin
  `site.reservations` di site booking itu. Badge **Marketplace** di Kalender
  dan halaman booking; kolom **Sumber** di Sales Report (halaman + xlsx).
  Bukti transfer tamu muncul di Billing › Konfirmasi pembayaran sebagai
  "tamu marketplace"; diterima lewat `accept_payment_claim` → masuk buku site
  (Tahap 0).
- **Notifikasi:** desk diberi tahu sekali per booking (email `sites.email` +
  Telegram ke owner/superstaff/front office yang menautkan Telegram); tamu
  diberi email saat diterima, disetujui, ditolak, kedaluwarsa.
- **Kedaluwarsa:** langkah cron `expire-marketplace-holds` (sebelum
  pengingat), plus sapuan malas sebelum ketersediaan dibaca, sebelum booking
  (marketplace, meja, panel member), di Kalender/Reception, dan sebelum
  menyetujui — cron Vercel hanya sekali sehari.
- **Tamu:** bagian "Booking ruang" di `/account/bookings`: status, batalkan
  (belum dibayar, belum mulai), kirim bukti transfer setelah disetujui ke
  kanal manual site.
- **Day Pass:** hot desk selalu members-only (`requires_membership` kolom
  generated dari `unit_type`), jadi Day Pass untuk non-member **tidak** lewat
  booking unit. Yang bisa dibooking langsung: unit per jam/harian yang bukan
  hot desk/private room dan tidak members-only. Membeli paket Day Pass dari
  marketplace belum dibangun (masih lewat permintaan).
- **Tes:** `scripts/test-marketplace-booking.js` baru (66/0): aturan murni,
  rebutan dua tamu satu slot (satu menang), setujui/tolak, kedaluwarsa
  melepas unit dan email sekali, notifikasi sekali, ketersediaan tanpa nama,
  isolasi lintas site, uang masuk buku site. `test-site-isolation` ditambah
  baris marketplace (2758/0). Lulus: `test-marketplace-inquiries` (40/0),
  `test-marketplace-storefront` (36/0), `test-member-booking` (68/0),
  `test-payment-claims` (57/0), `test-site-books` (28/0),
  `test-walk-in-sales` (31/0), `check-migration-completeness`,
  `audit-anon-exposure --verify`; `tsc`, eslint, build bersih;
  `supabase db reset` lokal dari nol berhasil.
- **Production (19 Des, atas persetujuan owner):** migration diterapkan
  sebagai `20261219040713` **sebelum** merge kode. Dicek sesudahnya: kolom
  baru ada, 2 reservasi lama `source = desk` (tidak ada yang perlu diisi
  mundur), constraint + trigger terpasang, `reservation_notices` ber-RLS,
  `expire_due_marketplace_bookings` tidak bisa dipanggil anon, guard klaim
  versi baru, tetap satu FK `unit_reservations` → `users`.
- System Reference tidak diubah. Perlu diperbarui owner: §8 (booking dan
  sumbernya), §9 (alur persetujuan + kedaluwarsa), §16 (notifikasi), §21
  (marketplace Tahap 3).

### Sesi 19 Des 2026 (buku per site) — PR #118

Owner menyetujui `docs/rencana-buku-per-site.md` dan memilih **tanggal asli**
untuk entri pembalik RO10 ("Setuju, pakai tanggal asli, lanjutkan Tahap 0
langkah 2"). Dibangun sesuai dokumen itu.

- **Migration `20270103090000_site_books`** (satu transaksi):
  - `ledger_entries.book_site_id` (NULL = buku Cosystem, id = buku site pihak
    ketiga) + indeks `idx_ledger_book`. Diisi trigger BEFORE INSERT
    `ledger_entry_set_book` dari record yang dirujuk (reservasi, pembayaran,
    periode, membership, penjualan, folio); entri pembalik ikut buku entri
    yang dibalik; nilai dari pemanggil ditimpa. Tidak ada fungsi uang yang
    diubah (md5 25 fungsi pemanggil `post_ledger_entries` sama sebelum/
    sesudah).
  - `post_ledger_entries` menolak satu set yang menyentuh dua buku
    (`mixed_books`). `owner_id` site yang sudah punya entri tidak bisa
    berpindah antara kosong dan terisi (`site_book_locked`); ganti pemilik
    tetap boleh.
  - 8 indeks sekali-saja dibuat ulang dengan kunci buku.
  - Pembaca Cosystem (`ledger_balances`, `ledger_gbv`,
    `ledger_revenue_by_stream`, `ledger_monthly_revenue`,
    `ledger_property_performance`) hanya buku NULL. `reservation_paid_total`
    jadi netto (debit − kredit kas pembayaran).
  - Pembaca baru, `service_role` saja: `ledger_balances_for_site`,
    `ledger_revenue_by_month_for_site`, `ledger_site_book_checks`.
  - **Koreksi RO10 (K8):** entri site pihak ketiga di buku NULL dibalik di buku
    NULL dan diposting ulang di buku site, keduanya bertanggal asli; gagal
    kalau ada sisa atau buku tidak seimbang.
- **Kode:** penjaga §20.7 dilepas (bayar booking, tagih ke folio, lunasi
  penjualan, aksi folio, membership/grup ke folio, bukti bayar member, booking
  berbayar dari panel member); `site.revenue` untuk peran `owner` (bukan
  superstaff); halaman **Buku** `/site/<slug>/buku` (Back office, hanya site
  pihak ketiga) dengan posisi kas operator / diterima di muka / piutang folio,
  pendapatan per bulan per aliran, dan CSV `/api/site/<slug>/buku`. Cek
  integritas `/admin`: buku Cosystem + tiga cek per buku site. Ekspor CSV
  akuntan memberi kolom "Buku". `paid_total` di detail booking dan Billing
  dihitung netto.
- **Tes:** `scripts/test-site-books.js` baru (28/0). Diselaraskan:
  `test-site-isolation` (owner memegang `site.revenue`, Buku di matriks
  halaman/menu/rute, pembayaran di site A masuk buku A),
  `test-walk-in-sales` (31/0), `test-payment-claims` (57/0),
  `test-member-booking` (68/0). Lulus tanpa perubahan: `test-folio` (42/0),
  `test-payment-channels` (28/0), `test-membership-ledger`,
  `test-unit-reservations`, `test-staff-permissions` (612/0).
- **Catatan, belum diubah:** cek integritas §14 nomor 5 (`unearned_revenue`
  Cosystem) tidak menghitung site Cosystem sendiri; baru berpengaruh kalau
  site tanpa `owner_id` menerima pembayaran.
- **Production (19 Des, atas persetujuan owner):** migration diterapkan
  sebagai `20261219025311` **sebelum** merge kode. Dicek sesudahnya: 4 entri
  RO10 dibalik di buku Cosystem dan diposting ulang di buku Lokalima dengan
  tanggal asli (14 → 22 baris); buku Cosystem dan buku Lokalima masing-masing
  seimbang; kas Cosystem 1.650.000, kas buku Lokalima 7.000.000, diterima di
  muka Lokalima 3.500.000; `reservation_paid_total(RO10)` 7.000.000;
  `ledger_site_book_checks` Lokalima cocok semua. Cron 16 Jan 2027 akan
  mengakui bulan kedua RO10 ke buku Lokalima.
- System Reference tidak diubah. Perlu diperbarui owner: §13, §14, §20.7
  (ditutup), §21.

### Sesi 19 Des 2026 (Lokalima tayang) — PR #118

Atas permintaan owner, setelah PR #119 dan #120 di-merge. Perubahan data di
production lewat SQL (bukan skema), tanpa kode:

- `sites.listed_publicly = true` untuk Co&Co Lokalima; `sites.email` diisi
  email owner supaya notifikasi permintaan terkirim (belum ada staf atau
  pemilik yang menghubungkan Telegram).
- **Harga:** owner memutuskan 12 harga bertanda "HARGA ESTIMASI" (Rp3,25 jt/
  m²/tahun, patokan RO10) dipakai sebagai harga final. Tanda di `notes`
  dihapus; keterangan ukuran tetap.
- **Deskripsi publik** ditulis untuk 15 unit aktif (bukan RO5, pensiun).
- **Dicentang tayang:** paket Day Pass, Mingguan, Coworking Bulanan, Flex 10
  days, Virtual Office 1–3 (paket "dummy" tidak); unit Coworking Desk,
  Studio, Meeting Room, RO1A, RO1B, RO2, RO3, RO4, RO7, RO8, RO9, RO11, RO13.
  RO6 (disewa s/d 31 Des 2027) dan RO10 (s/d 15 Jan 2027) tidak dicentang.
- **Belum ada foto unit**, jadi `/p/coco-lokalima` baru menampilkan paket dan
  form permintaan; tiap unit muncul sendiri begitu fotonya diunggah.
- Catatan: kapasitas ruang kantor tercatat 1 orang (data impor) dan ikut
  tampil di kartu unit; perlu dicek owner.

### Sesi 19 Des 2026 (permintaan marketplace) — PR #120

Tahap 2 rencana marketplace, ditumpuk di atas PR #119 (base PR
`claude/tahap1-etalase`; setelah #119 merge, ganti base ke `main`).
Keputusan owner 19 Des: K4, K5, K6.

- **Migration** `20270102090000_site_inquiries.sql`: `site_inquiries`
  (FK komposit dengan `site_id` ke tamu/unit/paket, RLS aktif tanpa grant),
  `site_guests.source` + `'marketplace'`. Diuji lokal; **sudah diterapkan ke
  production** 19 Des 2026 lewat `apply_migration` (nama `site_inquiries`),
  sebelum PR di-merge, atas izin owner. Tabel masih kosong.
- **Publik:** `submitInquiry` — tanpa akun, honeypot `website`, 60/jam/site,
  unit/paket harus tayang; tamu lewat `resolveBookingGuest(..., "marketplace")`.
- **Notifikasi** `src/lib/marketplace/inquiry-notify.ts`: `notified_at`
  diklaim dulu (sekali saja); email ke `sites.email`, Telegram ke
  superstaff/front office/pemilik yang punya `telegram_id`.
- **Meja:** `/site/[id]/permintaan` (menu Inquiries), kotak di Reception,
  `?permintaan=` di kalender dan Contracts mengisi form; `inquiry_id` dibaca
  `createSiteReservation` dan `createSiteContract` lalu
  `markInquiryConverted`. Membership ditautkan manual.
- **Tes:** `test-marketplace-inquiries.js` 40/0 (butuh `EMAIL_DELIVERY=log`,
  `TELEGRAM_DELIVERY=log`, `SERVER_LOG`), `test-site-isolation.js` 2666/0,
  `test-marketplace-storefront.js` 36/0. `test-admin-nav` masih gagal untuk
  hal yang sudah ada di `main` (`/tamu`, `/formulir`, dll.).
- System Reference tidak diubah; §21 perlu bagian permintaan masuk.

### Sesi 19 Des 2026 (etalase marketplace) — PR #119

Tahap 1 rencana "Rencana sambungan marketplace dan panel site Cosystem"
(boleh berjalan bersamaan dengan Tahap 0). Keputusan owner 19 Des (K3).

- **Migration** `20270101090000_marketplace_storefront.sql`:
  `lettable_units.listed_publicly`, `public_description` (≤1000),
  `membership_plans.listed_publicly`. Diuji lokal; **sudah diterapkan ke
  production** 19 Des 2026 lewat `apply_migration` (nama `marketplace_storefront`),
  sebelum PR di-merge, atas izin owner — kolom tambahan dengan default
  mati, jadi aman untuk kode lama. Belum ada unit/paket yang tayang.
- **Gerbang tayang** `src/lib/marketplace/listing-gate.ts`: harga ada dan
  `notes` tidak memuat "ESTIMASI", deskripsi publik, foto untuk unit, status
  aktif/tersedia. Dicek di aksi (`setUnitListing`, `setPlanListed`,
  `site.settings`) dan lagi di `getStorefront`. 12 unit Lokalima yang
  harganya bertanda HARGA ESTIMASI tidak bisa tayang sampai catatannya diubah.
- **Halaman** `/p/[slug]` dan `/api/p/[slug]/photo`; tombol tayang di Units &
  Facilities dan Prices; kartu `/listings` menaut ke etalase. Sewa kontrak dan
  paket tahunan: "mulai dari" + tombol penawaran (aktif di Tahap 2).
- **Tes:** `test-marketplace-storefront.js` 35/0, `test-site-isolation.js`
  2554/0, audit anon 0 flagged.
- System Reference tidak diubah; §21 perlu bagian etalase.

### Sesi 19 Des 2026 (rencana buku per site) — PR #118

Owner meminta rencana "Rencana sambungan marketplace dan panel site
Cosystem" (Claude Doc) dijalankan. Urutannya: Tahap 0 (buku besar per site)
berhenti dulu di dokumen desain; Tahap 1 (etalase) dan 2 (permintaan masuk)
boleh bersamaan; Tahap 3 setelah Tahap 0 selesai.

- **Tahap 0 langkah 1:** `docs/rencana-buku-per-site.md`, PR #118, hanya
  dokumen. Inti: `ledger_entries.book_site_id` diisi trigger dari record yang
  dirujuk (tidak ada fungsi uang yang diubah), `mixed_books`, indeks
  sekali-saja ditambah kunci buku, `owner_id` dikunci setelah ada entri,
  laporan Cosystem hanya buku NULL, cek integritas per buku, halaman Buku
  site, `site.revenue` untuk pemilik site, daftar penjaga §20.7 yang dilepas,
  koreksi RO10.
- **Angka produksi (19 Des, hanya SELECT):** satu site (Lokalima, ber-
  `owner_id`); entri buku besar yang menempel ke record site hanya 4 baris
  RO10 (kas 7.000.000 / diterima di muka 7.000.000 pada 16 Nov; pengakuan
  3.500.000 pada 16 Des). Membership, penjualan lepas, folio: 0 entri.
  Akibatnya cek integritas §14 nomor 5 di `/admin` hari ini tidak cocok
  sebesar 3.500.000.
- **Temuan untuk langkah 2:** `reservation_paid_total`,
  `site-finance-actions.ts` dan `reservation-detail-actions.ts` menjumlah
  debit kas saja; setelah koreksi RO10 mereka akan membaca 14.000.000 —
  harus netto di migration/deploy yang sama.
- **Menunggu owner:** persetujuan dokumen, dan satu pertanyaan — tanggal
  entri pembalik RO10 (usulan: tanggal asli). Koreksi harus jalan sebelum
  cron 16 Jan 2027.
- System Reference tidak diubah. Setelah langkah 2: §13, §14, §20.7, §21.

### Sesi 18 Des 2026 (panel lebih cepat) — PR #117

Usulan owner: kurangi panggilan ke Supabase per request di `/site` dan shell
staf. Tanpa perubahan perilaku, izin, data, atau migration. Sebelumnya owner
sudah memindahkan Vercel Functions ke Tokyo (`hnd1`, satu region dengan
Supabase `ap-northeast-1`) lewat dashboard, dan itu sudah terasa membantu.

- **Pengukuran — `scripts/test-request-budget.js` (baru).** Login sebagai
  superadmin, pemilik site, dan front_office; buka `/site`, `/site/<slug>`,
  `/reception`, `/billing`, `/admin`; hitung per page view: panggilan ke
  `/auth/v1/user`, query PostgREST, dan rantai terpanjang (panggilan yang
  menunggu panggilan sebelumnya). Penghitungnya `src/lib/supabase/count-fetch.ts`,
  dipasang di `createAdminClient`, `createClient`, dan `proxy.ts`, **mati
  kecuali `TEST_COUNT_QUERIES=1`**. `TEST_COUNT_QUERIES_DELAY_MS=20` menambah
  latensi buatan per panggilan supaya waterfall terlihat di localhost (tes
  menolak jalan tanpa itu). Cara pakai ada di kepala file. Batas `rest`
  dihitung **persis** (fixture sama → angka sama), jadi satu baca ganda saja
  sudah gagal; batas `chain` diberi ruang 1. Terbukti bisa gagal: `cache()`
  di `staffRowsOf` dihapus sementara → 7 pelanggaran (+2 query/halaman), lalu
  dikembalikan (tidak dikomit).
- **Langkah 2 — dedupe per request.** `src/lib/auth/session.ts`
  `getSessionUser()` (di-`cache()`) menggantikan **semua 40** pemanggilan
  `supabase.auth.getUser()` di `src/` (kecuali proxy). `src/lib/auth/identity.ts`:
  baris `users`+`staff_roles`, `owners` (+ site miliknya), `site_staff`
  (+ site-nya), masing-masing sekali per request. Di-`cache()` juga:
  `getViewer`, `getSiteActor`, `relatedSitesOf` (pengganti isi
  `siteRelationsOf`, yang tetap ada), `resolveSiteId`, `siteExists`,
  `accessibleSites`, `getNavContext`. `siteAccessFor` membaca keberadaan
  site dan relasi user **berdampingan**, dari baris yang sama dengan sidebar.
  `accessibleSites` mengambil nama site lewat relasi (embed), tanpa query
  kedua; urutan untuk non-global memakai `Intl.Collator("en-US")` = kolasi
  database (ICU `en_US`, dicek lokal dan produksi). Tidak ada cache lintas
  request: pencabutan peran tetap berlaku di request berikutnya
  (`test-site-isolation` bagian 5 hijau).
- **Langkah 3 — `getClaims()`** di `getSessionUser` dan `proxy.ts`. Token
  sesi lokal dan produksi ditandatangani **ES256** (JWKS publik kedua project
  hanya berisi kunci ES256; token lokal dicek langsung oleh tes budget), jadi
  verifikasi terjadi di server Next tanpa memanggil Supabase Auth. Signing
  key tidak diubah. **Trade-off:** sesi yang logout di perangkat lain tetap
  dianggap sah sampai access token kedaluwarsa (`jwt_expiry` 3600 = 1 jam).
  Peran dan akses tidak ada di token — dibaca dari DB tiap request — jadi
  pencabutan peran tetap langsung.
- **Langkah 4 — paralel.** `getSiteDashboard`: site, unit, member, reservasi
  holding, dan booking minggu ini dalam satu putaran (reservasi difilter
  lewat `lettable_units!inner(site_id)`); cicilan hanya dibaca kalau viewer
  punya `site.billing` (hasilnya memang `null` tanpa izin itu).
  `requireSiteAccess` di dalamnya tetap ada. Halaman Reception, Billing,
  Prices, Members, Folio, Calendar: semua bacaan dikumpulkan dalam satu
  `Promise.all`, banner (`getSiteBrand`) ikut. Layout `/site` dan `/admin`
  memanggil `preloadNavContext()` setelah gate lolos, jadi data sidebar
  dibaca bersamaan dengan data halaman. `getNavContext` menghitung properti
  lewat `owners!inner(user_id)` sehingga tidak menunggu baris owner.
- **Hasil** (lokal, latensi buatan 20 ms/panggilan; angka = sebelum → sesudah,
  terburuk dari ketiga orang):

  | halaman | auth | query | rantai |
  |---|---|---|---|
  | `/site` | 9 → 0 | 23 → 10 | 15 → 5 |
  | `/site/<slug>` | 13 → 0 | 61 → 22 | 25 → 3 |
  | `/site/<slug>/reception` | 20 → 0 | 113 → 33 | 59 → 7 |
  | `/site/<slug>/billing` | 14 → 0 | 71 → 21 | 43 → 3 |
  | `/admin` | 9 → 0 | 29 → 19 | 17 → 6 |

- **Tes:** `tsc`, `eslint` bersih; `test-request-budget` hijau;
  `test-site-isolation` 2520/0 (sama dengan `main`), `test-portal-isolation`
  hijau, `test-staff-permissions` 613/0. `test-site-isolation` di `main`
  ternyata berhenti di awal (`action retireUnit not in manifest` — aksinya
  dihapus 9 Des, 2e805fa) dan tidak menguji apa-apa; dua baris itu dihapus
  dari tes di PR ini. **Sudah merah di `main` juga, sama persis** (tidak
  disentuh): `test-admin-nav` 17 gagal (matriks sidebar,
  "signed out: /site redirects" — sejak PR #86 `/site` menampilkan panel
  login), `test-sidebar-collapse` (tombol "Collapse sidebar" tidak ketemu).
  Semua suite lain dijalankan di branch lalu di `main` (stack lokal,
  `seed-test-admin`): 26 hijau. 11 merah di **kedua**nya dengan rincian
  kegagalan yang sama — `test-account-profile`, `test-booking-concurrency`,
  `test-coworking-admin`, `test-coworking-extras-ui`,
  `test-front-office-booking`, `test-guests` (SyntaxError di tesnya),
  `test-house-rules-public` ("printed sheet refused to a stranger": sejak
  PR #86 `/site/*` membalas 200 dengan panel login), `test-language-switch`,
  `test-member-forms-and-statements`, `test-members-ui`, `test-pricing`.
  Tidak ada regresi; tes-tes itu perlu dirawat terpisah.
  `test-listing-render-mode` tidak dijalankan (butuh dua build khusus).
- **Belum dikerjakan:** 6 halaman site lain masih memanggil
  `await getSiteBrand()` di JSX (satu langkah rantai di akhir);
  `loading.tsx`/Suspense; satu RPC Postgres untuk izin (butuh migration).

### Sesi 14 Des 2026 (foto hero home office diganti) — PR #116

- Owner mengganti foto hero ketiga: `hero-home-office.webp` (sisi kiri
  dinding kosong) dihapus, diganti `hero-living-room.webp` — adegan yang
  sama, tapi ruangannya lengkap: rak buku, lampu berdiri, tanaman, sofa
  (2986×1280 dikecilkan ke 2400px, ±163 KB). Alt `eco.hero.alt3` ditulis
  ulang; crop tetap `object-[68%_center] md:object-[60%_center]`.
- Hero homepage sekarang: `hero-coworking.jpg`,
  `hero-kampung-coworking.webp`, `hero-living-room.webp`,
  `hero-beach-yoga.webp`.
- **Tes:** `tsc`, `eslint` bersih; Playwright 25× desktop dan ponsel —
  keempat foto muncul, crop dicek lewat screenshot.

### Sesi 14 Des 2026 (foto hero keempat diganti lagi) — PR #115

- Owner mengganti lagi foto keempat: `hero-beach-jogging.webp` dihapus,
  diganti `hero-beach-yoga.webp` (pantai saat matahari terbenam, jalan papan,
  kelas yoga di dek kayu, deretan rumah kayu dan kafe pantai — versi tanpa
  papan "COSYSTEM"; 2576px dikecilkan ke 2000px, ±248 KB). Alt
  `eco.hero.alt4` ditulis ulang; crop ponsel `object-[70%_center]`.
- **Tes:** `tsc`, `eslint` bersih; Playwright 25× desktop dan ponsel —
  keempat foto muncul, crop dicek lewat screenshot.

### Sesi 14 Des 2026 (foto hero keempat diganti) — PR #114

- Owner mengganti foto keempat: `hero-beach-community.webp` (yoga, papan
  "COSYSTEM") dihapus, diganti `hero-beach-jogging.webp` (pantai saat
  matahari terbenam, orang jogging dan bersepeda; 2688px dikecilkan ke
  2000px, ±218 KB). Nama file baru, jadi cache lama tidak terpakai. Alt
  `eco.hero.alt4` ditulis ulang. Crop ponsel `object-[68%_center]` supaya
  kelompok yang berjalan terlihat (di 55% hampir semuanya langit).
- **Tes:** `tsc`, `eslint` bersih; Playwright 25× desktop dan ponsel —
  keempat foto muncul, crop dicek lewat screenshot.

### Sesi 14 Des 2026 (foto hero keempat) — PR #113

- Owner menambah foto keempat ke pilihan acak hero homepage:
  `hero-beach-community.webp` (pantai saat matahari terbenam, jalan papan,
  kelas yoga di depan bangunan beratap ilalang; 2688px dikecilkan ke
  2000px, ±265 KB), alt `eco.hero.alt4`. Crop ponsel `object-[70%_center]`
  supaya bangunan dan kelas yoga terlihat; desktop tengah.
- Di foto ada papan kayu bertulisan "COSYSTEM" dengan subjudul yang tidak
  terbaca (hasil generator gambar) — kecil di pojok kanan, dibiarkan.
- **Tes:** `tsc`, `eslint` bersih; Playwright 25× desktop dan ponsel —
  keempat foto muncul di keduanya, crop dicek lewat screenshot.

### Sesi 14 Des 2026 (foto hero homepage acak) — PR #112

- Permintaan owner: hero homepage berganti acak tiap kali dibuka. Tiga foto
  pilihan owner: `hero-coworking.jpg` (yang lama), dan dua foto baru
  `hero-kampung-coworking.webp` (rumah bata jadi coworking, 2000px) dan
  `hero-home-office.webp` (kerja di ruang tinggal, 2352px; sisi kiri sengaja
  kosong untuk teks). `eco-hero-people.webp` tidak ikut — itu hero
  `/for-operators`.
- **Cara kerja:** daftar `HERO_PHOTOS` di `src/app/page.tsx`, masing-masing
  dengan teks alt (`eco.hero.alt`/`alt2`/`alt3`) dan posisi crop sendiri.
  Dipilih di server dengan `randomInt` per request (halaman memang sudah
  dinamis karena `getLocale()` membaca cookie), jadi tidak ada kedipan dan
  tanpa skrip klien. Foto baru masuk daftar hanya bila lebarnya ±1600px ke
  atas.
- **Perbaikan ikutan:** `sizes` hero jadi
  `"(orientation: portrait) 200vh, 100vw"`. Sebelumnya `100vw` membuat ponsel
  mengambil file ±640px lalu meregangkannya ke ±1500px (foto mengisi tinggi
  layar), jadi hero di ponsel buram — termasuk foto lama.
- **Tes:** `tsc` dan `eslint` bersih. Playwright ke `next dev` lokal, 25×
  buka di desktop 1440 dan ponsel 390: ketiga foto muncul di keduanya;
  crop dicek lewat screenshot. Tanpa migration; System Reference tidak
  perlu diubah.

### Sesi 14 Des 2026 (status hunian unit) — PR #111

- Keluhan owner: di Units & Facilities tidak terlihat ruang mana yang kosong.
  Pill "Tersedia" yang dulu tampil adalah `lettable_units.status`, yaitu
  *boleh disewakan*, bukan *kosong*: unit yang sedang disewa pun tampil
  "Tersedia". Keputusan owner: digabung ke daftar unit yang ada (bukan
  tabel terpisah), dan **nama penyewa boleh dilihat siapa pun yang punya
  `site.view`** — tanpa izin staf khusus.
- **Server:** `getUnitOccupancy(siteId)` baru di
  `src/lib/actions/coworking-dashboard.ts` (izin `site.view`). Aturannya sama
  dengan Dashboard: terisi = reservasi `pending`/`confirmed` yang menutupi
  saat ini. Unit bersama (`exclusive_use` false, hot desk) bisa punya
  beberapa reservasi sekaligus, jadi dihitung terhadap kapasitas.
- **Status per unit** (`src/app/site/[id]/facilities/occupancy.ts`):
  *inactive* bila status bukan `available` (Perbaikan / Tidak aktif);
  *occupied* bila ada yang memegang sekarang (unit bersama: semua kursi);
  selain itu *vacant* (termasuk hot desk yang masih ada kursi).
- **Tampilan** (`UnitManager.tsx`): pill Kosong / Terisi / "4/10 terisi" /
  Perbaikan / Tidak aktif menggantikan pill "Tersedia"; baris kecil di bawah
  fasilitas berisi nama penyewa · s.d. tanggal (atau "pukul HH.mm" bila
  berakhir hari ini) · status bayar bila belum lunas; unit kosong
  menampilkan booking berikutnya. Unit bersama: sampai tiga nama + "+n
  lainnya". Filter di atas daftar: Semua / Kosong / Terisi / Perbaikan /
  tidak aktif, dengan jumlah. Unit yang sedang diedit tetap tampil apa pun
  filternya. Ringkasan di header halaman jadi "n kosong · n terisi".
- **Tes:** `tsc`, `eslint` (file yang diubah) bersih; `next build --webpack`
  lulus. Tampilan dicek dengan Playwright memakai halaman pratinjau
  sementara berisi data contoh (tidak di-commit): desktop dan ponsel (tanpa
  geser horizontal), filter Kosong/Terisi menyaring baris yang benar. Query
  dicek (baca saja) ke produksi: di Co&Co Lokalima RO10 terisi s.d. 15 Jan
  2027, RO6 kosong dengan booking berikutnya. Halaman asli dengan login
  belum dicoba: kunci Supabase tidak ada di session.
- Tanpa migration. **System Reference perlu revisi** (tidak diubah, sesuai
  aturan): deskripsi halaman Units & Facilities di §21 *The site menu*
  — daftar unit sekarang menampilkan hunian saat ini dan nama penyewa.

### Sesi 14 Des 2026 (jenis fasilitas workspace) — PR #110

Branch `claude/ecstatic-ramanujan-e2f14k` (dimulai ulang dari `main`
setelah PR #109). Owner: tambah jenis fasilitas global untuk workspace.

- **Migration `20261231090000_workspace_amenity_types.sql`**, di produksi
  sebagai versi **`20261214001836`**. Isinya enam jenis standar baru
  (`site_id` NULL, `audience = 'workspace'`):

  | code | label | kategori | ikon |
  |---|---|---|---|
  | `work_desk` | Meja kerja dan kursi kerja | comfort | `desk` |
  | `work_desk_exclusive` | Meja kerja dan kursi kerja eksklusif | comfort | `workspace_premium` |
  | `computer` | Komputer | tech | `computer` |
  | `direct_internet` | Direct internet | tech | `lan` |
  | `direct_electricity` | Direct electricity | tech | `electrical_services` |
  | `vr_headset` | VR Headset | tech | `head_mounted_device` |

  Pesan owner menulis "ekskusif"; di sini ditulis "eksklusif".
- **Mirip jenis lama, tetap ditambah sesuai permintaan:** Direct internet ≈
  "LAN / kabel" (`ethernet`); Direct electricity ≈ "Stopkontak memadai"
  (`power_outlets`). Jenis residence "Meja & kursi kerja" (`desk_chair`)
  tidak diubah; site workspace tidak melihatnya.
- Sebelum migration dijalankan, produksi sudah dicek: belum ada site yang
  punya jenis sendiri dengan label yang sama. Satu-satunya jenis milik site
  adalah "Balcony" di Co&Co Lokalima.
- **Belum diuji lokal** (`supabase migration up --local`), karena Docker
  tidak berjalan di session ini. Isinya hanya INSERT, dan hasilnya sudah
  dicek di produksi. Tanpa perubahan kode.

### Sesi 13 Des 2026 (Front office jadi Reception, kelompok menu site) — PR #109

Branch `claude/ecstatic-ramanujan-e2f14k` (dari `main` setelah PR #108).
Owner: "Ubah Front Office jadi Reception. Sementara kelompok panel di luar
Back office masukkan menjadi kelompok Front Office, kecuali Dashboard";
alamat ikut jadi `/reception`.

- **Menu site sekarang tiga kelompok** (`SITE_PAGES` di
  `src/lib/nav/menu.ts`, field `backOffice` diganti `group: "site" |
  "front" | "back"`):
  - **[nama site]**: Dashboard saja.
  - **Front Office**: Reception, Member, Guests, Registration form,
    Units & Facilities, Bookings & Calendar, Billing.
  - **Back office**: Contracts dan Sales Report (dipindah ke sini atas
    permintaan owner di session yang sama), lalu Staff, Prices, Photos &
    Floorplans, Payment Methods. Alamat dan izin keduanya tidak berubah.
- **Halaman pindah:** `src/app/site/[id]/front-office/` → `reception/`
  (git mv). Judul, breadcrumb, `activeHref`, tautan di Guests,
  `revalidatePath` di `site-sale-actions.ts`, dan pesan "pakai Reception" di
  `contract-actions.ts` ikut. Izin tetap. **`/site/[id]/front-office`
  sekarang hanya redirect** ke `/reception`, sama seperti `/finance`.
- **Tidak diubah:** label peran staf site "Front office"
  (`site-permissions.ts`, peran `front_office`) karena itu nama peran, bukan
  nama halaman; atribut `data-front-office-*` (dipakai tes); nama file tes
  `test-front-office-*.js`; dan "meja front office" di teks panel member.
- **Tes:** URL `/front-office` di `scripts/*.js` diarahkan ke `/reception`,
  dan judul yang diharapkan menjadi "Reception". Tes browser **belum
  dijalankan** (perlu kunci Supabase). tsc, eslint dan `next build` lulus.
  Struktur menu dicek dengan `buildMenu` lewat tsx.
- Tanpa migration. **System Reference §21 *The site menu* kini tidak cocok**
  (nama Front office, kelompok menu); tidak diubah, menunggu owner.

### Sesi 13 Des 2026 (export Excel Sales Report) — PR #108

Branch `claude/elegant-hamilton-4c8iej` (dimulai ulang dari `main` setelah
PR #107). Owner: "Tambahkan tombol export Excel di Sales Report".

- **Tombol "Export Excel"** di samping "Cetak / simpan PDF" (`no-print`).
  Ini tautan biasa ke `GET /api/site/[id]/sales-report?range=&from=&to=`.
  Isinya selalu **seluruh periode yang dipilih**, tanpa filter chip di
  Detail; tampilan Ringkas/Detail tidak berpengaruh.
- **Route** `src/app/api/site/[id]/sales-report/route.ts`. Datanya sama
  dengan halaman (`getSiteSalesRows` + `paymentsByChannel`), dan keduanya
  memeriksa `site.billing`. Kalau ditolak, jawabannya 404, bukan forbidden.
  Nama file: `sales-report-<slug>-<from>_<to>.xlsx`; `no-store`.
- **Workbook** (`src/lib/reports/site-sales-xlsx.ts`, murni), tiga sheet:
  - **Ringkasan**: angka utama, per kategori, status pembayaran, uang
    diterima per kanal, terlaris, pelanggan.
  - **Transaksi**: satu baris per penjualan, ditutup baris total. Header
    dibekukan dan ada autofilter yang berhenti tepat di atas baris total.
  - **Item**: satu baris per item; item yang termasuk paket bernilai 0.

  Angka disimpan sebagai angka berformat `#,##0` dan tanggal sebagai tanggal
  Excel, jadi bisa dijumlah dan diurutkan. **HPP/margin hanya untuk
  `site.revenue`** (§20.7), sama seperti di halaman; tesnya memastikan kata
  "HPP" tidak muncul sama sekali kalau tanpa izin itu.
- **Penulis .xlsx sendiri, tanpa dependensi** (`src/lib/xlsx/write.ts`):
  zip + XML, `deflateRawSync`, CRC-32 sendiri, inline string, autofilter
  beserta defined name `_xlnm._FilterDatabase` (tanpa itu Excel "memperbaiki"
  file). Ini dipilih karena `exceljs@4.4.0` membawa 8 advisory npm audit
  (unzipper high, archiver, uuid, glob), jadi dibatalkan.
- **Tes:** `scripts/test-site-sales-report.js` 73/73 (+23). Yang dicek:
  - nama kolom, angka hari Excel, CRC-32 check value, nama sheet;
  - bentuk workbook, dengan dan tanpa HPP;
  - zip dibaca ulang lewat central directory, dengan ukuran dan CRC tiap
    entri;
  - kalau ada python + openpyxl: file dibuka ulang, lalu sheet, rentang
    filter, freeze pane, tipe tanggal dan total dicek.

  File contoh juga dibuka di LibreOffice (konversi ke PDF) dan tampil benar.
- tsc, eslint (satu error lama di `BuildListingPageClient.tsx`, bukan dari
  sini) dan `next build --webpack` lulus. **Belum dicoba dengan data
  produksi** dan belum diunduh dari browser terhadap Supabase sungguhan.
- **System Reference** diperbarui atas permintaan owner (seq 73, versi
  `1797160759-6b5d`): baris Sales Report di §21 *The site menu* menyebut export
  Excel, dan ada catatan revisi keempat 13 Des di footer. Masthead dan baris
  skema tidak berubah karena tidak ada migration.

### Sesi 13 Des 2026 (Finance jadi Billing) — PR #107

Branch `claude/elegant-hamilton-4c8iej` (dimulai ulang dari `main` setelah
PR #106 di-merge). Owner: menu Finance harus ganti nama karena isinya hanya
tagihan — dipilih **Billing**, "termasuk alamatnya", dan sekaligus
memindahkan kartu margin dan uang masuk ke Sales Report.

- **Halaman pindah:** `src/app/site/[id]/finance/` → `billing/` (git mv).
  Judul, breadcrumb, menu (`SITE_PAGES`: path `/billing`, label "Billing",
  ikon tetap) dan `activeHref` (juga halaman folio) ikut. Izin tetap
  `site.billing`. **`/site/[id]/finance` sekarang hanya redirect** ke
  `/billing` (tanpa membaca apa pun; halaman tujuan yang memegang guard), jadi
  tautan lama dan bookmark tetap jalan.
- **Isi Billing:** kartu "Uang masuk bulan ini per kanal pembayaran" dan
  kartu margin (`site.revenue`) **dihapus**; di bawahnya kini satu kalimat
  yang menunjuk ke Sales Report. `marginSummary`/`MarginLine` dihapus dari
  `site-finance-actions.ts` (tidak dipakai lagi; dasar hitungnya tetap hidup
  di `src/lib/reports/site-sales*.ts`). `paymentsByChannel` tetap, dipakai
  Sales Report.
- **Sales Report** mewarisi detail tabel uang masuk: catatan "sebelum
  kanal", atribut `data-channel`/`data-method`, `id="kanal-pembayaran"`, dan
  kalimat rekonsiliasi (semua kanal tetap masuk akun kas). Kartu per kategori
  dapat `id="kategori"`. Catatan kaki tidak lagi menyebut Finance. Margin
  untuk `site.revenue` ada di kartu angka dan kolom HPP/Margin per kategori
  (sejak PR #106).
- **Teks yang menyebut Finance diganti Billing:** tautan di dashboard site,
  catatan di Payment Methods (kini menunjuk Sales Report untuk uang masuk),
  `PaymentChannelsPanel`, email bukti bayar ke site ("Billing › Konfirmasi
  pembayaran"), komentar `ClaimQueue`/`features.ts`, `revalidatePath` di
  `payment-claim-actions.ts` dan `site-sale-actions.ts`,
  `docs/rencana-pembayaran-site.md`. Label peran staf site "Finance" (peran
  `finance`) dan menu admin Finance **tidak** diubah — itu bukan halaman ini.
- **Tes:** semua `scripts/test-*.js` yang membuka `/finance` kini membuka
  `/billing`; `test-pricing` memeriksa uang masuk per kanal dan HPP di Sales
  Report (dan bahwa Billing tak lagi punya kartu kanal); `test-walk-in-sales`
  memeriksa `/finance` mendarat di `/billing`. Suite browser itu **belum
  dijalankan** (butuh stack Supabase). `test-site-sales-report` 50/50, `tsc`,
  `eslint`, `next build --webpack` lulus.
- Tanpa migration.
- **System Reference** diperbarui atas permintaan owner ("Ya" untuk PR,
  reference, merge), lewat `edit_version` sebelum merge: §21 *The site menu*
  (baris Finance jadi Billing dengan catatan nama lama dan redirect; baris
  Sales Report menyebut tabel uang masuk yang pindah dan `#kategori`), §21
  *Payment channels* (butir uang masuk per kanal kini Sales Report; butir
  bukti bayar menyebut Billing), dan paragraf revisi di footer. §16 dan §2
  tidak menyebut halaman Finance, jadi tidak diubah. Masthead dan baris skema
  tetap. Versi akhir **`1797157306-eceb`** (seq 72). **Catatan:** saat
  mencari letak teks, satu suntingan uji (spasi ganda di "Konfirmasi
  pembayaran") sempat terbit sebagai seq 70 dan langsung dibatalkan di seq
  71; isi seq 71 sama dengan seq 69. Riwayat versinya tetap ada.

### Sesi 13 Des 2026 (Sales Report) — PR #106

Branch `claude/elegant-hamilton-4c8iej`. Permintaan owner: "Buat Sales Report
yang bisa dilihat baik secara umum maupun mendetil. Dan buat juga bisa
diprint." Ditanya soal akses (§20.7: `site.revenue` tidak dipegang peran site
mana pun); owner memilih **`site.billing`, HPP disembunyikan** — sama seperti
halaman Finance.

- **Halaman baru `/site/[id]/sales-report`** (menu "Sales Report", ikon
  `bar_chart`, tepat di bawah Finance; `SITE_PAGES` di `src/lib/nav/menu.ts`).
  `page.tsx` memegang guard (`requireSitePage(…, "site.billing")`) dan
  membaca data; `SalesReportView.tsx` hanya menggambar.
  - Periode: Hari ini / Bulan ini (default, s.d. hari ini) / Bulan lalu /
    Tahun ini / rentang khusus (form GET, jalan tanpa JS). Tanggal Jakarta.
  - **Ringkas:** kartu angka (neto, bruto, diskon, lunas, belum lunas; margin
    kotor bila `site.revenue`), tabel per kategori (Booking per jam/harian,
    Kontrak sewa, Penjualan lepas, Membership) dengan porsi, grafik batang
    tren per hari (≤ 62 hari) atau per bulan, status pembayaran, uang
    diterima per metode bayar (`paymentsByChannel`, dasar tanggal bayar),
    produk & layanan terlaris, pelanggan teratas.
  - **Detail:** setiap transaksi (tanggal, kode bertaut ke booking/member,
    kategori, pelanggan, keterangan, bruto, diskon, neto, [HPP], status),
    baris item di bawahnya, filter kategori dan status bayar, baris total.
  - **Cetak:** tombol "Cetak / simpan PDF" (`PrintButton`). Ringkas = A4
    tegak (2 halaman dengan data contoh), Detail = A4 mendatar dengan header
    tabel berulang; sidebar, kontrol, dan filter tidak ikut tercetak; alamat
    site dan waktu cetak muncul di kertas. Total detail sengaja di `tbody`,
    bukan `tfoot` (tfoot tercetak ulang di tiap halaman).
- **Dasar hitung = kartu margin Finance (`marginSummary`)** supaya dua
  halaman sama angkanya: booking/kontrak pada tanggal mulai (tanpa
  batal/kedaluwarsa; event hold dikecualikan), penjualan lepas `paid`/`charged`
  pada tanggal transaksi, membership per periode pada tanggal mulai periode
  (diskon dan HPP dibagi per porsi seperti `marginSummary`). Neto = yang
  dibayar pelanggan, bruto = neto + diskon. Status "Di folio"/"Lunas" ikut
  `folio_charges`. Item `reservation_items` hanya ditampilkan sebagai rincian:
  `total_price` booking tidak memasukkannya, jadi tidak ikut dijumlahkan.
- **File:** `src/lib/reports/site-sales-calc.ts` (murni: periode, ringkasan,
  tren, peringkat), `src/lib/reports/site-sales.ts` (baca data, HPP hanya
  untuk `site.revenue`), `src/app/site/[id]/sales-report/{page,SalesReportView}.tsx`.
  `SidebarShell` dapat `print:hidden` (bar atas ponsel dan sidebar desktop),
  jadi halaman cetak lain juga bersih dari sidebar.
- **Tes:** `scripts/test-site-sales-report.js` **baru 50/50**
  (`node --experimental-strip-types`). `test-admin-nav` dan
  `test-site-isolation` diperbarui untuk halaman baru (izin `site.billing`,
  404 lintas site) tetapi **belum dijalankan**: butuh stack Supabase.
  `tsc`, `eslint` (file yang diubah) bersih; `next build --webpack` lulus.
  Tampilan dicek dengan Playwright memakai halaman pratinjau sementara berisi
  data contoh (tidak di-commit) — layar desktop, ponsel (tanpa geser
  horizontal), dan PDF cetak. **Belum dicoba dengan data produksi**: kunci
  Supabase project ini tidak ada di session.
- Tanpa migration.
- **System Reference versi 68** (`1797156318-05f0`), atas permintaan owner
  ("Pr, update reference, merge"), lewat `edit_version` sebelum merge: baris
  baru *Sales Report* di §21 *The site menu* (tepat di bawah Finance) dan
  paragraf revisi di footer. Masthead dan baris skema footer tidak berubah
  (tanpa migration). §20.6 tidak dicek ulang.

### Sesi 13 Des 2026 (label Deposit, tes residen) — PR #105

- Permintaan owner: di account statement, "jaminan ditahan Cosystem" diganti
  jadi "Deposit". Hanya label kartu ringkasan di
  `src/app/account/statement/page.tsx`; teks Inggris di bawahnya ("Deposits
  held — refundable") dan kalimat penjelasan di bawah kartu tidak diubah.
- `scripts/test-residents-become-members.js` diperbaiki (permintaan owner):
  dua kasus yang gagal sejak PR #96 bukan bug aplikasi. "Sewa meja bulanan di
  coworking → bukan member" basi sejak `20261224090000` (kontrak dengan akun
  menjadikan member di site jenis apa pun) — sekarang dicek "→ member" dengan
  orang baru ("dewi"). "Booking ruang rapat per jam → bukan member" gagal hanya
  karena memakai orang yang sama, yang sudah jadi member dari sewa meja; kini
  dicek lebih dulu. Hasil: 27/27 di Postgres 16 lokal dengan semua migration.
- Tanpa migration. System Reference tidak menyebut label ini.

### Sesi 13 Des 2026 (fase 5–7 panel member) — PR #104

Branch `claude/vigilant-pascal-3hsp1j`. Owner: "Jalankan fase 5,6,7", lalu
(atas pertanyaan saklar & Cosystem Pay) "Fase 5 saja dulu. Apakah bisa
jalan dengan pembayaran manual?" dan "Bukti bayar saja". Catatan lengkap di
`docs/rencana-panel-member.md` ("Catatan pembangunan fase 5–7") dan
`docs/rencana-pembayaran-site.md` ("Fase 2: yang dibangun").

- **Fase 5 — booking member, saklar `MEMBER_FEATURES.booking = true`.**
  `/account/site/[id]/booking`: unit per jam/harian, harga dari server
  (kuota → diskon member → voucher), satu kursi atas nama member, batal
  sendiri sebelum mulai. Bayar manual: sisa ke **folio pribadi**, dibayar
  lewat kanal di Tagihan, dicatat staf. **Di site ber-`owner_id`
  (Co&Co Lokalima) hanya booking Rp0** (ditanggung membership), karena
  aplikasi memang belum boleh mencatat folio/pembayaran booking di sana
  (§20.7); booking berbayar tetap di front office. `passKind` dipindah ke
  `src/lib/member/booking-rules.ts` dan dipakai front office juga.
- **Fase 6 — bukti bayar, saklar `MEMBER_FEATURES.paymentProof = false`.**
  Migration `20261230090000_site_payment_claims.sql` (produksi
  `20261213024859`): `site_payment_channels.accepts_proof`, tabel
  `site_payment_claims`, `accept_payment_claim()` (catat lewat `*_via` +
  tandai diterima, satu transaksi). Member: Tagihan › "Sudah membayar?";
  staf: Finance › Konfirmasi pembayaran + route foto
  `/api/site/[id]/payment-proof`; email ke alamat site. Cosystem Pay
  (`onlinePayment`) belum dibangun.
- **Fase 7 — bersih-bersih.** Migration
  `20261229090000_drop_member_profile_columns.sql` (produksi
  `20261213024454`): 8 kolom profil lama `site_members` + 2 fungsi backfill
  dihapus; di produksi 0 baris berisi. Ditemukan dan diperbaiki:
  `discardPhotoIfUnused` masih mencari `photo_key` di `site_members` (setelah
  drop, foto lama tidak akan pernah dibuang).
- **Pengujian.** Postgres 16 lokal + shim skema Supabase (Docker tidak ada):
  semua 55 migration masuk bersih; guard fase 7 dicoba menolak data yang
  belum pindah. `test-member-booking` **baru 71/71**, `test-payment-claims`
  **baru 60/60**, `test-member-profile-account` (isi baru, fase 7) 14/14,
  `test-member-bills` 63/63, `test-member-site-pages` 66/66,
  `test-payment-channels` 28/28, `test-unit-contracts` 28/28,
  `test-service-fee` 20/20, `check-migration-completeness` OK. `tsc`,
  `eslint` (file yang diubah) bersih; `next build --webpack` lulus (Google
  Fonts di-mock untuk build lokal, tidak di-commit). `scripts/lib/ts-alias.js`
  baru: hook resolusi `@/` untuk tes Node. **Belum dicoba di browser dan
  belum ada tes HTTP**: stack Supabase lokal (PostgREST/Auth) tidak ada.
- **Temuan lama, belum diperbaiki:** `test-residents-become-members` 25/27
  sudah gagal sebelum perubahan ini ("monthly desk at a coworking → not a
  member" basi sejak `20261224090000`; "hourly meeting room → not a member"
  perlu dicek).
- **System Reference versi 67** (`1797132650-58de`), atas permintaan owner
  ("Pr, update reference, merge"), lewat `edit_version` sebelum merge:
  masthead (revisi 13 Des; 55 migration, terakhir 30 Des); §2 (baris
  `site_members`, profil di `users`, `site_member_applications`,
  `site_payment_channels.accepts_proof`, baris baru `site_payment_claims` +
  baris RLS-nya); §16 (baris Tagihan dan Membership, baris baru
  `/account/site/[id]/booking`, paragraf `MEMBER_FEATURES`, aturan booking
  member dan klaim bayar); §20.7 (penolakan di panel member untuk site
  ber-`owner_id`, dan **koreksi: Co&Co Lokalima punya `owner_id`**, dicek di
  produksi — revisi lama menulis tidak); §21 *Payment channels* (bukti
  bayar); baris skema footer dan paragraf revisi 13 Des. §20.6 tidak dicek
  ulang.
- **Berikutnya:** owner menyalakan `paymentProof` bila siap (centang
  "Terima bukti bayar" di kanal); keputusan #1/#4/#5 untuk Cosystem Pay;
  formulir bukti bayar di `/tagihan/[token]` bila diinginkan.

### Sesi 12 Des 2026 (label tab meja membership) — PR #103

Permintaan owner: tombol "Membership" di Front office membuka meja dengan tiga
tab; labelnya diganti.

- Tab: "Member terdaftar" (tetap), "Daftar di meja" → **"Member baru"**,
  "Scan QR" → **"Daftar dengan QR"** (`front-office/MembershipDesk.tsx`).
  Teks petunjuk yang menyebut nama tab lama ikut diganti (pesan "Belum ada
  member aktif" dan hint field Member di `NewMembershipForm`).
- Di tab Member terdaftar, judul form bukan lagi "Membership baru" tetapi
  **"Paket untuk member terdaftar"**. `NewMembershipForm` dapat prop baru
  `heading` (bawaan tetap "Membership baru"), jadi halaman member dan langkah
  "Member baru" → paket di meja tidak berubah.
- Tanpa migration. `tsc` dan `eslint` bersih.
- System Reference tidak diubah; bila owner mau, bagian meja membership
  Front office di sana masih memakai nama tab lama.

### Sesi 12 Des 2026 (System Reference v66) — PR #102

Owner: "Oke, update reference", setelah PR #101 di-merge. System Reference
**versi 66** (`1797082360-dd0c`) lewat `edit_version`, mencakup PR #98–#101:

- Masthead: revisi 12 Desember 2026; migrations 53 file, terakhir 28 Des.
- §2:
  - baris `site_member_forms` (format pertanyaan dipakai juga oleh formulir
    tamu; tambah pertanyaan tidak perlu migration);
  - baris `site_guests` (`source`, `form_answers`);
  - baris baru *Guest form on `sites`* (token, open, title, intro, fields);
  - baris RLS `site_guests` (hak tambah/ubah, formulir publik).
- §21:
  - *The site menu*: baris Front office (counter Tamu, `GuestQrDesk`,
    Booking baru), Member, Guests, dan baris baru Registration form;
  - tabel front desk (diskon manual) dan *Prices, discounts* (`DiscountFields`);
  - *Signup forms*: halaman Registration form, tautan antrean, kartu bertab;
  - *Guest list*: tambah/ubah tamu, formulir QR, builder dengan Ubah, jawaban.
- Footer: baris skema `20261228090000_guest_form_settings` dan paragraf
  revisi 12 Desember. §20.6 tidak dicek ulang.

### Sesi 12 Des 2026 (formulir tamu bisa diubah) — PR #101

Owner: "Formulir tamu juga bisa diedit, perlu tombol ubah juga."

- **Migration `20261228090000_guest_form_settings.sql`** (hanya menambah
  kolom):
  - `sites.guest_form_title` (null = "Data tamu", ≤ 200);
  - `sites.guest_form_intro` (≤ 2000);
  - `sites.guest_form_fields` (jsonb array, format `site_member_forms.fields`);
  - `site_guests.form_answers` (jsonb array `{id,label,value}`).

  Status:
  - diuji di Postgres 16 polos (default dan constraint), karena Supabase
    lokal terblokir proxy;
  - **produksi: versi `20261212132726`** (lewat MCP `apply_migration`,
    sebelum merge). Sudah dicek: keempat kolom ada dengan default-nya, dan
    `site_guests` tetap tanpa grant untuk anon/authenticated.
- **Staf (Registration form):**
  - "Buat formulir" dan tombol baru **Ubah** membuka `GuestFormBuilder`
    (`tamu/GuestTable.tsx`), bentuknya sama dengan builder formulir member:
    judul, pengantar, status, daftar data standar, pertanyaan tambahan, dan
    pratinjau langsung (`GuestSignupCard preview`).
  - "Ganti tautan" pindah ke dalam builder; tombol Tutup/Buka di baris
    diganti Status di builder.
  - Editor pertanyaan dipisah dari builder member menjadi `QuestionsEditor`
    (+ `draftsToJson`, `toDraft`, `previewFields`) di `members/SignupForms.tsx`.
  - Aksi baru: `updateGuestForm` (`guest-form-actions.ts`, hak `EDIT`;
    membuat token bila belum ada).
- **Publik:**
  - `/daftar-tamu/<token>` dan tab Tamu di `/daftar/<token>` memakai judul,
    pengantar, dan pertanyaan tambahan (`ExtraFields`, komponen bersama dengan
    formulir member).
  - `submitGuestForm` memeriksa jawaban (`readAnswers`).
  - `upsertGuestFromForm` menyimpannya. Untuk email yang sudah ada, hanya
    pertanyaan yang belum punya jawaban yang diisi.
  - `signup-pair`: `guestTokenForMemberToken` → `guestFormForMemberToken`
    (token + pengaturan).
- **Daftar tamu:** jawaban pertanyaan tambahan tampil di bawah data tamu
  (`data-guest-answers`).
- **Tes:**
  - `test-guests` bagian 11 diubah: buat formulir lewat builder dengan satu
    pertanyaan, pratinjau, judul di halaman publik, jawaban tersimpan dan
    tampil, lalu tutup lewat Ubah → Status.
  - `tsc` dan `next build` bersih; `eslint` bersih di file yang diubah (satu
    error lama di `BuildListingPageClient.tsx`, tidak terkait).
  - e2e belum dijalankan.

### Sesi 12 Des 2026 (tombol formulir tamu = member) — PR #101

Owner: "Samakan tombol-tombol pengaturan untuk pendaftaran guest dengan
pendaftaran member." Tanpa migration.

- `GuestFormPanel` (`tamu/GuestTable.tsx`) sekarang memakai tata letak baris
  formulir member (`FormsPanel`):
  - header "Formulir tamu (n)" dengan **Buat formulir** (`pill.primarySm`);
  - baris "Data tamu" dengan status Dibuka/Ditutup (pil yang sama) dan
    jumlah tamu yang mengisi lewat formulir (`site_guests.source = 'form'`);
  - baris tautan: kotak tautan, lalu **Salin tautan · Buka · Kode QR ·
    Bagikan ke Telegram** (baru) — label dan gaya tombol sama dengan member.
- Formulir tamu tidak punya pertanyaan yang bisa diubah. Karena itu, di
  tempat tombol "Ubah" milik formulir member ada **Tutup/Buka formulir** dan
  **Ganti tautan**.
- Kode QR tidak lagi digambar di panel; "Kode QR" membuka poster
  (`/tamu/qr`), sama seperti formulir member. `smallBtn` di `GuestTable.tsx`
  disamakan (`disabled:pointer-events-none`).
- Tes: `test-guests` bagian 11 membaca tautan dari kotak input dan mengecek
  keempat tombol. `tsc`, `eslint`, dan `next build` bersih; e2e belum
  dijalankan (Supabase lokal terblokir proxy).

### Sesi 12 Des 2026 (menu Registration form) — PR #100

Owner: "Buat saja sidebar menu baru bernama registration form, di situ form
bisa diedit, dilihat, dicetak." Tanpa migration.

- **Halaman baru `/site/<slug>/formulir`** (`src/app/site/[id]/formulir/page.tsx`).
  - Menu sidebar "Registration form" (ikon `app_registration`), setelah
    Guests, di `SITE_PAGES`.
  - Butuh `site.members.view` atau `site.reservations`.
- **Formulir member:**
  - `FormsPanel`: buat/ubah dengan pratinjau langsung, Buka, Kode QR →
    poster A4 untuk dicetak, dan Bagikan ke Telegram;
  - `ApplicationsPanel`: pendaftaran masuk.
  - Bagian ini hanya untuk `site.members.view`; ubah butuh `site.members`.
  - Dulu ada di Member › Formulir. `/members?tab=formulir` sekarang dialihkan
    ke sini, dan pil "Formulir" di Member menjadi tautan ke halaman ini.
- **Formulir tamu:**
  - `GuestFormPanel`: buat, buka/tutup, ganti tautan, salin, **Lihat
    formulir** (baru, membuka halaman publik), dan Cetak poster QR.
  - Panel ini pindah dari halaman Guests. Di Guests kini tinggal baris
    status dengan tautan "Kelola di Registration form".
- **Tautan yang diarahkan ke halaman baru:**
  - pemberitahuan pendaftaran menunggu dan meja membership ("Scan QR");
  - tombol kembali di kedua poster QR;
  - petunjuk QR di form booking.
- **Tes:**
  - `test-guests`: menu, Lihat formulir, pengalihan `?tab=formulir`, baris
    di Guests, dan back office tanpa tombol buat formulir;
  - `test-site-isolation`: `/formulir` ditambahkan ke daftar halaman.
  - `tsc`, `eslint`, dan `next build` bersih; **e2e belum dijalankan**
    (Supabase lokal terblokir proxy).
- **System Reference tidak diubah.** Bagian yang terdampak: §21 (menu site,
  Member › Formulir, *Guest list*).

### Sesi 12 Des 2026 (formulir member + tamu bertab) — PR #100

Owner: "satukan form pendaftaran tamu dan member. Calon pendaftar bisa
memilih tab. Defaultnya sesuai dengan menu mana yang memanggil." Tanpa
migration.

- **Satu kartu, dua tab:** `SignupCard`
  (`components/member-forms/SignupForm.tsx`) punya prop `guest` dan
  `initialTab`.
  - Bila `guest` diisi, di bawah logo dan nama site muncul tab **Member** /
    **Tamu**; judulnya ikut tab ("Data tamu" untuk tab Tamu).
  - Kedua panel tetap terpasang (`hidden`), jadi isian tidak hilang saat
    pindah tab.
  - Panel Tamu memakai `GuestSignupBody`, dipisah dari `GuestSignupCard`
    (sekarang di `components/member-forms/GuestSignupCard.tsx`, pindah dari
    `app/daftar-tamu/[token]/`).
- **Tab awal mengikuti tautan yang dipakai** — tautan dan QR lama tetap
  berlaku:
  - `/daftar/<token>` (QR dari menu Member dan "Scan QR" di meja membership)
    → tab Member;
  - `/daftar-tamu/<token>` (QR dari menu Tamu dan Front office) → tab Tamu.
- **Kapan tab muncul:** hanya bila formulir pasangannya terbuka di site yang
  sama.
  - Dari tautan tamu: formulir member terbuka yang paling baru.
  - Dari tautan member: formulir tamu bila `guest_form_open`.
  - Dicari di `src/lib/coworking/signup-pair.ts`. Modul ini `server-only` dan
    sengaja bukan server action, supaya tidak menjadi endpoint publik yang
    memetakan token.
  - Bila pasangannya tidak ada atau ditutup, halaman tampil seperti sebelumnya.
- **Tes:** `test-guests` bagian 13 (baru) — tab di kedua tautan, tab awal,
  kirim data tamu lewat tab Tamu di tautan member, dan tanpa tab bila
  formulir tamu ditutup. `tsc`, `eslint`, dan `next build` bersih. **Tes
  end-to-end belum dijalankan** (Supabase lokal terblokir proxy, sama seperti
  PR #99).
- **System Reference tidak diubah.** Bagian yang terdampak: §21 (formulir
  pendaftaran member, *Guest list*).

### Sesi 12 Des 2026 (QR tamu, diskon, Booking baru) — PR #99

Owner: "buat tombol buka form pendaftaran tamu lewat qr"; "Buat field diskon
pada tiap transaksi. Kasih field kode voucher di sebelah tapi tidak perlu
diisi"; "Di front office tombol 'booking baru' dibuat membuka seperti tombol
lain". Branch `claude/kind-johnson-ryj4nb`, tanpa migration.

- **Front office › Tamu:** tombol **"Buka formulir tamu lewat QR"**
  (`front-office/GuestQrDesk.tsx`) menggantikan tautan "Kode QR tamu".
  - Bila formulir belum dibuat atau sedang ditutup, tombol ini memanggil
    `setGuestForm(siteId, "open")`, sama seperti di halaman Guests.
  - Panelnya terbuka di meja: kode QR dan tautannya, langkah untuk tamu,
    "Buka formulir di tab baru" (diisi di layar meja), "Cetak poster QR", dan
    "Sembunyikan QR".
  - Token dan status dibaca di `front-office/page.tsx` lewat service role.
- **Diskon di tiap transaksi** (`components/forms/DiscountFields.tsx`, dipakai
  booking, penjualan lepas, dan membership):
  - tidak lagi tersembunyi di balik "+ Voucher / diskon";
  - **Diskon** (Rp/%) dan **Kode voucher** berdampingan, keduanya opsional;
  - "Alasan diskon" muncul dan wajib begitu diskon diisi.
  - Aturan izin **tidak berubah**: diskon manual tetap hanya `site.billing`
    (finance, superstaff, owner). Bagi front office, field-nya tampil tapi
    nonaktif ("Hanya finance / superstaff"), dan server tetap menolaknya.
- **"Booking baru" di Front office:** `NewBookingForm` dapat prop `embedded`.
  - Tombolnya `pill.primarySm`, seperti "Jual paket membership" dan
    "Penjualan baru".
  - Form-nya terbuka di kotak krem di dalam counter, tanpa kartu dan judul
    kedua; Simpan/Batal pakai gaya pill.
  - Kalender tidak berubah.
- **Tes:**
  - `test-pricing` disesuaikan: tanpa klik "+ Voucher"; front office melihat
    field diskon nonaktif; alasan wajib dicek lewat atribut `required`.
  - `test-front-office-booking` memakai `[data-booking-form]`.
  - `test-guests` bagian 12 (baru): tombol QR di Front office membuka lagi
    formulir yang ditutup, dan "Booking baru" terbuka di counter.
  - `tsc`, `eslint`, dan `next build` bersih.
  - **Tes end-to-end belum dijalankan**: `npx supabase start` gagal karena
    image dari `pkg-containers.githubusercontent.com` (ghcr) dan
    `d2glxqk2uabbnd.cloudfront.net` (ECR) diblokir proxy session ini.
- **System Reference tidak diubah.** Bagian yang terdampak: §21 (Front
  office, *Guest list*) dan §2/§21 soal diskon (field selalu tampil).

### Sesi 11 Des 2026 (tambah tamu, edit tamu, formulir tamu lewat QR) — PR #98

Owner: "Buat tautan tambah tamu dari front office, buat tombol tambah dan
edit tamu di halaman guest, buat juga supaya tamu bisa mengisi lewat form
yang discan lewat QR."

- Migration `20261227090000_site_guest_form.sql` — di produksi sebagai versi
  `20261211081115`:
  - `sites.guest_form_token` (unik, 20–64 karakter URL-safe, null sampai
    dibuat);
  - `sites.guest_form_open` (default false);
  - `site_guests.source` (`desk`/`form`), plus indeks parsial untuk
    rate limit.

  `sites` dan `site_guests` RLS aktif tanpa policy, jadi token hanya
  terbaca lewat service role.
- **Halaman Guests (`/site/<slug>/tamu`):**
  - tombol "Tambah tamu" (`createGuest`); email yang sudah ada ditolak
    dengan pesan;
  - `?tambah=1` membuka formnya langsung;
  - panel "Formulir tamu lewat QR" (`#qr`): buat, salin, cetak poster,
    tutup/buka, dan ganti tautan;
  - tanda "Diisi sendiri lewat QR" pada tamu yang mengisi sendiri.
- **Hak:** tambah, ubah, dan kelola formulir butuh `site.reservations` atau
  `site.members`. Back office dan finance kini hanya bisa melihat;
  `updateGuest` sebelumnya cukup dengan `.view`.
- **Formulir publik `/daftar-tamu/<token>`:**
  - tanpa login, noindex, dengan branding site lewat
    `/api/daftar-tamu/<token>/brand`;
  - wajib nama lengkap dan email;
  - email yang sudah ada hanya melengkapi field yang kosong, dan jawabannya
    sama di kedua kasus;
  - honeypot `website`;
  - batas 60 tamu baru lewat formulir per site per jam;
  - token tak dikenal → 404; formulir yang ditutup menampilkan pemberitahuan.
- **Poster A4 `/site/<slug>/tamu/qr`:** dibuat dari poster formulir member,
  dengan unduhan PNG.
- **Front office:** counter baru "Tamu" dengan tautan Tambah tamu, Kode QR
  tamu, dan Daftar tamu.
- **Form booking:** tautan ke QR dan tombol "Muat ulang daftar tamu", supaya
  tamu yang baru mengisi lewat QR langsung bisa dipilih.
- **Tes:**
  - `scripts/test-guests.js` 38/38, termasuk bagian 9–11 yang baru;
  - `test-front-office-membership-desk` 53/53;
  - `test-bundles` 53/53.
- **System Reference belum diubah.** Bagian yang terdampak: §2 (`sites`,
  `site_guests.source`) dan §21 (*Guest list*, Front office).

### Sesi 11 Des 2026 (System Reference v65) — PR #97

Owner: "Update reference", setelah PR #96 di-merge ("Merge"; merge commit
`7314c14`). System Reference **versi 65** (`1796973669-b353`) lewat
`edit_version`, mencakup PR #95 dan #96:

- Masthead: revisi 11 Desember 2026; migrations 51 file, terakhir 26 Des.
- §2: `unit_reservations.guest_id`; `site_members` (penyewa kontrak di semua
  site); periode `daily`/`weekly` di `membership_plans` dan
  `membership_periods`; label "Jabatan / Skill" untuk `users.profession`;
  baris *Residents and contracts* (migration `20261224090000`); baris baru
  *Day Pass and the quota window* dan `site_guests`; baris RLS `site_guests`.
- §21: paragraf tamu di *Booking at the front desk* dan baris tabelnya;
  *Contracts and residents* (Tautkan akun mendaftarkan member, semua site);
  *Ending soon* mingguan/harian; menu Front office dan baris baru Guests;
  Flex per bulan keanggotaan; subbagian baru *The membership desk*, *Day Pass,
  weekly plans and the hot desk*, dan *Guest list*.

Catatan ini menyusul di **PR #97** karena permintaannya datang sesudah
PR #96 di-merge.

### Sesi 11 Des 2026 (Jabatan / Skill) — PR #96

Lanjutan di PR yang sama (belum di-merge). Owner: field "profesi" di data
member jadi **"Jabatan / Skill"**, dan field ini juga ada di data tamu.

- Label saja untuk member — kolomnya tetap `users.profession`: form tambah
  dan ubah member, formulir pendaftaran publik (`SignupForm`), daftar
  pendaftar dan teks "Selalu ada di formulir" (`SignupForms`), profil
  /account (`profile.profession`: "Jabatan / Skill" / "Job title / Skill").
- **Migration `20261226090000_site_guests_profession.sql`** — lokal dan
  **produksi** (versi `20261211070108`): `site_guests.profession` (opsional,
  ≤ 200). Form tamu (booking dan halaman Guests) punya field "Jabatan /
  Skill"; daftar tamu menampilkannya bersama perusahaan dan bisa dicari;
  "Jadikan member" menyalinnya ke profil akun bila masih kosong.
- **Tes**: `test-guests` 22/0 (field baru di form, daftar, dan akun hasil
  Jadikan member); `tsc` dan `next build` bersih. `test-account-profile`
  gagal di dua cek lama yang tak terkait (redirect login dan ganti password,
  berubah sejak panel login PR #86).

### Sesi 11 Des 2026 (daftar tamu) — PR #96

Lanjutan di PR yang sama (belum di-merge). Owner: tamu yang bukan member
(mis. booking ruang rapat) perlu guest list — "Nama lengkap, nama panggilan,
perusahaan, telepon, email, sosmed. Yang wajib hanya email dan Nama lengkap".

- **Migration `20261225090000_site_guests.sql`** — lokal dan **produksi**
  (versi `20261211063135`): tabel `site_guests` (per site; nama lengkap dan
  email wajib, email huruf kecil dan unik per site; nickname, company, phone,
  social_media, notes opsional; `site_member_id` bila sudah jadi member).
  Service-role only (RLS on, grant anon/authenticated dicabut — dicek di
  produksi). `unit_reservations.guest_id` (ON DELETE SET NULL). Tidak ada
  backfill: produksi tidak punya booking per jam/hari tanpa akun.
- **Booking (Front office dan Kalender)**: bila pemesan bukan member dan unit
  tidak khusus member, form meminta **tamu** — pilih dari daftar tamu, atau
  isi tamu baru (`src/components/forms/GuestFields.tsx`). Field ketik
  "Nama pemesan"/"Kontak" diganti. Server (`src/lib/coworking/guests.ts`,
  `resolveBookingGuest`): email yang sama = tamu yang sama (field kosong
  diisi, yang ada tidak ditimpa), dibuat terakhir supaya booking yang ditolak
  tidak menambah tamu. `tenant_name`/`tenant_contact` tetap ditulis
  ("Nama · Perusahaan", "telepon · email") agar halaman lama tetap jalan.
  Paket (bundle) juga.
- **Halaman Guests** `/site/[id]/tamu` (menu setelah Member; perlu
  `site.members.view` atau `site.reservations`): kunjungan, total, terakhir
  datang, cari, ubah, dan **Jadikan member** (`site.members`): akun dicari/
  dibuat dari email, jadi member aktif (perusahaan ikut), booking tamu itu
  pindah ke akunnya, nickname/sosmed mengisi profil yang masih kosong.
  `src/lib/actions/guest-actions.ts`.
- **Tes**: `scripts/test-guests.js` baru 21/0 (termasuk kontrak coworking →
  member dari migration sebelumnya). `test-bundles` 53/0 dan
  `test-front-office-booking` (31 cek lulus, berhenti di tempat lama "Lounge
  bersama") diubah ke field tamu. `test-front-office-membership-desk` 53/0,
  `test-walk-in-sales` 29/0, `test-folio` 42/0. `test-site-isolation`:
  daftar halaman ditambah `/tamu` dan `/kontrak`, tapi tes ini sudah basi
  sebelumnya (berhenti di "action retireUnit not in manifest").
- System Reference: tabel baru `site_guests` dan halaman Guests belum ada di
  sana — disebut di chat, artifact tidak diubah.

### Sesi 11 Des 2026 (penyewa jadi member di semua site) — PR #96

Lanjutan di PR yang sama (belum di-merge). Owner: "Kalau membership saja
tidak bayar, jadi yang dia bayar adalah paketnya atau sewa ruangan. … yang
sudah punya ruangan seperti sewa tapi belum jadi member bisa kita daftarkan
dan tautkan ke paket sewa ruangan tadi." Istilah: **member** = pendaftaran
gratis (`site_members`); **paket membership** = yang dibayar (`memberships`).

- **Migration `20261224090000_tenants_become_members_everywhere.sql`** — lokal
  dan **produksi** (versi `20261211060956`): `reservation_makes_member` tidak
  lagi membatasi ke site hunian. Kontrak bulanan/lease ber-akun (pending atau
  confirmed) di site apa pun → penyewa jadi member aktif, termasuk lewat
  "Tautkan akun" di Kontrak. Booking per jam/hari (meeting room, hot desk
  sehari) tetap tidak membuat member. Backfill produksi: 0 baris (dua kontrak
  lease berjalan, RO6 dan RO10, belum punya akun — mereka jadi member begitu
  staf menekan "Tautkan akun").
- **Aplikasi**: tombol Front office "Jual membership" → **"Jual paket
  membership"** (juga "… lain"); catatan form Tautkan akun kini "otomatis jadi
  member site ini (gratis)"; `linkContractAccount` ikut me-revalidate halaman
  Member.
- **Tes**: cek SQL lokal (kontrak coworking tanpa akun → ditautkan → member
  aktif "Otomatis dari kontrak …"; hourly tidak); `test-front-office-membership-desk`
  53/0; `tsc` dan `next build` bersih.
- Belum diputuskan owner: kontrak sewa ruangan **tidak** memberi hot desk
  (hot desk hanya dari paket). Usulan **guest list** untuk tamu non-member
  (pemesan meeting room) masih dibahas — lihat jawaban di chat sesi ini.
- System Reference: §-bagian penyewa jadi member (fase 2 panel member) kini
  berlaku untuk semua jenis site — disebut di chat, artifact tidak diubah.

### Sesi 11 Des 2026 (hot desk setiap hari) — PR #96

Lanjutan di PR yang sama (belum di-merge). Owner: "Coworking Bulanan memang
menggunakan hotdesk … dia boleh pakai hotdesk. Semua membership yang di atas
otomatis pakai hotdesk karena tidak ada sewa ruangan." Paket private desk
menyusul setelah private desk tersedia.

- **Migration `20261223090000_hot_desk_every_day.sql`** — lokal dan
  **produksi** (versi `20261211054952`): `membership_day_pass_entitlement`
  kini juga untuk bulanan/tahunan — `hot_desk_included` dan Day pass/bulan 0
  → `day_passes_per_month` = 31 (setiap hari bulan keanggotaan); angka yang
  diisi tetap jadi batas (paket Virtual Office: 1/2/5, catatannya "daily pass
  1×/bulan", "Flex 2/5"). Harian/mingguan tetap = jumlah hari. Backfill: 13
  membership berjalan (semuanya dummy: Dedicated Member, Hot Desk Flex) → 31.
- **Aplikasi**: centang jadi "Hot desk termasuk (setiap hari berlaku)";
  petunjuk Day pass/bulan: kosongkan untuk setiap hari, angka = batas; kartu
  paket di Prices "hot desk tiap hari berlaku" bila tanpa angka; meja Front
  office menawarkan booking hot desk hari ini untuk setiap paket yang memberi
  hot desk (setiap hari atau berjatah), Day Pass tetap semua harinya.
- **Tes**: `test-front-office-membership-desk` 53/0 (baru: Coworking Bulanan →
  31, hot desk hari ini Rp0; hot desk + angka 1 tetap 1).
  `test-memberships-and-events` 47/0, `test-membership-ledger` 38/0,
  `test-folio` 42/0, `test-pricing` 34 cek lulus (berhenti di tempat lama).
- Temuan "Coworking Bulanan memberi 0 hari" di sesi sebelumnya **selesai**
  dengan ini.
- Owner: paket "Day Pass 10" diganti nama jadi **"Flex 10 days"** (produksi,
  data saja; isi tetap Rp700.000, 10 hari per bulan keanggotaan).

### Sesi 11 Des 2026 (Mingguan dan Day Pass 10) — PR #96

Lanjutan di branch dan PR yang sama. Owner: Day Pass Rp100.000; "hapus saja
paket yang hotdesk"; paket Mingguan Rp400.000; "Day Pass 10" bukan dummy
lagi, Rp700.000, 10 hari dalam satu bulan sebelum expired. **Merge ditunda
owner** ("nanti dulu") — kode belum di produksi; database sudah.

- **Migration `20261222090000_weekly_plans_quota_by_membership_month.sql`** —
  lokal dan **produksi** (versi `20261211054140`):
  - periode `weekly` (CHECK di plans dan memberships);
    `generate_membership_periods` melangkah 7 hari (pakai `interval * n`;
    term yang berakhir di tengah minggu diprorata per hari);
  - `membership_day_pass_entitlement` juga untuk `weekly` (+ hot desk → jatah
    = jumlah hari);
  - **kuota per bulan keanggotaan**: fungsi baru `membership_quota_window
    (membership, hari)` — bulan keanggotaan yang memuat hari itu (anchor
    `starts_on`, seperti periode tagihan), atau seluruh masa berlaku untuk
    harian/mingguan. `membership_pass_guard` dan `membership_usage` memakai
    jendela itu (tanda tangan `membership_usage` sama; `p_month` kini berarti
    "hari mana pun"). Sebelumnya per bulan kalender: Day Pass 10 yang dibeli
    tanggal 20 bisa memakai 10 hari di bulan itu dan 10 lagi di bulan
    berikutnya;
  - grant: `membership_quota_window` dan `membership_day_pass_entitlement`
    hanya `service_role` (yang terakhir terlewat di `20261221090000`).
- **Aplikasi**: "Mingguan" / "/minggu" (`MEMBERSHIP_PERIODS`), `termEnd
  ('weekly')` = mulai + 6 hari, `membershipEndsSoon` mingguan = 2 hari;
  meja Front office: paket mingguan + hot desk membooking hot desk **hari
  ini** saja (hari lain saat member datang), Day Pass membooking semua
  harinya; kartu paket di Prices menulis "hot desk tiap hari berlaku" untuk
  harian/mingguan; kolom "Kuota bulan ini" di halaman member jadi "Kuota
  periode ini".
- **Data produksi** (Co&Co Lokalima):
  - Day Pass → Rp100.000 (catatan dirapikan);
  - "Hot Desk Flex · dummy" → `retired` (paket tidak pernah dihapus; 8
    membership dummy merujuknya, 6 masih berjalan);
  - "Day Pass 10 · dummy" → **Day Pass 10**, Rp700.000, 10 day pass/bulan,
    hot desk tidak dicentang (jatah lewat kuota), catatan baru. 6 membership
    dummy lama menyimpan salinan paketnya sendiri dan tidak berubah;
  - paket baru **Mingguan**, weekly, Rp400.000, hot desk termasuk.
- **Temuan untuk owner (diselesaikan di sesi "hot desk setiap hari"):** "Coworking Bulanan" (Rp1.000.000,
  "akses hot desk setiap hari") memberi 0 hari hot desk gratis — centang
  "Hot desk termasuk" di paket bulanan tidak memengaruhi harga booking, dan
  paket Virtual Office memakai centang yang sama untuk "hot-seat area
  publik". Usul: isi "Day pass / bulan" = 31 pada Coworking Bulanan, atau
  putuskan arti centang itu untuk paket bulanan.
- **Tes**: `test-front-office-membership-desk` 49/0 (baru: mingguan — /minggu,
  selesai +6, 1 periode Rp400.000, jatah 7, hot desk hari ini Rp0; Day Pass
  10 — 6 hari Maret + 4 hari April dalam satu bulan keanggotaan, hari ke-11
  ditolak walau bulan kalender baru, `membership_usage` 10/10).
  `test-memberships-and-events` 47/0, `test-membership-ledger` 38/0,
  `test-folio` 42/0, `test-bundles` 53/0, `test-walk-in-sales` 29/0,
  `test-pricing` 34 cek lulus termasuk kuota Flex (berhenti di tempat lama).

### Sesi 11 Des 2026 (Day Pass) — PR #96

Branch `claude/charming-cori-2d66vl`, dibuat ulang dari `main` setelah
PR #95. Owner: "selesaikan masalah day pass, karena sangat mungkin banyak
yang mengambil paket ini." Masalahnya: periode membership hanya
bulanan/tahunan, dan membership 1 hari di paket bulanan diprorata
`generate_membership_periods` jadi 1/30 harga (Rp50.000 → Rp1.667 di buku
besar).

- **Migration `20261221090000_daily_membership_day_pass.sql`** — lokal sudah
  (`npx supabase migration up --local`) dan **produksi** (`apply_migration`,
  versi tercatat `20261211051005`; diverifikasi: CHECK baru dan trigger
  ada):
  - `daily` di `membership_plans_period_check` dan `memberships_period_check`;
  - `generate_membership_periods`: langkah per hari untuk `daily` — satu
    periode per hari, harga penuh, tidak pernah diprorata; bulanan/tahunan
    tidak berubah;
  - trigger `memberships_day_pass_entitlement` (fungsi
    `membership_day_pass_entitlement`): membership `daily` dengan
    `hot_desk_included` mendapat `day_passes_per_month` = jumlah hari
    berlakunya, saat insert dan saat periode/tanggal/hot desk berubah. Kuota
    yang ada (`membership_pass_guard`) yang menegakkannya, dan booking harus
    di dalam masa berlaku, jadi N hari tidak bisa memakai lebih dari N.
- **Aplikasi**: `MEMBERSHIP_PERIODS`, `isMembershipPeriod`, `membershipPer`
  (taxonomy) — pilihan "Harian (Day Pass)" di form paket, label "/hari" di
  Prices, form membership, dan form team; validasi `createPlan`/`updatePlan`
  menerima `daily`; `termEnd('daily')` = hari mulai (tanggal selesai
  otomatis sama dengan mulai; bisa diubah untuk Day Pass beberapa hari);
  `membershipEndsSoon` tidak menandai Day Pass. Petunjuk kolom "Day pass /
  bulan" menyebut jatah otomatis untuk paket harian.
- **Meja Front office**: setelah Day Pass (paket harian + hot desk) tersimpan,
  kotak "Day Pass: hot desk hari ini" dengan satu tombol booking
  (`createSiteReservation` dengan membership; pilihan meja bila hot desk
  lebih dari satu). Booking memakai jatah Day Pass → Rp0. Tombol "Lanjut:
  booking" jadi "Booking ruangan lain".
- Day Pass (harga termurah) kini jadi paket terpilih pertama di form.
- **Tes**: `test-front-office-membership-desk` 39/0 (baru: Day Pass 1 hari —
  `/hari`, selesai = mulai, 1 periode Rp50.000, `unearned_revenue`
  Rp50.000, hot desk Rp0 dengan `pass_units` 1; Day Pass 3 hari — 3 periode,
  jatah 3, booking 3 hari Rp0, jatah tidak bisa melebihi hari).
  `test-membership-ledger` 38/0, `test-memberships-and-events` 47/0,
  `test-folio` 42/0; `test-pricing` sama dengan sebelumnya (berhenti di
  Payment Methods, cacat lama). `test-member-groups` berhenti sebelum cek
  pertama di tombol "Tambah team" — tidak ditelusuri; bagian Team tidak
  diubah kecuali label harga paket.
- **Paket dibuat di produksi** atas permintaan owner ("buatkan paket
  tersebut, nanti saya tinggal update"): **Day Pass** di Co&Co Lokalima
  (`1e24279d-…`), harian, Rp75.000 (disamakan dengan hot desk harian),
  hot desk termasuk, aktif. Owner akan menyesuaikan harga/isi di Prices.
  Jangan tertukar dengan paket dummy lama "Day Pass 10 · dummy" (bulanan,
  Flex 10 hari).
- System Reference **tidak diubah**. Bila owner meminta: tabel membership
  (§ skema, kolom `period`), ledger membership (periode harian), dan front
  office (Day Pass + booking hot desk).

### Sesi 11 Des 2026 (meja membership) — PR #95

Branch `claude/charming-cori-2d66vl`, dari `main` setelah PR #94. Tanpa
migration. Owner: walk-in yang belum punya membership — petugas klik "Jual
membership" tapi tidak ada form untuk member baru; harus bisa diisi petugas
lengkap, atau calon member scan QR lalu petugas melanjutkan.

Rancangan prosedur walk-in (dibahas di chat, belum jadi dokumen): jalur A
ruang rapat tanpa membership (booking tamu), jalur B daftar + beli paket,
jalur C daftar + membership + kontrak sewa. Sesi ini mengerjakan jalur B.

- **`MembershipDesk`** (`src/app/site/[id]/front-office/MembershipDesk.tsx`)
  menggantikan blok Membership di Front office. Tertutup sampai tombol
  "Jual membership" ditekan (kalau terbuka sejak awal, Front office punya dua
  kolom member dan dua tombol voucher — tes lama bentrok). Tiga langkah: Member →
  Paket → Pembayaran. Langkah Member punya tiga tab:
  - *Member terdaftar* — `NewMembershipForm` dengan pilihan member;
  - *Daftar di meja* — `AddMemberForm` lengkap, setelah disimpan langsung ke
    paket untuk member itu;
  - *Scan QR* — kode QR formulir pendaftaran yang terbuka (SVG, dibuat di
    server), daftar pendaftaran menunggu yang diperbarui tiap 5 detik
    (`listPendingApplications`, baru di `member-form-actions.ts`), tombol
    "Terima & lanjut" (`approveApplication`) lalu ke paket. Tanpa formulir
    terbuka: tautan ke Member → Formulir.
- **Pembayaran di tempat**: setelah membership tersimpan, staf ber-izin
  `site.billing` memilih kanal dan "Tandai lunas" (`setMembershipPayment`,
  jalur posting yang sama); tanpa izin itu tetap belum lunas untuk keuangan;
  membership ke folio dibayar lewat folio. Lalu tautan "Lanjut: booking hot
  desk / ruangan" ke counter Sewa ruangan.
- **Tanggal otomatis**: di meja, Mulai = hari ini (WIB) dan Selesai = satu
  periode paket, ikut berubah saat paket/mulai diganti sampai diketik
  manual. Status awal *Aktif* di meja (di halaman member tetap *Menunggu*).
  `nextTerm` pindah ke `src/lib/coworking/membership-term.ts` (tanpa
  `server-only`, + `termEnd`); `membership-rows.ts` mengekspor ulang.
- `AddMemberForm` dan `NewMembershipForm` mendapat mode tertanam
  (`onCreated`, `onCancel`, `defaultOpen`, `today`, `memberName`,
  `defaultStatus`); pemakaian lama tidak berubah.
- `src/lib/server/public-origin.ts`: alamat publik untuk QR, dipakai juga
  oleh halaman poster QR.
- **Tes baru** `scripts/test-front-office-membership-desk.js` — 27/0 (tiga
  jalur, tanggal, lunas oleh superstaff, front_office tanpa "Tandai lunas",
  formulir publik diisi dari iPhone dan muncul tanpa reload, ponsel tanpa
  overflow, tab QR tanpa formulir). Tes lama: `test-folio` 42/0,
  `test-bundles` 53/0, `test-walk-in-sales` 29/0; `test-pricing` berhenti di
  bagian Payment Methods karena dialog diterima dua kali (`p.once("dialog")`
  di atas handler `p.on` dari `open`) — cacat lama di tes, bukan dari PR ini.
  Tiga tes lama lain gagal di bagian yang tidak disentuh PR ini, semuanya
  tes yang basi: `test-front-office-booking` (semua cek Front office lulus;
  macet di checkbox "Lounge bersama" halaman Facilities sejak Facility
  Types), `test-members-ui` (tombol "Tambah paket" kini di dalam tab Prices),
  `test-member-forms-and-statements` (butuh `TELEGRAM_BOT_TOKEN`; cek poster
  QR — yang memakai `publicOrigin` baru — lulus). Perlu diperbaiki di PR
  terpisah.
- **Yang masih kurang di sistem** (dilaporkan ke owner, belum dikerjakan):
  1. Day Pass: periode membership hanya bulanan/tahunan; membership 1 hari
     yang dijual sebagai paket bulanan tercatat 1/30 harganya
     (`generate_membership_periods` memprorata). Perlu periode `daily`
     (migration).
  2. Daftar di meja tidak mencatat persetujuan Peraturan.
  3. Daftar di meja wajib email; belum bisa hanya nomor telepon.
  4. Formulir QR mewajibkan username, password, nama panggilan, tahun lahir —
     berat untuk walk-in harian.
  5. Membership sekaligus booking hot desk masih dua langkah terpisah.
- System Reference **tidak diubah**. Bila owner meminta: bagian front office
  (counter Membership) dan formulir pendaftaran perlu menyebut meja
  membership tiga jalur dan pembayaran di tempat.

### Sesi 10 Des 2026 (About di kiri footer) — PR #94

Branch `claude/inspiring-cannon-i674to`, dibuat ulang dari `main` setelah
PR #93. Owner: tautan About us di paling kiri footer.

- `Footer.tsx`: `/about` ("Tentang Kami") pindah ke urutan pertama.
- `DESIGN.md` §7 dan artifact Design System (`1796876597-09e6`) diperbarui.
- **System Reference tidak diubah** (owner tidak memintanya untuk perubahan
  ini). §1 *Two front doors* versi 64 masih menulis tautannya "before
  Contact" — perlu dikoreksi jadi "first in the row" bila owner meminta.

### Sesi 10 Des 2026 (About us) — PR #93

Branch `claude/inspiring-cannon-i674to`, dari `main` setelah PR #92. Owner:
"Rancang halaman about us. Draft dulu." Isi: Cosystem dibangun dari
pengalaman mengelola coworking, creative hub, kos, dan residential living
sejak 2014; visi dan tiga kartu di bawahnya memakai wording owner.

- `src/app/about/page.tsx` (draft kedua, dibuat ulang atas permintaan
  owner): header + empat foto jenis ruang (memakai ulang foto
  `/images/home`); cerita "Dari dua sisi pintu yang sama" dengan kartu
  "2014"; panel visi gelap; bagian "Mulai dari sisi Anda" dengan dua pintu —
  operator → `/for-operators`, member → `/account` — lalu kartu alamat dan
  email.
- Visi (wording owner): "Membangun satu platform dan ekosistem bagi
  pengelola ruang, dan bagi member yang mencari tempat bekerja dan tinggal
  yang fleksibel." Kartu: Untuk pengelola ruang, Untuk member, Satu
  ekosistem.
- Teks ID/EN di `strings.ts`, kunci `about.*`.
- Owner menyetujui draft final: `robots: noindex` dihapus, tautan
  "Tentang Kami" / "About Us" (`footer.about`) masuk footer sebelum Kontak —
  hanya di footer, tidak di navbar. `DESIGN.md` §7 diperbarui;
  `scripts/test-homepage-links.js` ikut memeriksa `/about` (lulus; lokal
  `/listings` 500 karena tanpa Supabase, bukan karena perubahan ini).
- Tambahan "berawal dari Bandung" + paragraf penggerak coworking dibatalkan
  owner (di-revert). Gantinya: kartu alamat **Jl. Dipati Ukur No. 5,
  Bandung** dan email **team@cosystem.co** (mailto) di bawah dua pintu,
  menggantikan baris "Kontak Kami". Owner menyebut ini **draft final**.
- Paragraf cerita kedua adalah rumusan Claude — perlu dikonfirmasi owner.
- Atas permintaan owner: System Reference **versi 64** (`1796875773-65d4`) —
  §1 *Two front doors* mendapat paragraf `/about` (isi, tautan footer, dua
  pintu, alamat, email), tanggal revisi 10 Des 2026. Artifact Design System
  (`1796875787-0b59`): README bagian Footer menyebut "Tentang Kami".

### Sesi 10 Des 2026 (System Reference v63) — PR #92

Branch `claude/inspiring-feynman-40uyvk`, dari `main` setelah PR #91. Owner:
"update system reference dengan semua update terakhir". Tanpa kode dan
migration.

System Reference **versi 63** (`1796870593-9a70`), mencakup PR #76–#91:
- §1 *Two front doors*: homepage satu hero layar penuh + navbar transparan +
  dua tombol masuk (#86, #89); space models `/for-operators` (#88); navbar
  Product/Solutions, Pricing dan Marketplace (alpha) di Product (#90); footer
  tanpa logo dan tagline (#89, #91).
- §3 baru *Signing in at the door*: panel login `/account` dan `/site` lewat
  rewrite ke `/auth/panel` (#86).
- §2 baris amenities: kolom `description`/`capacity` (migration
  `20261220090000`, #79) dan istilah Shared Facilities / Facility Types.
- §21: nama menu baru (#77) — Contracts, Units & Facilities, Photos &
  Floorplans, Payment Methods — di semua teks; baris Units & Facilities
  ditulis ulang (#76, #78, #80, #81, #83, #84); ukuran gambar yang diharapkan,
  crop bulat dan lightbox (#76); peraturan di kaki formulir pendaftaran (#85),
  info login setelah kirim dan item baru *The site is told* (#86).
- §19.24 baru: `sr-only` di wadah scroll yang tidak `relative` melebarkan
  halaman di iOS (#82); lede jadi "Twenty-four entries".
- Masthead (45 migration, terakhir 20 Des) dan baris skema footer
  (`20261220090000_site_amenity_details`); catatan revisi baru di footer.
- Dicek: halaman dirender di Chromium tanpa error. §20 tidak diubah.

### Sesi 10 Des 2026 (footer tanpa tagline) — PR #91

Branch `claude/inspiring-feynman-40uyvk`, dari `main` setelah PR #90. Owner:
hapus "An ecosystem for spaces and communities." dari footer. **Tanpa
migration.**

- `Footer.tsx`: tagline (`footer.tagline`, teksnya "An ecosystem of spaces
  and communities") dihapus di semua halaman; footer tinggal tautan dan hak
  cipta. Kunci `footer.tagline` dihapus dari `strings.ts`.
- Judul tab homepage ("Cosystem — An ecosystem for spaces and
  communities") dan judul hero tidak diubah.
- `DESIGN.md` §7 diperbarui. Artifact Cosystem Design System juga (baris
  footer di README-nya, versi `1796868343-1c7c`).

### Sesi 10 Des 2026 (navbar) — PR #90

Branch `claude/inspiring-feynman-40uyvk`, dimulai ulang dari `main` setelah
PR #89 di-merge. Owner: hapus Listings dari navbar, pindahkan Pricing ke
Product, tambahkan Marketplace (alpha) ke Product. **Tanpa migration.**

- `src/components/layout/nav-items.ts`: bar tinggal Product dan Solutions.
  Product berisi For Operators, Features, Platform, Pricing (→ `/contact`,
  blurb baru `nav.p.pricingBlurb`), Marketplace (→ `/listings`, blurb baru
  `nav.p.marketplaceBlurb`, `alpha: true`). Kunci `nav.listings` dihapus.
- `NavLink` dapat `alpha?`; `NavDropdown` dan `NavMobileMenu` menampilkan
  chip "alpha" yang sama dengan footer. Footer tidak berubah (Marketplace
  tetap ada di sana).
- `DESIGN.md` §7 diperbarui.
- Setelah PR #90 di-merge (dicatat lewat PR #91): artifact Cosystem Design System diperbarui
  (`project/README.md` bagian Logo dan Navigasi publik, `lastChange` di
  indeks), versi `1796867773-aee7`. Lalu dirapikan (versi
  `1796868343-1c7c`): grup Photos tidak lagi memuat `model-coworking.jpg`,
  `model-serviced-office.jpg`, `model-hostel-coliving.jpg` (sudah dihapus
  dari repo di PR #89; hanya catatannya di indeks yang dikeluarkan, upload-nya
  masih ada di asset store artifact), dan paragraf pembuka README menyebut
  jenis ruang yang sekarang (coworking, creative hub, co-living, hunian
  terkelola).
- Dicek: `tsc` dan eslint bersih; dropdown desktop dan menu ponsel dilihat
  lewat screenshot; `scripts/test-homepage-links.js` lulus kecuali
  `/listings` 500 karena container tanpa env Supabase.

### Sesi 10 Des 2026 (homepage satu hero) — PR #89

Branch `claude/inspiring-feynman-40uyvk`, dimulai ulang dari `main` setelah
PR #88 di-merge. Owner: homepage dibuat lebih simpel. **Tanpa migration.**

- `src/app/page.tsx`: hanya satu hero — foto `hero-coworking.jpg` memenuhi
  layar pertama (`h-[100svh]`, min 560px) di desktop dan ponsel, judul "An
  ecosystem for spaces and communities." dan dua tombol (Masuk Member →
  `/account`, Masuk Operator Site → `/site`). Subjudul, daftar ruang,
  Community, dan For operators dihapus. Footer baru terlihat setelah scroll.
- `Navbar` dapat prop `transparent` (hanya homepage): `absolute`, tanpa
  latar, `data-tone="hero"`, logo varian `light`. Teks menu, pemicu
  dropdown, tombol menu ponsel, dan nama akun memakai kelas
  `group-data-[tone=hero]/nav:` supaya putih. Halaman lain tidak berubah.
- `Footer`: logo dihapus (di semua halaman).
- 24 kunci string `eco.*` yang tak terpakai lagi dihapus.
- `DESIGN.md` §5 dan §7 diperbarui. Artifact Cosystem Design System
  menyusul setelah PR #90 (lihat "Sesi 10 Des 2026 (navbar)").
- `scripts/test-homepage-links.js`: cek tombol jelajahi nonaktif diganti
  cek satu section hero, tinggi hero = layar, navbar transparan. Lulus
  kecuali `/listings` 500 karena container tanpa env Supabase.
- Lima foto yang tidak dipakai halaman mana pun dihapus (±627 KB):
  `eco-community-table.webp`, `eco-private-office.jpg`, `model-coworking.jpg`,
  `model-serviced-office.jpg`, `model-hostel-coliving.jpg`. Foto yang dipakai
  `/for-operators` tetap: `eco-hero-people.webp`, `product-devices.png`,
  `eco-coworking.jpg`, `model-creative-hub.jpg`, `eco-coliving.webp`,
  `eco-residence.webp`.

### Sesi 10 Des 2026 (space models) — PR #88

Branch `claude/inspiring-feynman-40uyvk`, dari `main` (`1804890`, PR #87).
Owner: ganti kartu "space models" di `/for-operators` dengan kartu yang ada
di homepage, tapi deskripsinya tetap versi "for operators" (sudut pandang
operator). **Tanpa migration.**

- Baru: `src/components/brand/space-categories.tsx` — `SPACE_CATEGORIES`
  (foto, ikon, judul, alt) dipakai bersama homepage dan `/for-operators`.
  Tiap halaman memberi deskripsinya sendiri per `key`.
- `/for-operators#solutions`: kartunya sekarang Coworking Spaces, Creative
  Hubs, Coliving, Managed Residences — foto, ikon, dan judul sama dengan
  homepage, tanpa label kecil (Workspace/Hunian) karena kartu homepage tidak
  punya. Deskripsi tetap `home.models.*.d`; Serviced Office dihapus, dan
  Managed Residences dapat deskripsi operator baru `home.models.res.d`
  ("Unit hunian terkelola, dari kontrak hingga tagihan bulanan.").
- Subjudul `home.models.sub` disesuaikan (tidak lagi menyebut serviced
  office/hostel). Menu navbar "Solutions" ikut memakai empat kategori ini.
- Kunci string yang tak terpakai lagi dihapus (`home.models.tag*`,
  `*.t`, `*.a`, `office.*`). Foto `model-coworking.jpg`,
  `model-serviced-office.jpg`, `model-hostel-coliving.jpg` sekarang tidak
  dipakai halaman mana pun, tapi belum dihapus.
- Dicek: `tsc` dan eslint bersih; `scripts/test-homepage-links.js` lulus
  kecuali `/listings` 500 karena container tanpa env Supabase.

### Sesi 9 Des 2026 (tombol jelajahi nonaktif) — PR #87

Branch `claude/pensive-mendel-7vrjjd`, dimulai ulang dari `main` setelah PR #86
di-merge. Owner: nonaktifkan tombol "explore listings" dan "explore
communities" di homepage, tapi link di footer tetap hidup. **Tanpa
migration.**

- `src/app/page.tsx`: "Jelajahi listing" (bagian daftar ruang) dan
  "Jelajahi komunitas" (bagian Community) bukan lagi `<Link>`. Keduanya jadi
  `<span aria-disabled="true">` yang pudar (`opacity-40`, `cursor-not-allowed`),
  tetap terlihat tapi tidak bisa diklik (`data-disabled-cta`).
- Footer tidak diubah: Marketplace → `/listings` tetap aktif.
- Yang **tidak** ikut dinonaktifkan karena tidak diminta: empat kartu kategori
  di bawah "Jelajahi listing" (masih link ke `/listings`) dan menu "Listing"
  di navbar.
- `scripts/test-homepage-links.js`: cek baru bahwa kedua label tampil
  nonaktif dan bukan link.

Pengujian: `tsc` dan `eslint` bersih, `next build` OK. Tes link homepage di
build produksi: cek baru lulus; 3 kegagalan semuanya `/listings` → 500 karena
tidak ada database (sama seperti sebelumnya). Playwright: klik tombol nonaktif
tidak berpindah halaman; href Marketplace di footer tetap `/listings`.

### Sesi 9 Des 2026 (panel login /account dan /site) — PR #86

Branch `claude/pensive-mendel-7vrjjd`. Owner: login panel langsung di
`cosystem.co/account` dan `cosystem.co/site`, supaya member coworking dan staf
langsung ke halaman masing-masing. **Tanpa migration.**

- `src/proxy.ts`: pengunjung yang belum masuk di `/account` atau `/site`
  (termasuk subpath) tidak lagi di-redirect (dulu `/?login=1` dan
  `/admin-login`). Proxy me-*rewrite* ke `/auth/panel?area=…&next=<path>`,
  jadi URL di address bar tetap. Setelah masuk, `signInWithEmail` redirect ke
  URL itu juga. Cookie dari refresh sesi ikut disalin ke respons rewrite.
  - `/admin` tetap ke `/admin-login`.
  - Prefix yang hanya mirip (mis. `/accountx`) tidak lagi ikut di-redirect;
    sekarang 404 biasa.
- `src/app/auth/panel/page.tsx` (baru, `noindex`): panel login. Versi
  `/account` punya tab Masuk/Buat akun. Versi `/site` ("Untuk operator
  site") hanya Masuk, dengan catatan bahwa akun operator site dibuat lewat
  undangan. Ada tautan silang ke panel
  yang satunya.
- `LoginForm`: prop baru `allowSignup` (default `true`).
- String i18n baru `areaLogin.*` (ID/EN).
- Yang bukan staf/owner site tapi masuk lewat `/site` tetap dibelokkan
  `requireSiteAreaOrRedirect` ke halaman default mereka.

Pengujian:

- `tsc`, `eslint` dan `next build` bersih.
- Dev server (Supabase palsu): `/account`, `/account/site/abc?tab=x`, `/site`
  dan `/site/foo` → 200 dengan panel yang benar; `/admin` → 307 ke
  `/admin-login`.
- Playwright: submit form menjalankan `signInWithEmail` dengan tujuan
  `/account` / `/site` lewat URL yang di-rewrite. Error "fetch failed" wajar
  karena tidak ada Supabase lokal.
- Login sungguhan belum dites (tidak ada stack Supabase lokal); perlu dicek di
  preview Vercel.

Lanjutan (owner: "dua tombol utama di homepage mengarah ke /account dan
/site"):

- Hero homepage: "Lihat Listing" → **"Masuk Member"** (`/account`), "Untuk
  Operator" → **"Masuk Operator Site"** (`/site`; awalnya "Masuk Staf Site", diganti atas koreksi owner — "operator", bukan "staf"). String `eco.hero.member` /
  `eco.hero.site`; `eco.hero.listings` dihapus. Listing dan `/for-operators`
  tetap terjangkau lewat navbar dan bagian Community/Operators di bawahnya.
- `scripts/test-homepage-links.js` disesuaikan. Hasilnya di build produksi
  dengan Supabase palsu: semua cek hero lulus. Tiga yang gagal semuanya
  `/listings` → 500, karena halaman itu butuh database (ECONNREFUSED ke
  Supabase palsu), bukan karena perubahan ini.

Lanjutan 2 (owner: beri tahu pendaftar bahwa mereka bisa login di
`cosystem.co/account`):

- Kotak "Terima kasih" setelah formulir pendaftaran member (`/daftar/[token]`,
  `SignupForm`) sekarang punya paragraf tambahan (`data-signup-login-hint`):
  "Setelah pendaftaran diterima, Anda bisa masuk ke akun Anda di
  cosystem.co/account dengan username atau email dan password Anda."
  - Ditulis "setelah diterima" karena akun baru dibuat saat site menerima
    pendaftaran.
  - Tidak menyebut "password yang baru dibuat", karena email yang sudah
    terdaftar tetap memakai password lama.
- `tsc` dan `eslint` bersih. Tampilan kotaknya belum dilihat di browser
  (butuh submit sungguhan ke Supabase).

Lanjutan 3 (owner: "beri tanda di dashboard dan di front office bahwa ada
member menunggu konfirmasi"):

- Sebelumnya operator tidak diberi tahu ada pendaftaran baru; satu-satunya
  tanda adalah label tab "Formulir (N baru)" di halaman Member.
- Komponen baru `src/components/site/PendingApplicationsNotice.tsx`: kotak
  "N member menunggu konfirmasi" dengan tautan **Tinjau →** ke
  `/site/<slug>/members?tab=formulir`. Tidak tampil kalau N = 0.
  - Dipasang di Dashboard site (`/site/[id]`, di bawah banner) dan Front
    office (`/site/[id]/front-office`, di bawah judul).
- `countPendingApplications(siteId)` di `member-form-actions.ts`: hitung
  `site_member_applications` berstatus `pending`; butuh `site.members.view`
  (tanpa izin itu hasilnya 0 dan kotaknya tidak tampil).
- Belum ada email/Telegram ke operator, dan belum ada badge di sidebar.
- `tsc` dan `eslint` bersih. Komponennya dilihat di halaman pratinjau
  sementara (tidak di-commit); kedua halaman site belum dilihat dengan data
  asli (butuh Supabase).

System Reference tidak diubah dan belum dicek isinya. Kalau ada bagian yang
menyebut redirect `/account` → `/?login=1` atau `/site` → `/admin-login`,
bagian itu sekarang tidak akurat; keputusan update di tangan owner.

### Sesi 8 Des 2026 (biaya layanan Cosystem Pay) — PR #75

Branch `claude/eager-pasteur-unau57`. Keputusan owner untuk rencana pembayaran
(`docs/rencana-pembayaran-site.md`, keputusan 2 dan 3, subbagian "Biaya
layanan Cosystem Pay" dan "Kartu Cosystem Pay"):

- **Gateway tetap Xendit.**
- **Biaya Xendit ditanggung site.** Dilarang dibebankan ke pengunjung per
  metode (PBI 23/6/PBI/2021 Pasal 52).
- **Biaya layanan Cosystem Pay 2%, minimum Rp2.000, maksimum Rp25.000.**
  - Sama untuk semua metode. Site memilih pengunjung atau site yang
    membayarnya.
  - Bisa diubah di `/admin/settings`.
- **Tidak ada tagihan minimum.** Usulan lama gugur.

Yang dibangun:

- Migration **`20261219090000_cosystem_pay_service_fee.sql`**, **sudah di
  produksi** (owner setuju sebelum merge), tercatat **`20261208044959`**:
  - Kolom `platform_settings.service_fee_pct` / `_min` / `_max` (default 2 /
    2000 / 25000) dengan CHECK.
  - Fungsi `cosystem_pay_service_fee(amount)`, hanya bisa dijalankan
    `service_role`.
- `/admin/settings`: kartu baru **Biaya layanan Cosystem Pay**
  (`ServiceFeeSettingsForm`, `saveServiceFee`, izin `platform.settings`),
  dengan contoh untuk tagihan Rp100 ribu, Rp1 juta, Rp5 juta dan Rp50 juta.
- `src/lib/payment/service-fee.ts`: salinan rumus untuk contoh di halaman.
  Fungsi SQL tetap yang berwenang.
- Cosystem Pay sendiri belum ada. Tarif ini baru dipakai di fase 3, dan saat
  itu dikunci per intent.

Pengujian:

- `scripts/test-service-fee.js` **baru, 20/20 lulus** di Postgres 16 lokal
  (shim). Isinya: tarif awal, pembulatan, minimum dan maksimum, contoh di
  halaman sama dengan fungsi SQL, penolakan CHECK, dan grant.
  - Migration `20261216090000` gagal di shim (`auth.users.last_sign_in_at`
    tidak ada di shim). Ini soal shim, tidak terkait perubahan ini.
- `tsc`, `eslint` dan `next build` bersih; `check-migration-completeness` OK.
- Tes browser untuk halaman admin tidak dijalankan (tidak ada stack Supabase
  lokal).

Produksi:

- Sebelum: satu baris `platform_settings` (komisi bawaan 15%), kolom
  `service_fee_*` dan fungsi belum ada.
- Sesudah: 2.00 / 2000 / 25000; fungsi menghasilkan Rp2.000 untuk Rp100 ribu,
  Rp20.000 untuk Rp1 juta, dan Rp25.000 untuk Rp50 juta.
- Fungsi tidak bisa dijalankan anon/authenticated, hanya `service_role`.
- RLS on tanpa policy, seperti sebelumnya.

System Reference diperbarui atas permintaan owner → **v62 (`1796705461-6101`)**: masthead (44
migration, terakhir 19 Des), §2 (baris biaya layanan di `platform_settings`),
§21 *Payment channels* (butir biaya layanan) dan footer.

### Sesi 8 Des 2026 (fase 4 panel member) — PR #73

Branch `claude/fase-4-panel-member`. Owner: "Jalankan fase 4 dari rencana
panel member". Fase 4 dari `docs/rencana-panel-member.md` (catatan
pembangunannya ada di dokumen itu). **Tanpa migration.** **PR #73.**

- **Penyesuaian terhadap rencana:** tagihan member = folio pribadi **plus**
  termin kontrak dan bulan membership yang dibayar di luar folio. Tanpa itu
  penyewa coliving melihat Rp0 padahal sewanya jatuh tempo. Yang sudah di
  folio tidak dihitung dua kali. Perlu dikonfirmasi owner.
- **Kode:** `src/lib/member/bill-rules.ts` (murni: `contractDues`,
  `membershipDues`, `summarizeSiteBill`, `statementPeriod`,
  `statementMonths`), `src/lib/member/bills-read.ts` (`server-only`:
  `memberFolio` tanpa `credit_limit`, `memberSiteBill`, `mySiteBills`,
  `memberMembershipHistory`, `memberContractHistory`, `memberBookings`;
  semua difilter user + `site_members.id` sesi).
- **Halaman:** `/account/site/[id]/tagihan` (ringkasan, "Di luar folio",
  lembar folio per bulan `?bulan=`, cetak/PDF, "Cara membayar") dan
  `/account/site/[id]/membership` (berjalan + kuota, riwayat membership,
  kontrak, booking per jam/harian; baca saja). Keduanya terbuka untuk member
  `inactive` (keputusan #2). Kartu tagihan di dashboard site (juga untuk
  `inactive`); bagian "Tagihan" per site di beranda `/account`, tidak
  dijumlah. `MEMBER_SITE_NAV`: Dashboard/Tagihan/Membership `inactive: true`.
  Sidebar dan bilah bawah `print:hidden`.
- **Pengujian.** `scripts/test-member-bills.js` **baru, 63/63 lulus**
  (`node --experimental-strip-types`): aturan termin/bulan/sisa kontrak,
  harus dibayar vs lewat tempo vs akan datang, folio kredit tidak menghapus
  sewa, periode bulan, guard di halaman baru tanpa `activeOnly`, kolom
  terlarang tidak di-select, hanya folio pribadi, tidak ada tombol bayar.
  `test-member-site-pages` 64/64. `tsc` bersih, `eslint` bersih untuk file
  yang diubah, `next build --webpack` lulus (Google Fonts tidak terjangkau
  dari sesi ini, jadi font di-mock untuk build lokal; tidak di-commit).
  Nama kolom dicek read-only terhadap skema produksi. **Belum dicoba di
  browser dan belum ada tes HTTP** (`test-account-portal.js`): stack
  Supabase lokal tidak tersedia.
- **System Reference versi 60** (`1796684153-e434`) — atas permintaan owner
  ("Update reference, pr, merge"): §16 (lede, baris `/account` dan dashboard
  site, baris baru `/tagihan` dan `/membership`, member nonaktif, paragraf
  "tiga buku" tagihan member) dan footer. Masthead tidak berubah (tanpa
  migration).
- **Berikutnya:** fase 5 (booking, masih mati) atau fase 7 (hapus kolom
  profil lama di `site_members`).

### Sesi 7 Des 2026 (fase 3 panel member) — PR #72

Branch `claude/fase-3-panel-member-b0u19z`. Owner: "Jalankan fase 3 dari
rencana panel member", lalu "Pr, update reference, merge". Fase 3 dari
`docs/rencana-panel-member.md` (catatan pembangunannya ada di dokumen itu).
**Tanpa migration.** **PR #72.**

- **Akses:** `src/lib/auth/member-access.ts` — `requireAccountUser(next)`,
  `siteMembership(siteId)` (route handler, null bila bukan member) dan
  `requireSiteMember(siteId, { activeOnly })` (halaman; 404). Satu query: id
  site (uuid saja) + user sesi + site `active`.
- **Bacaan:** `src/lib/member/account-read.ts` — `myMemberSites`,
  `myMarketplaceItems` (item marketplace di sidebar hanya yang berisi),
  `memberSiteInfo`, `memberMemberships` (+ kuota `membership_usage`, peringatan
  ≤ 14 hari), `memberContracts` (monthly/lease, pending/confirmed, belum
  berakhir), `memberEvents`/`memberEvent`. Kolom selalu eksplisit; tidak ada
  `notes`, `credit_limit`, `added_by`, `expected_attendees`, harga.
- **Event:** `src/lib/member/event-rules.ts` (murni) — `members`/`public`
  saja, `confirmed` yang belum selesai, `cancelled` ≤ 7 hari berlabel
  "Dibatalkan", "Sudah lewat" 90 hari (`confirmed`/`done`); `.ics` lewat
  `/api/account/site/[id]/event/[eventId]/ics` (member aktif saja).
- **Halaman:** `/account` (beranda baru: sapaan + foto, kartu per site dengan
  kontrak/membership, sewa marketplace, event mendatang semua site berlabel
  site; kosong → "Belum ada tempat" + `/search-site`; placeholder dibuang),
  `/account/site/[id]` (banner, status/team/member sejak, kontrak, membership
  + kuota, 3 event terdekat, info site), `/event` (+ tab `?tab=past`),
  `/event/[eventId]`, `/peraturan` (`HouseRulesView`). Member `inactive`:
  dashboard hanya pemberitahuan + kontak; Event/Peraturan 404.
- **Sidebar:** `AccountSidebar` kini komponen server (membaca site & item
  marketplace) yang merender `AccountSidebarNav` (klien; diberi id, nama,
  status saja). Grup Beranda/Profil, "Tempat saya" (sub-menu site terbuka di
  bawah namanya), "Marketplace", "Laporan akun". Ponsel: `MemberSiteBar` di
  bawah layar. Banner member lewat route baru
  `/api/account/site/[id]/photo?brand=logo|header` (`SiteBanner.imageBase`).
- **`MEMBER_FEATURES`** (`src/lib/member/features.ts`): `booking` dan
  `onlinePayment` `false`; tidak ada rute/tombol/aksi untuk keduanya.
- **Dibuang:** `/account/appointments` jadi redirect ke `/account` (email lama
  & form konsultasi masih menautnya); hilang dari sidebar dan menu akun
  (diganti "Profil"). `/account/support` tidak lagi di sidebar (halaman tetap).
- **Pengujian.** `scripts/test-member-site-pages.js` **baru, 62/62 lulus**
  (`node --experimental-strip-types`): aturan event, `.ics` (CRLF, lipat 75
  oktet, escape — menangkap bug escape `;` yang lalu diperbaiki), saklar
  fitur, setiap halaman/route member memanggil guard, kolom terlarang tidak
  di-select, placeholder hilang. `test-account-redirect` disesuaikan (label
  pertama sidebar kini "Beranda"/"Home"). `tsc` bersih, `eslint` bersih untuk
  file yang diubah, `next build` lulus. **Belum dicoba di browser dan belum
  ada tes HTTP** (`test-account-portal.js` dari rencana): stack Supabase lokal
  tidak bisa dijalankan di sesi ini.
- **System Reference versi 59** (`1796682890-17b8`) — atas permintaan owner:
  §16 (lede, sidebar, baris `/account`, `/account/site/[id]` + Event +
  Peraturan, appointments jadi redirect, support keluar sidebar, catatan
  akses/event/`MEMBER_FEATURES`) dan footer. Masthead tidak berubah (tanpa
  migration).
- **Berikutnya: fase 4** (Tagihan & Membership per site, tagihan per site di
  beranda).

### Sesi 7 Des 2026 (subpanel Kontrak, permintaan owner) — PR #71

Branch `claude/nifty-lamport-7gkk9j`, lanjutan sesi fase 2. Owner bertanya
bagaimana kontrak dikelola sekarang (jawab: hanya lewat impor register, tanpa
akun), lalu setuju usulan subpanel Kontrak + "Tautkan akun". Owner melampirkan
draft kontrak tipikal (RO10) sebagai acuan — **berisi data pribadi (NIK,
alamat), tidak disimpan di repo**; dipakai untuk bentuk form (no. kontrak,
"mulai … sampai dengan …" inklusif, harga per bulan + nilai kontrak, lunas di
muka atau termin).

- Owner: "Migrasi, pr, update reference, merge". **PR #71** (kedua sesi ini
  dalam satu PR).
- **Produksi:** kedua migration diterapkan lewat MCP `apply_migration`
  sebelum merge — `20261217090000` tercatat **`20261207150125`**,
  `20261218090000` tercatat **`20261207150202`**. Dicek: kedua trigger ada,
  member tetap 25 (backfill 0, sesuai perkiraan), fungsi tidak bisa dieksekusi
  anon/authenticated, `create_unit_contract` bisa oleh service_role.
- **System Reference versi 58** (`1796655802-8d55`) — atas permintaan owner:
  §2 (baris baru "Residents and contracts", baris `site_members`), §21
  (*Tenants without accounts*, *Booking at the front desk*, *Members only*:
  kontrak cukup member, *The site menu*: baris Kontrak, subbagian baru
  *Contracts and residents*), masthead (43 migration) dan footer.
- Migration **`20261218090000_unit_contracts.sql`** — di produksi (lihat atas).
  `create_unit_contract(unit, user, tenant_name, contact, starts_on, ends_on,
  monthly_rate, total, contract_ref, status, notes, instalments jsonb)`: kunci
  per unit, hari Jakarta utuh (berakhir 23:59:59 hari terakhir, konvensi
  register), `unit_price` = tarif per bulan disepakati, tanpa `expires_at`,
  status `pending` (draft, unit ditahan) / `confirmed` (+`confirmed_at`), termin
  dalam transaksi yang sama dan harus berjumlah sama dengan nilai kontrak,
  `contract_ref` ganda ditolak. **Unit khusus member** (private office, hot
  desk, atau dicentang): cukup penyewa **member aktif site**, tidak perlu paket
  membership — kontrak ruang kantor sudah membawa fasilitas dan harganya
  sendiri (RO10). Aturan fungsi booking tidak berubah. Service-role saja.
- Kode: `src/lib/coworking/contract-terms.ts` (bulan kontrak berjangkar
  tanggal mulai, bulan sisa dihitung per hari, termin "lunas di muka" / "per
  bulan" / tanpa), `src/lib/actions/contract-actions.ts`
  (`listSiteContracts`, `contractFormOptions`, `createSiteContract`,
  `linkContractAccount`). Penyewa: member site, akun lewat email (dicari atau
  dibuat seperti tambah member; butuh `site.members`), atau nama saja
  (tautkan nanti).
- Halaman **`/site/[id]/kontrak`** (menu "Kontrak", setelah "Member";
  `site.reservations.view`, membuat butuh `site.reservations`): ringkasan
  (berjalan, berakhir ≤ 30 hari, termin lewat tempo, belum tertaut akun),
  filter Aktif / Berakhir ≤ 30 hari / Selesai & batal / Semua, tabel kontrak,
  form "Kontrak baru" dengan pratinjau termin. Pembayaran tetap di halaman
  kontrak `/site/booking/[kode]`; di sana kini ada "Akun penyewa" atau tombol
  **"Tautkan akun"** (hanya bila belum ada akun), breadcrumb dan sidebar ke
  Kontrak untuk kontrak. Pintasan: kartu "Kontrak sewa" di Front office,
  bagian "Kontrak" + "Buat kontrak" di detail member, "Buka Kontrak" di
  "Perlu tindakan" dashboard. Pesan front office untuk unit bulanan kini
  menunjuk halaman Kontrak. `getReservationDetail` mengembalikan `account`.
- **Pengujian.** `scripts/test-unit-contracts.js` **baru, 28/28 lulus**
  (perhitungan termin RO10 dan bulan sisa, fungsi database, pemicu member,
  grant). `test-residents-become-members` 27/27, `test-payment-channels`
  28/28, `test-member-profile-account` 24/24, `check-migration-completeness`
  OK, `tsc` bersih, `eslint` bersih untuk file yang diubah, `next build` lulus.
  `test-admin-nav` disesuaikan (`/kontrak`). **Tidak ada tes browser untuk
  halaman Kontrak** dan halaman belum dicoba di browser: stack Supabase lokal
  tidak bisa dijalankan di sesi ini.
- System Reference diperbarui ke versi 58 (lihat atas).

### Sesi 7 Des 2026 (penyewa jadi member — fase 2 rencana panel member) — PR #71

Branch `claude/nifty-lamport-7gkk9j`. Fase 2 dari `docs/rencana-panel-member.md`
("C. Penyewa hunian otomatis jadi member"). Owner: "Jalankan fase berikut".

- Migration **`20261217090000_residents_become_members.sql`** — di produksi
  sebagai `20261207150125` (PR #71, lihat sesi subpanel Kontrak). Isinya:
  `enroll_site_member(site, user, joined_on, note)` (insert aktif, atau
  aktifkan lagi baris `inactive`; baris aktif tidak disentuh),
  `reservation_makes_member(...)` (kontrak `monthly`/`lease` dengan akun,
  `pending`/`confirmed`, di site `kos`/`coliving`/`apartment`), trigger
  AFTER INSERT/UPDATE `unit_reservations_enroll_resident` dan
  `bookings_enroll_resident` (marketplace: `long_term` + `confirmed` + property
  ber-`site_id`, site jenis apa pun), plus backfill kontrak/sewa yang belum
  berakhir (hanya menambah; baris yang sudah ada dibiarkan). Semua fungsi
  SECURITY DEFINER, `search_path` tetap, execute ditutup untuk
  anon/authenticated.
- Penyesuaian terhadap rencana (dicatat juga di dokumen rencana): trigger,
  bukan kode di tiap RPC; marketplace hanya yang `confirmed` (pending = tahanan
  belum bayar 48 jam) dan hanya `long_term`; `added_by` NULL, asal baris
  dicatat di `notes` ("Otomatis dari kontrak <kode>" / "Otomatis dari sewa
  <kode>"); pending → confirmed tidak mengaktifkan lagi member yang
  dinonaktifkan staf; kontrak berakhir/batal tidak menghapus apa pun
  (keputusan #3).
- Produksi (dicek read-only 7 Des): 1 site (`coworking`), 2 kontrak `lease`
  **tanpa akun**, 0 property bertaut site → backfill akan mengisi 0.
- **Celah yang tersisa:** front office (`createSiteBooking`) selalu
  `p_user_id: null` dan hanya untuk per jam/harian; kontrak bulanan/sewa
  datang dari impor register (`scripts/import-coworking-register.js`,
  `user_id: null`). Jadi aturan ini baru berbuah setelah ada jalur yang
  menautkan **akun** ke kontrak (mis. memilih member/akun di register atau di
  detail reservasi). Trigger sudah menangkap penautan belakangan
  (`UPDATE … SET user_id`).
- **Pengujian.** Postgres 16 lokal + shim (role
  anon/authenticated/service_role, skema `auth`/`storage` minimal,
  `search_path` dengan `extensions`): 42 migration masuk bersih.
  `scripts/test-residents-become-members.js` **baru, 27/27 lulus** (level
  database, rollback). Backfill diuji terpisah (data dibuat sebelum
  migration): kontrak hunian berjalan → member; kontrak selesai, meja
  coworking → tidak; baris `inactive` staf dibiarkan.
  `test-payment-channels` 28/28, `test-member-profile-account` 24/24,
  `check-migration-completeness` OK. Tidak ada perubahan TypeScript.
- System Reference versi 58 memuat fase ini (§2, §21).
- **Berikutnya: fase 3** (beranda `/account` & subhalaman site,
  `requireSiteMember`, `MEMBER_FEATURES`).

### Sesi 7 Des 2026 (profil jadi akun — fase 1 rencana panel member) — PR #69

Branch `claude/elegant-volta-9huphj`. Fase 1 dari `docs/rencana-panel-member.md`
("B. Data member jadi data akun"). **PR #69**; owner: "Migration, pr, merge".

- **System Reference versi 57** (`1796653397-5011`) — diperbarui atas permintaan
  owner ("Update reference") untuk fase 1: §2 (kolom profil + 3 fungsi di
  `users`; baris `site_members` dan `site_member_applications`), §16
  (`/account/profil`, jadi delapan halaman), §21 (aturan edit profil staf,
  foto akun), masthead (41 migration) dan footer. RLS `users` di §2 tidak
  diubah. Dicatat di PR susulan **PR #70**.

- Migration **`20261216090000_member_profile_to_account.sql`** — **sudah di
  produksi** (persetujuan owner), lewat MCP `apply_migration`, tercatat
  sebagai **`20261207141644`**. Percobaan pertama kena Bad Gateway; dicek
  dulu (tidak tercatat, kolom belum ada) sebelum diulang. Sesudahnya: 9
  kolom di `users`, 3 fungsi hanya service_role (anon/authenticated tidak
  bisa execute), 0 akun terisi profil, 0 konflik. Isinya: kolom
  `nickname`, `gender`, `profession`, `birth_year`, `social_media`,
  `telegram`, `telegram_id`, `photo_key`, `profile_updated_at` di
  `public.users` (CHECK sama dengan `site_members`); fungsi
  `member_profile_conflicts()` dan `backfill_member_profile_to_account()`
  (service_role saja; dipanggil sekali di migration, boleh dijalankan ulang
  setelah deploy untuk menangkap tulisan kode lama di jendela deploy — hanya
  mengisi yang kosong, tidak menyentuh profil yang `profile_updated_at`-nya
  terisi); migration gagal bila ada nilai site yang tertinggal; kolom lama
  di `site_members` diberi COMMENT deprecated (dihapus fase 7);
  `users_ever_signed_in(uuid[])` (SECURITY DEFINER, baca
  `auth.users.last_sign_in_at`, service_role saja).
- Aturan backfill: per orang per kolom, nilai tidak-NULL dari baris
  `site_members` yang terakhir diperbarui; Telegram sepasang, `telegram_id`
  terverifikasi menang atas ketikan; kolom `users` yang sudah terisi tidak
  ditimpa (termasuk Telegram ketikan di akun — tidak diganti yang terverifikasi).
- Produksi (dicek read-only 7 Des): 25 baris `site_members`, 25 orang, **tidak
  ada satu pun nilai profil** → backfill mengisi 0, konflik 0.
- Kode: `src/lib/coworking/member-fields.ts` (validasi bersama:
  `parseTelegram`, `parseBirthYear`, `parseUsername`, `parseGender`,
  `readProfileFields`, `readPhoto`; `parseTelegram/parseBirthYear` pindah dari
  `member-forms.ts`), `account-profile.ts` (`profileLocks`: `staff` /
  `member` (pernah login) / null), `member-photos.ts`
  (`storeAccountPhoto` → `account-photos/<user>/…`, `discardPhotoIfUnused`).
  Panel staf Members: profil dibaca dari `users`; staf hanya boleh mengubah
  profil (nama, telepon, username, field profil, foto) selama akun belum
  pernah login dan bukan staf/pemilik — sesudahnya baca-saja "Diatur oleh
  member" (`data-profile-locked`); pesan penolakan tidak menyebut site lain.
  `addSiteMember` hanya mengisi yang kosong. Persetujuan formulir: profil ke
  `users`, **hanya yang kosong**; Telegram hanya bila akun belum punya Telegram
  sama sekali (formulir publik tidak bisa mengalihkan tagihan ke chat lain).
  Route `/api/site/[id]/member-photo?member=` membaca `users.photo_key`
  lewat baris `site_members` site itu. Tagihan Telegram
  (`statementContact`) membaca `users.telegram_id`. Kolom lama tidak ditulis
  lagi.
- `/account/profil` + `updateMyProfile(fd)` / `getMyProfile()`
  (`src/lib/actions/account-actions.ts`): daftar putih field, email
  baca-saja, password lewat Supabase Auth dengan password lama (dicek di
  client tanpa sesi), Telegram lewat tombol (diverifikasi token bot) atau
  ketik, foto; set `profile_updated_at`. Foto sendiri: `/api/account/photo`.
  Sidebar: tautan mati `/account/settings` → `/account/profil`. Teks lewat
  `profile.*` / `account.nav.*` di `strings.ts`.
- **Pengujian.** Postgres 16 lokal + shim (role anon/authenticated/
  service_role, skema `auth` minimal, `search_path` dengan `extensions`):
  41 migration masuk bersih; migration diuji dengan data contoh (konflik,
  Telegram). `scripts/test-member-profile-account.js` **baru, 24/24 lulus**
  (level database, rollback); `test-payment-channels` 28/28.
  `check-migration-completeness` OK, `tsc` bersih, `next build` lulus.
  `eslint`: 1 error **lama** di `BuildListingPageClient.tsx:141`
  (setState di effect, sudah ada di main), tidak ada dari perubahan ini.
- Tes browser **disesuaikan/ditulis tapi belum dijalankan** (stack Supabase
  lokal tidak bisa dijalankan di sesi ini; mengunduh binary PostgREST/Auth
  ditolak permission): `test-account-profile.js` (baru: field sisipan
  diabaikan, username bentrok, Telegram ketik melepas id, password,
  foto), `test-members-ui` (profil akun staf baca-saja; akun belum login bisa
  diedit), `test-member-forms-and-statements` (profil di `users`; formulir
  dengan email orang lain tidak menimpa; staf tidak bisa mengubah profil Sari
  setelah login), `test-site-isolation` (snapshot B memuat profil akun
  bersama; `updateSiteMember` A ke member yang pernah login tidak mengubah
  profil dan tidak menyebut B). **Tetap belum dijalankan saat merge** —
  jalankan di sesi berikut yang punya stack lokal. Setelah deploy, boleh
  jalankan `select * from backfill_member_profile_to_account()` sekali lagi
  (hanya mengisi yang kosong) untuk menangkap tulisan kode lama di jendela
  deploy.
- System Reference tidak diubah. Terdampak: §2 (kolom pindah ke `users`,
  fungsi baru, kolom deprecated), §21 (akun/`/account/profil`, panel staf
  Members), aturan akses (staf edit profil hanya sebelum login), daftar rute.

### Sesi 7 Des 2026 (rencana panel member, permintaan owner) — PR #68

Branch `claude/festive-knuth-mh32z4`. Dokumen saja, tanpa kode atau migration.

- Owner: rencanakan panel dan dashboard untuk member site (user dengan baris
  `site_members`): info penting, edit data pribadi, lihat event; booking dan
  bayar online nanti, sementara dimatikan.
- Rencana di **`docs/rencana-panel-member.md`**: rute `/member/[id]`
  (Dashboard, Profil, Event, Tagihan, Membership, Peraturan), gerbang
  `requireSiteMember`, landing user yang hanya member ke `/member` (sekarang
  jatuh ke `/account` placeholder), aksi `updateMyMemberProfile` dengan daftar
  putih field, saklar kode `MEMBER_FEATURES` (booking & bayar online `false`,
  tidak dirender, tanpa server action), lima fase, rencana tes.
- Fase 1 dan 3 tanpa migration; fase 2 butuh kolom kecil
  `site_members.self_updated_at`. **Delapan keputusan owner** tercantum
  (URL, member nonaktif, folio team, tampilan fitur mati, persetujuan edit,
  ganti email, event publik/RSVP, nasib `/account`), masing-masing dengan usulan.
- Lanjutan (owner: satu orang bisa menyewa coliving dan jadi member
  coworking — arah ekosistem): `/member` jadi **beranda ekosistem** (selalu,
  juga untuk satu site): kartu per site sesuai jenisnya, tagihan per site
  (tidak dijumlah), linimasa event gabungan, profil akun sekali. Temuan:
  penyewa hunian dari front office **tidak** otomatis punya `site_members`.
  Keputusan owner jadi sepuluh (#9 penyewa = member otomatis, #10 profil
  ekosistem).
- **Keputusan owner (sesi yang sama):** (A) semua disatukan di **`/account`**,
  dengan subhalaman per site `/account/site/[id]` — rute `/member` batal;
  (B) **data member jadi data akun**: `nickname`, `gender`, `profession`,
  `birth_year`, `social_media`, `telegram(_id)`, `photo_key` pindah ke `users`
  (backfill, kolom lama dihapus belakangan); (C) **penyewa hunian otomatis
  jadi member site**, kecuali property tanpa site (`properties.site_id` NULL).
  Rencana ditulis ulang: tujuh fase (profil jadi akun → penyewa = member →
  beranda & subhalaman → tagihan → booking/bayar online mati → bersih-bersih),
  tujuh keputusan sisa. Catatan keamanan: persetujuan formulir tetap hanya
  mengisi field kosong (formulir publik bisa memakai email orang lain); staf
  hanya boleh mengedit profil akun yang belum pernah login.
- Owner: "ikut semua usulmu" — ketujuh keputusan sisa diambil sesuai usulan
  (URL id, member nonaktif hanya Tagihan+Membership, kontrak berakhir tidak
  menonaktifkan otomatis, folio team hanya staf, fitur mati disembunyikan,
  event `members`+`public`, staf edit profil hanya sebelum akun pernah login).
  **Berikutnya: fase 1** (profil member jadi data akun — migration).
- System Reference tidak diubah. Bila dikerjakan: §21 dan aturan akses.

### Sesi 7 Des 2026 (kanal pembayaran manual, permintaan owner) — PR #62

Branch `claude/eager-pasteur-unau57`. Owner: "Kerjakan yang manual dulu.
Cosystem Pay menyusul." = fase 1 di `docs/rencana-pembayaran-site.md` (rincian
yang dibangun ada di bagian "Fase 1: yang dibangun" dokumen itu).

- Migration **`20261215090000_site_payment_channels.sql`** — **sudah di
  produksi** (owner: "Migrasi, update reference, pr, merge"), lewat MCP
  `apply_migration`, tercatat sebagai **`20261207122745`**. Tabel `site_payment_channels` (RLS on, service_role
  saja), `payment_channel_id` di `reservation_payments`, `folio_payments`,
  `site_sales`, `membership_periods`; backfill kanal dari
  `sites.payment_methods` dan dari metode yang pernah dipakai; pembayaran lama
  diisi kanalnya; trigger kanal bawaan untuk site baru; fungsi `*_via` dan
  `site_payments_by_channel`. Fungsi uang lama **tidak diubah** (dibungkus),
  jadi tidak perlu cocokkan md5. `sites.payment_methods` dan `*_by` tetap ada
  untuk jendela deploy; tandai untuk dihapus nanti.
- Kode: `src/lib/actions/payment-channel-actions.ts` (CRUD, `site.settings`;
  daftar kanal `site.view`), `src/lib/coworking/payment-channels.ts`
  (tipe/teks), `payment-channels-read.ts` (`server-only`, untuk tagihan),
  `PaymentChannelSelect` menggantikan `PaymentMethodSelect` (dihapus), halaman
  **Back office → Kanal Pembayaran** `src/app/site/[id]/payment-channels/`
  (`site.settings`, ikon `payments`, di `SITE_PAGES` setelah Foto & Denah).
  Semula panel di Dashboard; owner minta dipindah jadi panel sendiri di Back
  office (sesi yang sama). Tes yang memuat daftar halaman site ikut:
  `test-admin-nav`, `test-site-isolation` (lintas site, matriks izin,
  sidebar), `test-members-ui`, `test-pricing`. Semua aksi
  pembayaran (booking, tandai lunas, folio, penjualan lepas, membership,
  membership grup) kini menerima id kanal; urutan tetap penjaga akses →
  validasi. Finance: kartu "Uang masuk per kanal" (`section#kanal-pembayaran`).
  `StatementSheet` menerima `channels` → blok "Cara membayar".
- Sekalian: error lint lama di `SiteDetailForm` (`<a href="/listings">` →
  `Link`).
- **Pengujian.** Docker jalan, tapi image Supabase tidak bisa ditarik (proxy
  menolak `pkg-containers.githubusercontent.com` dan CDN ECR), jadi **stack
  Supabase lokal dan app tidak bisa dijalankan; tes browser belum
  dijalankan.** Pengganti: Postgres 16 lokal + shim (role anon/authenticated/
  service_role, skema `auth`); **semua 40 migration masuk bersih**, backfill
  dicek dengan data contoh (kanal aktif/nonaktif, pembayaran lama terisi
  kanalnya, total per kanal). `scripts/test-payment-channels.js` **baru,
  28/28 lulus** (level database, satu transaksi yang di-rollback, jadi bisa
  diulang; `PGHOST/PGPORT/PGDATABASE` untuk menunjuk database lain).
  `check-migration-completeness` OK, `tsc` bersih, `eslint` 0 error,
  `next build` lulus.
- Tes browser yang **disesuaikan tapi belum dijalankan**: `test-pricing`
  (pilih kanal per label, nonaktifkan kanal E-wallet di halaman Kanal
  Pembayaran, total per kanal), `test-member-groups` (label "Kanal pembayaran"),
  `test-site-isolation` (fixture `S.channel`; enam panggilan kanal lintas site;
  dua baris matriks izin `site.settings`; snapshot B memuat
  `site_payment_channels`). Jalankan semuanya sebelum merge.
- Produksi, sebelum diterapkan: 1 site (Co&co Lokalima, kelima metode), 1
  `reservation_payments` tanpa metode, migration terakhir `20261206152507`;
  signature keempat fungsi yang dibungkus cocok. Sesudah: 5 kanal aktif
  (Tunai, Transfer bank, QRIS, Kartu debit/kredit, E-wallet), 0 pembayaran
  ber-metode tanpa kanal, RLS on, tanpa grant tabel/fungsi untuk
  anon/authenticated, `service_role` bisa execute, 4 fungsi `_via`, 2 trigger.
- Tes browser tetap **belum dijalankan** saat merge (image Docker Supabase
  tidak bisa ditarik). Jalankan di sesi berikut yang punya stack lokal.
- Belum: gambar QRIS statis per kanal; fase 2 (bukti bayar dari member);
  Cosystem Pay (fase 3+, menunggu lima keputusan owner).
- System Reference diperbarui atas permintaan owner → **v56**
  (`1796646606-ac1f`): masthead (40 migration, terakhir 15 Des), §2 (baris
  `site_payment_channels`, kolom `payment_channel_id`, `sites.payment_methods`
  deprecated, baris RLS), §13 (kanal = label, tetap debit `cash`; fungsi
  `*_via`), §21 (subbagian baru *Payment channels*, baris front desk, baris
  Back office › Kanal Pembayaran, Finance per kanal), footer + baris skema.

### Sesi 7 Des 2026 (rencana pembayaran site, permintaan owner)

Branch `claude/eager-pasteur-unau57`. Belum ada PR, kode, atau migration.

- Owner: rencanakan pembayaran dari member ke site; site owner bisa mengatur
  beberapa sistem pembayaran — Cosystem Pay (otomatis tercatat) dan sistem
  lain yang dicatat manual.
- Rencana di **`docs/rencana-pembayaran-site.md`**: konsep *kanal* (ke mana
  uang masuk, siapa yang mencatat) di atas *metode* yang sudah ada;
  tabel `site_payment_channels`, `site_payment_intents`,
  `site_payment_claims`; kolom `payment_channel_id`; akun `gateway_clearing`;
  lima fase (kanal manual → bukti bayar member → Cosystem Pay untuk folio
  site sendiri → booking/membership → site pihak ketiga).
- Fase 1–2 bisa langsung dikerjakan. Fase 3 menunggu **lima keputusan owner**
  (pemegang dana / sub-account, gateway, biaya, instrumen, bayar sebagian).
  Fase 5 tetap terblokir §20.7 (bagi hasil site pihak ketiga).
- System Reference tidak diubah. Bila dikerjakan: §2, §13, §20.7, §21.

### Sesi 6 Des 2026 (lanjutan 17, permintaan owner) — `/tempat` jadi `/search-site` — **PR #55**

Branch `claude/funny-hamilton-u1nq2q` (dibuat ulang dari `main` setelah PR #54).

- Owner: "Can you change from /tempat to /search-site". Halaman jadi
  `src/app/search-site/`, route gambar jadi
  `/api/search-site/[slug]/brand`; tautan footer, Detail site, test ikut.
- `/tempat` sempat tayang sejak PR #54, jadi dialihkan permanen (308) ke
  `/search-site` di `next.config.ts`, query string ikut — pola yang sama
  dengan `/admin/coworking` dan `/dashboard`. Dicek di
  `test-house-rules-public`.
- Nama parameter filter tetap (`jenis`, `penghuni`, `pasutri`, `hewan`).
- Komentar kolom `sites.listed_publicly` di database (migration
  `20261214090000`) masih menyebut `/tempat`; migration yang sudah
  diterapkan tidak diubah. Sekadar komentar, tidak memengaruhi apa pun.
- System Reference **versi 53** (owner: "Update reference and merge"),
  mencakup PR #54 dan #55: masthead (39 migration, terakhir 14 Des), §2
  (baris `sites.listed_publicly`), §21 *House rules* (nama Peraturan,
  formulir, lembar cetak + lampiran, direktori `/search-site`; "not yet"
  dihapus), baris skema di footer dan satu paragraf revisi.

### Sesi 6 Des 2026 (lanjutan 16, permintaan owner) — "Peraturan", formulir, cetak, direktori publik — **PR #54**

Branch `claude/funny-hamilton-u1nq2q` (dari `main` setelah PR #53).

- Owner: "Jalankan semua usulan. Sebelumnya ganti istilah 'Aturan Rumah'
  jadi 'Peraturan', dalam bahasa inggris tetap House Rules."
- **Istilah.** Judul lewat i18n: `rules.title` = Peraturan / House Rules
  (`src/lib/i18n/strings.ts`, kunci `rules.*` dan `dir.*`). Panel site,
  pesan action (`house-rule-actions.ts`) dan test memakai "peraturan".
  Kata "Aturan rumah" tidak muncul lagi di UI (dicek test).
- **Tampilan bersama.** `src/lib/coworking/house-rules-read.ts`
  (`server-only`, bukan `"use server"` — export di file action adalah
  endpoint publik) membaca pilihan tetap + peraturan per site;
  `src/components/site/HouseRulesView.tsx` menampilkannya (chip
  putra/putri/campur dan pasutri hanya untuk hunian, hewan untuk semua;
  peraturan per kategori dengan catatannya).
- **Formulir pendaftaran publik `/daftar/[token]`.** Peraturan site tampil
  di bawah intro (`data-signup-rules`), dengan catatan "dengan mendaftar,
  Anda setuju…" saat formulir buka. Pratinjau di Members ikut menampilkannya.
- **Cetak.** `/site/[id]/peraturan` — lembar A4 (logo, nama, alamat,
  peraturan, tanggal cetak, Powered by), butuh `site.view`. Dengan
  `?reservasi=<id>` jadi **lampiran kontrak**: penyewa, unit, nomor kontrak
  (atau kode booking), dua garis tanda tangan; butuh
  `site.reservations.view` dan reservasinya harus milik site itu (selain
  itu not-found). Tautan dari panel Peraturan dan dari halaman booking.
  Kontrak sendiri tetap dokumen unggahan — lampiran dicetak di sampingnya.
- **Direktori publik `/tempat`** (tautan di footer). Filter: jenis
  (workspace / hunian / jenis site), penghuni (putra/putri/campur),
  pasutri, hewan — persis, "Putri" tidak ikut menampilkan campur; penghuni
  dan pasutri mempersempit ke hunian. Kartu: logo/inisial, header, jenis,
  area, alamat (+ Maps), jam, chip, peraturan (dilipat), tombol "Daftar jadi
  member" ke formulir yang buka. **Tidak menerima booking atau uang**
  (§20.7). Gambar lewat `/api/tempat/[slug]/brand?which=logo|header`, yang
  404 untuk site yang tidak tampil atau tidak aktif.
- Migration **`20261214090000_site_public_listing.sql`**: `sites.listed_publicly
  boolean NOT NULL DEFAULT false`. Alamat gedung di halaman publik keputusan
  operator, jadi opt-in per site: centang "Tampilkan di direktori publik" di
  Detail site (`site.settings`). Semua site lama tetap tidak tampil. Tanpa
  perubahan grant; `/tempat` membaca di server dengan service role dan hanya
  kolom yang ditampilkan.
- Produksi (owner: "Merge"): diterapkan lewat MCP `apply_migration` sebagai
  versi **`20261206152507`**. Sebelum: kolom belum ada, versi terakhir
  `20261206143931`. Sesudah: boolean NOT NULL default false, 0 site tampil;
  RLS `sites` tetap on tanpa policy anon.
- Test: `scripts/test-house-rules-public.js` baru (40 cek: `/daftar` id/en,
  lembar cetak + lampiran, 404 reservasi site lain, filter direktori, route
  gambar menolak site tersembunyi/tutup, toggle opt-in);
  `test-house-rules` 54/54 (istilah baru, id dan en);
  `test-site-isolation` 2415/2415 (tiga halaman `/peraturan` lintas site
  ditambahkan); `test-amenity-types` 34/34;
  `test-member-forms-and-statements` 153/153 — sekalian membetulkan bug
  test lama (konteks dashboard ditutup sebelum dibaca); butuh
  `TELEGRAM_BOT_TOKEN` (dummy) dan `TELEGRAM_BOT_USERNAME=cosystemcobot` di
  env app. `db reset` bersih, `db diff` kosong, tsc bersih.
- System Reference **tidak diubah** (read-only kecuali owner minta). Yang
  perlu diperbarui bila owner setuju: §2 (kolom `sites.listed_publicly`),
  §21 (istilah Peraturan, peraturan di formulir, lembar cetak/lampiran,
  direktori `/tempat` dan route gambarnya), footer/masthead (39 migration,
  terakhir 14 Des).

### Sesi 6 Des 2026 (lanjutan 15, permintaan owner) — aturan rumah (house rules) — **PR #53**

Branch `claude/funny-hamilton-u1nq2q` (dari `main` setelah PR #52).

- Owner: site belum punya house rules sama sekali. Pola sama dengan
  fasilitas (PR #51, #52): standar per kelompok + milik site; yang perlu jadi
  filter publik dibuat pilihan tetap di `sites`.
- Migration **`20261213090000_site_house_rules.sql`**:
  - `sites.occupant_gender` (`male`/`female`/`mixed` = putra/putri/campur,
    NULL = belum ditentukan; di UI hanya untuk hunian) dan `sites.pets_policy`
    (`allowed`/`not_allowed`/`on_request`, NULL = belum ditentukan), serta
    `sites.couples_allowed` (boolean, "pasutri boleh"; NULL = belum
    ditentukan; di UI hanya untuk hunian) — usulan disetujui owner.
  - `house_rules` (vocabulary): `site_id` NULL = standar (migration saja),
    terisi = milik site; `category` (`guests` Tamu & jam, `conduct`
    Ketertiban, `space` Penggunaan ruang, `safety` Keamanan, `other`);
    `audience` workspace/residence/all; label maks 120, unik per site
    (abaikan huruf besar/kecil).
  - `site_house_rules` (site_id, rule_id, `notes` maks 200 — mis. "22.00").
    Berlaku untuk seluruh site saja, tidak per unit.
  - Trigger: aturan tidak bisa pindah site; `site_house_rules` menolak aturan
    milik site lain. RLS on, REVOKE dari anon/authenticated, hanya
    service_role.
  - 34 aturan standar: 12 semua, 8 workspace, 14 hunian — **daftar
    disetujui owner**. Hewan, putra/putri, dan pasutri **bukan** centangan
    (kolom di `sites`).
- `src/lib/actions/house-rule-actions.ts`: `getHouseRules` (site.view),
  `saveSiteHouseRules` (centang + catatan + dua pilihan tetap, satu simpan;
  site.settings), `createHouseRuleType`/`updateHouseRuleType`/
  `deleteHouseRuleType` (site.settings; hapus hanya bila tidak dicentang).
  Aturan site lain = "Not found." sebelum menulis apa pun.
- UI: panel **Aturan rumah** di Dashboard, di bawah Detail site
  (`HouseRulesPanel.tsx`) — tampilan baca untuk semua yang bisa melihat
  dashboard; Ubah dan "Aturan milik site" untuk site.settings. Yang
  ditawarkan = kelompoknya + `all` + milik site + yang sudah dicentang.
- Tes: `scripts/test-house-rules.js` baru (browser + DB) — **51/51**
  (nilai CHECK baru dibuktikan dengan menulis baris, §19.9);
  `test-site-isolation.js` + 8 aksi lintas-site, 5 baris matriks, 2 tabel di
  snapshot B — **2400/2400**; `test-amenity-types` 34/34;
  `check-migration-completeness` OK. Migration diuji dengan
  `npx supabase migration up --local` di atas skema yang sudah ada, lalu
  (setelah kolom pasutri ditambah) `supabase db reset` dari nol + semua tes
  diulang.
- Migration **diterapkan ke produksi sebelum merge** lewat MCP
  `apply_migration` setelah owner setuju, versi **`20261206143931`**.
  Dicek dulu: belum ada objek baru, migration terakhir `20261206141051`.
  Sesudahnya: 12 all / 8 workspace / 14 residence, tiga kolom baru di
  `sites`, RLS on, dua trigger terpasang, anon/authenticated tidak punya
  SELECT dan tidak bisa mengeksekusi fungsi trigger. CHECK dan trigger
  dibuktikan dengan menulis baris di produksi dalam transaksi yang di-ROLLBACK
  (tidak ada data tertinggal).
- **System Reference versi 52** (atas permintaan owner, sebelum merge):
  masthead (38 migration, terakhir 13 Des), §2 (baris `sites` dengan lima tipe
  dan kelompoknya, baris amenities dengan `site_id`/`audience`, dua baris
  baru untuk house rules dan kolom filter, satu baris RLS), §21 (baris
  Dashboard dan Facilities di *The site menu*, bagian baru *House rules*),
  dan footer (schema line + catatan revisi). Sekalian mencatat PR #51 dan #52,
  yang belum tercatat di sana.
- **Belum dibangun (usulan):** tampil di formulir pendaftaran publik
  (`/daftar/...`) dan di kontrak/cetak; filter publik putra/putri/hewan/
  pasutri.

### Sesi 6 Des 2026 (lanjutan 14, permintaan owner) — workspace dan hunian — **PR #52**

Branch `claude/facility-type-add-edit-w8my5s` (dari `main` setelah PR #51).

- Owner: site yang diharapkan = coworking space, kos, coliving, creative hub,
  apartemen sewa. "Bedakan saja batch fasilitas untuk workspace dan
  residence agar simpel."
- Migration **`20261212090000_workspace_residence_types.sql`**:
  - `sites_site_type_check` (DROP lalu ADD, §19.9): `coworking`,
    `creative_hub`, `kos`, `coliving`, `apartment`.
  - `lettable_units_unit_type_check`: + `room` (Kamar), `shared_room_bed`
    (Bed di kamar bersama), `apartment_unit` (Unit apartemen).
  - `amenities.audience` (`workspace` / `residence` / `all`, default `all`).
    8 jenis lama jadi `workspace` (LAN, proyektor, whiteboard, sound system,
    stopkontak, kursi ergonomis, phone booth, printer). Label: "Pantry di
    dalam" → "Dapur / pantry di dalam", "Parkir" → "Parkir mobil" (dicek:
    `parking` belum dicentang di produksi). 20 jenis standar baru: 8 untuk
    semua (parkir motor, satpam 24 jam, akses kartu, akses 24 jam, lift, gym,
    rooftop/outdoor, air minum isi ulang), 2 workspace (loker pribadi,
    workshop), 10 hunian (kamar mandi dalam, water heater, kasur, meja &
    kursi kerja, kulkas, balkon, full furnished, laundry, area jemur, kolam
    renang). Hasil: 25 all, 10 workspace, 10 residence.
- Kelompok tiap tipe site ada di `SITE_TYPES[].group` (`taxonomy.ts`);
  `UNIT_TYPES[].group` sama (ruang acara, lot ritel, kafe, gudang = keduanya).
  Penyaringan hanya tampilan: Facilities menawarkan jenis fasilitas
  kelompoknya + `all` + jenis milik site + **apa pun yang sudah dicentang**;
  form unit menawarkan jenis unit kelompoknya + jenis unit itu sendiri. Ganti
  tipe site tidak menghapus atau mengubah apa pun. Pilihan tipe site di form
  dikelompokkan (optgroup Workspace / Hunian).
- Tes: `test-amenity-types.js` kini 34 cek (nilai CHECK baru dibuktikan
  dengan menulis baris; kos vs coworking; centangan lintas kelompok tetap
  tampil; unit lama tetap bertipe lamanya). `test-site-isolation` 2300/2300,
  `test-bundles` 53/53, `check-migration-completeness` OK.
- **Belum disentuh (perlu keputusan):** istilah coworking di bagian lain
  (Front office "Sewa ruangan", "member", dashboard okupansi kursi), aturan
  hunian (putra/putri, hewan, jam malam), dan `requires_membership` /
  `exclusive_use` yang hanya mengenal tipe workspace — tipe hunian tidak
  wajib member dan eksklusif.
- Migration **diterapkan ke produksi sebelum merge** lewat MCP
  `apply_migration`, versi **`20261206141051`** (kode memilih
  `amenities.audience`). Dicek dulu: `parking` belum dicentang, tipe site/unit
  yang terpakai (coworking; hot_desk, meeting_room, private_room, studio)
  masih valid, kode baru belum terpakai. Sesudahnya: 25 all / 10 workspace /
  10 residence, label baru terpasang, CHECK baru aktif, centangan lama utuh
  (2 gedung, 11 unit).
- Berikutnya (keputusan owner): **house rules** di PR terpisah — pola sama
  dengan fasilitas (standar per kelompok + milik site), plus pilihan tetap
  untuk yang perlu jadi filter (putra/putri/campur, hewan).

### Sesi 6 Des 2026 (lanjutan 13, permintaan owner) — jenis fasilitas bisa ditambah/diedit — **PR #51**

Branch `claude/facility-type-add-edit-w8my5s` (dari `main` setelah PR #50).

- Owner: "buat supaya jenis fasilitas bisa ditambah atau diedit". Sebelumnya
  daftar `amenities` hanya lewat migration dan dipakai bersama semua site.
- Migration **`20261211090000_site_amenity_types.sql`**: `amenities.site_id`
  (NULL = jenis standar untuk semua site, tetap hanya lewat migration; terisi
  = jenis milik site itu). CHECK label tidak kosong, maks 60; unique index
  `(site_id, lower(btrim(label)))` untuk jenis milik site. Trigger:
  `site_id` jenis tidak bisa pindah site; `site_amenities`, `unit_amenities`,
  `site_bundle_amenities` menolak jenis milik site lain. Fungsi helper
  di-REVOKE dari anon/authenticated. Tanpa grant baru.
- Action baru di `amenity-actions.ts` (semua `site.settings`):
  `createAmenityType`, `updateAmenityType`, `deleteAmenityType`. Label tidak
  boleh sama (abaikan huruf besar/kecil) dengan jenis standar atau jenis
  milik site sendiri. Jenis standar ditolak dengan kalimat; jenis site lain
  = "Not found." (§19.6). Hapus hanya bila tidak dipakai di gedung, unit, atau
  paket — pesan menyebut di mana. `getAmenityAssignments` kini hanya membaca
  jenis standar + milik site itu, dengan flag `own`.
- `AMENITY_CATEGORIES`/`AMENITY_CATEGORY_LABEL` pindah ke
  `src/lib/coworking/taxonomy.ts` (file `"use server"` hanya boleh ekspor
  fungsi async).
- UI: tombol **Jenis fasilitas** di panel Fasilitas (Facilities) →
  `AmenityTypeManager.tsx`: tambah (nama + kategori), ubah, hapus jenis
  milik site; daftar jenis standar hanya ditampilkan.
- Tes: `scripts/test-amenity-types.js` baru (16 cek, browser + DB);
  `test-site-isolation.js` ditambah 5 aksi lintas-site dan 3 baris matriks —
  **2300 passed, 0 failed**; `test-bundles.js` 53/53;
  `check-migration-completeness` OK; trigger diuji langsung di Postgres lokal.
- Migration **diterapkan ke produksi sebelum merge** lewat MCP
  `apply_migration`, tercatat sebagai versi **`20261206105502`**
  (`getAmenityAssignments` memilih `site_id` — kode tanpa migration membuat
  Facilities gagal). Diverifikasi: 25 jenis standar, 0 jenis milik site,
  4 trigger terpasang, RLS `amenities` tetap on, `anon` tidak bisa
  mengeksekusi `amenity_usable_at`.
- System Reference: perlu dicatat bahwa vocabulary amenities tidak lagi
  migration-only (jenis milik site) — keputusan owner, tidak diubah di sini.

### Sesi 6 Des 2026 (lanjutan 12, permintaan owner) — poster QR pas satu halaman A4 — **PR #50**

Branch `claude/zen-hypatia-sjdjdc` (dimulai ulang dari `main` setelah PR #49).

- Owner: poster tidak muat satu halaman. Penyebab: cetak memakai
  `min-height: 297mm` tanpa margin, ukuran dalam px layar; font Inter yang
  sebenarnya (cek PR #49 memakai font cadangan) atau nama site dua baris
  mendorongnya ke halaman kedua.
- Kini `.qr-sheet` **tepat 210 × 297 mm** (`overflow: hidden`, padding 16/18/
  12 mm), kolom flex `space-between`, semua ukuran dalam mm/pt: logo 26 mm,
  nama site 28 pt (maks 2 baris), "Daftar jadi member" 18 pt, judul formulir
  11 pt (maks 2 baris), QR 105 mm, langkah 10 pt, tautan 9,5 pt. Layar
  menampilkan lembar yang sama (scroll horizontal di ponsel).
- Dicek: build → CSS dan font Inter hasil build disajikan lewat server HTTP
  lokal, dicetak ke PDF dengan Playwright: **1 halaman** untuk nama pendek dan
  nama/judul sangat panjang; sisa ruang ≥ ~5 cm setelah padding.

### Sesi 6 Des 2026 (lanjutan 11, permintaan owner) — email, media sosial, kontak di Detail Site; logo — **PR #49**

Branch `claude/zen-hypatia-sjdjdc` (dimulai ulang dari `main` setelah PR #48).

- Migration **`20261210090000_site_contact_details.sql`**: `sites.email`
  (CHECK format sederhana `x@y.z`, maks 254), `sites.social_media` dan
  `sites.contact` (teks bebas, maks 2000). Nullable, tanpa backfill, tanpa
  grant baru (sites tetap service_role).
- Detail Site (Dashboard): baris Email (tautan `mailto:`), Akun media sosial
  dan Kontak (lebar penuh, satu per baris); di form: input email, dua
  textarea. `updateSite` memvalidasi email (diubah ke huruf kecil) dan
  panjang teks; `getSite` membaca ketiganya.
- Tes: `test-coworking-admin` mengisi ketiganya lewat form, membaca balik dari
  DB, cek tampilan, dan bahwa DB menolak email tanpa format.
- Migration **diterapkan ke produksi sebelum merge** lewat MCP
  `apply_migration`, tercatat sebagai versi **`20261206084620`**
  (`getSite` memilih kolom baru — kode tanpa migration akan membuat
  Dashboard/Facilities gagal). Diverifikasi: 3 kolom nullable, 3 CHECK,
  belum ada data, RLS `sites` tetap on tanpa policy; grant `anon`/
  `authenticated` sama dengan kolom `sites` lain (bawaan Supabase, tak
  menjangkau baris karena RLS). Pola email dites di Postgres produksi.
  **Tidak diuji lokal** (Docker tidak tersedia). `tsc`, `eslint`,
  `next build`, `check-migration-completeness` lulus; tes browser belum
  dijalankan.
- **PR #49** dibuat dan di-merge atas permintaan owner. System Reference
  diperbarui atas permintaan owner → **versi 51**: masthead/footer (baris
  skema), §2 (kolom `sites`), §21 (*The site menu*: Dashboard dan paragraf
  banner; detail site; *Signup forms*: logo di formulir dan poster), footer.
- **Dashboard saja** (permintaan susulan owner): logo di tepi **kiri-bawah**
  cover dan nama site (+ alamat) di sebelah kanannya — `SiteBanner
  size="dashboard"` menerima `children` (`data-site-cover-title`). Panel lain
  tetap logo di tengah. Di ponsel nama turun ke bawah logo. Tes
  member-forms: cek posisi logo dan judul (1280 px). §21 *The site menu*
  (baris Dashboard, paragraf banner) perlu disesuaikan.
- **Formulir pendaftaran publik & poster QR** (permintaan susulan owner):
  logo site (bulat; inisial bila belum ada) **di tengah** — di formulir
  menumpang tepi bawah foto header; nama site jadi besar (formulir 26–30 px,
  poster 44 px); nama formulir sedikit lebih kecil (formulir `text-lg`;
  poster: "Daftar jadi member" 40→28 px, judul formulir `text-base`). Poster:
  logo 24×24 (Tailwind), padding `py-12`; dicek dengan render statis +
  CSS hasil build: tetap **satu halaman A4** (~3,5 cm sisa). `initials()`
  dipindah ke `src/lib/coworking/initials.ts` (dipakai banner, formulir,
  poster). Tes member-forms: logo & nama site di poster dan formulir publik.

### Sesi 6 Des 2026 (lanjutan 10, permintaan owner) — Detail site di Dashboard, denah di Facilities — **PR #48**

Branch `claude/zen-hypatia-sjdjdc` (dimulai ulang dari `main` setelah PR #47
di-merge). Tanpa migration.

- **Detail site** (nama, tipe, area, status, pemilik, alamat, peta, jam
  operasional, metode bayar, catatan) pindah dari Facilities ke **Dashboard**,
  di bagian bawah. `SiteDetailForm` dipindah ke `src/app/site/[id]/`; tetap
  read-only sampai "Ubah" (`site.settings`); daftar pemilik hanya untuk
  superadmin.
- **Facilities** kini dibuka dengan bagian **Denah** (`data-panel=
  "facility-floor-plans"`): denah yang diunggah di Back office › Foto & Denah
  tampil besar dengan keterangannya; tombol "Tambah denah"/"Kelola denah" ke
  Foto & Denah untuk `site.settings`; kosong → placeholder. Unggah tetap di
  Foto & Denah (satu tempat).
- Tes disesuaikan: `test-coworking-admin` (Detail site di dashboard, denah di
  Facilities), `test-pricing` (metode bayar diubah di dashboard),
  `test-member-forms-and-statements` (denah tampil di Facilities). `tsc`,
  `eslint`, `next build` lulus; **tes browser belum dijalankan** (Docker tidak
  tersedia di session ini).
- **PR #48** dibuat dan di-merge atas permintaan owner. System Reference
  diperbarui atas permintaan owner → **versi 50**: §21 *The site menu*
  (baris Dashboard dan Facilities, paragraf letak detail site), footer.

### Sesi 6 Des 2026 (lanjutan 9, permintaan owner) — banner site di semua panel, logo bulat — **PR #47**

Branch `claude/zen-hypatia-sjdjdc`. Tanpa migration.

- Session ini mula-mula mengerjakan permintaan yang sama dengan PR #46 secara
  paralel; setelah #46 ter-merge, branch ini dibangun ulang di atas `main`
  (versi #46 yang sudah dites dipakai) dan hanya membawa permintaan baru:
- **Placeholder logo bulat**, bukan kotak: di Foto & Denah (slot logo) dan di
  banner (inisial site dalam lingkaran).
- **`SiteBanner`** (`src/components/site/SiteBanner.tsx`, `data-site-cover`):
  foto header sebagai cover, logo bulat di **tengah** tepi bawahnya. Dipakai
  di Dashboard (cover lebih tinggi, nama site besar di tengah di bawahnya,
  tautan "Tambah …" ke Foto & Denah untuk `site.settings` tetap ada) dan di
  Front office, Member, Facilities, Kalender, Finance, Folio, Staff, Prices,
  Foto & Denah, profil member, team, folio per member — di sana **tanpa**
  nama site besar; judul panel ("Front office", "Facilities", …) di bawah
  banner. Facilities tidak lagi punya logo kecil di judul dan foto header
  sendiri. Tagihan cetak dan poster QR A4 tidak diubah (dokumen cetak).
- `getSiteBrand()` baru di `site-photo-actions.ts` (logo/header/hero saja,
  cek `site.view` — semua peran site memilikinya).
- Tes: `test-member-forms-and-statements` bagian D + cek banner & judul di
  `/front-office`, `/members`, `/facilities`. **Tes browser belum dijalankan**
  — Docker tidak bisa dijalankan di session ini; `tsc`, `eslint`, `next
  build` lulus.

### Sesi 6 Des 2026 (lanjutan 8, permintaan owner) — "Foto & Denah" di Back office, foto di form unit/fasilitas, dashboard baru — **PR #46**

Branch `claude/sharp-knuth-xhw8z1`. Permintaan owner (2 butir): (1) form
Foto & Denah jadi submenu sendiri di Back office; khusus foto unit dan
fasilitas, unggahnya di dalam form buat/ubah unit dan fasilitas; (2) layout
dashboard baru yang menampilkan foto header, logo, dan foto utama (hero).
**Tanpa migration** — skema `site_photos`/`sites.*_key` dari PR #45 cukup.

- **Menu baru `/site/[id]/photos` "Foto & Denah"** (Back office, di bawah
  Prices; `SITE_PAGES` di `src/lib/nav/menu.ts`, ikon `photo_library`).
  Halaman dan menu mensyaratkan **`site.settings`** (owner, superstaff,
  back_office, superadmin, `sites.operate_all`; bukan front office/finance).
  Isinya logo, foto header, foto utama, denah — `SitePhotosManager` dipindah
  dari `facilities/` ke `photos/` dan dipangkas ke empat itu.
- **Facilities** tidak lagi punya bagian "Foto & denah"; tinggal tautan ke
  halaman baru (untuk yang punya `site.settings`).
  - **Form unit** (buat & ubah, `UnitManager`): blok "Foto unit · n/12".
    Ubah → foto langsung terunggah. Buat → foto ditahan di browser
    (pratinjau bergaris putus-putus) dan dikirim setelah unit tercipta;
    untuk itu **`createUnit` kini mengembalikan `{ id }`**. Baris unit
    menampilkan foto pertama + jumlahnya (terlihat juga oleh front office).
  - **Form fasilitas gedung** ("Seluruh gedung" → Ubah, `AmenityManager`):
    "Foto fasilitas" untuk tiap fasilitas yang dicentang. Yang sudah
    tersimpan → langsung terunggah; yang baru dicentang → ditahan, dikirim
    setelah "Simpan fasilitas" (FK `site_amenities` mensyaratkan fasilitasnya
    tersimpan dulu). Mencentang-lepas fasilitas berfoto memunculkan
    peringatan bahwa fotonya ikut terhapus. Di luar mode ubah, galeri foto
    per fasilitas tampil di bawah chip.
  - Komponen bersama: `src/components/site-photos/PhotoParts.tsx` (`Pick`
    kini bisa banyak file sekaligus, `Thumbs`, `PhotoField`, `flushQueue`).
  - Aksi server tidak berubah (`site-photo-actions.ts`): izin per jenis tetap
    (unit `site.units`, fasilitas & denah `site.settings`).
- **Dashboard site** (`/site/[id]`): sampul — foto header sebagai banner
  `rounded-3xl`, logo `rounded-3xl` menumpang di tepi bawah banner di samping
  nama + alamat; di bawahnya foto utama (kiri, 5/11) berdampingan dengan
  kartu angka (kanan). Tanpa header: gradien `brand-soft → cream-2`; tanpa
  logo: inisial nama site di kotak `brand`; tanpa hero: kartu angka selebar
  penuh seperti dulu. Bagi pemegang `site.settings`, chip "Tambah …" di
  banner menunjuk ke Foto & Denah selama ada yang belum diisi.
- Tes (DB lokal baru, `supabase db reset`): `test-member-forms-and-statements`
  145/0 (bagian D ditulis ulang: halaman Foto & Denah, unggah di form unit
  lama & baru, fasilitas lama & baru dicentang, front office 404 di
  `/photos`, sampul dashboard), `test-site-isolation` 2239/0 (+`/photos` di
  matriks halaman, sidebar, dan lintas site), `test-coworking-admin` lulus,
  `test-members-ui` lulus, `test-coworking-extras-ui` lulus,
  `test-front-office-booking` 81/0, `test-pricing` 46/0. `test-admin-nav`
  686/2: dua cek "listing data on /admin" (dashboard marketplace, tidak
  disentuh perubahan ini) gagal — belum dicek apakah juga gagal di `main`.
- **Selesai**: **PR #46** dibuat dan di-merge atas permintaan owner ("buat
  pr, update reference, dan merge").
- System Reference diperbarui atas permintaan owner → **versi 48**: §21
  *The site menu* (baris Dashboard — sampul; Facilities — foto di form unit
  dan fasilitas; baris baru Back office › Foto & Denah, `site.settings`),
  §21 *Usernames, Telegram and site images* (butir Site images), dan catatan
  revisi di footer. Masthead tidak berubah (tanpa migration); §20.6 tidak
  dicek ulang.

### Sesi 6 Des 2026 (lanjutan 7, permintaan owner) — Telegram untuk undangan/tagihan/pengingat, login username, foto site — **PR #45**

Branch `claude/happy-franklin-e9z3ub`. Permintaan owner (8 butir): undangan,
tagihan dan pengingat lewat Telegram (WhatsApp ditinggalkan); login bisa
dengan username; username + password di formulir pendaftaran member; istilah
"grup" jadi "team"; foto profil member; logo + foto header per site; foto
tiap unit dan fasilitas; gambar denah.

Migration **`20261209090000_usernames_photos_telegram.sql`** (diuji lokal
dengan `supabase db reset`; **diterapkan ke produksi** sebelum merge lewat
MCP `apply_migration`, tercatat sebagai versi `20261206052200`; diverifikasi:
7 kolom baru ada, RLS on di `site_photos`, tidak ada grant ke anon/
authenticated, `folio_statement_sends` kosong saat itu):

- `users.username` (CHECK `^[a-z][a-z0-9_.]{2,29}$`, unique). Hanya
  service_role yang menulis (tidak ada policy UPDATE; dites: user login
  tidak bisa mengubah username sendiri lewat API).
- `site_member_applications.username`, `.password_hash` (CHECK bcrypt
  `$2a/b/y$`). Password **tidak pernah disimpan**, hanya hash bcrypt
  (`bcryptjs`, dependensi baru); saat diterima, hash diberikan ke
  `auth.admin.createUser({ password_hash })` lalu dikosongkan; ditolak →
  dikosongkan juga.
- `folio_statement_sends`: channel boleh `telegram` (baris `whatsapp` lama
  tetap sebagai riwayat), kolom `purpose` (`statement`/`reminder`), indeks
  `auto_once` kini per folio+bulan+kanal+purpose, CHECK `auto_month` boleh
  email atau telegram.
- `sites.logo_key`, `sites.header_key`, `sites.hero_key` (foto utama/hero,
  mis. eksterior — permintaan susulan owner di sesi yang sama, dimasukkan ke
  migration ini karena waktu itu belum di produksi); tabel baru **`site_photos`** (kind
  `unit`/`amenity`/`floor_plan`, caption, FK komposit ke unit site yang sama
  dan ke `site_amenities(site_id, amenity_id)` — `ON DELETE CASCADE`, jadi
  mencabut fasilitas dari site ikut menghapus fotonya). RLS on, service_role
  saja.

Kode:

- **Login username**: `signInWithEmail` menerima email atau username
  (`src/lib/auth/username.ts`, dicari ke email di server); username tak
  dikenal dijawab sama dengan password salah ("Invalid login credentials").
  Form `/auth/login`, LoginModal, `/admin-login`: "Email atau username".
- **Formulir pendaftaran**: fieldset "Akun untuk masuk" (username, password,
  ulangi password — wajib). Server: format, min 8/maks 72, username yang
  sudah dipakai akun lain ditolak. Terima: akun baru langsung aktif
  (email_confirm) dengan password pilihannya + username; email yang sudah
  punya akun → password lama tetap, catatan tampil ke staf. "Nomor WhatsApp"
  jadi "Nomor telepon".
- **Tambah member (staf)**: foto profil, username, password (opsional; hanya
  untuk akun baru). Profil member: username bisa diubah staf (hanya member
  biasa, bukan staf/pemilik). Daftar member: avatar foto + @username.
- **Team**: semua label "grup/Grup" di UI member, membership, folio, formulir,
  dan pesan error jadi "team/Team". URL tetap `/members/grup/...` dan
  `?tab=grup`; nama tabel/kolom tidak berubah.
- **Telegram** (`src/lib/telegram/bot.ts`, `share.ts`): bot @cosystemcobot
  mengirim `sendMessage` ke member yang menghubungkan Telegram (telegram_id
  terverifikasi); selain itu tautan `t.me/share/url` yang dikirim staf sendiri
  (dicatat `prepared`). `TELEGRAM_DELIVERY=log` hanya untuk tes lokal.
  - Halaman tagihan: pilih "Tagihan ini"/"Pengingat pembayaran", tombol Email
    dan "Telegram (bot)"/"Bagikan ke Telegram". **Tombol WhatsApp dihapus.**
  - Cron: `send-folio-statements` (tgl 1–7) kini email **dan** Telegram bot;
    langkah baru **`send-folio-reminders`** (tgl 15–21 WIB): folio yang masih
    terutang dikirimi pengingat lewat email + bot. Sekali per folio/bulan/
    kanal. Sakelar "otomatis" per site berlaku untuk keduanya.
  - Undangan staf: dikirim lewat **email** (centang, default on; Resend,
    `deliverEmail` dipindah ke `src/lib/email/deliver.ts`) + tombol "Kirim
    lewat Telegram"; field No. WhatsApp dihapus. Formulir pendaftaran: tombol
    "Bagikan ke Telegram" di samping Kode QR.
  - Undangan **pemilik properti** (`/admin/owners`, marketplace lama) masih
    WhatsApp — di luar coworking, tidak diubah.
- **Foto site** (`site-photo-actions.ts`, bucket R2 privat
  `site-photos/<site>/`, dibaca lewat `/api/site/[id]/photo?brand=logo|header|hero` / `?photo=`
  dengan cek `site.view`): Facilities punya bagian "Foto & denah" — logo &
  header & foto utama/hero (`site.settings`; hero 16:9, maks 1920 px), denah dengan keterangan (`site.settings`), foto per
  unit (`site.units`), foto per fasilitas gedung (`site.settings`); maks 12
  per target; diperkecil di browser (logo 512 px, header 1600, denah 1800,
  foto 1400). Dashboard site menampilkan logo + header + hero (di kanan nama site);
  Facilities logo + header; formulir publik `/daftar/[token]` logo + header
  (hero sebagai gantinya bila header kosong), lewat
  `/api/daftar/[token]/brand?which=` (token hanya membuka logo/header/hero
  site itu).
- Tes (diulang setelah hero ditambahkan, DB lokal baru): `test-member-forms-and-statements` 133/0,
  `test-site-isolation` 2217/0. Sebelumnya: `test-member-forms-and-statements` 129/0 (+bagian D: username/password,
  login username, Telegram bot & share, pengingat, foto site & rutenya),
  `test-site-isolation` 2200/0 (+aksi Telegram & foto, rute foto lintas
  site, `site_photos` di snapshot B), `test-member-groups` 32/0 (teks team),
  `test-members-ui` 63/0, `test-folio` 42/0, `test-staff-permissions` 612/0,
  `test-login-no-js` 22/0, `test-account-redirect` 45/0.
  `test-language-switch` 106/2: dua cek footer "Syarat & Ketentuan" gagal
  karena `page.content()` menulis `&amp;` — bug tes lama, tidak terkait.
- **Selesai**: migration di produksi (versi `20261206052200`), **PR #45**
  dibuat dan di-merge atas permintaan owner ("buat pr, update reference, dan
  merge").
- **Belum**: foto yang terlepas karena fasilitas dicabut tetap di bucket
  (yatim, privat); member lama menghubungkan Telegram dari akunnya sendiri.
- System Reference diperbarui atas permintaan owner → **versi 47**: masthead
  (34 migration), §2 (`site_photos`, kolom username/gambar site, `purpose` &
  kanal Telegram, baris RLS), §17 (langkah 8 `send-folio-reminders`, kini
  sepuluh langkah), §21 (bagian baru *Usernames, Telegram and site images*;
  *Member folios* dan *Signup forms*: Team, Telegram), footer.

### Sesi 6 Des 2026 (lanjutan 6, permintaan owner) — tombol "Hubungkan Telegram" — PR #44

Catatan PR #44 (permintaan owner "migrasi, PR, update reference, merge"):
lanjutan 1–6 di bawah masuk satu PR. **System Reference versi 46** (atas
permintaan owner, sebelum merge): §2 (kolom baru, di baris
`site_member_applications`), §21 *Signup forms and the approval queue* (data
standar, lalu butir pratinjau, grup, foto, Telegram, Powered by), masthead
(33 migration), baris skema dan catatan revisi di kaki. Bagian lain tidak
diubah; §20.6 tidak dicek ulang.

Owner membuat bot **@cosystemcobot**; sesuai panduan di session, owner sudah
`/setdomain www.cosystem.co` di BotFather dan menyimpan `TELEGRAM_BOT_TOKEN`
dan `TELEGRAM_BOT_USERNAME` di Vercel (nilai token tidak pernah lewat chat).

- Kolom `telegram_id bigint` (CHECK > 0) di `site_members` dan
  `site_member_applications`, masuk migration `20261208090000` yang sama
  (diuji ulang dari nol, di-rollback; diterapkan ke produksi bersama PR #44).
- `src/lib/telegram/login.ts`: `verifyTelegramLogin` — HMAC-SHA-256 dengan
  kunci SHA-256(token bot) atas data_check_string (field terurut kecuali
  `hash`), `timingSafeEqual`, `auth_date` maks 24 jam (orang bisa lama mengisi
  formulir) dan tidak di masa depan > 5 menit. `telegramBotUsername()` null
  bila salah satu env kosong → tombol tidak dirender.
- `src/components/member-forms/TelegramConnect.tsx`: memuat
  `telegram.org/js/telegram-widget.js?22` (`data-request-access=write`, supaya
  bot boleh mengirim pesan ke member nanti); callback global
  `__cosystemTelegramAuth`. Setelah terhubung: lencana "Terhubung: @nama" +
  Lepas; payload dikirim di hidden field `telegram_auth` dan **diverifikasi
  ulang di server** saat formulir dikirim. Kolom ketik username tetap ada
  bila belum terhubung. Jebakan yang ditemukan: React memakai ulang `<div>`
  yang sama untuk dua keadaan sehingga cleanup widget mengosongkan lencana —
  diperbaiki dengan `key` berbeda.
- Terima: id + username terverifikasi ikut ke member; koneksi terverifikasi
  menggantikan username ketikan, tidak sebaliknya. Profil: lencana
  "Terverifikasi"; staf mengganti username → `telegram_id` dikosongkan.
- Hanya berfungsi di `www.cosystem.co` (domain bot). Di lokal/preview script
  Telegram tidak tampil atau menulis "bot domain invalid"; uji lokal
  memanggil callback dengan payload yang ditandatangani token uji
  (`TELEGRAM_BOT_TOKEN` palsu di env lokal).
- Tes `test-member-forms-and-statements` 93/0 (+4: script widget untuk
  @cosystemcobot dengan izin kirim, login terverifikasi tersimpan, tanda
  tangan token lain ditolak, login 2 hari ditolak), `test-site-isolation`
  2068/0, `test-members-ui` 63/0.
- Belum: kirim tagihan/pengingat lewat bot (ID sudah tersimpan); member yang
  sudah ada menghubungkan Telegram dari halaman akunnya sendiri.

### Sesi 6 Des 2026 (lanjutan 5, permintaan owner) — akun Telegram di data dasar

Permintaan owner: akun Telegram, atau tombol konek ke akun Telegram, di data
dasar. Yang dibuat: **kolom username Telegram** (opsional).

- Kolom `telegram` (CHECK `^[A-Za-z][A-Za-z0-9_]{4,31}$`, tanpa @) di
  `site_members` dan `site_member_applications` — dimasukkan ke migration
  `20261208090000` yang sama (belum pernah diterapkan di produksi, jadi
  diubah di tempat; diuji dari nol dalam transaksi yang di-rollback).
- `parseTelegram` (`member-forms.ts`) menerima "@nama", "nama", "t.me/nama",
  "https://t.me/nama" dan menyimpan "nama"; selain itu ditolak "Username
  Telegram tidak valid".
- Formulir publik (di samping media sosial), antrean ("@nama"), terima →
  ikut ke member (isi yang kosong), profil member: bisa diubah staf, dan
  tombol **Chat** ke `https://t.me/<nama>`.
- **Tombol "Hubungkan Telegram" (Telegram Login Widget) belum dibuat**: butuh
  bot Telegram milik owner (BotFather → token, `/setdomain cosystem.co`) dan
  env token bot di Vercel; hasilnya username + ID Telegram yang terverifikasi
  (ID diperlukan bila nanti mau kirim notifikasi/tagihan lewat bot).
- Tes `test-member-forms-and-statements` 89/0 (+4).

### Sesi 6 Des 2026 (lanjutan 4, permintaan owner) — "Managed by" jadi "Powered by"

Permintaan owner: ganti "managed by cosystem" jadi "powered by cosystem".
Komponen di-rename `ManagedBy` → `src/components/brand/PoweredBy.tsx`
(`data-powered-by`); dipakai di `/daftar/[token]` dan poster QR. Tampilan
lain sama. Tes `test-member-forms-and-statements` 85/0.

### Sesi 6 Des 2026 (lanjutan 3, permintaan owner) — data standar tambahan di formulir pendaftaran

Permintaan owner: data standar formulir ditambah nama panggilan (wajib),
tahun lahir (wajib), grup (dropdown dari grup yang sudah terdaftar), akun
media sosial, foto profil.

- Migration `20261208090000_member_signup_more_fields.sql` (diterapkan ke
  produksi lewat MCP `apply_migration` sebelum merge PR #44, tercatat sebagai
  versi `20261206035907`; isi final termasuk `telegram` dan `telegram_id`.
  Diverifikasi: 12 kolom baru, FK grup, RLS tetap on, tanpa grant ke
  `anon`/`authenticated`): `site_members` + `site_member_applications` dapat `nickname`,
  `birth_year` (smallint, CHECK 1900–2100), `social_media`, `photo_key`;
  aplikasi juga `group_id` (FK komposit ke grup site yang sama,
  `ON DELETE SET NULL (group_id)`). Semua nullable; tidak ada grant/fungsi
  baru, RLS tabel tetap.
- Formulir publik: nama panggilan & tahun lahir wajib (dicek juga di server:
  tahun 1900–tahun ini), dropdown grup hanya grup **aktif** site ini (nama
  saja; grup site lain ditolak "Grup tidak dikenal"), media sosial teks
  bebas, foto opsional. **Catatan privasi:** nama grup terlihat oleh siapa pun
  yang membuka tautan formulir.
- Foto: diperkecil di browser (`src/lib/client/compress-photo.ts`, maks 800 px,
  JPEG) sebelum dikirim, jadi tetap di bawah batas body server action 1 MB;
  server cek ukuran (≤ 900 KB) dan tipe dari byte awal (JPG/PNG/WebP), simpan
  di **bucket R2 privat** `member-photos/<site>/<uuid>.<ext>`
  (`src/lib/coworking/member-photos.ts`). Dibaca hanya lewat
  `/api/site/[id]/member-photo?member=|application=` (`site.members.view`,
  baris dicari bersama site → lain site 404), yang menjawab presigned URL
  15 menit. `PRIVATE_STORAGE=local` menyimpan di `.local-private/`
  (di-gitignore) — **hanya untuk tes lokal, jangan diset di produksi**.
- Antrean: menampilkan foto, panggilan, tahun lahir, grup, media sosial.
  Terima: semua ikut ke member baru dan member dimasukkan ke grup yang dipilih
  (kalau grup masih aktif); member yang sudah ada hanya diisi yang kosong,
  termasuk grup (tidak dipindah dari grup lain).
- Profil member: foto, nama panggilan, tahun lahir, media sosial; staf
  (`site.members`) bisa mengubahnya, termasuk mengganti/menghapus foto (foto
  lama dibuang kalau tidak dipakai aplikasi mana pun).
- Tes: `test-member-forms-and-statements` 85/0 (+22), `test-site-isolation`
  2068/0 (+rute foto), `test-members-ui` 63/0, `test-member-groups` 32/0.
  Dev dep `pngjs` dipakai juga untuk membuat foto uji.
- Belum: menghapus foto aplikasi yang ditolak dari bucket; foto belum tampil
  di daftar member (hanya di profil dan antrean).
- System Reference **tidak** diubah; bagian terdampak bila owner mau: §2
  (kolom baru), §21 *Site members* dan *Signup forms and the approval queue*
  (data baru, foto di bucket privat dan rutenya).

### Sesi 6 Des 2026 (lanjutan 2, permintaan owner) — logo Cosystem dikecilkan di halaman yang dilihat member

Permintaan owner: di formulir pendaftaran dan poster QR yang dilihat member,
logo Cosystem jangan terlalu menonjol — cukup kecil di bawah, "managed by
[logo]".

- Komponen baru `src/components/brand/ManagedBy.tsx`: "Managed by" + `Logo`
  tinggi 13 px, opasitas 70%, teks `text-ink-3` 11 px. Logo tetap komponen
  `Logo` (DESIGN.md §5: jangan mengganti logo dengan teks).
- `/daftar/[token]`: logo besar di atas dihapus; `ManagedBy` di paling bawah,
  setelah catatan penyimpanan data. Nama site tetap jadi kicker kartu.
- Poster QR: logo 30 px di atas dihapus; nama site naik jadi baris pertama
  (`text-sm`); `ManagedBy` di bawah poster. Cetak tetap satu halaman A4.
- Tes: `test-member-forms-and-statements` 63/0 (+2: di poster dan di formulir
  publik logo Cosystem hanya muncul sekali, di dalam `ManagedBy`).
- Tanpa migration. System Reference **tidak** diubah (tidak ada bagian yang
  menjelaskan letak logo; butir poster QR di §21 menyebut isi poster —
  "logo" tidak disebut, jadi tetap benar).

### Sesi 6 Des 2026 (lanjutan, permintaan owner) — pratinjau formulir sebelum disimpan

Permintaan owner: saat membuat formulir, draft-nya bisa dilihat sebelum
disimpan.

- Pembuat formulir (tab Formulir, buat/ubah) kini punya panel **Pratinjau**
  "Belum disimpan" di sebelahnya (layar lebar, ≥ xl) atau di bawahnya
  (layar sempit), yang ikut berubah saat mengetik: judul, pengantar,
  status (dibuka/ditutup), pertanyaan tambahan dan pilihannya.
- Pratinjau memakai komponen yang sama dengan halaman publik `/daftar/[token]`
  (`SignupCard`/`SignupForm`, dipindah ke
  `src/components/member-forms/SignupForm.tsx`), jadi tampilannya tidak bisa
  menyimpang. Dalam mode `preview` tombol Kirim hanya menjalankan pemeriksaan
  isian browser dan menulis "tidak dikirim"; tanpa honeypot; tidak memanggil
  server. Panel berada di luar `<form>` pembuat (form tidak boleh bersarang).
- Tanpa migration, tanpa action baru.
- Tes: `test-member-forms-and-statements` 61/0 (+5: judul, pertanyaan dan
  pilihan draft tampil, tanpa honeypot, coba kirim → "tidak dikirim", tidak
  ada formulir tersimpan), `test-site-isolation` 2058/0.
- System Reference **tidak** diubah; bagian terdampak bila owner mau: §21
  *Signup forms and the approval queue* (butir "The form").

### Sesi 6 Des 2026 (permintaan owner) — kode QR formulir pendaftaran untuk resepsionis — PR #43

Permintaan owner: kode QR untuk formulir pendaftaran member, untuk dipasang
di resepsionis.

- Halaman baru `/site/[id]/members/formulir/[formId]/qr`
  (`site.members.view`, formulir dicari bersama `site_id` → site lain
  not-found): poster A4 siap cetak — logo, nama site, "Daftar jadi member",
  judul formulir, QR, tiga langkah, tautan teks. Tombol "Cetak / simpan PDF"
  (satu halaman A4, margin 0) dan "Unduh PNG" (1200 px, untuk desainer).
  Formulir yang ditutup memberi peringatan (tidak ikut tercetak).
- Tombol **Kode QR** di tiap formulir pada tab Formulir.
- QR berisi `NEXT_PUBLIC_SITE_URL` + `/daftar/<token>` (cadangan: host
  request), level koreksi M. Tanpa migration.
- Dependensi baru: `qrcode` (MIT); dev: `@types/qrcode`, `jsqr`, `pngjs`
  (tes mendekode PNG kembali ke tautan).
- Tes: `test-member-forms-and-statements` 56/0 (+4: tautan, kode tergambar,
  tanpa peringatan, PNG terdekode = tautan), `test-site-isolation` 2058/0
  (halaman QR site B ditolak untuk orang site A, dua pola URL).
- **System Reference versi 45** (atas permintaan owner, sebelum merge
  PR #43): satu butir di §21 *Signup forms and the approval queue* (poster
  QR), masthead (revisi 6 Des), catatan kaki. Tanpa migration.

### Sesi 5 Des 2026 (sore, permintaan owner) — formulir member, folio grup massal, kirim tagihan — PR #42

Permintaan owner: (1) member mengisi datanya sendiri lewat formulir khusus dan
langsung tercatat di database site itu; (2) membership grup ke folio
perusahaan secara massal (sebelumnya satu per satu dari profil member);
(3) tagihan dikirim otomatis lewat email atau WA (sebelumnya hanya cetak/PDF).
Keputusan owner (lewat pertanyaan di session): formulir = **data standar +
pertanyaan tambahan yang dibuat site**; isian **masuk antrean, staf
menerima/menolak**; WA = **email otomatis + tombol WA** (pesan wa.me siap
kirim, tanpa API/biaya baru); jadwal = **bulanan + tombol manual**.

Migration (keduanya diterapkan ke produksi lewat MCP `apply_migration`
sebelum merge PR #42, tercatat sebagai versi `20261205222642` dan
`20261205222720`; diverifikasi: RLS on, tanpa grant ke `anon`/`authenticated`,
fungsi baru hanya `service_role`. Tidak mengganti fungsi lama, jadi tidak
perlu cek md5):

- `20261207090000_member_signup_forms.sql`: `site_member_forms` (judul,
  pengantar, `fields` jsonb, `public_token` acak, buka/tutup) dan
  `site_member_applications` (data standar sebagai kolom, jawaban sebagai
  snapshot berlabel, status pending/approved/rejected, `site_member_id`
  setelah diterima; satu pending per formulir+email). FK komposit ke site yang
  sama; RLS on, service_role saja.
- `20261207100000_group_folio_bulk_and_statement_sends.sql`:
  fungsi `charge_group_memberships_to_folio(group, ids[], actor)` — memanggil
  `charge_membership_to_folio` per membership dalam satu transaksi (semua atau
  tidak sama sekali; batas kredit grup dihitung kumulatif; membership yang
  gagal disebut di DETAIL); tabel `folio_statement_sends` (kanal email/whatsapp,
  auto/manual, periode, penerima, jumlah, token tautan publik 32 byte, berlaku
  90 hari, status sending/sent/failed/prepared; indeks unik "sekali per folio
  per bulan" untuk kiriman otomatis yang diklaim sebelum email dikirim);
  kolom `sites.folio_statement_auto` (default **true**).

Kode:

- **Formulir**: `member-form-actions.ts` (kelola formulir, antrean, terima/
  tolak; `submitMemberApplication` publik dengan honeypot, batas 60/jam per
  formulir), `lib/coworking/member-forms.ts` (definisi & validasi pertanyaan),
  `lib/coworking/member-user.ts` (cari/buat akun per email — dipakai juga oleh
  `addSiteMember`). Halaman publik `/daftar/[token]` (tanpa login, noindex).
  Tab baru **Member › Formulir** (pembuat formulir, tautan untuk disalin,
  antrean "Menunggu ditinjau" dengan jawaban, riwayat). Menerima = akun
  dicari/dibuat per email lalu jadi member (yang sudah member hanya ditautkan,
  hanya kolom kosong yang diisi). Profil member menampilkan "Data formulir".
- **Folio grup massal**: form "Buat membership" di halaman grup punya pilihan
  "Tagihkan ke folio grup"; tabel membership grup punya tombol "Tagihkan ke
  folio grup" untuk yang belum lunas (chip "Di folio"). Aksi
  `chargeGroupMembershipsToFolio` (`site.members`, sama dengan satu per satu).
- **Kirim tagihan**: `lib/coworking/folio-read.ts` (baca folio tanpa cek
  akses — dipindah dari `folio-actions.ts`), `lib/coworking/folio-statements.ts`
  (email Resend, teks WA, token), `statement-actions.ts`. Halaman tagihan
  staf: panel "Kirim tagihan ini" (Email / WhatsApp, riwayat; hanya
  `site.billing`). Halaman publik `/tagihan/[token]` (angka dibaca ulang
  sampai hari ini). Halaman Folio: sakelar "Kirim tagihan otomatis".
  Cron harian langkah baru `send-folio-statements` (setelah
  `post-folio-membership-months`): tanggal 1–7 tiap bulan (WIB), folio yang
  terutang dikirimi tagihan bulan lalu s/d hari ini ke email member / PIC grup.
  Lembar tagihan dipindah ke `components/folio/StatementSheet.tsx`.
- ⚠ **Pengirim email**: env baru `BILLING_EMAIL_FROM` (opsional). Default-nya
  `Cosystem <onboarding@resend.dev>` seperti kode lain — alamat itu **hanya
  mengirim ke pemilik akun Resend**. Supaya tagihan sampai ke member, domain
  `cosystem.co` harus diverifikasi di Resend (SPF/DKIM lewat DNS Cloudflare)
  dan `BILLING_EMAIL_FROM` diset, mis. `Cosystem <tagihan@cosystem.co>`. Sampai
  itu, kiriman tercatat **gagal** dengan alasannya — tidak pernah "terkirim"
  palsu. `EMAIL_DELIVERY=log` hanya untuk tes lokal.
- Tes: `test-member-forms-and-statements` baru (52/0). `test-site-isolation`
  +18 baris lintas site, +8 baris matriks, snapshot B memuat tabel baru.
  Hasil (DB lokal baru, build produksi, `EMAIL_DELIVERY=log`):
  `test-site-isolation` 2048/0, `test-folio` 42/0, `test-member-groups` 32/0,
  `test-members-ui` 63/0, `test-staff-permissions` 613/0,
  `test-member-forms-and-statements` 52/0. (`member-groups` dan `members-ui`
  butuh `scripts/seed-test-admin.js` lebih dulu di DB baru.)
- PR #42; migration sudah di produksi (lihat di atas).
- **Belum** (sebagian beres 7 Des 2026, lihat sesi itu): verifikasi domain `cosystem.co` di Resend dan set env
  `BILLING_EMAIL_FROM` di Vercel — sampai itu, email tagihan ke selain pemilik
  akun Resend tercatat *failed* (tombol WA tetap jalan).
- **System Reference versi 44** (atas permintaan owner, sebelum merge PR #42):
  §2 (tiga tabel baru + `sites.folio_statement_auto`, baris RLS), §17 (langkah
  ke-7 `send-folio-statements`, kini sembilan langkah), §20.7 (folio grup
  massal ditolak di site pihak ketiga), §21 (*Member folios*: folio grup
  massal & kirim tagihan; bagian baru *Signup forms and the approval queue*),
  masthead (32 migration), catatan kaki. §13 tidak diubah (fungsi massal hanya
  membungkus `charge_membership_to_folio`, posting jurnal tidak berubah).

### Sesi 5 Des 2026 (lanjutan, permintaan owner) — paket bundling: banyak komponen, rincian HPP — PR #41

Permintaan owner: saat membuat paket, (1) tampilkan rincian perhitungan HPP;
(2) unit, fasilitas, barang dan jasa bisa lebih dari satu; (3) HPP tambahan
bisa lebih dari satu, dengan field keterangan dan angka yang jelas terpisah.
Keputusan owner (via pertanyaan di session): paket multi-unit dijual dengan
**jadwal per unit** (satu booking per unit, harga paket dibagi menurut harga
normal tiap unit, satu unit penuh → seluruh paket ditolak); fasilitas =
**amenity site** (termasuk dalam paket, tidak dibooking, boleh ber-HPP).

Migration `20261206090000_bundle_components.sql` (**diterapkan ke produksi**
lewat MCP `apply_migration` sebelum merge PR #41, tercatat sebagai versi
`20261205110056`; backfill memindahkan 2 paket berunit, 0 baris biaya; tidak
mengganti fungsi lama, jadi tidak perlu cek md5):

- Tabel baru (RLS on, service_role saja): `site_bundle_units` (unit + lama
  jam/hari, FK komposit ke unit site yang sama + trigger cek site paket),
  `site_bundle_amenities` (amenity + HPP per paket), `site_bundle_costs`
  (keterangan wajib + jumlah > 0).
- Backfill: `site_bundles.unit_id/unit_qty` → `site_bundle_units`;
  `extra_cost > 0` → satu baris biaya "HPP tambahan". Kolom
  `unit_id/unit_qty` jadi **legacy** (tidak ditulis lagi; dibuang di
  migration berikutnya setelah kode lama hilang dari produksi).
  `site_bundles.extra_cost` kini = jumlah baris biaya + HPP fasilitas, ditulis
  oleh `createBundle`; jalur penjualan lepas tetap membacanya.
- `unit_reservations.bundle_group_id` mengikat booking-booking dari satu
  penjualan paket. Fungsi `create_bundle_bookings` membuat semuanya dalam satu
  transaksi (memanggil `create_unit_reservation_if_available` per unit, isi
  paket di booking pertama, voucher di booking pertama, folio per booking);
  penolakan menyebut unitnya di DETAIL.
- Kode: `createBundle` menerima JSON `units`, `components`, `amenities`,
  `extra_costs` (amenity harus milik site; satu unit saja tetap ditolak).
  `createSiteReservation` dengan `bundle_id` → `createBundleBooking`
  (field `slot_date_<unit>` / `slot_time_<unit>`; harga, diskon, dan biaya
  tambahan dibagi dengan `splitByWeight`). Form paket di Harga: baris unit,
  barang/jasa, fasilitas, HPP tambahan (label "Keterangan" dan "Jumlah (Rp)"),
  tabel "Rincian perhitungan HPP" (komponen, jumlah, HPP satuan, subtotal,
  total, harga, margin); daftar paket punya "Rincian HPP" yang bisa dibuka.
  Form booking: "Jadwal tiap unit". Halaman booking menautkan booking lain
  dari paket yang sama. `scripts/dev-seed/dummy-catalog.sql` menulis
  `site_bundle_units`.
- Belum: membatalkan satu booking dari paket tidak ikut membatalkan yang
  lain (dibatalkan satu per satu).
- Tes: `test-bundles` 53/0 (baru: multi-unit, fasilitas, baris HPP, rincian,
  pembagian harga, semua-atau-tidak-sama-sekali), `test-pricing` 46/0,
  `test-site-isolation` 1862/0, `test-front-office-booking` 72/0,
  `test-walk-in-sales` 29/0, `test-folio` 42/0, `test-staff-permissions`
  612/0, `test-unit-reservations` dan `test-memberships-and-events` lulus.
  `test-admin-nav` 2677/2: dua cek listing di /admin gagal karena data
  properti menumpuk di DB lokal (lulus di DB bersih), tidak terkait paket.
- System Reference **tidak** diubah (read-only kecuali owner minta). Bagian
  yang terdampak: §2 (tabel paket baru, `bundle_group_id`), §21 (bundles:
  multi-unit, jadwal per unit, fasilitas, rincian HPP), §20.7 (HPP paket).

### Sesi 5 Des 2026 (permintaan owner) — harga, diskon, metode bayar, HPP — PR #39

System Reference diperbarui ke versi 43 atas permintaan owner (setelah merge
PR #39; dicatat lewat PR #40): masthead, §2 (`site_vouchers`, kolom harga, baris RLS), §13
(*Discounts are netted, methods are labels, cost is never posted*, total
penjualan lepas neto), lede §20, §20.7 (HPP & margin), §21 (*Prices,
discounts, payment methods and cost*, dua baris tabel front desk, catatan di
Members only, Member groups, menu Finance & Prices), footer.

Permintaan owner: paket Flex x hari/bulan, diskon & voucher, variasi sistem
pembayaran, HPP di harga unit/paket supaya margin terlihat. Keputusan owner
(via pertanyaan di session): Flex **gratis selama kuota, lalu bayar** (harga
normal dikurangi diskon member, tidak pernah ditolak); diskon **pendapatan
neto** (tanpa akun baru); pembayaran **hanya metode bayar** (semua tetap
debit `cash`); HPP **hanya untuk margin** (tidak masuk buku besar).

Migration `20261205090000_pricing_flex_vouchers_methods_cogs.sql`:

- **Flex / kuota**: `unit_reservations.pass_units` (berapa hari/jam booking
  yang ditanggung membership). Trigger `membership_pass_guard` (kunci baris
  membership) menolak melebihi kuota bulan Jakarta: harian →
  `day_passes_per_month`, per jam ruang rapat → `meeting_room_hours_per_month`.
  **`membership_usage` kini menjumlah `pass_units`**, bukan semua booking yang
  menyebut membership (tes `test-memberships-and-events` disesuaikan).
  Aksi booking menghitung sisa kuota, bagian yang tertanggung gratis, sisanya
  harga normal dikurangi diskon member.
- **Diskon & voucher**: tabel `site_vouchers` (persen/nominal, potongan
  maks, minimal belanja, cakupan booking/penjualan/membership, masa berlaku,
  batas pemakaian; RLS on, service_role saja). Kolom `discount_amount`,
  `discount_note`, `voucher_id` di `unit_reservations`, `site_sales`,
  `memberships`. Trigger `voucher_use_guard` memeriksa site/status/cakupan/
  tanggal/sisa pemakaian di bawah kunci. Urutan: diskon member → voucher →
  diskon manual (hanya `site.billing`, alasan wajib). Total yang diposting
  sudah neto. `settle_site_sale_payment` dan `charge_sale_to_folio` diganti:
  total = baris − `discount_amount`; penjualan bernilai 0 lunas tanpa jurnal.
  Voucher dikelola di `/site/[id]/prices` (`site.catalog`).
- **Metode bayar**: `sites.payment_methods` (tunai, transfer, QRIS, kartu,
  e-wallet; diatur di Fasilitas). Kolom `payment_method` di
  `reservation_payments`, `folio_payments`, `site_sales`,
  `membership_periods`. Pembungkus `*_by(p_method, …)` di atas fungsi uang
  yang lama (fungsi aslinya tidak diubah — md5 produksi dicocokkan dulu).
  Keuangan site: kartu "Uang masuk per metode".
- **HPP**: `lettable_units.cost_price`, `site_bundles.extra_cost`,
  `membership_plans.cost_price` → disalin ke `memberships.cost_price` dan
  `unit_reservations.unit_cost`/`cost_total` saat transaksi dibuat. Halaman
  Harga menampilkan kolom HPP/margin; Keuangan site punya kartu Margin
  (hanya `site.revenue`, §20.7).
- **Produksi**: md5 (`prosrc`) tujuh fungsi uang yang diganti/dibungkus
  dicocokkan dengan repo sebelum `apply_migration` — identik. Sesudahnya:
  `site_vouchers` RLS on, tanpa grant anon/authenticated (tabel maupun
  fungsi), satu versi per fungsi, md5 sama dengan lokal. Saat diterapkan:
  23 membership, 0 booking ber-membership, 0 penjualan lepas — perubahan
  `membership_usage` tidak mengubah angka yang sudah ada.
- Urutan di aksi pembayaran: penjaga akses **lalu** validasi metode bayar
  (kalau terbalik, `test-site-isolation` menangkapnya: rekaman site lain
  dijawab "Pilih metode bayar" alih-alih "Not found.").
- Tes: `test-pricing` baru (46/0). Lulus: site-isolation 1862/0, admin-nav
  3735/0, staff-permissions 613/0, folio 42/0, walk-in-sales 29/0,
  front-office-booking 72/0, memberships-and-events 47/0, bundles 22/0,
  unit-reservations, membership-ledger. Tes lama yang selectornya basi sejak
  `SearchSelect` (walk-in-sales, folio, front-office-booking) diperbarui;
  label "HPP konsumsi" di halaman booking kini "HPP" (termasuk HPP unit).
- **Tiga tes lama diperbaiki** (permintaan owner, **PR #40**), semuanya
  lulus: `test-member-groups` 32/0 (profil dibuka dengan `?edit=1` — read-only
  sejak PR #37; plus cek baru: pelunasan grup mencatat metode bayar di
  `membership_periods`), `test-members-ui` 63/0 ("Edit info member" diklik
  sebelum mengubah profil; kuota diuji dengan `pass_units` — melebihi kuota
  kini ditolak trigger, jadi cek "lebih dari kuota tampil 9/5" diganti
  "ditolak, lalu penuh 5/5"), `test-coworking-admin` 43/0 (dashboard tak lagi
  punya tabel per unit sejak PR #37; keterisian dicek lewat angka *Terisi*
  yang naik satu sementara `status` unit tetap `available`). Diagnosis awal
  "form paket pindah ke Harga" untuk members-ui keliru — tesnya sudah ke
  halaman Harga; ia gagal karena login.
- `test-coworking-admin` tetap butuh DB bersih (`supabase db reset`): ia
  mengecek "belum ada site" dan menghitung unit. Lihat Berikutnya #5.
- Lokal: sesudah `supabase db reset`, jalankan `scripts/seed-test-admin.js`.
  Script itu kini juga mengatur password bila `admin@verihome.id` sudah dibuat
  tes lain (sebelumnya tidak, dan suite UI gagal login dengan "Invalid login
  credentials").

### Sesi 3 Des 2026 (permintaan owner) — PR #37

System Reference diperbarui ke versi 41 atas permintaan owner: §2, §21
(The site menu, Site members), lede §20, masthead, footer.

- `/contact` (tujuan menu Pricing): blok "See available listings" dihapus;
  tombol "Start registration" → "Contact us" (mailto); email kontak
  di-hardcode `contact@cosystem.co` (bukan lagi `TEAM_EMAIL`).
- Dashboard site: tabel semua unit diganti ringkasan per tipe unit (jumlah,
  tersedia sekarang); tile member aktif/nonaktif; panel booking minggu ini
  (Sen–Min, Jakarta). Data dari `getSiteDashboard`.
- Front office: tombol "Booking" di header sempat ditambahkan (PR #37), lalu
  dibuang atas permintaan owner (PR #38) — booking cukup dari kartu
  "Sewa ruangan".
- `SearchSelect` (`src/components/forms/`): pemilih member yang bisa diketik,
  dipakai di penjualan lepas, booking, dan jual membership.
- Member: kolom jenis kelamin & profesi (`site_members.gender`,
  `.profession`, migration `20261203090000`); tabel member menampilkan
  tanggal bergabung, unit yang disewa (reservasi bulanan+ yang berjalan/akan
  datang, plus hot desk/ruangan per jam-harian yang dibooking hari ini,
  ditandai "(hari ini)"), dan tombol Edit; profil member read-only sampai "Edit info member".

---

## Ringkasan project

**Cosystem** (dulu VeriHome) — satu sistem untuk dua bisnis yang berbagi
pembukuan:

1. **Site management** (`/site`) — coworking dan ruang sewa. Site, unit,
   reservasi anti-bentrok, membership, kalender event, amenity, konsumsi.
2. **Marketplace** (`/listings`, `/admin`) — properti hunian: listing
   terkurasi, penilaian RLA independen, booking harian dan sewa jangka
   panjang, portal pemilik.

Keduanya memposting ke satu buku besar berpasangan (`ledger_entries`) yang
bersifat *append-only*: koreksi dilakukan dengan jurnal balik, bukan edit.

Stack: Next.js 16.2.9 (App Router, Turbopack) · React 19.2 · Supabase/Postgres
17 · Tailwind 4 · deploy Vercel · domain `cosystem.co`.

Situs publik dwibahasa (ID/EN) lewat cookie; admin dan portal pemilik masih
sebagian besar Indonesia.

---

## Dokumen referensi: Cosystem System Reference

Bernama *VeriHome System Reference* sampai 28 Nov 2026; diganti atas
permintaan owner. URL dan nomor bagian tidak berubah.

<https://claude.ai/artifact/B9WY3ErwkBzWGoY7WRkmJf>

Referensi arsitektur 20 bagian — topologi, model data, identitas, intake,
booking, penjaga double-booking, buku besar, pelaporan, portal pemilik, lalu
§19 jebakan produksi dan §20 risiko terbuka. Nomor bagian yang muncul di
komentar kode dan pesan commit (§8, §12, §13, §19.7, §19.9, §20) menunjuk ke
sini. **Baca lebih dulu** kalau menyentuh subsistem yang belum dikenal.

⚠ **Read-only.** `AGENTS.md`: jangan mengubah, menerbitkan ulang, atau
mengeditnya kecuali owner memintanya **di session itu juga** — termasuk kalau
catatan handoff bilang "jaga tetap sinkron". Kalau menemukan sesuatu yang
pantas masuk, **sebutkan di chat beserta nomor bagiannya** dan biarkan
dokumennya. Owner yang memutuskan.

**Diperbarui 2026-11-28 (versi 27), atas permintaan owner — Fase 3:** §21
*Access per site* (peta izin, aturan record anak, undangan, sidebar per site,
membership lunas tetap lunas), §02 (`site_staff`, `site_staff_invites`, baris
RLS), §19.21 baru (service_role tidak bisa membaca `auth.users`), §20.7
(pendapatan site disembunyikan dari peran site). **Versi 28** (hari yang sama,
atas permintaan owner) menyelaraskan sisanya: §3 (`site_staff` dipakai, gate
`/site`, `accessibleSites`, grup sidebar per site, item Portal Pemilik hanya
untuk pemilik berproperti, landing), §18, §20.9 (Phase 3 ditutup), lede §20,
kotak fakta masthead, dan baris skema di footer.

**Diperbarui 2026-11-23 (versi 20), atas permintaan owner.** Yang masuk:

- **Masthead** — produknya kini Cosystem di `cosystem.co`; nama lama bertahan
  di repo, project Supabase, bucket R2, dan judul dokumen ini, karena menamai
  ulang semua itu adalah migrasi tersendiri.
- **§01** — klaim ISR 60 detik dicabut: sejak root layout membaca cookie
  bahasa, semua rute dinamis dan tidak ada halaman statis.
- **§02** — sepuluh tabel sisi coworking masuk, sebagai graf paralel yang
  bertemu marketplace hanya di `owners` dan `ledger_entries`.
- **§13** — `revenue_coworking` dan `revenue_membership`, enam jenis
  peristiwa baru, dan aturan pengakuan per bulan keanggotaan lengkap dengan
  dua jebakan aritmetikanya (tanggal 31, sisa pembulatan).
- **§19.14–19.17** — empat jebakan baru: kontrol mati sebelum hidrasi;
  `REVOKE FROM PUBLIC` tidak cukup di Supabase; `<details>` tertutup tetap
  punya kotak tata letak; dan dua kebiasaan verifikasi yang tidak
  membuktikan apa pun.
- **§20.4 ditutup**, **§20.6 diverifikasi ulang** (lihat di bawah), dan dua
  risiko baru: **§20.7** bagi hasil site pihak ketiga, **§20.8** refund
  membership dan cicilan.
- **§21 Sites & coworking** dan **§22 Bilingual interface** — bagian baru.
  Dinomori 21 dan 22, bukan disisipkan di tempat yang secara tema lebih
  cocok, karena §1–§20 dirujuk lewat nomor dari komentar kode dan dari
  dokumen itu sendiri; menomori ulang akan memutus semua penunjuk itu
  diam-diam.

⚠ **Catatan ketidakcocokan yang belum dibereskan.** Beberapa komentar migrasi
menulis "§19.9" untuk aturan *CHECK diperlebar lewat DROP lalu ADD*, padahal
§19.9 di dokumen adalah "Booking expiry never worked". Nomor di komentar kode
itu kemungkinan merujuk versi dokumen yang berbeda. Belum saya ubah — mengubah
nomor rujukan di seluruh migrasi perlu pengecekan satu per satu, dan salah
menebak lebih buruk daripada ketidakcocokan yang tercatat.

---

## Selesai

### Sesi 9 Des 2026 — daftar unit lebih ringkas (PR #83)
- Daftar unit di Facilities: tombol "Nonaktifkan" dihapus (dobel dengan
  dropdown Status di form "Ubah"); `onRetire` dan impor `retireUnit` di
  `UnitManager.tsx` ikut dibuang, begitu juga action `retireUnit` di
  `coworking-actions.ts` (tidak dipakai di tempat lain).
- Checkbox "Khusus member (wajib)" jadi "Khusus member"; keterangan wajib
  tetap ada di tooltip dan kotaknya tetap terkunci untuk tipe yang wajib.
  Tanpa migration. Branch `claude/unit-list-cleanup`.

### Sesi 9 Des 2026 — halaman member mengecil di iPhone (PR #82)
- Gejala: di iOS Safari halaman Member kadang mengecil (daftar hanya ~1/3
  layar, sisanya putih). Penyebab: `<span className="sr-only">Aksi</span>` di
  kolom terakhir tabel lebar (`min-w-max`). `sr-only` = `position: absolute`;
  wadah `overflow-x-auto` tidak `relative`, jadi span itu ditaruh di posisi
  statisnya ~1000px ke kanan, tidak terpotong, dan melebarkan halaman. Safari
  lalu zoom-out supaya muat. "Kadang" karena tergantung kapan Safari
  menghitung ulang skala (lebar tabel berubah saat foto/data dimuat, dan
  skala zoom diingat saat kembali ke halaman).
- Perbaikan global di `src/app/globals.css` (`@layer base`):
  `.overflow-x-auto, .overflow-auto { position: relative }` — berlaku untuk
  semua tabel yang bisa digeser. Direproduksi di Chromium 390px:
  `scrollWidth` 756 → 390. Tanpa migration. Branch
  `claude/confident-johnson-t2fjew`, **PR #82**.
- Catatan untuk System Reference (§19, jebakan): sr-only/absolute di dalam
  wadah scroll yang tidak `relative` melebarkan halaman — owner yang
  memutuskan apakah dicatat.

### Sesi 7 Des 2026 — Resend & email domain (PR #57)
- **Cloudflare Email Routing** aktif untuk `cosystem.co` (owner, lewat
  dashboard): `team@cosystem.co` diteruskan ke Gmail owner. MX + SPF root
  milik Email Routing — jangan diubah.
- **Resend**: domain `cosystem.co` ditambahkan (region Tokyo); record dipasang
  oleh integrasi Cloudflare milik Resend: CNAME `send`, CNAME `rsend`, TXT
  `resend._domainkey`. Ditambah TXT `_dmarc` = `v=DMARC1; p=none;` lewat API
  Cloudflare (session ini punya token Cloudflare dengan akses DNS zone ini).
- Kode: `src/lib/email/from.ts` (`EMAIL_FROM`, default
  `Cosystem <team@cosystem.co>`) dipakai semua pengirim — `deliver.ts`
  (`BILLING_EMAIL_FROM` tetap menang), `submit-property.ts`,
  `book-consultation.ts`, webhook Xendit. Tidak ada lagi
  `onboarding@resend.dev`.
- Lanjutan (owner, PR #58): domain diverifikasi di Resend, API key
  *Sending access* khusus domain `cosystem.co` dibuat, `RESEND_API_KEY` (dan
  `EMAIL_FROM` = `Cosystem <team@cosystem.co>`) diset di Vercel, redeploy
  sudah jalan. `BILLING_EMAIL_FROM` sengaja tidak diset.
- **Belum dites**: kirim tagihan folio ke alamat di luar akun, cek Resend →
  Emails *Delivered*, SPF/DKIM/DMARC PASS, dan balasan ke `team@` sampai ke
  Gmail owner. Opsional: Gmail "Send mail as" lewat SMTP Resend.

### Sesi 7 Des 2026 (PR #56)
- Semua email kontak sistem disatukan ke **`team@cosystem.co`** (permintaan
  owner; sempat diganti ke `connect@` lalu dibatalkan di session yang sama):
  `/contact` (sebelumnya `contact@`), kop struk `/account/receipts/[id]`
  (sebelumnya `support@`), dan fallback penerima notifikasi tim di
  `book-consultation.ts` + `submit-property.ts` (memang sudah `team@`; env
  `TEAM_EMAIL` tetap menang kalau diset). Placeholder `admin@` di login admin
  tidak diubah. Belum: koneksi Resend (API key + verifikasi domain).

- **Folio lanjutan: koreksi/refund, cetak tagihan, membership ke folio**
  (1 Des, permintaan owner). **PR #36** (di-merge atas permintaan owner);
  branch `claude/serene-cannon-7hs4hh`.
  - **Migration `20261202120000_folio_adjustments_memberships.sql` — sudah
    di produksi** (`apply_migration`, versi tercatat `20261201224220`).
    Sebelumnya md5 `post_ledger_entries`, `folio_balance`,
    `record_folio_payment`, `settle_membership_period_payment` dan tiga
    CHECK dicocokkan dengan produksi — identik. Sesudahnya: RLS on, tanpa
    grant anon/authenticated, fungsi baru hanya service_role, satu versi
    per fungsi.
  - **Koreksi & refund** (`adjust_folio_charge`, aksi `adjustFolioCharge`,
    `site.billing`, alasan wajib): tabel `folio_adjustments`, kolom
    `adjusted_amount`/`refunded_amount` di `folio_charges`, event
    `folio_charge_adjusted` (Dr pendapatan / Cr piutang) dan
    `folio_refund_issued` (Dr pendapatan / Cr kas); akun pendapatan sesuai
    sumber (`revenue_sales` / `revenue_coworking` / `revenue_membership`);
    jurnal balik mengisi `reversed_by` dengan debit aslinya; kolom ledger
    `folio_adjustment_id` + indeks sekali-saja. Koreksi ≤ sisa tagihan,
    refund ≤ yang sudah dibayar & belum direfund; hanya tagihan yang sudah
    diposting. Penjualan yang dikoreksi habis tanpa pernah dibayar → void.
  - **Membership ke folio** (`charge_membership_to_folio`): satu tagihan
    `pending` per bulan keanggotaan (semua dihitung ke batas kredit),
    membership langsung aktif; cron baru `post-folio-membership-months`
    (`post_due_folio_membership_periods`) memposting bulan yang sudah
    dijalani: Dr piutang / Cr `revenue_membership`. Jalur tunai
    (`settle_membership_period_payment`) menolak bulan di folio
    (`on_folio`); batal membership → bulan pending void (trigger); semua
    bulan lunas → `payment_status` paid. UI: pilihan "Pembayaran" di form
    membership (profil member & Front office), chip "Di folio", daftar
    belum-lunas di Finance & Member mengecualikan membership folio.
  - **Cetak tagihan**: `/site/[id]/folio/m-<id>|g-<id>/tagihan?from=&to=`
    — kop site, kepada (nama tagihan perusahaan untuk grup), saldo awal,
    tagihan/pembayaran/koreksi/refund per tanggal (refund ditampilkan, tidak
    mengubah saldo), saldo akhir, daftar "akan ditagihkan"; cetak/simpan PDF
    lewat `PrintButton` + `PRINT_CSS` (pola §15). Tautan dari halaman folio.
  - **Tes** (DB bersih): `test-folio` 42/0 (+13: koreksi, refund, batas,
    membership folio & posting bulanan, batal, saldo akhir tagihan =
    terutang), `test-site-isolation` 1862/0 (+4 lintas site, +1 matriks,
    halaman tagihan), `test-admin-nav` 1975/0, `test-bundles` 22,
    `test-walk-in-sales` 29, `test-front-office-booking` 72,
    `test-members-ui` 62, `test-coworking-admin` 43,
    `test-coworking-extras-ui` 25, `test-member-groups` 31,
    `test-membership-ledger` 38, `test-unit-reservations` 120,
    `test-memberships-and-events` 46, `test-staff-permissions` 612 — 0
    gagal. Cron diuji lewat fungsinya (endpoint butuh `CRON_SECRET`).
  - ~~**Belum**: membership grup massal ke folio perusahaan, kirim tagihan
    lewat email/WA otomatis~~ — keduanya terpasang 5 Des 2026 (lihat "Sesi 5
    Des 2026 (sore)").
  - **System Reference versi 40** (atas permintaan owner, untuk seluruh
    PR #36 — bundling, daftar harga, folio): §2 (tabel bundling & folio,
    status `charged`, baris RLS), §13 (subbagian baru *Member folios:
    accrual, as a hotel books it*, `accounts_receivable`, 4 event, fungsi
    folio), §14 (piutang folio di laporan posisi), §17 (langkah cron ke-8),
    §20 lede & §20.7, §21 (*Bundles*, *Member folios*, baris Prices),
    masthead (27 migration), footer (catatan revisi PR #36).

- **Folio member — guest ledger, bayar belakangan** (1 Des, keputusan
  owner: dibukukan seperti hotel; barang/jasa + booking; folio pribadi dan
  perusahaan/grup; batas kredit opsional). **PR #36**; branch
  `claude/serene-cannon-7hs4hh`.
  - **Migration `20261202090000_member_folios.sql` — sudah di produksi**
    (`apply_migration`, versi tercatat `20261201220438`). Sebelum diterapkan,
    md5 lima fungsi yang diganti (`post_ledger_entries`,
    `ledger_account_kind`, `record_reservation_payment`,
    `settle_site_sale_payment`, `settle_unit_reservation_completion`) dan
    tiga CHECK dicocokkan dengan produksi — identik. Sesudahnya: RLS on,
    tanpa grant anon/authenticated, fungsi baru hanya service_role, satu
    versi per fungsi, `accounts_receivable` = asset.
  - **Skema**: `folio_charges` (pemegang member *atau* grup, sumber
    penjualan *atau* booking — sekali; status pending/open/paid/void),
    `folio_payments`, `folio_allocations`; `credit_limit` di `site_members`
    dan `site_member_groups`; `site_sales.status` + `charged`; akun
    **`accounts_receivable`**, event `folio_charge_posted` &
    `folio_payment_received`, kolom ledger `folio_charge_id` /
    `folio_payment_id` + indeks sekali-saja.
  - **Pembukuan**: penjualan ke folio → langsung Dr piutang / Cr
    `revenue_sales`. Booking ke folio → `pending` (tidak ada jurnal, tapi
    dihitung ke batas kredit), saat selesai dipakai (cron / 
    `settle_unit_reservation_completion`) → Dr piutang / Cr
    `revenue_coworking`. Pembayaran folio → Dr kas / Cr piutang, dibagi ke
    tagihan terlama dulu (bisa sebagian); penjualan/booking yang lunas ikut
    berstatus lunas. Batal booking pending → tagihan void (trigger); booking
    yang sudah diposting tidak bisa dibatalkan. Jalur bayar lain menolak
    item folio (`on_folio`). Batas kredit dicek di DB dengan mengunci baris
    pemegang. Site ber-`owner_id` ditolak (§20.7).
  - **Kode**: `folio-actions.ts` (`getFolio`, `listFolios`,
    `recordFolioPayment`, `setCreditLimit`); `createSiteSale` &
    `createSiteReservation` menerima `folio=member|group`; cron
    `complete-unit-reservations` ikut menyelesaikan booking folio. UI:
    pilihan "Pembayaran" di form penjualan & booking, halaman
    `/site/[id]/folio` dan `/site/[id]/folio/m-<id>|g-<id>` (terima
    pembayaran & batas kredit untuk `site.billing`; meja hanya melihat),
    tautan folio di profil member & halaman grup, bagian Folio di Finance,
    catatan "Ditagihkan ke folio" di halaman booking, "Piutang folio member"
    di laporan posisi keuangan. `LedgerAccount` TS dilengkapi akun coworking.
  - **Tes** (DB bersih): `test-folio` 29/0 (baru), `test-site-isolation`
    1808/0 (+8 lintas site, +4 matriks, halaman folio), `test-admin-nav`
    1975/0, `test-bundles` 22, `test-walk-in-sales` 29,
    `test-front-office-booking` 72, `test-members-ui` 62,
    `test-coworking-admin` 43, `test-coworking-extras-ui` 25,
    `test-member-groups` 31, `test-membership-ledger` 38,
    `test-unit-reservations` 120, `test-memberships-and-events` 46,
    `test-staff-permissions` 612 — 0 gagal. Pilihan cron untuk booking
    folio diuji lewat fungsinya, bukan lewat endpoint cron (butuh
    `CRON_SECRET`).
  - **Belum**: refund/koreksi tagihan folio yang sudah diposting (perlu
    jurnal balik), cetak tagihan (statement) folio, tagihan membership ke
    folio. System Reference: versi 40 (lihat entri di atas).

- **Paket bundling, daftar harga Co&Co, katalog dummy** (1 Des, permintaan
  owner). **PR #36**; branch `claude/serene-cannon-7hs4hh` (dimulai ulang
  dari `main` setelah PR #35).
  - **Migration `20261201235000_site_bundles.sql` — sudah di produksi**
    (`apply_migration`, versi tercatat `20261201153302`; diverifikasi: RLS
    on, tanpa grant anon/authenticated). `site_bundles` (nama unik per site,
    harga, opsional `unit_id` + `unit_qty` jam/hari dengan FK komposit
    `(unit_id, site_id)` → constraint baru `lettable_units_id_site_key`),
    `site_bundle_items`, `site_sale_items.bundle_id`,
    `unit_reservations.bundle_id`.
  - **Cara jual**: paket tanpa unit = satu baris penjualan lepas (harga
    paket, HPP = jumlah HPP isinya; lunas → `revenue_sales`). Paket dengan
    unit = booking: unit dan lama sewa dari paket, total = harga paket ×
    kursi, isi paket dicatat sebagai `reservation_items` *termasuk* (harga
    jual 0, HPP tetap). Uangnya ikut jalur booking (`revenue_coworking`
    seluruhnya; belum ada aturan alokasi per akun). Harga/isi disalin saat
    dijual; mempensiunkan paket tidak mengubah yang sudah terjual.
  - Kode: `src/lib/actions/bundle-actions.ts` (`listBundles`,
    `createBundle`, `setBundleStatus` — guard dulu baru validasi),
    `createSiteSale` menerima `{bundle_id, qty}`, `createSiteReservation`
    menerima `bundle_id`; jenis record `bundle` di `siteIdOf`. UI: bagian
    "Paket bundling" di Prices (form dengan harga satuan dijumlah & hemat),
    pilihan "Paket" di form booking (Front office & Kalender; jam selesai /
    tanggal terakhir dihitung), paket tanpa unit di form penjualan lepas.
    Catatan item tampil di tabel katalog Prices.
  - **Data di produksi (dan skrip, idempoten)**:
    `scripts/data/coco-lokalima-price-list.sql` — 6 jasa pendirian usaha
    (PT PMDN/PMA, + perizinan, CV, CV + SABU; HPP 0, catatan isi & syarat)
    dan paket membership Virtual Office 1/2/3 (tahunan; "Flex 2/5" dibaca
    sebagai day pass/bulan; diskon member belum ada angkanya → 0 + catatan).
    `scripts/dev-seed/dummy-catalog.sql` — 8 item " · dummy" (print BW &
    warna, extra bandwidth/jam, cappuccino, specialty coffee, snack box,
    tumbler, t-shirt) dan 3 paket dummy (Meeting 3 jam RO12, Podcast 2 jam
    Studio, Ngopi + Print). `dummy-catalog-cleanup.sql` menghapusnya dan
    menolak bila ada yang sudah terjual.
  - **Tes** (DB bersih): `test-bundles` 22/0 (baru), `test-site-isolation`
    1676/0 (+7 lintas site, +3 matriks), `test-admin-nav` 1799/0,
    `test-walk-in-sales` 29, `test-front-office-booking` 72,
    `test-members-ui` 62 (tombol "Tambah paket" kini dicari exact),
    `test-coworking-admin` 43, `test-coworking-extras-ui` 25,
    `test-member-groups` 31, `test-membership-ledger` 38,
    `test-unit-reservations` 120, `test-memberships-and-events` 46,
    `test-staff-permissions` 612 — 0 gagal.
  - System Reference: versi 40 (§2, §21 *Bundles*).

- **Penjualan lepas (barang & jasa tanpa booking)** (1 Des, permintaan
  owner). **PR #35** (di-merge atas permintaan owner); branch
  `claude/serene-cannon-7hs4hh`.
  - **Migration `20261201230000_site_sales.sql` — sudah di produksi**
    (`apply_migration`, versi tercatat `20261201145417`; sebelum diterapkan,
    CHECK akun/event dan isi `post_ledger_entries` di produksi dicocokkan
    persis dengan yang ditulis ulang; sesudahnya diverifikasi: RLS on, tanpa
    grant anon/authenticated, fungsi hanya service_role). Tabel
    `site_sales` (kode `PJ-YYYYMMDD-XXXX`, pembeli bebas atau `site_member_id`
    dengan FK komposit ke site yang sama, `status` unpaid/paid/void dengan
    CHECK `paid_at`/`voided_at`) dan `site_sale_items` (salinan nama, satuan,
    harga jual, HPP dari katalog saat dijual). Akun buku besar baru
    **`revenue_sales`**, event **`site_sale_payment_received`**, kolom
    `ledger_entries.site_sale_id` + indeks sekali-saja.
    `settle_site_sale_payment` menghitung ulang total dari baris, lalu kas
    Dr / `revenue_sales` Cr dalam satu transaksi. Pendapatan diakui saat
    bayar (barang diserahkan di meja). HPP hanya disimpan di baris, tidak
    diposting (sama seperti item di booking; belum ada akun persediaan).
  - **Alur**: front office (`site.reservations`) mencatat penjualan di
    Front office → belum lunas, tanpa jurnal; batal hanya selama belum lunas
    (front office atau finance). Finance (`site.billing`) menandai lunas di
    halaman Finance (bagian baru "Penjualan lepas belum lunas" + kartu
    angka). Site ber-`owner_id` ditolak pembayarannya (§20.7), sama seperti
    booking. Harga selalu dibaca dari katalog di database; item/member site
    lain dijawab "Not found.". Refund penjualan yang sudah lunas **belum
    ada** (ditolak, bukan setengah jadi).
  - Kode: `src/lib/actions/site-sale-actions.ts` (`createSiteSale`,
    `listSiteSales`, `settleSiteSale`, `voidSiteSale`), jenis record
    `sale` di `siteIdOf`, `front-office/SaleForms.tsx` (form kasir multi-
    baris, pembeli umum/member, daftar penjualan hari ini).
  - **Tes**: `test-walk-in-sales` 29/0 (baru: harga dari katalog, jurnal
    tepat sekali, batal, site pihak ketiga, tak terbaca anon/authenticated),
    `test-site-isolation` 1605/0 (+6 aksi lintas site, +4 matriks, halaman
    baru lintas site), lalu di DB bersih: `test-coworking-admin` 43,
    `test-membership-ledger` 38, `test-unit-reservations` 120,
    `test-memberships-and-events` 46, `test-front-office-booking` 72,
    `test-members-ui` 62, `test-coworking-extras-ui` 25,
    `test-member-groups` 31, `test-staff-permissions` 612, `test-admin-nav`
    1623 — 0 gagal. `check-migration-completeness --baseline` OK.
  - **System Reference versi 39** (atas permintaan owner, bersama sidebar di
    bawah): §2 (`site_sales`, `site_sale_items`, baris RLS), §3 (pemilih
    site), §13 (`revenue_sales`, `site_sale_payment_received`, fungsi
    settle), §16 (alamat dashboard operator), §20 lede dan §20.7, §21
    (*The site menu* menggantikan *One sidebar group per site*, *Walk-in
    sales*, tiga baris tabel front desk, paragraf halaman Member), masthead
    (24 migration), footer (baris skema + catatan revisi PR #35).

- **Sidebar site disusun ulang + empat halaman baru** (1 Des, permintaan
  owner). **PR #35** (sama dengan penjualan lepas di atas); branch
  `claude/serene-cannon-7hs4hh`. Tanpa migration. Artifact Design System
  diperbarui (kartu SidebarNav, versi 8).
  - **Urutan owner**: di atas daftar semua site yang dikelola user (pemilih
    site, tepat satu aktif), lalu menu site aktif: Dashboard, Front office,
    Member, Facilities, Bookings & Calendar, Finance, lalu grup Back office
    (Staff, Prices). Site lain hanya tampil sebagai nama. Di halaman `/site`
    seksi Site Management digambar paling atas (staf global juga).
  - **Site aktif**: dari path halaman; di luar halaman site (`/site`,
    `/admin`) dari cookie `cosystem_site` (slug terakhir, di-set `src/proxy.ts`
    — hanya preferensi tampilan, tidak memberi akses); kalau tidak ada, site
    pertama menurut nama. `buildMenu` menerima `activeSite`; entri pemilih
    (`switcher`) tidak ikut perebutan "halaman aktif".
  - **Halaman** (izin = daftar `SITE_PAGES` di `menu.ts`):
    `/site/[id]` kini **Dashboard** (angka, pintasan ke semua fitur, perlu
    tindakan, unit); `/site/[id]/dashboard` redirect ke sana.
    `/facilities` (`site.view`) — data site + unit + amenity (dulu halaman
    utama site). `/front-office` (`site.reservations` atau `site.members`) —
    "Meja hari ini" (booking per jam/harian + event hari ini), tombol Tambah
    member (`/members?tambah=1` membuka formnya), Transaksi: jual membership
    (form yang sama dengan halaman member, kini bisa memilih member), sewa
    ruangan (form booking yang sama dengan kalender), barang & jasa (tautan
    ke booking berjalan, `#barang`). `/finance` (`site.billing`) — termin
    kontrak (pindah dari dashboard), membership belum lunas, booking belum
    lunas (`listUnpaidBookings`, sisa = total − kas masuk di buku besar);
    hanya membaca. `/prices` (`site.units` atau `site.catalog`) — harga unit,
    paket membership (pindah dari tab Paket; `?tab=paket` redirect), katalog
    barang & jasa + Tambah item.
  - **Belum**: penjualan barang/jasa tanpa booking (pembeli lewat) — perlu
    jenis transaksi dan jurnal baru; harga unit masih diubah di Facilities.
  - **Tes** (setelah `db reset`): `test-site-isolation` 1507/0 (matriks
    halaman baru, menu per peran, halaman tersembunyi 404, redirect
    `/dashboard`), `test-admin-nav` 1095/0 (`sidebarFor`: pemilih + satu
    site aktif), `test-coworking-admin` 43 (+ Finance), `test-front-office-booking`
    72 (+ halaman Front office), `test-members-ui` 62 (Paket → Prices),
    `test-coworking-extras-ui` 25, `test-member-groups` 31,
    `test-staff-permissions` 612, `test-memberships-and-events` 46,
    `test-membership-ledger` 38, `test-unit-reservations` 120,
    `test-account-redirect` 45, `test-admin-drawer` 20 — 0 gagal.
    `test-admin-nav` gagal 2 di run pertama setelah reset (cek listing di
    `/admin` bergantung `default_commission_pct`, lama). `test-sidebar-collapse`
    masih gagal di kasus *pemilik* (locale, lama — lihat catatan di bawah).
  - System Reference: lihat versi 39 di entri penjualan lepas.

- **Grup member — membership dikelola per grup** (1 Des, permintaan owner).
  **PR #34** (di-merge atas permintaan owner); branch
  `claude/laughing-thompson-8722qg`, dimulai ulang dari `main` setelah
  PR #33.
  - **Keputusan owner**: grup = perusahaan **per site**; "dikelola secara
    grup" = **kelola massal** — membuat, memperpanjang, mengaktifkan, dan
    melunasi banyak membership sekaligus, ditagihkan ke grup. **Tiap orang
    tetap punya membership & kuota sendiri**; kontrak grup dengan kuota
    bersama dipertimbangkan dan tidak dipilih. Booking dan buku besar tidak
    berubah.
  - **Migration `20261201220000_site_member_groups.sql` — sudah di
    produksi** (`apply_migration`, versi tercatat `20261201120801`;
    diverifikasi: RLS on, tanpa grant anon/authenticated). Tabel
    `site_member_groups` (nama unik per site tanpa beda huruf/spasi,
    `billing_name`, PIC, `status` active/archived); `site_members.group_id`
    (satu member paling banyak satu grup) dan `memberships.group_id`
    (membership yang ditagihkan ke grup — tetap walau membernya keluar
    grup), keduanya FK komposit `(group_id, site_id)`.
  - **Actions** (`src/lib/actions/member-group-actions.ts`):
    `listMemberGroups`, `getMemberGroup`, `createMemberGroup`,
    `updateMemberGroup`, `setMembersGroup` (masuk/keluar grup),
    `createGroupMemberships` (satu INSERT, semua atau tidak sama sekali),
    `renewGroupMemberships` (periode berikutnya setelah membership grup
    terakhir tiap orang, **harga & isi paket saat ini**, status Menunggu;
    periode yang sudah ada dilewati), `setGroupMembershipsStatus`,
    `settleGroupMemberships` (`site.billing`; `settle_membership_payment`
    per membership — jurnal sama persis dengan pelunasan satuan). Sisanya
    `site.members`. `updateSiteMember` menerima `group_id`.
  - Aturan membuat baris membership (salin paket, holder aktif, selalu
    `unpaid`) disatukan di `src/lib/coworking/membership-rows.ts`, dipakai
    `createMembership` dan aksi grup. Membership satuan untuk anggota grup
    otomatis ditagihkan ke grup.
  - **Tampilan**: tab **Grup** (`?tab=grup`), halaman grup
    `/site/[id]/members/grup/[groupId]` (anggota + centang: Buat membership /
    Perpanjang / Keluarkan; Tambah anggota dengan cari; membership yang
    ditagihkan ke grup + centang: Aktifkan / Batalkan / Tandai lunas dengan
    total; Data grup), pilihan grup di profil member, kolom grup di daftar.
  - **Dummy**: 3 grup " · dummy" (Kopi Nusantara, Data Laut, Hidayat
    Konsultan; masing-masing 3 anggota, Hidayat 2 tanpa membership) —
    **lokal dan produksi**; membership MB-DEV anggotanya ditandai ditagihkan
    ke grup. Tetap 0 jurnal. Cleanup ikut menghapus grup dummy.
  - **Tes** (setelah `db reset`): `test-member-groups` 31/0 (baru),
    `test-site-isolation` 1438/0 (9 action grup + halaman grup di uji lintas
    site dan matriks), `test-members-ui` 53, `test-coworking-admin` 42,
    `test-coworking-extras-ui` 25, `test-staff-permissions` 612,
    `test-memberships-and-events` 46, `test-membership-ledger` 38,
    `test-front-office-booking` 66, `test-unit-reservations` 120 — 0 gagal.
    `check-migration-completeness --baseline` OK.
  - **System Reference versi 38** (atas permintaan owner): §21 bagian baru
    *Member groups* (keputusan kelola massal vs kuota bersama, buat massal,
    perpanjangan dengan harga paket saat ini, pelunasan massal lewat fungsi
    yang sama, `membership-rows.ts`, halaman, tes) dan catatan dummy; §2
    tabel `site_member_groups`, dua kolom `group_id`, baris RLS; masthead
    (23 migration), lede §20, footer (baris skema + catatan revisi PR #34).
  - Belum: kuota bersama per grup (tidak dipilih), tagihan/invoice gabungan
    per grup, perpanjangan otomatis.

- **Site member — halaman Member di dashboard site** (1 Des, permintaan
  owner). **PR #33** (di-merge atas permintaan owner); branch
  `claude/laughing-thompson-8722qg`.
  - **Definisi owner**: "site member" adalah **user Cosystem** yang
    di-assign sebagai member di satu site. Sebelumnya membership hanya
    menyimpan nama ketikan (`member_name`).
  - **Migration `20261201210000_site_members.sql` — sudah di produksi**
    (`apply_migration`, versi tercatat `20261201105510`; diverifikasi: RLS
    on, anon/authenticated tanpa grant). Tabel `site_members` (site, user,
    `status` active/inactive, `company_name`, `notes`, `joined_on`,
    `added_by`; unik per site+user). `memberships.site_member_id` dengan FK
    komposit `(site_member_id, site_id)` → membership tidak bisa milik member
    site lain. Nullable: membership lama yang hanya bernama tetap jalan dan
    tampil di bagian "Membership tanpa akun". Nama/email/telepon tinggal di
    `public.users`; perusahaan & catatan di `site_members`.
  - **Actions** (`src/lib/actions/site-member-actions.ts`):
    `listSiteMembers`, `getSiteMember`, `addSiteMember` (cari akun lewat
    email, case-insensitive dengan wildcard ilike di-escape; kalau belum ada,
    `auth.admin.createUser` tanpa kata sandi dan email belum terkonfirmasi —
    **tidak ada email terkirim**; akun yang sudah ada tidak ditimpa namanya),
    `updateSiteMember` (nama/telepon hanya bisa diubah untuk akun yang
    *murni* member — bukan staf, staf site, atau pemilik; email tidak pernah
    diubah dari sini), `updatePlan`, `setPlanStatus` (active/retired; paket
    tidak pernah dihapus). Izin: `site.members` untuk member, `site.catalog`
    untuk paket; paket "semua site" hanya bisa diubah staf global.
  - `createMembership` kini **wajib `site_member_id`** (member harus aktif,
    di site yang sama); `user_id`, `member_name`, `member_contact` diisi dari
    akun (fungsi booking membaca `member_name`). Paket yang dipensiunkan
    ditolak.
  - **Tampilan**: `/site/[id]/members` — tab Member/Paket (`?tab=paket`),
    kartu angka (member aktif, membership aktif, segera berakhir, belum
    lunas — yang terakhir hanya untuk `site.billing`), "Perlu tindakan"
    (dilipat), cari + filter (Aktif / Segera berakhir / Tanpa membership
    aktif / Nonaktif / Semua). Halaman detail baru
    `/site/[id]/members/[memberId]`: edit profil, daftar membership dengan
    kuota & kontrol status/bayar, buat membership. Tab Paket: kartu per
    paket dengan Edit dan Pensiunkan/Jual lagi. Halaman memakai token
    desain (hex lama di halaman ini dibuang).
  - **"Segera berakhir"** kini 7 hari untuk paket bulanan, 30 hari untuk
    tahunan (`membershipEndsSoon` di `taxonomy.ts`) — dengan ambang 30 hari
    semua membership bulanan selalu "segera berakhir".
  - **25 member dummy Co&Co Lokalima — di lokal dan produksi** (atas
    persetujuan owner). `scripts/dev-seed/dummy-members.sql` (idempoten,
    tanggal relatif hari ini) dan `dummy-members-cleanup.sql` (satu
    transaksi; menolak kalau ada jurnal). Penanda: email
    `@dev.cosystem.co` + `raw_app_meta_data.dev_seed`, paket berakhiran
    " · dummy" (4 paket), kode `MB-DEV-01..21`. Sebaran: 17 membership aktif
    (3 segera berakhir, 2 tahunan Virtual Office), 2 menunggu, 2 berakhir, 2
    tanpa membership, 2 member nonaktif dengan membership dibatalkan.
    **Tidak ada yang ditandai lunas** (buku besar append-only); terverifikasi
    0 jurnal, 0 peran staf. Di produksi akun dummy **tidak bisa login**
    (tanpa kata sandi). Lokal: `node scripts/seed-dummy-members.js`
    (membuat site Co&Co Lokalima kalau belum ada; kata sandi lokal
    `LocalMember!123`), `--cleanup` untuk menghapus. Hapus di produksi:
    jalankan isi `dummy-members-cleanup.sql` lewat MCP `execute_sql`.
  - **Tes** (setelah `db reset`): `test-members-ui` 53/0 (ditulis ulang
    untuk alur baru: paket edit/pensiun, tambah member akun baru & akun yang
    ada, duplikat ditolak, profil staf tidak bisa diubah, membership dari
    halaman detail, cari/filter, member nonaktif), `test-site-isolation`
    1220/0 (action & halaman baru masuk matriks dan uji lintas site),
    `test-coworking-admin` 42, `test-coworking-extras-ui` 25,
    `test-staff-permissions` 612, `test-memberships-and-events` 46,
    `test-membership-ledger` 38, `test-unit-reservations` 120,
    `test-front-office-booking` 66 (butuh env `SERVICE`, `ANON`, `OUT`;
    cek cron dilewati tanpa `CRON_SECRET`) — semua 0 gagal.
  - **System Reference versi 37** (atas permintaan owner): §21 bagian baru
    *Site members* (definisi, tambah/edit member, membership wajib member,
    paket, "segera berakhir", catatan 25 member dummy di produksi) dan catatan
    di *Tenants without accounts*; §2 tabel `site_members`, FK komposit dari
    `memberships`, baris RLS; masthead (22 migration), lede §20, footer
    (baris skema + catatan revisi PR #33).
  - Belum: kedaluwarsa membership otomatis (status masih diubah tangan),
    penegakan kuota & diskon saat booking, mengedit membership yang sudah
    dibuat (tanggal/harga), member mengklaim akunnya sendiri (alur undangan
    / "lupa kata sandi" belum diuji untuk akun yang dibuat dari sini).

- **Unit & fasilitas khusus member** (1 Des, permintaan owner). **PR #32**.
  - **Aturan owner**: sewa private office dan pemakaian hot desk wajib member,
    yang mendaftar dulu (membership di site itu). Unit lain dan fasilitas
    gedung punya centang "Khusus member" yang hanya bisa diubah superstaff ke
    atas.
  - **Migration `20261201200000_members_only_units.sql`** — **sudah di
    produksi** (`apply_migration` sebelum merge; diverifikasi: satu versi
    fungsi, EXECUTE hanya `postgres` dan `service_role`, unit khusus member =
    Coworking Desk + 13 RO). `lettable_units.members_only` (centang) dan
    `requires_membership` (GENERATED: centang, atau tipe `private_room` /
    `hot_desk` — tidak bisa dimatikan); `site_amenities.members_only`
    (ditampilkan, tidak ditegakkan, karena fasilitas tidak dipesan).
    `create_unit_reservation_if_available` di-DROP+CREATE dengan
    `p_membership_id`: unit yang `requires_membership` butuh membership di
    site yang sama, berstatus `active`, dan masa berlakunya mencakup tanggal
    booking (`members_only`, `membership_not_valid`); pemesan default = nama
    & kontak member; booking tertaut ke `membership_id` (masuk ke
    `membership_usage`). Kontrak lama (RO6, RO10) dan baris dari impor/event
    tidak dicek.
  - **Izin baru `site.member_rules`** (jadi 15 izin site): pemilik site,
    superstaff, global `sites.operate_all`, superadmin. Back office (yang
    mengubah unit), front office, dan finance tidak.
    `setUnitMembersOnly`, `setSiteAmenityMembersOnly`
    (`src/lib/actions/member-rules-actions.ts`). `setSiteAmenities` kini
    menghapus/menambah selisihnya saja, supaya tanda khusus member tidak
    hilang saat back office mengubah daftar fasilitas.
  - **Tampilan**: di daftar unit, centang "Khusus member" (terkunci
    "(wajib)" untuk private office & hot desk) bagi superstaff ke atas, label
    "Khusus member" bagi yang lain; fasilitas gedung jadi chip dengan centang
    atau label. Formulir Booking baru: unit khusus member meminta **member**
    dari daftar member aktif (bukan nama ketik); kalau belum ada member, ada
    pesan dan tautan ke halaman Member. Unit lain: member opsional.
  - Tes: `test-unit-reservations` 120/0 (12 baru); `test-front-office-booking`
    75/0 (hot desk tanpa member ditolak, daftar member lalu booking atas nama
    member, superstaff mencentang studio & lounge, back office tanpa
    centang); `test-site-isolation` 1088/0 (izin ke-15, lintas site, matriks);
    `test-admin-nav` 1051/0; `test-coworking-admin`, `test-coworking-extras-ui`,
    `test-members-ui`, `test-staff-permissions`, `test-memberships-and-events`,
    `test-membership-ledger` — 0 gagal setelah `db reset`.
  - **System Reference versi 36** (atas permintaan owner): §21 *Members
    only*, izin ke-15 `site.member_rules`, dua baris tabel front desk; §2
    kolom baru; lede §20, masthead, dan footer.
  - **Dampak di produksi**: Coworking Desk dan semua RO
    langsung khusus member. Co&Co Lokalima belum punya member, jadi hot desk
    belum bisa dipesan sampai ada member aktif (daftar di halaman Member,
    lalu aktifkan lewat pembayaran).

- **DP, bayar sebagian, cicilan kontrak, dan pengakuan pendapatan kontrak per
  bulan** (1 Des, permintaan owner). **PR #31**.
  - **Keputusan owner** (1 Des): (1) kontrak bulanan/sewa diakui **per bulan
    sewa**, berjangkar ke tanggal mulai kontrak, sama dengan membership;
    (2) booking pendek yang lewat dengan DP saja → DP diakui, sisanya tetap
    tagihan; (3) RO10 (lunas Rp7.000.000 dari impor, tanpa jurnal) dicatat ke
    buku besar sesuai tanggal bayarnya.
  - **Migration `20261201180000_reservation_payments_and_periods.sql`** —
    **sudah di produksi** (`apply_migration` sebelum merge). Isinya: `payment_status`
    `partial` (CHECK DROP+ADD); tabel `reservation_payments` (satu baris per
    uang masuk, bisa menunjuk satu termin) dan `reservation_periods` (bulan
    kontrak); kolom ledger `reservation_payment_id` / `reservation_period_id`
    + `post_ledger_entries` membawanya; indeks once-only dipecah per
    reservasi / per pembayaran / per bulan; `record_reservation_payment`
    (jumlah bebas ≤ sisa, rupiah bulat, tidak bertanggal masa depan, atau satu
    termin sebesar nilainya; jurnal bertanggal hari uang masuk);
    `settle_unit_reservation_payment` kini = bayar sisa; completion booking
    pendek melepas saldo diterima di muka (DP saja pun bisa); bayar sisa
    setelah booking dipakai langsung jadi pendapatan;
    `settle_unit_reservation_cancellation` berbasis saldo diterima di muka
    (pengembalian ≤ yang dibayar); `generate_reservation_periods` (bulan
    berjangkar ke tanggal mulai, porsi lewat running total sehingga jumlahnya
    pas, bulan terakhir yang tidak penuh diprorata hari);
    `recognise_due_reservation_periods` (bulan yang lewat diakui, tidak pernah
    melebihi uang yang dibayar; kontrak jadi selesai setelah bulan terakhir);
    backfill: termin berstatus lunas tanpa jurnal diposting (di produksi:
    RO10). Saldo dibayar & diterima di muka selalu dibaca dari buku besar.
  - **Migration `20261201190000_contract_period_end_inclusive.sql`** —
    **sudah di produksi**. Ditemukan saat membaca hasil backfill di produksi:
    impor register menyimpan akhir kontrak sebagai hari terakhir pukul
    23:59:59, sedangkan fungsi membacanya sebagai batas eksklusif, sehingga
    RO10 jadi Rp3.557.377 + Rp3.442.623. Kini waktu lewat tengah malam berarti
    hari itu termasuk; jadwal yang belum diakui disusun ulang. RO10 di produksi:
    16 Nov–15 Des dan 16 Des–15 Jan, masing-masing Rp3.500.000; pembayaran
    Rp7.000.000 bertanggal 16 Nov (tanggal `paid_at` termin dari impor).
  - **Halaman booking**: bagian **Pembayaran** (dibayar / sisa, riwayat,
    tabel termin dengan "Tandai lunas" per termin, status pengakuan bulan
    kontrak, formulir "Catat pembayaran" untuk DP/sebagian dengan tanggal &
    catatan). "Tandai lunas" di atas = terima sisa. Batal biasa hanya untuk
    booking tanpa pembayaran; ada DP → lewat "Batalkan & kembalikan dana"
    (maksimal sebesar yang dibayar). Kartu tarif kontrak tidak lagi meluber
    di ponsel. Dashboard: nama penyewa di jadwal termin menaut ke booking-nya.
  - **Cron**: langkah baru `recognise-contract-months` dan
    `recognise-membership-months`. Yang kedua menyambung
    `recognise_due_membership_periods`, yang sudah ada sejak 23 Nov tapi
    **tidak pernah dipanggil** — iuran member yang dibayar tidak pernah jadi
    pendapatan. Di produksi belum ada membership, jadi belum ada dampak.
    `complete-unit-reservations` kini juga menyelesaikan booking `partial`.
  - Form status bayar membership tidak lagi menawarkan "Dibayar sebagian"
    (CHECK membership tidak punya nilai itu).
  - Tes: `test-unit-reservations` 107/0 (36 baru: DP, sisa, kelebihan bayar,
    pecahan rupiah, tanggal masa depan, DP lalu dipakai, bayar setelah dipakai,
    batal dengan DP, termin, tanggal jurnal, 12 bulan berjangkar tgl 31,
    pengakuan dibatasi uang masuk, bulan prorata, indeks per bulan);
    `test-front-office-booking` 60/0 (DP Rp200.000 lewat HP lalu Tandai lunas
    sisa, front office tak bisa catat bayar/batal biasa, termin kontrak lewat
    HP, cron mengakui 6 bulan = Rp30.000.000 yang dibayar);
    `test-site-isolation` 1054/0; backfill diuji terpisah di lokal (RO10
    tiruan: 1 pembayaran bertanggal bayar, 2 bulan × Rp3.500.000, idempoten);
    `test-coworking-admin`, `test-coworking-extras-ui`, `test-members-ui`,
    `test-staff-permissions`, `test-memberships-and-events`,
    `test-membership-ledger` — 0 gagal setelah `db reset`.
  - **System Reference versi 35** (atas permintaan owner, 1 Des): masthead,
    §2 (tabel baru, harga per mode, fasilitas), §13 (pembayaran bertahap,
    pengakuan per bulan kontrak, refund, indeks once-only tiga kunci, RO10),
    §17 (tujuh langkah cron), §19.22 (fungsi pengakuan membership tak pernah
    dipanggil) dan §19.23 (akhir kontrak ditulis dua cara), §20 (lede, §20.7
    pembayaran ditolak di site ber-`owner_id`, §20.8 cicilan ditutup, §20.9),
    §21 (unit baru, booking di front desk, tabel izin), dan catatan revisi
    untuk PR #28–#31. §20.6 tidak dicek ulang.

- **Pembatalan booking yang sudah lunas, dengan pengembalian dana** (1 Des,
  permintaan owner). **PR #30**.
  - **Migration `20261201150000_unit_reservation_refund.sql`** — **sudah di
    produksi** (diterapkan lewat `apply_migration` sebelum merge). Fungsi baru
    `settle_unit_reservation_cancellation(id, refund, actor, reason)`: satu
    transaksi; pendapatan diterima di muka didebit sebesar total, kas
    dikredit sebesar uang yang dikembalikan, sisanya dikredit ke
    `revenue_coworking` sebagai biaya pembatalan. Default: kembali penuh.
    Kembali sebagian → status `refunded`; kembali Rp0 → tetap `paid`.
    Menolak: belum lunas, sudah selesai (pendapatan sudah diakui), sudah batal,
    jumlah < 0 atau > total, dan baris "lunas" tanpa jurnal pembayaran.
    Jurnal `reservation_refund_issued` (sudah ada di CHECK, baru sekarang
    dipakai) dimasukkan ke indeks `ledger_once_per_reservation`, jadi
    pengembalian ganda ditolak database.
  - Tombol **Batalkan & kembalikan dana** di halaman booking (izin
    `site.billing`; `cancelPaidReservation`): jumlah dikembalikan (default
    penuh), alasan (masuk ke deskripsi jurnal), ringkasan "dikembalikan · biaya
    batal ditahan" sebelum simpan, konfirmasi "catat setelah uangnya benar-benar
    dikembalikan". Setelah batal, halaman menampilkan nominal yang dikembalikan
    dan biaya yang ditahan, dibaca dari buku besar.
  - Warna merah di komponen baru booking (BookingForm, MarkPaid,
    CancelBooking, RefundCancel) diganti dari hex ke `red-50/200/700`, sesuai
    `DESIGN.md`.
  - Tes: `test-unit-reservations` 71/0 (15 baru: penuh, sebagian, Rp0,
    alasan, semua penolakan, indeks once-only menolak posting ganda);
    `test-front-office-booking` 46/0 (front office tidak melihat tombolnya,
    finance mengembalikan Rp450.000 dari Rp600.000 lewat HP, jurnal tiga
    kaki); `test-site-isolation` 1032/0; `test-coworking-admin`,
    `test-coworking-extras-ui`, `test-members-ui`, `test-staff-permissions`,
    `test-memberships-and-events`, `test-membership-ledger` — 0 gagal setelah
    `db reset`.

- **Tandai lunas booking + pengakuan pendapatan otomatis** (1 Des,
  permintaan owner). **PR #29**. Tanpa migration: dua fungsi database yang
  sudah ada dan teruji sejak 21 Nov akhirnya dipanggil aplikasi.
  - Tombol **Tandai lunas** di halaman booking (`markReservationPaid`, izin
    `site.billing`: finance, superstaff, pemilik; global finance). Memanggil
    `settle_unit_reservation_payment`: baris jadi lunas + terkonfirmasi, buku
    besar mencatat kas (debit) / pendapatan diterima di muka (kredit) sebesar
    total. Ada konfirmasi berisi nominal. Front office tidak melihat tombol
    ini; finance tidak melihat tombol Batalkan.
  - Ditolak: kontrak bulanan/sewa (dibayar per termin), booking milik event
    (total 0), dan **site yang punya `owner_id`** — pendapatannya akan diakui
    sebagai milik Cosystem, padahal bagi hasil belum diputuskan (§20.7).
    Co&Co Lokalima tidak punya `owner_id`, jadi bisa dipakai.
  - Cron harian langkah baru **`complete-unit-reservations`** (setelah
    `complete-bookings`): booking per jam/harian yang lunas dan sudah lewat →
    `settle_unit_reservation_completion` (pendapatan diterima di muka →
    `revenue_coworking`, status selesai). Hanya yang pembayarannya punya
    jurnal `reservation_payment_received`; baris "lunas" tanpa jurnal (bisa
    dari impor) dilewati dan namanya dicatat di `cron_runs.notes`. Label
    langkahnya ditambahkan di `/admin/cron`.
  - Tes: `test-front-office-booking` 37/0 (14 baru: tombol per peran, jurnal
    kas/diterima di muka, cron menyelesaikan dan mengakui pendapatan, saldo
    nol, baris tanpa jurnal dibiarkan); `test-site-isolation` 1015/0 (baris
    baru lintas site + matriks `site.billing`, tidak ada jurnal yang
    terposting); `test-unit-reservations`, `test-coworking-admin` (urutan:
    harus pertama setelah `db reset`, ia mengharapkan tabel site kosong),
    `test-coworking-extras-ui`, `test-members-ui`, `test-staff-permissions`,
    `test-memberships-and-events`, `test-membership-ledger` — 0 gagal.
  - Belum: membatalkan booking yang sudah lunas (jurnal pengembalian), DP /
    bayar sebagian, cicilan kontrak (ROADMAP §7).

- **Studio, Lounge, dan booking dari Site Management** (1 Des, permintaan
  owner). **PR #28**.
  - **Migration `20261201120000_studio_lounge_front_office_booking.sql`
    — sudah di produksi** (lewat `apply_migration`, versi produksi dicap saat
    apply seperti migration lain). Isinya: tipe unit `studio` (CHECK
    dilebarkan DROP+ADD, §19.9; `exclusive_use` otomatis true); fasilitas
    `lounge` "Lounge bersama", label `pantry` jadi "Dapur / pantry bersama";
    `create_unit_reservation_if_available` di-DROP dan dibuat ulang dengan
    `p_tenant_name`, `p_tenant_contact`, `p_notes` (pemesan tanpa akun), error
    `holder_required`, dan **total = tarif × lama × kursi** (per jam, boleh
    pecahan; per hari, dibulatkan ke atas). Sebelumnya 2 jam ruang rapat
    dihitung 1 jam. `p_expires_hours` NULL = tidak kedaluwarsa. Fungsi ini
    belum dipanggil kode mana pun sebelum PR ini, jadi apply lebih dulu dari
    deploy aman.
  - **Booking baru di Kalender** (`/site/[id]/calendar`, izin
    `site.reservations`): unit per jam (ruang rapat, studio) dan harian (hot
    desk, dengan jumlah kursi). Cek jam operasional site, perkiraan harga,
    pesan error yang bisa dibaca (bentrok, kapasitas penuh). Setelah simpan
    langsung ke halaman booking. Unit bulanan/sewa tidak ditawarkan.
    "Tambah event" jadi tombol sekunder di sampingnya.
  - **Batalkan booking** di halaman booking: hanya booking per jam/harian,
    belum lunas, bukan milik event. Halaman booking kini menampilkan Total +
    Tarif per jam/hari (bukan "nilai kontrak /bln"), kontak, catatan, kursi.
  - **Data Co&Co Lokalima di produksi** (atas jawaban owner): unit
    "Coworking Desk" (hot desk, harian, 25 kursi, Rp75.000), unit "Studio"
    (studio, per jam, 4 orang, Rp300.000), RO12 kapasitas 1 → 6, paket member
    "Coworking Bulanan" Rp1.000.000/bulan (hot desk termasuk), fasilitas
    gedung Dapur/pantry bersama + Lounge bersama.
  - Tes: `test-unit-reservations` 56/0 (11 baru: studio, pemesan tanpa akun,
    harga per jam/hari, override harga); `test-site-isolation` 997/0 (baris
    baru create/cancel lintas site dan matriks); skrip baru
    `scripts/test-front-office-booking.js` 23/0 (desktop + iPhone 13);
    `test-coworking-admin` (disesuaikan dengan tombol Ubah detail site),
    `test-coworking-extras-ui`, `test-members-ui`, `test-staff-permissions`,
    `test-memberships-and-events`, `test-membership-ledger` — semua 0 gagal,
    setelah `supabase db reset` lokal.
  - Belum: pembayaran booking dan pemotongan kuota member (lihat ROADMAP §7).
  - Label tipe unit `private_room` diganti "Ruang privat" → **"Private
    office"** (permintaan owner; hanya label di `taxonomy.ts`, nilai di
    database tetap `private_room`, tanpa migration).

- **Daftar unit di `/site/[id]` rapi di ponsel** (1 Des, laporan owner
  dengan screenshot iPhone). Daftar unit di `UnitManager` bukan `<table>`,
  tapi baris flex satu garis: di ponsel kolom nama dipaksa menyusut hampir nol
  (teks "Sewa · kapasitas 1 · 20.04 m²" terlipat dan bertabrakan dengan
  harga), sementara tombol Nonaktifkan terpotong di tepi kartu. Kini di bawah
  `sm` baris jadi dua bagian — nama dan keterangan di atas; harga, status, dan
  tombol di bawah (`flex-wrap`); berdampingan mulai `sm`. Tombol "Tambah
  unit" `whitespace-nowrap`. Dicek dengan CSS Tailwind proyek di Chromium
  profil iPhone 13: keterangan satu baris, halaman 390px.
  **PR #27**.

- **Dokumen navigasi publik disesuaikan dengan PR #24** (1 Des, permintaan
  owner): `DESIGN.md` §7 dan README **artifact Design System versi 7** tidak
  lagi menyebut menu Resources; Marketplace dan List Your Property tercatat
  di footer dengan chip "alpha", plus susunan tautan footer. Komentar
  `NavDropdown.tsx` ikut disesuaikan. Tidak ada perubahan perilaku.
  **PR #27**.

- **Aturan tata letak dashboard di `DESIGN.md` §3** (1 Des, permintaan
  owner, susulan PR #25): `<main>` dashboard wajib `min-w-0`; tabel lebar
  wajib dibungkus `overflow-x-auto` di dalam kartunya; item grid berisi teks
  panjang diberi `min-w-0`. **Artifact Cosystem Design System versi 5**
  memuat aturan yang sama (README "Bentuk dan ruang" dan komponen Card).
  **PR #26**.
- **Tabel bergulir ke samping di ponsel** (1 Des, laporan owner dari ponsel:
  teks tabel terlipat bertumpuk karena kolom dipaksa mengikuti lebar layar).
  24 tabel kini `w-full min-w-max` di dalam `overflow-x-auto`: kolom selebar
  isinya, tabel digulir. Lebar minimum angka tetap (`style={{ minWidth }}`,
  `min-w-[980px]`) dihapus. Dikecualikan: grid kalender minggu (lebar tetap
  900px, memang begitu) dan struk `/account/receipts/[id]`. Dicek di Chromium
  dengan profil iPhone 13: baris turun dari 96px (terlipat) ke 42px (satu
  baris), halaman tetap 390px. `DESIGN.md` §3 dan **artifact Design System
  versi 6** memuat aturan `min-w-max`. **PR #26**.
- **Detail site tampil dulu, ubah lewat tombol** (1 Des, permintaan owner):
  `SiteDetailForm` di `/site/[id]` dulu langsung berupa form yang bisa
  diedit. Kini menampilkan data (nama, tipe, area, status, pemilik — hanya
  untuk superadmin, alamat, tautan Google Maps, jam operasional, catatan;
  kosong tampil "—"), dengan tombol **Ubah** di kanan judul bagi yang punya
  `site.settings`. Form punya Simpan dan Batal; setelah tersimpan kembali ke
  tampilan data dengan pesan "Tersimpan." Pola ini sama dengan bagian Unit dan
  Fasilitas, yang sudah memakai tombol Ubah. `tsc` dan eslint bersih; belum
  dicek visual (halaman perlu login dan Supabase).
  **PR #26**.

- **Latar dashboard belang karena tabel melebar** (1 Des, permintaan
  owner, branch `claude/elegant-knuth-26kni8`). Penyebab: `<main>` di shell
  dashboard adalah flex item `flex-1` tanpa `min-w-0`, jadi `min-width:auto`
  membiarkan tabel lebar mendorong `<main>` melewati layar, sementara latar
  `bg-canvas` di wrapper berhenti di lebar viewport → pita putih di kanan.
  `overflow-x-auto` di dalamnya pun tidak bekerja karena induknya ikut
  melebar. Perbaikan: `min-w-0` di semua 42 `<main>` yang memakai
  `md:ml-(--sidebar-w)` / `--dash-sidebar-w` (admin, owner, site, account);
  tabel di kartu `overflow-hidden` dibungkus `overflow-x-auto` (`/site`,
  dashboard site ×2, item booking, statement pemilik, editor tarif, dan
  kartu tabel admin users/consultations/listings); kartu Stat dashboard site
  diberi `min-w-0` + `break-words`. Dicek di Chromium dengan struktur yang
  sama: sebelum, `<main>` 1964px di viewport 1280px; sesudah, 1280px dan
  tabel bergulir di dalam kartunya. `tsc` bersih, eslint 0 error.
  **PR #25**.

- **Marketplace & List Your Property pindah ke footer** (1 Des, permintaan
  owner), masing-masing diberi chip "alpha" (`bg-brand-soft text-brand-ink`).
  Dropdown header **Resources dihapus**: isinya tinggal Contact, yang sudah
  dijangkau lewat Pricing dan footer. String `nav.resources`,
  `nav.r.*Blurb` ikut dibuang. `test-homepage-links` kini mencari Marketplace
  di footer dan memastikan header tidak lagi menautkan `/listings`;
  `test-language-switch` memakai "Syarat & Ketentuan" sebagai pengganti
  "Sumber Daya". Kedua suite belum dijalankan di session ini (Docker tidak
  aktif, jadi tanpa Supabase lokal); render footer/header diperiksa lewat
  build produksi + screenshot. **PR #24**.

- **Hapus SVG template Vercel di `public/`** (30 Nov, permintaan owner):
  `vercel.svg`, `next.svg`, `file.svg`, `globe.svg`, `window.svg` — sisa
  `create-next-app`, tidak dirujuk di mana pun. **PR #23**.

- **Aturan baru di `CLAUDE.md`** (29 Nov, permintaan owner): sebelum merge
  ke `main`, `PROGRESS.md` harus sudah diupdate di PR yang sama — bukan
  disusulkan lewat PR dokumentasi terpisah seperti #16 dan #19.
- **Link Home di menu user** (29 Nov, branch `claude/sharp-bohr-s4ibk7`,
  permintaan owner). Paling atas di `UserMenu` (navbar publik dan semua
  dashboard): "Home"/"Beranda" (`nav.home`) ke `/`. Untuk sementara memang
  hanya kembali ke beranda. Dicek di stack lokal: link pertama menu = `/` di
  `/admin` dan `/account`, desktop dan ponsel (JS mati di ponsel);
  test-admin-nav 941/0.
  Di-merge lewat PR #18 (`d331ba9`). **System Reference versi 34** (atas
  permintaan owner): §3 menyebut link Home, plus catatan revisi di footer.
- **Tombol user di kanan atas semua dashboard** (29 Nov, branch
  `claude/sharp-bohr-s4ibk7`, permintaan owner). Tombol avatar dari navbar
  publik (area kerja Admin/Site/Property/Survey + My Account + Sign Out)
  kini juga ada di `/admin`, `/site`, `/survey`, `/owner` (lewat
  `AppSidebar`) dan `/account` (layout baru `src/app/account/layout.tsx`).
  Komponennya satu: `src/components/layout/UserMenu.tsx` (dipakai juga oleh
  `NavbarClient`), dibungkus `DashboardUserMenu.tsx` (fixed kanan atas; di
  ponsel di bar gelap, dari md mengambang di atas header halaman;
  `print:hidden`). Menu kini `<details>` (jalan tanpa JS, §19.14) dan
  panahnya SVG — ikon font sempat melebar jadi teks "expand_more" sebelum
  font termuat dan menutupi tombol drawer ponsel (tertangkap
  `test-admin-nav.js`). `DashboardUserMenu` dirender **setelah**
  `SidebarShell` agar `details` pertama di halaman tetap drawer sidebar.
  Diuji di stack Supabase lokal: test-admin-nav 941/0, test-admin-drawer 20,
  test-homepage-links 23 (diperbarui untuk tombol hero "Kontak Kami"),
  test-language-switch 108, test-login-no-js 22. `test-sidebar-collapse`
  gagal di kasus *pemilik* karena mengharapkan label Indonesia ("Ciutkan
  sidebar") padahal browser tes ber-locale Inggris sejak `37e5dc4` — sudah
  gagal sebelum perubahan ini, belum diperbaiki.
  **System Reference versi 33** (atas permintaan owner): §3 *The header's
  account menu* kini mencakup dashboard, plus catatan revisi di footer.
- **Menu akun di navbar publik: area kerja per izin** (28 Nov, branch
  `claude/sharp-bohr-s4ibk7`, permintaan owner). Di atas "My Account" kini
  muncul Admin (`/admin`), Site (`/site`), Property (`/owner`), Survey
  (`/survey`) — hanya yang boleh dibuka user itu. Aturannya
  `accountAreas()` di `src/lib/nav/menu.ts`, memakai `getNavContext()` yang
  sama dengan sidebar: Admin = `DASHBOARD_PERMISSIONS`; Site =
  `SITE_REQUIRES` atau ≥1 site terjangkau; Property = owner aktif yang punya
  properti (`isOwner`); Survey = `surveys.input`. Matriks per peran dicek
  dengan skrip lokal (superadmin/admin_general: Admin·Site·Survey;
  admin_listings: Admin·Survey; admin_finance: Admin·Site; surveyor: Survey;
  tamu: kosong). `scripts/test-admin-nav.js` belum diperluas ke menu ini.
  Di-merge lewat PR #15 (`512931e`). **System Reference versi 32**
  (atas permintaan owner): §3 subbagian baru *The header's account menu*,
  plus catatan revisi di footer (PR #14 disebut sebagai perubahan tampilan).
- **Hero beranda: satu tombol "Contact Us"** (28 Nov, branch
  `claude/sharp-bohr-s4ibk7`, permintaan owner). "Start Free Trial" diganti
  "Contact Us"/"Kontak Kami" (`nav.contact`, tetap ke `/contact`); tombol
  "Watch Demo" dihapus. String `nav.startTrial` dan `home.hero.demo` ikut
  dihapus karena tak dipakai lagi. CTA penutup ("Let's Talk") tidak diubah.
- **Favicon sendiri** (28 Nov, branch `claude/affectionate-noether-iakdxr`).
  Favicon Vercel bawaan template diganti **titik oranye** dari wordmark
  (usulan E, dipilih owner dari enam varian; sempat terpasang C — "c." di
  tile gelap — lalu diganti). Lingkaran `#F36B21` polos, latar transparan.
  File: `src/app/icon.svg` (sumber), `favicon.ico` (16/32/48),
  `apple-icon.png` (180, alas putih karena iOS mengisi transparan dengan
  hitam). Terverifikasi lewat `next dev`: ketiga `<link>` muncul di
  `<head>`. **PR #13 di-merge ke `main` 28 Nov** (`966604b`) atas
  perintah owner. Susulan: `public/apple-touch-icon.png` dan
  `apple-touch-icon-precomposed.png` (salinan `apple-icon.png`) — keduanya
  404 di produksi, padahal Safari/iOS memintanya langsung di root.
  **PR #21**, di-merge 30 Nov.
- **`CLAUDE.md`: catatan `PROGRESS.md` wajib menyebut nomor PR** (30 Nov,
  permintaan owner). **PR #22**.

- **Undangan pemilik terikat ke email yang dikonfirmasi** (28 Nov, branch
  `claude/owner-invite-email`, PR #11 di-merge atas persetujuan owner).
  **Migration `20261128150000_owner_invite_email.sql` diterapkan ke produksi
  28 Nov lewat MCP `apply_migration`** (tercatat sebagai `20261128122405`).
  Terverifikasi: kolom `email` + CHECK ada; satu versi fungsi, SECURITY
  DEFINER, `search_path=public, pg_temp`, ACL `postgres` + `service_role`
  saja; anon/authenticated tidak bisa EXECUTE; grant tabel `owner_invites`
  ke anon/authenticated/PUBLIC nol; RLS aktif; data tidak berubah (1
  undangan, 3 pemilik).
  - `owner_invites.email` (huruf kecil, disalin dari `owners.email` saat
    undangan dibuat — salinan, bukan join). `redeem_owner_invite` kini menolak
    `invite_email_missing` (undangan lama tanpa alamat), `invite_email_mismatch`,
    dan `invite_email_unconfirmed`, sebelum menyentuh `owners`. Fungsi jadi
    `SECURITY DEFINER` + `search_path` dikunci (§19.21).
  - **Celah tambahan yang ditemukan di produksi dan ditutup di migration yang
    sama:** EXECUTE `redeem_owner_invite` dipegang `PUBLIC`, `anon`,
    `authenticated`, dan `owner_invites` memberi grant tabel penuh ke anon/
    authenticated — keduanya hanya tertahan RLS. Kini service_role saja.
  - Data produksi saat ditulis: 1 undangan (kedaluwarsa), 0 terbuka, 3 pemilik
    semua ber-email — tidak ada undangan berjalan yang rusak.
  - App: `createOwnerInvite` menolak pemilik tanpa email valid, menyimpan
    email, menyebutnya di pesan WhatsApp dan di panel admin; tiga kalimat i18n
    baru untuk halaman undangan.
  - Tes: `test-portal-isolation` (+ undangan tanpa alamat, email beda, email
    belum dikonfirmasi → tidak terpakai → setelah konfirmasi berhasil sekali,
    anon tak bisa EXECUTE/baca); `test-staff-permissions` (+ email disimpan
    huruf kecil, pemilik tanpa email ditolak).

- **PR #10 (`/dashboard` → `/account`) di-merge** (`4547da8`) atas persetujuan
  owner; **deploy produksi terverifikasi**: `www.cosystem.co/dashboard/statement?months=3`
  → 308 `/account/statement?months=3` sekitar satu menit setelah merge. System
  Reference versi 30 mencatat merge-nya.

- **Fase 3b — area pelanggan `/dashboard` → `/account`** (28 Nov, branch
  `claude/account-phase-3b`, PR terpisah menunggu persetujuan owner; **tanpa
  migration**, rename murni — perilaku, izin, data tidak berubah).
  - `git mv src/app/dashboard src/app/account` (10 halaman) dan
    `DashboardSidebar` → `AccountSidebar`. Label: kunci i18n `nav.dashboard`
    → `nav.account` = "Akun Saya" / "My Account" (cookie bahasa), dipakai menu
    pengguna di header dan item pertama sidebar.
  - Redirect 308 di `next.config.ts` (`/dashboard` dan `/dashboard/:path*` →
    `/account/...`, query ikut), mengikuti pola `/admin/coworking` → `/site`.
    Redirect config jalan sebelum `proxy.ts`, jadi pengunjung belum masuk
    dialihkan dulu lalu ditangkap aturan login `/account`. Tujuan selalu di
    bawah `/account`, jadi tidak bisa jadi open redirect; Next.js juga lebih
    dulu menormalkan `//` dan `\` dalam path ke origin yang sama.
  - Rujukan yang diganti: `proxy.ts` PROTECTED_PREFIXES, `landingPath`
    (fallback tamu), `safeNext` fallback, `signInWithGoogle`/`signUpWithEmail`
    /`signOut` default, `LoginForm`, menu pengguna di header, sidebar, tautan
    di alur booking/viewing/konsultasi, `revalidatePath` di saved/credit
    actions, email konfirmasi konsultasi (webhook Xendit), `returnUrl` Xendit,
    redirect login di halaman akun. **Tidak** diubah: `/site/[id]/dashboard`,
    "Admin Dashboard", `DASHBOARD_PERMISSIONS`, variabel CSS `--dash-sidebar-w`.
  - Tes: `test-account-redirect` baru (45 check: 308 + path/query utuh, POST
    tetap 308, 12 varian open-redirect lewat request mentah — tiap hop tetap di
    origin, ikut di browser masuk/keluar, label sidebar, grep `src/`).
    `test-login-no-js` diperbaiki untuk header V7 (tautan "Masuk" + CTA ke
    `/contact`; `?mode=signup` tetap membuka form daftar) — **hijau lagi**.
    `test-admin-nav`, `test-portal-isolation`, `test-safe-next`,
    `test-sidebar-collapse` menyesuaikan path. 19 suite hijau di DB bersih.
  - Catatan: proxy mengirim pengunjung belum masuk ke `/?login=1` tanpa
    membawa path asalnya (perilaku lama, tidak diubah di PR rename ini).
  - System Reference **versi 29** (atas permintaan owner): §16 jadi
    *Customer account (`/account`)* + catatan redirect 308, rute di §15,
    aturan landing & catatan sidebar di §3, rail, Fig. 1, §22, footer. Footer
    menyebut bahwa versi ini mendahului merge PR #10.

- **Fase 3 — Site Management per pemilik site & staf site** (28 Nov, branch
  `claude/site-management-phase-3-inventory-uyamoo`, PR #9 di-merge atas
  persetujuan owner). **Migration `20261128120000_site_staff_invites.sql`
  diterapkan ke produksi 28 Nov lewat MCP `apply_migration`** (versi tercatat
  `20261128115051`). Terverifikasi: RLS aktif, 0 policy, tanpa grant
  anon/authenticated; `redeem_site_staff_invite` SECURITY DEFINER,
  `search_path=public, pg_temp`, EXECUTE hanya service_role (+ owner
  postgres); `site_staff` dan `site_staff_invites` 0 baris; `owner_id`
  Co&co Lokalima tetap kosong.
  Inventaris action/route/halaman disetujui owner sebelum kode ditulis.
  - `src/lib/auth/site-permissions.ts` (murni): relasi site — pemilik
    (owners.portal_access='active' + sites.owner_id), superstaff,
    front_office, back_office, finance — → 14 izin `site.*`. Global:
    operate_all = semua kecuali billing/staff/revenue; finance_all = billing +
    revenue + lihat; superadmin semua. `site.revenue` (sewa terikat, barang
    terjual, HPP, margin) **tidak dipegang peran site mana pun** sampai §20.7.
    `site.documents.view` = finance hanya invoice/receipt.
  - `src/lib/auth/site-access.ts`: `requireSiteAccess`, `requireRecordAccess`
    (site record anak dari DB; siteId client yang tidak cocok = NotFoundError),
    `requireSitePage` (404 untuk "tidak ada" dan "bukan milikmu"), dibaca ulang
    tiap panggilan. Semua action site, route dokumen, halaman `/site` memakai
    ini. Gate `/site` kini menerima pemilik/staf site non-staf.
  - Celah lama yang ikut tertutup: `setMembershipStatus`/`setMembershipPayment`
    dan `setReservationUtilities` tanpa filter site; rilis ruangan
    `setEventStatus` lintas site; item/plan site lain; unduhan dokumen mana pun;
    admin_general bisa mengisi `owner_id`; `listOwnerOptions` bocor ke semua staf site.
  - **B4** (commit terpisah): `createMembership` selalu `unpaid`; lunas hanya
    lewat `settle_membership_payment`.
  - Staf & undangan: migration `20261128120000_site_staff_invites.sql`
    (hash token saja, RLS tanpa policy, grant dicabut; `redeem_site_staff_invite`
    SECURITY DEFINER karena membaca `auth.users`, EXECUTE hanya service_role).
    Pemilik mengundang semua peran, superstaff tidak bisa superstaff. Tautan +
    WhatsApp, tanpa email (seperti undangan pemilik). `/site/[id]/staff`,
    `/invite/site/[token]`.
  - Sidebar: tiap site satu grup (Overview, Dashboard, Members, Calendar,
    Staff), difilter izin site viewer. "All sites" untuk staf global atau yang
    punya >1 site; pemilik/staf satu site dialihkan dari `/site` ke site-nya.
  - Tes: `test-site-isolation` 958 check (lintas-site 41 action × 5 orang +
    route + halaman + snapshot B, matriks 30 action × 12 orang, uang,
    eskalasi, pencabutan, undangan, B4, sidebar). Dibuktikan bisa merah
    (cek site record `setMembershipStatus` dilepas → 4 gagal; tidak dikomit).
    `test-staff-permissions` (609) dan `test-admin-nav` (831) disesuaikan.
    17 suite lain hijau di DB lokal bersih, **kecuali `test-login-no-js`**
    yang sudah merah sebelum PR ini: ia mencari tautan header
    `/auth/login?mode=signup` yang hilang sejak navbar V7 (tidak ada di
    `origin/main`).
  - Tiga fitur yang izinnya sudah ada tapi action-nya belum (buat reservasi,
    tandai cicilan lunas, status bayar reservasi) dicatat di `ROADMAP.md` §7.
  - **Review owner atas PR #9** (di branch yang sama):
    (1) `setMembershipPayment` menolak keluar dari `paid` (dan `refunded` dari
    status apa pun) untuk semua peran termasuk global — refund belum punya
    kebijakan & jurnal balik. Penjaganya di dalam UPDATE (`neq paid`), bukan
    hanya dibaca sebelumnya. Jalur lain ke `memberships.payment_status`: hanya
    `createMembership` (dikunci `unpaid`) dan `settle_membership_payment`;
    anon/authenticated tertahan RLS (aktif, tanpa policy). Pilihan "refunded"
    dihapus dari UI, membership lunas tampil "Lunas" tanpa dropdown.
    (2) `redeem_site_staff_invite` mensyaratkan `email_confirmed_at IS NOT
    NULL` (`invite_email_unconfirmed`); file migration diubah langsung karena
    belum diterapkan. (3) Item Portal Pemilik properti hanya tampil kalau
    pemilik punya ≥1 properti (`getNavContext`); pemilik yang hanya punya site
    melihat Site Management saja. Gate `/owner` tidak berubah.

- **Panduan desain V7 tertulis** (28 Nov). `DESIGN.md` di root (aturan:
  warna, tipografi, radius, bayangan, komponen, logo, teks, halaman tanpa
  prototype) dan artifact **Cosystem Design System**
  <https://claude.ai/artifact/52wLDrjHLDbbgfiCYg2qyN> (token, 10 komponen
  dengan pratinjau statis, logo, foto; privat sampai dibagikan owner).
  `AGENTS.md` kini menunjuk keduanya. Urutan kalau aturan berubah: kode →
  `DESIGN.md` → artifact.

- **Alur booking & viewing V7 + bug instruksi pembayaran** (28 Nov, PR #7,
  merge `3ccb091`; tanpa migration).
  **Bug produksi yang diperbaiki:** langkah 3 kedua alur membaca field datar
  lama (`intent.bankName`, `intent.totalAmount`) padahal API mengirim
  `PaymentIntent` dengan detail di `intent.action` → layar menampilkan
  "IDR NaN" dan rekening kosong. Booking/viewing tetap tercatat; hanya
  instruksinya yang hilang. Sekarang `src/components/checkout/PaymentInstructions`
  membaca `intent.action` dan `payableAmount` dari server. Komponen bersama
  baru: `FlowSteps`, `CheckoutHeader`, `PaymentInstructions`, `styles.ts`.
  Diuji lokal sampai langkah pembayaran, desktop + 390px, ID + EN.
  Dicatat di Reference atas permintaan owner: **§19.20** baru + rujukan dari
  §11 (versi 26). Tamu yang terdampak tidak ditindaklanjuti (keputusan owner).

- **Navbar "Masuk" + bahasa bawaan EN** (28 Nov, PR #12, merge `448637f`,
  deploy dikonfirmasi owner). Pil kanan bar kini "Masuk" → `/auth/login` di
  semua lebar; "Coba Gratis" hanya di hero/CTA. `getLocale()`: cookie →
  `id` bila tag pertama Accept-Language `id` → `en`. Catatan untuk yang
  mengecek di iPhone: Safari **Page Zoom** per situs (mis. 50%) membuat
  halaman berlebar ~860px sehingga tampil 3 kolom — bukan bug layout.

- **Listing V7 — daftar & detail** (28 Nov, PR #6, merge `e175932`;
  tanpa migration). `/listings`: header krem + filter
  mengambang, kartu V7 (seluruh kartu tautan, tombol simpan z-10 di atasnya),
  banner pemilik pindah ke bawah hasil. `/listings/[slug]`: judul besar, chip
  spesifikasi, kartu RLA/pro-kontra/fasilitas/area, kotak booking pil +
  segmented tab. Ikut diperbaiki: kartu menulis skor RLA "/5" padahal
  `rla_score` rata-rata 1–10 → "/10"; "Curated"/"Watch Video" di galeri
  diterjemahkan; jenis properti pakai label terjemahan. Tes tautan 25/25, tes
  bahasa 103/103, tsc bersih. Screenshot dari Supabase lokal dengan 3 listing
  contoh (foto homepage) — host Supabase produksi tidak terjangkau dari
  container. **Belum**: di ponsel kotak booking ada di paling bawah halaman
  detail (perilaku lama, layak jadi bar CTA menempel).

- **Redesign V7 — design system, homepage, shell dashboard** (28 Nov, PR #5,
  di-merge ke `main` sebagai `630ee4c`; **tanpa migration**). Deploy Vercel
  produksi belum diverifikasi dari sini — penanda unik commit ini di HTML
  publik: `cosystem-logo.png`.
  Bahan dari owner: prototype HTML V7, copy `COSYSTEM_COPYWRITING_V7`, foto
  `COSYSTEM_PHOTO_ASSETS_FINAL`, logo, dan mockup laptop+ponsel (dipakai
  sebagai acuan gaya dashboard).
  - **Token, bukan hex.** `@theme` di `globals.css`: `brand` #F36B21,
    `brand-strong`, `brand-ink` #C2410C (teks oranye di atas putih; oranye
    murni hanya ~3:1), `brand-soft`, `brand-light`, `ink`/`ink-2`/`ink-3`,
    `line`/`line-strong`, `cream`/`cream-2`, `canvas`, `panel`, `success-*`.
    Codemod mengganti ±2.600 kelas `*-[#hex]` di 124 file ke token ini. Hijau
    lama → oranye, navy → ink; chip status hijau (Aktif/Lunas) → `success-*`,
    tetap hijau. Skor RLA, warna aliran pendapatan, dan email HTML tidak
    diubah. `src/lib/design-tokens.ts` = salinan JS untuk SVG/inline style.
  - Font Public Sans → **Inter**. Resep tombol pil di
    `src/components/brand/styles.ts`; logo `src/components/brand/Logo.tsx`
    (PNG hitam & putih di `public/brand/`).
  - **Homepage** ditulis ulang mengikuti V7 (hero, 6 fitur, showcase, 4
    model ruang, CTA). Navbar Product/Solutions/Pricing/Resources
    (`nav-items.ts`, satu sumber untuk desktop & ponsel), footer satu baris.
    Teks ID adalah terjemahan saya — **perlu dicek owner**. "Run Your Space."
    dibiarkan Inggris di kedua bahasa.
  - CTA yang menunjuk hal yang belum ada: Start Free Trial, Pricing, Let's
    Talk → `/contact`; Watch Demo → `/#platform`. Marketplace & Daftarkan
    Properti pindah ke menu Resources (bagian listing di homepage hilang).
  - **Dashboard**: `SidebarShell` dan `DashboardSidebar` → panel gelap, logo
    putih, item aktif pil oranye; kartu `rounded-2xl` + `shadow-card` di
    halaman dashboard. Perilaku sidebar tidak berubah.
  - Diuji lokal (Supabase lokal + admin seed): `test-homepage-links` 22/22,
    `test-language-switch` 103/103, `tsc`, `npm run build`. Screenshot
    desktop & 390px untuk `/`, `/admin`, `/site`, `/dashboard`. `/owner`
    tidak dilihat dengan akun pemilik (shell-nya sama).

- **Fase 2 — satu shell dan satu sidebar** (26 Nov, branch
  `claude/magical-noether-o20z08`, PR menunggu persetujuan owner; **tanpa
  migration**). URL tidak berubah; gate tidak digabung.
  - `src/lib/nav/menu.ts` (murni, tanpa import server): katalog menu + `buildMenu`,
    `landingPath`, `activeItemHref`. Aturan: daftar `requires` sebuah item =
    daftar yang sama yang dipakai halamannya di `requirePermissionOrRedirect`.
    Tiga bagian — **Admin Management**, **Site Management**, **Marketplace**;
    item, grup, dan bagian kosong tidak digambar (surveyor hanya melihat
    "Surveys" di bawah Marketplace). Pemilik properti aktif melihat 7 item
    `/owner` di Marketplace (grup "Portal Pemilik"). Orang dengan beberapa
    relasi melihat gabungannya; tidak ada pemilih peran.
  - `src/lib/nav/server.ts` (`getNavContext`, `defaultLanding`) dan
    `src/lib/sites/accessible.ts` (`accessibleSites(viewer)`: sekarang hanya
    cabang global `sites.operate_all`/`sites.finance_all`; Fase 3 menambah
    site milik/tempat ia staf di file yang sama).
  - `AppSidebar` (server) + `SidebarShell` (client) menggantikan `AdminSidebar`
    dan `OwnerSidebar` (dihapus). `DashboardSidebar` (/dashboard) tidak disentuh.
    Perilaku dipertahankan: ciut ke rail 72px (cookie `cosystem_sidebar`,
    `data-sidebar`, `--sidebar-w`), laci ponsel `<details>`, jalan tanpa JS.
    Halaman `/survey` dan `/survey/[id]` kini memakai sidebar yang sama
    (dulu header gelap tanpa sidebar).
  - Gate tetap terpisah: `/admin`,`/site`,`/survey` = gate staf; `/owner` =
    `requireOwner`. Shell hanya menampilkan.
  - Halaman bawaan setelah login (`signInWithEmail`, `/auth/login`,
    `/auth/callback`, `/admin-login`) tanpa tujuan eksplisit: staf → item
    pertama menunya (surveyor → `/survey`, lainnya → `/admin`), pemilik
    non-staf → `/owner`, lainnya → `/dashboard`. `?next=` eksplisit tetap menang.
  - Dua celah penegakan ditutup: (1) `/site/[id]` menerima `sites.finance_all`
    tapi `getAmenityAssignments` menuntut `sites.operate_all` → **500** untuk
    admin_finance (bug lama, baru terlihat setelah tautannya tampil; kini
    pembacaan menerima keduanya, penulisan tetap operate_all); (2)
    `/admin/users?tab=admins` terbuka untuk `users.manage` meski item menunya
    hanya untuk `staff.manage` → kini dialihkan ke `/admin/users`, dan tab-nya
    disembunyikan. Catatan: tab "All Users" masih memuat baris staf beserta
    chip perannya untuk `users.manage` (perilaku Fase 1, tidak diubah).
  - Label chrome sidebar (tombol ciutkan, "kembali") berbahasa Inggris untuk
    staf (admin memang tidak diterjemahkan), mengikuti sakelar bahasa untuk
    pemilik non-staf. Label item `/owner` selalu mengikuti sakelar.
  - Tes: `test-admin-nav` ditulis ulang (364 check: matriks tulisan tangan
    untuk 5 peran + pemilik + pemilik-staf + tamu + pemilik undangan; tiap URL
    tersembunyi ditolak, tiap URL tampil terbuka; dengan/tanpa JS; laci ponsel;
    landing; satu item aktif; tak ada halaman tanpa tautan).
    `test-sidebar-collapse` kini 157 check untuk superadmin, admin_finance,
    surveyor, pemilik, pemilik+staf, dan /dashboard.
  - Review owner atas PR #4: `/admin` kini menggating tiap widget (data
    listing/konsultasi/review hanya untuk `listings.manage`/`bookings.operate`;
    integritas buku besar `finance.view`; refund `finance.view|operate`; permintaan
    pemilik; peringatan komisi `listings.manage|finance.view`). Viewer tanpa widget
    → `defaultLanding()`; item Dashboard hanya untuk pemegang izin widget
    (`DASHBOARD_PERMISSIONS`). `safeNext` menolak backslash, karakter kontrol,
    dan bentuk ter-decode (`scripts/test-safe-next.js`). Tes nav dibuktikan bisa
    merah dengan merusak satu aturan menu dan satu guard halaman (tidak dikomit).
  - Ledger/buku besar dan "refund" **tidak punya halaman sendiri** — refund kredit
    ada di dashboard `/admin` (`PendingCreditRefunds`), integritas buku besar
    juga di sana. Menu hanya menautkan halaman yang ada; tidak ada halaman baru.

- **Tugas kecil sebelum Fase 2** (26 Nov, branch `claude/bold-cerf-luyq4o`,
  PR #2 di-merge, migration diterapkan ke produksi).
  - `createAdminUser` fail-closed: peran staf hanya diberikan kalau form
    mengirim `role` secara eksplisit dan valid; tanpa field / field kosong =
    user biasa, tanpa baris `staff_roles`. Tidak ada default "superadmin" dan
    field lama `is_admin` tidak dibaca lagi. `CreateUserForm` tidak pernah
    mengirim role; `CreateAdminForm` kini wajib memilih peran (default "Choose a
    role…", bukan Superadmin).
  - Migration `20261126180000_drop_admin_email_hook.sql`: hapus
    `trg_set_admin_flag` + `set_admin_flag()`. Baris `staff_roles` yang ada tidak
    disentuh. **Diterapkan ke produksi 26 Nov atas persetujuan owner** (MCP `apply_migration`); terverifikasi: trigger dan fungsi 0, superadmin tetap 2.
  - Akibat: suite UI yang login sebagai `admin@verihome.id` tidak lagi dapat
    superadmin otomatis. Pakai `node scripts/seed-test-admin.js` (lokal saja,
    menolak URL non-lokal) setelah `db reset`.
  - `test-staff-permissions` 809 check (+ kasus fail-closed, + hook sudah
    hilang dan mendaftar sebagai `admin@verihome.id` tak memberi peran). Semua
    16 suite hijau di DB lokal bersih. `test-booking-concurrency` butuh
    `DATABASE_URL` dan user dengan UUID produksi yang di-hardcode di skrip
    (`208b897e-…`) — di DB lokal buat dulu user dengan id itu.

- **Fase 1 peran & izin staf** (26 Nov, branch `claude/beautiful-clarke-24zrhl`).
  `users.is_admin` / `is_surveyor` diganti peran berbasis izin. **Migration
  `20261126120000_staff_roles.sql` sudah diterapkan ke produksi** (26 Nov, atas
  persetujuan owner, lewat MCP `apply_migration`). Terverifikasi: 2 admin
  produksi kini superadmin, RLS aktif, anon tanpa EXECUTE. Login dengan kode
  baru belum dicek — cek `/admin` setelah deploy Vercel.
  - Tabel `staff_roles` (superadmin, admin_general, admin_listings,
    admin_finance, surveyor) dan `site_staff` (dipakai Fase 3); RLS aktif tanpa
    policy, hanya service_role. Backfill: is_admin → superadmin,
    is_surveyor → surveyor. Kolom lama **tidak dihapus** dan sekarang beku:
    tidak ada kode/policy yang membacanya, jadi mengubahnya tidak berefek.
  - Fungsi `has_staff_role`, `has_staff_permission`, `has_any_staff_permission`
    (SECURITY DEFINER, search_path tetap, EXECUTE dicabut dari PUBLIC/anon) +
    `staff_role_permissions(role)`. Enam policy RLS yang membaca `is_admin`
    dipindah ke fungsi itu dan jadi `TO authenticated` (bukan `TO public`,
    supaya anon tidak kena "permission denied" saat policy dievaluasi).
  - `set_admin_flag()` (hook email `admin@verihome.id`) kini trigger AFTER
    INSERT yang menulis `staff_roles` superadmin, bukan `is_admin`.
  - Kode: `src/lib/auth/permissions.ts` (satu peta peran → izin, 13 izin),
    `guards.ts` (`getViewer` → peran + izin; `requirePermission`,
    `requireAnyPermission`, `requirePermissionOrRedirect`; `requireAdmin` jadi
    alias superadmin-saja, tak ada pemanggil lagi). Setiap action, route, dan
    **halaman** `/admin`, `/site`, `/survey` memeriksa izinnya sendiri.
  - Aksi di user yang punya peran staf butuh `staff.manage` (bukan hanya
    `users.manage`) — kalau tidak, admin_general bisa ganti email lalu reset
    password superadmin. Tidak bisa mencabut superadmin sendiri / yang terakhir.
  - Halaman Users: dua kolom toggle diganti satu kolom chip peran
    (hanya superadmin yang bisa mengubah).
  - Tes baru `scripts/test-staff-permissions.js` (800 check): peta peran
    (spec = permissions.ts = SQL), 57 action × 6 peran, 19 route × 7 pemanggil,
    26 halaman × 6 peran, skenario eskalasi, RLS, grant. Semua suite lama
    hijau di DB lokal bersih.
  - Celah yang ditemukan dan ditutup di jalan: `listCronRuns` tanpa guard sama
    sekali (callable siapa pun yang login); halaman `/survey` terbuka untuk
    staf tanpa `surveys.input`; `PATCH /api/bookings/[id]` jalur non-admin tidak
    memeriksa kepemilikan booking; `/api/admin/reports/export?type=my_statement`
    (ekspor milik tamu) selalu 401 karena `getViewer` null untuk non-staf.

- **Sidebar desktop admin, `/site`, portal pemilik, dan dashboard penyewa
  (`/dashboard`) bisa diciutkan** (24 Nov)
  jadi rail ikon 72px. Status di cookie `cosystem_sidebar`, dibaca root layout
  ke `<html data-sidebar>`, jadi HTML pertama dari server sudah selebar yang
  dipilih. Lebar aside dan margin halaman sama-sama dari variabel CSS
  `--sidebar-w` (semua `md:ml-64` → `md:ml-(--sidebar-w)`). Tombolnya `<form>`
  + server action, jadi bekerja tanpa JavaScript; setelah hidrasi, diproses di
  browser tanpa round trip. Laci ponsel tidak ikut menciut. Tes:
  `scripts/test-sidebar-collapse.js` (53 check, `/admin` dan `/dashboard`,
  dengan & tanpa JS). `DashboardSidebar` sekalian dapat laci ponsel — dulu
  aside 288px selalu tampil dan sebagian halaman memakai `ml-72` tanpa `md:`,
  jadi di ponsel menu menutupi layar dan konten terdorong keluar. Lebarnya
  pakai variabel sendiri `--dash-sidebar-w` (18rem), bukan `--sidebar-w`.

- **VeriHome System Reference diperbarui ke versi 20** (23 Nov) atas
  permintaan owner: §21 dan §22 baru, §13 dan §19 diperluas, §20.4 ditutup,
  §20.6 diverifikasi ulang, dua risiko baru dicatat.

- **Modul site/coworking** — `sites`, `lettable_units`, `unit_reservations`
  dengan exclusion constraint + advisory lock (tidak bisa double-booking),
  cicilan, penyewa luring tanpa akun, membership + plan, kalender event,
  amenity, item konsumsi, upload dokumen kontrak ke R2 privat.
- **Register Co&co Lokalima diimpor ke produksi** — 1 site, 14 unit, 2
  reservasi, 3 cicilan. Registernya sendiri **tidak ada di repo dan tidak
  boleh dimasukkan** (repo publik, berisi data penyewa).
- **Iuran membership masuk buku besar, per bulan keanggotaan** — jadwal
  `membership_periods` berjangkar pada tanggal mulai; pembayaran jadi
  kewajiban (`unearned_revenue`), dilepas satu bulan setiap kali bulan itu
  selesai dilayani (`revenue_membership`).
- **Pengamanan fungsi uang** — 21 fungsi (`post_ledger_entries`, semua
  `settle_*`, `create_*_if_available`) dicabut dari `PUBLIC`, `anon`, dan
  `authenticated`; hanya `service_role`. Sebelumnya `anon` bisa memanggilnya
  dan hanya ditahan RLS.
- **Cutover domain `cosystem.co`** — zone Cloudflare aktif, nameserver pindah
  dari Vultr, apex 308 → `www`, TLS valid.
- **Halaman depan ditulis ulang** dan enam klaim yang belum ada dihapus,
  dicatat di `ROADMAP.md`.
- **Sakelar bahasa EN/ID benar-benar bekerja** — sebelumnya `useState` yang
  tidak terhubung ke apa pun. 15 halaman publik diterjemahkan penuh, 529
  kunci string.
- **Perbaikan sebelum hidrasi** — sakelar bahasa, menu header ponsel, dan
  laci sidebar admin/pemilik semuanya kini bekerja tanpa JavaScript. Tombol
  Masuk/Daftar jadi tautan biasa, dan labelnya cocok dengan form yang terbuka.
- **Keamanan login** — form login dulu menaruh password di query string
  sebelum hidrasi (`method="get"` default HTML). Sudah `method="post"`.
- **Akses admin produksi** untuk `kemalmph@yahoo.com`.

Tes: 13 suite, ±434 check, semua hijau di DB lokal bersih.

---

## Sedang dikerjakan

**Fase 3 selesai** (PR #9 di-merge, migration di produksi). `sites.owner_id`
Co&co Lokalima sengaja **tidak** diisi dan belum ada undangan di produksi —
menunggu instruksi owner. Cek deploy Vercel untuk merge commit PR #9. Berikutnya
**Fase 3b (`/account`)** — instruksi dari owner menyusul.

Redesign V7 di `main` sampai PR #12 (`448637f`, deploy dikonfirmasi owner
28 Nov): homepage, navbar/footer, shell dashboard, `/listings`, detail,
`/book`, `/viewing`. Navbar kanan = satu pil "Masuk"; bahasa: cookie → `id`
bila browser Indonesia → `en`. Yang belum: halaman lain (login, contact, form,
`/account`, admin) baru ikut berganti **warna** lewat token — tata letaknya
masih gaya lama (tombol `rounded-lg`, bukan pil). Owner mau mengubahnya bertahap. Mockup dashboard
juga punya top bar (pemilih site, lonceng, avatar) yang belum dibuat karena
notifikasi dan pemilih site belum ada sebagai fitur.

Masih terbuka dari sebelumnya: di `/account` (dulu `/dashboard`), "Profile
Settings" → 404 (`/account/settings` tidak ada); angka ringkasan dan badge "1" masih
placeholder.

---

## Berikutnya

Urut prioritas:

0. **Cek deploy Vercel untuk merge PR #11.** Undangan pemilik lama tanpa
   alamat harus diterbitkan ulang. Cek setelan konfirmasi email di Auth
   Supabase produksi (owner). Berikutnya: dashboard per peran; migration hapus kolom `is_admin`/`is_surveyor`;
   proxy membawa path asal ke login (`/?login=1` sekarang membuangnya).

1. **Putuskan pengembalian dana membership.** Jenis peristiwa
   `membership_refund_issued` sudah ada di daftar, fungsinya belum —
   berapa yang dikembalikan saat keanggotaan dibatalkan adalah kebijakan yang
   belum ditulis. Memblokir pembatalan yang jujur di pembukuan.
2. **Putuskan cicilan (`reservation_instalments`) masuk buku besar atau
   tidak.** Keputusan akuntansi yang sejenis dengan membership dan sekarang
   punya pola untuk diikuti.
3. **Putuskan bagi hasil site pihak ketiga.** Selama belum ada, setiap rupiah
   reservasi dan membership diakui sebagai pendapatan Cosystem sendiri — benar
   untuk site milik sendiri, **salah** untuk site yang dikelola untuk orang
   lain. Ini juga yang memblokir unit coworking tayang di marketplace.
4. **Ganti 12 harga bertanda ESTIMASI dengan harga sebenarnya**, termasuk
   ruang rapat RO12 (Rp150.000/jam) yang murni tebakan pasar.
5. **Rapikan fixture `test-coworking-admin`** supaya idempoten. Sekarang tiap
   kali gagal di tengah ia meninggalkan data yang hanya bisa dibersihkan
   dengan `supabase db reset` penuh, karena buku besarnya append-only.

---

## Keputusan penting & alasannya

- **Bahasa bawaan: Inggris, kecuali browser berbahasa Indonesia** (keputusan
  owner, 28 Nov 2026). `getLocale()`: (1) cookie `cosystem_locale`, (2) `id`
  bila tag pertama Accept-Language `id`, (3) selain itu `en`. Sebelumnya
  langkah 3 jatuh ke `id`.

- **Marketplace = produk sekunder** (keputusan owner, 28 Nov 2026). Homepage
  V7 menjual Cosystem sebagai software untuk operator ruang; marketplace
  hunian hanya dicapai lewat menu **Resources → Marketplace** dan lewat
  tautan kontekstual di jalur penyewa (`/contact` kotak penyewa, konsultasi,
  dashboard penyewa yang kosong). Jangan menambah listing atau CTA
  marketplace ke homepage, navbar utama, atau footer tanpa keputusan baru.

- **Membership diakui per bulan keanggotaan, bukan bulan kalender.** Keduanya
  berbeda uang sungguhan di tiap akhir periode. Yang penting bukan mana yang
  benar secara umum, tapi memilih satu dan tidak pernah mencampurnya — dan
  mencampurnya persis yang terjadi kalau tidak ada apa pun di skema yang
  menyatakan mana.
- **Bahasa disimpan di cookie, bukan segmen URL.** Alternatifnya memindahkan
  seluruh rute ke `app/[lang]/`, yang memberi URL `/en` bisa dibagikan dan
  diindeks terpisah, dengan ongkos menulis ulang setiap tautan termasuk
  `/admin`, `/site`, `/dashboard` — yang tidak ada urusannya dengan bahasa
  situs publik.
- **`revenue_membership` akun sendiri, bukan ditumpuk ke `revenue_coworking`.**
  Langganan dan sewa meja beda sifat; digabung, laporan tidak bisa bilang mana
  yang tumbuh.
- **Kontrol UI pakai `<details>` / `<form>`, bukan `useState` + `onClick`.**
  Kontrol yang diam di detik pertama koneksi lambat terbaca sebagai situs
  rusak. Ditemukan tiga kali di session ini, dengan pengukuran, bukan dugaan.
- **Klaim pemasaran hanya tayang setelah fiturnya jalan dan ada tesnya.** Satu
  janji kosong membuat calon pengguna menyimpulkan sisanya juga tidak bisa
  dipercaya.
- **Entitlement membership disalin dari plan saat pembelian**, bukan dibaca
  lewat referensi — mengedit plan tidak boleh diam-diam mengubah apa yang
  sudah dibeli orang.
- **Header dirampingkan dua tahap.** Tiga item pertama ("Fitur Kelola", "Cara
  Monetisasi", "Workspace & Hunian") dilipat ke dropdown **Fitur** — ketiganya
  menjawab satu pertanyaan yang sama di kepala pengunjung. Lalu "Jelajahi
  Listing" dan "Kontak Kami" dibuang dari bilah. Keduanya **dilipat, bukan
  diputus**: masih ada di hero, banner penutup, banner halaman listing, dan
  footer. Menu yang ringkas karena tautannya dihilangkan bukan menu yang lebih
  sederhana — itu menu yang kurang.
- **Menu ponsel mencerminkan header desktop persis**, tidak ada yang
  diselundupkan masuk hanya karena panelnya tersembunyi. Satu pengecualian:
  **"Masuk" tinggal di menu**, karena di 390px bilah dengan tombol menu +
  wordmark + sakelar bahasa + dua kontrol akun meluber dan "Daftar" terpotong.
  Dicoba dulu di bilah, diukur, lalu dipindah.
- **Masuk/Daftar jadi tautan ke `/auth/login`, bukan tombol pembuka modal.**
  Modalnya selalu terbuka dalam mode masuk, jadi menekan "Daftar" memberi form
  masuk. Halaman login sudah punya kedua tab, sudah `method="post"`, sudah
  diterjemahkan, sudah menghormati `?next=`. **`LoginModal` tetap dipakai —
  hanya oleh tombol simpan di kartu listing**, di mana modal memang tepat
  (pengunjung tidak kehilangan halamannya) dan mode masuk memang yang benar.
- **Teks hukum dan uang kini satu bahasa, bukan dua bertumpuk.** Ketentuan
  deposit viewing, catatan alamat di detail listing, halaman tanpa akses, dan
  halaman undangan pemilik dulu mencetak Indonesia dan Inggris berdampingan —
  karena tidak ada sakelar untuk memilih. Sekarang ada, jadi pembaca menerima
  satu.
- **Tes yang bergantung pada label dikunci bahasanya.** `test-homepage-links`
  dipaksa ke Indonesia; frasa pemeriksa nav/footer di `test-language-switch`
  sengaja dipilih yang tidak mungkin muncul di nama atau deskripsi listing —
  teks itu datang dari kolom berbahasa Indonesia dan tampil apa adanya di
  kedua bahasa, jadi kata seperti "Penyewa" akan menggagalkan paruh "tidak
  boleh ada" karena sebab yang tidak ada hubungannya dengan bahasa.

---

## Masalah terbuka

- 🔴 **Service-role key produksi masih terpublikasi dan belum dirotasi
  (§20.6).** File `env copy.txt` pernah di-commit ke repo publik
  `kemalmph/verihome`. Sekarang sudah tidak terlacak dan masuk `.gitignore`,
  **tapi mencabut dari pelacakan tidak menghapusnya dari riwayat** — blob-nya
  masih bisa diambil dari commit yang menambahkannya, di repo yang masih
  publik. Diverifikasi 2026-11-23: anon key di commit itu **identik
  byte-per-byte** dengan yang proyek pakai hari ini, dibandingkan lewat hash.
  Karena keduanya ditandatangani JWT secret proyek yang sama, anon key yang
  tidak berubah berarti `service_role` juga tidak berubah. **Anggap kunci itu
  masih berlaku.**
  Yang menutupnya hanya **rotasi kunci di Supabase** — bukan menghapus file,
  bukan menulis ulang riwayat, bukan menjadikan repo privat, karena paparan
  dua bulan di repo publik tidak bisa ditarik kembali. File itu juga memuat
  `RESEND_API_KEY`, `XENDIT_SECRET_KEY`, dan `XENDIT_WEBHOOK_TOKEN`; ketiganya
  perlu diperlakukan sama.

- **Undangan pemilik (`owner_invites`)** — diperbaiki di branch
  `claude/owner-invite-email` (lihat "Selesai"); tertutup di produksi setelah
  migration-nya diterapkan. Catatan: Supabase lokal memakai
  `enable_confirmations = false` (autokonfirmasi); setelan konfirmasi email di
  produksi belum diverifikasi dari sini.
- **Empat keputusan pemilik** di daftar "Berikutnya" (1–4) memblokir pekerjaan
  nyata, bukan sekadar kerapian.
- **Xendit ditulis dan bisa dipilih, tapi `PAYMENT_PROVIDER` tetap `manual`.**
  Semua pembayaran lewat transfer dengan verifikasi bukti. Webhook-nya belum
  idempoten dan belum memverifikasi tanda tangan — jangan dinyalakan sebelum
  keduanya ada.
- **Docker di container cloud sering tumbang.** Saat itu terjadi, Supabase
  lokal ikut mati dan halaman yang membaca database jadi 500. Hidupkan ulang:
  `pkill -9 containerd; setsid nohup dockerd &` lalu `npx supabase start`.
- **`pkill -f "next start"` tidak pernah cocok** — prosesnya bernama
  `next-server`. Beberapa jam terbuang karena server lama menyajikan build
  basi. Pakai `pkill -f "next-server"; fuser -k 3000/tcp`.
- **`curl -L` membuang header Cookie** saat redirect apex → `www` karena beda
  host. Uji produksi langsung ke `https://www.cosystem.co`.
- **Admin, dashboard, dan portal pemilik belum diterjemahkan penuh.** Satu
  sisa yang diketahui: `dashboard/unit/[bookingId]` masih menampilkan dua
  bahasa bertumpuk.
- **Isi katalog tidak ikut berganti bahasa.** Nama properti, deskripsi listing,
  dan nama area tersimpan di satu kolom berbahasa Indonesia; sakelar hanya
  mengubah antarmuka di sekelilingnya.

---

## Izin kerja yang berlaku

Diberikan owner di session sebelumnya, masih berlaku kecuali dicabut:

- **Migration dan merge ke `main` boleh tanpa bertanya lebih dulu.** Kalimat
  aslinya: *"At this stage you can always go to migration and pr to main. This
  is not live yet, ill tell you when."*
- ⚠ **Premisnya sudah berubah.** Saat itu belum live; sejak 2026-11-23
  `cosystem.co` melayani trafik sungguhan dan produksi memuat register Co&co
  beserta buku besarnya. Izinnya belum dicabut, tapi "belum live" tidak lagi
  benar — konfirmasikan ulang ke owner sebelum mengandalkan izin ini untuk
  perubahan yang berisiko.
- `AGENTS.md`: **Cosystem System Reference jangan diubah atau diterbitkan
  ulang** kecuali owner memintanya di session itu juga. Kalau ada yang pantas
  masuk ke sana, sebutkan di chat beserta nomor bagiannya dan biarkan.
- **Register Co&co tidak boleh masuk repo.** Repo ini publik; registernya
  berisi nama penyewa, nomor ponsel, dan email pribadi.

---

## Ekor kecil yang belum dikerjakan

Bukan pemblokir, tapi sayang kalau hilang:

- **Ganti password admin produksi `kemalmph@yahoo.com`.** Nilainya sempat
  diketik di percakapan session, jadi ia ada di transkrip. Sudah diberitahukan
  ke owner; belum ada konfirmasi sudah diganti.
- **Portal pemilik baru separuh dwibahasa.** `OwnerSidebar` sudah membaca
  sakelar, isi halamannya belum: 15 berkas di `src/app/owner/` memanggil `t()`
  tanpa argumen bahasa (±60 panggilan), jadi pemilik yang memilih EN melihat
  sidebar Inggris di atas halaman Indonesia. Pekerjaannya mekanis —
  `getLocale()` untuk server component, `useT()` untuk client.
- **`NEXT_PUBLIC_WHATSAPP` belum diset**, jadi tombol WhatsApp di `/contact`
  tidak dirender sama sekali. Itu memang disengaja — tombol yang membuka
  percakapan dengan nomor kosong lebih buruk daripada tidak ada tombol — tapi
  artinya satu-satunya jalur kontak di sana adalah formulir dan email.
- **Tile "Sewa terikat" di `/site/[id]/dashboard` dilaporkan teksnya
  terpotong.** Dicatat di session sebelumnya, belum diperiksa ulang setelah
  perubahan belakangan.
- **Di ponsel, `/listings` dan `/contact` tidak ada di header maupun di menu**,
  karena menu sengaja mencerminkan desktop dan keduanya baru dibuang dari
  bilah. Masih terjangkau lewat hero dan footer. Kalau terasa kurang, itu
  perubahan satu baris di `NavMobileMenu`.

---

## Status infra

**Supabase** — org `nzqxxsuurhvtygpyxdvb`, project `verihome`
(`hxktoewssuahtkrksbpx`, ap-northeast-1, Postgres 17).
Migration di `supabase/migrations/` (16 file; yang lama di
`supabase/migrations-archive/`).
Terakhir: `20261128150000_owner_invite_email.sql` (produksi sudah sama;
tercatat di produksi sebagai versi `20261128122405` karena MCP memberi
timestamp sendiri — lihat HANDOFF Phase B).
Isi produksi saat ini: 1 site · 14 unit · 2 reservasi · 3 cicilan · 10 entri
buku besar · 7 properti (6 tayang) · 3 pemilik · 30 pengguna · 24 amenity ·
0 membership plan.

**Cloudflare** — **tidak ada Worker dan tidak ada Pages, jadi tidak ada file
wrangler.** Yang ada:
- DNS zone `cosystem.co` (aktif sejak 2026-11-23), diatur di luar repo.
- Object storage **R2** untuk dokumen privat, dipakai di `src/lib/r2/`.
  Menyimpan *key* objek, bukan URL; presigned GET dibuat saat diklik, berlaku
  15 menit.

**Vercel** — deploy dari branch `main`. `vercel.json` memuat satu cron:
`/api/cron/daily` tiap tengah malam.

**Memastikan deploy benar-benar mendarat.** Status 200 dan suite yang hijau
**bukan bukti**: keduanya akan tetap lolos di build lama. Cari penanda yang
hanya ada pada commit itu, lalu tunggu sampai ia muncul:

```
curl -s https://www.cosystem.co/ | grep -q '<penanda>'
```

Penanda yang pernah dipakai: `mode=signup`, `<details`, `name="locale"`.
Untuk commit yang hanya menyentuh admin, tidak ada penanda publik — periksa
di dashboard Vercel bahwa commit itu **Ready · Current**.

Dua hal yang sempat menjebak:

- **Selalu uji ke `https://www.cosystem.co`, bukan apex.** `curl -L` dari
  `cosystem.co` membuang header `Cookie` karena redirect ke host berbeda,
  jadi pengujian berbasis cookie diam-diam menguji hal yang salah.
- **Kegagalan build bisa sesaat.** 23 Nov, commit `1f05fd1` — isinya hanya
  dua file dokumen, nol baris kode — gagal dengan `npm run build exited with
  1`, lalu commit berikutnya membangun kode yang sama persis dan berhasil.
  Kode itu sendiri sudah dibuktikan sehat lewat empat cara: build lokal dari
  nol, clone bersih `npm ci` tanpa env, dengan env Supabase produksi, dan
  dengan env sengaja dirusak. Kalau pola ini muncul lagi: **Redeploy dengan
  "Use existing Build Cache" dimatikan** lebih dulu, sebelum mencari cacat
  di kode.

**Env var / secret — nama saja, jangan pernah tulis nilainya di repo:**

| Variabel | Untuk |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | klien Supabase (publik) |
| `SUPABASE_SERVICE_ROLE_KEY` | klien admin; satu-satunya yang boleh memanggil fungsi uang |
| `NEXT_PUBLIC_SITE_URL` | URL kanonik |
| `CLOUDFLARE_R2_ACCOUNT_ID`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY` | kredensial R2 |
| `CLOUDFLARE_R2_BUCKET_NAME`, `CLOUDFLARE_R2_PRIVATE_BUCKET`, `CLOUDFLARE_R2_PUBLIC_URL` | bucket publik & privat |
| `CRON_SECRET` | menjaga `/api/cron/daily` |
| `PAYMENT_PROVIDER` | `manual` di produksi |
| `XENDIT_SECRET_KEY`, `XENDIT_WEBHOOK_TOKEN` | belum aktif |
| `RESEND_API_KEY` | email |
| `EMAIL_FROM` | pengirim semua email (opsional; default `Cosystem <team@cosystem.co>`) |
| `BILLING_EMAIL_FROM` | pengirim email tagihan folio (opsional; perlu domain terverifikasi di Resend) |
| `TELEGRAM_BOT_TOKEN` | token bot @cosystemcobot dari BotFather (**rahasia**, server saja); memverifikasi tombol "Hubungkan Telegram". Diset owner di Vercel (Production), 6 Des 2026 |
| `TELEGRAM_BOT_USERNAME` | `cosystemcobot` (tanpa @); tanpa kedua env ini tombol tidak tampil, kolom ketik username tetap ada |
| `BANK_NAME`, `BANK_ACCOUNT_NUMBER`, `BANK_ACCOUNT_HOLDER` | instruksi transfer |
| `VIEWING_DEPOSIT_AMOUNT` | deposit kunjungan |
| `TALLY_SIGNING_SECRET` | webhook formulir |
| `GOOGLE_AUTH_ENABLED` | tombol OAuth; `false` sampai provider dikonfigurasi |
| `TEAM_EMAIL`, `NEXT_PUBLIC_WHATSAPP` | kontak di `/contact` |

**Tes** (butuh Supabase lokal + build produksi lokal):

```
npx supabase start && npx supabase db reset
npm run build && npm run start
node scripts/test-<nama>.js
```

Jalankan `test-coworking-admin` **lebih dulu** setelah reset — ia menuntut
tabel `sites` kosong, dan suite lain meninggalkan site.


## Sesi 7 Des 2026 (homepage ekosistem)

Branch `claude/gallant-fermat-ygolf8`, **PR #59**, tanpa migration.

- Homepage lama ("Run Your Space.") dipindah utuh ke `/for-operators`
  (`src/app/for-operators/page.tsx`). Anchor menu Produk/Solusi dan footer
  sekarang `/for-operators#features|platform|solutions`.
- Homepage baru `src/app/page.tsx` dari prototype owner
  `cosystem-homepage-prototype.zip`: hero ekosistem, rail 4 kategori,
  "Explore spaces" (4 kartu → `/listings`), band komunitas (→ `/search-site`,
  belum ada halaman komunitas), kartu operator (→ `/for-operators`).
  Font tetap Inter dan warna pakai token (prototype memakai DM Sans + hex).
  Foto: `public/images/home/eco-*.jpg`. Teks EN/ID di `strings.ts` (`eco.*`).
- Header: "Listings" kembali ke nav; menu Produk diawali "For Operators".
- `scripts/test-homepage-links.js` disesuaikan: 34 lulus; 2 gagal hanya di
  container (`/search-site` butuh `SUPABASE_SERVICE_ROLE_KEY`, gambar
  eksternal tak bisa di-resolve) — bukan dari perubahan ini.
- System Reference mungkin perlu catatan rute `/for-operators` (bagian
  halaman publik) — keputusan owner.
- Revisi owner (sesi yang sama): kotak putih kategori di bawah hero dihapus;
  keempat tipe ruang (Coworking, Creative Hub, Co-living, Managed Residences)
  kini jadi kartu foto di bawah "Find a place to work, create, and connect"
  (→ `/listings`). Foto Managed Residences sementara memakai foto kantor
  privat — perlu foto hunian dari owner.
- Revisi owner 2: foto hero baru (`eco-hero.webp`, lounge "Community Talk")
  ditampilkan utuh tanpa crop, selebar layar, di bawah judul hero. Foto
  Managed Residences diganti `eco-residence.webp` (apartemen terkelola).
- Revisi owner 3: judul, subjudul, dan tombol hero kini menimpa foto
  (teks putih, gradasi gelap dari kiri) mulai `md`; foto tetap utuh. Di HP
  foto terlalu pendek untuk menampung teks, jadi teks ada di pita gelap di
  bawah foto.
- Revisi owner 4: di HP foto hero di-crop jadi bingkai tinggi (640px,
  fokus ke lounge & layar Community Talk) dan teks menimpanya di bagian
  bawah dengan gradasi gelap dari bawah. Desktop tetap utuh tanpa crop.
- Revisi owner 5: crop HP digeser ke area meja kerja (`object-[18%_center]`).
- Revisi owner 6: hero HP dipendekkan 640 → 520px; judul 34px, jarak teks dirapatkan (desktop tidak berubah).
- **PR #60** — System Reference **versi 54** (owner: "update System Reference untuk rute
  /for-operators", setelah PR #59 di-merge): §01 subbagian baru *Two front
  doors on the public site* (`/` halaman ekosistem, `/for-operators` pitch
  operator, anchor menu, Listings di header), §03 *Home* di menu akun
  menyebut halaman ekosistem; tanggal masthead 7 Des.
- Foto kartu Coliving di homepage diganti `eco-coliving.webp` (taman dalam co-living, dari owner).
- Foto hero homepage diganti `eco-hero-people.webp` (orang mengobrol di sofa lounge, dari owner). Nama file sengaja baru, bukan menimpa `eco-hero.webp`, supaya cache gambar Next/Vercel tidak menyajikan foto lama.
- Foto Coliving, foto hero, dan catatan versi 54 di atas masuk lewat **PR #60**.

## Sesi 7 Des 2026 (filter /search-site digabung ke /listings)

Branch `claude/great-carson-ydo0ey`, **PR #61**, tanpa migration.

- `/listings` kini satu halaman pencarian: form filter properti (area, jenis
  properti, harga) + filter tempat dari `/search-site` (jenis tempat,
  penghuni, pasutri, hewan). Hasil: bagian "Cari tempat" (kartu site) lalu
  "Semua Listing" (properti). Filter properti menyembunyikan bagian site, dan
  filter tempat menyembunyikan bagian properti (properti tidak punya aturan
  rumah, jadi tidak ditampilkan seolah cocok).
- Logika & kartu direktori dipindah ke `src/components/listings/SiteDirectory.tsx`;
  `src/app/search-site/page.tsx` dihapus. `/search-site` dan `/tempat`
  redirect 308 ke `/listings` dengan query utuh (`next.config.ts`).
  `/api/search-site/[slug]/brand` tetap (rute gambar).
- Link di homepage (band komunitas), footer (entri direktori dihapus, sudah
  ada Listings), dan Detail site diarahkan ke `/listings`.
- `scripts/test-house-rules-public.js` disesuaikan (+ cek redirect
  `/search-site`). `npm run build` lulus; tes belum dijalankan — Docker/Supabase
  lokal gagal start di container ini.
- System Reference **versi 55** (owner: "update reference"): §01 *Two front doors*, §02 opt-in direktori, dan §21 *The public directory* kini menyebut direktori di `/listings` (PR #61) dan redirect `/search-site`.

## Sesi 9 Des 2026 (atur posisi gambar di slot bulat)

Branch `claude/vigilant-curie-v21ki6`, **PR #76**, tanpa migration. Semua butir di bawah masuk lewat PR #76.

- Komponen baru `src/components/photo/CircleCropDialog.tsx`: sebelum gambar
  diunggah ke slot bulat, muncul dialog untuk menggeser (drag, dua jari, atau
  tombol panah) dan memperbesar/memperkecil (slider, scroll mouse, pinch).
  Diperkecil melewati "penuh", gambar tampil utuh dengan latar putih (untuk
  logo lebar). Hasilnya JPEG persegi; lingkarannya persis yang terlihat di
  dialog.
- Dipasang di: logo site (Foto & Denah, `Pick` di `PhotoParts.tsx` dapat
  opsi `crop`, keluaran 512 px), foto profil `/account/profil` dan foto
  profil di formulir pendaftaran member (800 px).
- Padding di sekitar logo di semua tampilan bulat dihapus (banner site,
  formulir pendaftaran, direktori `/listings`, beranda akun, peraturan, poster
  QR) supaya logo yang sudah diatur memenuhi lingkaran. Logo lama yang tidak
  persegi tetap utuh (`object-contain`), hanya tanpa jarak tepi.
- Dicek di Chromium lewat halaman uji sementara (sudah dihapus): geser, zoom,
  zoom-out penuh, keluaran 512×512. `tsc` dan `eslint` bersih.
- Panel Foto & Denah kini menulis ukuran yang diharapkan di bawah tiap slot
  (`SizeHint` di `SitePhotosManager.tsx`): logo 1:1 min. 512×512 px, header
  3:1 ideal 1600×533 px (tepi atas/bawah terpotong di layar lebar), foto utama
  16:9 ideal 1920×1080 px, denah sisi terpanjang ~1800 px. Angkanya sama
  dengan batas `max` yang dipakai saat gambar dikecilkan sebelum diunggah.
- Foto denah (dan foto unit/fasilitas) yang diperbesar kini terbuka di modal,
  bukan tab baru: `PhotoLightbox` di `PhotoParts.tsx`, dipakai `Thumbs`
  (Foto & Denah, denah & foto fasilitas di Facilities) dan `UnitThumb`
  (`UnitManager.tsx`). Awalnya pas di layar; klik gambar / tombol zoom / Z
  untuk ukuran penuh yang bisa di-scroll (membaca label denah). Panah
  kiri-kanan pindah foto, Escape atau klik latar untuk menutup. Dicek di
  Chromium lewat halaman uji sementara (sudah dihapus).
- Facilities: daftar Unit kini satu tempat untuk tiap unit — info, foto
  kecil (klik → modal `PhotoLightbox`; tanpa foto → kotak kosong yang membuka
  form unit bagi yang punya `site.units`), dan chip fasilitas unit. Form unit
  (tambah & ubah) dapat bagian "Fasilitas di unit ini" (`AmenityPicker`,
  file baru `facilities/AmenityPicker.tsx`); disimpan lewat
  `setUnitAmenities` setelah `createUnit`/`updateUnit`, hanya bila centangnya
  berubah. Bagian per-unit di `AmenityManager` dihapus — bagian Fasilitas kini
  hanya fasilitas gedung + jenis fasilitas. Izin tidak berubah: info, foto,
  dan fasilitas unit = `site.units`; fasilitas gedung = `site.settings`.
  Dicek di Chromium dengan data contoh (desktop & HP, halaman uji sudah
  dihapus); tes Playwright repo belum dijalankan (Supabase lokal tak bisa
  start di container). Tes yang ada mengisi `unit_amenities` lewat SQL, bukan
  lewat bagian yang dipindah.
- Catatan System Reference (keputusan owner): bila §-nya menjelaskan bahwa
  fasilitas unit diatur di bagian Fasilitas, kini pindah ke form unit.

## Sesi 9 Des 2026 (lanjutan: nama menu sidebar)

Branch `claude/vigilant-curie-v21ki6` (dimulai ulang dari `main` setelah PR #76), **PR #77**, tanpa migration.

- Nama menu site di sidebar (`src/lib/nav/menu.ts`): Kontrak → **Contracts**,
  Facilities → **Units & Facilities**, Foto & Denah → **Photos & Floorplans**,
  Kanal Pembayaran → **Payment Methods**. Path URL tidak berubah
  (`/kontrak`, `/facilities`, `/photos`, `/payment-channels`).
- Judul halaman (h1), breadcrumb, teks link ke halaman-halaman itu, dan
  petunjuk "Back office → …" ikut diganti supaya sama dengan sidebar. Kalimat
  umum "kanal pembayaran" di pesan error tidak diubah.
- `scripts/test-member-forms-and-statements.js`: judul `/facilities` yang
  dicek kini "Units & Facilities". `tsc`, `eslint`, `npm run build` lulus.
- System Reference mungkin menyebut nama menu lama (keputusan owner).

## Sesi 9 Des 2026 (lanjutan: menu Kelola fasilitas)

Branch `claude/vigilant-curie-v21ki6` (dimulai ulang dari `main` setelah PR #77), **PR #78**, tanpa migration.

- Units & Facilities, bagian Fasilitas: tombol "Ubah" dan "Jenis fasilitas"
  diganti satu tombol **Kelola fasilitas** (menu): *Fasilitas bersama*
  (centang fasilitas seluruh gedung + fotonya) dan *Jenis fasilitas* (buat
  jenis sendiri). Keduanya tetap butuh `site.settings`.
- Judul blok kini "Fasilitas bersama · seluruh gedung"; bila kosong tampil
  kotak "Belum ada fasilitas bersama…" dengan tombol "Tambah fasilitas
  bersama", supaya jelas cara menambahnya. `overflow-hidden` di kartu dibuang
  supaya menu tidak terpotong.
- Tes yang mengklik tombol lama disesuaikan ke menu baru:
  `test-amenity-types.js`, `test-coworking-extras-ui.js`,
  `test-member-forms-and-statements.js` (belum dijalankan: Supabase lokal tak
  bisa start). Dicek di Chromium dengan data contoh, halaman uji sudah dihapus.

## Sesi 9 Des 2026 (lanjutan: detail fasilitas bersama)

Branch `claude/vigilant-curie-v21ki6` (dimulai ulang dari `main` setelah PR #78), **PR #79**.

- **Migration `20261220090000_site_amenity_details.sql`**: `site_amenities`
  dapat kolom `description` (opsional, 1–500 karakter) dan `capacity`
  (opsional, 1–100000). Diuji di Postgres 16 lokal (tabel tiruan): migration
  jalan, check menolak kapasitas 0 dan deskripsi kosong. `supabase migration
  up --local` tidak bisa (Supabase lokal tak start di container).
  **Sudah diterapkan ke produksi** (`hxktoewssuahtkrksbpx`) lewat MCP
  `apply_migration` (nama `site_amenity_details`) sebelum PR #79 di-merge;
  kolom terverifikasi. Seperti migration sebelumnya, versi yang tercatat di
  `schema_migrations` produksi adalah waktu penerapan, bukan nama file.
- Daftar fasilitas bersama kini kartu: foto pertama (klik → modal semua
  foto), nama, deskripsi, kapasitas ("Kapasitas 20 orang"), dan centang
  "Khusus member" (site.member_rules) atau badge. Form Fasilitas bersama:
  tiap fasilitas yang dicentang punya Deskripsi, Kapasitas, dan Foto.
  Disimpan lewat `setSiteAmenityDetails` (site.settings) setelah
  `setSiteAmenities`; `getAmenityAssignments` mengembalikan `siteDetails`.
- `scripts/test-front-office-booking.js`: pola teks "khusus member" dilonggarkan
  karena kini badge terpisah. `tsc`, `eslint`, `npm run build` lulus; dicek di
  Chromium dengan data contoh.

## Sesi 9 Des 2026 (lanjutan: tambah fasilitas bersama baru)

Branch `claude/vigilant-curie-v21ki6` (dimulai ulang dari `main` setelah PR #79), **PR #80**, tanpa migration. Semua butir di bawah masuk lewat PR #80.

- Owner belum bisa menambah fasilitas bersama baru. Log Supabase produksi
  24 jam terakhir: tidak ada satu pun tulis ke `site_amenities` — bukan error,
  jalurnya yang tidak jelas (fasilitas yang tidak ada di daftar harus dibuat
  dulu di *Jenis fasilitas*, baru dicentang di *Fasilitas bersama*).
- Form Fasilitas bersama kini diawali kotak **Fasilitas baru** (nama +
  kategori + Tambah, Enter juga bisa): membuat jenis milik site lewat
  `createAmenityType` dan langsung mencentangnya; nama yang sudah ada di daftar
  cukup dicentang. Daftar kartu punya ubin "+ Tambah fasilitas bersama" di
  akhir (`site.settings`).
- Dicek di Chromium dengan data contoh (jalur nama yang sudah ada, Enter tidak
  mengirim form); jalur membuat jenis baru butuh server action + database,
  belum diuji di container. `tsc`, `eslint` lulus.
- Dua definisi dari owner (sesi yang sama): **Shared Facilities (Fasilitas
  Umum)** = fasilitas yang dicentang untuk gedung (`site_amenities`), dan
  **Standard Facilities** = daftar jenis yang bisa dipilih (`amenities`: 45
  jenis standar platform, hanya-baca, + jenis "khusus site ini" yang bisa
  ditambah/diubah/dihapus). Owner memilih tetap seperti sebelumnya: jenis
  standar platform tidak diedit dari site.
- Halaman Units & Facilities kini punya dua bagian terpisah:
  *Shared Facilities* (kartu, tombol **Kelola**, ubin tambah, kotak Fasilitas
  baru di form) dan *Standard Facilities* (`AmenityTypeManager`, selalu
  tampil: chip per kategori, jenis khusus site ini berwarna dengan ikon
  ubah/hapus, tombol **Tambah**). Menu "Kelola fasilitas" dihapus. Ubah/tambah
  tetap `site.settings`; bagian Standard tampil untuk `site.settings` atau
  `site.units`.
- Tes disesuaikan (`test-amenity-types.js`, `test-coworking-extras-ui.js`,
  `test-member-forms-and-statements.js`): pembuka form Shared Facilities
  ditandai `data-open-shared-form`. `tsc`, `eslint`, `npm run build` lulus;
  dicek di Chromium dengan data contoh.
- System Reference mungkin perlu memakai dua istilah ini (keputusan owner).

## Sesi 9 Des 2026 (lanjutan: petunjuk hapus Shared Facility)

Branch `claude/vigilant-curie-v21ki6` (dimulai ulang dari `main` setelah PR #80), **PR #81**, tanpa migration.

- Owner minta Shared Facilities bisa dihapus/diganti nama; sempat dibuat tombol
  Ubah/Hapus per kartu + migration `site_amenities.name`, lalu **dibatalkan
  owner** sebelum commit (migration tidak pernah diterapkan ke produksi).
  Cara menghapus tetap: hilangkan centang di form Kelola.
- Form Kelola Shared Facilities kini punya baris petunjuk di bawah, di atas
  tombol Simpan: "Untuk menghapus fasilitas, atau yang memang tidak ada di
  gedung ini: hilangkan centangnya di daftar atas, lalu klik Simpan
  fasilitas." `tsc`, `eslint` lulus.

## Sesi 9 Des 2026 (lanjutan: Standard Facilities → Facility Types)

Branch `claude/blissful-tesla-evozl0` (dari `main` setelah PR #83), **PR #84**, tanpa migration (hanya teks).

- Atas permintaan owner, bagian *Standard Facilities* di halaman Units &
  Facilities kembali bernama jenis fasilitas: judul kini **Facility Types
  (Jenis Fasilitas)**, sepola dengan "Shared Facilities (Fasilitas Umum)".
  Layout halaman tidak diubah; hanya teks. Rujukan di petunjuk form Shared
  Facilities, pesan kosong di form unit, komentar, dan pesan
  `test-amenity-types.js` ikut diganti. `tsc`, `eslint` lulus.
- Bila System Reference sudah memakai istilah "Standard Facilities", istilah
  itu perlu ikut diganti (keputusan owner).

## Sesi 9 Des 2026 (lanjutan: house rules di form pendaftaran member)

Branch `claude/blissful-tesla-evozl0` (dimulai ulang dari `main` setelah PR #84), **PR #85**, tanpa migration.

- Di form pendaftaran member (`/daftar/[token]`, `SignupForm.tsx`), blok
  House Rules tidak lagi di atas form: kini ada di dalam form, paling bawah,
  tepat sebelum tombol Kirim (`data-signup-rules`; sempat di bawah foto
  profil, lalu owner minta paling bawah). `SignupForm` menerima `rules` dan `lang`.
  Bila formulir sudah ditutup, aturan tetap tampil di atas pesan penutupan.
  Pratinjau builder ikut berubah karena memakai `SignupCard` yang sama.
- `tsc`, `eslint` lulus. Belum dicek di browser; `test-house-rules-public.js`
  hanya mencari `data-signup-rules` di halaman, jadi tetap berlaku.
