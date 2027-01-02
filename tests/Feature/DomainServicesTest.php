<?php

use App\Enums\AliasSource;
use App\Enums\AnomalyFlag;
use App\Enums\BuyerChannel;
use App\Enums\InvoiceStatus;
use App\Enums\MessageChannel;
use App\Enums\MessageStatus;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Enums\ReservationStatus;
use App\Enums\ReservationType;
use App\Enums\StockMovementType;
use App\Enums\ToolTier;
use App\Events\AgentStepLogged;
use App\Exceptions\InsufficientStockException;
use App\Exceptions\InvalidSignatureException;
use App\Models\AgentStep;
use App\Models\AuditLog;
use App\Models\Buyer;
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
use App\Services\BackorderAllocator;
use App\Services\DemoResetService;
use App\Services\FulfillmentService;
use App\Services\InventoryService;
use App\Services\MidtransService;
use App\Services\PdfDocumentService;
use App\Services\PricingService;
use App\Services\ProductMatcherService;
use App\Services\WhatsAppService;
use Database\Seeders\DemoDataSeeder;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    $this->seed(DemoDataSeeder::class);
    Storage::fake('local');
    config()->set('erp.demo_mode', true);
    config()->set('services.midtrans.server_key', 'SB-Mid-server-testkey');
    config()->set('services.midtrans.is_production', false);
    config()->set('services.meta_wa.token', 'meta-test-token');
    config()->set('services.meta_wa.phone_number_id', '123456789');
    config()->set('services.meta_wa.app_secret', 'meta-test-secret');
});

function createPendingOrder(
    Buyer $buyer,
    Product $product,
    int $requestedQty,
    int $fulfillableQty,
    int $unitPrice,
    int $backorderQty = 0,
): SalesOrder {
    $order = SalesOrder::create([
        'order_code' => 'SO-TEST-'.str_pad((string) (SalesOrder::query()->count() + 1), 4, '0', STR_PAD_LEFT),
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::PENDING_APPROVAL,
        'revision' => 1,
        'total_amount' => $fulfillableQty * $unitPrice,
    ]);

    $item = SalesOrderItem::create([
        'sales_order_id' => $order->id,
        'product_id' => $product->id,
        'raw_name' => $product->name,
        'raw_unit' => $product->unit,
        'requested_qty' => $requestedQty,
        'fulfillable_qty' => $fulfillableQty,
        'backorder_qty' => $backorderQty,
        'unit_price' => $unitPrice,
        'subtotal' => $fulfillableQty * $unitPrice,
        'match_score' => 1.0,
    ]);

    app(InventoryService::class)->createSoftReservations($order->fresh());

    return $order->fresh(['items.product', 'buyer']);
}

test('pricing service computes volume tiers, committed quantities, and locked prices', function () {
    $pricing = app(PricingService::class);
    $oil = Product::query()->where('sku', 'MYK-BM-2L')->firstOrFail();

    // BR-03: 25 fulfilled + 15 backorder = 40 committed qualifies for tier 40 (198000).
    $committed = $pricing->calculateItemPrice($oil, billableQty: 25, committedQty: 40);
    expect($committed['tier_min_qty'])->toBe(40)
        ->and($committed['unit_price'])->toBe(198000)
        ->and($committed['subtotal'])->toBe(25 * 198000)
        ->and($committed['price_locked'])->toBeFalse();

    // BR-03: if remainder is cancelled, tier recalculates from 25 fulfilled only (tier 20 = 204000).
    $cancelledRest = $pricing->calculateItemPrice($oil, billableQty: 25, committedQty: 25);
    expect($cancelledRest['tier_min_qty'])->toBe(20)
        ->and($cancelledRest['unit_price'])->toBe(204000)
        ->and($cancelledRest['subtotal'])->toBe(25 * 204000);

    // BR-04: locked price overrides volume tier calculation.
    $locked = $pricing->calculateItemPrice($oil, billableQty: 15, committedQty: 15, lockedUnitPrice: 198000);
    expect($locked['unit_price'])->toBe(198000)
        ->and($locked['subtotal'])->toBe(15 * 198000)
        ->and($locked['price_locked'])->toBeTrue();

    $batch = $pricing->calculateOrderItems([
        ['product_id' => $oil->id, 'billable_qty' => 25, 'committed_qty' => 40],
    ]);
    expect($batch['total'])->toBe(25 * 198000);
});

