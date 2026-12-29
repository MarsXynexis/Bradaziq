# NusaSupply: Agentic B2B Supplier & Order Fulfillment ERP

Sistem ERP pemenuhan pesanan B2B berbasis _agentic AI_ untuk distributor FMCG, dikembangkan untuk **Tech League 2026: Software Development** (GDGoC IPB University) dengan tema _Agentic Era: Human-AI Collaboration in the Digital Economy_.

NusaSupply menerima pesanan mentah dari WhatsApp (teks, tombol interaktif, dan simulator bawaan), unggahan PO (PDF/JPG/PNG), atau tempelan teks bebas, lalu menugaskan agen AI (**Google Gemini** melalui **Prism PHP**) untuk mengekstrak item, mencocokkan SKU, memeriksa stok gudang, menghitung harga bertingkat volume, dan menyusun draf Sales Order dengan _soft reservation_. Seluruh aksi berisiko tinggi (_EXECUTE_: persetujuan pesanan, _hard reservation_, penerbitan invoice PDF, tautan pembayaran, pemotongan stok fisik, dan pengiriman) dijalankan secara deterministik oleh kode PHP setelah melewati persetujuan **Manajer** (_Human-in-the-Loop_).

```text
Pembeli (WA / Simulator / PO PDF / Teks)
   -> InboundMessageRouter / SalesOrderController
   -> RunFulfillmentAgent (Queue Job + Lock per SO)
   -> FulfillmentAgentOrchestrator (Gemini + 9 Tool READ/DRAFT)
   -> Guardrail & Soft Reserve (PostgreSQL + Reverb Real-Time Log)
   -> Human-in-the-Loop: Admin (NEEDS_REVIEW) & Manajer (APPROVE/REJECT)
   -> FulfillmentService (EXECUTE: Invoice PDF, Midtrans Snap, Deduct Stock ACID, DO PDF)
   -> BackorderAllocator (FIFO setelah Barang Masuk)
```

---

## Key Features

- **F1: Multi-Channel Order Ingestion**: Terima pesanan melalui webhook Meta WhatsApp Cloud API v21.0 (verifikasi HMAC-SHA256), **WA Chat Simulator** 3 kolom bawaan (tanpa nomor telepon asli), unggah file PO (PDF/JPG/PNG maks. 5 MB), dan tempel teks PO.
- **F2: Autonomous Fulfillment Agent dengan Guardrail Ketat**: Agen AI hanya memiliki akses ke **9 tool READ/DRAFT** (`extract_order_entities`, `identify_buyer`, `match_products`, `check_warehouse_stock`, `calculate_volume_price`, `create_draft_order`, `send_order_confirmation`, `record_buyer_decision`, `revise_order_items`). Nol tool `EXECUTE` terekspos ke LLM. Harga dan stok selalu dihitung ulang secara deterministik di backend.
- **F3: Human-in-the-Loop (HITL) & RBAC**: Pemisahan peran **Admin** (resolusi `NEEDS_REVIEW`, pemetaan SKU yang disimpan sebagai alias `LEARNED`, input Barang Masuk, keputusan pembeli manual) dan **Manajer** (persetujuan pesanan, penyesuaian turun `approved_qty` dengan alasan wajib, penolakan dengan alasan internal, _stock opname_, Audit Log, Reset Data Demo). Registrasi publik dinonaktifkan.
- **F4: Inventory ACID, Pricing Tier & Backorder FIFO**: Reservasi bertingkat (_soft reserve_ -> _hard reserve_ -> potong fisik atomik dengan `SELECT ... FOR UPDATE`), pembagian harga volume (`kirim + backorder`), penguncian harga _backorder_, dan alokasi FIFO penuh otomatis saat Barang Masuk dicatat.
- **F5: Real-Time Observability, Dokumen & Pembayaran**: Panel **Agent Execution Log** real-time via Laravel Reverb, invoice dan Delivery Order PDF dengan _signed URL_ 7 hari, integrasi **Midtrans Snap & Status HTTP API** (verifikasi SHA512, pengecekan `gross_amount` dan mata uang `IDR`, serta simulasi pembayaran berlabel `[DEMO]`), fallback pesan WhatsApp (`FALLBACK`), dan penjadwal kedaluwarsa otomatis 24 jam.

