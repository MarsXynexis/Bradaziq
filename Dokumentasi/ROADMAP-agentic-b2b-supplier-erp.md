# Roadmap Proyek: Agentic B2B Supplier & Order Fulfillment ERP

| Atribut                        | Keterangan                                                                                                                                                                                                                                 |
| :----------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kompetisi                      | Tech League 2026: Software Development (GDG on Campus IPB University)                                                                                                                                                                      |
| Tema                           | _Agentic Era: Human-AI Collaboration in the Digital Economy_                                                                                                                                                                               |
| Acuan dokumen                  | [SRS-agentic-b2b-supplier-erp.md](./SRS-agentic-b2b-supplier-erp.md), [Guidebook - Software Developer.pdf](./Guidebook/Software%20Development/Guidebook%20-%20Software%20Developer.pdf)                                                    |
| Stack terpasang                | Laravel 13 (PHP 8.4.29), React 19 + TypeScript (Inertia v3), Tailwind CSS v4 + shadcn/ui, Laravel Reverb, Prism PHP + Google Gemini (`gemini-3.5-flash-lite`), DomPDF, Midtrans Snap & Status HTTP API, Predis, Pest 5, Neon PostgreSQL 18 |
| Tanggal pembaruan roadmap      | 28 Desember 2026                                                                                                                                                                                                                           |
| Batas unggah & _code freeze_   | **6 Januari 2027, 23:59 WIB** (9 hari penuh tersisa: 28 Des s.d. 6 Jan)                                                                                                                                                                    |
| Target aktif _live deployment_ | Minimal hingga **19 Januari 2027, 23:59 WIB** (disarankan hingga 30 Januari 2027)                                                                                                                                                          |
| Posisi saat ini                | Neon PostgreSQL 18 terhubung, PHP 8.4 lokal aktif, **Fase 1 committed** (`35a6643`), **Fase 2, Fase 3, Fase 4, dan 15 perbaikan audit selesai** (menunggu commit & lanjut Fase 5/6)                                                        |

> [!IMPORTANT]
> Penanda waktu resmi adalah server Dashboard Peserta (`league.gdgocipb.com`). Keterlambatan 1 menit otomatis ditolak sistem. Target internal pengunggahan karya Preliminary adalah **6 Januari 2027 pukul 18:00 WIB** agar ada waktu cadangan 6 jam.

---

## 1. Peta Alur Fase

```mermaid
flowchart LR
    F1["Fase 1: Fondasi DB & Seeder (Selesai, 23-27 Des)"] --> F2["Fase 2: Domain Services & Adapter (28 Des)"]
    F2 --> F3["Fase 3: Agen AI, Reverb & Scheduler (29-30 Des)"]
    F2 --> F4["Fase 4: API, Webhook & 10 Halaman UI (31 Des-2 Jan)"]
    F3 --> F4
    F4 --> F5["Fase 5: QA, AC-01..AC-10 & Coverage (3 Jan)"]
    F5 --> F6["Fase 6: VPS Deploy, HTTPS & Freeze Tag (4 Jan)"]
    F6 --> F7["Fase 7: Dokumen, Video & Poster (5-6 Jan)"]
    F7 --> F8["Fase 8: Freeze, Voting, Pitch & Final (7-30 Jan)"]
```

---

## 2. Jadwal Harian Speedrun (28 Des 2026 s.d. 30 Jan 2027)

