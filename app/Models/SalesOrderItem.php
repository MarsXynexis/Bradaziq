<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $sales_order_id
 * @property int|null $product_id
 * @property string $raw_name
 * @property string|null $raw_unit
 * @property int $requested_qty
 * @property int $fulfillable_qty
 * @property int $backorder_qty
 * @property int|null $approved_qty
 * @property int $unit_price
 * @property bool $price_locked
 * @property int $subtotal
 * @property float|null $match_score
 * @property array<int, array<string, mixed>>|null $match_candidates
 * @property string|null $adjust_reason
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'sales_order_id',
    'product_id',
    'raw_name',
    'raw_unit',
    'requested_qty',
    'fulfillable_qty',
    'backorder_qty',
    'approved_qty',
    'unit_price',
    'price_locked',
    'subtotal',
    'match_score',
    'match_candidates',
    'adjust_reason',
])]
class SalesOrderItem extends Model
{
    /** @return BelongsTo<SalesOrder, $this> */
    public function salesOrder(): BelongsTo
    {
        return $this->belongsTo(SalesOrder::class);
    }

    /** @return BelongsTo<Product, $this> */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }

    /** @return HasMany<StockReservation, $this> */
    public function reservations(): HasMany
    {
        return $this->hasMany(StockReservation::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'requested_qty' => 'integer',
            'fulfillable_qty' => 'integer',
            'backorder_qty' => 'integer',
            'approved_qty' => 'integer',
            'unit_price' => 'integer',
            'price_locked' => 'boolean',
            'subtotal' => 'integer',
            'match_score' => 'float',
            'match_candidates' => 'array',
        ];
    }
}