---

## Tech Stack

| Layer                | Teknologi                                                     | Versi Terpasang                           |
| :------------------- | :------------------------------------------------------------ | :---------------------------------------- |
| Backend Framework    | Laravel                                                       | `v13.49.0` (PHP `>= 8.4`)                 |
| Bridge Full-Stack    | Inertia.js Laravel / React                                    | `v3.8.0` / `^3.0.0`                       |
| Autentikasi          | Laravel Fortify (registrasi publik dimatikan)                 | `v1.45.0`                                 |
| Frontend UI          | React, TypeScript, Tailwind CSS, Lucide React                 | `^19.2.0`, `^5.7.2`, `^4.0.0`, `^0.475.0` |
| Database             | PostgreSQL (Neon PostgreSQL 18 di cloud)                      | PostgreSQL 18                             |
| Real-Time WebSocket  | Laravel Reverb, Laravel Echo                                  | `v1.15.0`, `^2.6.4`                       |
| AI Orchestration     | Prism PHP + Google Gemini API                                 | `v0.103.0` (`gemini-3.5-flash-lite`)      |
| PDF Generation       | `barryvdh/laravel-dompdf`                                     | `v3.1.2`                                  |
| Payment Gateway      | Midtrans Snap & Status HTTP API (langsung via Laravel `Http`) | v2 Sandbox/Production                     |
| Messaging            | Meta WhatsApp Cloud API (langsung via Laravel `Http`)         | v21.0                                     |
| Queue / Cache Client | Predis (opsional Redis) / driver `database` lokal             | `v3.8.2`                                  |
| Route Typing         | Laravel Wayfinder                                             | `v0.1.23`                                 |
| Testing & QA         | Pest, Larastan (PHPStan Level 7), Laravel Pint, Vite+         | `v5.5.0`, `v3.16.0`, `v1.33.0`            |

---

## System Prerequisites

- **PHP** `>= 8.4.1` dengan ekstensi: `pdo_pgsql`, `pgsql`, `pdo_sqlite` (untuk test), `sqlite3`, `mbstring`, `openssl`, `curl`, `gd`, `intl`, `zip`, `fileinfo`
- **Composer** `>= 2.7`
- **Node.js** `>= 22` dan **npm** `>= 10`
- **PostgreSQL** `>= 16` (atau akun Neon PostgreSQL)
- **Redis** `>= 7` (opsional di lokal; dapat memakai driver `database`)
- **API Key Google Gemini** untuk menjalankan agen AI secara langsung (tanpa API key, seluruh test Pest tetap dapat berjalan karena HTTP Gemini di-_mock_)

Catatan Windows: pastikan ekstensi PHP aktif dan `curl.cainfo` / `openssl.cafile` menunjuk ke `ca-bundle.crt` agar request HTTPS ke Gemini, Meta, dan Midtrans tidak terkena galat SSL.

---

## Environment Variables

Salin `.env.example` menjadi `.env`, lalu sesuaikan nilainya. Jangan pernah mengunggah file `.env` ke repositori.