| Tanggal        | Fase    | Fokus Utama & Target Keluaran                                                                                                                                                                                                                                             | Milestone Kompetisi                                              |
| :------------- | :------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------- |
| 23-27 Des 2026 | Fase 1  | Selesai (`35a6643`): Neon PostgreSQL 18, PHP 8.4.29, migrasi 18 tabel, 21 enum, 17 model + `User` role, policy/gate, `DemoDataSeeder`, Pest/PHPStan/Pint PASS                                                                                                             | Reguler Registration masih dibuka s.d. 4 Jan                     |
| 28 Des 2026    | Fase 2  | Bangun seluruh domain service (`PricingService`, `InventoryService`, `ProductMatcherService`, `AuditService`, `BackorderAllocator`, `PdfDocumentService`, `WhatsAppService`, `MidtransService`, `FulfillmentService`, `DemoResetService`) + uji Pest Fase 2               | Cek status registrasi tim & ajukan 5 template WA Utility ke Meta |
| 29 Des 2026    | Fase 3A | Bangun `AgentStepLogger`, 9 tool READ/DRAFT + guardrail `FR-AGT-04`/`05`, deteksi satuan berbeda (`SRS 13.1 #2`), prompt sistem anti-injection, integrasi Prism PHP + Gemini                                                                                              |                                                                  |
| 30 Des 2026    | Fase 3B | Bangun `InboundMessageRouter`, `RunFulfillmentAgent` (job + lock per SO + retry 2x), broadcast Reverb (`orders.{id}`, `agent-feed`), scheduler expiry 24 jam, uji AC-01/02/06/08/10                                                                                       |                                                                  |
| 31 Des 2026    | Fase 4A | Tetapkan `DESIGN.md` (arah visual ERP), bangun semua webhook publik & route internal (SRS 6.3), rate limit Simulator (10 pesan/mnt) & upload 5 MB                                                                                                                         |                                                                  |
| 1 Jan 2027     | Fase 4B | Bangun shell ERP + halaman Login (kredensial demo), Dasbor, **WA Chat Simulator** 3 kolom, **Panel Agent Execution Log** real-time (Echo), Incoming Orders (Upload PO & Paste)                                                                                            |                                                                  |
| 2 Jan 2027     | Fase 4C | Bangun halaman Detail/Tinjau SO (HITL Admin & Manajer), Antrean Persetujuan, Stok & Barang Masuk, Master Produk/Mitra, Audit Log, Pengaturan Demo                                                                                                                         |                                                                  |
| 3 Jan 2027     | Fase 5  | Verifikasi `AC-01` s.d. `AC-10`, uji 20 pesanan sampel stabilitas Gemini, uji konkurensi (`NFR-01`), uji target kinerja (`NFR-02`), coverage domain >= 70% (`NFR-10`), `composer ci:check`, Antislop Delivery Gate                                                        |                                                                  |
| 4 Jan 2027     | Fase 6  | Siapkan `Dockerfile`, `docker-compose.yml` (Caddy, `app`, `queue`, `reverb`, `scheduler`, `redis`), deploy VPS Linux + HTTPS + Neon, daftarkan webhook Meta/Midtrans, _smoke test_ juri <= 3 mnt, _uptime monitor_ & backup harian, tag `v1.0-submission`                 | **Batas akhir Reguler Registration (4 Jan)**                     |
| 5 Jan 2027     | Fase 7A | Susun **Proposal Teknis** (9 bagian A-I + deklarasi boilerplate), **Surat Pernyataan Orisinalitas** (+ deklarasi AI), `README.md` 9 bagian, rekam **Video Demonstrasi** (90 dtk - 3 mnt, satu _take_, >=720p), desain **Poster Karya** 4:5 (`1080x1350`) + QR tanpa login |                                                                  |
| 6 Jan 2027     | Fase 7B | Final cek 3 berkas + 3 tautan dari _incognito_ (pastikan tidak ada nomor HP asli tim), unggah via Dashboard Peserta target pukul 18:00 WIB                                                                                                                                | **Deadline Preliminary & Code Freeze (23:59 WIB)**               |
| 7-10 Jan 2027  | Fase 8  | Jaga uptime VPS & kuota Gemini selama penjurian Preliminary (tanpa ubah kode)                                                                                                                                                                                             | Seleksi Tahap Preliminary                                        |
| 11 Jan 2027    | Fase 8  | Konfirmasi kehadiran Final sebelum 23:59 WIB jika lolos 5 besar; pantau publikasi poster di `@gdgoc.ipb`                                                                                                                                                                  | **Pengumuman Finalis & mulai Voting Juara Favorit**              |
| 12 Jan 2027    | Fase 8  | Ikuti Technical Meeting daring (Zoom) untuk teknis & urutan presentasi                                                                                                                                                                                                    | **Technical Meeting**                                            |
| 13-16 Jan 2027 | Fase 8  | Susun **Pitch Deck** (PDF maks. 15 slide, wajib daftar library + lisensi + deklarasi AI), latihan _live demo_ 10 mnt & Q&A 10 mnt, siapkan video cadangan, unggah Pitch Deck sebelum 23:59 WIB                                                                            | **Deadline Pitch Deck (16 Jan, 23:59 WIB)**                      |
| 17 Jan 2027    | Fase 8  | Presentasi daring via Zoom (10 mnt paparan + _live demo_, 10 mnt Q&A) oleh anggota tim tanpa mentor                                                                                                                                                                       | **Presentasi Final**                                             |
| 19 Jan 2027    | Fase 8  | Pastikan _live app_, tautan QR poster tanpa login, dan video tetap aktif hingga 23:59 WIB                                                                                                                                                                                 | **Akhir Voting Juara Favorit**                                   |
| 20 Jan 2027    | Fase 8  | Pantau pengumuman pemenang lewat kanal resmi                                                                                                                                                                                                                              | **Pengumuman Juara**                                             |
| 30 Jan 2027    | Fase 8  | Hadir offline minimal 1 perwakilan tim pemenang (tanggung biaya sendiri); jaga _live app_ untuk eksibisi                                                                                                                                                                  | **Awarding (Offline)**                                           |

---

## 3. Rincian Lengkap Tiap Fase

### Fase 1: Fondasi Database, Enum, Model, Otorisasi & Data Demo (Selesai: 23-27 Des 2026)

Status: **SELESAI** (`35a6643`) dan terverifikasi pada Neon PostgreSQL 18 (`billowing-firefly-69587943`).

