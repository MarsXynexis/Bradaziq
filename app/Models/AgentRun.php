<?php

namespace App\Models;

use App\Enums\AgentRunStatus;
use App\Enums\AgentTrigger;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $sales_order_id
 * @property AgentTrigger $trigger
 * @property AgentRunStatus $status
 * @property string|null $model
 * @property array<int, string>|null $plan
 * @property string|null $summary
 * @property int $input_tokens
 * @property int $output_tokens
 * @property Carbon|null $started_at
 * @property Carbon|null $finished_at
 * @property string|null $error
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'sales_order_id',
    'trigger',
    'status',
    'model',
    'plan',
    'summary',
    'input_tokens',
    'output_tokens',
    'started_at',
    'finished_at',
    'error',
])]
class AgentRun extends Model
{
    /** @return BelongsTo<SalesOrder, $this> */
    public function salesOrder(): BelongsTo
    {
        return $this->belongsTo(SalesOrder::class);
    }

    /** @return HasMany<AgentStep, $this> */
    public function steps(): HasMany
    {
        return $this->hasMany(AgentStep::class)->orderBy('step_no');
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'trigger' => AgentTrigger::class,
            'status' => AgentRunStatus::class,
            'plan' => 'array',
            'input_tokens' => 'integer',
            'output_tokens' => 'integer',
            'started_at' => 'datetime',
            'finished_at' => 'datetime',
        ];
    }
}