test('product matcher handles low confidence candidates, learned aliases, unmapped SKUs, and unit mismatch', function () {
    $matcher = app(ProductMatcherService::class);
    $oil = Product::query()->where('sku', 'MYK-BM-2L')->firstOrFail();

    $exact = $matcher->match('indomie goreng', 'dus');
    expect($exact['flag'])->toBeNull()
        ->and($exact['best']['sku'] ?? null)->toBe('IND-GRG-40')
        ->and($exact['unit_mismatch'])->toBeFalse();

    $partial = $matcher->match('minyak goreng merk bunga 2 liter', 'kardus');
    expect($partial['flag'])->toBe(AnomalyFlag::LOW_CONFIDENCE_MATCH)
        ->and($partial['candidates'])->not->toBeEmpty()
        ->and(count($partial['candidates']))->toBeLessThanOrEqual(3)
        ->and(collect($partial['candidates'])->pluck('sku'))->toContain('MYK-BM-2L')
        ->and($partial['unit_mismatch'])->toBeFalse();

    $mismatch = $matcher->match('indomie goreng', 'pcs');
    expect($mismatch['unit_mismatch'])->toBeTrue();

    $unmapped = $matcher->match('semen tiga roda 50kg');
    expect($unmapped['flag'])->toBe(AnomalyFlag::UNMAPPED_SKU)
        ->and($unmapped['candidates'])->toBeEmpty()
        ->and($unmapped['best'])->toBeNull();

    // AC-06: learning alias promotes future match to exact 1.0.
    $learned = $matcher->learnAlias($oil, 'minyak goreng merk bunga 2 liter');
    expect($learned->source)->toBe(AliasSource::LEARNED)
        ->and(ProductAlias::query()->where('product_id', $oil->id)->where('alias', 'minyak goreng merk bunga 2 liter')->exists())->toBeTrue();

    $afterLearn = $matcher->match('minyak goreng merk bunga 2 liter');
    expect($afterLearn['flag'])->toBeNull()
        ->and($afterLearn['best']['sku'] ?? null)->toBe('MYK-BM-2L')
        ->and($afterLearn['best']['score'] ?? 0)->toBe(1.0);
});

test('inventory service enforces soft/hard reserves, prevents oversell, and supports manager stock adjustment', function () {
    $inventory = app(InventoryService::class);
    $admin = User::query()->where('email', 'admin@bradaziq.test')->firstOrFail();
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->firstOrFail();
    $oil = Product::query()->where('sku', 'MYK-BM-2L')->firstOrFail();

    $order1 = createPendingOrder($buyer, $oil, 20, 20, 204000);
    $oil->refresh();
    expect($oil->on_hand)->toBe(25)
        ->and($oil->availableQty())->toBe(5);

    $check = $inventory->checkAvailability([['product_id' => $oil->id, 'qty' => 15]]);
    expect($check[0]['available'])->toBe(5)
        ->and($check[0]['fulfillable_qty'])->toBe(5)
        ->and($check[0]['shortfall_qty'])->toBe(10);

    // Overselling past available throws InsufficientStockException.
    $order2 = SalesOrder::create([
        'order_code' => 'SO-OVER-0001',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::PENDING_APPROVAL,
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $order2->id,
        'product_id' => $oil->id,
        'raw_name' => $oil->name,
        'requested_qty' => 10,
        'fulfillable_qty' => 10,
        'unit_price' => 210000,
        'subtotal' => 2100000,
    ]);
    expect(fn () => $inventory->createSoftReservations($order2))
        ->toThrow(InsufficientStockException::class);

    $inventory->promoteSoftToHardReservations($order1);
    expect(StockReservation::query()->where('product_id', $oil->id)->where('status', ReservationStatus::ACTIVE)->firstOrFail()->type)
        ->toBe(ReservationType::HARD);
    expect($oil->fresh()->on_hand)->toBe(25);

    expect(fn () => $inventory->adjustStock($oil, 5, 'Stok opname', $admin))
        ->toThrow(DomainException::class);
    expect(fn () => $inventory->adjustStock($oil, -999, 'Salah hitung', $manager))
        ->toThrow(InsufficientStockException::class);

    $movement = $inventory->adjustStock($oil, 5, 'Temuan opname fisik', $manager);
    expect($movement->type)->toBe(StockMovementType::ADJUST)
        ->and($movement->balance_after)->toBe(30)
        ->and($oil->fresh()->on_hand)->toBe(30)
        ->and(AuditLog::query()->where('action', 'stock.adjusted')->where('entity_id', $oil->id)->exists())->toBeTrue();
});

