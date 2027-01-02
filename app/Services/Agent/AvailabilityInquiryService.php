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
        'dan', 'sama', 'sm', 'serta', 'juga', 'atau', 'plus', 'terus', 'trus',
        'aja', 'saja', 'semua', 'semuanya', 'daftar', 'list', 'barangnya', 'produknya',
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

        if (($isQuestionMark || str_contains($raw, '?')) && preg_match('/\bada\b/u', $normalized) === 1) {
            return true;
        }

        if (preg_match('/^(apakah|apa)\s+.*\b(ada|tersedia|ready|kosong|habis)\b/u', $normalized) === 1) {
            return true;
        }

        return false;
    }

    /**
     * @return array<int, array{query: string, qty: int|null, unit: string|null}>
     */
    public function parseItems(string $rawText): array
    {
        $splitPattern = '/(?:\r?\n|[,;?\/&+]+|\b(?:dan|sama|serta|atau|plus|juga|terus|trus)\b)/iu';
        $rawSegments = preg_split($splitPattern, $rawText) ?: [];

        $items = [];
        foreach ($rawSegments as $segment) {
            $segment = preg_replace('/^\s*(?:[-*•]+|\d+[.)])\s*/u', '', $segment) ?? $segment;
            $parsed = $this->parseQuery($segment);
            if ($parsed['query'] !== '') {
                $items[] = $parsed;
            }
        }

        if (count($items) === 1) {
            $expanded = $this->splitByCatalogFallback($items[0]['query']);
            if ($expanded !== null) {
                return $expanded;
            }
        }

        return $items;
    }

    public function buildReply(string $rawText): string
    {
        $items = $this->parseItems($rawText);

        if ($items === []) {
            return $this->buildGeneralCatalogReply();
        }

        if (count($items) === 1) {
            return $this->buildSingleItemReply($items[0]);
        }

        return $this->buildMultiItemReply($items);
    }

    /**
     * @param  array{query: string, qty: int|null, unit: string|null}  $item
     */
    private function buildSingleItemReply(array $item): string
    {
        $query = $item['query'];
        $requestedQty = $item['qty'];
        $requestedUnit = $item['unit'];

        $match = $this->matcher->match($query, $requestedUnit);
        $candidates = $match['candidates'];

        if ($candidates === []) {
            return "Maaf, kami belum menemukan produk \"{$query}\" di katalog kami. Silakan sebutkan nama atau kode produk lain yang ingin Anda cek.";
        }

        $best = $candidates[0];
        if ($this->isConfidentSingle($candidates)) {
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
     * @param  array<int, array{query: string, qty: int|null, unit: string|null}>  $items
     */
    private function buildMultiItemReply(array $items): string
    {
        $matchedItems = [];
        $allProductIds = [];

        foreach ($items as $item) {
            $match = $this->matcher->match($item['query'], $item['unit']);
            $candidates = $match['candidates'];

            foreach ($candidates as $candidate) {
                $allProductIds[$candidate['product_id']] = $candidate['product_id'];
            }

            $matchedItems[] = [
                'query' => $item['query'],
                'qty' => $item['qty'],
                'candidates' => $candidates,
            ];
        }

        $products = $allProductIds === []
            ? collect()
            : Product::query()
                ->withSum(
                    ['activeReservations as active_reserved_qty' => fn ($q) => $q->where('status', ReservationStatus::ACTIVE)],
                    'qty',
                )
                ->whereIn('id', array_values($allProductIds))
                ->get()
                ->keyBy('id');

        $lines = ['Berikut informasi ketersediaan stok yang Anda tanyakan:'];
        $seenConfident = [];

        foreach ($matchedItems as $entry) {
            $query = $entry['query'];
            $requestedQty = $entry['qty'];
            $candidates = $entry['candidates'];

            if ($candidates === []) {
                $lines[] = "- \"{$query}\": Belum ditemukan di katalog kami";

                continue;
            }

            if ($this->isConfidentSingle($candidates)) {
                $best = $candidates[0];
                $dedupKey = $best['product_id'].':'.($requestedQty === null ? 'none' : (string) $requestedQty);
                if (isset($seenConfident[$dedupKey])) {
                    continue;
                }
                $seenConfident[$dedupKey] = true;

                $product = $products->get($best['product_id']);
                if (! $product instanceof Product) {
                    $lines[] = "- \"{$query}\": Belum ditemukan di katalog kami";

                    continue;
                }

                $available = $product->availableQty();
                if ($available <= 0) {
                    $lines[] = "- *{$product->name}*: Habis sementara (tersedia 0 {$product->unit})";
                } elseif ($requestedQty !== null) {
                    if ($available >= $requestedQty) {
                        $lines[] = "- *{$product->name}*: Tersedia untuk {$requestedQty} {$product->unit} (stok saat ini: {$available} {$product->unit})";
                    } else {
                        $lines[] = "- *{$product->name}*: Tersedia sebagian, {$available} {$product->unit} (kurang dari permintaan {$requestedQty} {$product->unit})";
                    }
                } else {
                    $lines[] = "- *{$product->name}*: Tersedia ({$available} {$product->unit})";
                }

                continue;
            }

            $lines[] = "- \"{$query}\":";
            foreach ($candidates as $candidate) {
                $product = $products->get($candidate['product_id']);
                if (! $product instanceof Product) {
                    continue;
                }
                $available = $product->availableQty();
                $status = $available > 0
                    ? "Tersedia ({$available} {$product->unit})"
                    : 'Habis sementara';
                $lines[] = "  - {$product->name}: {$status}";
            }
        }

        $lines[] = '';
        $lines[] = 'Untuk memesan, balas dengan nama produk dan jumlah yang diinginkan.';

        return implode("\n", $lines);
    }

    /**
     * @param  array<int, array{product_id: int, sku: string, name: string, unit: string, score: float}>  $candidates
     */
    private function isConfidentSingle(array $candidates): bool
    {
        $best = $candidates[0];
        $secondScore = $candidates[1]['score'] ?? 0.0;

        return $best['score'] >= ProductMatcherService::CONFIDENCE_THRESHOLD
            || count($candidates) === 1
            || ($best['score'] >= 0.55 && ($best['score'] - $secondScore) >= 0.15);
    }

    /**
     * Greedy span scan for messages listing multiple products without delimiters.
     *
     * @return array<int, array{query: string, qty: int|null, unit: string|null}>|null
     */
    private function splitByCatalogFallback(string $query): ?array
    {
        $tokens = preg_split('/\s+/u', trim($query)) ?: [];
        if (count($tokens) < 3) {
            return null;
        }

        $wholeMatch = $this->matcher->match($query);
        if ($wholeMatch['best'] !== null && $wholeMatch['best']['score'] >= ProductMatcherService::CONFIDENCE_THRESHOLD) {
            return null;
        }

        $found = [];
        $distinctProductIds = [];
        $totalTokens = count($tokens);
        $i = 0;

        while ($i < $totalTokens) {
            $maxLen = min(4, $totalTokens - $i);
            $bestSpan = null;

            for ($len = $maxLen; $len >= 1; $len--) {
                $span = implode(' ', array_slice($tokens, $i, $len));
                $match = $this->matcher->match($span);
                $best = $match['best'];

                if ($best !== null && $best['score'] >= ProductMatcherService::CONFIDENCE_THRESHOLD) {
                    if ($bestSpan === null || $best['score'] > $bestSpan['score']) {
                        $bestSpan = [
                            'len' => $len,
                            'query' => $span,
                            'product_id' => $best['product_id'],
                            'score' => $best['score'],
                        ];
                    }
                }
            }

            if ($bestSpan !== null) {
                $found[] = [
                    'query' => $bestSpan['query'],
                    'qty' => null,
                    'unit' => null,
                ];
                $distinctProductIds[$bestSpan['product_id']] = true;
                $i += $bestSpan['len'];
            } else {
                $i++;
            }
        }

        return count($distinctProductIds) >= 2 ? $found : null;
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
            ->get();

        if ($products->isEmpty()) {
            return 'Silakan sebutkan nama produk yang ingin Anda cek ketersediaannya.';
        }

        $lines = ['Berikut ketersediaan stok produk kami saat ini:'];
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
