<?php

namespace App\Services\Agent;

use App\Enums\AgentStepKind;
use App\Enums\AgentStepStatus;
use App\Enums\AgentTrigger;
use App\Enums\AnomalyFlag;
use App\Enums\BuyerDecision;
use App\Enums\BuyerDecisionSource;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Enums\ToolTier;
use App\Exceptions\AgentLimitExceededException;
use App\Models\Buyer;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;
use App\Services\AgentStepRecorder;
use App\Services\InventoryService;
use App\Services\OrderDecisionService;
use App\Services\PricingService;
use App\Services\ProductMatcherService;
use App\Services\WhatsAppService;
use Closure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Prism\Prism\Facades\Tool as PrismTool;
use Prism\Prism\Schema\ArraySchema;
use Prism\Prism\Schema\NumberSchema;
use Prism\Prism\Schema\ObjectSchema;
use Prism\Prism\Schema\StringSchema;
use Prism\Prism\Tool;
use Throwable;

class FulfillmentToolRegistry
{
    /** @var array<int, string> */
    public const array ALLOWED_TOOL_NAMES = [
        'extract_order_entities',
        'identify_buyer',
        'match_products',
        'check_warehouse_stock',
        'calculate_volume_price',
        'create_draft_order',
        'send_order_confirmation',
        'record_buyer_decision',
        'revise_order_items',
    ];

    public function __construct(
        private OrderEntityExtractor $extractor,
        private ProductMatcherService $matcher,
        private InventoryService $inventory,
        private PricingService $pricing,
        private WhatsAppService $whatsapp,
        private OrderDecisionService $decisions,
        private AgentStepRecorder $steps,
    ) {}

    /**
     * Only READ and DRAFT tools are exposed to the LLM; EXECUTE tools stay exclusively in FulfillmentService.
     *
     * @return array<int, Tool>
     */
    public function buildTools(AgentRunContext $context): array
    {
        return [
            $this->extractOrderEntitiesTool($context),
            $this->identifyBuyerTool($context),
            $this->matchProductsTool($context),
            $this->checkWarehouseStockTool($context),
            $this->calculateVolumePriceTool($context),
            $this->createDraftOrderTool($context),
            $this->sendOrderConfirmationTool($context),
            $this->recordBuyerDecisionTool($context),
            $this->reviseOrderItemsTool($context),
        ];
    }

    private function extractOrderEntitiesTool(AgentRunContext $ctx): Tool
    {
        return PrismTool::as('extract_order_entities')
            ->for('Ekstrak nama pembeli, daftar item (raw_name, qty, unit), dan catatan dari teks/PDF/gambar PO pesanan.')
            ->withStringParameter('source_ref', 'ID sales order sumber input mentah (opsional)', required: false)
            ->withoutErrorHandling()
            ->using(fn (mixed $source_ref = null): string => $this->runTool(
                $ctx,
                'extract_order_entities',
                ToolTier::READ,
                ['source_ref' => $source_ref],
                function () use ($ctx): array {
                    $result = $this->extractor->extract($ctx->order);
                    $ctx->extraInputTokens += $result['usage']['input_tokens'];
                    $ctx->extraOutputTokens += $result['usage']['output_tokens'];

                    if (
                        $ctx->trigger === AgentTrigger::NEW_ORDER
                        && $ctx->order->raw_file_path === null
                        && in_array($ctx->order->source, [OrderSource::WA_WEBHOOK, OrderSource::SIMULATOR], true)
                        && count($result['items']) === 0
                    ) {
                        $ctx->noOrderItemsFound = true;
                    } else {
                        $ctx->noOrderItemsFound = false;
                    }

                    return [
                        'ok' => true,
                        'summary' => count($result['items']).' item berhasil diekstrak.',
                        'data' => [
                            'buyer_hint' => $result['buyer_hint'],
                            'items' => $result['items'],
                            'notes' => $result['notes'],
                        ],
                    ];
                },
            ));
    }

    private function identifyBuyerTool(AgentRunContext $ctx): Tool
    {
        return PrismTool::as('identify_buyer')
            ->for('Cocokkan pembeli berdasarkan nomor telepon (E.164) atau petunjuk nama toko/pemilik.')
            ->withStringParameter('phone', 'Nomor WhatsApp pembeli jika ada', required: false)
            ->withStringParameter('name_hint', 'Nama toko atau pemilik pembeli jika ada', required: false)
            ->withoutErrorHandling()
            ->using(fn (mixed $phone = null, mixed $name_hint = null): string => $this->runTool(
                $ctx,
                'identify_buyer',
                ToolTier::READ,
                ['phone' => $phone, 'name_hint' => $name_hint],
                function () use ($ctx, $phone, $name_hint): array {
                    if ($ctx->order->buyer_id !== null) {
                        $ctx->order->loadMissing('buyer');
                        if ($ctx->order->buyer instanceof Buyer) {
                            return [
                                'ok' => true,
                                'summary' => "Pembeli terhubung: {$ctx->order->buyer->store_name}.",
                                'data' => [
                                    'buyer_id' => $ctx->order->buyer->id,
                                    'name' => $ctx->order->buyer->store_name,
                                    'phone' => $ctx->order->buyer->phone,
                                    'match_type' => 'ORDER_LINKED',
                                ],
                            ];
                        }
                    }

                    $phoneStr = is_string($phone) ? trim($phone) : '';
                    if ($phoneStr !== '') {
                        $normalized = OrderDecisionService::normalizePhone($phoneStr);
                        $buyer = Buyer::query()->where('phone', $normalized)->first();
                        if ($buyer instanceof Buyer) {
                            return [
                                'ok' => true,
                                'summary' => "Pembeli ditemukan via nomor telepon: {$buyer->store_name}.",
                                'data' => [
                                    'buyer_id' => $buyer->id,
                                    'name' => $buyer->store_name,
                                    'phone' => $buyer->phone,
                                    'match_type' => 'EXACT_PHONE',
                                ],
                            ];
                        }
                    }

                    $hint = is_string($name_hint) ? trim($name_hint) : '';
                    if ($hint !== '') {
                        $needle = mb_strtolower($hint);
                        $buyers = Buyer::query()->get();
                        foreach ($buyers as $candidate) {
                            $store = mb_strtolower($candidate->store_name);
                            $owner = mb_strtolower($candidate->owner_name);
                            if (str_contains($store, $needle) || str_contains($needle, $store) || str_contains($owner, $needle)) {
                                return [
                                    'ok' => true,
                                    'summary' => "Pembeli ditemukan via nama toko: {$candidate->store_name}.",
                                    'data' => [
                                        'buyer_id' => $candidate->id,
                                        'name' => $candidate->store_name,
                                        'phone' => $candidate->phone,
                                        'match_type' => 'STORE_NAME',
                                    ],
                                ];
                            }
                        }
                    }

                    return [
                        'ok' => true,
                        'summary' => 'Pembeli belum terdaftar.',
                        'data' => [
                            'buyer_id' => null,
                            'name' => null,
                            'match_type' => 'UNKNOWN',
                            'flag' => AnomalyFlag::UNKNOWN_BUYER->value,
                        ],
                    ];
                },
            ));
    }

