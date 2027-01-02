<?php

use App\Enums\AgentTrigger;
use App\Enums\BuyerChannel;
use App\Enums\MessageChannel;
use App\Enums\MessageDirection;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Jobs\RunFulfillmentAgent;
use App\Models\AgentRun;
use App\Models\AgentStep;
use App\Models\AuditLog;
use App\Models\Buyer;
use App\Models\DeliveryOrder;
use App\Models\GoodsReceipt;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;
use App\Models\StockMovement;
use App\Models\StockReservation;
use App\Models\User;
use App\Models\WaMessage;
use App\Services\Agent\FulfillmentAgentOrchestrator;
use App\Services\FulfillmentService;
use App\Services\InboundMessageRouter;
use App\Services\InventoryService;
use App\Services\MidtransService;
use App\Services\PdfDocumentService;
use App\Services\WhatsAppService;
use Database\Seeders\DemoDataSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed(DemoDataSeeder::class);
    Storage::fake('local');
    config()->set('erp.demo_mode', true);
    config()->set('services.meta_wa.verify_token', 'verify-secret-123');
    config()->set('services.meta_wa.app_secret', 'meta-hmac-secret');
    config()->set('services.midtrans.server_key', 'SB-Mid-server-testkey');
});

test('meta whatsapp webhook verifies token, rejects bad HMAC signature with 401, and accepts valid message', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $this->get('/webhooks/whatsapp?hub_mode=subscribe&hub_verify_token=verify-secret-123&hub_challenge=challenge-ok')
        ->assertOk()
        ->assertSee('challenge-ok');

    $this->get('/webhooks/whatsapp?hub_mode=subscribe&hub_verify_token=wrong&hub_challenge=no')
        ->assertForbidden();

    $buyer = Buyer::query()->firstOrFail();
    $payload = json_encode([
        'entry' => [[
            'changes' => [[
                'value' => [
                    'messages' => [[
                        'id' => 'wamid.test.001',
                        'from' => ltrim($buyer->phone, '+'),
                        'type' => 'text',
                        'text' => ['body' => 'Pesan 10 dus indomie goreng'],
                    ]],
                ],
            ]],
        ]],
    ]);

    $this->call(
        'POST',
        '/webhooks/whatsapp',
        [],
        [],
        [],
        ['CONTENT_TYPE' => 'application/json', 'HTTP_X_HUB_SIGNATURE_256' => 'sha256=bad'],
        (string) $payload,
    )->assertStatus(401);

    $validSig = 'sha256='.hash_hmac('sha256', (string) $payload, 'meta-hmac-secret');
    $this->call(
        'POST',
        '/webhooks/whatsapp',
        [],
        [],
        [],
        ['CONTENT_TYPE' => 'application/json', 'HTTP_X_HUB_SIGNATURE_256' => $validSig],
        (string) $payload,
    )->assertOk()->assertJson(['ok' => true]);

    Bus::assertDispatched(RunFulfillmentAgent::class, 1);
});

test('midtrans webhook rejects invalid signature with 401 and settles valid order', function () {
    $buyer = Buyer::query()->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();

    $order = SalesOrder::create([
        'order_code' => 'SO-WH-0001',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::AWAITING_PAYMENT,
        'revision' => 1,
        'total_amount' => 1160000,
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $order->id,
        'product_id' => $indomie->id,
        'raw_name' => $indomie->name,
        'requested_qty' => 10,
        'fulfillable_qty' => 10,
        'approved_qty' => 10,
        'backorder_qty' => 0,
        'unit_price' => 116000,
        'subtotal' => 1160000,
    ]);
    app(InventoryService::class)->createSoftReservations($order->fresh());
    app(InventoryService::class)->promoteSoftToHardReservations($order->fresh());

    $invoice = Invoice::create([
        'sales_order_id' => $order->id,
        'invoice_no' => 'INV-WH-0001',
        'amount' => 1160000,
        'status' => 'UNPAID',
        'expires_at' => now()->addHours(24),
    ]);

    $this->postJson('/webhooks/midtrans', [
        'order_id' => $invoice->invoice_no,
        'status_code' => '200',
        'gross_amount' => '1160000.00',
        'signature_key' => 'invalid-signature',
    ])->assertStatus(401);

    $validSig = hash('sha512', $invoice->invoice_no.'200'.'1160000.00'.'SB-Mid-server-testkey');
    Http::fake([
        'api.sandbox.midtrans.com/v2/INV-WH-0001/status' => Http::response([
            'transaction_id' => 'MID-WH-TX-01',
            'order_id' => $invoice->invoice_no,
            'payment_type' => 'bank_transfer',
            'gross_amount' => '1160000.00',
            'transaction_status' => 'settlement',
        ]),
    ]);

    $this->postJson('/webhooks/midtrans', [
        'order_id' => $invoice->invoice_no,
        'status_code' => '200',
        'gross_amount' => '1160000.00',
        'signature_key' => $validSig,
        'transaction_id' => 'MID-WH-TX-01',
        'transaction_status' => 'settlement',
    ])->assertOk()->assertJson(['ok' => true]);

    expect($order->fresh()->status)->toBe(OrderStatus::PAID);
});

test('all authenticated ERP pages render and RBAC blocks Admin from Manager-only actions (AC-03)', function () {
    $admin = User::query()->where('email', 'admin@bradaziq.test')->firstOrFail();
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();

    $order = SalesOrder::create([
        'order_code' => 'SO-RBAC-0001',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::PENDING_APPROVAL,
        'revision' => 1,
        'total_amount' => 1160000,
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $order->id,
        'product_id' => $indomie->id,
        'raw_name' => $indomie->name,
        'requested_qty' => 10,
        'fulfillable_qty' => 10,
        'backorder_qty' => 0,
        'unit_price' => 116000,
        'subtotal' => 1160000,
    ]);
    app(InventoryService::class)->createSoftReservations($order->fresh());

    $this->actingAs($admin);
    foreach (['/dashboard', '/orders', '/approvals', "/orders/{$order->id}", '/simulator', '/inventory', '/products', '/buyers', "/buyers/{$buyer->id}"] as $url) {
        $this->get($url)->assertOk();
    }

    $this->get('/audit-logs')->assertForbidden();
    $this->get('/demo-settings')->assertForbidden();
    $this->post('/demo/clear-orders')->assertForbidden();
    $this->post('/demo/reset')->assertForbidden();
    $this->post("/orders/{$order->id}/approve")->assertForbidden();
    $this->post("/orders/{$order->id}/reject", ['reason' => 'No'])->assertForbidden();
    $this->post("/inventory/products/{$indomie->id}/adjust", ['delta_qty' => 5, 'reason' => 'No'])->assertForbidden();

    $this->actingAs($manager);
    $this->get('/audit-logs')->assertOk();
    $this->get('/demo-settings')->assertOk();
    $this->post("/orders/{$order->id}/approve")->assertRedirect();
    expect($order->fresh()->status)->toBe(OrderStatus::AWAITING_PAYMENT);

    $this->get('/audit-logs/export')->assertOk()->assertHeader('content-type', 'text/csv; charset=UTF-8');
    expect(AuditLog::query()->count())->toBeGreaterThan(0);
});