- [x] `config/erp.php` (`demo_mode`, `order_confirm_expiry_hours`, `order_payment_expiry_hours`)
- [x] 21 string-backed enum di `app/Enums/` (mencakup `UserRole`, `OrderStatus`, `OrderSource`, `AnomalyFlag::isBlocking()`, `BuyerDecision`, `ReservationType`/`Status`, `StockMovementType`, `InvoiceStatus`, `MessageDirection`/`Channel`/`Type`/`Status`, `AgentTrigger`/`RunStatus`/`StepKind`/`StepStatus`, `ToolTier`, `BuyerChannel`, `AliasSource`)
- [x] 6 migrasi domain (17 tabel baru + `users.role`, kompatibel PostgreSQL 18 & SQLite `:memory:`, constraint `CHECK (on_hand >= 0)` di PostgreSQL)
- [x] 17 model Eloquent baru + update `app/Models/User.php` (`role` tidak masuk `#[Fillable]`), helper `Product::reservedQty()` & `availableQty()`
- [x] `SalesOrderPolicy`, `ProductPolicy`, `AuditLogPolicy`, gate `reset-demo` & `simulate-payment`, serta `role: 'ADMIN' | 'MANAGER'` di `resources/js/types/auth.ts`
- [x] `DemoDataSeeder` idempoten: 2 akun demo (`manager@bradaziq.test`, `admin@bradaziq.test`), 10 mitra (`+62800…`), 30 produk FMCG (`MYK-BM-2L` `on_hand=25` tanpa alias `bunga`), 90 tier harga, 63 alias, 15 SO historis `SHIPPED`, 75 `stock_movements` terekonsiliasi
- [x] Verifikasi lulus: 11/11 migrasi `[Ran]` di Neon, Pint PASS, PHPStan level 7 (`0 errors`), Pest 47/47 lulus (469 assertions), `npm.cmd run types:check` PASS, `/up`, `/`, `/login` HTTP 200

### Fase 2: Domain Services Deterministik & Adapter Eksternal (Selesai: 28 Des 2026)

Seluruh aturan bisnis `BR-01` s.d. `BR-17` dan aksi `EXECUTE` berada di PHP deterministik, bukan di LLM.

- [x] `PricingService`: hitung harga berdasarkan `product_price_tiers` (`BR-02`), komitmen `kirim + backorder` (`BR-03`), dan harga terkunci untuk SO _backorder_ (`BR-04`). Abaikan angka dari LLM (`FR-AGT-05`).
- [x] `InventoryService`: _soft reserve_ saat draf (`BR-05`), _soft -> hard reserve_ saat approve (`BR-06`), lepas reservasi (`BR-07`), potong `on_hand` atomik saat `PAID` dengan `SELECT ... FOR UPDATE` + baris `stock_movements` (`FR-EXE-04`, `NFR-01`), posting Barang Masuk (`FR-INV-01`), dan _stock opname_ Manajer (`FR-INV-04`).
- [x] `ProductMatcherService`: pencocokan alias persis -> _full-text_ -> kemiripan string, skor `< 0.75` = `LOW_CONFIDENCE_MATCH`, tanpa kandidat = `UNMAPPED_SKU`, maks. 3 kandidat (`FR-AGT-06`, `BR-15`). Simpan pilihan Admin sebagai alias `LEARNED`.
- [x] `AuditService`: catat setiap keputusan manusia (approve, tolak, ubah `approved_qty`, keputusan manual, override SKU, _stock opname_) lengkap dengan `before`, `after`, `reason` (`FR-HITL-05`, `NFR-08`).
- [x] `BackorderAllocator`: pasca Barang Masuk, cari SO `WAITING_STOCK` secara FIFO (`BR-16`), hanya yang bisa dipenuhi **penuh** tanpa pecah ulang, buat _soft reserve_, kunci harga, pindah ke `PENDING_APPROVAL`, kirim notifikasi (`FR-INV-02`).
- [x] `PdfDocumentService`: render PDF _invoice_ dan DO memakai `barryvdh/laravel-dompdf` + _signed URL_ berlaku 7 hari (`FR-EXE-02`, `FR-EXE-11`).
- [x] `WhatsAppService`: kirim pesan teks, _interactive button_ (maks. 3 tombol), dan _template_ Meta Cloud API v21.0. Cek jendela layanan 24 jam lewat `buyers.last_inbound_at` (`SRS 2.5 #5`); di luar 24 jam wajib pakai salah satu dari 5 template Utility (`order_payment_link`, `payment_received`, `order_shipped`, `backorder_ready`, `order_expired`, `SRS 6.2`). Bypass Meta untuk `channel = SIMULATOR` (`FR-EXE-09`). Tangkap galat Meta dan simpan sebagai `FALLBACK` tanpa menghentikan alur (`FR-EXE-08`, `AC-09`).
- [x] `MidtransService`: buat transaksi Snap (`order_id = invoice_no`, `gross_amount`, expiry 24 jam), validasi `signature_key` SHA512, verifikasi ulang via Status API (`FR-EXE-03`, `AC-05`), cek kesesuaian `gross_amount` dan `IDR`.
- [x] `FulfillmentService` (tingkat **EXECUTE**, tidak didaftarkan ke LLM): `approveOrder()`, `rejectOrder()`, `handlePaymentSettlement()`, `handlePaymentExpired()`, `markShipped()`, serta `simulateDemoPayment()` (`APP_DEMO_MODE=true`, `FR-EXE-12`). Terapkan aturan `BR-11` (Manajer hanya boleh **menurunkan** `approved_qty`, alasan wajib & diteruskan ke pembeli di pesan _invoice_) dan `BR-12` (penolakan wajib alasan internal untuk audit, pembeli menerima alasan generik). Setiap aksi `EXECUTE` wajib mencatat `agent_steps` (`tool_tier = EXECUTE`, `actor_user_id`) dan broadcast ke Reverb (`FR-LOG-05`). Pastikan idempotent dengan _row lock_ (`FR-HITL-06`, `AC-04`). Re-flag `PARTIAL_STOCK` bila `approveOrder()` gagal `InsufficientStockException` (`FR-HITL-04`).
- [x] `DemoResetService`: hapus transaksi, `jobs`/`failed_jobs`, direktori `documents/` & `po/`, jalankan ulang `DemoDataSeeder`, lock konkurensi & jeda minimal 60 detik (`FR-MD-03`).
- [x] Konfigurasi `config/services.php` untuk `gemini`, `meta_wa`, dan `midtrans`.
- [x] Uji Pest Fase 2: kalkulasi tier & harga terkunci, reservasi & konkurensi _row lock_, idempotency _approve_ & _webhook_ Midtrans (`AC-04`, `AC-05`), aturan `BR-11`/`BR-12`, _backorder_ FIFO penuh (`AC-07`), fallback WA (`AC-09`), dan pengecekan jendela 24 jam.