    private function matchProductsTool(AgentRunContext $ctx): Tool
    {
        return PrismTool::as('match_products')
            ->for('Petakan daftar nama produk mentah dari pembeli ke katalog SKU internal beserta skor kecocokan dan hingga 3 kandidat.')
            ->withParameter(new ArraySchema(
                'items',
                'Daftar item pesanan yang akan dipetakan ke SKU',
                new ObjectSchema(
                    'match_item',
                    'Item mentah untuk dicocokkan',
                    [
                        new StringSchema('raw_name', 'Nama produk persis dari pesan pembeli'),
                        new StringSchema('unit', 'Satuan produk jika disebutkan', nullable: true),
                    ],
                    ['raw_name'],
                ),
            ))
            ->withoutErrorHandling()
            ->using(fn (mixed $items = null): string => $this->runTool(
                $ctx,
                'match_products',
                ToolTier::READ,
                ['items' => $items],
                function () use ($ctx, $items): array {
                    $validator = Validator::make(
                        ['items' => $items],
                        [
                            'items' => ['required', 'array', 'min:1'],
                            'items.*.raw_name' => ['required', 'string', 'max:255'],
                            'items.*.unit' => ['nullable', 'string', 'max:50'],
                        ],
                    );

                    if ($validator->fails()) {
                        return $this->validationError($validator->errors()->toArray());
                    }

                    /** @var array<int, array{raw_name: string, unit?: string|null}> $validItems */
                    $validItems = $validator->validated()['items'];
                    $results = [];
                    $matchedCount = 0;

                    foreach ($validItems as $entry) {
                        $match = $this->matcher->match($entry['raw_name'], $entry['unit'] ?? null);
                        $key = AgentRunContext::normalizeKey($entry['raw_name']);
                        $flagValue = $match['flag']?->value;

                        $formatted = [
                            'raw_name' => $match['raw_name'],
                            'candidates' => $match['candidates'],
                            'best' => $match['best'],
                            'flag' => $flagValue,
                            'unit_mismatch' => $match['unit_mismatch'],
                        ];

                        $ctx->matchedByRawName[$key] = $formatted;
                        if ($match['best'] !== null && $flagValue === null) {
                            $matchedCount++;
                        }

                        $results[] = $formatted;
                    }

                    $ctx->productsMatched = true;

                    return [
                        'ok' => true,
                        'summary' => "{$matchedCount}/".count($results).' item terpetakan dengan yakin.',
                        'data' => $results,
                    ];
                },
            ));
    }

    private function checkWarehouseStockTool(AgentRunContext $ctx): Tool
    {
        return PrismTool::as('check_warehouse_stock')
            ->for('Periksa stok fisik, reservasi aktif, dan stok tersedia untuk produk yang sudah terpetakan.')
            ->withParameter(new ArraySchema(
                'items',
                'Daftar produk dan kuantitas yang ingin diperiksa stoknya',
                new ObjectSchema(
                    'stock_item',
                    'Satu baris item pengecekan stok',
                    [
                        new NumberSchema('product_id', 'ID produk internal'),
                        new NumberSchema('qty', 'Kuantitas yang diminta'),
                    ],
                    ['product_id', 'qty'],
                ),
            ))
            ->withoutErrorHandling()
            ->using(fn (mixed $items = null): string => $this->runTool(
                $ctx,
                'check_warehouse_stock',
                ToolTier::READ,
                ['items' => $items],
                function () use ($ctx, $items): array {
                    $validator = Validator::make(
                        ['items' => $items],
                        [
                            'items' => ['required', 'array', 'min:1'],
                            'items.*.product_id' => ['required', 'integer', 'exists:products,id'],
                            'items.*.qty' => ['required', 'integer', 'min:1'],
                        ],
                    );

                    if ($validator->fails()) {
                        return $this->validationError($validator->errors()->toArray());
                    }

                    /** @var array<int, array{product_id: int|string, qty: int|string}> $validItems */
                    $validItems = $validator->validated()['items'];
                    $normalized = array_map(
                        fn (array $row): array => [
                            'product_id' => (int) $row['product_id'],
                            'qty' => (int) $row['qty'],
                        ],
                        $validItems,
                    );

                    $availability = $this->inventory->checkAvailability($normalized, $ctx->order->id);
                    $partialCount = 0;
                    $outCount = 0;

                    foreach ($availability as &$row) {
                        $flag = null;
                        if ($row['fulfillable_qty'] === 0) {
                            $flag = AnomalyFlag::OUT_OF_STOCK->value;
                            $outCount++;
                        } elseif ($row['shortfall_qty'] > 0) {
                            $flag = AnomalyFlag::PARTIAL_STOCK->value;
                            $partialCount++;
                        }

                        $row['flag'] = $flag;
                        $ctx->stockByProductId[$row['product_id']] = $row;
                    }
                    unset($row);

                    $summary = $outCount > 0 || $partialCount > 0
                        ? count($availability)." SKU dicek ({$partialCount} parsial, {$outCount} habis)."
                        : count($availability).' SKU dicek, semua stok cukup.';

                    return [
                        'ok' => true,
                        'summary' => $summary,
                        'data' => $availability,
                    ];
                },
            ));
    }

    private function calculateVolumePriceTool(AgentRunContext $ctx): Tool
    {
        return PrismTool::as('calculate_volume_price')
            ->for('Hitung harga satuan bertingkat volume, subtotal, dan total estimasi secara deterministik dari basis data.')
            ->withParameter(new ArraySchema(
                'items',
                'Daftar produk dan kuantitas untuk perhitungan harga',
                new ObjectSchema(
                    'price_item',
                    'Satu baris item perhitungan harga',
                    [
                        new NumberSchema('product_id', 'ID produk internal'),
                        new NumberSchema('qty', 'Kuantitas komitmen pesanan'),
                    ],
                    ['product_id', 'qty'],
                ),
            ))
            ->withoutErrorHandling()
            ->using(fn (mixed $items = null): string => $this->runTool(
                $ctx,
                'calculate_volume_price',
                ToolTier::READ,
                ['items' => $items],
                function () use ($ctx, $items): array {
                    $validator = Validator::make(
                        ['items' => $items],
                        [
                            'items' => ['required', 'array', 'min:1'],
                            'items.*.product_id' => ['required', 'integer', 'exists:products,id'],
                            'items.*.qty' => ['required', 'integer', 'min:1'],
                        ],
                    );

                    if ($validator->fails()) {
                        return $this->validationError($validator->errors()->toArray());
                    }

                    $ctx->order->loadMissing('items');
                    /** @var array<int, int> $dbLockedPrices */
                    $dbLockedPrices = [];
                    foreach ($ctx->order->items as $existingItem) {
                        if ($existingItem->product_id !== null && $existingItem->price_locked && $existingItem->unit_price > 0) {
                            $dbLockedPrices[$existingItem->product_id] = $existingItem->unit_price;
                        }
                    }

                    /** @var array<int, array{product_id: int|string, qty: int|string}> $validItems */
                    $validItems = $validator->validated()['items'];
                    $lines = [];
                    foreach ($validItems as $row) {
                        $productId = (int) $row['product_id'];
                        $committedQty = (int) $row['qty'];
                        $stockInfo = $ctx->stockByProductId[$productId] ?? null;
                        $billableQty = is_array($stockInfo) && isset($stockInfo['fulfillable_qty'])
                            ? (int) $stockInfo['fulfillable_qty']
                            : $committedQty;

                        // Never accept LLM-supplied prices; only database-locked prices apply (FR-AGT-05, AC-10).
                        $lines[] = [
                            'product_id' => $productId,
                            'billable_qty' => $billableQty,
                            'committed_qty' => $committedQty,
                            'locked_unit_price' => $dbLockedPrices[$productId] ?? null,
                        ];
                    }

                    $pricing = $this->pricing->calculateOrderItems($lines);
                    foreach ($pricing['items'] as $pricedItem) {
                        $ctx->pricingByProductId[$pricedItem['product_id']] = $pricedItem;
                    }

                    $formattedTotal = number_format($pricing['total'], 0, ',', '.');

                    return [
                        'ok' => true,
                        'summary' => "Total estimasi Rp{$formattedTotal} (harga volume dihitung backend).",
                        'data' => $pricing,
                    ];
                },
            ));
    }