test('manual PO upload, paste, simulator messages, goods receipt, product CRUD, and buyer CRUD work end-to-end', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $admin = User::query()->where('email', 'admin@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $oil = Product::query()->where('sku', 'MYK-BM-2L')->firstOrFail();

    $this->actingAs($admin);

    $this->post('/orders/paste', [
        'buyer_id' => $buyer->id,
        'raw_text' => 'Pesan 10 dus indomie goreng',
    ])->assertRedirect();

    $this->post('/orders/upload', [
        'buyer_id' => $buyer->id,
        'file' => UploadedFile::fake()->create('po.pdf', 100, 'application/pdf'),
    ])->assertRedirect();

    $this->post("/simulator/{$buyer->id}/messages", [
        'text' => 'Pesan 5 dus indomie',
    ])->assertRedirect("/simulator?buyer={$buyer->id}");

    Bus::assertDispatched(RunFulfillmentAgent::class, 3);

    $oilBefore = $oil->on_hand;
    $this->post('/goods-receipts', [
        'ref_no' => 'GR-TEST-001',
        'supplier_name' => 'PT Pemasok Uji',
        'items' => [['product_id' => $oil->id, 'qty' => 20]],
    ])->assertRedirect();
    expect($oil->fresh()->on_hand)->toBe($oilBefore + 20);

    $this->post('/products', [
        'sku' => 'TST-NEW-01',
        'name' => 'Produk Uji Baru',
        'unit' => 'dus',
        'on_hand' => 15,
        'min_stock' => 5,
        'is_active' => true,
        'tiers' => [
            ['min_qty' => 1, 'unit_price' => 50000],
            ['min_qty' => 10, 'unit_price' => 45000],
        ],
        'aliases' => ['produk uji', 'tst baru'],
    ])->assertRedirect('/products');
    expect(Product::query()->where('sku', 'TST-NEW-01')->exists())->toBeTrue();

    $this->post('/buyers', [
        'store_name' => 'Toko Baru Test',
        'owner_name' => 'Hendra',
        'phone' => '081200009999',
        'channel' => 'SIMULATOR',
    ])->assertRedirect();
    expect(Buyer::query()->where('phone', '+6281200009999')->exists())->toBeTrue();
});

test('midtrans webhook rejects mismatched gross_amount with 422 and leaves order unpaid', function () {
    $buyer = Buyer::query()->firstOrFail();
    $order = SalesOrder::create([
        'order_code' => 'SO-WH-AMT-01',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::AWAITING_PAYMENT,
        'revision' => 1,
        'total_amount' => 1160000,
    ]);
    $invoice = Invoice::create([
        'sales_order_id' => $order->id,
        'invoice_no' => 'INV-WH-AMT-01',
        'amount' => 1160000,
        'status' => 'UNPAID',
        'expires_at' => now()->addHours(24),
    ]);

    $badAmount = '10000.00';
    $validSig = hash('sha512', $invoice->invoice_no.'200'.$badAmount.'SB-Mid-server-testkey');
    Http::fake([
        'api.sandbox.midtrans.com/v2/INV-WH-AMT-01/status' => Http::response([
            'transaction_id' => 'MID-WH-BAD-AMT',
            'order_id' => $invoice->invoice_no,
            'payment_type' => 'bank_transfer',
            'gross_amount' => $badAmount,
            'currency' => 'IDR',
            'transaction_status' => 'settlement',
        ]),
    ]);

    $this->postJson('/webhooks/midtrans', [
        'order_id' => $invoice->invoice_no,
        'status_code' => '200',
        'gross_amount' => $badAmount,
        'signature_key' => $validSig,
        'transaction_id' => 'MID-WH-BAD-AMT',
        'transaction_status' => 'settlement',
    ])->assertStatus(422)->assertJson(['ok' => false]);

    expect($order->fresh()->status)->toBe(OrderStatus::AWAITING_PAYMENT)
        ->and($invoice->fresh()->status->value)->toBe('UNPAID');
});

test('rerun endpoint and orchestrator reject non-rerunnable order statuses', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->firstOrFail();

    $paidOrder = SalesOrder::create([
        'order_code' => 'SO-NO-RERUN-01',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::PAID,
        'revision' => 1,
        'total_amount' => 500000,
    ]);
    $pendingOrder = SalesOrder::create([
        'order_code' => 'SO-NO-RERUN-02',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::PENDING_APPROVAL,
        'revision' => 1,
        'total_amount' => 500000,
    ]);

    $this->actingAs($manager);
    $this->post("/orders/{$paidOrder->id}/rerun")
        ->assertRedirect()
        ->assertSessionHas('error');
    $this->post("/orders/{$pendingOrder->id}/rerun")
        ->assertRedirect()
        ->assertSessionHas('error');

    Bus::assertNotDispatched(RunFulfillmentAgent::class);

    expect(fn () => app(FulfillmentAgentOrchestrator::class)->run($paidOrder, AgentTrigger::RERUN))
        ->toThrow(DomainException::class);

    $failedOrder = SalesOrder::create([
        'order_code' => 'SO-RERUN-FAIL-01',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::AGENT_FAILED,
        'revision' => 1,
        'total_amount' => 0,
    ]);

    $this->get("/orders/{$failedOrder->id}")->assertOk();
    $this->post("/orders/{$failedOrder->id}/rerun")
        ->assertRedirect()
        ->assertSessionHas('success');

    Bus::assertDispatched(
        RunFulfillmentAgent::class,
        fn (RunFulfillmentAgent $job): bool => $job->salesOrderId === $failedOrder->id && $job->trigger === AgentTrigger::RERUN,
    );
});