test('fulfillment approve enforces manager role, BR-11, idempotency, PDF signed URL, Midtrans Snap, and EXECUTE logging', function () {
    Event::fake([AgentStepLogged::class]);
    Http::fake([
        'https://app.sandbox.midtrans.com/snap/v1/transactions' => Http::response([
            'token' => 'snap-token-123',
            'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token-123',
        ], 201),
    ]);

    $fulfillment = app(FulfillmentService::class);
    $admin = User::query()->where('email', 'admin@bradaziq.test')->firstOrFail();
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $initialOnHand = $indomie->on_hand;

    $order = createPendingOrder($buyer, $indomie, 30, 30, 114000);
    $item = $order->items->firstOrFail();

    expect(fn () => $fulfillment->approveOrder($order, $admin))->toThrow(DomainException::class);
    expect(fn () => $fulfillment->approveOrder($order, $manager, [$item->id => 35]))->toThrow(DomainException::class);
    expect(fn () => $fulfillment->approveOrder($order, $manager, [$item->id => 20]))->toThrow(DomainException::class);

    $approved = $fulfillment->approveOrder(
        $order,
        $manager,
        [$item->id => 20],
        [$item->id => 'Alokasi gudang terbatas'],
    );
    // Repeated approve is idempotent.
    $approvedAgain = $fulfillment->approveOrder($approved, $manager);

    expect($approved->status)->toBe(OrderStatus::AWAITING_PAYMENT)
        ->and($approvedAgain->id)->toBe($approved->id)
        ->and($approved->total_amount)->toBe(20 * 114000)
        ->and($indomie->fresh()->on_hand)->toBe($initialOnHand)
        ->and(Invoice::query()->where('sales_order_id', $order->id)->count())->toBe(1);

    $invoice = $approved->invoice;
    expect($invoice)->not->toBeNull()
        ->and($invoice->snap_token)->toBe('snap-token-123')
        ->and($invoice->pdf_path)->not->toBeNull()
        ->and(Storage::disk('local')->exists($invoice->pdf_path))->toBeTrue();

    // BR-11: buyer invoice message contains the adjustment reason.
    $waOut = WaMessage::query()
        ->where('sales_order_id', $order->id)
        ->where('direction', 'OUT')
        ->orderBy('id')
        ->firstOrFail();
    expect($waOut->body)->toContain('Alokasi gudang terbatas');

    // Signed URL downloads 200; unsigned URL returns 403.
    $signedUrl = app(PdfDocumentService::class)->signedInvoiceUrl($invoice);
    $this->get($signedUrl)->assertOk()->assertHeader('content-type', 'application/pdf');
    $this->get(route('documents.invoice', $invoice))->assertForbidden();

    $executeSteps = AgentStep::query()
        ->where('sales_order_id', $order->id)
        ->where('tool_tier', ToolTier::EXECUTE)
        ->get();
    expect($executeSteps->pluck('tool_name'))->toContain('manager_approval', 'commit_reservation', 'generate_invoice_pdf', 'create_payment_link', 'send_whatsapp_message');
    Event::assertDispatched(AgentStepLogged::class);
});