| Variabel                                                                               | Default / Contoh              | Keterangan                                                  |
| :------------------------------------------------------------------------------------- | :---------------------------- | :---------------------------------------------------------- |
| `APP_NAME`                                                                             | `"Agentic B2B Supplier ERP"`  | Nama aplikasi                                               |
| `APP_ENV`                                                                              | `local`                       | Lingkungan (`local`, `production`, `testing`)               |
| `APP_KEY`                                                                              | _(generate)_                  | Diisi otomatis oleh `php artisan key:generate`              |
| `APP_DEBUG`                                                                            | `true`                        | Set `false` di produksi                                     |
| `APP_URL`                                                                              | `http://127.0.0.1:8000`       | URL dasar aplikasi                                          |
| `APP_TIMEZONE`                                                                         | `Asia/Jakarta`                | Zona waktu bisnis WIB untuk kode SO dan laporan harian      |
| `APP_DEMO_MODE`                                                                        | `true`                        | Mengaktifkan tombol simulasi bayar `[DEMO]` dan reset data  |
| `ORDER_CONFIRM_EXPIRY_HOURS`                                                           | `24`                          | Batas waktu konfirmasi pembeli sebelum `EXPIRED`            |
| `ORDER_PAYMENT_EXPIRY_HOURS`                                                           | `24`                          | Batas waktu pembayaran invoice sebelum `EXPIRED`            |
| `DB_CONNECTION`                                                                        | `pgsql`                       | Driver database (`pgsql`)                                   |
| `DB_URL`                                                                               | _(opsional Neon URI)_         | Koneksi PostgreSQL tunggal (gunakan unpooled untuk migrasi) |
| `DB_HOST` / `DB_PORT` / `DB_DATABASE` / `DB_USERNAME` / `DB_PASSWORD`                  | `127.0.0.1` / `5432` / `erp`  | Dipakai jika tidak menggunakan `DB_URL`                     |
| `BROADCAST_CONNECTION`                                                                 | `reverb`                      | Driver siaran real-time (`reverb` atau `log`)               |
| `CACHE_STORE`                                                                          | `redis`                       | Driver cache dan lock (`redis` atau `database`)             |
| `QUEUE_CONNECTION`                                                                     | `redis`                       | Driver antrean (`redis` atau `database`)                    |
| `SESSION_DRIVER`                                                                       | `redis`                       | Driver sesi (`redis` atau `database`)                       |
| `REDIS_CLIENT`                                                                         | `predis`                      | Klien Redis murni PHP                                       |
| `REVERB_APP_ID` / `REVERB_APP_KEY` / `REVERB_APP_SECRET`                               | `100101` / _(string)_         | Kredensial server WebSocket Reverb                          |
| `REVERB_HOST` / `REVERB_PORT` / `REVERB_SCHEME`                                        | `127.0.0.1` / `8080` / `http` | Endpoint server Reverb                                      |
| `VITE_REVERB_APP_KEY` / `VITE_REVERB_HOST` / `VITE_REVERB_PORT` / `VITE_REVERB_SCHEME` | _(ikut `REVERB_*`)_           | Konfigurasi Laravel Echo di sisi browser                    |
| `GEMINI_API_KEY`                                                                       | _(rahasia)_                   | API key Google Gemini                                       |
| `GEMINI_MODEL`                                                                         | `gemini-3.5-flash-lite`       | Model Gemini bawaan agen                                    |
| `META_WA_TOKEN` / `META_WA_PHONE_NUMBER_ID`                                            | _(opsional)_                  | Token dan ID nomor Meta WhatsApp Cloud API                  |
| `META_WA_VERIFY_TOKEN` / `META_WA_APP_SECRET`                                          | _(opsional)_                  | Token verifikasi dan secret HMAC webhook WhatsApp           |
| `MIDTRANS_SERVER_KEY` / `MIDTRANS_CLIENT_KEY`                                          | _(opsional)_                  | Kunci Midtrans Sandbox/Production                           |
| `MIDTRANS_IS_PRODUCTION`                                                               | `false`                       | `false` untuk Sandbox, `true` untuk produksi                |

---

## Getting Started

1. **Clone repositori dan pasang dependensi**

```bash
git clone https://github.com/MarsXynexis/Bradaziq.git
cd Bradaziq
composer install
npm install
```

2. **Siapkan environment dan generate kunci aplikasi**

```bash
cp .env.example .env
php artisan key:generate
```

Isi `DB_URL` (atau `DB_*`) ke PostgreSQL Anda dan isi `GEMINI_API_KEY`. Jika Redis tidak berjalan secara lokal, ubah `CACHE_STORE=database`, `QUEUE_CONNECTION=database`, dan `SESSION_DRIVER=database` pada `.env`.