test('signed PDF download works behind HTTPS reverse proxy headers', function () {
    $buyer = Buyer::query()->firstOrFail();
    $order = SalesOrder::create([
        'order_code' => 'SO-PROXY-01',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::AWAITING_PAYMENT,
        'revision' => 1,
        'total_amount' => 100000,
    ]);
    $invoice = Invoice::create([
        'sales_order_id' => $order->id,
        'invoice_no' => 'INV-PROXY-01',
        'amount' => 100000,
        'status' => 'UNPAID',
        'pdf_path' => 'documents/inv-proxy-01.pdf',
        'expires_at' => now()->addHours(24),
    ]);
    Storage::disk('local')->put('documents/inv-proxy-01.pdf', '%PDF-1.4 fake');

    URL::forceRootUrl('https://demo.example.com');
    URL::forceScheme('https');

    try {
        $signedUrl = URL::temporarySignedRoute(
            'documents.invoice',
            now()->addDay(),
            ['invoice' => $invoice->id],
        );

        $pathAndQuery = parse_url($signedUrl, PHP_URL_PATH).'?'.parse_url($signedUrl, PHP_URL_QUERY);

        // Simulate Caddy terminating TLS and forwarding plain HTTP + X-Forwarded-* headers to PHP-FPM.
        $this->withServerVariables([
            'HTTP_X_FORWARDED_PROTO' => 'https',
            'HTTP_X_FORWARDED_HOST' => 'demo.example.com',
            'HTTP_HOST' => 'demo.example.com',
            'REMOTE_ADDR' => '172.18.0.10',
        ])->get('http://demo.example.com'.$pathAndQuery)
            ->assertOk()
            ->assertHeader('content-type', 'application/pdf');
    } finally {
        URL::forceRootUrl(null);
        URL::forceScheme(null);
    }
});

test('search is case-insensitive across all ERP lists and audit log CSV filters by actor name', function () {
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();

    SalesOrder::create([
        'order_code' => 'SO-CASE-9001',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::PENDING_APPROVAL,
        'revision' => 1,
        'total_amount' => 100000,
    ]);

    AuditLog::create([
        'user_id' => $manager->id,
        'action' => 'order.approved',
        'entity_type' => 'sales_order',
        'entity_id' => 1,
        'reason' => 'Disetujui Manajer',
    ]);

    $this->actingAs($manager);

    $this->get('/orders?q=so-case')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->has('orders.data', 1));

    $this->get('/orders?q=sumber%20rejeki')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('orders.data.0.order_code', 'SO-CASE-9001')
            ->where('orders.data.0.buyer_name', 'Toko Sumber Rejeki'));

    $this->get('/products?q=indomie')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('products.data.0.sku', 'IND-GRG-40'));

    $this->get('/inventory?q=ind-grg')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('products.0.sku', 'IND-GRG-40'));

    $this->get('/buyers?q=sumber')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('buyers.data.0.store_name', 'Toko Sumber Rejeki'));

    $actorQuery = mb_strtolower($manager->name);
    $this->get('/audit-logs?q='.urlencode($actorQuery))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->has('logs.data', 1));

    $csvResponse = $this->get('/audit-logs/export?q='.urlencode($actorQuery));
    $csvResponse->assertOk();
    expect($csvResponse->streamedContent())->toContain('order.approved');
});

test('payment settlement and demo simulation reject expired orders without deducting stock', function () {
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->firstOrFail();
    $product = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $initialOnHand = $product->on_hand;

    $order = SalesOrder::create([
        'order_code' => 'SO-EXP-PAY-01',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::EXPIRED,
        'revision' => 1,
        'total_amount' => 100000,
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $order->id,
        'product_id' => $product->id,
        'raw_name' => $product->name,
        'requested_qty' => 5,
        'fulfillable_qty' => 5,
        'backorder_qty' => 0,
        'approved_qty' => 5,
        'unit_price' => 20000,
        'subtotal' => 100000,
    ]);
    $invoice = Invoice::create([
        'sales_order_id' => $order->id,
        'invoice_no' => 'INV-EXP-PAY-01',
        'amount' => 100000,
        'status' => 'EXPIRED',
        'expires_at' => now()->subHour(),
    ]);

    $this->actingAs($manager)
        ->post("/orders/{$order->id}/simulate-payment")
        ->assertRedirect()
        ->assertSessionHas('error');

    expect(fn () => app(FulfillmentService::class)->settleInvoicePayment(
        $invoice,
        'MID-LATE-01',
        'bank_transfer',
        100000,
        'settlement',
    ))->toThrow(DomainException::class);

    expect($order->fresh()->status)->toBe(OrderStatus::EXPIRED)
        ->and($product->fresh()->on_hand)->toBe($initialOnHand);
});

test('protected demo accounts cannot be modified or deleted while demo mode is enabled', function () {
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();

    $this->actingAs($manager)
        ->patch(route('profile.update'), [
            'name' => 'Hacked Name',
            'email' => 'hacked@example.com',
        ])
        ->assertForbidden();

    $this->actingAs($manager)
        ->delete(route('profile.destroy'), [
            'password' => 'password',
        ])
        ->assertForbidden();

    $this->actingAs($manager)
        ->put(route('user-password.update'), [
            'current_password' => 'password',
            'password' => 'new-password-123',
            'password_confirmation' => 'new-password-123',
        ])
        ->assertForbidden();

    expect($manager->fresh())->not->toBeNull()
        ->and($manager->fresh()->email)->toBe('manager@bradaziq.test');
});

test('meta whatsapp webhook ignores non-text and non-interactive messages without creating orders', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->firstOrFail();
    $initialCount = SalesOrder::query()->count();

    $payload = json_encode([
        'entry' => [[
            'changes' => [[
                'value' => [
                    'messages' => [[
                        'id' => 'wamid.reaction-001',
                        'from' => ltrim($buyer->phone, '+'),
                        'type' => 'reaction',
                        'reaction' => ['message_id' => 'wamid.prev', 'emoji' => 'ok'],
                    ]],
                ],
            ]],
        ]],
    ]);

    $sig = 'sha256='.hash_hmac('sha256', (string) $payload, 'meta-hmac-secret');

    $this->call(
        'POST',
        '/webhooks/whatsapp',
        [],
        [],
        [],
        ['CONTENT_TYPE' => 'application/json', 'HTTP_X_HUB_SIGNATURE_256' => $sig],
        (string) $payload,
    )->assertOk()->assertJson(['ok' => true]);

    expect(SalesOrder::query()->count())->toBe($initialCount);
    Bus::assertNotDispatched(RunFulfillmentAgent::class);
});

test('dashboard reports total lowStockCount even when more than 5 products are low stock', function () {
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();

    Product::query()->update(['on_hand' => 1, 'min_stock' => 10, 'is_active' => true]);
    $totalLow = Product::query()->where('is_active', true)->whereColumn('on_hand', '<=', 'min_stock')->count();
    expect($totalLow)->toBeGreaterThan(5);

    $this->actingAs($manager)
        ->get('/dashboard')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('lowStockCount', $totalLow)
            ->has('lowStockProducts', min($totalLow, 100)));
});

