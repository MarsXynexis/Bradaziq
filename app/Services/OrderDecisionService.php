<?php

namespace App\Services;

use App\Enums\AgentStepKind;
use App\Enums\AgentStepStatus;
use App\Enums\AgentTrigger;
use App\Enums\AnomalyFlag;
use App\Enums\BuyerChannel;
use App\Enums\BuyerDecision;
use App\Enums\BuyerDecisionSource;
use App\Enums\OrderStatus;
use App\Enums\ToolTier;
use App\Jobs\RunFulfillmentAgent;
use App\Models\Buyer;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;
use App\Models\User;
use DomainException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class OrderDecisionService
{
    public function __construct(
        private InventoryService $inventory,
        private PricingService $pricing,
        private ProductMatcherService $matcher,
        private WhatsAppService $whatsapp,
        private AuditService $audit,
        private AgentStepRecorder $steps,
    ) {}

    public function generateOrderCode(): string
    {
        /** @var string $code */
        $code = Cache::lock('erp:order_code', 5)->block(5, function (): string {
            $datePrefix = 'SO-'.now()->format('Ymd').'-';
            $latestCode = SalesOrder::query()
                ->whereNull('parent_order_id')
                ->where('order_code', 'like', "{$datePrefix}%")
                ->orderByDesc('order_code')
                ->value('order_code');

            $seq = 1;
            if (is_string($latestCode) && str_starts_with($latestCode, $datePrefix)) {
                if (preg_match('/^(\d+)/', substr($latestCode, strlen($datePrefix)), $matches) === 1) {
                    $seq = ((int) $matches[1]) + 1;
                }
            }

            do {
                $candidate = $datePrefix.str_pad((string) $seq, 4, '0', STR_PAD_LEFT);
                $exists = SalesOrder::query()->where('order_code', $candidate)->exists();
                $seq++;
            } while ($exists);

            return $candidate;
        });

        return $code;
    }

    public function generateBackorderOrderCode(SalesOrder $parent): string
    {
        /** @var string $code */
        $code = Cache::lock('erp:order_code', 5)->block(5, function () use ($parent): string {
            $baseCode = $parent->parent_order_id !== null
                ? (preg_replace('/-\d+$/', '', $parent->order_code) ?? $parent->order_code)
                : $parent->order_code;

            $prefix = "{$baseCode}-";
            $existingCodes = SalesOrder::query()
                ->where('order_code', 'like', "{$prefix}%")
                ->pluck('order_code');

            $maxSuffix = 0;
            foreach ($existingCodes as $existing) {
                if (preg_match('/^'.preg_quote($prefix, '/').'(\d+)$/', $existing, $matches) === 1) {
                    $maxSuffix = max($maxSuffix, (int) $matches[1]);
                }
            }

            $seq = $maxSuffix + 1;
            do {
                $candidate = "{$prefix}{$seq}";
                $exists = SalesOrder::query()->where('order_code', $candidate)->exists();
                $seq++;
            } while ($exists);

            return $candidate;
        });

        return $code;
    }

    public function generateRevisionOrderCode(SalesOrder $order): string
    {
        /** @var string $code */
        $code = Cache::lock('erp:order_code', 5)->block(5, function () use ($order): string {
            $baseCode = preg_replace('/-r\d+$/', '', $order->order_code) ?? $order->order_code;
            $revNum = max(1, $order->revision);

            $candidate = "{$baseCode}-r{$revNum}";
            while (SalesOrder::query()->where('id', '!=', $order->id)->where('order_code', $candidate)->exists()) {
                $revNum++;
                $candidate = "{$baseCode}-r{$revNum}";
            }

            return $candidate;
        });

        return $code;
    }

    public static function normalizePhone(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', trim($phone)) ?? '';
        if ($digits === '') {
            return '';
        }

        if (str_starts_with($digits, '0')) {
            return '+62'.substr($digits, 1);
        }

        if (str_starts_with($digits, '62')) {
            return '+'.$digits;
        }

        return '+'.$digits;
    }

    public function applyBuyerDecision(
        SalesOrder $order,
        BuyerDecision $decision,
        BuyerDecisionSource $source,
        ?string $note = null,
        ?User $actor = null,
        ?int $agentRunId = null,
    ): SalesOrder {
        $trimmedNote = $note !== null ? trim($note) : null;

        if ($source === BuyerDecisionSource::MANUAL) {
            if (! $actor instanceof User) {
                throw new DomainException('Pengguna pencatat wajib ada untuk keputusan pembeli manual.');
            }
            if ($trimmedNote === null || $trimmedNote === '') {
                throw new DomainException('Catatan wajib diisi saat mencatat keputusan pembeli secara manual.');
            }
        }

        $didTransition = false;
        $childBackorder = null;

        $lockedOrder = DB::transaction(function () use (
            $order,
            $decision,
            $source,
            $trimmedNote,
            $actor,
            &$didTransition,
            &$childBackorder,
        ): SalesOrder {
            $so = SalesOrder::query()->whereKey($order->id)->lockForUpdate()->firstOrFail();

            if ($so->status !== OrderStatus::AWAITING_BUYER) {
                $expectedStatuses = [
                    OrderStatus::PENDING_APPROVAL,
                    OrderStatus::WAITING_STOCK,
                    OrderStatus::CANCELLED,
                ];

                if ($so->buyer_decision === $decision && in_array($so->status, $expectedStatuses, true)) {
                    return $so;
                }

                throw new DomainException("Keputusan pembeli tidak dapat diterapkan pada pesanan berstatus {$so->status->value}.");
            }

            $so->load('items.product', 'buyer');
            $before = [
                'status' => $so->status->value,
                'total_amount' => $so->total_amount,
                'buyer_decision' => $so->buyer_decision?->value,
            ];

            $so->buyer_decision = $decision;
            $so->buyer_decision_source = $source;
            $so->buyer_decision_note = $trimmedNote;
            $so->confirm_expires_at = null;

            switch ($decision) {
                case BuyerDecision::CONFIRM:
                    $so->status = OrderStatus::PENDING_APPROVAL;
                    break;

                case BuyerDecision::BACKORDER_REST:
                    $backorderItems = $so->items->filter(
                        fn (SalesOrderItem $item): bool => $item->product_id !== null && $item->backorder_qty > 0,
                    );
                    $hasFulfillable = $so->items->sum('fulfillable_qty') > 0;

                    if ($hasFulfillable) {
                        if ($backorderItems->isNotEmpty()) {
                            $child = SalesOrder::create([
                                'order_code' => $this->generateBackorderOrderCode($so),
                                'buyer_id' => $so->buyer_id,
                                'parent_order_id' => $so->id,
                                'source' => $so->source,
                                'raw_text' => $so->raw_text,
                                'status' => OrderStatus::WAITING_STOCK,
                                'revision' => 1,
                                'total_amount' => 0,
                                'anomaly_flags' => [],
                            ]);

                            $childTotal = 0;
                            foreach ($backorderItems as $item) {
                                $subtotal = $item->backorder_qty * $item->unit_price;
                                SalesOrderItem::create([
                                    'sales_order_id' => $child->id,
                                    'product_id' => $item->product_id,
                                    'raw_name' => $item->raw_name,
                                    'raw_unit' => $item->raw_unit,
                                    'requested_qty' => $item->backorder_qty,
                                    'fulfillable_qty' => 0,
                                    'backorder_qty' => $item->backorder_qty,
                                    'unit_price' => $item->unit_price,
                                    // Lock backorder price at the parent order's committed tier (BR-04).
                                    'price_locked' => true,
                                    'subtotal' => $subtotal,
                                    'match_score' => $item->match_score,
                                ]);
                                $childTotal += $subtotal;
                            }

                            $child->total_amount = $childTotal;
                            $child->save();
                            $childBackorder = $child;
                        }

                        $so->status = OrderStatus::PENDING_APPROVAL;
                    } else {
                        $this->inventory->releaseReservations($so);
                        $waitingTotal = 0;
                        foreach ($so->items as $item) {
                            $subtotal = $item->requested_qty * $item->unit_price;
                            $item->price_locked = true;
                            $item->subtotal = $subtotal;
                            $item->save();
                            $waitingTotal += $subtotal;
                        }

                        $so->total_amount = $waitingTotal;
                        $so->status = OrderStatus::WAITING_STOCK;
                    }
                    break;

                case BuyerDecision::CANCEL_REST:
                    $total = 0;
                    foreach ($so->items as $item) {
                        if ($item->product_id === null) {
                            continue;
                        }

                        $item->backorder_qty = 0;
                        if ($item->fulfillable_qty > 0 && $item->product instanceof Product) {
                            // Recalculate tier using only fulfillable qty when remainder is cancelled (BR-03).
                            $tier = $this->pricing->resolveTier($item->product, $item->fulfillable_qty);
                            $item->unit_price = $tier['unit_price'];
                            $item->subtotal = $item->fulfillable_qty * $item->unit_price;
                        } else {
                            $item->subtotal = 0;
                        }

                        $item->save();
                        $total += $item->subtotal;
                    }

                    $so->total_amount = $total;
                    if ($total <= 0) {
                        $this->inventory->releaseReservations($so);
                        $so->status = OrderStatus::CANCELLED;
                    } else {
                        $so->status = OrderStatus::PENDING_APPROVAL;
                    }
                    break;

                case BuyerDecision::CANCEL_ALL:
                    $this->inventory->releaseReservations($so);
                    $so->status = OrderStatus::CANCELLED;
                    break;
            }

            $so->save();

            if ($actor instanceof User) {
                $this->audit->log(
                    $actor,
                    $source === BuyerDecisionSource::MANUAL ? 'order.buyer_decision_manual' : 'order.buyer_decision',
                    'sales_order',
                    $so->id,
                    $before,
                    [
                        'status' => $so->status->value,
                        'total_amount' => $so->total_amount,
                        'buyer_decision' => $decision->value,
                        'buyer_decision_source' => $source->value,
                        'backorder_order_code' => $childBackorder?->order_code,
                    ],
                    $trimmedNote,
                );
            }

            $didTransition = true;

            return $so;
        });

        if (! $didTransition) {
            return $lockedOrder->load('items.product', 'buyer', 'backorders');
        }

        $decisionStatus = $decision === BuyerDecision::CANCEL_ALL
            ? AgentStepStatus::FAILED
            : AgentStepStatus::SUCCESS;

        $this->steps->record(
            $lockedOrder,
            AgentStepKind::HUMAN_GATE,
            $decisionStatus,
            agentRunId: $agentRunId,
            toolName: 'buyer_confirmation',
            toolTier: ToolTier::DRAFT,
            outputSummary: "Keputusan pembeli: {$decision->value} ({$source->value}).",
            outputJson: [
                'decision' => $decision->value,
                'source' => $source->value,
                'note' => $trimmedNote,
                'status' => $lockedOrder->status->value,
                'total_amount' => $lockedOrder->total_amount,
            ],
            actor: $actor,
        );

        if ($childBackorder instanceof SalesOrder) {
            $this->steps->record(
                $lockedOrder,
                AgentStepKind::SYSTEM_ACTION,
                AgentStepStatus::SUCCESS,
                agentRunId: $agentRunId,
                toolName: 'create_backorder',
                toolTier: ToolTier::DRAFT,
                outputSummary: "Pesanan tunggu stok {$childBackorder->order_code} dibuat (harga terkunci).",
                outputJson: [
                    'backorder_id' => $childBackorder->id,
                    'backorder_code' => $childBackorder->order_code,
                    'total_amount' => $childBackorder->total_amount,
                ],
                actor: $actor,
            );
        }

        if ($lockedOrder->status === OrderStatus::PENDING_APPROVAL) {
            $this->steps->record(
                $lockedOrder,
                AgentStepKind::HUMAN_GATE,
                AgentStepStatus::WAITING,
                agentRunId: $agentRunId,
                toolName: 'manager_approval',
                toolTier: ToolTier::DRAFT,
                outputSummary: 'Menunggu Persetujuan Manajer',
            );
        }

        $lockedOrder->loadMissing('buyer');
        if ($lockedOrder->buyer !== null) {
            $reply = match ($lockedOrder->status) {
                OrderStatus::PENDING_APPROVAL => $childBackorder instanceof SalesOrder
                    ? "Terima kasih. Pesanan {$lockedOrder->order_code} diteruskan untuk verifikasi Manajer. Sisa stok dicatat sebagai backorder {$childBackorder->order_code} dengan harga terkunci."
                    : "Terima kasih. Konfirmasi pesanan {$lockedOrder->order_code} diterima dan sedang menunggu verifikasi Manajer.",
                OrderStatus::WAITING_STOCK => "Terima kasih. Pesanan {$lockedOrder->order_code} dicatat dalam antrean tunggu stok dengan harga terkunci.",
                OrderStatus::CANCELLED => "Pesanan {$lockedOrder->order_code} telah dibatalkan. Reservasi stok telah dilepas.",
                default => "Pembaruan pesanan {$lockedOrder->order_code} telah dicatat.",
            };

            $this->whatsapp->sendText($lockedOrder->buyer, $reply, $lockedOrder);
        }

        return $lockedOrder->load('items.product', 'buyer', 'backorders');
    }

    /**
     * @param  array<int, int>  $itemMappings  Keyed by sales_order_item_id => product_id
     * @param  array{store_name: string, owner_name: string, phone: string, address?: string|null, channel?: BuyerChannel|string}|null  $newBuyerData
     */
    public function resolveReview(
        SalesOrder $order,
        User $actor,
        array $itemMappings = [],
        ?array $newBuyerData = null,
        ?int $buyerId = null,
    ): SalesOrder {
        $lockedOrder = DB::transaction(function () use (
            $order,
            $actor,
            $itemMappings,
            $newBuyerData,
            $buyerId,
        ): SalesOrder {
            $so = SalesOrder::query()->whereKey($order->id)->lockForUpdate()->firstOrFail();

            if ($so->status !== OrderStatus::NEEDS_REVIEW) {
                throw new DomainException("Hanya pesanan berstatus Perlu Tinjauan yang dapat diselesaikan (saat ini {$so->status->value}).");
            }

            $before = [
                'status' => $so->status->value,
                'buyer_id' => $so->buyer_id,
                'anomaly_flags' => $so->anomaly_flags ?? [],
            ];

            if ($buyerId !== null) {
                $buyer = Buyer::query()->findOrFail($buyerId);
                $so->buyer_id = $buyer->id;
            } elseif ($newBuyerData !== null) {
                $normalizedPhone = self::normalizePhone($newBuyerData['phone']);
                if ($normalizedPhone === '') {
                    throw new DomainException('Nomor telepon mitra baru tidak valid.');
                }

                $channelValue = $newBuyerData['channel'] ?? BuyerChannel::WHATSAPP;
                $channel = $channelValue instanceof BuyerChannel
                    ? $channelValue
                    : BuyerChannel::from((string) $channelValue);

                $buyer = Buyer::query()->firstOrCreate(
                    ['phone' => $normalizedPhone],
                    [
                        'store_name' => trim($newBuyerData['store_name']),
                        'owner_name' => trim($newBuyerData['owner_name']),
                        'address' => $newBuyerData['address'] ?? null,
                        'channel' => $channel,
                    ],
                );
                $so->buyer_id = $buyer->id;
            }

            $mappedSummary = [];
            foreach ($itemMappings as $itemId => $productId) {
                $item = SalesOrderItem::query()
                    ->where('sales_order_id', $so->id)
                    ->whereKey($itemId)
                    ->firstOrFail();
                $product = Product::query()->findOrFail($productId);

                $item->product_id = $product->id;
                $item->match_score = 1.0;
                $item->match_candidates = null;
                $item->save();

                $this->matcher->learnAlias($product, $item->raw_name);
                $mappedSummary[] = "{$item->raw_name} -> {$product->sku}";
            }

            $so->load('items');
            $flags = is_array($so->anomaly_flags) ? $so->anomaly_flags : [];

            if ($so->buyer_id !== null) {
                $flags = array_values(array_filter(
                    $flags,
                    fn (string $flag): bool => $flag !== AnomalyFlag::UNKNOWN_BUYER->value,
                ));
            }

            $allItemsMapped = $so->items->isNotEmpty()
                && $so->items->every(fn (SalesOrderItem $item): bool => $item->product_id !== null);

            if ($allItemsMapped) {
                $flags = array_values(array_filter(
                    $flags,
                    fn (string $flag): bool => ! in_array($flag, [
                        AnomalyFlag::UNMAPPED_SKU->value,
                        AnomalyFlag::LOW_CONFIDENCE_MATCH->value,
                    ], true),
                ));
            }

            $so->anomaly_flags = array_values(array_unique($flags));
            $so->save();

            $this->audit->log(
                $actor,
                'order.review_resolved',
                'sales_order',
                $so->id,
                $before,
                [
                    'buyer_id' => $so->buyer_id,
                    'anomaly_flags' => $so->anomaly_flags,
                    'mapped_items' => $mappedSummary,
                ],
                'Tinjauan Admin selesai, agen dilanjutkan.',
            );

            return $so;
        });

        $this->steps->record(
            $lockedOrder,
            AgentStepKind::HUMAN_GATE,
            AgentStepStatus::SUCCESS,
            toolName: 'admin_review',
            toolTier: ToolTier::DRAFT,
            outputSummary: "Review diselesaikan oleh {$actor->name}. Agen dilanjutkan.",
            outputJson: [
                'buyer_id' => $lockedOrder->buyer_id,
                'item_mappings' => $itemMappings,
            ],
            actor: $actor,
        );

        RunFulfillmentAgent::dispatch($lockedOrder->id, AgentTrigger::REVIEW_RESOLVED);

        return $lockedOrder->load('items.product', 'buyer');
    }

    public function cancelOrder(SalesOrder $order, User $actor, string $reason): SalesOrder
    {
        $trimmedReason = trim($reason);
        if ($trimmedReason === '') {
            throw new DomainException('Alasan pembatalan wajib diisi.');
        }

        $allowedStatuses = [
            OrderStatus::RECEIVED,
            OrderStatus::NEEDS_REVIEW,
            OrderStatus::AGENT_FAILED,
            OrderStatus::WAITING_STOCK,
        ];

        $didTransition = false;

        $lockedOrder = DB::transaction(function () use ($order, $actor, $trimmedReason, $allowedStatuses, &$didTransition): SalesOrder {
            $so = SalesOrder::query()->whereKey($order->id)->lockForUpdate()->firstOrFail();

            if ($so->status === OrderStatus::CANCELLED) {
                return $so;
            }

            if (! in_array($so->status, $allowedStatuses, true)) {
                throw new DomainException("Pesanan berstatus {$so->status->value} tidak dapat dibatalkan melalui aksi ini.");
            }

            $beforeStatus = $so->status->value;
            $this->inventory->releaseReservations($so);

            $so->status = OrderStatus::CANCELLED;
            $so->buyer_decision = BuyerDecision::CANCEL_ALL;
            $so->buyer_decision_source = BuyerDecisionSource::MANUAL;
            $so->buyer_decision_note = $trimmedReason;
            $so->confirm_expires_at = null;
            $so->save();

            $this->audit->log(
                $actor,
                'order.cancelled',
                'sales_order',
                $so->id,
                ['status' => $beforeStatus],
                ['status' => OrderStatus::CANCELLED->value],
                $trimmedReason,
            );

            $didTransition = true;

            return $so;
        });

        if ($didTransition) {
            $this->steps->record(
                $lockedOrder,
                AgentStepKind::HUMAN_GATE,
                AgentStepStatus::FAILED,
                toolName: 'cancel_order',
                toolTier: ToolTier::DRAFT,
                outputSummary: "Pesanan dibatalkan oleh {$actor->name}. Reservasi stok dilepas.",
                outputJson: ['cancelled_by' => $actor->name, 'reason' => $trimmedReason],
                actor: $actor,
            );

            $lockedOrder->loadMissing('buyer');
            if ($lockedOrder->buyer !== null) {
                $this->whatsapp->sendText(
                    $lockedOrder->buyer,
                    "Pesanan {$lockedOrder->order_code} telah dibatalkan. Reservasi stok telah dilepas. Silakan hubungi kami jika ingin memesan produk lain.",
                    $lockedOrder,
                );
            }
        }

        return $lockedOrder->load('items.product', 'buyer');
    }
}
