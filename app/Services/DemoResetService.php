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
                Product::query()->delete();
                Buyer::query()->delete();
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

            if (config('queue.default') === 'redis') {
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

            Cache::put(self::COOLDOWN_CACHE_KEY, time(), self::COOLDOWN_SECONDS * 2);
        });

        if ($acquired === false) {
            throw new DomainException('Reset data demo sedang berlangsung. Harap tunggu sebentar.');
        }
    }
}