test('fulfillment reject hides internal reason from buyer per BR-12 and releases reservations', function () {
    $fulfillment = app(FulfillmentService::class);
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->firstOrFail();
    $rice = Product::query()->where('sku', 'BRS-PM-5K')->firstOrFail();
    $order = createPendingOrder($buyer, $rice, 10, 10, 76000);

    expect(fn () => $fulfillment->rejectOrder($order, $manager, ''))->toThrow(DomainException::class);

    $rejected = $fulfillment->rejectOrder($order, $manager, 'Stok dialihkan untuk audit internal');

    expect($rejected->status)->toBe(OrderStatus::REJECTED)
        ->and($rejected->rejected_reason)->toBe('Stok dialihkan untuk audit internal')
        ->and($rice->fresh()->availableQty())->toBe($rice->on_hand);

    $waOut = WaMessage::query()->where('sales_order_id', $order->id)->latest('id')->firstOrFail();
    expect($waOut->body)->not->toContain('audit internal')
        ->and(AuditLog::query()->where('action', 'order.rejected')->where('entity_id', $order->id)->exists())->toBeTrue();
});

test('midtrans webhook validates signature, deducts stock once on duplicate settlement, and supports expire, demo pay, and ship', function () {
    Http::fake([
        'https://app.sandbox.midtrans.com/snap/v1/transactions' => Http::response([
            'token' => 'snap-tok-w1',
            'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-tok-w1',
        ], 201),
        'https://api.sandbox.midtrans.com/v2/*/status' => Http::response([
            'transaction_id' => 'mid-tx-unique-1',
            'transaction_status' => 'settlement',
            'payment_type' => 'bank_transfer',
            'gross_amount' => '1180000.00',
        ], 200),
    ]);

    $fulfillment = app(FulfillmentService::class);
    $admin = User::query()->where('email', 'admin@bradaziq.test')->firstOrFail();
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $startOnHand = $indomie->on_hand;

    $order = $fulfillment->approveOrder(createPendingOrder($buyer, $indomie, 10, 10, 118000), $manager);
    $invoice = $order->invoice;
    $grossRaw = "{$invoice->amount}.00";
    $validSig = hash('sha512', $invoice->invoice_no.'200'.$grossRaw.'SB-Mid-server-testkey');

    // AC-05: invalid signature fails without side effects.
    expect(fn () => $fulfillment->handleMidtransNotification([
        'order_id' => $invoice->invoice_no,
        'status_code' => '200',
        'gross_amount' => $grossRaw,
        'signature_key' => 'invalid-signature',
    ]))->toThrow(InvalidSignatureException::class);
    expect($indomie->fresh()->on_hand)->toBe($startOnHand);

    // AC-04: duplicate settlement deducts stock exactly once.
    $payload = [
        'order_id' => $invoice->invoice_no,
        'status_code' => '200',
        'gross_amount' => $grossRaw,
        'signature_key' => $validSig,
        'transaction_id' => 'mid-tx-unique-1',
        'transaction_status' => 'settlement',
    ];
    $paid1 = $fulfillment->handleMidtransNotification($payload);
    $paid2 = $fulfillment->handleMidtransNotification($payload);

    expect($paid1->status)->toBe(OrderStatus::PAID)
        ->and($paid2->status)->toBe(OrderStatus::PAID)
        ->and($indomie->fresh()->on_hand)->toBe($startOnHand)
        ->and($indomie->fresh()->availableQty())->toBe($startOnHand - 10)
        ->and(Payment::query()->where('transaction_id', 'mid-tx-unique-1')->count())->toBe(1)
        ->and(StockMovement::query()->where('ref_type', 'sales_order')->where('ref_id', $order->id)->count())->toBe(0)
        ->and($paid1->deliveryOrder)->not->toBeNull()
        ->and(Storage::disk('local')->exists($paid1->deliveryOrder->pdf_path))->toBeTrue();

    // Ship order (FR-EXE-10) deducts physical stock once.
    $shipped = $fulfillment->markShipped($paid1, $admin);
    expect($shipped->status)->toBe(OrderStatus::SHIPPED)
        ->and($shipped->deliveryOrder->shipped_at)->not->toBeNull()
        ->and($indomie->fresh()->on_hand)->toBe($startOnHand - 10)
        ->and($indomie->fresh()->availableQty())->toBe($startOnHand - 10)
        ->and(StockMovement::query()->where('ref_type', 'sales_order')->where('ref_id', $order->id)->count())->toBe(1);

    // Expiry releases hard reserve (FR-EXE-05).
    $orderExpire = $fulfillment->approveOrder(createPendingOrder($buyer, $indomie, 5, 5, 118000), $manager);
    $expired = $fulfillment->expireInvoicePayment($orderExpire->invoice, 'Batas bayar habis');
    expect($expired->status)->toBe(OrderStatus::EXPIRED)
        ->and($expired->invoice->status)->toBe(InvoiceStatus::EXPIRED)
        ->and($indomie->fresh()->availableQty())->toBe($indomie->fresh()->on_hand);

    // Demo payment simulation gated by erp.demo_mode (FR-EXE-12).
    $orderDemo = $fulfillment->approveOrder(createPendingOrder($buyer, $indomie, 5, 5, 118000), $manager);
    config()->set('erp.demo_mode', false);
    expect(fn () => $fulfillment->simulateDemoPayment($orderDemo, $manager))->toThrow(DomainException::class);

    config()->set('erp.demo_mode', true);
    $demoPaid = $fulfillment->simulateDemoPayment($orderDemo, $manager);
    expect($demoPaid->status)->toBe(OrderStatus::PAID)
        ->and(Payment::query()->where('invoice_id', $orderDemo->invoice->id)->firstOrFail()->is_demo)->toBeTrue();
});

