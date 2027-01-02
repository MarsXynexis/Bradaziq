<?php

namespace App\Models;

use App\Enums\MessageChannel;
use App\Enums\MessageDirection;
use App\Enums\MessageStatus;
use App\Enums\MessageType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int|null $buyer_id
 * @property int|null $sales_order_id
 * @property string|null $sender_phone
 * @property MessageDirection $direction
 * @property MessageChannel $channel
 * @property string|null $wa_message_id
 * @property MessageType $type
 * @property string|null $body
 * @property array<string, mixed>|null $payload
 * @property MessageStatus $status
 * @property string|null $error
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'buyer_id',
    'sales_order_id',
    'sender_phone',
    'direction',
    'channel',
    'wa_message_id',
    'type',
    'body',
    'payload',
    'status',
    'error',
])]
class WaMessage extends Model
{
    /** @return BelongsTo<Buyer, $this> */
    public function buyer(): BelongsTo
    {
        return $this->belongsTo(Buyer::class)->withTrashed();
    }

    /** @return BelongsTo<SalesOrder, $this> */
    public function salesOrder(): BelongsTo
    {
        return $this->belongsTo(SalesOrder::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'direction' => MessageDirection::class,
            'channel' => MessageChannel::class,
            'type' => MessageType::class,
            'payload' => 'array',
            'status' => MessageStatus::class,
        ];
    }
}
