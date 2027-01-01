<?php

namespace App\Services\Agent;

use App\Enums\ReservationStatus;
use App\Models\Product;
use App\Services\ProductMatcherService;

class AvailabilityInquiryService
{
    /** @var array<int, string> */
    private const array FILLER_WORDS = [
        'apakah', 'apa', 'ada', 'adakah', 'stok', 'stock', 'tersedia', 'ready',
        'masih', 'masi', 'mau', 'ingin', 'tanya', 'nanya', 'cek', 'info', 'dong',
        'ya', 'yah', 'yaa', 'nih', 'sih', 'kah', 'gak', 'ga', 'gk', 'nggak', 'enggak',
        'tidak', 'tdk', 'belum', 'blm', 'pak', 'bapak', 'bu', 'ibu', 'min', 'admin',
        'bos', 'bosku', 'kak', 'kakak', 'mas', 'mba', 'mbak', 'bang', 'gan', 'bro',
        'sis', 'om', 'di', 'gudang', 'sekarang', 'skrg', 'hari', 'ini', 'saat',
        'punya', 'jual', 'jualan', 'bisa', 'mohon', 'tolong', 'kalo', 'kalau',
        'produk', 'barang', 'item', 'untuk', 'yang', 'yg', 'dulu', 'saya', 'kami',
        'kira', 'ketersediaan', 'tersediakah', 'kosong', 'habis', 'halo',
        'hallo', 'hai', 'hi', 'helo', 'hello', 'permisi', 'punten', 'selamat',
        'pagi', 'siang', 'sore', 'malam', 'assalamualaikum', 'lagi', 'banget',
    ];

    /** @var array<int, string> */
    private const array BULK_UNIT_WORDS = [
        'dus', 'karton', 'ctn', 'krt', 'sak', 'karung', 'krg', 'pack', 'pak',
        'box', 'krat', 'jerigen', 'jrg', 'btl', 'botol', 'kaleng', 'klg',
        'renteng', 'rtg', 'lusin', 'lsn', 'bks', 'bungkus', 'bal', 'slop', 'tray', 'unit',
    ];

    public function __construct(
        private ProductMatcherService $matcher,
    ) {}

    public function isAvailabilityQuestion(string $raw, string $normalized): bool
    {
        if ($normalized === '') {
            return false;
        }

        // Ignore explicit price/hours/catalog questions so they stay in general QUESTION handling.
        if (preg_match('/\b(harga|pricelist|price\s*list|katalog|jam\s*buka|jam\s*operasional|alamat|rekening|no\s*rek|ongkir|cara\s*pesan|cara\s*order|minimal\s*order|promo|diskon)\b/u', $normalized) === 1) {
            return false;
        }

        // Ignore explicit order commands unless phrased as a question ending with '?'.
        $isQuestionMark = str_ends_with(trim($raw), '?');
        if (! $isQuestionMark && preg_match('/\b(pesan|pesen|order|beli|minta|kirim|ambil|po|repeat|reorder|tambah)\b/u', $normalized) === 1) {
            return false;
        }

        // Strong availability keywords.
        if (preg_match('/\b(tersedia|tersediakah|ketersediaan|ready|stok|stock|adakah|masih\s+ada|masi\s+ada|punya\s+stok|cek\s+stok|info\s+stok|stoknya)\b/u', $normalized) === 1) {
            return true;
        }

        // Patterns like "indomie ada?", "gula ada gak?", "beras ada tidak?", "ada indomie?".
        if (preg_match('/\bada\s+(gak|ga|gk|nggak|enggak|tidak|tdk|kah)\b/u', $normalized) === 1) {
            return true;
        }

        if ($isQuestionMark && preg_match('/\bada\b/u', $normalized) === 1) {
            return true;
        }

        if (preg_match('/^(apakah|apa)\s+.*\b(ada|tersedia|ready|kosong|habis)\b/u', $normalized) === 1) {
            return true;
        }

        return false;
    }

