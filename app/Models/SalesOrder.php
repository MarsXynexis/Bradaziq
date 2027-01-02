<?php

namespace App\Models;

use App\Enums\BuyerDecision;
use App\Enums\BuyerDecisionSource;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $order_code
 * @property int|null $buyer_id
 * @property int|null $parent_order_id
 * @property OrderSource $source
 * @property string|null $raw_text
 * @property string|null $raw_file_path
 * @property OrderStatus $status
 * @property int $revision
 * @property int $total_amount
 * @property array<int, string>|null $anomaly_flags
 * @property BuyerDecision|null $buyer_decision
 * @property BuyerDecisionSource|null $buyer_decision_source
 * @property string|null $buyer_decision_note
 * @property string|null $agent_summary
 * @property Carbon|null $confirm_expires_at
 * @property int|null $approved_by
 * @property Carbon|null $approved_at
 * @property string|null $rejected_reason
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'order_code',
    'buyer_id',
    'parent_order_id',
    'source',
    'raw_text',
    'raw_file_path',
    'status',
    'revision',
    'total_amount',
    'anomaly_flags',
    'buyer_decision',
    'buyer_decision_source',
    'buyer_decision_note',
    'agent_summary',
    'confirm_expires_at',
    'approved_by',
    'approved_at',
    'rejected_reason',
])]
class SalesOrder extends Model
{
    /** @return BelongsTo<Buyer, $this> */
    public function buyer(): BelongsTo
    {
        return $this->belongsTo(Buyer::class)->withTrashed();
    }

    /** @return BelongsTo<SalesOrder, $this> */
    public function parentOrder(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_order_id');
    }

    /** @return HasMany<SalesOrder, $this> */
    public function backorders(): HasMany
    {
        return $this->hasMany(self::class, 'parent_order_id');
    }

    /** @return BelongsTo<User, $this> */
    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    /** @return HasMany<SalesOrderItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(SalesOrderItem::class);
    }

    /** @return HasOne<Invoice, $this> */
    public function invoice(): HasOne
    {
        return $this->hasOne(Invoice::class);
    }

    /** @return HasOne<DeliveryOrder, $this> */
    public function deliveryOrder(): HasOne
    {
        return $this->hasOne(DeliveryOrder::class);
    }

    /** @return HasMany<WaMessage, $this> */
    public function waMessages(): HasMany
    {
        return $this->hasMany(WaMessage::class);
    }

    /** @return HasMany<AgentRun, $this> */
    public function agentRuns(): HasMany
    {
        return $this->hasMany(AgentRun::class);
    }

    /** @return HasMany<AgentStep, $this> */
    public function agentSteps(): HasMany
    {
        return $this->hasMany(AgentStep::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'source' => OrderSource::class,
            'status' => OrderStatus::class,
            'revision' => 'integer',
            'total_amount' => 'integer',
            'anomaly_flags' => 'array',
            'buyer_decision' => BuyerDecision::class,
            'buyer_decision_source' => BuyerDecisionSource::class,
            'confirm_expires_at' => 'datetime',
            'approved_at' => 'datetime',
        ];
    }
}
