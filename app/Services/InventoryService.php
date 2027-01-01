<?php

namespace App\Services;

use App\Enums\ReservationStatus;
use App\Enums\ReservationType;
use App\Enums\StockMovementType;
use App\Exceptions\InsufficientStockException;
use App\Models\GoodsReceipt;
use App\Models\GoodsReceiptItem;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\StockMovement;
use App\Models\StockReservation;
use App\Models\User;
use Carbon\CarbonInterface;
use DomainException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

class InventoryService
{
    public function __construct(private AuditService $audit) {}

    /**
     * @param  array<int, array{product_id: int, qty: int}>  $items
     * @return array<int, array{product_id: int, sku: string, name: string, on_hand: int, reserved: int, available: int, requested_qty: int, fulfillable_qty: int, shortfall_qty: int}>
     */
    public function checkAvailability(array $items, ?int $excludeSalesOrderId = null): array
    {
        $productIds = array_values(array_unique(array_map(
            fn (array $item): int => $item['product_id'],
            $items,
        )));

        $products = Product::query()
            ->withSum(
                ['activeReservations as active_reserved_qty' => fn ($query) => $query
                    ->where('status', ReservationStatus::ACTIVE)
                    ->when(
                        $excludeSalesOrderId !== null,
                        fn ($q) => $q->whereDoesntHave(
                            'salesOrderItem',
                            fn ($itemQuery) => $itemQuery->where('sales_order_id', $excludeSalesOrderId),
                        ),
                    )],
                'qty',
            )
            ->whereIn('id', $productIds)
            ->get()
            ->keyBy('id');

        $results = [];

        foreach ($items as $item) {
            $product = $products->get($item['product_id']);
            if (! $product instanceof Product) {
                throw new DomainException("Produk dengan ID {$item['product_id']} tidak ditemukan.");
            }

            $requested = max(0, $item['qty']);
            $reserved = $product->reservedQty();
            $available = max(0, $product->on_hand - $reserved);
            $fulfillable = min($requested, $available);

            $results[] = [
                'product_id' => $product->id,
                'sku' => $product->sku,
                'name' => $product->name,
                'on_hand' => $product->on_hand,
                'reserved' => $reserved,
                'available' => $available,
                'requested_qty' => $requested,
                'fulfillable_qty' => $fulfillable,
                'shortfall_qty' => max(0, $requested - $fulfillable),
            ];
        }

        return $results;
    }

    public function createSoftReservations(SalesOrder $order, ?CarbonInterface $expiresAt = null): void
    {
        DB::transaction(function () use ($order, $expiresAt): void {
            $order->load('items');
            $productIds = $this->sortedProductIdsFromOrder($order);
            $products = $this->lockProducts($productIds);

            $this->releaseReservationsForItems($order);

            foreach ($order->items as $item) {
                if ($item->product_id === null || $item->fulfillable_qty <= 0) {
                    continue;
                }

                $product = $products->get($item->product_id);
                if (! $product instanceof Product) {
                    throw new DomainException("Produk dengan ID {$item->product_id} tidak ditemukan.");
                }

                $available = $this->lockedAvailableQty($product);
                if ($available < $item->fulfillable_qty) {
                    throw new InsufficientStockException(
                        "Stok tersedia {$product->name} ({$available}) tidak cukup untuk reservasi {$item->fulfillable_qty}.",
                    );
                }

                StockReservation::create([
                    'sales_order_item_id' => $item->id,
                    'product_id' => $product->id,
                    'qty' => $item->fulfillable_qty,
                    'type' => ReservationType::SOFT,
                    'status' => ReservationStatus::ACTIVE,
                    'expires_at' => $expiresAt,
                ]);
            }
        });
    }