3. **Jalankan migrasi dan data demo**

Jika memakai Neon PostgreSQL, jalankan migrasi menggunakan koneksi **unpooled** (tanpa `-pooler` pada hostname) agar DDL tidak gagal:

```bash
php artisan migrate --force
php artisan db:seed --class=DemoDataSeeder --force
```

4. **Build aset frontend**

```bash
npm run build
```

5. **Jalankan server aplikasi, queue worker, dan Reverb (3 terminal terpisah)**

Linux/macOS:

```bash
# Terminal 1
php artisan serve --no-reload --port=8000

# Terminal 2
php artisan queue:work --queue=agent,default

# Terminal 3 (opsional untuk live WebSocket Agent Execution Log)
php artisan reverb:start
```

Windows PowerShell (bila PHP 8.4 terpasang via winget dan bukan PHP bawaan PATH):

```powershell
$php84Dir = "C:\Users\Rahmat\AppData\Local\Microsoft\WinGet\Packages\PHP.PHP.8.4_Microsoft.Winget.Source_8wekyb3d8bbwe"
$env:PATH = "$php84Dir;$env:PATH"

php artisan serve --no-reload --port=8000
php artisan queue:work --queue=agent,default
php artisan reverb:start
```

6. **Menjalankan pemeriksaan kualitas & pengujian**

```bash
composer ci:check
```

Perintah tersebut menjalankan `npm run check`, `npm run types:check`, `pint --parallel --test`, `phpstan analyse --memory-limit=512M` (Level 7), dan seluruh suite Pest.

### Production Deployment (Docker + VPS)

Arsitektur produksi dikemas untuk VPS Linux Ubuntu 24.04 (minimal 1 vCPU, 2 GB RAM, 25 GB NVMe + Neon PostgreSQL 18). Image Docker dibuild otomatis lewat GitHub Actions (`.github/workflows/docker.yml`) ke `ghcr.io/marsxynexis/bradaziq:latest` sehingga VPS tidak perlu menjalankan build Node/Composer.

1. Arahkan domain atau subdomain gratis (mis. `nusasupply.duckdns.org` di DuckDNS) ke IPv4 publik VPS.
2. Di terminal SSH VPS (Ubuntu 24.04), jalankan skrip bootstrap idempoten (otomatis membuat swap 2 GB, memasang Docker, membuka port UFW 22/80/443, dan meng-clone repositori ke `/opt/nusasupply`):

```bash
curl -fsSL https://raw.githubusercontent.com/MarsXynexis/Bradaziq/main/docker/deploy-vps.sh | bash
```