test('baileys webhook checks secret, dispatches new orders, and resolves exact option replies deterministically', function () {
    Bus::fake([RunFulfillmentAgent::class]);
    config()->set('services.baileys.secret', 'test-baileys-secret');

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();

    $this->postJson('/webhooks/baileys', [
        'from' => ltrim($buyer->phone, '+'),
        'text' => 'Pesan 10 indomie goreng',
    ])->assertUnauthorized();

    $this->withHeader('X-Baileys-Secret', 'test-baileys-secret')
        ->postJson('/webhooks/baileys', [
            'from' => ltrim($buyer->phone, '+'),
            'text' => 'Pesan 10 indomie goreng',
            'message_id' => 'BAE-NEW-001',
        ])
        ->assertOk()
        ->assertJson(['ok' => true]);

    Bus::assertDispatched(
        RunFulfillmentAgent::class,
        fn (RunFulfillmentAgent $job): bool => $job->trigger === AgentTrigger::NEW_ORDER,
    );

    Bus::fake([RunFulfillmentAgent::class]);
    $awaiting = SalesOrder::create([
        'order_code' => 'SO-BAE-WAIT-01',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::WA_WEBHOOK,
        'status' => OrderStatus::AWAITING_BUYER,
        'revision' => 1,
        'total_amount' => 100000,
    ]);

    $this->withHeader('X-Baileys-Secret', 'test-baileys-secret')
        ->postJson('/webhooks/baileys', [
            'from' => ltrim($buyer->phone, '+'),
            'text' => '- Kirim + Backorder',
            'message_id' => 'BAE-BTN-001',
        ])
        ->assertOk()
        ->assertJson(['ok' => true]);

    expect($awaiting->fresh()->status)->toBe(OrderStatus::WAITING_STOCK)
        ->and($awaiting->fresh()->buyer_decision?->value)->toBe('BACKORDER_REST')
        ->and($awaiting->fresh()->buyer_decision_source?->value)->toBe('BUTTON');
    Bus::assertNotDispatched(RunFulfillmentAgent::class);
});

test('demo settings probes baileys gateway health status accurately', function () {
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    config()->set('services.wa_provider', 'baileys');
    config()->set('services.baileys.url', 'http://wa-gateway:3001');
    config()->set('services.baileys.secret', 'test-baileys-secret');

    Http::fake([
        'http://wa-gateway:3001/health' => Http::sequence()
            ->push(['ok' => true, 'connected' => false, 'user' => null])
            ->push(['ok' => true, 'connected' => true, 'user' => '628123456789:1@s.whatsapp.net']),
    ]);

    $this->actingAs($manager)
        ->get('/demo-settings')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('integrations.4.label', 'WhatsApp Gateway (Baileys)')
            ->where('integrations.4.ready', false)
            ->where('integrations.4.status_label', 'Menunggu Scan QR'));

    $this->actingAs($manager)
        ->get('/demo-settings')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('integrations.4.ready', true)
            ->where('integrations.4.status_label', 'Terhubung'));
});

test('manager can clear orders and queue from demo settings while preserving master data', function () {
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();

    $productsBefore = Product::query()->count();
    $buyersBefore = Buyer::query()->count();
    $usersBefore = User::query()->count();
    $receiptsBefore = GoodsReceipt::query()->count();
    $ordersBefore = SalesOrder::query()->count();
    $receiptMovementsBefore = StockMovement::query()->where('ref_type', 'goods_receipt')->count();

    expect($ordersBefore)->toBeGreaterThan(0);

    $this->actingAs($manager)
        ->post('/demo/clear-orders')
        ->assertRedirect()
        ->assertSessionHas('success');

    expect(SalesOrder::query()->count())->toBe(0)
        ->and(SalesOrderItem::query()->count())->toBe(0)
        ->and(StockReservation::query()->count())->toBe(0)
        ->and(StockMovement::query()->where('ref_type', 'sales_order')->count())->toBe(0)
        ->and(WaMessage::query()->count())->toBe(0)
        ->and(AgentRun::query()->count())->toBe(0)
        ->and(AgentStep::query()->count())->toBe(0)
        ->and(Invoice::query()->count())->toBe(0)
        ->and(Payment::query()->count())->toBe(0)
        ->and(DeliveryOrder::query()->count())->toBe(0)
        ->and(Product::query()->count())->toBe($productsBefore)
        ->and(Buyer::query()->count())->toBe($buyersBefore)
        ->and(User::query()->count())->toBe($usersBefore)
        ->and(GoodsReceipt::query()->count())->toBe($receiptsBefore)
        ->and(StockMovement::query()->where('ref_type', 'goods_receipt')->count())->toBe($receiptMovementsBefore)
        ->and(AuditLog::query()->where('action', 'demo.clear_orders')->count())->toBe(1);
});

test('staff can send outbound message to buyer from order detail page', function () {
    $admin = User::query()->where('email', 'admin@bradaziq.test')->firstOrFail();
    $order = SalesOrder::query()->whereHas('buyer')->firstOrFail();

    $this->actingAs($admin)
        ->post("/orders/{$order->id}/messages", [
            'body' => 'Halo, pesanan Anda sedang kami siapkan.',
        ])
        ->assertRedirect()
        ->assertSessionHas('success');

    expect(WaMessage::query()
        ->where('sales_order_id', $order->id)
        ->where('direction', 'OUT')
        ->where('body', 'Halo, pesanan Anda sedang kami siapkan.')
        ->exists())->toBeTrue()
        ->and(AuditLog::query()->where('action', 'order.message_sent')->count())->toBe(1);
});

test('clearOrdersAndQueue restores product on_hand deducted by shipped sales orders', function () {
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $product = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $order = SalesOrder::query()->firstOrFail();

    $initialOnHand = $product->on_hand;
    $existingNetQty = (int) StockMovement::query()
        ->where('product_id', $product->id)
        ->where('ref_type', 'sales_order')
        ->sum('qty');
    $product->on_hand = max(0, $initialOnHand - 15);
    $product->save();

    StockMovement::create([
        'product_id' => $product->id,
        'type' => 'OUT',
        'qty' => -15,
        'balance_after' => $product->on_hand,
        'ref_type' => 'sales_order',
        'ref_id' => $order->id,
        'user_id' => $manager->id,
        'note' => 'Pengiriman test order',
    ]);

    $this->actingAs($manager)
        ->post('/demo/clear-orders')
        ->assertRedirect()
        ->assertSessionHas('success');

    expect(SalesOrder::query()->count())->toBe(0)
        ->and(StockMovement::query()->where('ref_type', 'sales_order')->count())->toBe(0)
        ->and($product->fresh()->on_hand)->toBe($initialOnHand - $existingNetQty);
});