    private function createDraftOrderTool(AgentRunContext $ctx): Tool
    {
        return PrismTool::as('create_draft_order')
            ->for('Simpan draf sales order beserta soft reservation stok. Wajib dipanggil setelah match_products, check_warehouse_stock, dan calculate_volume_price berhasil.')
            ->withNumberParameter('buyer_id', 'ID pembeli teridentifikasi jika ada', required: false)
            ->withParameter(new ArraySchema(
                'items',
                'Daftar item pesanan yang akan disimpan ke draf',
                new ObjectSchema(
                    'draft_item',
                    'Satu baris item draf pesanan',
                    [
                        new StringSchema('raw_name', 'Nama produk mentah dari pesan pembeli'),
                        new NumberSchema('product_id', 'ID produk terpetakan jika yakin', nullable: true),
                        new NumberSchema('requested_qty', 'Kuantitas yang diminta pembeli'),
                        new StringSchema('raw_unit', 'Satuan yang ditulis pembeli jika ada', nullable: true),
                    ],
                    ['raw_name', 'requested_qty'],
                ),
            ))
            ->withParameter(new ArraySchema(
                'flags',
                'Daftar flag anomali yang terdeteksi (opsional)',
                new StringSchema('flag', 'Kode flag anomali'),
            ), required: false)
            ->withStringParameter('summary', 'Ringkasan singkat draf pesanan untuk Manajer', required: false)
            ->withoutErrorHandling()
            ->using(fn (
                mixed $items = null,
                mixed $buyer_id = null,
                mixed $flags = null,
                mixed $summary = null,
            ): string => $this->runTool(
                $ctx,
                'create_draft_order',
                ToolTier::DRAFT,
                [
                    'buyer_id' => $buyer_id,
                    'items' => $items,
                    'flags' => $flags,
                    'summary' => $summary,
                ],
                function () use ($ctx, $items, $buyer_id, $flags, $summary): array {
                    $validator = Validator::make(
                        [
                            'buyer_id' => $buyer_id,
                            'items' => $items,
                            'flags' => $flags,
                            'summary' => $summary,
                        ],
                        [
                            'buyer_id' => ['nullable', 'integer', 'exists:buyers,id'],
                            'items' => ['required', 'array', 'min:1'],
                            'items.*.raw_name' => ['required', 'string', 'max:255'],
                            'items.*.product_id' => ['nullable', 'integer', 'exists:products,id'],
                            'items.*.requested_qty' => ['required', 'integer', 'min:1'],
                            'items.*.raw_unit' => ['nullable', 'string', 'max:50'],
                            'flags' => ['nullable', 'array'],
                            'flags.*' => ['string'],
                            'summary' => ['nullable', 'string', 'max:2000'],
                        ],
                    );

                    if ($validator->fails()) {
                        return $this->validationError($validator->errors()->toArray());
                    }

                    $validated = $validator->validated();
                    /** @var array<int, array{raw_name: string, product_id?: int|string|null, requested_qty: int|string, raw_unit?: string|null}> $rawItems */
                    $rawItems = $validated['items'];

                    if (! $ctx->productsMatched && ! $ctx->hasResolvedItemsFromReview()) {
                        return [
                            'ok' => false,
                            'error' => 'GUARDRAIL_VIOLATION',
                            'summary' => 'Pemeriksaan menolak pembuatan draf: pencocokan produk belum dijalankan.',
                            'data' => [
                                'error' => 'GUARDRAIL_VIOLATION',
                                'message' => 'Jalankan match_products terlebih dahulu sebelum membuat draf pesanan.',
                            ],
                        ];
                    }

                    $mappedProductIdsToCheck = [];
                    foreach ($rawItems as $idx => $entry) {
                        $pid = $this->resolveCandidateProductId($ctx, $idx, $entry);
                        if ($pid !== null) {
                            $mappedProductIdsToCheck[] = $pid;
                        }
                    }

                    foreach (array_unique($mappedProductIdsToCheck) as $pid) {
                        if (! isset($ctx->stockByProductId[$pid]) || ! isset($ctx->pricingByProductId[$pid])) {
                            return [
                                'ok' => false,
                                'error' => 'GUARDRAIL_VIOLATION',
                                'summary' => "Pemeriksaan menolak pembuatan draf: produk #{$pid} belum dicek stok/harga.",
                                'data' => [
                                    'error' => 'GUARDRAIL_VIOLATION',
                                    'message' => "Pastikan check_warehouse_stock dan calculate_volume_price sudah berhasil dipanggil untuk product_id {$pid} sebelum create_draft_order.",
                                ],
                            ];
                        }
                    }

                    $detectedFlags = [];
                    if (is_array($validated['flags'] ?? null)) {
                        foreach ($validated['flags'] as $f) {
                            if (is_string($f) && AnomalyFlag::tryFrom($f) !== null) {
                                $detectedFlags[] = $f;
                            }
                        }
                    }

                    $resolvedBuyerId = $ctx->order->buyer_id ?? (isset($validated['buyer_id']) ? (int) $validated['buyer_id'] : null);
                    if ($resolvedBuyerId === null) {
                        $detectedFlags[] = AnomalyFlag::UNKNOWN_BUYER->value;
                    }

                    $existingLockedPrices = [];
                    $ctx->order->loadMissing('items');
                    foreach ($ctx->order->items as $existingItem) {
                        if ($existingItem->product_id !== null && $existingItem->price_locked && $existingItem->unit_price > 0) {
                            $existingLockedPrices[$existingItem->product_id] = $existingItem->unit_price;
                        }
                    }

                    $resolvedRows = [];
                    $uniqueProductIds = [];

                    foreach ($rawItems as $idx => $entry) {
                        $rawName = trim($entry['raw_name']);
                        $requestedQty = (int) $entry['requested_qty'];
                        $rawUnit = isset($entry['raw_unit']) && trim((string) $entry['raw_unit']) !== ''
                            ? trim((string) $entry['raw_unit'])
                            : null;

                        $resolvedFromReview = $ctx->trigger === AgentTrigger::REVIEW_RESOLVED
                            && isset($ctx->resolvedProductIdsByItemIndex[$idx]);

                        $matchInfo = $this->resolveMatchInfo($ctx, $rawName, $rawUnit);
                        $productId = null;
                        $matchScore = null;
                        $matchCandidates = null;
                        $adjustReason = null;

                        if ($resolvedFromReview) {
                            $productId = $ctx->resolvedProductIdsByItemIndex[$idx];
                            $matchScore = 1.0;
                        } else {
                            $matchFlag = $matchInfo['flag'] ?? null;
                            $best = is_array($matchInfo['best'] ?? null) ? $matchInfo['best'] : null;
                            $candidates = is_array($matchInfo['candidates'] ?? null) ? $matchInfo['candidates'] : [];

                            if ($best === null || $matchFlag === AnomalyFlag::UNMAPPED_SKU->value) {
                                $detectedFlags[] = AnomalyFlag::UNMAPPED_SKU->value;
                                $matchCandidates = $candidates;
                            } elseif ($matchFlag === AnomalyFlag::LOW_CONFIDENCE_MATCH->value || ((float) $best['score']) < ProductMatcherService::CONFIDENCE_THRESHOLD) {
                                $detectedFlags[] = AnomalyFlag::LOW_CONFIDENCE_MATCH->value;
                                $matchScore = (float) $best['score'];
                                $matchCandidates = $candidates;
                            } else {
                                $productId = (int) $best['product_id'];
                                $matchScore = (float) $best['score'];
                                if (($matchInfo['unit_mismatch'] ?? false) === true && $rawUnit !== null) {
                                    $adjustReason = "Satuan pembeli ({$rawUnit}) berbeda dengan satuan produk ({$best['unit']}).";
                                }
                            }
                        }

                        if ($productId !== null) {
                            $uniqueProductIds[$productId] = $productId;
                        }

                        $resolvedRows[$idx] = [
                            'raw_name' => $rawName,
                            'raw_unit' => $rawUnit,
                            'requested_qty' => $requestedQty,
                            'product_id' => $productId,
                            'match_score' => $matchScore,
                            'match_candidates' => $matchCandidates,
                            'adjust_reason' => $adjustReason,
                        ];
                    }

                    $productsById = $uniqueProductIds !== []
                        ? Product::query()->with('priceTiers')->whereIn('id', array_values($uniqueProductIds))->get()->keyBy('id')
                        : collect();

                    $stockLines = [];
                    $stockRowIndices = [];
                    foreach ($resolvedRows as $idx => $row) {
                        if ($row['product_id'] !== null && $productsById->get($row['product_id']) instanceof Product) {
                            $stockLines[] = ['product_id' => $row['product_id'], 'qty' => $row['requested_qty']];
                            $stockRowIndices[] = $idx;
                        }
                    }

                    $stockResultsByIdx = [];
                    if ($stockLines !== []) {
                        $batchStock = $this->inventory->checkAvailability($stockLines, $ctx->order->id);
                        foreach ($batchStock as $pos => $stockResult) {
                            $stockResultsByIdx[$stockRowIndices[$pos]] = $stockResult;
                        }
                    }

                    $preparedItems = [];
                    $mappedProductIds = [];
                    $totalAmount = 0;

                    foreach ($resolvedRows as $idx => $row) {
                        $productId = $row['product_id'];
                        $fulfillableQty = 0;
                        $backorderQty = 0;
                        $unitPrice = 0;
                        $priceLocked = false;
                        $subtotal = 0;

                        if ($productId !== null) {
                            $product = $productsById->get($productId);
                            if ($product instanceof Product && isset($stockResultsByIdx[$idx])) {
                                $mappedProductIds[] = $product->id;
                                $stockCheck = $stockResultsByIdx[$idx];

                                $fulfillableQty = $stockCheck['fulfillable_qty'];
                                $backorderQty = $stockCheck['shortfall_qty'];

                                if ($fulfillableQty === 0) {
                                    $detectedFlags[] = AnomalyFlag::OUT_OF_STOCK->value;
                                } elseif ($backorderQty > 0) {
                                    $detectedFlags[] = AnomalyFlag::PARTIAL_STOCK->value;
                                }

                                // Recompute prices deterministically from DB tiers (FR-AGT-05).
                                $lockedPrice = $existingLockedPrices[$product->id] ?? null;
                                $priceCalc = $this->pricing->calculateItemPrice(
                                    $product,
                                    $fulfillableQty,
                                    $row['requested_qty'],
                                    $lockedPrice,
                                );

                                $unitPrice = $priceCalc['unit_price'];
                                $priceLocked = $priceCalc['price_locked'];
                                $subtotal = $priceCalc['subtotal'];
                                $totalAmount += $subtotal;
                            }
                        }

                        $preparedItems[] = [
                            'product_id' => $productId,
                            'raw_name' => $row['raw_name'],
                            'raw_unit' => $row['raw_unit'],
                            'requested_qty' => $row['requested_qty'],
                            'fulfillable_qty' => $fulfillableQty,
                            'backorder_qty' => $backorderQty,
                            'unit_price' => $unitPrice,
                            'price_locked' => $priceLocked,
                            'subtotal' => $subtotal,
                            'match_score' => $row['match_score'],
                            'match_candidates' => $row['match_candidates'],
                            'adjust_reason' => $row['adjust_reason'],
                        ];
                    }

                    if ($resolvedBuyerId !== null && $mappedProductIds !== []) {
                        if ($this->isDuplicateOrder($ctx->order->id, $resolvedBuyerId, $mappedProductIds)) {
                            $detectedFlags[] = AnomalyFlag::DUPLICATE_ORDER->value;
                        }

                        if ($this->hasQtyOutlier($ctx->order->id, $resolvedBuyerId, $preparedItems)) {
                            $detectedFlags[] = AnomalyFlag::QTY_OUTLIER->value;
                        }
                    }

                    $uniqueFlags = array_values(array_unique($detectedFlags));
                    $hasBlocking = false;
                    foreach ($uniqueFlags as $flagValue) {
                        if (AnomalyFlag::tryFrom($flagValue)?->isBlocking() === true) {
                            $hasBlocking = true;
                            break;
                        }
                    }

                    $confirmExpiry = Carbon::now()->addHours(max(1, (int) config('erp.order_confirm_expiry_hours', 24)));

                    $savedOrder = DB::transaction(function () use (
                        $ctx,
                        $resolvedBuyerId,
                        $preparedItems,
                        $totalAmount,
                        $uniqueFlags,
                        $hasBlocking,
                        $validated,
                        $confirmExpiry,
                    ): SalesOrder {
                        $so = SalesOrder::query()->whereKey($ctx->order->id)->lockForUpdate()->firstOrFail();
                        $so->load('items');
                        $this->inventory->releaseReservations($so);
                        $so->items()->delete();

                        foreach ($preparedItems as $itemData) {
                            SalesOrderItem::create([
                                'sales_order_id' => $so->id,
                                ...$itemData,
                            ]);
                        }

                        $so->buyer_id = $resolvedBuyerId;
                        $so->total_amount = $totalAmount;
                        $so->anomaly_flags = $uniqueFlags;
                        if (isset($validated['summary']) && trim((string) $validated['summary']) !== '') {
                            $so->agent_summary = trim((string) $validated['summary']);
                        }
                        $so->status = $hasBlocking ? OrderStatus::NEEDS_REVIEW : OrderStatus::PROCESSING;
                        $so->save();

                        if (! $hasBlocking) {
                            $this->inventory->createSoftReservations($so, $confirmExpiry);
                        }

                        return $so->load('items.product', 'buyer');
                    });

                    $ctx->order = $savedOrder;

                    $afterStep = null;
                    if ($hasBlocking) {
                        $ctx->needsReview = true;
                        $afterStep = function () use ($savedOrder, $ctx, $uniqueFlags): void {
                            $this->steps->record(
                                $savedOrder,
                                AgentStepKind::HUMAN_GATE,
                                AgentStepStatus::WAITING,
                                agentRunId: $ctx->run->id,
                                toolName: 'admin_review',
                                toolTier: ToolTier::DRAFT,
                                outputSummary: 'Menunggu Tinjauan Admin: '.implode(', ', $uniqueFlags),
                                outputJson: ['flags' => $uniqueFlags],
                            );
                        };
                    }

                    $flagText = $uniqueFlags !== [] ? ' | Flag: '.implode(', ', $uniqueFlags) : '';

                    return [
                        'ok' => true,
                        'summary' => "Draf {$savedOrder->order_code} rev.{$savedOrder->revision} disimpan ({$savedOrder->status->value}){$flagText}.",
                        'data' => [
                            'sales_order_id' => $savedOrder->id,
                            'order_code' => $savedOrder->order_code,
                            'revision' => $savedOrder->revision,
                            'status' => $savedOrder->status->value,
                            'total_amount' => $savedOrder->total_amount,
                            'flags' => $uniqueFlags,
                            'has_blocking_flags' => $hasBlocking,
                        ],
                        'after_step' => $afterStep,
                    ];
                },
            ));
    }