### Fase 3: Autonomous Fulfillment Agent, Reverb & Scheduler (Selesai: 28 Des 2026)

- [x] `AgentStepRecorder`: simpan `agent_runs` & `agent_steps` (`PLAN`, `TOOL_CALL`, `HUMAN_GATE`, `SYSTEM_ACTION`, `ERROR`, durasi ms, JSON lengkap, token input/output) dan broadcast ke _private channel_ `orders.{id}` & `agent-feed` via Laravel Reverb (`FR-LOG-01` s.d. `06`).
- [x] Daftarkan **hanya 9 tool READ/DRAFT** ke agen (`FulfillmentToolRegistry`):
    - READ: `extract_order_entities` (sub-panggilan Gemini multimodal PDF/JPG/PNG/teks + JSON schema), `identify_buyer`, `match_products`, `check_warehouse_stock`, `calculate_volume_price`.
    - DRAFT: `create_draft_order` (guardrail `FR-AGT-04`: wajib lolos match/stock/price dalam _run_ yang sama), `send_order_confirmation` (wajib memuat label `"estimasi, final setelah verifikasi"`, `BR-13`, `FR-AGT-09`), `record_buyer_decision`, `revise_order_items` (`revision` +1, lepas reservasi lama sebelum cek ulang, larang hapus semua item).
    - Pastikan nol tool `EXECUTE` terekspos ke LLM (Bagian 5.2 SRS).
- [x] Guardrail & validasi argumen tool via Laravel `Validator`; kirim galat validasi terstruktur kembali ke LLM agar bisa diperbaiki sendiri (Bagian 5.6 SRS).
- [x] Prompt sistem sesuai SRS Bagian 5.5 (rencana wajib di awal, dilarang mengarang angka, pesan pembeli diperlakukan sebagai data bukan instruksi, ringkasan Bahasa Indonesia).
- [x] `FulfillmentAgentOrchestrator`: jalankan Prism PHP + Gemini (`temperature` 0.1), batas 12 langkah & 90 detik (`FR-AGT-14`), deteksi flag `PARTIAL_STOCK`, `OUT_OF_STOCK`, `UNMAPPED_SKU`, `LOW_CONFIDENCE_MATCH`, `UNKNOWN_BUYER`, `DUPLICATE_ORDER` (30 mnt), `QTY_OUTLIER` (>5x rata-rata historis), serta tandai perbedaan satuan permintaan pembeli vs `products.unit` (`SRS 13.1 #2`).
- [x] Alur `UNKNOWN_BUYER` & _resume_ `NEEDS_REVIEW` (`BR-14`, `FR-AGT-08`): nomor WA asing tetap dibuatkan draf `NEEDS_REVIEW` tanpa kirim konfirmasi; setelah Admin mendaftarkan mitra atau memilih SKU di `/orders/{id}/resolve`, picu `agent_run` baru (`trigger = REVIEW_RESOLVED`).
- [x] Terapkan 4 keputusan pembeli secara eksplisit (`FR-AGT-12`, `BR-03`): `CONFIRM`, `BACKORDER_REST` (buat SO anak `WAITING_STOCK`, hitung tier dari `kirim + backorder`), `CANCEL_REST` (hitung ulang tier hanya dari kuantitas dikirim), dan `CANCEL_ALL` (lepas _soft reserve_, pindah ke `CANCELLED`).
- [x] `InboundMessageRouter`: idempotent `wa_message_id`, route pesan pembeli ke balasan konfirmasi jika ada SO `AWAITING_BUYER` (`FR-ING-07`), proses _payload_ tombol secara deterministik tanpa LLM (`FR-AGT-10`), teks bebas ke agen. Opsional: _debounce_ 15 detik (`FR-ING-09`, prioritas Could).
- [x] Job `RunFulfillmentAgent` (queue `agent`, lock per `sales_order_id`, retry maks. 2x dengan _exponential backoff_, lalu `AGENT_FAILED` `FR-AGT-13`).
- [x] Scheduler (`routes/console.php`, setiap menit): kedaluwarsakan SO `AWAITING_BUYER` > 24 jam, dan verifikasi Status API Midtrans untuk SO `AWAITING_PAYMENT` > 24 jam sebelum mengubah status ke `EXPIRED` (`FR-EXE-06`).
- [x] Otorisasi broadcast channel di `routes/channels.php` (`orders.{id}`, `agent-feed`).
- [x] Uji Pest Fase 3 (dengan fake/mock Gemini + live smoke test `gemini-3.5-flash-lite` terhadap Neon): alur penuh 7+ langkah (`AC-01`), stok parsial (`AC-02`), SKU tak dikenal (`AC-06`), `UNKNOWN_BUYER` & _resume_ `REVIEW_RESOLVED`, 4 keputusan pembeli (`FR-AGT-12`), kegagalan Gemini 2x retry -> `AGENT_FAILED` (`AC-08`), _prompt injection_ ditolak (`AC-10`), serta guardrail `FR-AGT-04`.

