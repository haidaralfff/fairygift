# 3. Storefront Screens — Customer Flow (PRD 4.1 – 4.7 & Customer Auth System)

Eksplorasi produk, kustomisasi kado, dan penampungan keranjang dapat diakses **tanpa login**. Namun, untuk menyelesaikan transaksi di halaman checkout, customer **diwajibkan masuk atau membuat akun terlebih dahulu** guna menghilangkan ambiguitas pelacakan pesanan, mencegah pesanan fiktif, mengamankan riwayat invoice pembayaran, dan memungkinkan pengisian otomatis (*auto-fill*) data pemesan. Shell storefront menggunakan *Top Bar* tunggal setinggi `52px` desktop (`56px + safe-area-inset-top` di phone) di atas permukaan `--panel`.

### Top Navigation Bar (Storefront)
- **Kiri:** Wordmark/logo `FairyGift` (`16/24 ink-12`, ikon bunga/kado `20px`) + tautan datar `Katalog` dan `Custom Gift` (`13/20 ink-11`, aktif `ink-12` di atas wash `ink-2`/`ink-3` tanpa underline tebal).
- **Kanan:** Tombol pencarian berbentuk field tipis (`0.5px ink-6`, chip `⌘K` di desktop, menjadi full-screen sheet di phone) + **Cart Utility Pill** (`28px` pill putih + `--shadow-toggle`, ikon tas `14px` + hitungan item `tabular-nums`, misal `Keranjang · 2`).
- **Garis bawah bar:** Hairline `0.5px var(--line)` muncul hanya setelah halaman di-scroll.

---

## 3.1 Homepage (PRD §4.1)

**Kolom:** isi semua seksi memakai kolom `1200px`; warna latar dan ornamen selebar layar.

**Motif:** dunia bungkus kado. Kertas kado motif pita (`.fg-wrap-pattern`, hanya di hero dan seksi custom), tepi renda (`.fg-scallop`), stempel (`.fg-seal`), dan pita (`gift-decor.tsx`).

1. **Hero:** latar rose bermotif pita. Judul Playfair + `"untuk dia"` dalam huruf tulis, satu kalimat, Primary `"Rangkai kado"`, tautan `"Lihat katalog"`. Dua foto berbentuk lengkung yang melewati tepi renda ke seksi berikutnya.
2. **Kategori:** latar panel, lima stempel foto menggantung di untaian pita (phone 3 + 2, tanpa untaian).
3. **Paket siap pesan:** batas gelombang berpita, latar rose polos. Grid 4 kolom (phone 2), 8 produk. Foto `4:5`, nama, harga.
4. **Rangkai sendiri:** tepi renda, latar marun yang menyatu dengan footer. Foto lengkung, tiga tahap (Kemasan, Isi, Kartu ucapan), harga mulai.

**Font:** Playfair `600` untuk judul dan nama kategori, Petit Formal Script hanya untuk `"untuk dia"` dan `"sendiri"`, Plus Jakarta Sans untuk teks, harga, dan tombol.

**Footer (semua halaman toko):** panel marun `--fg-footer`, sama di kedua tema. Logo `48px` di kiri, tautan Playfair `28px` (phone `22px`) sejajar kolom produk ke-3 dan ke-4, hak cipta di bawah logo.

---

## 3.2 Product Catalog & Detail (PRD §4.2)

### Halaman Katalog (`/katalog`)
- **Kolom:** `1200px`.
- **Toolbar (di atas grid):**
  - Kiri: Baris filter kategori berupa utility pill yang scroll menyamping di phone.
  - Tengah/Kanan: Segmented toggle `"Semua"` / `"Tersedia"` + input pencarian.
- **Grid Produk:** 3–4 kolom desktop, 1 kolom phone (`gap-4` = `16px`). Produk dengan `is_available = false` tampil redup (`opacity-50`) dengan label status netral `"Stok habis"` dan tombol nonaktif.

### Halaman Detail Produk (`/produk/[slug]`)
- **Kolom:** `800px` (2 kolom desktop: foto produk `1:1` di kiri dengan `0.5px ink-6` frame, detail & aksi di kanan).
- **Hierarki kanan:**
  1. Badge kategori netral (`"Graduation Gift"`) + status dot (`"Tersedia"` hijau atau `"Tidak tersedia"` abu).
  2. Judul produk `20/28 ink-12`.
  3. Harga `24/32 ink-12 tabular-nums`.
  4. Deskripsi & daftar isi paket (`13/20 ink-11`, garis pemisah `0.5px`).
  5. Baris aksi (`36px` kontrol sejajar): *Quantity Stepper* di kiri + satu **Primary `"Tambah ke keranjang"`** mengisi sisa lebar (disabled jika tidak tersedia, dengan teks keterangan di bawahnya pada mobile).

