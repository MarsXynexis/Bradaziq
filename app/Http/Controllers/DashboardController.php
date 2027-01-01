<?php

namespace App\Http\Controllers;

use App\Enums\InvoiceStatus;
use App\Enums\OrderStatus;
use App\Enums\ReservationStatus;
use App\Models\Invoice;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;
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

        $lowStockCollection = Product::query()
            ->withSum(
                ['activeReservations as active_reserved_qty' => fn ($query) => $query->where('status', ReservationStatus::ACTIVE)],
                'qty',
            )
            ->where('is_active', true)
            ->whereColumn('on_hand', '<=', 'min_stock')
            ->orderByRaw('(on_hand - min_stock) asc')
            ->limit(100)
            ->get();

        $lowStockProductIds = $lowStockCollection->pluck('id');
        $waitingBackorderMap = $lowStockProductIds->isEmpty()
            ? collect()
            : SalesOrderItem::query()
                ->selectRaw('product_id, SUM(requested_qty) as total_waiting')
                ->whereIn('product_id', $lowStockProductIds)
                ->whereHas('salesOrder', fn ($q) => $q->where('status', OrderStatus::WAITING_STOCK))
                ->groupBy('product_id')
                ->pluck('total_waiting', 'product_id');

        $lowStockProducts = $lowStockCollection->map(function (Product $product) use ($waitingBackorderMap): array {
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
                'waiting_backorder_qty' => (int) ($waitingBackorderMap[$product->id] ?? 0),
            ];
        });

        $blockedOrders = SalesOrder::query()
            ->with(['buyer:id,store_name', 'items:id,sales_order_id,product_id'])
            ->whereIn('status', [
                OrderStatus::WAITING_STOCK,
                OrderStatus::NEEDS_REVIEW,
                OrderStatus::AWAITING_BUYER,
            ])
            ->latest('updated_at')
            ->limit(100)
            ->get()
            ->map(fn (SalesOrder $order): array => [
                'id' => $order->id,
                'order_code' => $order->order_code,
                'buyer_name' => $order->buyer->store_name ?? 'Mitra Belum Terdaftar',
                'status' => $order->status->value,
                'anomaly_flags' => $order->anomaly_flags ?? [],
                'unmapped_count' => $order->items->whereNull('product_id')->count(),
            ]);

        $paidTodayQuery = Invoice::query()
            ->where('status', InvoiceStatus::PAID)
            ->where('paid_at', '>=', now()->startOfDay());

        $paidTodayTotal = (int) (clone $paidTodayQuery)->sum('amount');
        $paidTodayCount = (int) (clone $paidTodayQuery)->count();

        return Inertia::render('dashboard', [
            'statusCounts' => $statusCounts,
            'pendingQueue' => $pendingQueue,
            'lowStockCount' => $lowStockCount,
            'lowStockProducts' => $lowStockProducts,
            'blockedOrders' => $blockedOrders,
            'paidTodayTotal' => $paidTodayTotal,
            'paidTodayCount' => $paidTodayCount,
        ]);
    }
}
