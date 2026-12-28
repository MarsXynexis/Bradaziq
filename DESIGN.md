# DESIGN.md: NusaSupply (Agentic B2B ERP)

Acuan visual diekstrak langsung dari file Figma `DPTEgj7FzKZe3e9u6k4kJg` (`Design 1`: Moodboard Warna & Tipografi, Login, 15 layar operasional ERP, dan 3 modal/drawer).

## Dials

- **ENERGY: 1** (Tenang, padat informasi untuk pemindaian angka dan status operasional harian oleh Admin Gudang dan Manajer)
- **RHYTHM: 2** (Shell sidebar indigo gelap konsisten di seluruh halaman, dengan tata letak kerja berbeda per fungsi: KPI dan feed pada Dasbor, Split HITL pada Tinjau SO, 3 kolom pada WA Chat Simulator, tab tabel pada Stok)
- **MOTION: 1** (Transisi hover/fokus ringan dan pembaruan langkah agen real-time; tanpa animasi berulang tanpa pemicu; menghormati `prefers-reduced-motion: reduce`)

## Palet Warna (WCAG AA Terverifikasi)

### Brand Primary (Indigo Gelap)

| Peran                              | Hex       | Kontras / Penggunaan                                             |
| :--------------------------------- | :-------- | :--------------------------------------------------------------- |
| Brand Utama (`indigo-900`)         | `#312E81` | `11.42:1` vs `#FFFFFF` (sidebar, CTA utama, state aktif agen AI) |
| Hover Aksi (`indigo-950`)          | `#1E1B4B` | `15.99:1` vs `#FFFFFF`                                           |
| Batas Aktif / Fokus (`indigo-200`) | `#C7D2FE` | Garis sorotan item aktif                                         |
| Latar Sorotan (`indigo-50`)        | `#EEF2FF` | Teks `#1E1B4B` (`14.30:1`)                                       |

### Netral (Slate)

| Peran                                   | Hex                   | Kontras / Penggunaan                           |
| :-------------------------------------- | :-------------------- | :--------------------------------------------- |
| Kanvas Utama (`slate-50`)               | `#F8FAFC`             | Latar belakang utama light mode                |
| Kartu & Panel (`white`)                 | `#FFFFFF`             | Permukaan konten berbatasan 1px                |
| Garis Batas (`slate-200`)               | `#E2E8F0`             | Hairline pemisah tabel dan kartu               |
| Label & Metadata (`slate-500`)          | `#64748B`             | `4.76:1` vs `#FFFFFF`                          |
| Teks Sekunder (`slate-600`/`slate-700`) | `#475569` / `#334155` | `7.58:1` / `10.35:1` vs `#FFFFFF`              |
| Teks Utama (`slate-900`)                | `#0F172A`             | `17.85:1` vs `#FFFFFF`, `17.06:1` vs `#F8FAFC` |

### 4 Peran Status Semantik Ketat

| Status          | Latar     | Batas     | Aksen     | Teks                  | Pemakaian                                                                                               |
| :-------------- | :-------- | :-------- | :-------- | :-------------------- | :------------------------------------------------------------------------------------------------------ |
| Amber / Kuning  | `#FFFBEB` | `#FDE68A` | `#D97706` | `#78350F` (`8.75:1`)  | `NEEDS_REVIEW`, `PENDING_APPROVAL`, `AWAITING_BUYER`, `PARTIAL_STOCK`, `QTY_OUTLIER`, `DUPLICATE_ORDER` |
| Indigo Gelap    | `#EEF2FF` | `#C7D2FE` | `#312E81` | `#1E1B4B` (`14.30:1`) | `RECEIVED`, `PROCESSING`, `RUNNING`, `TOOL_CALL`, `PLAN`, `WAITING_STOCK`                               |
| Emerald / Hijau | `#ECFDF5` | `#A7F3D0` | `#059669` | `#064E3B` (`9.23:1`)  | `PAID`, `SHIPPED`, `SUCCESS`, tombol Approve & Eksekusi                                                 |
| Rose / Merah    | `#FFF1F2` | `#FECDD3` | `#E11D48` | `#881337` (`8.71:1`)  | `REJECTED`, `AGENT_FAILED`, `CANCELLED`, `EXPIRED`, `OUT_OF_STOCK`, `UNKNOWN_BUYER`, `UNMAPPED_SKU`     |

