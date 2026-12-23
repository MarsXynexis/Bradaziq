<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $invoice_id
 * @property string $provider
 * @property string $transaction_id
 * @property string|null $payment_type
 * @property int $gross_amount
 * @property string $transaction_status
 * @property array<string, mixed>|null $raw_payload
 * @property bool $is_demo
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'invoice_id',
    'provider',
    'transaction_id',
    'payment_type',
    'gross_amount',
    'transaction_status',
    'raw_payload',
    'is_demo',
])]
class Payment extends Model
{
    /** @return BelongsTo<Invoice, $this> */
    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'gross_amount' => 'integer',
            'raw_payload' => 'array',
            'is_demo' => 'boolean',
        ];
    }
}
