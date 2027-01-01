<?php

namespace App\Jobs;

use App\Enums\AgentRunStatus;
use App\Enums\AgentStepKind;
use App\Enums\AgentStepStatus;
use App\Enums\AgentTrigger;
use App\Enums\OrderStatus;
use App\Enums\ToolTier;
use App\Models\AgentRun;
use App\Models\SalesOrder;
use App\Services\Agent\FulfillmentAgentOrchestrator;
use App\Services\AgentStepRecorder;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Carbon;
use Throwable;

class RunFulfillmentAgent implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 95;

    public function __construct(
        public int $salesOrderId,
        public AgentTrigger $trigger,
        public ?string $inboundText = null,
    ) {
        $this->onQueue('agent');
    }

    /**
     * @return array<int, int>
     */
    public function backoff(): array
    {
        return [20, 45];
    }

    public function handle(FulfillmentAgentOrchestrator $orchestrator): void
    {
        $order = SalesOrder::query()->find($this->salesOrderId);
        if (! $order instanceof SalesOrder) {
            return;
        }

        $orchestrator->run($order, $this->trigger, $this->inboundText);
    }

    public function failed(?Throwable $exception): void
    {
        $order = SalesOrder::query()->find($this->salesOrderId);
        if (! $order instanceof SalesOrder) {
            return;
        }

        $preserveBuyerWait = $this->trigger === AgentTrigger::BUYER_REPLY
            && $order->status === OrderStatus::AWAITING_BUYER;

        if (! $preserveBuyerWait) {
            $order->status = OrderStatus::AGENT_FAILED;
            $order->save();
        }

        $message = $exception?->getMessage() ?? 'Agen gagal memproses pesanan setelah percobaan ulang.';

        $latestRun = AgentRun::query()
            ->where('sales_order_id', $order->id)
            ->where('status', AgentRunStatus::RUNNING)
            ->latest('id')
            ->first();

        if ($latestRun instanceof AgentRun) {
            $latestRun->status = AgentRunStatus::FAILED;
            $latestRun->error = $message;
            $latestRun->finished_at = Carbon::now();
            $latestRun->save();
        }

        $outputSummary = $preserveBuyerWait
            ? 'Balasan pembeli gagal diproses agen setelah percobaan ulang. Status tetap Menunggu Pembeli; gunakan keputusan pembeli manual.'
            : 'Agen gagal setelah percobaan ulang. Silakan tekan Jalankan Ulang Agen.';

        app(AgentStepRecorder::class)->record(
            $order,
            AgentStepKind::ERROR,
            AgentStepStatus::FAILED,
            agentRunId: $latestRun?->id,
            toolName: 'agent_job_failed',
            toolTier: ToolTier::READ,
            outputSummary: $outputSummary,
            outputJson: ['error' => $message],
        );
    }
}