---

## 3.3 Custom Gift Builder: 3 Tahapan (PRD §4.3 & §4.4)

**Kolom:** `1200px` terbagi menjadi area kustomisasi (`~760px`) di kiri dan **Sticky Summary Card** (`~380px`) di kanan.

**Draft Resilience:** Pilihan kemasan, warna, isi hadiah, dan teks kartu ucapan **otomatis tersimpan sementara (`localStorage`)** agar refresh halaman atau perpindahan aplikasi di ponsel tidak menghapus progres pelanggan. Sediakan tombol Ghost `"Reset pilihan"` dengan konfirmasi ringan jika pengguna ingin mengulang dari awal.

### Navigasi Tahap (*Step Markers*)
- Tidak memakai *eyebrow* `"TAHAP 1 DARI 3"`.
- Menggunakan **Step Markers** `32px` putih + `--shadow-button` (`1`, `2`, `3`) terhubung garis vertikal/horizontal `0.5px ink-6`. Tahap selesai berubah menjadi lingkaran `green-9` dengan centang `green-contrast`.
- **Progressive disclosure & Step Validation:** Tahap berikutnya tetap dapat diklik setelah tahap sebelumnya valid. Jika tombol `"Lanjut ke tahap berikutnya"` masih nonaktif, tampilkan **penjelasan satu baris di bawah tombol** (mis. `"Pilih 1 kemasan dan warnanya untuk melanjutkan."`) agar pengguna pemula tidak mengira halaman macet.

### Tahap 1. Pemilihan kemasan
- **Pilihan Wadah/Kemasan:** Grid *Selection Card* (`min-h-[124px]`, thumbnail wadah + nama + harga `tabular-nums` + radio `18px`). Terpilih = tertekan (`bg-ink-3` + hairline, tanpa shadow).
- **Pilihan Warna Kemasan:** Baris *Color Swatch Pill* (`36px`) sesuai daftar warna dari kemasan yang dipilih, selalu menampilkan lingkaran warna + nama warna.
- **Pilihan Desain Kemasan:** *Choice Tiles* 2 kolom untuk varian desain/pita yang tersedia.

### Tahap 2. Pemilihan isi hadiah (Multi-Select)
- **Pencarian & Filter:** Filter kategori komponen dinamis (hanya kategori yang memiliki item) + input pencarian cepat bila komponen berjumlah `>= 15` agar terhindar dari *wall of options*, disertai jumlah terpilih (`"3 dipilih"`).
- Grid 2 kolom (1 kolom phone) *Choice Tile* dengan gambar mini `40×40px` (`0.5px` frame), nama komponen, harga satuan (`+Rp35.000`, `tabular-nums`), dan checkbox kotak `--radius-sm`.
- Hanya komponen dengan `is_available = true` (dan stok tersedia) yang ditampilkan. Minimal `1` komponen dipilih sebelum lanjut ke Tahap 3.

### Tahap 3. Kartu ucapan
- **Desain Kartu:** Grid horizontal/2-kolom *Selection Card* menampilkan preview desain kartu ucapan yang tersedia.
- **Teks Ucapan:** *Well* textarea `min-h-21`, label `"Pesan kartu ucapan (opsional)"`, batas `maxLength="250"`, counter karakter `12/16 ink-10 tabular-nums` (`0/250`) di kanan bawah label. Teks panjang dan emoji terbungkus rapi (`overflow-wrap: break-word`).
- **Ringkasan Personalisasi Kartu:** Preview *raised card* kecil di bawah input yang langsung menampilkan teks ucapan di atas desain kartu terpilih secara tenang (tanpa efek 3D/gradient berlebihan).

### Dynamic Price Calculation & Summary Card (PRD §4.4)
- **Desktop (Kanan Sticky):** Data card (`--shadow-card`, `p-6`) berisi:
  - Rincian item terpilih: Kemasan + Warna/Desain (`harga`), Daftar Komponen (`harga` masing-masing), Kartu Ucapan (`harga` / `Termasuk`).
  - Garis `0.5px var(--line)`.
  - Baris **Total Harga**: label `13/20 ink-11`, nominal `24/32 ink-12 tabular-nums` (`Harga Kemasan + Total Komponen + Biaya Tambahan`) di dalam region `aria-live="polite"`.
  - Satu **Primary `"Tambah ke keranjang"`** (aktif setelah kemasan & minimal 1 isi hadiah dipilih; di tahap 1 & 2 tombol utama adalah `"Lanjut ke tahap berikutnya"`).
