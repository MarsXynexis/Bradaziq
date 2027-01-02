<?php

namespace App\Http\Controllers;

use App\Enums\OrderStatus;
use App\Enums\ReservationStatus;
use App\Enums\ReservationType;
use App\Enums\StockMovementType;
use App\Exceptions\InsufficientStockException;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;
use App\Models\StockMovement;
use App\Models\User;
use App\Services\BackorderAllocator;
use App\Services\InventoryService;
use DomainException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class InventoryController extends Controller
{
    public function index(Request $request): Response
    {
        $tab = (string) $request->query('tab', 'stock');
        if (! in_array($tab, ['stock', 'movements', 'backorders'], true)) {
            $tab = 'stock';
        }

        $search = trim((string) $request->query('q', ''));
        $lowOnly = $request->boolean('low');
        $movementSearch = trim((string) $request->query('mq', ''));
        $movementType = trim((string) $request->query('mtype', ''));

        $productsQuery = Product::query()
            ->withSum(
                ['activeReservations as active_reserved_qty' => fn ($query) => $query->where('status', ReservationStatus::ACTIVE)],
                'qty',
            )
            ->withSum(
                ['activeReservations as soft_reserved_qty' => fn ($query) => $query->where('status', ReservationStatus::ACTIVE)->where('type', ReservationType::SOFT)],
                'qty',
            )
            ->withSum(
                ['activeReservations as hard_reserved_qty' => fn ($query) => $query->where('status', ReservationStatus::ACTIVE)->where('type', ReservationType::HARD)],
                'qty',
            )
            ->orderBy('name');

        if ($search !== '') {
            $like = '%'.mb_strtolower($search).'%';
            $productsQuery->where(function ($q) use ($like): void {
                $q->whereRaw('LOWER(sku) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(name) LIKE ?', [$like]);
            });
        }

        if ($lowOnly) {
            $productsQuery->whereColumn('on_hand', '<=', 'min_stock');
        }

        $waitingByProduct = SalesOrderItem::query()
            ->selectRaw('product_id, SUM(requested_qty) as total_waiting')
            ->whereNotNull('product_id')
            ->whereHas('salesOrder', fn ($q) => $q->where('status', OrderStatus::WAITING_STOCK))
            ->groupBy('product_id')
            ->pluck('total_waiting', 'product_id');

        $products = $productsQuery->get()->map(function (Product $product) use ($waitingByProduct): array {
            $reserved = $product->reservedQty();
            $softReserved = (int) ($product->getAttribute('soft_reserved_qty') ?? 0);
            $hardReserved = (int) ($product->getAttribute('hard_reserved_qty') ?? 0);
            $available = max(0, $product->on_hand - $reserved);

            return [
                'id' => $product->id,
                'sku' => $product->sku,
                'name' => $product->name,
                'unit' => $product->unit,
                'on_hand' => $product->on_hand,
                'reserved' => $reserved,
                'soft_reserved' => $softReserved,
                'hard_reserved' => $hardReserved,
                'waiting_stock_qty' => (int) ($waitingByProduct[$product->id] ?? 0),
                'available' => $available,
                'min_stock' => $product->min_stock,
                'is_active' => $product->is_active,
                'is_low_stock' => $product->is_active && $product->on_hand <= $product->min_stock,
            ];
        })->sortBy([
            fn (array $a, array $b): int => (($b['waiting_stock_qty'] > 0) <=> ($a['waiting_stock_qty'] > 0)),
            fn (array $a, array $b): int => $b['waiting_stock_qty'] <=> $a['waiting_stock_qty'],
            fn (array $a, array $b): int => strcasecmp($a['name'], $b['name']),
        ])->values();

        $movementsQuery = StockMovement::query()
            ->with(['product:id,sku,name,unit', 'user:id,name'])
            ->latest('id');

        if ($movementSearch !== '') {
            $like = '%'.mb_strtolower($movementSearch).'%';
            $movementsQuery->where(function ($q) use ($like): void {
                $q->whereRaw("LOWER(COALESCE(note, '')) LIKE ?", [$like])
                    ->orWhereRaw("LOWER(COALESCE(ref_type, '')) LIKE ?", [$like])
                    ->orWhereHas('product', fn ($pq) => $pq->whereRaw('LOWER(sku) LIKE ?', [$like])->orWhereRaw('LOWER(name) LIKE ?', [$like]));
            });
        }

        if ($movementType !== '' && StockMovementType::tryFrom($movementType) !== null) {
            $movementsQuery->where('type', $movementType);
        }

        $movements = $movementsQuery
            ->paginate(50, ['*'], 'movements_page')
            ->withQueryString()
            ->through(fn (StockMovement $movement): array => [
                'id' => $movement->id,
                'product_sku' => $movement->product->sku ?? '-',
                'product_name' => $movement->product->name ?? '-',
                'unit' => $movement->product->unit ?? '-',
                'type' => $movement->type->value,
                'qty' => $movement->qty,
                'balance_after' => $movement->balance_after,
                'ref_type' => $movement->ref_type,
                'ref_id' => $movement->ref_id,
                'actor_name' => $movement->user->name ?? 'Sistem',
                'note' => $movement->note,
                'created_at' => $movement->created_at?->toIso8601String(),
            ]);

        $backorders = SalesOrder::query()
            ->with(['buyer:id,store_name', 'parentOrder:id,order_code', 'items.product.activeReservations'])
            ->where('status', OrderStatus::WAITING_STOCK)
            ->orderBy('created_at')
            ->orderBy('id')
            ->get()
            ->map(fn (SalesOrder $order): array => [
                'id' => $order->id,
                'order_code' => $order->order_code,
                'parent_order_code' => $order->parentOrder?->order_code,
                'buyer_name' => $order->buyer->store_name ?? 'Mitra Belum Terdaftar',
                'total_amount' => $order->total_amount,
                'created_at' => $order->created_at?->toIso8601String(),
                'items' => $order->items->map(function ($item): array {
                    $product = $item->product;
                    $reserved = $product instanceof Product
                        ? (int) $product->activeReservations->where('status', ReservationStatus::ACTIVE)->sum('qty')
                        : 0;
                    $available = $product instanceof Product ? max(0, $product->on_hand - $reserved) : 0;

                    return [
                        'id' => $item->id,
                        'sku' => $product->sku ?? '-',
                        'product_name' => $product->name ?? $item->raw_name,
                        'unit' => $product->unit ?? $item->raw_unit,
                        'requested_qty' => $item->requested_qty,
                        'available' => $available,
                        'unit_price' => $item->unit_price,
                        'price_locked' => $item->price_locked,
                    ];
                })->all(),
            ])->all();

        $allActiveProducts = Product::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'sku', 'name', 'unit', 'on_hand']);

        $user = $request->user();

        return Inertia::render('inventory/index', [
            'tab' => $tab,
            'filters' => [
                'q' => $search,
                'low' => $lowOnly,
                'mq' => $movementSearch,
                'mtype' => $movementType,
            ],
            'products' => $products,
            'allProducts' => $allActiveProducts,
            'movements' => $movements,
            'backorders' => $backorders,
            'canAdjustStock' => $user instanceof User && $user->isManager(),
        ]);
    }

    public function storeGoodsReceipt(Request $request, BackorderAllocator $allocator): RedirectResponse
    {
        $validated = $request->validate([
            'ref_no' => ['required', 'string', 'max:100', 'unique:goods_receipts,ref_no'],
            'supplier_name' => ['required', 'string', 'max:255'],
            'received_at' => ['nullable', 'date'],
            'note' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer', Rule::exists('products', 'id')->whereNull('deleted_at')],
            'items.*.qty' => ['required', 'integer', 'min:1'],
        ]);

        /** @var array<int, array{product_id: int, qty: int}> $items */
        $items = array_map(
            fn (array $row): array => [
                'product_id' => (int) $row['product_id'],
                'qty' => (int) $row['qty'],
            ],
            $validated['items'],
        );

        /** @var User $creator */
        $creator = $request->user();
        $receivedAt = isset($validated['received_at']) ? Carbon::parse((string) $validated['received_at']) : null;

        try {
            $result = $allocator->receiveAndAllocate(
                refNo: trim((string) $validated['ref_no']),
                supplierName: trim((string) $validated['supplier_name']),
                items: $items,
                creator: $creator,
                receivedAt: $receivedAt,
                note: isset($validated['note']) ? trim((string) $validated['note']) : null,
            );
        } catch (DomainException $e) {
            return back()->with('error', $e->getMessage());
        }

        $allocatedCount = count($result['allocated_orders']);
        $message = $allocatedCount > 0
            ? "Barang masuk {$result['goods_receipt']->ref_no} disimpan. {$allocatedCount} backorder otomatis masuk antrean persetujuan."
            : "Barang masuk {$result['goods_receipt']->ref_no} berhasil disimpan.";

        return back()->with('success', $message);
    }

    public function adjustStock(Request $request, Product $product, InventoryService $inventory): RedirectResponse
    {
        Gate::authorize('adjustStock', $product);

        $validated = $request->validate([
            'delta_qty' => ['required', 'integer', 'not_in:0'],
            'reason' => ['required', 'string', 'max:500'],
        ]);

        /** @var User $manager */
        $manager = $request->user();

        try {
            $inventory->adjustStock($product, (int) $validated['delta_qty'], (string) $validated['reason'], $manager);
        } catch (InsufficientStockException|DomainException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', "Stok {$product->name} berhasil disesuaikan.");
    }
}