    private function sendOrderConfirmationTool(AgentRunContext $ctx): Tool
    {
        return PrismTool::as('send_order_confirmation')
            ->for('Kirim pesan konfirmasi interaktif bertombol kepada pembeli setelah draf SO valid dan tidak memiliki flag penghalang.')
            ->withNumberParameter('sales_order_id', 'ID sales order yang dikonfirmasi')
            ->withoutErrorHandling()
            ->using(fn (mixed $sales_order_id = null): string => $this->runTool(
                $ctx,
                'send_order_confirmation',
                ToolTier::DRAFT,
                ['sales_order_id' => $sales_order_id],
                function () use ($ctx, $sales_order_id): array {
                    $validator = Validator::make(
                        ['sales_order_id' => $sales_order_id],
                        ['sales_order_id' => ['required', 'integer']],
                    );

                    if ($validator->fails()) {
                        return $this->validationError($validator->errors()->toArray());
                    }

                    if ((int) $sales_order_id !== $ctx->order->id) {
                        return [
                            'ok' => false,
                            'error' => 'INVALID_ORDER',
                            'summary' => 'ID pesanan tidak sesuai dengan pesanan yang sedang diproses.',
                            'data' => ['error' => 'sales_order_id tidak sesuai dengan run saat ini.'],
                        ];
                    }

                    $order = SalesOrder::query()->with('items.product', 'buyer')->findOrFail($ctx->order->id);
                    $flags = is_array($order->anomaly_flags) ? $order->anomaly_flags : [];

                    foreach ($flags as $flagValue) {
                        if (AnomalyFlag::tryFrom($flagValue)?->isBlocking() === true) {
                            return [
                                'ok' => false,
                                'error' => 'BLOCKED_BY_REVIEW_FLAG',
                                'summary' => "Konfirmasi ditahan karena flag penghalang: {$flagValue}.",
                                'data' => [
                                    'error' => 'BLOCKED_BY_REVIEW_FLAG',
                                    'message' => 'Pesanan memiliki flag penghalang dan wajib ditinjau Admin (NEEDS_REVIEW). Konfirmasi tidak boleh dikirim.',
                                    'flags' => $flags,
                                ],
                            ];
                        }
                    }

                    if ($order->buyer === null) {
                        return [
                            'ok' => false,
                            'error' => 'UNKNOWN_BUYER',
                            'summary' => 'Konfirmasi ditahan karena mitra pembeli belum terdaftar.',
                            'data' => ['error' => 'UNKNOWN_BUYER', 'message' => 'Mitra pembeli belum terdaftar.'],
                        ];
                    }

                    if ($order->items->isEmpty()) {
                        return [
                            'ok' => false,
                            'error' => 'EMPTY_ORDER',
                            'summary' => 'Konfirmasi ditahan karena draf belum memiliki item.',
                            'data' => ['error' => 'EMPTY_ORDER', 'message' => 'Draf pesanan belum memiliki item.'],
                        ];
                    }

                    $confirmation = $this->sendConfirmationForOrder($order, $ctx);

                    return [
                        'ok' => true,
                        'summary' => "Konfirmasi terkirim ke {$order->buyer->store_name} ({$confirmation['data']['delivery_status']}).",
                        'data' => $confirmation['data'],
                        'after_step' => $confirmation['after_step'],
                    ];
                },
            ));
    }

