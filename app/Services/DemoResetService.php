<?php

namespace App\Services;

use App\Models\AgentRun;
use App\Models\AgentStep;
use App\Models\AuditLog;
use App\Models\Buyer;
use App\Models\DeliveryOrder;
use App\Models\GoodsReceipt;
use App\Models\GoodsReceiptItem;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Product;
use App\Models\ProductAlias;
use App\Models\ProductPriceTier;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;
use App\Models\StockMovement;
use App\Models\StockReservation;
use App\Models\User;
use App\Models\WaMessage;
use Database\Seeders\DemoDataSeeder;
use DomainException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Throwable;

class DemoResetService
{
    private const string COOLDOWN_CACHE_KEY = 'erp:demo_reset:last_at';

    private const string LOCK_CACHE_KEY = 'erp:demo_reset:lock';

    private const int COOLDOWN_SECONDS = 60;

    public function __construct(private AuditService $audit) {}

    public function reset(User $manager): void
    {
        if (! $manager->isManager()) {
            throw new DomainException('Hanya Manajer yang dapat mereset data demo.');
        }

        $acquired = Cache::lock(self::LOCK_CACHE_KEY, self::COOLDOWN_SECONDS)->get(function () use ($manager): void {
            $lastResetAt = Cache::get(self::COOLDOWN_CACHE_KEY);
            if (is_int($lastResetAt)) {
                $elapsed = time() - $lastResetAt;
                if ($elapsed < self::COOLDOWN_SECONDS) {
                    $remaining = self::COOLDOWN_SECONDS - $elapsed;
                    throw new DomainException("Harap tunggu {$remaining} detik sebelum mereset data demo lagi.");
                }
            }

            DB::transaction(function () use ($manager): void {
                AgentStep::query()->delete();
                AgentRun::query()->delete();
                WaMessage::query()->delete();
                Payment::query()->delete();
                Invoice::query()->delete();
                DeliveryOrder::query()->delete();
                StockReservation::query()->delete();
                StockMovement::query()->delete();
                GoodsReceiptItem::query()->delete();
                GoodsReceipt::query()->delete();
                SalesOrderItem::query()->delete();
                SalesOrder::query()->whereNotNull('parent_order_id')->update(['parent_order_id' => null]);
                SalesOrder::query()->delete();
                ProductAlias::query()->delete();
                ProductPriceTier::query()->delete();
                Product::withTrashed()->forceDelete();
                Buyer::withTrashed()->forceDelete();
                AuditLog::query()->delete();

                if (Schema::hasTable('jobs')) {
                    DB::table('jobs')->delete();
                }

                if (Schema::hasTable('failed_jobs')) {
                    DB::table('failed_jobs')->delete();
                }

                app(DemoDataSeeder::class)->run();

                $this->audit->log(
                    $manager,
                    'demo.reset',
                    'system',
                    0,
                    null,
                    ['reset_by' => $manager->email],
                    'Reset data demo oleh Manajer',
                );
            });

            Storage::disk('local')->deleteDirectory('documents');
            Storage::disk('local')->deleteDirectory('po');

            $this->clearRedisQueues();

            Cache::put(self::COOLDOWN_CACHE_KEY, time(), self::COOLDOWN_SECONDS * 2);
        });

        if ($acquired === false) {
            throw new DomainException('Reset data demo sedang berlangsung. Harap tunggu sebentar.');
        }
    }

    /**
     * Clear all orders, approval queue, agent logs, WA messages, invoices/payments/DOs,
     * reservations, order-linked stock movements, and queued jobs while preserving master data.
     *
     * @return array{orders_deleted: int, queue_jobs_deleted: int}
     */
    public function clearOrdersAndQueue(User $manager): array
    {
        if (! $manager->isManager()) {
            throw new DomainException('Hanya Manajer yang dapat mereset pesanan dan antrean.');
        }

        /** @var array{orders_deleted: int, queue_jobs_deleted: int}|false $result */
        $result = Cache::lock(self::LOCK_CACHE_KEY, self::COOLDOWN_SECONDS)->get(function () use ($manager): array {
            $summary = DB::transaction(function () use ($manager): array {
                $ordersDeleted = SalesOrder::query()->count();

                AgentStep::query()->delete();
                AgentRun::query()->delete();
                WaMessage::query()->delete();
                Payment::query()->delete();
                Invoice::query()->delete();
                DeliveryOrder::query()->delete();
                StockReservation::query()->delete();

                $salesOrderMovements = StockMovement::query()
                    ->where('ref_type', 'sales_order')
                    ->selectRaw('product_id, SUM(qty) as net_qty')
                    ->groupBy('product_id')
                    ->pluck('net_qty', 'product_id');

                if ($salesOrderMovements->isNotEmpty()) {
                    $productIds = $salesOrderMovements->keys()->map(fn ($id): int => (int) $id)->sort()->values()->all();
                    $products = Product::withTrashed()
                        ->whereIn('id', $productIds)
                        ->orderBy('id')
                        ->lockForUpdate()
                        ->get();

                    foreach ($products as $product) {
                        $netQty = (int) ($salesOrderMovements[$product->id] ?? 0);
                        if ($netQty !== 0) {
                            $product->on_hand = max(0, $product->on_hand - $netQty);
                            $product->save();
                        }
                    }
                }

                StockMovement::query()->where('ref_type', 'sales_order')->delete();
                SalesOrderItem::query()->delete();
                SalesOrder::query()->whereNotNull('parent_order_id')->update(['parent_order_id' => null]);
                SalesOrder::query()->delete();

                $jobsDeleted = 0;

                if (Schema::hasTable('jobs')) {
                    $jobsDeleted += DB::table('jobs')->delete();
                }

                if (Schema::hasTable('failed_jobs')) {
                    $jobsDeleted += DB::table('failed_jobs')->delete();
                }

                $this->audit->log(
                    $manager,
                    'demo.clear_orders',
                    'system',
                    0,
                    null,
                    [
                        'cleared_by' => $manager->email,
                        'orders_deleted' => $ordersDeleted,
                        'queue_jobs_deleted' => $jobsDeleted,
                    ],
                    'Reset pesanan dan antrean oleh Manajer',
                );

                return [
                    'orders_deleted' => $ordersDeleted,
                    'queue_jobs_deleted' => $jobsDeleted,
                ];
            });

            Storage::disk('local')->deleteDirectory('documents');
            Storage::disk('local')->deleteDirectory('po');

            $this->clearRedisQueues();

            return $summary;
        });

        if ($result === false) {
            throw new DomainException('Proses reset sedang berlangsung. Harap tunggu sebentar.');
        }

        return $result;
    }

    private function clearRedisQueues(): void
    {
        if (config('queue.default') !== 'redis') {
            return;
        }

        foreach (['agent', 'default'] as $queueName) {
            try {
                Artisan::call('queue:clear', [
                    'connection' => 'redis',
                    '--queue' => $queueName,
                    '--force' => true,
                ]);
            } catch (Throwable) {
                // Ignore Redis flush failures during reset if broker is unreachable.
            }
        }
    }
}