test('whatsapp service verifies HMAC signature, bypasses simulator, handles 24h window, and falls back on Meta errors', function () {
    $wa = app(WhatsAppService::class);
    $raw = '{"object":"whatsapp_business_account"}';
    $sig = 'sha256='.hash_hmac('sha256', $raw, 'meta-test-secret');

    expect($wa->verifyWebhookSignature($raw, $sig))->toBeTrue()
        ->and($wa->verifyWebhookSignature($raw, 'sha256=bad'))->toBeFalse();

    $simBuyer = Buyer::query()->firstOrFail();
    $simMsg = $wa->sendText($simBuyer, 'Halo dari simulator');
    expect($simMsg->channel)->toBe(MessageChannel::SIMULATOR)
        ->and($simMsg->status)->toBe(MessageStatus::SENT);

    // Meta buyer outside 24h window without template falls back cleanly.
    $metaBuyer = Buyer::create([
        'store_name' => 'Toko Meta Uji',
        'owner_name' => 'Pemilik Meta',
        'phone' => '+628009990099',
        'channel' => BuyerChannel::WHATSAPP,
        'last_inbound_at' => now()->subHours(30),
    ]);
    $outOfWindow = $wa->sendText($metaBuyer, 'Pesan bebas di luar 24 jam');
    expect($outOfWindow->status)->toBe(MessageStatus::FALLBACK)
        ->and($outOfWindow->error)->toContain('24 jam');

    // AC-09: Meta API failure inside 24h window stores FALLBACK; next valid template call succeeds.
    Http::fakeSequence('https://graph.facebook.com/*')
        ->push(['error' => ['message' => 'Recipient not allowed']], 400)
        ->push(['messages' => [['id' => 'wamid.test.1']]], 200);

    $metaBuyer->update(['last_inbound_at' => now()->subHour()]);
    $fallback = $wa->sendText($metaBuyer, 'Test gagal Meta');
    expect($fallback->status)->toBe(MessageStatus::FALLBACK)
        ->and($fallback->error)->toContain('Meta WA HTTP 400');

    // Outside 24h window with valid template uses template API.
    $metaBuyer->update(['last_inbound_at' => now()->subHours(30)]);
    $tplMsg = $wa->sendText($metaBuyer, 'Ringkasan invoice', null, 'order_payment_link', ['INV-1', 'Rp100.000', 'https://example.test']);
    expect($tplMsg->status)->toBe(MessageStatus::SENT)
        ->and($tplMsg->wa_message_id)->toBe('wamid.test.1');
});