    public function buildReply(string $rawText): string
    {
        $parsed = $this->parseQuery($rawText);
        $query = $parsed['query'];
        $requestedQty = $parsed['qty'];
        $requestedUnit = $parsed['unit'];

        if ($query === '') {
            return $this->buildGeneralCatalogReply();
        }

        $match = $this->matcher->match($query, $requestedUnit);
        $candidates = $match['candidates'];

        if ($candidates === []) {
            return "Maaf, kami belum menemukan produk \"{$query}\" di katalog kami. Silakan sebutkan nama atau kode produk lain yang ingin Anda cek.";
        }

        $best = $candidates[0];
        $secondScore = $candidates[1]['score'] ?? 0.0;
        $isConfidentSingle = $best['score'] >= ProductMatcherService::CONFIDENCE_THRESHOLD
            || count($candidates) === 1
            || ($best['score'] >= 0.55 && ($best['score'] - $secondScore) >= 0.15);

        if ($isConfidentSingle) {
            $product = Product::query()
                ->withSum(
                    ['activeReservations as active_reserved_qty' => fn ($q) => $q->where('status', ReservationStatus::ACTIVE)],
                    'qty',
                )
                ->find($best['product_id']);
            if (! $product instanceof Product) {
                return "Maaf, data produk \"{$query}\" tidak ditemukan saat ini.";
            }

            return $this->formatSingleProductReply($product, $requestedQty, $best['score'] < ProductMatcherService::CONFIDENCE_THRESHOLD);
        }

        $productIds = array_column($candidates, 'product_id');
        $products = Product::query()
            ->withSum(
                ['activeReservations as active_reserved_qty' => fn ($q) => $q->where('status', ReservationStatus::ACTIVE)],
                'qty',
            )
            ->whereIn('id', $productIds)
            ->get()
            ->keyBy('id');

        $lines = ["Berikut ketersediaan produk terkait \"{$query}\":"];
        foreach ($candidates as $candidate) {
            $product = $products->get($candidate['product_id']);
            if (! $product instanceof Product) {
                continue;
            }
            $available = $product->availableQty();
            $status = $available > 0
                ? "Tersedia ({$available} {$product->unit})"
                : 'Habis sementara';
            $lines[] = "- {$product->name}: {$status}";
        }

        $lines[] = '';
        $lines[] = 'Jika ingin memesan, balas dengan nama produk dan jumlahnya.';

        return implode("\n", $lines);
    }

    /**
     * @return array{query: string, qty: int|null, unit: string|null}
     */
    private function parseQuery(string $rawText): array
    {
        $lower = mb_strtolower(trim($rawText));
        $unitRegex = implode('|', self::BULK_UNIT_WORDS);
        $qty = null;
        $unit = null;

        if (preg_match('/\b(\d+)\s*('.$unitRegex.')\b/u', $lower, $matches) === 1) {
            $qty = max(1, (int) $matches[1]);
            $unit = $matches[2];
            $lower = str_replace($matches[0], ' ', $lower);
        }

        $cleaned = preg_replace('/[^\p{L}\p{N}\s]+/u', ' ', $lower) ?? $lower;
        $tokens = preg_split('/\s+/u', trim($cleaned)) ?: [];

        $kept = [];
        foreach ($tokens as $token) {
            if ($token === '' || in_array($token, self::FILLER_WORDS, true)) {
                continue;
            }
            $kept[] = $token;
        }

        return [
            'query' => implode(' ', $kept),
            'qty' => $qty,
            'unit' => $unit,
        ];
    }

    private function formatSingleProductReply(Product $product, ?int $requestedQty, bool $isSuggestedMatch): string
    {
        $available = $product->availableQty();
        $prefix = $isSuggestedMatch ? "Mungkin yang Anda maksud *{$product->name}*:\n" : '';

        if ($available <= 0) {
            return $prefix
                ."Maaf, *{$product->name}* saat ini sedang *habis* (stok tersedia: 0 {$product->unit}).\n"
                .'Anda tetap dapat mengirim pesanan agar dicatat ke antrean tunggu stok.';
        }

        if ($requestedQty !== null) {
            if ($available >= $requestedQty) {
                return $prefix
                    ."Ya, *{$product->name}* *tersedia* untuk {$requestedQty} {$product->unit} (stok tersedia saat ini: {$available} {$product->unit}).\n"
                    ."Untuk memesan, balas: Pesan {$requestedQty} {$product->unit} {$product->name}";
            }

            return $prefix
                ."Stok *{$product->name}* saat ini tersedia *{$available} {$product->unit}* (kurang dari permintaan {$requestedQty} {$product->unit}).\n"
                ."Anda tetap dapat memesan {$available} {$product->unit} terlebih dahulu atau {$requestedQty} {$product->unit} dengan sisa menunggu stok.";
        }

        return $prefix
            ."Ya, *{$product->name}* *tersedia* (stok tersedia: {$available} {$product->unit}).\n"
            ."Untuk memesan, balas: Pesan [jumlah] {$product->unit} {$product->name}";
    }

    private function buildGeneralCatalogReply(): string
    {
        $products = Product::query()
            ->withSum(
                ['activeReservations as active_reserved_qty' => fn ($q) => $q->where('status', ReservationStatus::ACTIVE)],
                'qty',
            )
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(5)
            ->get();

        if ($products->isEmpty()) {
            return 'Silakan sebutkan nama produk yang ingin Anda cek ketersediaannya.';
        }

        $lines = ['Berikut sebagian ketersediaan stok kami saat ini:'];
        foreach ($products as $product) {
            $available = $product->availableQty();
            $status = $available > 0 ? "Tersedia ({$available} {$product->unit})" : 'Habis sementara';
            $lines[] = "- {$product->name}: {$status}";
        }
        $lines[] = '';
        $lines[] = 'Sebutkan nama produk tertentu untuk cek stok detail, atau kirim daftar pesanan Anda.';

        return implode("\n", $lines);
    }
}
