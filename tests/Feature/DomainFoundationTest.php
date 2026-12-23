<?php

use App\Enums\AgentRunStatus;
use App\Enums\AgentStepKind;
use App\Enums\AgentStepStatus;
use App\Enums\AgentTrigger;
use App\Enums\AnomalyFlag;
use App\Enums\BuyerChannel;
use App\Enums\InvoiceStatus;
use App\Enums\MessageChannel;
use App\Enums\MessageDirection;
use App\Enums\MessageStatus;
use App\Enums\MessageType;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Enums\ReservationStatus;
use App\Enums\ReservationType;
use App\Enums\ToolTier;
use App\Enums\UserRole;
use App\Models\AgentRun;
use App\Models\AgentStep;
use App\Models\AuditLog;
use App\Models\Buyer;
use App\Models\DeliveryOrder;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Product;
use App\Models\ProductAlias;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;
use App\Models\StockMovement;
use App\Models\StockReservation;
use App\Models\User;
use App\Models\WaMessage;
use Database\Seeders\DemoDataSeeder;
use Illuminate\Support\Facades\Gate;

test('users default to ADMIN role and reject role mass assignment', function () {
    $user = User::factory()->create();
    expect($user->role)->toBe(UserRole::ADMIN)
        ->and($user->isAdmin())->toBeTrue()
        ->and($user->isManager())->toBeFalse();

    $manager = User::factory()->manager()->create();
    expect($manager->role)->toBe(UserRole::MANAGER)
        ->and($manager->isManager())->toBeTrue()
        ->and($manager->isAdmin())->toBeFalse();

    $massAssigned = User::create([
        'name' => 'Test Admin',
        'email' => 'mass-role@example.test',
        'password' => 'password',
        'role' => UserRole::MANAGER->value,
    ]);
    $massAssigned->refresh();

    expect($massAssigned->role)->toBe(UserRole::ADMIN);
});

test('role policies and gates enforce admin vs manager separation', function () {
    $admin = User::factory()->admin()->create();
    $manager = User::factory()->manager()->create();
    $order = SalesOrder::create([
        'order_code' => 'SO-TEST-0001',
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::PENDING_APPROVAL,
    ]);
    $product = Product::create([
        'sku' => 'TEST-SKU-1',
        'name' => 'Produk Uji',
        'unit' => 'dus',
        'on_hand' => 10,
        'min_stock' => 5,
    ]);
    $audit = AuditLog::create([
        'user_id' => $manager->id,
        'action' => 'order.approved',
        'entity_type' => 'sales_order',
        'entity_id' => $order->id,
    ]);

    expect(Gate::forUser($admin)->allows('view', $order))->toBeTrue()
        ->and(Gate::forUser($admin)->allows('approve', $order))->toBeFalse()
        ->and(Gate::forUser($admin)->allows('reject', $order))->toBeFalse()
        ->and(Gate::forUser($admin)->allows('adjustApprovedQty', $order))->toBeFalse()
        ->and(Gate::forUser($admin)->allows('adjustStock', $product))->toBeFalse()
        ->and(Gate::forUser($admin)->allows('viewAny', AuditLog::class))->toBeFalse()
        ->and(Gate::forUser($admin)->allows('view', $audit))->toBeFalse()
        ->and(Gate::forUser($admin)->allows('reset-demo'))->toBeFalse();

    expect(Gate::forUser($manager)->allows('approve', $order))->toBeTrue()
        ->and(Gate::forUser($manager)->allows('reject', $order))->toBeTrue()
        ->and(Gate::forUser($manager)->allows('adjustApprovedQty', $order))->toBeTrue()
        ->and(Gate::forUser($manager)->allows('adjustStock', $product))->toBeTrue()
        ->and(Gate::forUser($manager)->allows('viewAny', AuditLog::class))->toBeTrue()
        ->and(Gate::forUser($manager)->allows('view', $audit))->toBeTrue()
        ->and(Gate::forUser($manager)->allows('reset-demo'))->toBeTrue();

    config()->set('erp.demo_mode', true);
    expect(Gate::forUser($manager)->allows('simulate-payment'))->toBeTrue()
        ->and(Gate::forUser($admin)->allows('simulate-payment'))->toBeFalse();

    config()->set('erp.demo_mode', false);
    expect(Gate::forUser($manager)->allows('simulate-payment'))->toBeFalse();
});

test('product availableQty subtracts only active reservations', function () {
    $product = Product::create([
        'sku' => 'TEST-RES-1',
        'name' => 'Produk Reservasi',
        'unit' => 'dus',
        'on_hand' => 50,
        'min_stock' => 10,
    ]);
    $order = SalesOrder::create([
        'order_code' => 'SO-RES-0001',
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::AWAITING_BUYER,
    ]);
    $item = SalesOrderItem::create([
        'sales_order_id' => $order->id,
        'product_id' => $product->id,
        'raw_name' => $product->name,
        'requested_qty' => 25,
    ]);

    StockReservation::create([
        'sales_order_item_id' => $item->id,
        'product_id' => $product->id,
        'qty' => 12,
        'type' => ReservationType::SOFT,
        'status' => ReservationStatus::ACTIVE,
    ]);
    StockReservation::create([
        'sales_order_item_id' => $item->id,
        'product_id' => $product->id,
        'qty' => 8,
        'type' => ReservationType::HARD,
        'status' => ReservationStatus::ACTIVE,
    ]);
    StockReservation::create([
        'sales_order_item_id' => $item->id,
        'product_id' => $product->id,
        'qty' => 15,
        'type' => ReservationType::HARD,
        'status' => ReservationStatus::CONSUMED,
    ]);
    StockReservation::create([
        'sales_order_item_id' => $item->id,
        'product_id' => $product->id,
        'qty' => 10,
        'type' => ReservationType::SOFT,
        'status' => ReservationStatus::RELEASED,
    ]);

    expect($product->reservedQty())->toBe(20)
        ->and($product->availableQty())->toBe(30);
});