- **Phone (`< 768px`):**
  - *Summary* ringkas & tombol utama berpindah ke **Fixed Bottom Action Bar** (total harga di kiri `20/28 tabular-nums` + link `"Rincian"` yang membuka bottom sheet rincian komponen; tombol Primary di kanan/full-width).

---

## 3.4 Shopping Cart (`/keranjang`) (PRD §4.5)

- **Kolom:** `1200px` split (daftar item kiri `lg:col-span-8` + sticky summary kanan `lg:col-span-4`).
- **Daftar Item:** Kartu terangkat (`--shadow-card`) berisi baris item terpisah garis `0.5px`.
  - **Item Paket Siap Pesan:** Foto + nama + harga satuan + *Quantity Stepper* + subtotal + tombol Ghost `"Hapus"`.
  - **Item Custom Gift:** Badge identifikasi `plum` (`"Custom Gift"`) + ringkasan *compact* 3 baris (`Kemasan: ...`, `Isi: ...`, `Kartu: "..."`) + *Quantity Stepper* + subtotal + link `"Ubah"` (kembali ke builder membawa data yang tersimpan) & `"Hapus"`.
- **Stale Stock / Price Guard:** Jika ada produk atau komponen dalam keranjang yang dinonaktifkan/habis di database, beri penanda `red-3`/`red-11` inline pada baris tersebut (`"Komponen ini baru saja habis. Ubah atau hapus item untuk melanjutkan."`) dan nonaktifkan tombol checkout sampai item diperbaiki.
- **Empty State:** Panel `ink-2` polos + ikon tas `18px` + `"Keranjang Anda masih kosong."` / `"Pilih paket hadiah atau rangkai kado custom terlebih dahulu sebelum mengisi data pengiriman."` + tombol Secondary `"Lihat katalog"`.
- **Auth State Aware CTA (Wajib Akun):**
  - **Jika Pengguna Belum Masuk (`!profile`):**
    - Kotak penjelas taktil di atas tombol: `"Perlu akun untuk checkout — Masuk atau daftar terlebih dahulu agar kado & nota pembayaran tersimpan rapi di akun Anda."`
    - Tombol Primary: **`"Masuk untuk checkout"`** mengarah ke `/login?next=/checkout`.
    - Teks tautan sekunder di bawahnya: `"Belum punya akun? Daftar akun baru"` (`/daftar?next=/checkout`).
  - **Jika Pengguna Sudah Masuk (`profile` aktif):**
    - Tombol Primary: **`"Lanjut isi data kirim"`** mengarah langsung ke `/checkout`.
- **Cart Resilience:** Seluruh item keranjang tetap utuh tersimpan di `localStorage` saat pengguna berpindah ke halaman login/daftar dan kembali lagi.

---

## 3.5 Customer Authentication & Registration (`/login`, `/daftar`)

Halaman autentikasi menggunakan kartu terpusat (`surface-raised`, `max-w-[464px]`–`480px`, `rounded-[var(--radius-container)]`, `p-7` sm:`p-8`) dengan logo brand FairyGift di bagian atas.

### A. Halaman Masuk Terpadu (`/login`)
- **Peran:** Mendeteksi role pengguna secara dinamis:
  - Role `admin` otomatis dialihkan ke dashboard `/admin`.
  - Role `customer` dialihkan ke tujuan `next` (misal `/checkout`) atau default ke dashboard `/akun`.
- **Contextual Banner (saat `?next=/checkout`):**
  - Banner lembut merah muda (`bg-[var(--fg-rose-soft)]`, border `0.5px var(--fg-rose-border)`):  
    *"Satu langkah sebelum checkout — Silakan masuk ke akun Anda. Kado di keranjang belanja tetap aman tersimpan."*
- **Kontrol Form:** Field email (`autocomplete="email"`) dan field kata sandi dengan ikon *eye* toggle intip/sembunyikan sandi.
- **Navigasi Sekunder:** Tautan ke pendaftaran (`/daftar?next=...`) dan tautan kembali ke toko.

