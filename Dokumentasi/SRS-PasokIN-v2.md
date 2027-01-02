# Software Requirements Specification (SRS) — PasokIN

**PasokIN (_Pasok Tanpa Ribet_) — Agentic B2B Supplier & Order Fulfillment ERP**

| Atribut            | Keterangan                                                                                 |
| :----------------- | :----------------------------------------------------------------------------------------- |
| Nama Produk        | **PasokIN** (_Pasok Tanpa Ribet_)                                                          |
| Kompetisi          | Tech League 2026 — Software Development (GDG on Campus IPB University)                     |
| Tema               | _Agentic Era: Human-AI Collaboration in the Digital Economy_                               |
| Platform           | Aplikasi Web (_browser-based_, responsif desktop & mobile)                                 |
| Versi Dokumen      | **2.0** (mencerminkan implementasi aktual kode sumber saat ini)                            |
| Tanggal            | 1 Januari 2027                                                                             |
| Acuan Struktur     | IEEE 830 / ISO/IEC/IEEE 29148 (disesuaikan)                                                |
| Dokumen Sebelumnya | [SRS-agentic-b2b-supplier-erp.md](SRS-agentic-b2b-supplier-erp.md) (v1.0 — rancangan awal) |

---

## Daftar Isi

1. [Pendahuluan](#1-pendahuluan)
2. [Deskripsi Umum](#2-deskripsi-umum)
3. [Aturan Bisnis & Siklus Hidup Pesanan](#3-aturan-bisnis--siklus-hidup-pesanan)
4. [Kebutuhan Fungsional](#4-kebutuhan-fungsional)
5. [Spesifikasi Agen AI & Filter Niat Pesan](#5-spesifikasi-agen-ai--filter-niat-pesan)
6. [Kebutuhan Antarmuka & Peta Halaman](#6-kebutuhan-antarmuka--peta-halaman)
7. [Kebutuhan Data (Model, Enum & Integritas)](#7-kebutuhan-data-model-enum--integritas)
8. [Kontrol Akses (RBAC) & Keamanan](#8-kontrol-akses-rbac--keamanan)
9. [Kebutuhan Non-Fungsional & Standar Kualitas](#9-kebutuhan-non-fungsional--standar-kualitas)
10. [Arsitektur, Teknologi & Endpoint](#10-arsitektur-teknologi--endpoint)
11. [Diagram Sistem](#11-diagram-sistem)
12. [Asumsi, Batasan & Risiko Operasional](#12-asumsi-batasan--risiko-operasional)
13. [Ringkasan Perubahan dari SRS v1.0 ke v2.0](#13-ringkasan-perubahan-dari-srs-v10-ke-v20)

---

## 1. Pendahuluan

### 1.1 Tujuan Dokumen

Dokumen ini mendefinisikan spesifikasi kebutuhan perangkat lunak **PasokIN v2.0** berdasarkan kondisi implementasi aplikasi yang berjalan saat ini. Dokumen ini menjadi acuan tunggal untuk pengembangan lanjutan, pengujian, deployment, penyusunan proposal teknis, dan demonstrasi produk.

### 1.2 Lingkup Produk

**PasokIN** adalah sistem pemrosesan pesanan B2B (_order-to-cash_) untuk distributor/grosir FMCG skala UMKM yang menggabungkan agen AI (_tool calling_) dengan kontrol manusia (_Human-in-the-Loop_).

**Termasuk dalam lingkup versi sekarang:**

- Penerimaan pesanan omnikanal: webhook Meta WhatsApp Cloud API, gateway Baileys WhatsApp, **WA Chat Simulator** internal, unggah nota PDF/gambar, dan tempel teks pesanan.
- Filter niat pesan masuk otomatis (`ORDER`, `STOCK_INQUIRY`, `GREETING`, `QUESTION`, `CHITCHAT`, `OTHER`) termasuk **jawaban ketersediaan stok real-time** tanpa membuat pesanan baru.
- Orkestrasi agen AI (**Google Gemini** via **Prism PHP**) dengan 9 _tool_ bertingkat (`READ`/`DRAFT`), _real-time execution log_ via Laravel Reverb/WebSocket, serta fallback polling.
- Deteksi anomali pemblokir (`UNMAPPED_SKU`, `LOW_CONFIDENCE_MATCH`, `UNKNOWN_BUYER`) dan peringatan non-pemblokir (`PARTIAL_STOCK` / _"Stok Kurang dari Permintaan"_, `OUT_OF_STOCK`, `DUPLICATE_ORDER`, `QTY_OUTLIER`).
- Penanganan keputusan pembeli (tombol interaktif deterministik & balasan teks bebas melalui agen), revisi pesanan (`-r1`, `-r2`, `-r3`), serta pemecahan pengiriman susulan/_backorder_ (`-1`, `-2`).
- Gerbang persetujuan Manajer (_Manager Approval Gate_), penyesuaian kuantitas disetujui, penerbitan Invoice PDF, tautan pembayaran Midtrans Snap (+ simulasi bayar demo), dan Surat Jalan (_Delivery Order_ / DO) PDF.
- Penguncian reservasi stok (`SOFT` → `HARD` saat `PAID`) dan pemotongan stok fisik secara atomik saat pengiriman (`SHIPPED`).
- Komunikasi balasan langsung dari halaman detail pesanan ke WhatsApp/Simulator pembeli.
- Pengelolaan inventaris (barang masuk, koreksi stok, visualisasi batas minimum stok), master produk & harga grosir bertingkat, master mitra pembeli, catatan aktivitas & ekspor CSV, serta utilitas sandbox demo (**Reset Pesanan & Antrean** dan **Reset Seluruh Data Demo**).
- Autentikasi Laravel Fortify (verifikasi email, _Two-Factor Authentication_ / 2FA, dan Passkeys).

**Di luar lingkup versi sekarang:**

- Penjualan kredit/tempo & manajemen piutang.
- Pengadaan otomatis (_procurement_ PO ke pabrik).
- Multi-gudang dan multi-tenant.
- Integrasi ekspedisi/pelacakan kurir pihak ketiga.
- Perpajakan (PPN / e-Faktur).
- Aplikasi mobile native.

### 1.3 Definisi & Singkatan

| Istilah              | Definisi                                                                              |
| :------------------- | :------------------------------------------------------------------------------------ |
| **SO**               | _Sales Order_ — dokumen pesanan penjualan dari mitra pembeli.                         |
| **DO**               | _Delivery Order_ — Surat Jalan yang diterbitkan saat/sebelum pengiriman.              |
| **SKU**              | _Stock Keeping Unit_ — kode unik produk.                                              |
| **HITL**             | _Human-in-the-Loop_ — titik wajib keputusan manusia sebelum aksi permanen.            |
| **On Hand**          | Jumlah stok fisik aktual di gudang (`products.on_hand`).                              |
| **Reserved**         | Total reservasi aktif (`SOFT` + `HARD`) pada tabel `stock_reservations`.              |
| **Available**        | Stok tersedia untuk dijanjikan: `max(0, on_hand - reserved)`.                         |
| **Soft Reserve**     | Alokasi sementara selama menunggu konfirmasi pembeli (`confirm_expires_at`).          |
| **Hard Reserve**     | Alokasi terkunci tanpa kedaluwarsa setelah disetujui / lunas hingga barang dikirim.   |
| **Backorder**        | Pesanan pengiriman susulan dengan status `WAITING_STOCK` dan kode `{base}-{n}`.       |
| **Revisi Pesanan**   | Perubahan kuantitas sebelum disetujui dengan kode `{base}-r{n}`.                      |
| **Agent Run / Step** | Satu siklus eksekusi agen (`agent_runs`) beserta langkah tercatatnya (`agent_steps`). |

---

## 2. Deskripsi Umum

### 2.1 Perspektif Sistem

PasokIN adalah aplikasi web monolit berbasis **Laravel 13** dengan frontend **React 19** melalui **Inertia.js v3**. Pemrosesan agen AI berjalan secara asinkron di _queue worker_ dengan prioritas antrean **`agent,default`**. Pembaruan status dan langkah agen dikirim secara _real-time_ melalui **Laravel Reverb** (WebSocket) dengan fallback polling periodik (`useLiveReload`).

### 2.2 Aktor & Kelas Pengguna

| Aktor                               | Jenis     | Peran Utama                                                                                                                                                                                 |
| :---------------------------------- | :-------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Mitra Pembeli**                   | Eksternal | Mengirim pesanan/pertanyaan stok via WhatsApp atau WA Chat Simulator, menyetujui/merevisi draf, membayar invoice.                                                                           |
| **Admin Operasional (`ADMIN`)**     | Internal  | Memantau pesanan, menginput pesanan manual, menangani tinjauan SKU/pembeli, mencatat keputusan pembeli manual, menerima barang masuk, menandai pengiriman, mengelola master produk & mitra. |
| **Manajer Operasional (`MANAGER`)** | Internal  | Seluruh hak `ADMIN`, ditambah otorisasi **Setujui/Tolak** pesanan, **penyesuaian kuantitas disetujui**, **koreksi stok**, **Catatan Aktivitas & ekspor CSV**, serta **Pengaturan Demo**.    |
| **Agen AI (PasokIN Agent)**         | Sistem    | Mengekstrak entitas, mencocokkan SKU, memeriksa stok, menghitung harga grosir bertingkat, menyusun draf SO, dan mengirim konfirmasi (hanya akses `READ` dan `DRAFT`).                       |
| **Layanan Eksternal**               | Sistem    | Google Gemini API, Meta WhatsApp Cloud API / Baileys Gateway, Midtrans Snap API.                                                                                                            |

---

## 3. Aturan Bisnis & Siklus Hidup Pesanan

### 3.1 Aturan Penomoran Dokumen

| Jenis Dokumen                    | Format                                     | Aturan Pembentukan                                                                                                                                                                      |
| :------------------------------- | :----------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pesanan Induk                    | `SO-YYYYMMDD-NNNN`                         | Urut harian per `parent_order_id IS NULL` (`OrderDecisionService::generateOrderCode()`, memakai `Cache::lock('erp:order_code')` dan regex `/^(\d+)/` agar aman terhadap suffix revisi). |
| Pesanan Revisi                   | `{base}-r1`, `{base}-r2`, `{base}-r3`, ... | Saat pembeli merevisi item via `revise_order_items` (`revision` 1→2 menghasilkan `-r1`, 2→3 menghasilkan `-r2`, dst.). Suffix `-r\d+` lama dilepas sebelum suffix baru ditambahkan.     |
| Pengiriman Susulan (_Backorder_) | `{base}-1`, `{base}-2`, ...                | Saat pesanan dipecah (`BACKORDER_REST`) atau sebagian stok disetujui lebih kecil dari permintaan; `parent_order_id` merujuk ke pesanan induk.                                           |

### 3.2 Aturan Stok & Reservasi (Pemotongan saat `SHIPPED`)

- **Draf dikirim ke pembeli (`AWAITING_BUYER`)**: sistem membuat **Soft Reservation** dengan batas waktu `ORDER_CONFIRM_EXPIRY_HOURS` (default 24 jam). Stok fisik (`on_hand`) belum berkurang.
- **Pembeli mengonfirmasi (`PENDING_APPROVAL`)**: reservasi tetap aktif menunggu keputusan Manajer.
- **Manajer menyetujui (`AWAITING_PAYMENT`)**: sistem memvalidasi stok, mempromosikan reservasi menjadi **Hard Reservation**, membuat Invoice PDF + tautan Midtrans (kedaluwarsa `ORDER_PAYMENT_EXPIRY_HOURS`, default 24 jam), dan mengirim invoice ke pembeli.
- **Pembayaran lunas (`PAID`)**: `FulfillmentService::settleInvoicePayment()` mempromosikan reservasi menjadi **Hard Reservation** tanpa batas kedaluwarsa (`lock_stock`), menerbitkan Surat Jalan (DO) PDF, dan mengirim notifikasi lunas ke pembeli. **Stok fisik (`on_hand`) belum berkurang pada tahap `PAID`.**
- **Pesanan ditandai dikirim (`SHIPPED`)**: `FulfillmentService::markShipped()` memanggil `consumeReservationsAndDeductStock()` secara atomik, memotong `products.on_hand`, menutup reservasi aktif, dan mencatat `stock_movements` bertipe `OUT` dengan catatan _"Pengiriman pesanan {order_code}"_.
- **Pesanan ditolak / dibatalkan / kedaluwarsa**: seluruh reservasi aktif dilepas sehingga stok kembali menjadi `available`.
- **Stok Kritis / Menipis**: produk aktif ditandai `is_low_stock` apabila `on_hand <= min_stock`.

### 3.3 Keputusan Pembeli & Anomali

- **Anomali Pemblokir** (`isBlocking() === true`, memaksa status `NEEDS_REVIEW`):
    - `UNMAPPED_SKU` — produk tidak ditemukan di katalog.
    - `LOW_CONFIDENCE_MATCH` — skor kecocokan SKU < `0.75`.
    - `UNKNOWN_BUYER` — nomor/mitra belum terdaftar.
- **Peringatan Non-Pemblokir** (tetap bisa dikonfirmasi pembeli, ditampilkan ke Manajer):
    - `PARTIAL_STOCK` — ditampilkan dengan label **"Stok Kurang dari Permintaan"**.
    - `OUT_OF_STOCK` — stok habis.
    - `DUPLICATE_ORDER` — potensi pesanan ganda.
    - `QTY_OUTLIER` — kuantitas melebihi ambang wajar (> 5× kebiasaan pesanan pembeli).
- **Pilihan Keputusan Pembeli (`BuyerDecision`)**:
    - `CONFIRM` — Konfirmasi lanjut pesanan.
    - `BACKORDER_REST` — Kirim tersedia & tunggu sisa (membuat pesanan susulan `WAITING_STOCK` dengan kode `-1`, `-2`, ...).
    - `CANCEL_REST` — Kirim tersedia & batal sisa.
    - `CANCEL_ALL` — Batalkan seluruh pesanan.

### 3.4 Aturan Penjadwalan Otomatis

Perintah terjadwal `erp:expire-orders` (`routes/console.php`) berjalan setiap menit (`withoutOverlapping()`) untuk:

1. Mengkedaluwarsakan konfirmasi pembeli (`AWAITING_BUYER`) yang melewati `confirm_expires_at` dan melepas _soft reservation_.
2. Mengkedaluwarsakan tagihan (`AWAITING_PAYMENT`) yang melewati batas bayar dan melepas _hard reservation_.
3. Menyinkronkan pembayaran Midtrans yang telah selesai (_settled_).

### 3.5 Aturan Reset & Isolasi Demo

- **Reset Pesanan & Antrean** (`POST /demo/clear-orders`, khusus `MANAGER`, konfirmasi ganda ketik `HAPUS`): menghapus seluruh transaksi pesanan, item, reservasi, mutasi bertipe `sales_order`, invoice, pembayaran, DO, pesan WA, `agent_runs`, `agent_steps`, `jobs`, `failed_jobs`, antrean Redis, dan berkas dokumen lokal; **mempertahankan** data master (`products`, `buyers`, `users`, `goods_receipts`, mutasi `goods_receipt` & `stock_adjustment`). Mencatat audit log `demo.clear_orders`.
- **Reset Seluruh Data Demo** (`POST /demo/reset`, khusus `MANAGER`, konfirmasi ganda ketik `RESET`, jeda 60 detik): mereset seluruh data ke kondisi seeder demo awal.

---

## 4. Kebutuhan Fungsional

| ID        | Modul                          | Kebutuhan Fungsional                                                                                                                                                                                                                                                                                                                                             |
| :-------- | :----------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **FR-01** | Ingesti Omnikanal              | Sistem menerima pesanan melalui webhook Meta WhatsApp (`POST /webhooks/whatsapp`), Baileys (`POST /webhooks/baileys`), WA Chat Simulator (`POST /simulator/{buyer}/messages`), unggah nota PDF/gambar (`POST /orders/upload`), dan tempel teks (`POST /orders/paste`).                                                                                           |
| **FR-02** | Deduplikasi Webhook            | Pesan masuk dengan `wa_message_id` yang sudah tercatat diabaikan secara idempoten (`IGNORED_DUPLICATE`).                                                                                                                                                                                                                                                         |
| **FR-03** | Filter Niat Pesan              | Sebelum membuat `SalesOrder`, sistem mengklasifikasikan pesan baru (ketika tidak ada pesanan `AWAITING_BUYER`). Sapaan/basa-basi/pertanyaan umum (`GREETING`, `CHITCHAT`, `QUESTION`, `OTHER`) tidak dimasukkan ke Pesanan Masuk dan dibalas sopan.                                                                                                              |
| **FR-04** | Cek Ketersediaan Produk        | Pesan bertipe `STOCK_INQUIRY` (mis. _"apakah indomie goreng tersedia?"_, _"indomie ready 20 dus?"_, _"mau tanya stok beras dong"_) dijawab otomatis dengan stok tersedia real-time (`availableQty()`), termasuk info kurang dari qty diminta, multi-kandidat, katalog ringkas, stok habis, atau produk tidak ditemukan — tanpa membuat `SalesOrder`.             |
| **FR-05** | Agen AI Pemrosesan Pesanan     | Pesanan baru (`ORDER`) dan balasan teks bebas pembeli (`BUYER_REPLY`) dijalankan di antrean `agent` oleh `RunFulfillmentAgent` menggunakan `FulfillmentAgentOrchestrator` + 9 _tool_.                                                                                                                                                                            |
| **FR-06** | Balasan Tombol Deterministik   | Balasan tombol interaktif pembeli (`CONFIRM`, `BACKORDER_REST`, `CANCEL_REST`, `CANCEL_ALL`) diproses langsung tanpa memanggil LLM (`DETERMINISTIC_BUTTON_DECISION`).                                                                                                                                                                                            |
| **FR-07** | Revisi Pesanan                 | Balasan revisi kuantitas pembeli saat `AWAITING_BUYER` memicu `revise_order_items` yang memperbarui `order_code` menjadi `-r1`, `-r2`, `-r3`, ..., menaikkan `revision`, menghitung ulang harga & _soft reserve_, dan mengirim konfirmasi baru.                                                                                                                  |
| **FR-08** | Tinjauan Anomali & Rerun       | Pesanan `NEEDS_REVIEW` dapat dilengkapi pemetaan produk/pembeli lalu dijalankan ulang (`POST /orders/{salesOrder}/resolve` atau `/rerun`).                                                                                                                                                                                                                       |
| **FR-09** | Antrean Persetujuan Manajer    | Manajer meninjau pesanan `PENDING_APPROVAL` di `/approvals` dengan filter chip (`Semua`, `Stok Kurang dari Permintaan`, `Jumlah Tidak Wajar`, `Aman`) dan pengurutan terlama/terbaru.                                                                                                                                                                            |
| **FR-10** | Keputusan Manajer              | Pada `/orders/{salesOrder}`, Manajer dapat menurunkan kuantitas disetujui (dengan alasan wajib per item jika dikurangi), menyetujui (`approve`), atau menolak (`reject`) pesanan.                                                                                                                                                                                |
| **FR-11** | Pembayaran & Dokumen PDF       | Persetujuan menerbitkan Invoice PDF & tautan Midtrans (dengan tombol simulasi lunas untuk demo). Webhook Midtrans / simulasi lunas mempromosikan reservasi ke `HARD` dan menerbitkan DO PDF. Berkas PDF diakses lewat _signed URL_ (`/documents/invoices/{invoice}`, `/documents/delivery-orders/{deliveryOrder}`).                                              |
| **FR-12** | Pengiriman & Potong Stok       | Aksi `SHIP` (`POST /orders/{salesOrder}/ship`) memotong `on_hand` secara atomik dan mencatat mutasi `OUT`.                                                                                                                                                                                                                                                       |
| **FR-13** | Pesan Keluar Detail Pesanan    | Staff/Manajer dapat mengirim pesan langsung ke pembeli dari tab **Pesan Pembeli** di `/orders/{salesOrder}` (`POST /orders/{salesOrder}/messages`) via `WhatsAppService::sendText()` dan tercatat di audit log `order.message_sent`.                                                                                                                             |
| **FR-14** | Stok, Barang Masuk & Backorder | Halaman `/inventory` menampilkan stok fisik, kolom **Dipesan** gabungan, visualisasi bar **Sisa Stok Tersedia** terhadap garis batas putus-putus `min_stock`, serta menyorot & menaikkan produk dengan `waiting_stock_qty > 0` ke puncak daftar. Form Barang Masuk otomatis mengalokasikan stok ke pesanan `WAITING_STOCK`.                                      |
| **FR-15** | Master Produk & Mitra          | CRUD produk (kode, satuan, stok awal, min. stok, status aktif, harga grosir bertingkat, alias WA) di `/products` dan CRUD mitra pembeli di `/buyers` beserta detail riwayat & statistik belanja di `/buyers/{buyer}`.                                                                                                                                            |
| **FR-16** | Catatan Aktivitas & Ekspor     | Halaman `/audit-logs` menampilkan audit log terfilter + panel _Feed Eksekusi Agen (Global)_ dan mendukung ekspor CSV (`/audit-logs/export`).                                                                                                                                                                                                                     |
| **FR-17** | Notifikasi & Badge Sidebar     | Sidebar **Pesanan Masuk** menampilkan badge bulat `ordersActionNeeded` (`NEEDS_REVIEW` + `PAID` + `WAITING_STOCK` + `AGENT_FAILED`, tanpa `PENDING_APPROVAL`). Sidebar **Antrean Persetujuan** menampilkan `pendingApproval`. Sidebar **Stok & Barang Masuk** menampilkan `lowStock`. Tombol lonceng header membuka **dropdown notifikasi** ringkasan ketiganya. |
| **FR-18** | Pengaturan Demo & Integrasi    | Halaman `/demo-settings` menyediakan uji koneksi layanan (Gemini, DB, Redis, WA Gateway, Midtrans), pratinjau notifikasi toast, **Reset Pesanan & Antrean**, dan **Reset Seluruh Data Demo**.                                                                                                                                                                    |
| **FR-19** | Akun & Keamanan Pengguna       | Pengaturan profil (`/settings/profile`), keamanan kata sandi/2FA/Passkeys (`/settings/security`), dan tema tampilan (`/settings/appearance`).                                                                                                                                                                                                                    |

---

## 5. Spesifikasi Agen AI & Filter Niat Pesan

### 5.1 Klasifikasi Niat (`InboundIntentClassifier`)

Tahap 1 menggunakan aturan cepat deterministik (`quickCheck`); bila ambigu, tahap 2 memanggil Gemini terstruktur (`classifyWithAi`), dan bila API tidak tersedia digunakan _fallback_ aman (hanya pesan berangka yang tidak diakhiri `?` yang lolos sebagai `ORDER`).

| Intent                  | Contoh Pesan                                                                                  | Aksi Router                                            | Membuat SO? |
| :---------------------- | :-------------------------------------------------------------------------------------------- | :----------------------------------------------------- | :---------- |
| `ORDER`                 | `"Pesan 10 dus indomie goreng"`, `"20 sak beras ramos"`, lampiran PDF/foto                    | `DISPATCHED_NEW_ORDER_AGENT`                           | Ya          |
| `STOCK_INQUIRY`         | `"apakah indomie goreng tersedia?"`, `"indomie ready 20 dus?"`, `"mau tanya stok beras dong"` | `ANSWERED_AVAILABILITY` (`AvailabilityInquiryService`) | Tidak       |
| `GREETING` / `CHITCHAT` | `"halo apakabar"`, `"makasih"`, `"ok siap"`, emoji                                            | `IGNORED_NON_ORDER` + balasan sopan                    | Tidak       |
| `QUESTION` / `OTHER`    | `"harga indomie berapa?"`, `"kapan jam buka gudang"`, `"minta pricelist terbaru"`             | `IGNORED_NON_ORDER` + balasan panduan                  | Tidak       |

### 5.2 Daftar Tool Agen (`FulfillmentToolRegistry`)

Agen hanya dapat memanggil tool bertingkat `READ` dan `DRAFT`. Seluruh aksi `EXECUTE` berada di layanan PHP deterministik (`FulfillmentService`, `OrderDecisionService`, `InventoryService`).

| #   | Nama Tool                 | Tier    | Fungsi                                                                                                                             |
| :-- | :------------------------ | :------ | :--------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `extract_order_entities`  | `READ`  | Mengekstrak nama pembeli, produk, kuantitas, dan satuan dari teks/lampiran.                                                        |
| 2   | `identify_buyer`          | `READ`  | Mencari mitra pembeli berdasarkan nomor telepon atau nama toko.                                                                    |
| 3   | `match_products`          | `READ`  | Mencocokkan nama produk mentah/alias terhadap katalog aktif (`ProductMatcherService`).                                             |
| 4   | `check_warehouse_stock`   | `READ`  | Memeriksa `on_hand`, `reserved`, `available`, dan kekurangan stok.                                                                 |
| 5   | `calculate_volume_price`  | `READ`  | Menghitung harga satuan & subtotal sesuai tingkatan harga grosir.                                                                  |
| 6   | `create_draft_order`      | `DRAFT` | Menyimpan draf item, anomali, total, dan _soft reservation_.                                                                       |
| 7   | `send_order_confirmation` | `DRAFT` | Mengirim ringkasan konfirmasi & tombol interaktif ke pembeli.                                                                      |
| 8   | `record_buyer_decision`   | `DRAFT` | Mencatat keputusan pembeli (`CONFIRM`, `BACKORDER_REST`, `CANCEL_REST`, `CANCEL_ALL`).                                             |
| 9   | `revise_order_items`      | `DRAFT` | Merevisi kuantitas, mengubah `order_code` menjadi `-r{n}`, menghitung ulang harga & _soft reserve_, dan mengirim konfirmasi ulang. |

---

## 6. Kebutuhan Antarmuka & Peta Halaman

### 6.1 Standar Desain & Tipografi

- **Font UI (`--font-sans`)**: **Geist** (`400`, `500`, `600`).
- **Font Monospace (`--font-mono`, `.tabular-data`)**: **Geist Mono** (`400`, `500`, `600`).
- **Skala Tipografi Seragam** (seluruh halaman ERP mengacu ke `dashboard.tsx`):
    - Judul halaman `<h1>`: `text-3xl font-bold tracking-tight` (30px).
    - Subjudul halaman: `text-sm text-muted-foreground` (14px).
    - Label kartu KPI: `text-sm font-medium text-muted-foreground` (14px).
    - Nilai kartu KPI: `text-2xl leading-tight font-bold tracking-tight tabular-nums` (24px, Geist).
    - Judul kartu / seksi: `text-base font-semibold` (16px).
    - Nama entitas utama pada tabel: `text-sm font-semibold` (14px).
    - Badge, kode, tombol, timestamp, dan keterangan: `text-xs` (12px).
- **Tema**: Light & Dark mode, warna utama indigo `#312E81`, aksen emerald (`Aman`/`Lunas`), amber (`Menipis`/`Menunggu`), dan rose (`Habis`/`Gagal`).
- **Placeholder**: `#94A3B8` (light) / `slate-500` (dark) agar tetap lembut dan mudah dibedakan dari teks isi.

### 6.2 Daftar Halaman

| Path                                                              | Halaman                    | Komponen                                  | Ringkasan                                                                                                                                                                                                                                                       |
| :---------------------------------------------------------------- | :------------------------- | :---------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                               | Landing Page               | `welcome.tsx`                             | Logo PasokIN versi indigo (`#312E81`), CTA masuk sistem / simulator.                                                                                                                                                                                            |
| `/dashboard`                                                      | Dasbor Operasional         | `dashboard.tsx`                           | 3 KPI (rata tinggi), Antrean Persetujuan (full-width), Pesanan Tertahan (`WAITING_STOCK`, `NEEDS_REVIEW`, `AWAITING_BUYER`) & Stok Kritis berdampingan dengan pagination client-side.                                                                           |
| `/orders`                                                         | Pesanan Masuk              | `orders/index.tsx`                        | Pencarian & filter hot-reload, filter chip (`Semua`, `Sedang Diproses`, `Perlu Tinjauan`, `Menunggu Pembeli`, `Menunggu Persetujuan`, `Disetujui/Lunas`, `Dikirim`, `Gagal`, `Ditolak`), sorotan oranye khusus `WAITING_STOCK`, catatan _Pengiriman Susulan_.   |
| `/approvals`                                                      | Antrean Persetujuan        | `orders/approvals.tsx`                    | 4 KPI sejajar, filter chip (`Semua`, `Stok Kurang dari Permintaan`, `Jumlah Tidak Wajar`, `Aman`), sortir terlama/terbaru (tanpa toggle redundan).                                                                                                              |
| `/orders/{id}`                                                    | Detail Persetujuan Pesanan | `orders/show.tsx`                         | 2 kolom: kiri berisi tab **Pesan Pembeli** (chat WA + input kirim pesan) & tab **Catatan Pemrosesan**; kanan menyatukan info pelanggan, rincian produk & qty disetujui (baris alasan penuh di bawah produk), tombol aksi, serta informasi invoice & pembayaran. |
| `/simulator`                                                      | WA Chat Simulator          | `simulator/index.tsx`                     | 3 kolom tinggi viewport scrollable independen: daftar mitra berlabel **"Kirim chat sebagai:"**, area chat (pembeli rata kanan indigo, supplier rata kiri netral), dan panel **Catatan Pemrosesan**.                                                             |
| `/inventory`                                                      | Stok & Barang Masuk        | `inventory/index.tsx`                     | Stok fisik, kolom **Dipesan** gabungan, bar **Sisa Stok Tersedia** + garis putus-putus `min_stock`, baris `waiting_stock_qty > 0` disorot di atas, tab Riwayat Mutasi, drawer Barang Masuk & Koreksi Stok.                                                      |
| `/products`, `/products/create`, `/products/{id}/edit`            | Master Produk              | `products/index.tsx`, `products/form.tsx` | Daftar produk, filter hot-reload, form harga grosir bertingkat & alias WhatsApp.                                                                                                                                                                                |
| `/buyers`, `/buyers/{id}`                                         | Mitra Pembeli              | `buyers/index.tsx`, `buyers/show.tsx`     | Daftar & modal CRUD mitra, halaman detail dengan 3 KPI transaksi dan riwayat pesanan.                                                                                                                                                                           |
| `/audit-logs`                                                     | Catatan Aktivitas          | `audit-logs/index.tsx`                    | Filter pelaksana & jenis aksi, ekspor CSV, drawer detail, dan _Feed Eksekusi Agen (Global)_.                                                                                                                                                                    |
| `/demo-settings`                                                  | Pengaturan Demo            | `demo/settings.tsx`                       | Status koneksi layanan + `Uji Koneksi`, pratinjau notifikasi, **Reset Pesanan & Antrean**, dan **Reset Seluruh Data Demo**.                                                                                                                                     |
| `/settings/profile`, `/settings/security`, `/settings/appearance` | Akun Saya                  | `settings/*.tsx`                          | Profil & preferensi notifikasi, 2FA/Passkeys/password, tampilan.                                                                                                                                                                                                |
| `/login`, dll.                                                    | Autentikasi                | `auth/*.tsx`                              | Masuk, lupa/reset sandi, verifikasi email, tantangan 2FA.                                                                                                                                                                                                       |

---

## 7. Kebutuhan Data (Model, Enum & Integritas)

### 7.1 Daftar Model Eloquent (18 Entitas)

| Domain                | Model                                                                   |
| :-------------------- | :---------------------------------------------------------------------- |
| Pengguna & Akses      | `User`                                                                  |
| Master Data           | `Buyer`, `Product`, `ProductAlias`, `ProductPriceTier`                  |
| Pesanan               | `SalesOrder`, `SalesOrderItem`                                          |
| Inventaris            | `StockReservation`, `StockMovement`, `GoodsReceipt`, `GoodsReceiptItem` |
| Keuangan & Pengiriman | `Invoice`, `Payment`, `DeliveryOrder`                                   |
| Pesan & Agen AI       | `WaMessage`, `AgentRun`, `AgentStep`                                    |
| Audit                 | `AuditLog`                                                              |

### 7.2 Daftar Enum Domain (21 Enum)

- **Pesanan**: `OrderStatus` (13 status: `RECEIVED`, `PROCESSING`, `NEEDS_REVIEW`, `AGENT_FAILED`, `AWAITING_BUYER`, `PENDING_APPROVAL`, `AWAITING_PAYMENT`, `PAID`, `SHIPPED`, `REJECTED`, `CANCELLED`, `EXPIRED`, `WAITING_STOCK`), `OrderSource`, `AnomalyFlag`, `BuyerDecision`, `BuyerDecisionSource`.
- **Inventaris & Keuangan**: `StockMovementType`, `ReservationType`, `ReservationStatus`, `InvoiceStatus`, `AliasSource`.
- **Pesan**: `BuyerChannel`, `MessageChannel`, `MessageDirection`, `MessageStatus`, `MessageType`.
- **Agen AI & Akses**: `AgentRunStatus`, `AgentStepKind`, `AgentStepStatus`, `AgentTrigger`, `ToolTier`, `UserRole`.

---

## 8. Kontrol Akses (RBAC) & Keamanan

### 8.1 Matriks Policy Backend

| Kemampuan                                                                                                     | `ADMIN` | `MANAGER` | Sumber Policy            |
| :------------------------------------------------------------------------------------------------------------ | :-----: | :-------: | :----------------------- |
| Lihat/buat pesanan, resolve review, record buyer decision, rerun agent, tandai kirim (`ship`), kirim pesan WA |   Ya    |    Ya     | `SalesOrderPolicy`       |
| Setujui (`approve`), Tolak (`reject`), Ubah qty disetujui (`adjustApprovedQty`)                               |  Tidak  |    Ya     | `SalesOrderPolicy`       |
| Lihat/buat/ubah/hapus produk                                                                                  |   Ya    |    Ya     | `ProductPolicy`          |
| Koreksi stok manual (`adjustStock`)                                                                           |  Tidak  |    Ya     | `ProductPolicy`          |
| Lihat & ekspor Catatan Aktivitas (`audit-logs`)                                                               |  Tidak  |    Ya     | `AuditLogPolicy`         |
| Reset Pesanan & Antrean / Reset Seluruh Data Demo                                                             |  Tidak  |    Ya     | `DemoSettingsController` |

### 8.2 Kontrol Keamanan

- **Autentikasi**: Laravel Fortify + verifikasi email + dukungan 2FA & Passkeys.
- **Rate Limiting**: diterapkan pada `orders.upload` (20/mnt), `orders.paste` (20/mnt), `orders.resolve` (10/mnt), `orders.rerun` (10/mnt), `orders.messages.send` (20/mnt), `simulator.messages` (10/mnt), dan perubahan password (6/mnt).
- **Dokumen PDF Privat**: diakses melalui _signed URL_ Laravel (`middleware('signed')`).
- **Keamanan Prompt AI**: pesan pembeli dibungkus `<untrusted_buyer_message>` dan diperlakukan sebagai data; LLM tidak memiliki akses ke aksi `EXECUTE`.
- **Konfirmasi Ganda Aksi Destruktif**: ketik `HAPUS` untuk Reset Pesanan & Antrean, ketik `RESET` untuk Reset Seluruh Data Demo.

---

## 9. Kebutuhan Non-Fungsional & Standar Kualitas

| ID         | Kategori              | Standar                                                                                                                                                                                                                                                                                        |
| :--------- | :-------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **NFR-01** | Konsistensi Transaksi | Perubahan stok, reservasi, backorder, invoice, dan audit log dijalankan dalam `DB::transaction` dengan penguncian baris (`Cache::lock` untuk penomoran kode).                                                                                                                                  |
| **NFR-02** | Responsivitas UI      | Pencarian, filter, dan pagination pada daftar utama berjalan di _client-side_ (hot reload tanpa navigasi ulang penuh). Pembaruan data real-time melalui Reverb dengan fallback polling `useLiveReload`.                                                                                        |
| **NFR-03** | Ketersediaan Worker   | Worker antrean harus mendengarkan `--queue=agent,default` agar job `RunFulfillmentAgent` (antrean `agent`) selalu dieksekusi.                                                                                                                                                                  |
| **NFR-04** | Kualitas Kode (CI)    | Seluruh perubahan wajib lulus `composer ci:check`: `npm run check` (`vp check`), `npm run types:check` (`tsc --noEmit`), `composer lint:check` (Pint), `composer types:check` (PHPStan level proyek, 0 error), dan `php artisan test` (**104/104 lulus, 1060 assertions** per 1 Januari 2027). |
| **NFR-05** | Lokalisasi            | Antarmuka, label status, notifikasi, dan balasan WhatsApp menggunakan Bahasa Indonesia yang konsisten dengan zona waktu WIB.                                                                                                                                                                   |

---

## 10. Arsitektur, Teknologi & Endpoint

### 10.1 Tumpukan Teknologi

- **Backend**: PHP `^8.3`, Laravel `^13.17`, Inertia Laravel `^3.0`, Laravel Fortify `^1.45`, Laravel Reverb `^1.0`, Prism PHP `^0.103`, Barryvdh DomPDF `^3.1`, Predis `^3.8`, Laravel Wayfinder `^0.1.14`.
- **Frontend**: React `^19.2`, Inertia React `^3.0`, TypeScript `^5.7`, Tailwind CSS `^4.0`, Radix UI primitives, Lucide Icons, Sonner toast, Vite+ (`vite-plus 1.8.0`), Font Geist & Geist Mono.
- **Database & Antrean**: PostgreSQL (Neon), Redis / database queue (`agent,default`).
- **Pengujian & Lint**: Pest `^5.5`, Larastan/PHPStan `^3.9`, Laravel Pint `^1.27`, `vp check` (formatter & linter frontend).

### 10.2 Integrasi Eksternal

- **Google Gemini API** (via Prism PHP): klasifikasi niat ambigu, ekstraksi entitas pesanan/lampiran, dan penalaran _tool calling_.
- **WhatsApp**: mendukung dua provider (`WA_PROVIDER=meta` untuk Meta WhatsApp Cloud API, `WA_PROVIDER=baileys` untuk gateway Baileys). Fallback ke log/simulator bila gateway belum dikonfigurasi.
- **Midtrans Snap API**: penerbitan tautan pembayaran & verifikasi webhook notifikasi HTTP (plus simulasi bayar demo).

### 10.3 Ringkasan Endpoint Utama

- **Publik / Webhook / Dokumen**: `GET /`, `GET/POST /webhooks/whatsapp`, `POST /webhooks/baileys`, `POST /webhooks/midtrans`, `GET /documents/invoices/{invoice}` (signed), `GET /documents/delivery-orders/{deliveryOrder}` (signed).
- **Operasional (auth + verified)**: `GET /dashboard`, `GET /orders`, `GET /approvals`, `POST /orders/upload`, `POST /orders/paste`, `GET /orders/{salesOrder}`, `GET /orders/{salesOrder}/raw-file`, `POST /orders/{salesOrder}/{resolve|buyer-decision|rerun|approve|reject|simulate-payment|ship|messages}`.
- **Simulator**: `GET /simulator`, `POST /simulator/{buyer}/messages`.
- **Inventaris & Master**: `GET /inventory`, `POST /goods-receipts`, `POST /inventory/products/{product}/adjust`, resource `/products` (tanpa `show`/`destroy`), `GET/POST /buyers`, `GET/PUT /buyers/{buyer}`.
- **Kontrol & Demo**: `GET /audit-logs`, `GET /audit-logs/export`, `GET /demo-settings`, `POST /demo-settings/check`, `POST /demo/clear-orders`, `POST /demo/reset`.

---

## 11. Diagram Sistem

### 11.1 Arsitektur Alur Pesan & Agen

```mermaid
flowchart LR
    B["Mitra Pembeli (WA / Simulator)"] --> R["InboundMessageRouter"]
    R --> C["InboundIntentClassifier"]
    C -->|"GREETING / QUESTION"| G["Balasan Sopan (Tanpa SO)"]
    C -->|"STOCK_INQUIRY"| S["AvailabilityInquiryService (Cek Stok Live)"]
    S --> B
    C -->|"ORDER"| Q["Queue: agent (RunFulfillmentAgent)"]
    Q --> O["FulfillmentAgentOrchestrator + 9 Tools"]
    O --> DB["PostgreSQL (Neon)"]
    O --> WS["Laravel Reverb (WebSocket)"]
    WS --> UI["Panel ERP React + Inertia"]
    UI --> M["Manajer (Approve / Reject)"]
    M --> F["FulfillmentService (Invoice, Midtrans, DO, Ship)"]
```

### 11.2 Siklus Hidup Status Pesanan

```mermaid
stateDiagram-v2
    [*] --> RECEIVED
    RECEIVED --> PROCESSING
    PROCESSING --> NEEDS_REVIEW: "Anomali pemblokir"
    PROCESSING --> AGENT_FAILED: "Gagal / batas aman"
    PROCESSING --> AWAITING_BUYER: "Draf & Soft Reserve"
    NEEDS_REVIEW --> PROCESSING: "Resolve / Rerun"
    AGENT_FAILED --> PROCESSING: "Rerun"
    AWAITING_BUYER --> AWAITING_BUYER: "Revisi (-r1, -r2)"
    AWAITING_BUYER --> PENDING_APPROVAL: "Konfirmasi / Backorder"
    AWAITING_BUYER --> CANCELLED: "CANCEL_ALL"
    AWAITING_BUYER --> EXPIRED: "Lewat batas waktu"
    PENDING_APPROVAL --> AWAITING_PAYMENT: "Approve (Hard Reserve + Invoice)"
    PENDING_APPROVAL --> REJECTED: "Tolak (Lepas reserve)"
    AWAITING_PAYMENT --> PAID: "Lunas (Hard Reserve permanen + DO)"
    AWAITING_PAYMENT --> EXPIRED: "Lewat batas bayar"
    PAID --> SHIPPED: "Tandai Dikirim (Potong on_hand)"
    PENDING_APPROVAL --> WAITING_STOCK: "Pecah susulan (-1, -2)"
    WAITING_STOCK --> AWAITING_PAYMENT: "Stok dialokasikan dari Barang Masuk"
```

---

## 12. Asumsi, Batasan & Risiko Operasional

- **Isolasi Database Lingkungan**: jika server _deployed_ dan laptop lokal menggunakan database Neon yang sama, dua _queue worker_ akan saling berebut job dari tabel `jobs`, dan pesan WhatsApp ke nomor Baileys tetap ditangani oleh versi server _deployed_ hingga perubahan terbaru di-deploy. Disarankan memisahkan cabang database (_Neon branch_) untuk pengujian lokal.
- **Konfigurasi Worker**: menjalankan `composer dev` secara lokal kini sudah menyertakan `--queue=agent,default` agar sejalan dengan konfigurasi container/Docker produksi.
- **Ketersediaan Gateway Baileys**: `WA_PROVIDER=baileys` pada lokal membutuhkan layanan gateway Baileys aktif pada host/port yang dapat dijangkau; jika tidak terjangkau, pengiriman pesan otomatis tercatat sebagai fallback/simulator.
- **Path Direktori VPS**: skrip `docker/deploy-vps.sh` masih menggunakan path default `/opt/nusasupply` untuk menjaga kompatibilitas dengan VPS yang sudah ter-deploy.

---

## 13. Ringkasan Perubahan dari SRS v1.0 ke v2.0

| Aspek                 | SRS v1.0 (Awal)                                               | Implementasi v2.0 (Saat Ini)                                                                                       |
| :-------------------- | :------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------- |
| Identitas Brand       | Nama generik / NusaSupply                                     | **PasokIN** (_Pasok Tanpa Ribet_) + logo indigo                                                                    |
| Tipografi             | Inter / IBM Plex Mono                                         | **Geist** & **Geist Mono**, skala seragam di seluruh halaman                                                       |
| Waktu Potong Stok     | Saat pembayaran lunas (`PAID`)                                | Saat barang **ditandai dikirim (`SHIPPED`)**; saat `PAID` stok dikunci sebagai `HARD`                              |
| Penomoran Revisi      | Hanya field `revision`                                        | Kode pesanan berubah menjadi `{base}-r1`, `-r2`, `-r3`, ...                                                        |
| Penomoran Backorder   | Kode acak/baru terpisah                                       | Turunan induk `{base}-1`, `-2`, ...                                                                                |
| Pertanyaan Stok WA    | Diabaikan dengan balasan umum                                 | **`AvailabilityInquiryService`** (`STOCK_INQUIRY`) menjawab stok real-time                                         |
| Provider WhatsApp     | Hanya Meta Cloud API                                          | Meta Cloud API **dan** Baileys Gateway (`WA_PROVIDER`)                                                             |
| Pesan Balasan Manual  | Tidak tersedia di detail pesanan                              | Tab **Pesan Pembeli** di `/orders/{id}` mendukung kirim pesan keluar                                               |
| Antrean Persetujuan   | Ada toggle `Hanya yang Perlu Perhatian`                       | Dihapus; memakai filter chip + KPI sejajar                                                                         |
| Filter Pesanan Masuk  | Belum ada `Dikirim` & `Gagal`                                 | Ditambahkan chip `Dikirim` dan `Gagal`                                                                             |
| Label Stok Parsial    | _Stok Sebagian_ & badge _Pengiriman Kurang_                   | Diganti menjadi **Stok Kurang dari Permintaan**; badge _Pengiriman Kurang_ dihapus                                 |
| Stok & Barang Masuk   | Tab `Pesanan Menunggu Stok`, 2 kolom dipesan                  | Tab dihapus (baris disorot di atas), 1 kolom **Dipesan**, bar + garis putus-putus `min_stock`                      |
| Navigasi & Notifikasi | Lonceng redirect ke `/approvals`; tanpa badge `Pesanan Masuk` | Lonceng jadi **dropdown notifikasi**; badge bulat `Pesanan Masuk` (`ordersActionNeeded`, tanpa `PENDING_APPROVAL`) |
| Simulator WA          | Panel log memanjang, pembeli di kiri                          | Tinggi viewport 3 kolom scrollable, label **"Kirim chat sebagai:"**, pembeli rata kanan / supplier rata kiri       |
| Pengaturan Demo       | Termasuk _Parameter Aturan Bisnis_                            | Kartu dirapikan, parameter dihapus, ditambah **Reset Pesanan & Antrean** (`HAPUS`)                                 |
| Antrean Lokal         | `queue:listen` hanya `default`                                | `composer dev` memakai `--queue=agent,default`                                                                     |