    private function recordBuyerDecisionTool(AgentRunContext $ctx): Tool
    {
        return PrismTool::as('record_buyer_decision')
            ->for('Catat keputusan pembeli hasil interpretasi balasan teks bebas (CONFIRM, BACKORDER_REST, CANCEL_REST, atau CANCEL_ALL).')
            ->withNumberParameter('sales_order_id', 'ID sales order aktif')
            ->withEnumParameter(
                'decision',
                'Keputusan pembeli',
                ['CONFIRM', 'BACKORDER_REST', 'CANCEL_REST', 'CANCEL_ALL'],
            )
            ->withoutErrorHandling()
            ->using(fn (mixed $sales_order_id = null, mixed $decision = null): string => $this->runTool(
                $ctx,
                'record_buyer_decision',
                ToolTier::DRAFT,
                ['sales_order_id' => $sales_order_id, 'decision' => $decision],
                function () use ($ctx, $sales_order_id, $decision): array {
                    $validator = Validator::make(
                        ['sales_order_id' => $sales_order_id, 'decision' => $decision],
                        [
                            'sales_order_id' => ['required', 'integer'],
                            'decision' => ['required', 'string', 'in:CONFIRM,BACKORDER_REST,CANCEL_REST,CANCEL_ALL'],
                        ],
                    );

                    if ($validator->fails()) {
                        return $this->validationError($validator->errors()->toArray());
                    }

                    if ((int) $sales_order_id !== $ctx->order->id) {
                        return [
                            'ok' => false,
                            'error' => 'INVALID_ORDER',
                            'summary' => 'ID pesanan tidak sesuai dengan pesanan yang sedang diproses.',
                            'data' => ['error' => 'INVALID_ORDER'],
                        ];
                    }

                    $decisionEnum = BuyerDecision::from((string) $decision);
                    $updated = $this->decisions->applyBuyerDecision(
                        $ctx->order,
                        $decisionEnum,
                        BuyerDecisionSource::TEXT,
                        $ctx->latestInboundText,
                        agentRunId: $ctx->run->id,
                    );

                    $ctx->order = $updated;
                    $ctx->buyerDecisionRecorded = true;

                    return [
                        'ok' => true,
                        'summary' => "Keputusan {$decisionEnum->value} dicatat, status menjadi {$updated->status->value}.",
                        'data' => [
                            'sales_order_id' => $updated->id,
                            'decision' => $decisionEnum->value,
                            'status' => $updated->status->value,
                            'total_amount' => $updated->total_amount,
                        ],
                    ];
                },
            ));
    }

