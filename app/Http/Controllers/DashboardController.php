<?php

namespace App\Http\Controllers;

use App\Enums\InvoiceStatus;
use App\Enums\OrderStatus;
use App\Enums\ReservationStatus;
use App\Models\AgentStep;
use App\Models\Invoice;
use App\Models\Product;
use App\Models\SalesOrder;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function index(): Response
    {
        $rawCounts = SalesOrder::query()
            ->selectRaw('status, COUNT(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status');

        $statusCounts = [];
        foreach (OrderStatus::cases() as $status) {
            $statusCounts[$status->value] = (int) ($rawCounts[$status->value] ?? 0);
        }

        $pendingQueue = SalesOrder::query()
            ->with('buyer')
            ->where('status', OrderStatus::PENDING_APPROVAL)
            ->orderBy('created_at')
            ->limit(5)
            ->get()
            ->map(fn (SalesOrder $order): array => [
                'id' => $order->id,
                'order_code' => $order->order_code,
                'buyer_name' => $order->buyer->store_name ?? 'Mitra Belum Terdaftar',
                'total_amount' => $order->total_amount,
                'anomaly_flags' => $order->anomaly_flags ?? [],
                'created_at' => $order->created_at?->toIso8601String(),
            ]);

        $lowStockCount = Product::query()
            ->where('is_active', true)
            ->whereColumn('on_hand', '<=', 'min_stock')
            ->count();

        $lowStockProducts = Product::query()
            ->withSum(
                ['activeReservations as active_reserved_qty' => fn ($query) => $query->where('status', ReservationStatus::ACTIVE)],
                'qty',
            )
            ->where('is_active', true)
            ->whereColumn('on_hand', '<=', 'min_stock')
            ->orderByRaw('(on_hand - min_stock) asc')
            ->limit(5)
            ->get()
            ->map(function (Product $product): array {
                $reserved = $product->reservedQty();

                return [
                    'id' => $product->id,
                    'sku' => $product->sku,
                    'name' => $product->name,
                    'unit' => $product->unit,
                    'on_hand' => $product->on_hand,
                    'reserved' => $reserved,
                    'available' => max(0, $product->on_hand - $reserved),
                    'min_stock' => $product->min_stock,
                ];
            });

        $paidTodayQuery = Invoice::query()
            ->where('status', InvoiceStatus::PAID)
            ->where('paid_at', '>=', now()->startOfDay());

        $paidTodayTotal = (int) (clone $paidTodayQuery)->sum('amount');
        $paidTodayCount = (int) (clone $paidTodayQuery)->count();

        $recentAgentSteps = AgentStep::query()
            ->with(['salesOrder:id,order_code,buyer_id', 'salesOrder.buyer:id,store_name', 'actor:id,name'])
            ->latest('id')
            ->limit(15)
            ->get()
            ->map(fn (AgentStep $step): array => [
                'id' => $step->id,
                'sales_order_id' => $step->sales_order_id,
                'order_code' => $step->salesOrder->order_code ?? '-',
                'buyer_name' => $step->salesOrder->buyer->store_name ?? null,
                'step_no' => $step->step_no,
                'kind' => $step->kind->value,
                'tool_name' => $step->tool_name,
                'tool_tier' => $step->tool_tier?->value,
                'input_summary' => $step->input_summary,
                'output_summary' => $step->output_summary,
                'input_json' => $step->input_json,
                'output_json' => $step->output_json,
                'status' => $step->status->value,
                'duration_ms' => $step->duration_ms,
                'actor_name' => $step->actor?->name,
                'created_at' => $step->created_at?->toIso8601String(),
            ]);

        return Inertia::render('dashboard', [
            'statusCounts' => $statusCounts,
            'pendingQueue' => $pendingQueue,
            'lowStockCount' => $lowStockCount,
            'lowStockProducts' => $lowStockProducts,
            'paidTodayTotal' => $paidTodayTotal,
            'paidTodayCount' => $paidTodayCount,
            'recentAgentSteps' => $recentAgentSteps,
        ]);
    }
}