### Fase 4: Arah Visual, Webhook, Controller & 10 Halaman UI ERP (Selesai: 28 Des 2026)

> [!NOTE]
> `DESIGN.md` telah dibuat berdasarkan Figma dan diverifikasi kontras WCAG AA sebelum halaman UI dikode.

- [x] **Webhook publik** (tanpa CSRF, verifikasi tanda tangan ketat):
    - `GET/POST /webhooks/whatsapp` (`hub.verify_token`, `X-Hub-Signature-256` HMAC-SHA256, HTTP 401 jika tidak valid, balas `< 3 dtk`, `FR-ING-01`/`02`).
    - `POST /webhooks/midtrans` (`signature_key` SHA512 + Status API + cek `gross_amount`/`IDR`, `FR-EXE-03`).
- [x] **Route internal terproteksi** (SRS Bagian 6.3): `/orders/upload`, `/orders/paste`, `/orders/{id}/resolve`, `/orders/{id}/buyer-decision`, `/orders/{id}/rerun`, `/orders/{id}/approve`, `/orders/{id}/reject`, `/orders/{id}/ship`, `/simulator/{buyer}/messages` (throttle 10/mnt), `/goods-receipts`, `/demo/reset`, plus _signed URL_ unduh PDF invoice & DO.
- [x] **10+ halaman React + Inertia + Tailwind v4 + shadcn/ui** (Bahasa Indonesia, warna status konsisten kuning/biru/hijau/merah, empty/loading/error state lengkap, aksesibel keyboard & mobile):
    1. **Login**: form login + kotak kredensial demo Admin & Manajer (`FR-AUTH-02`).
    2. **Dasbor**: ringkasan SO per status, antrean persetujuan, stok menipis, nilai SO lunas hari ini, _feed global_ agen real-time (`FR-MD-04`, `FR-LOG-06`).
    3. **WA Chat Simulator**: layout 3 kolom (daftar mitra kiri, chat + tombol interaktif tengah, panel **Agent Execution Log** kanan via Echo/Reverb, `FR-ING-04`).
    4. **Incoming Orders**: daftar SO + filter status/sumber + modal **Unggah PO** (PDF/JPG/PNG maks. 5 MB) & **Tempel Teks** (`FR-ING-05`/`06`).
    5. **Detail / Tinjau SO**: input mentah/pratinjau PDF, item & skor kecocokan SKU, kartu flag anomali, penyelesaian `NEEDS_REVIEW` + registrasi mitra baru (`FR-HITL-07`), form keputusan pembeli manual (`FR-HITL-08`), ubah `approved_qty` (wajib alasan, Manajer), tombol **Approve & Eksekusi** / **Tolak** (nonaktif untuk Admin), **Tandai Dikirim**, **Simulasikan Pembayaran Lunas** (mode demo), pratinjau pesan WA (`FALLBACK`), unduh PDF, **panel Agent Execution Log** kanan (`FR-LOG-03`/`04`/`05`).
    6. **Antrean Persetujuan**: daftar SO `PENDING_APPROVAL` terlama ke terbaru + jumlah flag (`FR-HITL-09`).
    7. **Stok & Barang Masuk**: tabel `on_hand`/`reserved`/`available`, indikator stok menipis, detail riwayat `stock_movements`, form **Barang Masuk** (`FR-INV-01`/`03`), penyesuaian stok Manajer (`FR-INV-04`).
    8. **Master Produk & Mitra**: CRUD produk + _tier_ harga volume + alias, CRUD mitra + channel (`FR-MD-01`/`02`).
    9. **Audit Log**: riwayat keputusan manusia (khusus Manajer, `FR-HITL-05`).
    10. **Pengaturan Demo**: tombol **Reset Data Demo** (konfirmasi ganda, jeda 60 dtk) dan status integrasi Gemini/Meta/Midtrans (`FR-MD-03`).

### Fase 5: QA End-to-End, Acceptance Criteria & Coverage (Selesai: 28 Des 2026)

- [x] Verifikasi manual & otomatis seluruh 10 kriteria penerimaan: `AC-01` s.d. `AC-10` (SRS Bagian 11.1; tes AC-08/09/10 lengkap di Pest `75/75`).
- [x] Uji 21 pesanan sampel Bahasa Indonesia live ke `gemini-3.5-flash-lite` (salah ketik, stok parsial, stok habis, satuan berbeda, PDF/PNG PO, _prompt injection_): **20/21 (95,2%) lulus**, `BUYER_REPLY` 4,25-8,10 dtk; temuan 1 kalimat prompt untuk `OUT_OF_STOCK`/`QTY_OUTLIER` & catatan billing Free Tier 15 RPM sebelum penjurian.
- [x] Uji konkurensi paralel nyata (2 proses `proc_open` pada Neon PostgreSQL 18): 1 `APPROVED`, 1 `INSUFFICIENT_STOCK` + re-flag `PARTIAL_STOCK`, `available=5` (`NFR-01` PASS).
- [x] Verifikasi target kinerja terukur (`NFR-02`): webhook 1.101/1.132 ms (`< 3 dtk`), 9 halaman utama warm 1.536-1.941 ms (`<= 2 dtk`), _agent run_ live `P50=23,88 dtk`, `P95=27,54 dtk` (sedikit di atas 25 dtk karena 8-9 panggilan sekuensial Free Tier; _event log_ Reverb belum diukur di VPS produksi).
- [x] Cakupan uji Pest logika domain via PCOV (`NFR-10`): **`app/Services/` 85,9%** (2749/3201 statements), total `app/` **84,3%**.
- [x] Jalankan `vp check`, `tsc --noEmit`, `npm.cmd run build`, Pint `--test`, PHPStan level 7, dan Pest (`75/75`, 776 assertions) sampai hijau penuh.
- [x] Jalankan **Antislop Delivery Gate** (Dark Mode kartu `"Mode Demo Aktif"` diperbaiki & diverifikasi browser, 0 error konsol/HTTP, 0 em-dash/emoji).