## Tipografi

- **UI Sans (`font-sans`):** `Instrument Sans`
    - Judul Halaman: `24px`, weight `700`
    - Judul Seksi: `18px`, weight `600`
    - Judul Kartu: `15px`, weight `500`
    - Isi / Body: `14px`, weight `400`
    - Label / Header Tabel: `12px`, weight `500`
- **Data Mono (`font-mono tabular-nums`):** `IBM Plex Mono`
    - Khusus kode SKU, nomor `SO-` / `INV-` / `DO-`, nominal Rupiah, nama tool AI, dan durasi ms agar angka sejajar vertikal.

## Radius & Elevasi

- Border radius konsisten: `8px` (`0.5rem`) untuk input/tombol/kartu kecil, `10px` (`0.625rem`) untuk kartu utama dan dialog, `full` hanya untuk badge status/avatar.
- Elevasi datar: kartu memakai border hairline `1px solid #E2E8F0` tanpa bayangan besar; bayangan halus hanya dipakai pada modal, drawer, dan dropdown.

## Alasan Satu Baris (R-31)

- **Mengapa sidebar indigo gelap `#312E81` di atas kanvas terang `#F8FAFC`:** memisahkan navigasi persisten dari permukaan baca padat agar fokus mata langsung tertuju pada tabel pesanan dan log agen.
- **Mengapa 4 peran warna status saja:** Admin dan Manajer perlu memindai risiko (`Amber`/`Rose`), kerja agen (`Indigo`), dan penyelesaian (`Emerald`) tanpa menghafal palet dekoratif tambahan.
- **Mengapa `Instrument Sans` + `IBM Plex Mono tabular-nums`:** `Instrument Sans` menjaga kejelasan antarmuka Bahasa Indonesia, sementara `IBM Plex Mono tabular-nums` mencegah pergeseran digit pada harga grosir dan latensi tool.
- **Mengapa border 1px tanpa drop shadow pada kartu:** pada kepadatan ERP 1440px, garis tipis mempertahankan hirarki datar tanpa membuat seluruh layar terasa mengambang.
- **Mengapa ikon fungsional `lucide-react` ukuran seragam 16px:** dipakai hanya sebagai penanda navigasi dan status operasional bersama label teks eksplisit (`R-04`, `R-39`).
- **Mengapa badge status berupa label teks + batas + latar lembut:** menyampaikan status secara jelas bahkan bagi pengguna buta warna (bukan warna saja, `R-25`).
- **Mengapa light mode default:** operasi gudang dan tinjauan faktur berlangsung lama di layar terang; dark mode tetap tersedia penuh dan teruji kontrasnya melalui pengaturan tampilan (`R-21`, `R-34`).

## Daftar Halaman & Destinasi Nyata (`R-24`)

- `/login`: Halaman Login dengan tombol isi otomatis akun demo Manajer dan Admin.
- `/dashboard`: Dasbor Operasional (KPI nyata, antrean persetujuan terlama, stok menipis, feed agen global).
- `/orders`: Incoming Orders (filter pencarian, status, sumber, paginasi).
- `/approvals`: Antrean Persetujuan (`PENDING_APPROVAL` terlama lebih dulu).
- `/orders/{salesOrder}`: Detail & Persetujuan SO (HITL workbench + panel `Catatan Kerja Asisten AI`).
- `/simulator`: WA Chat Simulator 3 kolom (mitra, chat + tombol interaktif, log real-time).
- `/inventory`: Stok & Barang Masuk (tab Ringkasan Stok, Riwayat Mutasi, Pesanan Menunggu Stok FIFO + drawer Input Barang Masuk).
- `/products` & `/products/create` & `/products/{product}/edit`: Master Produk, tier harga volume, dan kata kunci AI.
- `/buyers` & `/buyers/{buyer}`: Mitra Pembeli & detail riwayat pesanan.
- `/audit-logs`: Catatan Aktivitas Sistem & AI (khusus Manajer) + ekspor CSV + drawer diff JSON.
- `/demo-settings`: Pengaturan Demo & Status Integrasi (khusus Manajer) + uji koneksi + reset data demo.
- `/settings/profile`, `/settings/security`, `/settings/appearance`: Akun Saya.