test('baileys sendInteractiveButtons sends replyButtons payload when enabled and text fallback when disabled', function () {
    config()->set('services.wa_provider', 'baileys');
    config()->set('services.baileys.url', 'http://wa-gateway:3001');
    config()->set('services.baileys.secret', 'test-baileys-secret');

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $buyer->channel = BuyerChannel::WHATSAPP;
    $buyer->save();
    $order = SalesOrder::query()->firstOrFail();
    $buttons = [
        ['id' => 'CONFIRM', 'title' => 'Konfirmasi'],
        ['id' => 'CANCEL_ALL', 'title' => 'Batalkan'],
    ];

    Http::fake([
        'http://wa-gateway:3001/send' => Http::sequence()
            ->push(['ok' => true, 'id' => 'BAE-OUT-1', 'mode' => 'reply_buttons'], 200)
            ->push(['ok' => true, 'id' => 'BAE-OUT-2', 'mode' => 'text'], 200),
    ]);

    config()->set('services.baileys.use_buttons', true);
    $msgWithButtons = app(WhatsAppService::class)->sendInteractiveButtons($buyer, 'Konfirmasi pesanan SO-001', $buttons, $order);

    config()->set('services.baileys.use_buttons', false);
    $msgTextOnly = app(WhatsAppService::class)->sendInteractiveButtons($buyer, 'Konfirmasi pesanan SO-002', $buttons, $order);

    expect($msgWithButtons->status->value)->toBe('SENT')
        ->and($msgWithButtons->body)->toBe('Konfirmasi pesanan SO-001')
        ->and($msgTextOnly->status->value)->toBe('SENT')
        ->and($msgTextOnly->body)->toContain('Balas pesan ini dengan salah satu pilihan:');

    $recorded = Http::recorded();
    expect($recorded)->toHaveCount(2);

    $firstPayload = $recorded[0][0]->data();
    expect($recorded[0][0]->url())->toBe('http://wa-gateway:3001/send')
        ->and($firstPayload['text'])->toBe('Konfirmasi pesanan SO-001')
        ->and($firstPayload['footer'])->toBe('PasokIN ERP')
        ->and((string) $firstPayload['fallback_text'])->toContain('- Konfirmasi')
        ->and($firstPayload['buttons'])->toBe([
            ['id' => 'CONFIRM', 'title' => 'Konfirmasi'],
            ['id' => 'CANCEL_ALL', 'title' => 'Batalkan'],
        ]);

    $secondPayload = $recorded[1][0]->data();
    expect($recorded[1][0]->url())->toBe('http://wa-gateway:3001/send')
        ->and($secondPayload)->not->toHaveKey('buttons')
        ->and((string) $secondPayload['text'])->toContain('- Konfirmasi')
        ->and((string) $secondPayload['text'])->toContain('- Batalkan');
});

test('baileys webhook accepts explicit button_payload from native reply button click', function () {
    Bus::fake([RunFulfillmentAgent::class]);
    config()->set('services.baileys.secret', 'test-baileys-secret');

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $order = SalesOrder::create([
        'order_code' => 'SO-BAE-CONFIRM-01',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::WA_WEBHOOK,
        'status' => OrderStatus::AWAITING_BUYER,
        'revision' => 1,
        'total_amount' => 116000,
    ]);

    $this->withHeader('X-Baileys-Secret', 'test-baileys-secret')
        ->postJson('/webhooks/baileys', [
            'from' => ltrim($buyer->phone, '+'),
            'text' => 'Konfirmasi',
            'button_payload' => 'CONFIRM',
            'message_id' => 'BAE-NATIVE-BTN-001',
        ])
        ->assertOk()
        ->assertJson(['ok' => true]);

    expect($order->fresh()->status)->toBe(OrderStatus::PENDING_APPROVAL)
        ->and($order->fresh()->buyer_decision?->value)->toBe('CONFIRM')
        ->and($order->fresh()->buyer_decision_source?->value)->toBe('BUTTON');
    Bus::assertNotDispatched(RunFulfillmentAgent::class);
});

test('inbound message router sends immediate processing ack when order or buyer reply is queued', function () {
    Bus::fake([RunFulfillmentAgent::class]);
    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $router = app(InboundMessageRouter::class);

    $newResult = $router->handleInbound($buyer->phone, 'Pesan 10 indomie goreng', null, MessageChannel::SIMULATOR, 'WA-ACK-001');
    expect($newResult['action'])->toBe('DISPATCHED_NEW_ORDER_AGENT');

    $ack = WaMessage::query()
        ->where('sales_order_id', $newResult['order']->id)
        ->where('direction', MessageDirection::OUT)
        ->latest('id')
        ->firstOrFail();
    expect($ack->body)->toContain('sedang diproses');

    $newResult['order']->update(['status' => OrderStatus::AWAITING_BUYER]);
    $replyResult = $router->handleInbound($buyer->phone, 'tambah 5 dus lagi', null, MessageChannel::SIMULATOR, 'WA-ACK-002');
    expect($replyResult['action'])->toBe('DISPATCHED_BUYER_REPLY_AGENT');

    $replyAck = WaMessage::query()
        ->where('sales_order_id', $newResult['order']->id)
        ->where('direction', MessageDirection::OUT)
        ->latest('id')
        ->firstOrFail();
    expect($replyAck->id)->not->toBe($ack->id)
        ->and($replyAck->body)->toContain('sedang diproses');
});