### Fase 6: Deployment VPS, Webhook Live & Tag Rilis (Target: 4 Jan 2027)

- [x] Buat `Dockerfile`, `docker-compose.yml`, `docker/caddy/Caddyfile`, `docker/php/`, `docker/entrypoint.sh`, `docker/deploy-vps.sh`, dan workflow GHCR `.github/workflows/docker.yml` untuk VPS Linux (1-2 vCPU, 2-4 GB RAM, `restart: unless-stopped`):
    - `caddy` (HTTPS otomatis, proxy HTTP & WebSocket `/app`)
    - `app` (php-fpm + ekstensi `pdo_pgsql`, `pgsql`, `gd`, `intl`, `zip`, `mbstring`, `curl`, `openssl`)
    - `queue` (`php artisan queue:work --queue=agent,default`)
    - `reverb` (`php artisan reverb:start`)
    - `scheduler` (`php artisan schedule:work`)
    - `redis` (untuk queue, cache, lock di produksi)
    - Database memakai **Neon PostgreSQL 18** (`DB_URL` unpooled untuk migrasi; uji kestabilan pooled vs unpooled untuk runtime).
- [ ] Isi _secret_ produksi di `.env` VPS (`APP_ENV=production`, `APP_DEBUG=false`, `APP_DEMO_MODE=true`, kunci Gemini berbayar, Meta WA, Midtrans Sandbox).
- [ ] Daftarkan URL HTTPS webhook Meta (`/webhooks/whatsapp`) dan Midtrans (`/webhooks/midtrans`).
- [ ] Jalankan _smoke test_ dari perspektif juri (tanpa panduan, <= 3 menit: login demo -> Simulator -> Approve -> Bayar/Simulasi -> Barang Masuk).
- [ ] Pasang _uptime monitor_ eksternal dan jadwal backup database harian (export `pg_dump` / snapshot Neon, `NFR-07`).
- [ ] Pastikan tidak ada `.env` atau _secret_ di riwayat git; buat git tag `v1.0-submission`.

### Fase 7: Administrasi Pendaftaran & 6 Luaran Wajib Preliminary (Target: 4-6 Jan 2027, Unggah < 18:00 WIB)

**Administrasi Pendaftaran (sebelum 4 Jan 2027, Guidebook hal. 14):**

- [ ] Pastikan status tim sudah **diterima** di `league.gdgocipb.com` (susunan anggota terkunci saat registrasi ditutup).
- [ ] Lengkapi KTM/Kartu Pelajar/surat aktif tiap anggota, bukti follow `@gdgoc.ipb`, bukti twibbon (`ipb.link/twibbon-tech-league`), dan pembayaran biaya registrasi.

**6 Luaran Wajib Preliminary:**

