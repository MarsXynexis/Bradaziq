<?php

namespace App\Models;

use App\Enums\AgentStepKind;
use App\Enums\AgentStepStatus;
use App\Enums\ToolTier;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int|null $agent_run_id
 * @property int $sales_order_id
 * @property int $step_no
 * @property AgentStepKind $kind
 * @property string|null $tool_name
 * @property ToolTier|null $tool_tier
 * @property string|null $input_summary
 * @property string|null $output_summary
 * @property array<string, mixed>|null $input_json
 * @property array<string, mixed>|null $output_json
 * @property AgentStepStatus $status
 * @property int|null $duration_ms
 * @property int|null $actor_user_id
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'agent_run_id',
    'sales_order_id',
    'step_no',
    'kind',
    'tool_name',
    'tool_tier',
    'input_summary',
    'output_summary',
    'input_json',
    'output_json',
    'status',
    'duration_ms',
    'actor_user_id',
])]
class AgentStep extends Model
{
    /** @return BelongsTo<AgentRun, $this> */
    public function agentRun(): BelongsTo
    {
        return $this->belongsTo(AgentRun::class);
    }

    /** @return BelongsTo<SalesOrder, $this> */
    public function salesOrder(): BelongsTo
    {
        return $this->belongsTo(SalesOrder::class);
    }

    /** @return BelongsTo<User, $this> */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_user_id');
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'step_no' => 'integer',
            'kind' => AgentStepKind::class,
            'tool_tier' => ToolTier::class,
            'input_json' => 'array',
            'output_json' => 'array',
            'status' => AgentStepStatus::class,
            'duration_ms' => 'integer',
        ];
    }
}
