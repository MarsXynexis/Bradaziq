<?php

namespace App\Models;

use App\Enums\InvoiceStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $sales_order_id
 * @property string $invoice_no
 * @property int $amount
 * @property InvoiceStatus $status
 * @property string|null $pdf_path
 * @property string|null $snap_token
 * @property string|null $payment_url
 * @property Carbon|null $expires_at
 * @property Carbon|null $paid_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'sales_order_id',
    'invoice_no',
    'amount',
    'status',
    'pdf_path',
    'snap_token',
    'payment_url',
    'expires_at',
    'paid_at',
])]
class Invoice extends Model
{
    /** @return BelongsTo<SalesOrder, $this> */
    public function salesOrder(): BelongsTo
    {
        return $this->belongsTo(SalesOrder::class);
    }

    /** @return HasMany<Payment, $this> */
    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'amount' => 'integer',
            'status' => InvoiceStatus::class,
            'expires_at' => 'datetime',
            'paid_at' => 'datetime',
        ];
    }
}