test('backorder allocator promotes waiting orders in strict FIFO full-only order with locked prices', function () {
    $allocator = app(BackorderAllocator::class);
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->firstOrFail();
    $oil = Product::query()->where('sku', 'MYK-BM-2L')->firstOrFail();

    // Drain available oil to 0 so backorders wait for restock.
    $oil->update(['on_hand' => 0]);

    $older = SalesOrder::create([
        'order_code' => 'SO-BO-0001',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::WAITING_STOCK,
        'created_at' => now()->subHours(5),
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $older->id,
        'product_id' => $oil->id,
        'raw_name' => $oil->name,
        'requested_qty' => 15,
        'backorder_qty' => 15,
        'unit_price' => 198000,
        'price_locked' => true,
        'subtotal' => 15 * 198000,
    ]);

    $newer = SalesOrder::create([
        'order_code' => 'SO-BO-0002',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::WAITING_STOCK,
        'created_at' => now()->subHours(1),
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $newer->id,
        'product_id' => $oil->id,
        'raw_name' => $oil->name,
        'requested_qty' => 10,
        'backorder_qty' => 10,
        'unit_price' => 204000,
        'price_locked' => true,
        'subtotal' => 10 * 204000,
    ]);

    // AC-07 + BR-16: receiving 20 fulfills only the older 15-unit backorder, leaving 5 available and newer still WAITING_STOCK.
    $result = $allocator->receiveAndAllocate('GRN-TEST-01', 'PT Minyak Nusantara', [
        ['product_id' => $oil->id, 'qty' => 20],
    ], $manager);

    expect($result['allocated_orders'])->toHaveCount(1)
        ->and($result['allocated_orders'][0]->id)->toBe($older->id)
        ->and($older->fresh()->status)->toBe(OrderStatus::PENDING_APPROVAL)
        ->and($older->fresh()->items->firstOrFail()->unit_price)->toBe(198000)
        ->and($older->fresh()->total_amount)->toBe(15 * 198000)
        ->and($newer->fresh()->status)->toBe(OrderStatus::WAITING_STOCK)
        ->and($oil->fresh()->on_hand)->toBe(20)
        ->and($oil->fresh()->availableQty())->toBe(5);
});

test('demo reset service requires manager, restores seed state, and enforces 60s cooldown', function () {
    Cache::flush();
    $reset = app(DemoResetService::class);
    $admin = User::query()->where('email', 'admin@bradaziq.test')->firstOrFail();
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();

    expect(fn () => $reset->reset($admin))->toThrow(DomainException::class);

    SalesOrder::create([
        'order_code' => 'SO-TEMP-9999',
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::RECEIVED,
    ]);

    Storage::disk('local')->put('documents/inv-temp.pdf', 'pdf');
    Storage::disk('local')->put('po/po-temp.pdf', 'po');

    $reset->reset($manager);

    expect(SalesOrder::query()->where('order_code', 'SO-TEMP-9999')->exists())->toBeFalse()
        ->and(Product::query()->count())->toBe(30)
        ->and(Buyer::query()->count())->toBe(10)
        ->and(SalesOrder::query()->count())->toBe(15)
        ->and(Storage::disk('local')->exists('documents/inv-temp.pdf'))->toBeFalse()
        ->and(Storage::disk('local')->exists('po/po-temp.pdf'))->toBeFalse()
        ->and(AuditLog::query()->where('action', 'demo.reset')->exists())->toBeTrue();

    expect(fn () => $reset->reset($manager))->toThrow(DomainException::class);

    Cache::forget('erp:demo_reset:last_at');
    $lock = Cache::lock('erp:demo_reset:lock', 60);
    expect($lock->get())->toBeTrue();
    try {
        expect(fn () => $reset->reset($manager))->toThrow(DomainException::class);
    } finally {
        $lock->release();
    }
});

