<?php

namespace App\Http\Middleware;

use App\Enums\OrderStatus;
use App\Models\Buyer;
use App\Models\Product;
use App\Models\SalesOrder;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'name' => config('app.name', 'PasokIN ERP'),
            'demoMode' => (bool) config('erp.demo_mode'),
            'auth' => [
                'user' => $user,
            ],
            'flash' => [
                'success' => fn (): ?string => $request->session()->get('success'),
                'error' => fn (): ?string => $request->session()->get('error'),
            ],
            'navCounts' => $user !== null ? function (): array {
                $orderCounts = SalesOrder::query()
                    ->selectRaw('status, COUNT(*) as aggregate')
                    ->whereIn('status', [
                        OrderStatus::PENDING_APPROVAL,
                        OrderStatus::RECEIVED,
                        OrderStatus::PROCESSING,
                        OrderStatus::WAITING_STOCK,
                        OrderStatus::NEEDS_REVIEW,
                        OrderStatus::AGENT_FAILED,
                        OrderStatus::PAID,
                    ])
                    ->groupBy('status')
                    ->pluck('aggregate', 'status');

                $count = fn (OrderStatus $status): int => (int) ($orderCounts[$status->value] ?? 0);

                return [
                    'pendingApproval' => $count(OrderStatus::PENDING_APPROVAL),
                    'lowStock' => Product::query()->where('is_active', true)->whereColumn('on_hand', '<=', 'min_stock')->count(),
                    'activeAgents' => $count(OrderStatus::RECEIVED) + $count(OrderStatus::PROCESSING),
                    'waitingBackorders' => $count(OrderStatus::WAITING_STOCK),
                    'ordersActionNeeded' => $count(OrderStatus::NEEDS_REVIEW)
                        + $count(OrderStatus::PAID)
                        + $count(OrderStatus::WAITING_STOCK)
                        + $count(OrderStatus::AGENT_FAILED),
                ];
            } : null,
            'buyersQuickList' => $user !== null
                ? fn () => Buyer::query()->orderBy('store_name')->get(['id', 'store_name', 'phone'])
                : [],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }
}