    public function promoteSoftToHardReservations(SalesOrder $order, ?CarbonInterface $expiresAt = null): void
    {
        DB::transaction(function () use ($order, $expiresAt): void {
            $order->load('items.reservations');
            $productIds = $this->sortedProductIdsFromOrder($order);
            $products = $this->lockProducts($productIds);

            foreach ($order->items as $item) {
                if ($item->product_id === null) {
                    continue;
                }

                $targetQty = max(0, $item->approved_qty ?? $item->fulfillable_qty);
                $activeReservations = $item->reservations
                    ->where('status', ReservationStatus::ACTIVE);

                if ($targetQty === 0) {
                    foreach ($activeReservations as $res) {
                        $res->status = ReservationStatus::RELEASED;
                        $res->save();
                    }

                    continue;
                }

                $product = $products->get($item->product_id);
                if (! $product instanceof Product) {
                    throw new DomainException("Produk dengan ID {$item->product_id} tidak ditemukan.");
                }

                $itemActiveIds = $activeReservations->pluck('id')->all();
                $otherReserved = (int) StockReservation::query()
                    ->where('product_id', $product->id)
                    ->where('status', ReservationStatus::ACTIVE)
                    ->when($itemActiveIds !== [], fn ($q) => $q->whereNotIn('id', $itemActiveIds))
                    ->sum('qty');

                $availableForItem = max(0, $product->on_hand - $otherReserved);
                if ($availableForItem < $targetQty) {
                    throw new InsufficientStockException(
                        "Stok tersedia {$product->name} ({$availableForItem}) tidak cukup untuk mengunci {$targetQty}.",
                    );
                }

                $primary = $activeReservations->first();
                if ($primary instanceof StockReservation) {
                    $primary->fill([
                        'qty' => $targetQty,
                        'type' => ReservationType::HARD,
                        'status' => ReservationStatus::ACTIVE,
                        'expires_at' => $expiresAt,
                    ]);
                    $primary->save();

                    foreach ($activeReservations->skip(1) as $extra) {
                        $extra->status = ReservationStatus::RELEASED;
                        $extra->save();
                    }
                } else {
                    StockReservation::create([
                        'sales_order_item_id' => $item->id,
                        'product_id' => $product->id,
                        'qty' => $targetQty,
                        'type' => ReservationType::HARD,
                        'status' => ReservationStatus::ACTIVE,
                        'expires_at' => $expiresAt,
                    ]);
                }
            }
        });
    }

    public function consumeReservationsAndDeductStock(SalesOrder $order, ?User $actor = null): void
    {
        DB::transaction(function () use ($order, $actor): void {
            $order->load('items.reservations');
            $productIds = $this->sortedProductIdsFromOrder($order);
            $products = $this->lockProducts($productIds);

            foreach ($order->items as $item) {
                if ($item->product_id === null) {
                    continue;
                }

                $qty = max(0, $item->approved_qty ?? $item->fulfillable_qty);
                if ($qty === 0) {
                    continue;
                }

                $product = $products->get($item->product_id);
                if (! $product instanceof Product) {
                    throw new DomainException("Produk dengan ID {$item->product_id} tidak ditemukan.");
                }

                if ($product->on_hand < $qty) {
                    throw new InsufficientStockException(
                        "Stok fisik {$product->name} ({$product->on_hand}) tidak cukup untuk dipotong {$qty}.",
                    );
                }

                $product->on_hand -= $qty;
                $product->save();

                foreach ($item->reservations->where('status', ReservationStatus::ACTIVE) as $reservation) {
                    $reservation->status = ReservationStatus::CONSUMED;
                    $reservation->save();
                }

                StockMovement::create([
                    'product_id' => $product->id,
                    'type' => StockMovementType::OUT,
                    'qty' => -$qty,
                    'balance_after' => $product->on_hand,
                    'ref_type' => 'sales_order',
                    'ref_id' => $order->id,
                    'user_id' => $actor?->id,
                    'note' => "Pengiriman pesanan {$order->order_code}",
                ]);
            }
        });
    }

    public function releaseReservations(SalesOrder $order): void
    {
        DB::transaction(function () use ($order): void {
            $order->load('items');
            $this->releaseReservationsForItems($order);
        });
    }

