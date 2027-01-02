<?php

namespace App\Http\Controllers;

use App\Enums\AliasSource;
use App\Enums\OrderStatus;
use App\Models\Product;
use App\Models\ProductAlias;
use App\Models\ProductPriceTier;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('q', ''));
        $status = (string) $request->query('status', 'all');

        $query = Product::query()
            ->with(['priceTiers' => fn ($q) => $q->orderBy('min_qty'), 'aliases'])
            ->orderBy('name');

        if ($search !== '') {
            $like = '%'.mb_strtolower($search).'%';
            $query->where(function ($q) use ($like): void {
                $q->whereRaw('LOWER(sku) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(name) LIKE ?', [$like])
                    ->orWhereHas('aliases', fn ($aq) => $aq->whereRaw('LOWER(alias) LIKE ?', [$like]));
            });
        }

        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'inactive') {
            $query->where('is_active', false);
        }

        $products = $query->paginate(200)->withQueryString()->through(function (Product $product): array {
            $firstTier = $product->priceTiers->first();

            return [
                'id' => $product->id,
                'sku' => $product->sku,
                'name' => $product->name,
                'unit' => $product->unit,
                'on_hand' => $product->on_hand,
                'min_stock' => $product->min_stock,
                'is_active' => $product->is_active,
                'base_price' => $firstTier->unit_price ?? 0,
                'tiers_count' => $product->priceTiers->count(),
                'aliases' => $product->aliases->pluck('alias')->values()->all(),
            ];
        });

        return Inertia::render('products/index', [
            'products' => $products,
            'filters' => [
                'q' => $search,
                'status' => $status,
            ],
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('products/form', [
            'product' => null,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $this->validateProduct($request);

        DB::transaction(function () use ($validated): void {
            $product = Product::create([
                'sku' => strtoupper(trim((string) $validated['sku'])),
                'name' => trim((string) $validated['name']),
                'unit' => trim((string) $validated['unit']),
                'on_hand' => (int) $validated['on_hand'],
                'min_stock' => (int) $validated['min_stock'],
                'is_active' => (bool) $validated['is_active'],
            ]);

            $this->syncTiersAndAliases($product, $validated['tiers'], $validated['aliases'] ?? []);
        });

        return redirect()
            ->route('products.index')
            ->with('success', 'Produk baru berhasil ditambahkan.');
    }

    public function edit(Product $product): Response
    {
        $product->load(['priceTiers' => fn ($q) => $q->orderBy('min_qty'), 'aliases']);

        return Inertia::render('products/form', [
            'product' => [
                'id' => $product->id,
                'sku' => $product->sku,
                'name' => $product->name,
                'unit' => $product->unit,
                'on_hand' => $product->on_hand,
                'min_stock' => $product->min_stock,
                'is_active' => $product->is_active,
                'tiers' => $product->priceTiers->map(fn (ProductPriceTier $tier): array => [
                    'min_qty' => $tier->min_qty,
                    'unit_price' => $tier->unit_price,
                ])->values()->all(),
                'aliases' => $product->aliases->pluck('alias')->values()->all(),
            ],
        ]);
    }

    public function update(Request $request, Product $product): RedirectResponse
    {
        $validated = $this->validateProduct($request, $product);

        DB::transaction(function () use ($product, $validated): void {
            $product->update([
                'sku' => strtoupper(trim((string) $validated['sku'])),
                'name' => trim((string) $validated['name']),
                'unit' => trim((string) $validated['unit']),
                'min_stock' => (int) $validated['min_stock'],
                'is_active' => (bool) $validated['is_active'],
            ]);

            $this->syncTiersAndAliases($product, $validated['tiers'], $validated['aliases'] ?? []);
        });

        return redirect()
            ->route('products.index')
            ->with('success', "Produk {$product->name} berhasil diperbarui.");
    }

    public function destroy(Request $request, Product $product, AuditService $audit): RedirectResponse
    {
        Gate::authorize('delete', $product);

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

        $hasActiveOrders = $product->salesOrderItems()
            ->whereHas('salesOrder', fn ($q) => $q->whereIn('status', $activeStatuses))
            ->exists();

        if ($product->activeReservations()->exists() || $hasActiveOrders) {
            return back()->with('error', "Produk {$product->name} tidak dapat dihapus karena masih digunakan pada pesanan aktif atau memiliki stok terpesan.");
        }

        /** @var User $actor */
        $actor = $request->user();
        $wasActive = $product->is_active;

        DB::transaction(function () use ($product, $audit, $actor, $wasActive): void {
            $product->is_active = false;
            $product->save();
            $product->delete();

            $audit->log(
                $actor,
                'product.deleted',
                'product',
                $product->id,
                ['sku' => $product->sku, 'name' => $product->name, 'is_active' => $wasActive],
                ['is_active' => false],
                "Produk {$product->name} dihapus",
            );
        });

        return redirect()
            ->route('products.index')
            ->with('success', "Produk {$product->name} berhasil dihapus.");
    }

    /**
     * @return array<string, mixed>
     */
    private function validateProduct(Request $request, ?Product $product = null): array
    {
        $rules = [
            'sku' => [
                'required',
                'string',
                'max:64',
                Rule::unique('products', 'sku')->ignore($product?->id)->whereNull('deleted_at'),
            ],
            'name' => ['required', 'string', 'max:255'],
            'unit' => ['required', 'string', 'max:32'],
            'min_stock' => ['required', 'integer', 'min:0'],
            'is_active' => ['required', 'boolean'],
            'tiers' => ['required', 'array', 'min:1'],
            'tiers.*.min_qty' => ['required', 'integer', 'min:1', 'distinct'],
            'tiers.*.unit_price' => ['required', 'integer', 'min:1'],
            'aliases' => ['nullable', 'array'],
            'aliases.*' => ['required', 'string', 'max:120'],
        ];

        if ($product === null) {
            $rules['on_hand'] = ['required', 'integer', 'min:0'];
        }

        return $request->validate($rules);
    }

    /**
     * @param  array<int, array{min_qty: int|string, unit_price: int|string}>  $tiers
     * @param  array<int, string>  $aliases
     */
    private function syncTiersAndAliases(Product $product, array $tiers, array $aliases): void
    {
        usort($tiers, fn (array $a, array $b): int => (int) $a['min_qty'] <=> (int) $b['min_qty']);

        $product->priceTiers()->delete();
        foreach ($tiers as $tier) {
            ProductPriceTier::create([
                'product_id' => $product->id,
                'min_qty' => (int) $tier['min_qty'],
                'unit_price' => (int) $tier['unit_price'],
            ]);
        }

        $normalized = [];
        foreach ($aliases as $alias) {
            $clean = mb_strtolower(trim($alias));
            if ($clean !== '') {
                $normalized[] = $clean;
            }
        }
        $normalized = array_values(array_unique($normalized));

        $existing = $product->aliases()->get()->keyBy(fn (ProductAlias $a): string => mb_strtolower($a->alias));
        $product->aliases()->whereNotIn('alias', $normalized)->delete();

        foreach ($normalized as $alias) {
            if (! $existing->has($alias)) {
                ProductAlias::create([
                    'product_id' => $product->id,
                    'alias' => $alias,
                    'source' => AliasSource::MANUAL,
                ]);
            }
        }
    }
}