    private function reviseOrderItemsTool(AgentRunContext $ctx): Tool
    {
        return PrismTool::as('revise_order_items')
            ->for('Revisi kuantitas item pesanan atas permintaan pembeli, hitung ulang stok dan harga volume, lalu kirim konfirmasi baru.')
            ->withNumberParameter('sales_order_id', 'ID sales order aktif')
            ->withParameter(new ArraySchema(
                'changes',
                'Daftar perubahan kuantitas per produk',
                new ObjectSchema(
                    'revision_change',
                    'Perubahan kuantitas satu produk',
                    [
                        new NumberSchema('product_id', 'ID produk internal'),
                        new NumberSchema('new_qty', 'Kuantitas baru (0 untuk menghapus item)'),
                    ],
                    ['product_id', 'new_qty'],
                ),
            ))
            ->withoutErrorHandling()
            ->using(fn (mixed $sales_order_id = null, mixed $changes = null): string => $this->runTool(
                $ctx,
                'revise_order_items',
                ToolTier::DRAFT,
                ['sales_order_id' => $sales_order_id, 'changes' => $changes],
                function () use ($ctx, $sales_order_id, $changes): array {
                    $validator = Validator::make(
                        ['sales_order_id' => $sales_order_id, 'changes' => $changes],
                        [
                            'sales_order_id' => ['required', 'integer'],
                            'changes' => ['required', 'array', 'min:1'],
                            'changes.*.product_id' => ['required', 'integer', 'exists:products,id'],
                            'changes.*.new_qty' => ['required', 'integer', 'min:0'],
                        ],
                    );

                    if ($validator->fails()) {
                        return $this->validationError($validator->errors()->toArray());
                    }

                    if ((int) $sales_order_id !== $ctx->order->id) {
                        return [
                            'ok' => false,
                            'error' => 'INVALID_ORDER',
                            'summary' => 'ID pesanan tidak sesuai dengan pesanan aktif.',
                            'data' => ['error' => 'INVALID_ORDER'],
                        ];
                    }

                    /** @var array<int, array{product_id: int|string, new_qty: int|string}> $validChanges */
                    $validChanges = $validator->validated()['changes'];
                    $confirmExpiry = Carbon::now()->addHours(max(1, (int) config('erp.order_confirm_expiry_hours', 24)));

                    $revisedOrder = DB::transaction(function () use ($ctx, $validChanges, $confirmExpiry): SalesOrder {
                        $so = SalesOrder::query()->whereKey($ctx->order->id)->lockForUpdate()->firstOrFail();
                        if ($so->status !== OrderStatus::AWAITING_BUYER) {
                            throw new \DomainException("Revisi hanya diizinkan pada status AWAITING_BUYER (saat ini {$so->status->value}).");
                        }

                        $so->load('items.product', 'buyer');
                        $itemsByProduct = [];
                        foreach ($so->items as $item) {
                            if ($item->product_id !== null) {
                                $itemsByProduct[$item->product_id] = $item;
                            }
                        }

                        foreach ($validChanges as $change) {
                            $productId = (int) $change['product_id'];
                            $newQty = (int) $change['new_qty'];

                            if (isset($itemsByProduct[$productId])) {
                                if ($newQty === 0) {
                                    $itemsByProduct[$productId]->delete();
                                    unset($itemsByProduct[$productId]);
                                } else {
                                    $itemsByProduct[$productId]->requested_qty = $newQty;
                                    $itemsByProduct[$productId]->save();
                                }
                            } elseif ($newQty > 0) {
                                $product = Product::query()->with('priceTiers')->findOrFail($productId);
                                $created = SalesOrderItem::create([
                                    'sales_order_id' => $so->id,
                                    'product_id' => $product->id,
                                    'raw_name' => $product->name,
                                    'raw_unit' => $product->unit,
                                    'requested_qty' => $newQty,
                                    'fulfillable_qty' => 0,
                                    'backorder_qty' => 0,
                                    'unit_price' => 0,
                                    'price_locked' => false,
                                    'subtotal' => 0,
                                    'match_score' => 1.0,
                                ]);
                                $itemsByProduct[$productId] = $created;
                            }
                        }

                        $so->load('items.product.priceTiers');
                        if ($so->items->isEmpty()) {
                            throw new \DomainException('Tidak dapat menghapus seluruh item melalui revisi. Gunakan record_buyer_decision dengan keputusan CANCEL_ALL untuk membatalkan pesanan.');
                        }

                        // Release old reservations first so revised quantities do not collide with this order's own hold.
                        $this->inventory->releaseReservations($so);

                        $checkLines = [];
                        foreach ($so->items as $item) {
                            if ($item->product_id !== null && $item->product instanceof Product) {
                                $checkLines[] = ['product_id' => $item->product_id, 'qty' => $item->requested_qty];
                            }
                        }

                        $availabilityByProduct = [];
                        if ($checkLines !== []) {
                            foreach ($this->inventory->checkAvailability($checkLines) as $row) {
                                $availabilityByProduct[$row['product_id']] = $row;
                            }
                        }

                        $flags = [];
                        $total = 0;

                        foreach ($so->items as $item) {
                            if ($item->product_id === null || ! $item->product instanceof Product) {
                                continue;
                            }

                            $availability = $availabilityByProduct[$item->product_id];

                            $item->fulfillable_qty = $availability['fulfillable_qty'];
                            $item->backorder_qty = $availability['shortfall_qty'];

                            if ($item->fulfillable_qty === 0) {
                                $flags[] = AnomalyFlag::OUT_OF_STOCK->value;
                            } elseif ($item->backorder_qty > 0) {
                                $flags[] = AnomalyFlag::PARTIAL_STOCK->value;
                            }

                            $price = $this->pricing->calculateItemPrice(
                                $item->product,
                                $item->fulfillable_qty,
                                $item->requested_qty,
                                $item->price_locked ? $item->unit_price : null,
                            );

                            $item->unit_price = $price['unit_price'];
                            $item->subtotal = $price['subtotal'];
                            $item->save();
                            $total += $item->subtotal;
                        }

                        if ($so->buyer_id !== null) {
                            $itemRows = $so->items->map(fn (SalesOrderItem $item): array => [
                                'product_id' => $item->product_id,
                                'requested_qty' => $item->requested_qty,
                            ])->all();
                            if ($this->hasQtyOutlier($so->id, $so->buyer_id, $itemRows)) {
                                $flags[] = AnomalyFlag::QTY_OUTLIER->value;
                            }
                        }

                        $so->order_code = $this->decisions->generateRevisionOrderCode($so);
                        $so->revision += 1;
                        $so->total_amount = $total;
                        $so->anomaly_flags = array_values(array_unique($flags));
                        $so->confirm_expires_at = $confirmExpiry;
                        $so->save();

                        $this->inventory->createSoftReservations($so, $confirmExpiry);

                        return $so->load('items.product', 'buyer');
                    });

                    $ctx->order = $revisedOrder;
                    $confirmation = $this->sendConfirmationForOrder($revisedOrder, $ctx);

                    return [
                        'ok' => true,
                        'summary' => "Revisi {$revisedOrder->order_code} (rev.{$revisedOrder->revision}) disimpan dan konfirmasi baru dikirim.",
                        'data' => [
                            'sales_order_id' => $revisedOrder->id,
                            'order_code' => $revisedOrder->order_code,
                            'new_revision' => $revisedOrder->revision,
                            'total_amount' => $revisedOrder->total_amount,
                            'status' => $revisedOrder->status->value,
                            'flags' => $revisedOrder->anomaly_flags ?? [],
                            'confirmation' => $confirmation['data'],
                        ],
                        'after_step' => $confirmation['after_step'],
                    ];
                },
            ));
    }