test('sales order relations and anomaly blocking flags work as specified', function () {
    $buyer = Buyer::create([
        'store_name' => 'Toko Uji',
        'owner_name' => 'Pemilik Uji',
        'phone' => '+628009999001',
        'channel' => BuyerChannel::SIMULATOR,
    ]);
    $parent = SalesOrder::create([
        'order_code' => 'SO-REL-0001',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::PAID,
    ]);
    $child = SalesOrder::create([
        'order_code' => 'SO-REL-0002',
        'buyer_id' => $buyer->id,
        'parent_order_id' => $parent->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::WAITING_STOCK,
    ]);
    $invoice = Invoice::create([
        'sales_order_id' => $parent->id,
        'invoice_no' => 'INV-REL-0001',
        'amount' => 100000,
        'status' => InvoiceStatus::PAID,
    ]);
    Payment::create([
        'invoice_id' => $invoice->id,
        'transaction_id' => 'TXN-REL-0001',
        'gross_amount' => 100000,
        'transaction_status' => 'settlement',
    ]);
    DeliveryOrder::create([
        'sales_order_id' => $parent->id,
        'do_no' => 'DO-REL-0001',
        'issued_at' => now(),
    ]);
    $run = AgentRun::create([
        'sales_order_id' => $parent->id,
        'trigger' => AgentTrigger::NEW_ORDER,
        'status' => AgentRunStatus::COMPLETED,
    ]);
    AgentStep::create([
        'agent_run_id' => $run->id,
        'sales_order_id' => $parent->id,
        'step_no' => 1,
        'kind' => AgentStepKind::TOOL_CALL,
        'tool_name' => 'check_warehouse_stock',
        'tool_tier' => ToolTier::READ,
        'status' => AgentStepStatus::SUCCESS,
    ]);
    WaMessage::create([
        'buyer_id' => $buyer->id,
        'sales_order_id' => $parent->id,
        'direction' => MessageDirection::OUT,
        'channel' => MessageChannel::SIMULATOR,
        'type' => MessageType::TEXT,
        'body' => 'Pesanan diterima',
        'status' => MessageStatus::SENT,
    ]);

    expect($child->parentOrder?->id)->toBe($parent->id)
        ->and($parent->backorders)->toHaveCount(1)
        ->and($parent->invoice?->payments)->toHaveCount(1)
        ->and($parent->deliveryOrder)->not->toBeNull()
        ->and($parent->agentRuns)->toHaveCount(1)
        ->and($parent->agentSteps)->toHaveCount(1)
        ->and($parent->waMessages)->toHaveCount(1);

    expect(AnomalyFlag::UNMAPPED_SKU->isBlocking())->toBeTrue()
        ->and(AnomalyFlag::LOW_CONFIDENCE_MATCH->isBlocking())->toBeTrue()
        ->and(AnomalyFlag::UNKNOWN_BUYER->isBlocking())->toBeTrue()
        ->and(AnomalyFlag::PARTIAL_STOCK->isBlocking())->toBeFalse()
        ->and(AnomalyFlag::OUT_OF_STOCK->isBlocking())->toBeFalse()
        ->and(AnomalyFlag::DUPLICATE_ORDER->isBlocking())->toBeFalse()
        ->and(AnomalyFlag::QTY_OUTLIER->isBlocking())->toBeFalse();
});

test('demo data seeder populates calibrated synthetic data idempotently', function () {
    $this->seed(DemoDataSeeder::class);
    $this->seed(DemoDataSeeder::class);

    expect(User::query()->count())->toBe(2)
        ->and(User::query()->where('email', 'manager@bradaziq.test')->firstOrFail()->isManager())->toBeTrue()
        ->and(User::query()->where('email', 'admin@bradaziq.test')->firstOrFail()->isAdmin())->toBeTrue()
        ->and(Buyer::query()->count())->toBe(10)
        ->and(Buyer::query()->where('phone', 'not like', '+62800%')->count())->toBe(0)
        ->and(Product::query()->where('is_active', true)->count())->toBe(30)
        ->and(SalesOrder::query()->where('status', OrderStatus::SHIPPED)->count())->toBe(15);

    $oil = Product::query()->where('sku', 'MYK-BM-2L')->firstOrFail();
    expect($oil->on_hand)->toBe(25)
        ->and(ProductAlias::query()->where('product_id', $oil->id)->where('alias', 'like', '%bunga%')->exists())->toBeFalse();

    $products = Product::query()->with(['priceTiers', 'aliases'])->get();
    foreach ($products as $product) {
        expect($product->priceTiers->count())->toBeGreaterThanOrEqual(3)
            ->and($product->aliases->count())->toBeGreaterThanOrEqual(2);

        $tiers = $product->priceTiers->sortBy('min_qty')->values();
        for ($i = 1; $i < $tiers->count(); $i++) {
            expect($tiers[$i]->min_qty)->toBeGreaterThan($tiers[$i - 1]->min_qty)
                ->and($tiers[$i]->unit_price)->toBeLessThan($tiers[$i - 1]->unit_price);
        }

        $latestMovement = StockMovement::query()
            ->where('product_id', $product->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->firstOrFail();

        expect($latestMovement->balance_after)->toBe($product->on_hand);
    }

    $lowStockCount = Product::query()->whereColumn('on_hand', '<=', 'min_stock')->count();
    expect($lowStockCount)->toBeGreaterThanOrEqual(3);
});
