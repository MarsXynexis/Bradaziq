<?php

namespace App\Services;

use App\Enums\AgentStepKind;
use App\Enums\AgentStepStatus;
use App\Enums\ToolTier;
use App\Events\AgentStepLogged;
use App\Models\AgentStep;
use App\Models\SalesOrder;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Throwable;

class AgentStepRecorder
{
    /**
     * @param  array<string, mixed>|null  $inputJson
     * @param  array<string, mixed>|null  $outputJson
     */
    public function record(
        SalesOrder $order,
        AgentStepKind $kind,
        AgentStepStatus $status,
        ?int $agentRunId = null,
        ?string $toolName = null,
        ?ToolTier $toolTier = null,
        ?string $inputSummary = null,
        ?string $outputSummary = null,
        ?array $inputJson = null,
        ?array $outputJson = null,
        ?int $durationMs = null,
        ?User $actor = null,
    ): AgentStep {
        $nextStepNo = ((int) AgentStep::query()
            ->where('sales_order_id', $order->id)
            ->max('step_no')) + 1;

        $step = AgentStep::create([
            'agent_run_id' => $agentRunId,
            'sales_order_id' => $order->id,
            'step_no' => $nextStepNo,
            'kind' => $kind,
            'tool_name' => $toolName,
            'tool_tier' => $toolTier,
            'input_summary' => $inputSummary,
            'output_summary' => $outputSummary,
            'input_json' => $inputJson,
            'output_json' => $outputJson,
            'status' => $status,
            'duration_ms' => $durationMs,
            'actor_user_id' => $actor?->id,
        ]);

        $this->broadcastSafely($step);

        return $step;
    }

    /**
     * @param  array<string, mixed>|null  $outputJson
     */
    public function updateStep(
        AgentStep $step,
        AgentStepStatus $status,
        ?string $outputSummary = null,
        ?array $outputJson = null,
        ?int $durationMs = null,
    ): AgentStep {
        $step->fill([
            'status' => $status,
            'output_summary' => $outputSummary ?? $step->output_summary,
            'output_json' => $outputJson ?? $step->output_json,
            'duration_ms' => $durationMs ?? $step->duration_ms,
        ]);
        $step->save();

        $this->broadcastSafely($step);

        return $step;
    }

    private function broadcastSafely(AgentStep $step): void
    {
        try {
            AgentStepLogged::dispatch($step);
        } catch (Throwable $e) {
            // Reverb downtime must not roll back database state.
            Log::warning('Failed to broadcast agent step', [
                'agent_step_id' => $step->id,
                'sales_order_id' => $step->sales_order_id,
                'error' => $e->getMessage(),
            ]);
        }
    }
}