    /**
     * Safety net: if the LLM saved a valid draft without blocking flags (e.g. PARTIAL_STOCK)
     * but skipped calling send_order_confirmation, send it deterministically so the order
     * never gets stuck in PROCESSING.
     */
    public function ensureConfirmationSent(SalesOrder $order, AgentRunContext $ctx): bool
    {
        $order->refresh();
        $order->loadMissing('items.product', 'buyer');

        if ($order->status !== OrderStatus::PROCESSING || $order->buyer === null || $order->items->isEmpty()) {
            return false;
        }

        $flags = is_array($order->anomaly_flags) ? $order->anomaly_flags : [];
        foreach ($flags as $flagValue) {
            if (AnomalyFlag::tryFrom($flagValue)?->isBlocking() === true) {
                return false;
            }
        }

        $sent = $this->sendConfirmationForOrder($order, $ctx);
        $data = $sent['data'];

        $this->steps->record(
            $order,
            AgentStepKind::TOOL_CALL,
            AgentStepStatus::SUCCESS,
            agentRunId: $ctx->run->id,
            toolName: 'send_order_confirmation',
            toolTier: ToolTier::DRAFT,
            inputSummary: json_encode(['sales_order_id' => $order->id], JSON_UNESCAPED_UNICODE) ?: null,
            outputSummary: "Konfirmasi terkirim ke {$order->buyer->store_name} ({$data['delivery_status']}).",
            inputJson: ['sales_order_id' => $order->id],
            outputJson: $data,
        );

        ($sent['after_step'])();

        return true;
    }

    /**
     * @return array{data: array{message_id: int, delivery_status: string, status: string, buttons: array<int, array{id: string, title: string}>}, after_step: Closure(): void}
     */
    private function sendConfirmationForOrder(SalesOrder $order, AgentRunContext $ctx): array
    {
        $order->loadMissing('items.product', 'buyer');
        $hasBackorder = $order->items->contains(fn (SalesOrderItem $item): bool => $item->backorder_qty > 0);
        $lines = [
            "Konfirmasi Pesanan {$order->order_code} (Rev. {$order->revision})",
            'Mohon periksa rincian berikut:',
            '',
        ];

        foreach ($order->items as $item) {
            $name = $item->product->name ?? $item->raw_name;
            $unit = $item->product->unit ?? ($item->raw_unit ?? 'unit');
            $unitPrice = number_format($item->unit_price, 0, ',', '.');
            $subtotal = number_format($item->subtotal, 0, ',', '.');

            $stockNote = $item->backorder_qty > 0
                ? "tersedia {$item->fulfillable_qty} {$unit}, kurang {$item->backorder_qty} {$unit}"
                : "tersedia penuh {$item->fulfillable_qty} {$unit}";

            $lines[] = "- {$name}: pesan {$item->requested_qty} {$unit} ({$stockNote}) | estimasi Rp{$unitPrice}/{$unit} | subtotal Rp{$subtotal}";
        }

        $totalFormatted = number_format($order->total_amount, 0, ',', '.');
        $lines[] = '';
        $lines[] = "Total Sementara: Rp{$totalFormatted}";
        $lines[] = 'Catatan: Harga di atas bersifat estimasi, final setelah verifikasi Manajer.';

        $buttons = $hasBackorder
            ? [
                ['id' => BuyerDecision::BACKORDER_REST->value, 'title' => 'Kirim + Backorder'],
                ['id' => BuyerDecision::CANCEL_REST->value, 'title' => 'Kirim + Batal Sisa'],
                ['id' => BuyerDecision::CANCEL_ALL->value, 'title' => 'Batalkan'],
            ]
            : [
                ['id' => BuyerDecision::CONFIRM->value, 'title' => 'Konfirmasi'],
                ['id' => BuyerDecision::CANCEL_ALL->value, 'title' => 'Batalkan'],
            ];

        /** @var Buyer $buyer */
        $buyer = $order->buyer;
        $message = $this->whatsapp->sendInteractiveButtons($buyer, implode("\n", $lines), $buttons, $order);

        $order->status = OrderStatus::AWAITING_BUYER;
        $order->confirm_expires_at = Carbon::now()->addHours(max(1, (int) config('erp.order_confirm_expiry_hours', 24)));
        $order->save();

        $ctx->order = $order;
        $ctx->confirmationSent = true;

        return [
            'data' => [
                'message_id' => $message->id,
                'delivery_status' => $message->status->value,
                'status' => $order->status->value,
                'buttons' => $buttons,
            ],
            'after_step' => function () use ($order, $ctx, $message, $buttons): void {
                $this->steps->record(
                    $order,
                    AgentStepKind::HUMAN_GATE,
                    AgentStepStatus::WAITING,
                    agentRunId: $ctx->run->id,
                    toolName: 'buyer_confirmation',
                    toolTier: ToolTier::DRAFT,
                    outputSummary: 'Menunggu Konfirmasi Pembeli',
                    outputJson: [
                        'wa_message_id' => $message->id,
                        'delivery_status' => $message->status->value,
                        'buttons' => $buttons,
                    ],
                );
            },
        ];
    }