### B. Halaman Pendaftaran Pelanggan Baru (`/daftar`)
- **Struktur Form:**
  1. **Nama lengkap:** `reg-name` (`autocomplete="name"`).
  2. **Email aktif:** `reg-email` (`type="email"`).
  3. **Nomor WhatsApp aktif:** `reg-whatsapp` (`inputMode="tel"`).
  4. **Kata sandi:** `reg-password` (minimal 6 karakter).
  5. **Konfirmasi kata sandi:** `reg-confirm` (validasi kecocokan instan).
- **Auto-Login & Redirect Instan:** Setelah akun berhasil dibuat, sesi langsung terbentuk dan halaman seketika mengarahkan kembali ke `next` (misal `/checkout`).

---

## 3.6 Checkout dengan Auth Gate (`/checkout`) (PRD §4.6)

Halaman checkout menerapkan perlindungan ganda (Frontend Guard + Server-Side Enforcement 401).

### A. Auth Gate Screen (Tampilan Saat Belum Login)
Jika pengguna mengakses `/checkout` tanpa sesi login, sistem tidak menampilkan form anonim, melainkan merender **Auth Gate Card** terpusat (`max-w-[620px]`, `surface-raised`, `p-7` sm:`p-9`):
1. **Ikon Gembok Berwarna:** Lingkaran `var(--fg-rose-soft)` dengan ikon gembok `24px` di atas judul.
2. **Judul Display:** `"Masuk atau Buat Akun Dahulu"` + deskripsi alasan perlindungan data transaksi.
3. **Poin Keuntungan Akun:**
   - Status perangkaian kado & nota pembayaran tersimpan rapi di akun Anda.
   - Data nama dan nomor WhatsApp otomatis terisi untuk checkout berikutnya.
   - Kado di keranjang belanja tetap aman tersimpan.
4. **Sepasang Aksi Utama:**
   - Tombol Primary: **`"Masuk ke Akun"`** (`/login?next=/checkout`).
   - Tombol Secondary: **`"Daftar Akun Baru"`** (`/daftar?next=/checkout`).
5. **Aksi Bawah:** Tautan `"← Kembali ke keranjang"`.

### B. Form Checkout Terautentikasi (Tampilan Saat Login Aktif)
- **Status Profil:** Banner hijau/rose di bagian atas: *"Masuk sebagai **[Nama]** ([Email]). Pesanan ini otomatis tersimpan ke akun Anda."* + link *"Lihat Akun Saya"*.
- **Auto-Fill Data:** Kolom nama pemesan, nomor WhatsApp, dan alamat default terisi otomatis dari profil customer.
- **Struktur Form:**
  1. **Nama lengkap pemesan:** (terisi otomatis, dapat diedit).
  2. **Nama penerima kado:** (opsional, jika kado dikirimkan untuk orang lain).
  3. **Nomor WhatsApp aktif:** (terisi otomatis).
  4. **Metode penerimaan:** Segmented Toggle (`"Diantar ke alamat"` / `"Ambil di toko"`).
  5. **Alamat pengiriman:** Textarea wajib saat metode `"Diantar ke alamat"` aktif.
  6. **Tanggal pengiriman/pengambilan:** Kalender dengan batas minimal H+2 (sesuai `MAKE_TO_ORDER_LEAD_DAYS`).
     Untuk pesanan diantar, ini tanggal **kirim**, bukan tanggal tiba; hint di bawah kolom menjelaskannya.
     Kolom opsional **Dibutuhkan paling lambat** (`neededBy`) memberi peringatan `amber-11` yang tidak memblokir jika tanggalnya terlalu dekat.
  7. **Catatan tambahan:** Textarea opsional maksimal 300 karakter.
- **Ringkasan Pesanan (Sticky Sidebar):** Menampilkan rincian paket, subtotal, dan penjelasan transparan bahwa pembayaran dilakukan via transfer manual setelah konfirmasi WhatsApp.
- **Proteksi Idempotensi:** Token unik per sesi mencegah duplikasi pesanan jika tombol diklik berulang kali.
- **Server API:** `POST /api/checkout` memvalidasi otentikasi. Jika unauthenticated, mengembalikan `401 Unauthorized`.

---

## 3.7 Customer Dashboard (`/akun`)

Halaman pusat kelola profil dan pelacakan seluruh pesanan milik customer terautentikasi (`920px` max-width).

