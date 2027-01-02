<?php

namespace App\Models;

use App\Enums\ReservationStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $sku
 * @property string $name
 * @property string $unit
 * @property int $on_hand
 * @property int $min_stock
 * @property bool $is_active
 * @property int|string|null $active_reserved_qty
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property Carbon|null $deleted_at
 */
#[Fillable(['sku', 'name', 'unit', 'on_hand', 'min_stock', 'is_active'])]
class Product extends Model
{
    use SoftDeletes;

    /** @return HasMany<ProductPriceTier, $this> */
    public function priceTiers(): HasMany
    {
        return $this->hasMany(ProductPriceTier::class)->orderBy('min_qty');
    }

    /** @return HasMany<ProductAlias, $this> */
    public function aliases(): HasMany
    {
        return $this->hasMany(ProductAlias::class);
    }

    /** @return HasMany<StockReservation, $this> */
    public function stockReservations(): HasMany
    {
        return $this->hasMany(StockReservation::class);
    }

    /** @return HasMany<StockReservation, $this> */
    public function activeReservations(): HasMany
    {
        return $this->hasMany(StockReservation::class)
            ->where('status', ReservationStatus::ACTIVE);
    }

    /** @return HasMany<StockMovement, $this> */
    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    /** @return HasMany<SalesOrderItem, $this> */
    public function salesOrderItems(): HasMany
    {
        return $this->hasMany(SalesOrderItem::class);
    }

    /** @return HasMany<GoodsReceiptItem, $this> */
    public function goodsReceiptItems(): HasMany
    {
        return $this->hasMany(GoodsReceiptItem::class);
    }

    public function reservedQty(): int
    {
        if (array_key_exists('active_reserved_qty', $this->attributes)) {
            return (int) $this->attributes['active_reserved_qty'];
        }

        return (int) $this->activeReservations()->sum('qty');
    }

    public function availableQty(): int
    {
        return max(0, $this->on_hand - $this->reservedQty());
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'on_hand' => 'integer',
            'min_stock' => 'integer',
            'is_active' => 'boolean',
        ];
    }
}