    /**
     * @param  array<string, mixed>  $input
     * @param  Closure(): array{ok: bool, summary: string, data: mixed, error?: string, after_step?: (Closure(): void)|null}  $handler
     */
    private function runTool(
        AgentRunContext $ctx,
        string $toolName,
        ToolTier $tier,
        array $input,
        Closure $handler,
    ): string {
        $ctx->consumeToolCallSlot();

        $started = hrtime(true);
        try {
            $result = $handler();
            $durationMs = (int) ((hrtime(true) - $started) / 1_000_000);
            $status = $result['ok'] ? AgentStepStatus::SUCCESS : AgentStepStatus::FAILED;

            $this->steps->record(
                $ctx->order,
                AgentStepKind::TOOL_CALL,
                $status,
                agentRunId: $ctx->run->id,
                toolName: $toolName,
                toolTier: $tier,
                inputSummary: $this->summarizeInput($toolName, $input),
                outputSummary: $result['summary'],
                inputJson: $input,
                outputJson: is_array($result['data']) ? $result['data'] : ['value' => $result['data']],
                durationMs: $durationMs,
            );

            if (isset($result['after_step'])) {
                ($result['after_step'])();
            }

            return (string) json_encode([
                'ok' => $result['ok'],
                'error' => $result['error'] ?? null,
                'data' => $result['data'],
            ], JSON_UNESCAPED_UNICODE);
        } catch (AgentLimitExceededException $e) {
            throw $e;
        } catch (Throwable $e) {
            $durationMs = (int) ((hrtime(true) - $started) / 1_000_000);
            $this->steps->record(
                $ctx->order,
                AgentStepKind::TOOL_CALL,
                AgentStepStatus::FAILED,
                agentRunId: $ctx->run->id,
                toolName: $toolName,
                toolTier: $tier,
                inputSummary: $this->summarizeInput($toolName, $input),
                outputSummary: 'Galat tool: '.$e->getMessage(),
                inputJson: $input,
                outputJson: ['error' => $e->getMessage()],
                durationMs: $durationMs,
            );

            return (string) json_encode([
                'ok' => false,
                'error' => 'TOOL_EXECUTION_ERROR',
                'data' => ['message' => $e->getMessage()],
            ], JSON_UNESCAPED_UNICODE);
        }
    }

    /**
     * @param  array<string, array<int, string>>  $errors
     * @return array{ok: bool, error: string, summary: string, data: array<string, mixed>}
     */
    private function validationError(array $errors): array
    {
        return [
            'ok' => false,
            'error' => 'VALIDATION_ERROR',
            'summary' => 'Argumen tool tidak valid.',
            'data' => [
                'error' => 'VALIDATION_ERROR',
                'messages' => $errors,
            ],
        ];
    }

    /**
     * @param  array{raw_name: string, product_id?: int|string|null, requested_qty: int|string, raw_unit?: string|null}  $entry
     */
    private function resolveCandidateProductId(AgentRunContext $ctx, int $index, array $entry): ?int
    {
        if ($ctx->trigger === AgentTrigger::REVIEW_RESOLVED && isset($ctx->resolvedProductIdsByItemIndex[$index])) {
            return $ctx->resolvedProductIdsByItemIndex[$index];
        }

        $matchInfo = $this->resolveMatchInfo($ctx, $entry['raw_name'], $entry['raw_unit'] ?? null);
        $best = is_array($matchInfo['best'] ?? null) ? $matchInfo['best'] : null;
        $flag = $matchInfo['flag'] ?? null;

        if ($best !== null && $flag === null && ((float) $best['score']) >= ProductMatcherService::CONFIDENCE_THRESHOLD) {
            return (int) $best['product_id'];
        }

        return null;
    }

    /**
     * @return array<string, mixed>
     */
    private function resolveMatchInfo(AgentRunContext $ctx, string $rawName, ?string $rawUnit): array
    {
        $key = AgentRunContext::normalizeKey($rawName);
        if (isset($ctx->matchedByRawName[$key])) {
            return $ctx->matchedByRawName[$key];
        }

        $match = $this->matcher->match($rawName, $rawUnit);
        $formatted = [
            'raw_name' => $match['raw_name'],
            'candidates' => $match['candidates'],
            'best' => $match['best'],
            'flag' => $match['flag']?->value,
            'unit_mismatch' => $match['unit_mismatch'],
        ];
        $ctx->matchedByRawName[$key] = $formatted;

        return $formatted;
    }

    /**
     * @param  array<int, int>  $mappedProductIds
     */
    private function isDuplicateOrder(int $currentOrderId, int $buyerId, array $mappedProductIds): bool
    {
        $currentSet = array_values(array_unique($mappedProductIds));
        sort($currentSet);

        $recentOrders = SalesOrder::query()
            ->with('items')
            ->where('buyer_id', $buyerId)
            ->where('id', '!=', $currentOrderId)
            ->where('created_at', '>=', now()->subMinutes(30))
            ->whereNotIn('status', [
                OrderStatus::CANCELLED->value,
                OrderStatus::REJECTED->value,
                OrderStatus::EXPIRED->value,
            ])
            ->get();

        foreach ($recentOrders as $recent) {
            $recentSet = $recent->items
                ->pluck('product_id')
                ->filter()
                ->map(fn ($id): int => (int) $id)
                ->unique()
                ->sort()
                ->values()
                ->all();

            if ($recentSet !== [] && $recentSet === $currentSet) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     */
    private function hasQtyOutlier(int $currentOrderId, int $buyerId, array $items): bool
    {
        $productIds = [];
        foreach ($items as $item) {
            if (isset($item['product_id']) && is_int($item['product_id'])) {
                $productIds[] = $item['product_id'];
            }
        }

        if ($productIds === []) {
            return false;
        }

        $averages = SalesOrderItem::query()
            ->selectRaw('product_id, AVG(requested_qty) as avg_qty')
            ->whereIn('product_id', array_values(array_unique($productIds)))
            ->whereHas('salesOrder', function ($query) use ($currentOrderId, $buyerId): void {
                $query->where('buyer_id', $buyerId)
                    ->where('id', '!=', $currentOrderId)
                    ->where('created_at', '>=', now()->subDays(30))
                    ->whereNotIn('status', [
                        OrderStatus::CANCELLED->value,
                        OrderStatus::REJECTED->value,
                        OrderStatus::EXPIRED->value,
                    ]);
            })
            ->groupBy('product_id')
            ->pluck('avg_qty', 'product_id');

        foreach ($items as $item) {
            $pid = $item['product_id'] ?? null;
            if (! is_int($pid) || ! isset($averages[$pid])) {
                continue;
            }

            $avg = (float) $averages[$pid];
            $requested = (int) ($item['requested_qty'] ?? 0);
            if ($avg > 0 && $requested > (5.0 * $avg)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array<string, mixed>  $input
     */
    private function summarizeInput(string $toolName, array $input): string
    {
        return match ($toolName) {
            'match_products', 'check_warehouse_stock', 'calculate_volume_price', 'create_draft_order' => is_array($input['items'] ?? null)
                ? count($input['items']).' item'
                : 'input',
            'revise_order_items' => is_array($input['changes'] ?? null)
                ? count($input['changes']).' perubahan'
                : 'revisi',
            'record_buyer_decision' => (string) ($input['decision'] ?? 'decision'),
            default => (string) ($input['source_ref'] ?? $input['phone'] ?? $input['sales_order_id'] ?? 'run'),
        };
    }
}