- **Header Sambutan:** Judul display `"Halo, [Nama Customer]"` + email akun + tombol Secondary `"Keluar"` (logout).
- **Grid Dua Kolom (Desktop):**
  - **Kolom Kiri (Riwayat Pesanan & Pembayaran):**
    - Kartu daftar transaksi yang ditarik dari `GET /api/orders/mine`.
    - Setiap kartu pesanan menampilkan:
      - Nomor pesanan monospace (`FG-2026-0007`).
      - Pill badge status pembayaran (`Belum Dibayar` kuning / `Lunas` hijau).
      - Tanggal pemesanan dan jadwal pengiriman minimal.
      - Ringkasan nama produk/hampers yang dipesan.
      - Total nominal (`tabular-nums`) + status operasional (`Menunggu`, `Diproses`, `Selesai`).
      - Tautan aksi: **`"Pantau status & nota →"`** mengarah ke struk digital.
    - **Empty State:** Jika belum pernah memesan, menampilkan ikon belanja + tombol `"Mulai belanja kado"`.
  - **Kolom Kanan (Profil & Data Checkout):**
    - Form data cepat: Nama lengkap, Nomor WhatsApp, dan Alamat pengiriman utama.
    - Tombol Primary: **`"Simpan profil"`** (`PATCH /api/auth/me`). Data tersimpan akan menjadi default saat checkout berikutnya.

---

## 3.8 Order Tracking & Privacy Gate (`/cek-pesanan`)

Pintu gerbang perlindungan privasi data antar pelanggan (*Customer Data Privacy & Auth Gate*):

- **Prinsip Keamanan & Privasi:** Untuk melindungi privasi penerima kado, pesan ucapan personal, nomor WhatsApp, serta alamat pengiriman, pelacakan status pesanan wajib diakses melalui akun terdaftar.
- **Unauthenticated State:** Menampilkan kartu edukasi privasi (*Privacy Shield Gate*) dengan penjelasan transparan mengenai perlindungan data pelanggan, disertai tombol aksi **`"Masuk ke Akun Saya"`** (`/login?next=/akun`) dan **`"Daftar Akun Baru"`** (`/daftar?next=/akun`).
- **Authenticated State:** Pengguna yang telah masuk langsung diarahkan ke dasbor terpusat di `/akun` di mana seluruh riwayat transaksi mereka dimuat secara aman dan real-time via `GET /api/orders/mine`.
- **API Protection (`POST /api/orders/track`):**
  - Mengembalikan `401 Unauthorized` jika permintaan tidak memiliki token otentikasi.
  - Memverifikasi kepemilikan: Mengembalikan `403 Forbidden` jika pelanggan mencoba melacak pesanan milik customer lain (`order.customerUid !== user.uid`).

---

## 3.9 Order Confirmation, Live Timeline & WhatsApp (`/pesanan/[orderNumber]`) (PRD §4.7)

- **Pengiriman:** Muncul setelah admin mengisi resi: perkiraan tiba (rentang tanggal), kurir, dan nomor resi dengan tombol salin. Selama pesanan belum selesai, statusnya `"Dalam pengiriman"`, dibaca dari adanya `order.shipment` (bukan status pesanan baru).

Halaman struk digital resmi yang dapat diakses publik dengan token akses aman atau sesi akun customer.

- **Struktur Kartu Struk (`--shadow-card`, `p-6`):**
  1. **Linimasa Status Hidup (*Live Timeline*):** Visualisasi tahapan status pemesanan:
     - *Pesanan Dibuat* ➔ *Menunggu Pembayaran* ➔ *Pembayaran Diverifikasi* ➔ *Kado Dirangkai* ➔ *Siap Dikirim / Diambil* ➔ *Pesanan Selesai*.
  2. **Nomor Pesanan Monospace:** Format tebal `FG-YYYY-XXXX` + tombol utilitas `"Salin"`.
  3. **Rincian Transaksi:** Rincian kemasan, komponen isi hadiah, kartu ucapan, total harga (`tabular-nums`), alamat tujuan, dan tanggal estimasi.
  4. **Instruksi Pembayaran Manual:** Informasi nomor rekening bank toko dan langkah konfirmasi.
  5. **Tombol Aksi Utama (Primary):** **`"Kirim Pesanan ke WhatsApp Admin"`** yang membuka tautan WhatsApp resmi dengan pesan yang sudah diformat otomatis lengkap dengan nomor pesanan dan tagihan.
  6. **Riwayat Verifikasi Pembayaran Publik:** Log transparan jika admin telah memverifikasi pembayaran transfer customer.