test('settled payment sends single receipt PDF with shipping notice and URL only in fallback', function () {
    config()->set('services.wa_provider', 'baileys');
    config()->set('services.baileys.url', 'http://wa-gateway:3001');
    config()->set('services.baileys.secret', 'test-baileys-secret');

    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $buyer->channel = BuyerChannel::WHATSAPP;
    $buyer->save();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();

    $order = SalesOrder::create([
        'order_code' => 'SO-KWT-0001',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::WA_WEBHOOK,
        'status' => OrderStatus::AWAITING_PAYMENT,
        'revision' => 1,
        'total_amount' => 1160000,
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $order->id,
        'product_id' => $indomie->id,
        'raw_name' => $indomie->name,
        'requested_qty' => 10,
        'fulfillable_qty' => 10,
        'approved_qty' => 10,
        'backorder_qty' => 0,
        'unit_price' => 116000,
        'subtotal' => 1160000,
    ]);
    app(InventoryService::class)->createSoftReservations($order->fresh());
    app(InventoryService::class)->promoteSoftToHardReservations($order->fresh());

    $invoice = Invoice::create([
        'sales_order_id' => $order->id,
        'invoice_no' => 'INV-KWT-0001',
        'amount' => 1160000,
        'status' => 'UNPAID',
        'expires_at' => now()->addHours(24),
    ]);

    Http::fake([
        'http://wa-gateway:3001/send' => Http::sequence()
            ->push(['ok' => true, 'id' => 'BAE-DOC-1', 'mode' => 'document'], 200),
    ]);

    $paidOrder = app(FulfillmentService::class)->simulateDemoPayment($order, $manager);

    $pdf = app(PdfDocumentService::class);
    $receiptNo = $pdf->receiptNumber($invoice->fresh());
    $receiptPath = $pdf->receiptPath($invoice->fresh());
    expect($paidOrder->status)->toBe(OrderStatus::PAID)
        ->and(Storage::disk('local')->exists($receiptPath))->toBeTrue();

    // Signed URL downloads receipt PDF; unsigned returns 403.
    $this->get($pdf->signedReceiptUrl($invoice->fresh()))
        ->assertOk()
        ->assertHeader('content-type', 'application/pdf');
    $this->get(route('documents.receipt', $invoice->fresh()))->assertForbidden();

    $outMessages = WaMessage::query()
        ->where('sales_order_id', $order->id)
        ->where('direction', MessageDirection::OUT)
        ->orderBy('id')
        ->get();

    expect($outMessages)->toHaveCount(1)
        ->and($outMessages[0]->body)->toContain('*PEMBAYARAN DITERIMA [DEMO]*')
        ->and($outMessages[0]->body)->toContain("No. Kwitansi: *{$receiptNo}*")
        ->and($outMessages[0]->body)->toContain('status pengiriman pesanan Anda')
        ->and($outMessages[0]->body)->not->toContain('http')
        ->and($outMessages[0]->body)->not->toContain('Surat Jalan')
        ->and($outMessages[0]->body)->not->toContain('No. DO');

    $recorded = Http::recorded();
    expect($recorded)->toHaveCount(1);

    $firstPayload = $recorded[0][0]->data();
    expect($firstPayload['document']['mimetype'])->toBe('application/pdf')
        ->and($firstPayload['document']['filename'])->toBe("{$receiptNo}.pdf")
        ->and((string) $firstPayload['document']['base64'])->not->toBe('')
        ->and((string) $firstPayload['text'])->not->toContain('http')
        ->and((string) $firstPayload['fallback_text'])->toContain('Unduh Kwitansi PDF:')
        ->and((string) $firstPayload['fallback_text'])->toContain('/documents/receipts/');
});

test('approved order sends invoice PDF attachment followed by separate payment link message', function () {
    config()->set('services.wa_provider', 'baileys');
    config()->set('services.baileys.url', 'http://wa-gateway:3001');
    config()->set('services.baileys.secret', 'test-baileys-secret');
    config()->set('services.midtrans.server_key', 'SB-Mid-server-test-key');
    config()->set('services.midtrans.is_production', false);

    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $buyer->channel = BuyerChannel::WHATSAPP;
    $buyer->save();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();

    $order = SalesOrder::create([
        'order_code' => 'SO-INV-PDF-0001',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::WA_WEBHOOK,
        'status' => OrderStatus::PENDING_APPROVAL,
        'revision' => 1,
        'total_amount' => 1160000,
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $order->id,
        'product_id' => $indomie->id,
        'raw_name' => $indomie->name,
        'requested_qty' => 10,
        'fulfillable_qty' => 10,
        'backorder_qty' => 0,
        'unit_price' => 116000,
        'subtotal' => 1160000,
    ]);
    app(InventoryService::class)->createSoftReservations($order->fresh());

    Http::fake([
        'https://app.sandbox.midtrans.com/snap/v1/transactions' => Http::response([
            'token' => 'snap-token-123',
            'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v4/redirection/test-link',
        ], 201),
        'http://wa-gateway:3001/send' => Http::sequence()
            ->push(['ok' => true, 'id' => 'BAE-INV-DOC', 'mode' => 'document'], 200)
            ->push(['ok' => true, 'id' => 'BAE-PAY-TXT', 'mode' => 'text'], 200),
    ]);

    $approved = app(FulfillmentService::class)->approveOrder($order, $manager);
    $invoiceNo = $approved->invoice->invoice_no;

    $outMessages = WaMessage::query()
        ->where('sales_order_id', $order->id)
        ->where('direction', MessageDirection::OUT)
        ->orderBy('id')
        ->get();

    expect($outMessages)->toHaveCount(2)
        ->and($outMessages[0]->type->value)->toBe('DOCUMENT')
        ->and($outMessages[0]->body)->toContain('*PESANAN DISETUJUI*')
        ->and($outMessages[0]->body)->toContain("No. Invoice: *{$invoiceNo}*")
        ->and($outMessages[0]->body)->not->toContain('http')
        ->and($outMessages[1]->type->value)->toBe('TEXT')
        ->and($outMessages[1]->body)->toContain('*TAUTAN PEMBAYARAN*')
        ->and($outMessages[1]->body)->toContain('https://app.sandbox.midtrans.com/snap/v4/redirection/test-link');

    $waCalls = collect(Http::recorded())
        ->filter(fn (array $pair): bool => $pair[0]->url() === 'http://wa-gateway:3001/send')
        ->values();

    expect($waCalls)->toHaveCount(2);

    $docPayload = $waCalls[0][0]->data();
    expect($docPayload['document']['mimetype'])->toBe('application/pdf')
        ->and($docPayload['document']['filename'])->toBe("{$invoiceNo}.pdf")
        ->and((string) $docPayload['document']['base64'])->not->toBe('')
        ->and((string) $docPayload['text'])->not->toContain('http')
        ->and((string) $docPayload['fallback_text'])->toContain('Unduh Invoice PDF:')
        ->and((string) $docPayload['fallback_text'])->toContain('/documents/invoices/');

    $payPayload = $waCalls[1][0]->data();
    expect($payPayload)->not->toHaveKey('document')
        ->and((string) $payPayload['text'])->toContain('*TAUTAN PEMBAYARAN*')
        ->and((string) $payPayload['text'])->toContain('https://app.sandbox.midtrans.com/snap/v4/redirection/test-link');
});

