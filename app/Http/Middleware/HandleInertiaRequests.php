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
            'name' => config('app.name', 'NusaSupply ERP'),
            'demoMode' => (bool) config('erp.demo_mode'),
            'auth' => [
                'user' => $user,
            ],
            'flash' => [
                'success' => fn (): ?string => $request->session()->get('success'),
                'error' => fn (): ?string => $request->session()->get('error'),
            ],
            'navCounts' => $user !== null ? fn (): array => [
                'pendingApproval' => SalesOrder::query()->where('status', OrderStatus::PENDING_APPROVAL)->count(),
                'lowStock' => Product::query()->where('is_active', true)->whereColumn('on_hand', '<=', 'min_stock')->count(),
                'activeAgents' => SalesOrder::query()->whereIn('status', [OrderStatus::RECEIVED, OrderStatus::PROCESSING])->count(),
                'waitingBackorders' => SalesOrder::query()->where('status', OrderStatus::WAITING_STOCK)->count(),
            ] : null,
            'buyersQuickList' => $user !== null
                ? fn () => Buyer::query()->orderBy('store_name')->get(['id', 'store_name', 'phone'])
                : [],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }
}