test('competing approvals on tight stock never oversell and re-flag PARTIAL_STOCK (NFR-01, FR-HITL-04)', function () {
    Http::fake([
        'https://app.sandbox.midtrans.com/snap/v1/transactions' => Http::response([
            'token' => 'snap-token-comp',
            'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token-comp',
        ], 201),
    ]);

    $fulfillment = app(FulfillmentService::class);
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $buyer = Buyer::query()->firstOrFail();
    $oil = Product::query()->where('sku', 'MYK-BM-2L')->firstOrFail();

    // Order A holds 20 soft reserve; Order B is pending with 15 (no active soft reserve, simulating expired hold).
    $orderA = createPendingOrder($buyer, $oil, 20, 20, 204000);
    $orderB = SalesOrder::create([
        'order_code' => 'SO-COMP-B',
        'buyer_id' => $buyer->id,
        'source' => OrderSource::SIMULATOR,
        'status' => OrderStatus::PENDING_APPROVAL,
        'revision' => 1,
        'total_amount' => 15 * 204000,
        'anomaly_flags' => [],
    ]);
    SalesOrderItem::create([
        'sales_order_id' => $orderB->id,
        'product_id' => $oil->id,
        'raw_name' => $oil->name,
        'raw_unit' => $oil->unit,
        'requested_qty' => 15,
        'fulfillable_qty' => 15,
        'backorder_qty' => 0,
        'unit_price' => 204000,
        'subtotal' => 15 * 204000,
        'match_score' => 1.0,
    ]);

    $approvedA = $fulfillment->approveOrder($orderA, $manager);
    expect($approvedA->status)->toBe(OrderStatus::AWAITING_PAYMENT)
        ->and($oil->fresh()->availableQty())->toBe(5);

    expect(fn () => $fulfillment->approveOrder($orderB, $manager))
        ->toThrow(InsufficientStockException::class);

    $freshB = $orderB->fresh();
    expect($freshB->status)->toBe(OrderStatus::PENDING_APPROVAL)
        ->and($freshB->anomaly_flags)->toContain(AnomalyFlag::PARTIAL_STOCK->value)
        ->and($oil->fresh()->availableQty())->toBeGreaterThanOrEqual(0)
        ->and($oil->fresh()->availableQty())->toBe(5);
});

test('approveOrder succeeds with FALLBACK message when Meta rejects unlisted number (AC-09)', function () {
    Http::fake([
        'https://app.sandbox.midtrans.com/snap/v1/transactions' => Http::response([
            'token' => 'snap-token-ac09',
            'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token-ac09',
        ], 201),
        'https://graph.facebook.com/*' => Http::response([
            'error' => [
                'message' => '(#131030) Recipient phone number not in allowed list',
                'code' => 131030,
            ],
        ], 400),
    ]);

    $fulfillment = app(FulfillmentService::class);
    $manager = User::query()->where('email', 'manager@bradaziq.test')->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();

    $waBuyer = Buyer::create([
        'store_name' => 'Toko Meta Tidak Terdaftar',
        'owner_name' => 'Dina',
        'phone' => '+6280099988877',
        'channel' => BuyerChannel::WHATSAPP,
        'last_inbound_at' => now()->subMinutes(10),
    ]);

    $order = createPendingOrder($waBuyer, $indomie, 5, 5, 116000);
    $approved = $fulfillment->approveOrder($order, $manager);

    $outbound = WaMessage::query()
        ->where('sales_order_id', $approved->id)
        ->latest('id')
        ->firstOrFail();

    expect($approved->status)->toBe(OrderStatus::AWAITING_PAYMENT)
        ->and($outbound->status)->toBe(MessageStatus::FALLBACK)
        ->and($outbound->error)->toContain('131030');
});

test('midtrans createSnapTransaction retries transient DNS ConnectionException and returns payment_url', function () {
    $attempt = 0;

    Http::fake([
        'https://app.sandbox.midtrans.com/snap/v1/transactions' => function () use (&$attempt) {
            $attempt++;
            if ($attempt === 1) {
                throw new ConnectionException('cURL error 6: Could not resolve host: app.sandbox.midtrans.com');
            }

            return Http::response([
                'token' => 'snap-retry-token',
                'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v4/redirection/snap-retry-token',
            ], 201);
        },
    ]);

    $buyer = Buyer::query()->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $order = createPendingOrder($buyer, $indomie, 2, 2, 118000);
    $invoice = Invoice::create([
        'sales_order_id' => $order->id,
        'invoice_no' => 'INV-RETRY-0001',
        'amount' => 236000,
        'status' => InvoiceStatus::UNPAID,
        'expires_at' => now()->addHours(24),
    ]);

    $result = app(MidtransService::class)->createSnapTransaction($invoice, $order);

    expect($attempt)->toBe(2)
        ->and($result['snap_token'])->toBe('snap-retry-token')
        ->and($result['payment_url'])->toBe('https://app.sandbox.midtrans.com/snap/v4/redirection/snap-retry-token');
});