    /**
     * @param  array<int, array{product_id: int, qty: int}>  $items
     */
    public function recordGoodsReceipt(
        string $refNo,
        string $supplierName,
        array $items,
        ?User $creator = null,
        ?CarbonInterface $receivedAt = null,
        ?string $note = null,
    ): GoodsReceipt {
        if ($items === []) {
            throw new DomainException('Barang Masuk wajib memiliki minimal satu item.');
        }

        return DB::transaction(function () use ($refNo, $supplierName, $items, $creator, $receivedAt, $note): GoodsReceipt {
            $receipt = GoodsReceipt::create([
                'ref_no' => $refNo,
                'supplier_name' => $supplierName,
                'received_at' => $receivedAt ?? now(),
                'created_by' => $creator?->id,
                'note' => $note,
            ]);

            $productIds = array_values(array_unique(array_map(
                fn (array $item): int => $item['product_id'],
                $items,
            )));
            sort($productIds);
            $products = $this->lockProducts($productIds);

            foreach ($items as $line) {
                if ($line['qty'] <= 0) {
                    throw new DomainException('Kuantitas Barang Masuk harus lebih dari 0.');
                }

                $product = $products->get($line['product_id']);
                if (! $product instanceof Product) {
                    throw new DomainException("Produk dengan ID {$line['product_id']} tidak ditemukan.");
                }

                GoodsReceiptItem::create([
                    'goods_receipt_id' => $receipt->id,
                    'product_id' => $product->id,
                    'qty' => $line['qty'],
                ]);

                $product->on_hand += $line['qty'];
                $product->save();

                StockMovement::create([
                    'product_id' => $product->id,
                    'type' => StockMovementType::IN,
                    'qty' => $line['qty'],
                    'balance_after' => $product->on_hand,
                    'ref_type' => 'goods_receipt',
                    'ref_id' => $receipt->id,
                    'user_id' => $creator?->id,
                    'note' => "Barang masuk {$refNo} dari {$supplierName}",
                ]);
            }

            return $receipt->load('items.product');
        });
    }

    public function adjustStock(Product $product, int $deltaQty, string $reason, User $manager): StockMovement
    {
        if (! $manager->isManager()) {
            throw new DomainException('Hanya Manajer yang dapat melakukan penyesuaian stok.');
        }

        if ($deltaQty === 0) {
            throw new DomainException('Nilai penyesuaian stok tidak boleh 0.');
        }

        $trimmedReason = trim($reason);
        if ($trimmedReason === '') {
            throw new DomainException('Alasan penyesuaian stok wajib diisi.');
        }

        return DB::transaction(function () use ($product, $deltaQty, $trimmedReason, $manager): StockMovement {
            $locked = Product::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();
            $before = $locked->on_hand;
            $after = $before + $deltaQty;

            if ($after < 0) {
                throw new InsufficientStockException(
                    "Penyesuaian stok {$locked->name} membuat stok fisik negatif ({$after}).",
                );
            }

            $locked->on_hand = $after;
            $locked->save();

            $movement = StockMovement::create([
                'product_id' => $locked->id,
                'type' => StockMovementType::ADJUST,
                'qty' => $deltaQty,
                'balance_after' => $after,
                'ref_type' => 'stock_adjustment',
                'ref_id' => $locked->id,
                'user_id' => $manager->id,
                'note' => $trimmedReason,
            ]);

            $this->audit->log(
                $manager,
                'stock.adjusted',
                'product',
                $locked->id,
                ['on_hand' => $before],
                ['on_hand' => $after, 'delta' => $deltaQty],
                $trimmedReason,
            );

            return $movement;
        });
    }

    /**
     * Lock rows in ascending ID order to avoid deadlocks on concurrent approvals in PostgreSQL.
     *
     * @param  array<int, int>  $productIds
     * @return Collection<int, Product>
     */
    public function lockProducts(array $productIds): Collection
    {
        if ($productIds === []) {
            return new Collection;
        }

        sort($productIds);

        return Product::query()
            ->whereIn('id', $productIds)
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy('id');
    }

    public function lockedAvailableQty(Product $product): int
    {
        $reserved = (int) StockReservation::query()
            ->where('product_id', $product->id)
            ->where('status', ReservationStatus::ACTIVE)
            ->sum('qty');

        return max(0, $product->on_hand - $reserved);
    }

    /** @return array<int, int> */
    private function sortedProductIdsFromOrder(SalesOrder $order): array
    {
        $ids = [];
        foreach ($order->items as $item) {
            if ($item->product_id !== null) {
                $ids[] = $item->product_id;
            }
        }

        $unique = array_values(array_unique($ids));
        sort($unique);

        return $unique;
    }

    private function releaseReservationsForItems(SalesOrder $order): void
    {
        $itemIds = $order->items->pluck('id')->all();
        if ($itemIds === []) {
            return;
        }

        StockReservation::query()
            ->whereIn('sales_order_item_id', $itemIds)
            ->where('status', ReservationStatus::ACTIVE)
            ->update(['status' => ReservationStatus::RELEASED->value]);
    }
}