test('admin can cancel NEEDS_REVIEW order, release soft reservations, log audit, and notify buyer without leaking reason', function () {
    $admin = User::query()->where('email', 'admin@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $availableBefore = $indomie->availableQty();

    $order = SalesOrder::create([
        'order_code' => 'SO-CANCEL-REV-01',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::WA_WEBHOOK,
        'status' => OrderStatus::NEEDS_REVIEW,
        'revision' => 1,
        'total_amount' => 590000,
        'anomaly_flags' => ['LOW_CONFIDENCE_MATCH'],
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $order->id,
        'product_id' => null,
        'raw_name' => 'om Sentot',
        'requested_qty' => 3,
        'fulfillable_qty' => 0,
        'backorder_qty' => 0,
        'unit_price' => 0,
        'subtotal' => 0,
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $order->id,
        'product_id' => $indomie->id,
        'raw_name' => 'Indomie goreng',
        'requested_qty' => 5,
        'fulfillable_qty' => 5,
        'backorder_qty' => 0,
        'unit_price' => 118000,
        'subtotal' => 590000,
    ]);
    app(InventoryService::class)->createSoftReservations($order->fresh());
    expect($indomie->fresh()->availableQty())->toBe($availableBefore - 5);

    $this->actingAs($admin)
        ->post("/orders/{$order->id}/cancel", [
            'reason' => 'Catatan internal: buyer menolak alternatif',
        ])
        ->assertRedirect()
        ->assertSessionHas('success');

    $order->refresh();
    expect($order->status)->toBe(OrderStatus::CANCELLED)
        ->and($order->buyer_decision?->value)->toBe('CANCEL_ALL')
        ->and($order->buyer_decision_source?->value)->toBe('MANUAL')
        ->and($order->buyer_decision_note)->toBe('Catatan internal: buyer menolak alternatif')
        ->and($indomie->fresh()->availableQty())->toBe($availableBefore)
        ->and(AuditLog::query()->where('action', 'order.cancelled')->where('entity_id', $order->id)->exists())->toBeTrue()
        ->and(AgentStep::query()->where('sales_order_id', $order->id)->where('tool_name', 'cancel_order')->exists())->toBeTrue();

    $waOut = WaMessage::query()
        ->where('sales_order_id', $order->id)
        ->where('direction', MessageDirection::OUT)
        ->latest('id')
        ->firstOrFail();
    expect($waOut->body)->toContain('telah dibatalkan')
        ->and($waOut->body)->not->toContain('Catatan internal');
});

test('pre-approval cancel works on AGENT_FAILED with null buyer and rejects PENDING_APPROVAL or PAID orders', function () {
    $admin = User::query()->where('email', 'admin@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->firstOrFail();

    $failed = SalesOrder::create([
        'order_code' => 'SO-CANCEL-FAIL-01',
        'buyer_id' => null,
        'source' => OrderSource::UPLOAD,
        'status' => OrderStatus::AGENT_FAILED,
        'revision' => 1,
        'total_amount' => 0,
    ]);

    $this->actingAs($admin)
        ->post("/orders/{$failed->id}/cancel", ['reason' => 'File bukan nota pesanan'])
        ->assertRedirect()
        ->assertSessionHas('success');
    expect($failed->fresh()->status)->toBe(OrderStatus::CANCELLED);

    $pending = SalesOrder::create([
        'order_code' => 'SO-CANCEL-PEND-01',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::WA_WEBHOOK,
        'status' => OrderStatus::PENDING_APPROVAL,
        'revision' => 1,
        'total_amount' => 100000,
    ]);

    $this->actingAs($admin)
        ->post("/orders/{$pending->id}/cancel", ['reason' => 'Coba batalkan'])
        ->assertRedirect()
        ->assertSessionHas('error');
    expect($pending->fresh()->status)->toBe(OrderStatus::PENDING_APPROVAL);

    $paid = SalesOrder::create([
        'order_code' => 'SO-CANCEL-PAID-01',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::WA_WEBHOOK,
        'status' => OrderStatus::PAID,
        'revision' => 1,
        'total_amount' => 100000,
    ]);

    $this->actingAs($admin)
        ->post("/orders/{$paid->id}/cancel", ['reason' => 'Coba batalkan lunas'])
        ->assertRedirect()
        ->assertSessionHas('error');
    expect($paid->fresh()->status)->toBe(OrderStatus::PAID);
});

test('midtrans createSnapTransaction sends callbacks.finish pointing to payment.finish', function () {
    Http::fake([
        'https://app.sandbox.midtrans.com/snap/v1/transactions' => Http::response([
            'token' => 'snap-cb-token',
            'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v4/redirection/snap-cb-token',
        ], 201),
    ]);

    $buyer = Buyer::query()->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $order = SalesOrder::create([
        'order_code' => 'SO-MID-CB-01',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::WA_WEBHOOK,
        'status' => OrderStatus::AWAITING_PAYMENT,
        'revision' => 1,
        'total_amount' => 236000,
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $order->id,
        'product_id' => $indomie->id,
        'raw_name' => $indomie->name,
        'requested_qty' => 2,
        'fulfillable_qty' => 2,
        'approved_qty' => 2,
        'backorder_qty' => 0,
        'unit_price' => 118000,
        'subtotal' => 236000,
    ]);
    $invoice = Invoice::create([
        'sales_order_id' => $order->id,
        'invoice_no' => 'INV-MID-CB-01',
        'amount' => 236000,
        'status' => 'UNPAID',
        'expires_at' => now()->addHours(24),
    ]);

    app(MidtransService::class)->createSnapTransaction($invoice, $order);

    Http::assertSent(function ($request): bool {
        $data = $request->data();

        return $request->url() === 'https://app.sandbox.midtrans.com/snap/v1/transactions'
            && ($data['callbacks']['finish'] ?? null) === route('payment.finish');
    });
});

test('public payment finish page verifies status server-to-server, resists forged params, and hides PII', function () {
    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();

    $order = SalesOrder::create([
        'order_code' => 'SO-FIN-0001',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::WA_WEBHOOK,
        'status' => OrderStatus::AWAITING_PAYMENT,
        'revision' => 1,
        'total_amount' => 1160000,
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $order->id,
        'product_id' => $indomie->id,
        'raw_name' => $indomie->name,
        'requested_qty' => 10,
        'fulfillable_qty' => 10,
        'approved_qty' => 10,
        'backorder_qty' => 0,
        'unit_price' => 116000,
        'subtotal' => 1160000,
    ]);
    app(InventoryService::class)->createSoftReservations($order->fresh());
    app(InventoryService::class)->promoteSoftToHardReservations($order->fresh());

    $invoice = Invoice::create([
        'sales_order_id' => $order->id,
        'invoice_no' => 'INV-FIN-0001',
        'amount' => 1160000,
        'status' => 'UNPAID',
        'expires_at' => now()->addHours(24),
    ]);

    Http::fake([
        'https://api.sandbox.midtrans.com/v2/INV-FIN-0001/status' => Http::sequence()
            ->push([
                'transaction_id' => 'MID-FIN-PEND-01',
                'order_id' => 'INV-FIN-0001',
                'currency' => 'IDR',
                'gross_amount' => '1160000.00',
                'transaction_status' => 'pending',
            ], 200)
            ->push([
                'transaction_id' => 'MID-FIN-PAID-01',
                'order_id' => 'INV-FIN-0001',
                'payment_type' => 'qris',
                'currency' => 'IDR',
                'gross_amount' => '1160000.00',
                'transaction_status' => 'settlement',
            ], 200),
    ]);

    // Forged settlement query param while Midtrans says pending must NOT mark paid.
    $this->get('/payment/finish?order_id=INV-FIN-0001&transaction_status=settlement')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('payment/finish')
            ->where('state', 'pending')
            ->where('invoiceNo', 'INV-FIN-0001')
            ->where('isAuthenticated', false)
            ->missing('buyer')
            ->missing('order'))
        ->assertDontSee('Toko Sumber Rejeki')
        ->assertDontSee($buyer->phone);
    expect($invoice->fresh()->status->value)->toBe('UNPAID');

    // Once Midtrans confirms settlement server-to-server, invoice settles and renders paid.
    $this->get('/payment/finish?order_id=INV-FIN-0001&transaction_status=settlement')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('payment/finish')
            ->where('state', 'paid')
            ->where('invoiceNo', 'INV-FIN-0001')
            ->where('isAuthenticated', false))
        ->assertDontSee('Toko Sumber Rejeki')
        ->assertDontSee($buyer->phone);
    expect($invoice->fresh()->status->value)->toBe('PAID')
        ->and($order->fresh()->status)->toBe(OrderStatus::PAID);

    // No params returns unknown cleanly.
    $this->get('/payment/finish')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('payment/finish')
            ->where('state', 'unknown')
            ->where('invoiceNo', null));
});