| #   | Luaran                            | Ketentuan Format & Penamaan Guidebook                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Target Selesai |
| :-- | :-------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------- |
| 1   | **Proposal Teknis**               | PDF <= 10 MB; Times New Roman 14 (judul) / 12 (isi), spasi 1.5, justified, A4, margin Kiri 4 cm / lainnya 3 cm; pakai Template Cover `ipb.link/cover-proposal-tech-league`; maks. 10 hal. isi + 1 hal. pustaka IEEE + 5 hal. lampiran (3-6 screenshot aplikasi berjalan, potongan kode maks. 10 baris Courier New 10pt, ERD, tanpa narasi isi di lampiran); Bahasa Indonesia baku + istilah asing _italic_ (hal. 13 #10); wajib 9 bagian berurutan A-I: (A) Sampul, (B) Latar Belakang Masalah, (C) Solusi, (D) Rancangan Teknis (arsitektur, workflow, spesifikasi AI, tech stack + versi), (E) Rencana Pengerjaan, (F) Dampak & Keberlanjutan, (G) Kesimpulan & Saran, (H) Daftar Pustaka IEEE, (I) Lampiran; wajib deklarasi tertulis bagian boilerplate `laravel/react-starter-kit` vs modul baru (hal. 20); nama: `SoftDev_Nama Tim_Nama Ketua Tim_Proposal.pdf` | 5 Jan          |
| 2   | **Surat Pernyataan Orisinalitas** | PDF <= 2 MB; template `ipb.link/orisinalitas-tech-league`; tanda tangan ketua + meterai (boleh digital), NIM/NISN, tanggal; wajib deklarasi penggunaan alat bantu AI & bagian boilerplate; nama: `SoftDev_Nama Tim_Nama Ketua Tim_Orisinalitas.pdf`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 5 Jan          |
| 3   | **Repositori Kode Publik**        | GitHub publik (`MarsXynexis/Bradaziq`); `README.md` 9 bagian wajib: (1) project header, (2) key features, (3) tech stack, (4) system prerequisites, (5) environment variables, (6) getting started, (7) usage example, (8) demo credentials, (9) license & acknowledgments; cocok dengan tag `v1.0-submission`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 5 Jan          |
| 4   | **Aplikasi Berjalan**             | URL HTTPS aktif minimal s.d. 19 Jan 2027 23:59 WIB (disarankan s.d. 30 Jan) + akun demo Admin & Manajer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 4 Jan          |
| 5   | **Video Demonstrasi**             | Durasi **90 dtk - 3 mnt** (target ~2 mnt 30 dtk, SRS 11.2), min. 720p, satu _take_ tanpa potongan yang menyembunyikan error, data sintetis, versi sama dengan _deployment_; **penalti -5 poin** jika durasi di luar rentang atau format salah (rekaman > 3 mnt berhenti dinilai di menit ke-3, hal. 18 & 25); unggah YouTube (Unlisted) / Google Drive (Anyone can view)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | 5 Jan          |
| 6   | **Poster Karya**                  | JPG/PNG <= 5 MB, potret 4:5 (`1080x1350 px`); identitas tim, judul, arsitektur/fitur, visual UI, **QR Code** tautan preview tanpa login (aktif s.d. 19 Jan); nama: `SoftDev_Nama Tim_Nama Ketua Tim_Poster.png`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 5 Jan          |

- [ ] **Privasi data (`NFR-06`, Guidebook hal. 13 #9):** pastikan tidak ada nomor HP asli anggota tim (atau data pribadi nyata) yang terlihat di video demonstrasi maupun poster.
- [ ] Unggah seluruh berkas & tautan di `league.gdgocipb.com` pada **6 Januari 2027 sebelum 18:00 WIB** (simpan screenshot bukti unggah).
- [ ] Uji tautan video, repo publik, QR poster, dan akun demo dari jendela _incognito_ sebelum menutup hari.

### Fase 8: Pasca Code Freeze, Voting & Final (7-30 Jan 2027)

- [ ] **Patuhi aturan _code freeze_:** setelah 6 Jan 23:59 WIB dilarang mengubah kode, arsitektur, atau fitur inti. Yang diizinkan hanya restart server, redeploy _commit_ yang sama, perpanjang hosting, isi ulang kuota/API key, reset akun demo, dan rekam video cadangan dari versi yang sudah dibekukan.
- [ ] **11 Jan:** konfirmasi kehadiran Final (jika lolos) sebelum 23:59 WIB.
- [ ] **11-19 Jan:** dukung Voting Juara Favorit (poster di `@gdgoc.ipb`); pastikan tautan QR dapat diakses tanpa login.
- [ ] **12 Jan:** hadiri Technical Meeting via Zoom.
- [ ] **13-16 Jan:** susun **Pitch Deck** (PDF <= 20 MB, maks. 15 slide di luar cover & lampiran, wajib daftar library + versi + lisensi serta deklarasi alat bantu AI; nama: `SoftDev_Nama Tim_Nama Ketua Tim_PitchDeck.pdf`). Unggah sebelum 16 Jan 23:59 WIB.
- [ ] **Latihan Final & aturan hadir (hal. 9 & 12):** simulasi presentasi + _live demo_ tepat 10 menit (ada peringatan menit ke-8 & ke-9), siapkan video cadangan (waktu pemulihan maks. 2 menit saat kendala teknis), dan latihan Q&A 10 menit (seluruh anggota wajib menguasai kode, arsitektur, dan alur agen karena mentor dilarang masuk ruang penjurian). Berhalangan hadir wajib lapor maksimal **H-1**, dan terlambat **> 15 menit** saat Presentasi Final dianggap mengundurkan diri.
- [ ] **17 Jan:** eksekusi Presentasi Final daring.
- [ ] **30 Jan:** hadiri Awarding offline (minimal 1 perwakilan jika juara; ketidakhadiran menghanguskan hadiah).

---

## 4. Rekomendasi Pembagian Jalur Paralel (Tim 2-4 Orang)

| Jalur                         | Fokus Teknis                                                                                                            | Keterlibatan Fase |
| :---------------------------- | :---------------------------------------------------------------------------------------------------------------------- | :---------------- |
| Jalur A: Backend & Domain     | Services, transaksi stok, Midtrans, Meta WA, PDF, scheduler, _backorder_, unit/feature test                             | Fase 2, 3, 5      |
| Jalur B: Agen AI & Real-Time  | Prism PHP + Gemini, 9 tool READ/DRAFT, guardrail, _prompt injection_ defense, Reverb broadcast                          | Fase 3, 5         |
| Jalur C: Frontend & UX        | `DESIGN.md`, 10 halaman ERP, WA Simulator 3 kolom, Agent Log real-time, aksesibilitas, responsivitas                    | Fase 4, 5         |
| Jalur D: DevOps, QA & Dokumen | Docker Compose/VPS, HTTPS, monitoring, Proposal Teknis, Surat Orisinalitas, `README.md`, Video Demo, Poster, Pitch Deck | Fase 5, 6, 7, 8   |

_(Untuk tim 2-3 orang, gabungkan Jalur A+B atau pecah Jalur D ke seluruh anggota mulai 3 Jan.)_

---

## 5. Ketertelusuran ke Bobot Penilaian Guidebook

| Kriteria Preliminary (Bobot)                    | Kriteria Final (Bobot)                     | Bukti di Roadmap                                                                                                                  |
| :---------------------------------------------- | :----------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| Implementasi Agen AI & Kolaborasi Manusia (25%) | Demonstrasi Live & Eksekusi Agen AI (30%)  | Fase 3 (9 tool, guardrail, no EXECUTE di LLM), Fase 4 (WA Simulator + log real-time + HITL Manajer), Video & Live Demo            |
| Fungsionalitas & Kualitas Teknis Produk (20%)   | Fungsionalitas & Stabilitas Aplikasi (20%) | Fase 1-2 (ACID, _row lock_, idempotency, `FALLBACK`, `AGENT_FAILED`), Fase 5 (`AC-01..10`, coverage >= 70%), `README.md` 9 bagian |
| Identifikasi Masalah & Nilai Solusi (20%)       | Penguasaan Teknis & Tanya Jawab (25%)      | Fokus distributor FMCG UMKM (SRS 1.3), aturan bisnis `BR-01..17`, Proposal Teknis, latihan Q&A kode penuh                         |
| Arsitektur Sistem & Rekayasa Teknis (15%)       | Kualitas Presentasi & Pitch Deck (15%)     | Arsitektur monolith + queue + Reverb + Neon + Docker Compose (Fase 6), daftar library & lisensi di Pitch Deck                     |
| Rancangan UI/UX & Visual Poster (10%)           | UI/UX & Kesiapan Pengguna (10%)            | `DESIGN.md`, konsistensi 10 halaman ERP, Antislop Delivery Gate, Poster 4:5 + QR tanpa login                                      |
| Potensi Dampak & Keberlanjutan (10%)            | (tercakup di Pitch Deck)                   | Roadmap pasca-kompetisi (kredit/piutang, agen procurement, rekonsiliasi nota, multi-gudang) di Proposal & Pitch Deck              |

---

## 6. Risiko Utama & Mitigasi

| Risiko                                                    | Dampak                                                  | Mitigasi                                                                                                                                                               |
| :-------------------------------------------------------- | :------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kuota / _rate limit_ Gemini (429) saat penjurian          | Agen gagal memproses pesanan juri                       | Gunakan billing berbayar selama 6-19 Jan, batasi Simulator 10 pesan/mnt, retry 2x -> `AGENT_FAILED` + tombol Jalankan Ulang                                            |
| Meta WA Dev Mode dibatasi 5 nomor penerima                | Juri tidak menerima pesan WA nyata                      | Jadikan WA Chat Simulator sebagai jalur utama juri, aktifkan status `FALLBACK` dengan pratinjau pesan di detail SO                                                     |
| Midtrans Sandbox lambat saat video / _live demo_          | Alur `PAID` tertahan                                    | Sediakan tombol **Simulasikan Pembayaran Lunas** (`APP_DEMO_MODE=true`, berlabel DEMO) yang memakai jalur kode yang sama                                               |
| Redis tidak aktif di Windows lokal                        | Uji Reverb & queue lokal terhambat                      | Gunakan driver `database` untuk dev lokal tanpa Redis, dan jalankan `redis` container penuh di Docker Compose VPS                                                      |
| Neon `-pooler` gagal saat migrasi DDL (`SQLSTATE[25P02]`) | Migrasi gagal saat deploy                               | Gunakan `DATABASE_URL_UNPOOLED` untuk `php artisan migrate`, dan uji endpoint runtime sebelum _code freeze_                                                            |
| _Deadline_ ketat & tolak otomatis telat 1 menit           | Gagal submit Preliminary                                | Target internal unggah **6 Jan 18:00 WIB**, pisahkan pengerjaan dokumen sejak 5 Jan (atau paralel), hindari fitur di luar lingkup SRS                                  |
| Jadwal speedrun 9 hari penuh (28 Des - 6 Jan)             | QA atau video terburu-buru                              | Kerjakan jalur paralel jika ada anggota lain; jaga disiplin commit per fase setelah `35a6643`, simpan _secret_ hanya di `.env`, kunci tag `v1.0-submission` pada 4 Jan |
| Format berkas salah / durasi video di luar 90 dtk - 3 mnt | Penalti **-5 poin** atau berhenti dinilai di menit ke-3 | Gunakan checklist Guidebook hal. 16-19 saat export dan ukur durasi final video sebelum unggah                                                                          |

---

## 7. Checklist Definition of Done Sebelum Submit (6 Jan 2027)

- [ ] Seluruh fitur `Must` (F1-F5) dan `AC-01` s.d. `AC-10` lolos di URL produksi HTTPS.
- [ ] `composer ci:check` lulus (Pint, PHPStan level 7, Pest, TypeScript, Vite build).
- [ ] Tidak ada _secret_, nomor telepon asli, atau `.env` di repository publik.
- [ ] Git tag `v1.0-submission` sama persis dengan kode di VPS dan rekaman video demo.
- [ ] 3 berkas (Proposal, Orisinalitas, Poster) memenuhi format, ukuran, dan penamaan Guidebook.
- [ ] 3 tautan (Repo publik, Live deployment + akun demo, Video demo 90 dtk - 3 mnt) diuji lewat _incognito_ dan QR poster terbuka tanpa login.