3. Salin `.env.example` menjadi `/opt/nusasupply/.env`, lalu isi `APP_ENV=production`, `APP_DEBUG=false`, `APP_DOMAIN=bradaziq.retech.my.id`, `APP_URL=https://bradaziq.retech.my.id`, `REVERB_ALLOWED_ORIGINS=bradaziq.retech.my.id`, `DB_URL` Neon, `GEMINI_API_KEY`, dan kredensial `REVERB_*` (Caddy otomatis menerbitkan SSL Let's Encrypt dan mem-proxy `/app` & `/apps` ke Reverb).
4. Generate `APP_KEY` langsung di `.env` host (karena `docker-compose.yml` memakai `env_file`, bukan bind-mount), tarik image, jalankan layanan, lalu migrasi dan seed:

```bash
cd /opt/nusasupply
sed -i "s|^APP_KEY=.*|APP_KEY=base64:$(openssl rand -base64 32)|" .env
docker compose pull && docker compose up -d
docker compose exec app php artisan migrate --force
docker compose exec app php artisan db:seed --class=DemoDataSeeder --force
```

Backup database harian di luar snapshot Neon dapat dijadwalkan via cron menggunakan `pg_dump "$DB_URL" | gzip > /opt/backups/erp-$(date +%F).sql.gz`.

---

## Usage Example

Alur uji singkat (~3 menit) untuk mengevaluasi kolaborasi agen AI dan manusia:

1. Buka `http://127.0.0.1:8000/login` dan masuk dengan akun **Manajer** (lihat bagian Demo Credentials).
2. Buka menu **WA Simulator** (`/simulator`), pilih **Toko Sumber Rejeki**, lalu kirim pesan:
   `Pesan 50 dus Indomie goreng, 40 karton minyak 2L, 20 sak beras 5kg`
3. Pantau **Panel Agent Execution Log** di sisi kanan saat agen menjalankan `extract_order_entities`, `identify_buyer`, `match_products`, `check_warehouse_stock`, `calculate_volume_price`, `create_draft_order`, dan `send_order_confirmation`. Produk `MYK-BM-2L` memiliki stok 25 sehingga otomatis terdeteksi `PARTIAL_STOCK`.
4. Tekan tombol interaktif **Kirim + Backorder** pada simulator. Sistem membuat SO anak berstatus `WAITING_STOCK` dengan harga terkunci (`price_locked = true`) dan memindahkan SO induk ke `PENDING_APPROVAL`.
5. Buka **Antrean Persetujuan** (`/approvals`), masuk ke detail SO, lalu tekan **Approve & Eksekusi** (bisa juga menurunkan `approved_qty` dengan alasan wajib). Sistem mengubah _soft reserve_ menjadi _hard reserve_ dan menerbitkan Invoice PDF.
6. Tekan **Simulasikan Pembayaran Lunas (DEMO)**. Sistem memotong stok fisik secara atomik, mencatat `stock_movements`, dan menerbitkan Delivery Order PDF.
7. Buka **Stok & Barang Masuk** (`/inventory`), catat Barang Masuk untuk `MYK-BM-2L` sejumlah `20`. `BackorderAllocator` otomatis mengalokasikan stok ke SO anak `WAITING_STOCK` secara FIFO.

---

## Demo Credentials

Seluruh data mitra dan transaksi pada `DemoDataSeeder` bersifat sintetis (nomor telepon dummy `+62800...`).

| Peran       | Email                   | Password   | Hak Akses Utama                                                                                                                                                                                |
| :---------- | :---------------------- | :--------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Manajer** | `manager@bradaziq.test` | `password` | Akses penuh: approve/reject SO, ubah `approved_qty`, _stock opname_, simulasi bayar `[DEMO]`, Audit Log & ekspor CSV, Reset Data Demo                                                          |
| **Admin**   | `admin@bradaziq.test`   | `password` | Operasional harian: simulator, unggah/tempel PO, resolusi `NEEDS_REVIEW`, input Barang Masuk, master produk/mitra. Tidak bisa approve/reject, _stock opname_, lihat Audit Log, atau reset demo |

---

## License, Boilerplate Declaration & Acknowledgments

- **Lisensi**: Proyek ini dirilis di bawah lisensi **MIT**.
- **Deklarasi Boilerplate**: Fondasi proyek dimulai dari template resmi `laravel/react-starter-kit` (autentikasi Fortify dasar, struktur Vite + Inertia v3 + Tailwind v4, komponen dasar shadcn/ui di `resources/js/components/ui/`, dan halaman profil/pengaturan akun). Seluruh logika bisnis ERP B2B, skema 17 tabel domain & 21 enum, 10 service deterministik, orkestrasi agen AI (`FulfillmentAgentOrchestrator`, `FulfillmentToolRegistry`, `OrderEntityExtractor`), `InboundMessageRouter`, `OrderExpiryService`, webhook Meta WhatsApp & Midtrans, template PDF invoice/DO, `DemoDataSeeder`, shell UI NusaSupply beserta 12 halaman ERP dan panel log real-time, serta suite pengujian Pest (`DomainFoundationTest`, `DomainServicesTest`, `FulfillmentAgentTest`, `ErpHttpFlowTest`) dibangun khusus untuk kompetisi ini.
- **Apresiasi**: Tech League 2026 oleh GDG on Campus IPB University, ekosistem Laravel, Prism PHP, Google Gemini, Neon, Meta WhatsApp Cloud API, dan Midtrans.
