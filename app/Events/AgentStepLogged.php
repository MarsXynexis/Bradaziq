<?php

namespace App\Events;

use App\Models\AgentStep;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class AgentStepLogged implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public AgentStep $step) {}

    /** @return array<int, Channel> */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("orders.{$this->step->sales_order_id}"),
            new PrivateChannel('agent-feed'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'agent.step.logged';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        return [
            'id' => $this->step->id,
            'agent_run_id' => $this->step->agent_run_id,
            'sales_order_id' => $this->step->sales_order_id,
            'step_no' => $this->step->step_no,
            'kind' => $this->step->kind->value,
            'tool_name' => $this->step->tool_name,
            'tool_tier' => $this->step->tool_tier?->value,
            'input_summary' => $this->step->input_summary,
            'output_summary' => $this->step->output_summary,
            'input_json' => $this->step->input_json,
            'output_json' => $this->step->output_json,
            'status' => $this->step->status->value,
            'duration_ms' => $this->step->duration_ms,
            'actor_user_id' => $this->step->actor_user_id,
            'created_at' => $this->step->created_at?->toIso8601String(),
        ];
    }
}
