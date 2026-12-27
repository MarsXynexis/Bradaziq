<?php

namespace App\Services;

use App\Enums\AgentRunStatus;
use App\Enums\AgentStepKind;
use App\Enums\AgentStepStatus;
use App\Enums\AgentTrigger;
use App\Enums\OrderStatus;
use App\Enums\ReservationStatus;
use App\Enums\ReservationType;
use App\Enums\ToolTier;
use App\Models\AgentRun;
use App\Models\GoodsReceipt;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\StockReservation;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

class BackorderAllocator
{
    public function __construct(
        private InventoryService $inventory,
        private PricingService $pricing,
        private WhatsAppService $whatsapp,
        private AgentStepRecorder $steps,
    ) {}

    /**
     * @param  array<int, array{product_id: int, qty: int}>  $items
     * @return array{goods_receipt: GoodsReceipt, allocated_orders: array<int, SalesOrder>}
     */
    public function receiveAndAllocate(
        string $refNo,
        string $supplierName,
        array $items,
        ?User $creator = null,
        ?CarbonInterface $receivedAt = null,
        ?string $note = null,
    ): array {
        $receipt = $this->inventory->recordGoodsReceipt($refNo, $supplierName, $items, $creator, $receivedAt, $note);
        $allocated = $this->allocateWaitingBackorders();

        return [
            'goods_receipt' => $receipt,
            'allocated_orders' => $allocated,
        ];
    }

    /**
     * Allocate waiting backorders in strict FIFO order only when every line can be filled completely.
     *
     * @return array<int, SalesOrder>
     */
    public function allocateWaitingBackorders(): array
    {
        $waitingOrders = SalesOrder::query()
            ->with('items', 'buyer')
            ->where('status', OrderStatus::WAITING_STOCK)
            ->orderBy('created_at')
            ->orderBy('id')
            ->get();

        $allocated = [];

        foreach ($waitingOrders as $candidate) {
            $run = null;

            $promoted = DB::transaction(function () use ($candidate, &$run): ?SalesOrder {
                $so = SalesOrder::query()->whereKey($candidate->id)->lockForUpdate()->first();
                if (! $so instanceof SalesOrder || $so->status !== OrderStatus::WAITING_STOCK) {
                    return null;
                }

                $so->load('items', 'buyer');
                $items = $so->items->filter(fn ($item): bool => $item->product_id !== null && $item->requested_qty > 0);
                if ($items->isEmpty()) {
                    return null;
                }

                $productIds = $items->pluck('product_id')->filter()->map(fn ($id): int => (int) $id)->unique()->sort()->values()->all();
                $products = $this->inventory->lockProducts($productIds);

                foreach ($items as $item) {
                    $product = $products->get((int) $item->product_id);
                    if (! $product instanceof Product) {
                        return null;
                    }

                    if ($this->inventory->lockedAvailableQty($product) < $item->requested_qty) {
                        return null;
                    }
                }

                foreach ($items as $item) {
                    $item->fulfillable_qty = $item->requested_qty;
                    $item->backorder_qty = 0;

                    if (! $item->price_locked) {
                        $product = $products->get((int) $item->product_id);
                        if ($product instanceof Product) {
                            $tier = $this->pricing->resolveTier($product, $item->requested_qty);
                            $item->unit_price = $tier['unit_price'];
                        }
                    }

                    $item->subtotal = $item->fulfillable_qty * $item->unit_price;
                    $item->save();

                    StockReservation::create([
                        'sales_order_item_id' => $item->id,
                        'product_id' => (int) $item->product_id,
                        'qty' => $item->fulfillable_qty,
                        'type' => ReservationType::SOFT,
                        'status' => ReservationStatus::ACTIVE,
                    ]);
                }

                $so->total_amount = (int) $so->items->sum('subtotal');
                $so->status = OrderStatus::PENDING_APPROVAL;
                $so->save();

                $run = AgentRun::create([
                    'sales_order_id' => $so->id,
                    'trigger' => AgentTrigger::BACKORDER_RESTOCK,
                    'status' => AgentRunStatus::WAITING_HUMAN,
                    'summary' => 'Stok mencukupi untuk memenuhi backorder secara penuh dengan harga terkunci.',
                    'started_at' => now(),
                    'finished_at' => now(),
                ]);

                return $so;
            });

            if (! $promoted instanceof SalesOrder || ! $run instanceof AgentRun) {
                continue;
            }

            $this->steps->record(
                $promoted,
                AgentStepKind::TOOL_CALL,
                AgentStepStatus::SUCCESS,
                agentRunId: $run->id,
                toolName: 'check_warehouse_stock',
                toolTier: ToolTier::READ,
                outputSummary: 'Stok tersedia mencukupi seluruh kuantitas backorder (FIFO).',
            );

            $this->steps->record(
                $promoted,
                AgentStepKind::HUMAN_GATE,
                AgentStepStatus::WAITING,
                agentRunId: $run->id,
                toolName: 'manager_approval',
                toolTier: ToolTier::DRAFT,
                outputSummary: 'Menunggu persetujuan Manajer untuk pesanan backorder.',
            );

            if ($promoted->buyer !== null) {
                $this->whatsapp->sendText(
                    $promoted->buyer,
                    "Stok untuk pesanan backorder {$promoted->order_code} sudah tersedia dan sedang diverifikasi oleh tim kami.",
                    $promoted,
                    'backorder_ready',
                    [$promoted->order_code],
                );
            }

            $allocated[] = $promoted->load('items.product', 'buyer');
        }

        return $allocated;
    }
}
