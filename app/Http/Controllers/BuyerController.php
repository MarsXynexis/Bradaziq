<?php

namespace App\Http\Controllers;

use App\Enums\BuyerChannel;
use App\Enums\OrderStatus;
use App\Models\Buyer;
use App\Models\SalesOrder;
use App\Models\User;
use App\Services\AuditService;
use App\Services\OrderDecisionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class BuyerController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('q', ''));
        $channel = trim((string) $request->query('channel', ''));

        $query = Buyer::query()
            ->withCount('salesOrders')
            ->withSum(
                ['salesOrders as paid_total' => fn ($q) => $q->whereIn('status', [OrderStatus::PAID, OrderStatus::SHIPPED])],
                'total_amount',
            )
            ->orderBy('store_name');

        if ($search !== '') {
            $like = '%'.mb_strtolower($search).'%';
            $query->where(function ($q) use ($like): void {
                $q->whereRaw('LOWER(store_name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(owner_name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(phone) LIKE ?', [$like]);
            });
        }

        if ($channel !== '' && BuyerChannel::tryFrom($channel) !== null) {
            $query->where('channel', $channel);
        }

        $buyers = $query->paginate(200)->withQueryString()->through(fn (Buyer $buyer): array => [
            'id' => $buyer->id,
            'store_name' => $buyer->store_name,
            'owner_name' => $buyer->owner_name,
            'phone' => $buyer->phone,
            'address' => $buyer->address,
            'channel' => $buyer->channel->value,
            'orders_count' => (int) ($buyer->sales_orders_count ?? 0),
            'paid_total' => (int) ($buyer->paid_total ?? 0),
            'last_inbound_at' => $buyer->last_inbound_at?->toIso8601String(),
        ]);

        return Inertia::render('buyers/index', [
            'buyers' => $buyers,
            'filters' => [
                'q' => $search,
                'channel' => $channel,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $phone = OrderDecisionService::normalizePhone((string) $request->input('phone', ''));
        $request->merge(['phone' => $phone]);

        $validated = $request->validate([
            'store_name' => ['required', 'string', 'max:255'],
            'owner_name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:30', Rule::unique('buyers', 'phone')->whereNull('deleted_at')],
            'address' => ['nullable', 'string', 'max:500'],
            'channel' => ['required', 'string', 'in:WHATSAPP,SIMULATOR'],
        ]);

        Buyer::create([
            'store_name' => trim((string) $validated['store_name']),
            'owner_name' => trim((string) $validated['owner_name']),
            'phone' => $phone,
            'address' => isset($validated['address']) ? trim((string) $validated['address']) : null,
            'channel' => BuyerChannel::from((string) $validated['channel']),
        ]);

        return back()->with('success', 'Mitra pembeli baru berhasil ditambahkan.');
    }

    public function show(Buyer $buyer): Response
    {
        $paidQuery = SalesOrder::query()
            ->where('buyer_id', $buyer->id)
            ->whereIn('status', [OrderStatus::PAID, OrderStatus::SHIPPED]);

        $activeStatuses = [
            OrderStatus::RECEIVED,
            OrderStatus::PROCESSING,
            OrderStatus::NEEDS_REVIEW,
            OrderStatus::AWAITING_BUYER,
            OrderStatus::PENDING_APPROVAL,
            OrderStatus::AWAITING_PAYMENT,
            OrderStatus::WAITING_STOCK,
        ];

        $recentOrders = SalesOrder::query()
            ->where('buyer_id', $buyer->id)
            ->latest('created_at')
            ->limit(15)
            ->get()
            ->map(fn (SalesOrder $order): array => [
                'id' => $order->id,
                'order_code' => $order->order_code,
                'source' => $order->source->value,
                'status' => $order->status->value,
                'total_amount' => $order->total_amount,
                'anomaly_flags' => $order->anomaly_flags ?? [],
                'created_at' => $order->created_at?->toIso8601String(),
            ])->all();

        return Inertia::render('buyers/show', [
            'buyer' => [
                'id' => $buyer->id,
                'store_name' => $buyer->store_name,
                'owner_name' => $buyer->owner_name,
                'phone' => $buyer->phone,
                'address' => $buyer->address,
                'channel' => $buyer->channel->value,
                'last_inbound_at' => $buyer->last_inbound_at?->toIso8601String(),
                'created_at' => $buyer->created_at?->toIso8601String(),
            ],
            'stats' => [
                'paid_total' => (int) (clone $paidQuery)->sum('total_amount'),
                'paid_count' => (int) (clone $paidQuery)->count(),
                'active_count' => SalesOrder::query()->where('buyer_id', $buyer->id)->whereIn('status', $activeStatuses)->count(),
                'pending_approval_count' => SalesOrder::query()->where('buyer_id', $buyer->id)->where('status', OrderStatus::PENDING_APPROVAL)->count(),
                'waiting_stock_count' => SalesOrder::query()->where('buyer_id', $buyer->id)->where('status', OrderStatus::WAITING_STOCK)->count(),
            ],
            'orders' => $recentOrders,
        ]);
    }

    public function update(Request $request, Buyer $buyer): RedirectResponse
    {
        $phone = OrderDecisionService::normalizePhone((string) $request->input('phone', ''));
        $request->merge(['phone' => $phone]);

        $validated = $request->validate([
            'store_name' => ['required', 'string', 'max:255'],
            'owner_name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:30', Rule::unique('buyers', 'phone')->ignore($buyer->id)->whereNull('deleted_at')],
            'address' => ['nullable', 'string', 'max:500'],
            'channel' => ['required', 'string', 'in:WHATSAPP,SIMULATOR'],
        ]);

        $buyer->update([
            'store_name' => trim((string) $validated['store_name']),
            'owner_name' => trim((string) $validated['owner_name']),
            'phone' => $phone,
            'address' => isset($validated['address']) ? trim((string) $validated['address']) : null,
            'channel' => BuyerChannel::from((string) $validated['channel']),
        ]);

        return back()->with('success', "Profil {$buyer->store_name} berhasil diperbarui.");
    }

    public function destroy(Request $request, Buyer $buyer, AuditService $audit): RedirectResponse
    {
        Gate::authorize('delete', $buyer);

        $activeStatuses = [
            OrderStatus::RECEIVED,
            OrderStatus::PROCESSING,
            OrderStatus::NEEDS_REVIEW,
            OrderStatus::AGENT_FAILED,
            OrderStatus::AWAITING_BUYER,
            OrderStatus::PENDING_APPROVAL,
            OrderStatus::AWAITING_PAYMENT,
            OrderStatus::PAID,
            OrderStatus::WAITING_STOCK,
        ];

        if ($buyer->salesOrders()->whereIn('status', $activeStatuses)->exists()) {
            return back()->with('error', "Mitra {$buyer->store_name} tidak dapat dihapus karena masih memiliki pesanan aktif.");
        }

        $buyer->delete();

        /** @var User $actor */
        $actor = $request->user();
        $audit->log(
            $actor,
            'buyer.deleted',
            'buyer',
            $buyer->id,
            ['store_name' => $buyer->store_name, 'phone' => $buyer->phone],
            null,
            "Mitra {$buyer->store_name} dihapus",
        );

        return redirect()
            ->route('buyers.index')
            ->with('success', "Mitra {$buyer->store_name} berhasil dihapus.");
    }
}
