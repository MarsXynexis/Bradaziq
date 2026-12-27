<?php

namespace App\Services;

use App\Models\Product;
use App\Models\ProductPriceTier;
use App\Models\SalesOrder;
use DomainException;
use Illuminate\Support\Collection;

class PricingService
{
    /**
     * @return array{tier_min_qty: int, unit_price: int}
     */
    public function resolveTier(Product $product, int $committedQty): array
    {
        /** @var Collection<int, ProductPriceTier> $tiers */
        $tiers = $product->relationLoaded('priceTiers')
            ? $product->priceTiers->sortBy('min_qty')->values()
            : $product->priceTiers()->orderBy('min_qty')->get();

        if ($tiers->isEmpty()) {
            throw new DomainException("Produk {$product->sku} belum memiliki tier harga.");
        }

        $effectiveQty = max(1, $committedQty);
        $selected = $tiers->first();

        foreach ($tiers as $tier) {
            if ($effectiveQty >= $tier->min_qty) {
                $selected = $tier;
            }
        }

        return [
            'tier_min_qty' => $selected->min_qty,
            'unit_price' => $selected->unit_price,
        ];
    }

    /**
     * @return array{tier_min_qty: int, unit_price: int, subtotal: int, price_locked: bool}
     */
    public function calculateItemPrice(
        Product $product,
        int $billableQty,
        int $committedQty,
        ?int $lockedUnitPrice = null,
    ): array {
        $safeBillableQty = max(0, $billableQty);

        if ($lockedUnitPrice !== null) {
            return [
                'tier_min_qty' => 0,
                'unit_price' => $lockedUnitPrice,
                'subtotal' => $safeBillableQty * $lockedUnitPrice,
                'price_locked' => true,
            ];
        }

        $tier = $this->resolveTier($product, $committedQty);

        return [
            'tier_min_qty' => $tier['tier_min_qty'],
            'unit_price' => $tier['unit_price'],
            'subtotal' => $safeBillableQty * $tier['unit_price'],
            'price_locked' => false,
        ];
    }

    /**
     * @param  array<int, array{product_id: int, billable_qty: int, committed_qty?: int, locked_unit_price?: int|null}>  $lines
     * @return array{items: array<int, array{product_id: int, sku: string, name: string, billable_qty: int, committed_qty: int, tier_min_qty: int, unit_price: int, subtotal: int, price_locked: bool}>, total: int}
     */
    public function calculateOrderItems(array $lines): array
    {
        $productIds = array_values(array_unique(array_map(
            fn (array $line): int => $line['product_id'],
            $lines,
        )));

        $products = Product::query()
            ->with('priceTiers')
            ->whereIn('id', $productIds)
            ->get()
            ->keyBy('id');

        $calculated = [];
        $total = 0;

        foreach ($lines as $line) {
            $product = $products->get($line['product_id']);
            if (! $product instanceof Product) {
                throw new DomainException("Produk dengan ID {$line['product_id']} tidak ditemukan.");
            }

            $billableQty = max(0, $line['billable_qty']);
            $committedQty = $line['committed_qty'] ?? $billableQty;
            $lockedPrice = $line['locked_unit_price'] ?? null;
            $pricing = $this->calculateItemPrice($product, $billableQty, $committedQty, $lockedPrice);

            $calculated[] = [
                'product_id' => $product->id,
                'sku' => $product->sku,
                'name' => $product->name,
                'billable_qty' => $billableQty,
                'committed_qty' => $committedQty,
                'tier_min_qty' => $pricing['tier_min_qty'],
                'unit_price' => $pricing['unit_price'],
                'subtotal' => $pricing['subtotal'],
                'price_locked' => $pricing['price_locked'],
            ];

            $total += $pricing['subtotal'];
        }

        return [
            'items' => $calculated,
            'total' => $total,
        ];
    }

    public function recalculateOrderTotal(SalesOrder $order): int
    {
        $order->loadMissing('items');
        $total = 0;

        foreach ($order->items as $item) {
            $billableQty = max(0, $item->approved_qty ?? $item->fulfillable_qty);
            $subtotal = $billableQty * $item->unit_price;

            if ($item->subtotal !== $subtotal) {
                $item->subtotal = $subtotal;
                $item->save();
            }

            $total += $subtotal;
        }

        $order->total_amount = $total;
        $order->save();

        return $total;
    }
}
