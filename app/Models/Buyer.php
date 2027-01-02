<?php

namespace App\Models;

use App\Enums\BuyerChannel;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $store_name
 * @property string $owner_name
 * @property string $phone
 * @property string|null $address
 * @property BuyerChannel $channel
 * @property Carbon|null $last_inbound_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property Carbon|null $deleted_at
 */
#[Fillable(['store_name', 'owner_name', 'phone', 'address', 'channel', 'last_inbound_at'])]
class Buyer extends Model
{
    use SoftDeletes;

    /** @return HasMany<SalesOrder, $this> */
    public function salesOrders(): HasMany
    {
        return $this->hasMany(SalesOrder::class);
    }

    /** @return HasOne<SalesOrder, $this> */
    public function latestSalesOrder(): HasOne
    {
        return $this->hasOne(SalesOrder::class)->latestOfMany();
    }

    /** @return HasMany<WaMessage, $this> */
    public function waMessages(): HasMany
    {
        return $this->hasMany(WaMessage::class);
    }

    /** @return HasOne<WaMessage, $this> */
    public function latestWaMessage(): HasOne
    {
        return $this->hasOne(WaMessage::class)->latestOfMany();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'channel' => BuyerChannel::class,
            'last_inbound_at' => 'datetime',
        ];
    }
}