test('soft deleting buyers and products enforces active guards, preserves history, allows reuse, and resets cleanly', function () {
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $product = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $originalPhone = $buyer->phone;
    $originalSku = $product->sku;
    $originalStoreName = $buyer->store_name;
    $originalProductName = $product->name;

    $this->actingAs($manager);

    // Active order blocks deleting buyer and product.
    $activeOrder = SalesOrder::create([
        'order_code' => 'SO-DEL-GUARD-01',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::PENDING_APPROVAL,
        'revision' => 1,
        'total_amount' => 1160000,
    ]);
    $activeItem = SalesOrderItem::create([
        'sales_order_id' => $activeOrder->id,
        'product_id' => $product->id,
        'raw_name' => $product->name,
        'requested_qty' => 10,
        'fulfillable_qty' => 10,
        'backorder_qty' => 0,
        'unit_price' => 116000,
        'subtotal' => 1160000,
    ]);
    app(InventoryService::class)->createSoftReservations($activeOrder->fresh());

    $this->delete("/buyers/{$buyer->id}")
        ->assertRedirect()
        ->assertSessionHas('error');
    $this->delete("/products/{$product->id}")
        ->assertRedirect()
        ->assertSessionHas('error');

    expect($buyer->fresh()->trashed())->toBeFalse()
        ->and($product->fresh()->trashed())->toBeFalse();

    // Reject active order so deletion is allowed (historical SHIPPED orders remain).
    app(FulfillmentService::class)->rejectOrder($activeOrder, $manager, 'Uji hapus master data');

    $waMsg = WaMessage::create([
        'buyer_id' => $buyer->id,
        'sales_order_id' => $activeOrder->id,
        'direction' => MessageDirection::OUT,
        'channel' => MessageChannel::SIMULATOR,
        'type' => 'TEXT',
        'body' => 'Riwayat pesan',
        'status' => 'SENT',
    ]);
    $receipt = GoodsReceipt::create([
        'ref_no' => 'GR-DEL-HIST-01',
        'supplier_name' => 'PT Pemasok',
        'received_at' => now(),
        'created_by' => $manager->id,
    ]);
    $receiptItem = $receipt->items()->create([
        'product_id' => $product->id,
        'qty' => 5,
    ]);
    $movement = StockMovement::query()->where('product_id', $product->id)->firstOrFail();
    $reservation = StockReservation::query()->where('sales_order_item_id', $activeItem->id)->firstOrFail();

    $this->delete("/buyers/{$buyer->id}")
        ->assertRedirect('/buyers')
        ->assertSessionHas('success');
    $this->delete("/products/{$product->id}")
        ->assertRedirect('/products')
        ->assertSessionHas('success');

    expect(Buyer::query()->find($buyer->id))->toBeNull()
        ->and(Buyer::withTrashed()->find($buyer->id)?->trashed())->toBeTrue()
        ->and(Product::query()->find($product->id))->toBeNull()
        ->and(Product::withTrashed()->find($product->id)?->is_active)->toBeFalse()
        ->and(Product::withTrashed()->find($product->id)?->trashed())->toBeTrue()
        ->and(AuditLog::query()->where('action', 'buyer.deleted')->where('entity_id', $buyer->id)->exists())->toBeTrue()
        ->and(AuditLog::query()->where('action', 'product.deleted')->where('entity_id', $product->id)->exists())->toBeTrue();

    // Historical relations still resolve soft-deleted buyer/product names.
    expect($activeOrder->fresh()->buyer?->store_name)->toBe($originalStoreName)
        ->and($waMsg->fresh()->buyer?->store_name)->toBe($originalStoreName)
        ->and($activeItem->fresh()->product?->name)->toBe($originalProductName)
        ->and($movement->fresh()->product?->name)->toBe($originalProductName)
        ->and($receiptItem->fresh()->product?->name)->toBe($originalProductName)
        ->and($reservation->fresh()->product?->name)->toBe($originalProductName);

    // Validation rejects soft-deleted IDs for new inputs.
    $this->post('/orders/paste', [
        'buyer_id' => $buyer->id,
        'raw_text' => 'Pesan 1 dus',
    ])->assertSessionHasErrors('buyer_id');

    $this->post('/goods-receipts', [
        'ref_no' => 'GR-REJECT-TRASHED',
        'supplier_name' => 'PT Pemasok',
        'items' => [['product_id' => $product->id, 'qty' => 1]],
    ])->assertSessionHasErrors('items.0.product_id');

    // Recreate with identical phone and SKU after soft delete (partial unique index).
    $this->post('/buyers', [
        'store_name' => 'Toko Reborn',
        'owner_name' => 'Budi Baru',
        'phone' => $originalPhone,
        'channel' => 'SIMULATOR',
    ])->assertRedirect()->assertSessionHas('success');

    $this->post('/products', [
        'sku' => $originalSku,
        'name' => 'Indomie Reborn',
        'unit' => 'dus',
        'on_hand' => 10,
        'min_stock' => 2,
        'is_active' => true,
        'tiers' => [['min_qty' => 1, 'unit_price' => 120000]],
    ])->assertRedirect('/products')->assertSessionHas('success');

    expect(Buyer::query()->where('phone', $originalPhone)->count())->toBe(1)
        ->and(Buyer::withTrashed()->where('phone', $originalPhone)->count())->toBe(2)
        ->and(Product::query()->where('sku', $originalSku)->count())->toBe(1)
        ->and(Product::withTrashed()->where('sku', $originalSku)->count())->toBe(2);

    // Demo reset force-deletes trashed records and re-seeds cleanly.
    $this->post('/demo/reset')
        ->assertRedirect()
        ->assertSessionHas('success');

    expect(Buyer::withTrashed()->where('phone', $originalPhone)->count())->toBe(1)
        ->and(Product::withTrashed()->where('sku', $originalSku)->count())->toBe(1);
});
