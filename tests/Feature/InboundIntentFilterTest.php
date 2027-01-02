<?php

use App\Enums\AgentTrigger;
use App\Enums\MessageChannel;
use App\Enums\MessageDirection;
use App\Enums\OrderStatus;
use App\Jobs\RunFulfillmentAgent;
use App\Models\Buyer;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\User;
use App\Models\WaMessage;
use App\Services\InboundMessageRouter;
use Database\Seeders\DemoDataSeeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Bus;

beforeEach(function () {
    $this->seed(DemoDataSeeder::class);
    config()->set('services.gemini.api_key', '');
});

test('greetings, thanks, acknowledgements, and emojis are ignored without creating sales orders', function (string $text) {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $ordersBefore = SalesOrder::query()->count();
    $router = app(InboundMessageRouter::class);

    $result = $router->handleInbound($buyer->phone, $text, null, MessageChannel::SIMULATOR);

    expect($result['duplicate'])->toBeFalse()
        ->and($result['action'])->toBe('IGNORED_NON_ORDER')
        ->and($result['order'])->toBeNull()
        ->and($result['message']->sales_order_id)->toBeNull()
        ->and(SalesOrder::query()->count())->toBe($ordersBefore);

    $autoReply = WaMessage::query()
        ->where('buyer_id', $buyer->id)
        ->where('direction', MessageDirection::OUT)
        ->latest('id')
        ->first();

    expect($autoReply)->not->toBeNull()
        ->and($autoReply->sales_order_id)->toBeNull();

    Bus::assertNotDispatched(RunFulfillmentAgent::class);
})->with([
    'halo pak',
    'halo apakabar',
    'halo apa kabar',
    'apa kabar?',
    'Assalamualaikum min',
    'Selamat pagi bu',
    'makasih ya',
    'ok siap',
    'tes',
    '🙏👋',
]);

test('non-order questions are ignored without creating sales orders', function (string $text) {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $ordersBefore = SalesOrder::query()->count();
    $router = app(InboundMessageRouter::class);

    $result = $router->handleInbound($buyer->phone, $text, null, MessageChannel::SIMULATOR);

    expect($result['action'])->toBe('IGNORED_NON_ORDER')
        ->and($result['order'])->toBeNull()
        ->and(SalesOrder::query()->count())->toBe($ordersBefore);

    Bus::assertNotDispatched(RunFulfillmentAgent::class);
})->with([
    'harga indomie berapa?',
    'kapan jam buka gudang',
    'minta pricelist terbaru',
]);

test('product availability questions are answered with live stock without creating sales orders', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $ordersBefore = SalesOrder::query()->count();
    $router = app(InboundMessageRouter::class);

    // 1. General availability question
    $r1 = $router->handleInbound($buyer->phone, 'apakah indomie goreng tersedia?', null, MessageChannel::SIMULATOR);
    $reply1 = WaMessage::query()->where('buyer_id', $buyer->id)->where('direction', MessageDirection::OUT)->latest('id')->firstOrFail();

    expect($r1['action'])->toBe('ANSWERED_AVAILABILITY')
        ->and($r1['order'])->toBeNull()
        ->and($reply1->body)->toContain($indomie->name)
        ->and($reply1->body)->toContain('tersedia')
        ->and($reply1->body)->toContain((string) $indomie->availableQty());

    // 2. Question with requested qty exceeding available stock
    $r2 = $router->handleInbound($buyer->phone, 'indomie goreng ready 9999 dus?', null, MessageChannel::SIMULATOR);
    $reply2 = WaMessage::query()->where('buyer_id', $buyer->id)->where('direction', MessageDirection::OUT)->latest('id')->firstOrFail();

    expect($r2['action'])->toBe('ANSWERED_AVAILABILITY')
        ->and($reply2->body)->toContain('kurang dari permintaan 9999 dus');

    // 3. Casual Indonesian stock question
    $r3 = $router->handleInbound($buyer->phone, 'mau tanya stok beras dong', null, MessageChannel::SIMULATOR);
    $reply3 = WaMessage::query()->where('buyer_id', $buyer->id)->where('direction', MessageDirection::OUT)->latest('id')->firstOrFail();

    expect($r3['action'])->toBe('ANSWERED_AVAILABILITY')
        ->and($reply3->body)->toContain('Beras');

    // 4. Out-of-stock product
    $indomie->update(['on_hand' => 0]);
    $r4 = $router->handleInbound($buyer->phone, 'indomie goreng masih ada gak?', null, MessageChannel::SIMULATOR);
    $reply4 = WaMessage::query()->where('buyer_id', $buyer->id)->where('direction', MessageDirection::OUT)->latest('id')->firstOrFail();

    expect($r4['action'])->toBe('ANSWERED_AVAILABILITY')
        ->and($reply4->body)->toContain('habis');

    // 5. Unknown product
    $r5 = $router->handleInbound($buyer->phone, 'apakah xyzqwerty tersedia?', null, MessageChannel::SIMULATOR);
    $reply5 = WaMessage::query()->where('buyer_id', $buyer->id)->where('direction', MessageDirection::OUT)->latest('id')->firstOrFail();

    expect($r5['action'])->toBe('ANSWERED_AVAILABILITY')
        ->and($reply5->body)->toContain('belum menemukan produk');

    expect(SalesOrder::query()->count())->toBe($ordersBefore);
    Bus::assertNotDispatched(RunFulfillmentAgent::class);
});

test('multi-item availability question with commas and dan reports every item status without creating sales orders', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $gula = Product::query()->where('sku', 'GLP-GM-1K')->firstOrFail();
    $teh = Product::query()->where('sku', 'THB-SS-25')->firstOrFail();
    $teh->update(['on_hand' => 0]);

    $ordersBefore = SalesOrder::query()->count();
    $router = app(InboundMessageRouter::class);

    $result = $router->handleInbound(
        $buyer->phone,
        'cek stok indomie goreng, gula pasir 999 dus, teh sariwangi, dan xyzqwerty?',
        null,
        MessageChannel::SIMULATOR,
    );

    $reply = WaMessage::query()
        ->where('buyer_id', $buyer->id)
        ->where('direction', MessageDirection::OUT)
        ->latest('id')
        ->firstOrFail();

    expect($result['action'])->toBe('ANSWERED_AVAILABILITY')
        ->and($result['order'])->toBeNull()
        ->and($reply->body)->toContain('Berikut informasi ketersediaan stok yang Anda tanyakan:')
        ->and($reply->body)->toContain("- *{$indomie->name}*: Tersedia ({$indomie->availableQty()} {$indomie->unit})")
        ->and($reply->body)->toContain("- *{$gula->name}*: Tersedia sebagian, {$gula->availableQty()} {$gula->unit} (kurang dari permintaan 999 dus)")
        ->and($reply->body)->toContain("- *{$teh->name}*: Habis sementara (tersedia 0 {$teh->unit})")
        ->and($reply->body)->toContain('- "xyzqwerty": Belum ditemukan di katalog kami')
        ->and($reply->body)->not->toContain('—')
        ->and($reply->body)->not->toContain('--')
        ->and(SalesOrder::query()->count())->toBe($ordersBefore);

    Bus::assertNotDispatched(RunFulfillmentAgent::class);
});

test('multi-item availability question with sama and individual quantities checks each requested qty', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $beras = Product::query()->where('sku', 'BRS-PM-5K')->firstOrFail();
    $ordersBefore = SalesOrder::query()->count();
    $router = app(InboundMessageRouter::class);

    $result = $router->handleInbound(
        $buyer->phone,
        'indomie goreng 5 dus sama beras 5kg 999 sak masih ada?',
        null,
        MessageChannel::SIMULATOR,
    );

    $reply = WaMessage::query()
        ->where('buyer_id', $buyer->id)
        ->where('direction', MessageDirection::OUT)
        ->latest('id')
        ->firstOrFail();

    expect($result['action'])->toBe('ANSWERED_AVAILABILITY')
        ->and($result['order'])->toBeNull()
        ->and($reply->body)->toContain("- *{$indomie->name}*: Tersedia untuk 5 {$indomie->unit} (stok saat ini: {$indomie->availableQty()} {$indomie->unit})")
        ->and($reply->body)->toContain("- *{$beras->name}*: Tersedia sebagian, {$beras->availableQty()} {$beras->unit} (kurang dari permintaan 999 sak)")
        ->and(SalesOrder::query()->count())->toBe($ordersBefore);

    Bus::assertNotDispatched(RunFulfillmentAgent::class);
});

test('multi-item availability question with newline bullets answers every line item', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $minyak = Product::query()->where('sku', 'MYK-BM-2L')->firstOrFail();
    $beras = Product::query()->where('sku', 'BRS-PM-5K')->firstOrFail();
    $ordersBefore = SalesOrder::query()->count();
    $router = app(InboundMessageRouter::class);

    $text = "cek stok:\n- indomie goreng 10 dus\n* minyak 2l\n1. beras 5kg";
    $result = $router->handleInbound($buyer->phone, $text, null, MessageChannel::SIMULATOR);

    $reply = WaMessage::query()
        ->where('buyer_id', $buyer->id)
        ->where('direction', MessageDirection::OUT)
        ->latest('id')
        ->firstOrFail();

    expect($result['action'])->toBe('ANSWERED_AVAILABILITY')
        ->and($result['order'])->toBeNull()
        ->and($reply->body)->toContain("- *{$indomie->name}*: Tersedia untuk 10 {$indomie->unit}")
        ->and($reply->body)->toContain("- *{$minyak->name}*: Tersedia ({$minyak->availableQty()} {$minyak->unit})")
        ->and($reply->body)->toContain("- *{$beras->name}*: Tersedia ({$beras->availableQty()} {$beras->unit})")
        ->and(SalesOrder::query()->count())->toBe($ordersBefore);

    Bus::assertNotDispatched(RunFulfillmentAgent::class);
});

test('multi-item availability question without commas splits products via greedy catalog scan', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $beras = Product::query()->where('sku', 'BRS-PM-5K')->firstOrFail();
    $minyak = Product::query()->where('sku', 'MYK-BM-2L')->firstOrFail();
    $ordersBefore = SalesOrder::query()->count();
    $router = app(InboundMessageRouter::class);

    $result = $router->handleInbound(
        $buyer->phone,
        'cek stok indomie goreng beras 5kg minyak 2l',
        null,
        MessageChannel::SIMULATOR,
    );

    $reply = WaMessage::query()
        ->where('buyer_id', $buyer->id)
        ->where('direction', MessageDirection::OUT)
        ->latest('id')
        ->firstOrFail();

    expect($result['action'])->toBe('ANSWERED_AVAILABILITY')
        ->and($result['order'])->toBeNull()
        ->and($reply->body)->toContain($indomie->name)
        ->and($reply->body)->toContain($beras->name)
        ->and($reply->body)->toContain($minyak->name)
        ->and(SalesOrder::query()->count())->toBe($ordersBefore);

    Bus::assertNotDispatched(RunFulfillmentAgent::class);
});

test('sequential stock questions in one message answer all asked products', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $indomie = Product::query()->where('sku', 'IND-GRG-40')->firstOrFail();
    $gula = Product::query()->where('sku', 'GLP-GM-1K')->firstOrFail();
    $ordersBefore = SalesOrder::query()->count();
    $router = app(InboundMessageRouter::class);

    $result = $router->handleInbound(
        $buyer->phone,
        'indomie goreng ada? gula pasir juga masih ada?',
        null,
        MessageChannel::SIMULATOR,
    );

    $reply = WaMessage::query()
        ->where('buyer_id', $buyer->id)
        ->where('direction', MessageDirection::OUT)
        ->latest('id')
        ->firstOrFail();

    expect($result['action'])->toBe('ANSWERED_AVAILABILITY')
        ->and($result['order'])->toBeNull()
        ->and($reply->body)->toContain($indomie->name)
        ->and($reply->body)->toContain($gula->name)
        ->and(SalesOrder::query()->count())->toBe($ordersBefore);

    Bus::assertNotDispatched(RunFulfillmentAgent::class);
});

test('general stock inquiry lists all active products instead of only five', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $activeProducts = Product::query()->where('is_active', true)->orderBy('name')->get();
    $ordersBefore = SalesOrder::query()->count();
    $router = app(InboundMessageRouter::class);

    $result = $router->handleInbound(
        $buyer->phone,
        'cek stok semua barangnya dong',
        null,
        MessageChannel::SIMULATOR,
    );

    $reply = WaMessage::query()
        ->where('buyer_id', $buyer->id)
        ->where('direction', MessageDirection::OUT)
        ->latest('id')
        ->firstOrFail();

    expect($result['action'])->toBe('ANSWERED_AVAILABILITY')
        ->and($result['order'])->toBeNull()
        ->and($activeProducts->count())->toBeGreaterThan(5)
        ->and(SalesOrder::query()->count())->toBe($ordersBefore);

    foreach ($activeProducts as $product) {
        expect($reply->body)->toContain("- {$product->name}:");
    }

    Bus::assertNotDispatched(RunFulfillmentAgent::class);
});

test('clear order messages and attachments still create sales orders and dispatch the agent', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $ordersBefore = SalesOrder::query()->count();
    $router = app(InboundMessageRouter::class);

    $r1 = $router->handleInbound($buyer->phone, 'Pesan 10 dus indomie goreng', null, MessageChannel::SIMULATOR);
    $r2 = $router->handleInbound($buyer->phone, '20 sak beras ramos', null, MessageChannel::SIMULATOR);
    $r3 = $router->handleInbound($buyer->phone, null, null, MessageChannel::SIMULATOR, null, null, 'po/sample.pdf');

    expect($r1['action'])->toBe('DISPATCHED_NEW_ORDER_AGENT')
        ->and($r2['action'])->toBe('DISPATCHED_NEW_ORDER_AGENT')
        ->and($r3['action'])->toBe('DISPATCHED_NEW_ORDER_AGENT')
        ->and(SalesOrder::query()->count())->toBe($ordersBefore + 3);

    Bus::assertDispatched(RunFulfillmentAgent::class, 3);
});

test('short replies still route to BUYER_REPLY when buyer has an active AWAITING_BUYER order', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    SalesOrder::create([
        'order_code' => 'SO-FILTER-WAIT-01',
        'buyer_id' => $buyer->id,
        'source' => 'SIMULATOR',
        'status' => OrderStatus::AWAITING_BUYER,
        'revision' => 1,
        'total_amount' => 100000,
        'anomaly_flags' => [],
        'confirm_expires_at' => Carbon::now()->addHours(24),
    ]);

    $router = app(InboundMessageRouter::class);
    $result = $router->handleInbound($buyer->phone, 'ok siap', null, MessageChannel::SIMULATOR);

    expect($result['action'])->toBe('DISPATCHED_BUYER_REPLY_AGENT');
    Bus::assertDispatched(RunFulfillmentAgent::class, 1);
});

test('simulator endpoint does not create an order for pure greeting text', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $manager = User::query()->where('role', 'MANAGER')->firstOrFail();
    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $ordersBefore = SalesOrder::query()->count();

    $this->actingAs($manager)
        ->post("/simulator/{$buyer->id}/messages", ['text' => 'Halo admin'])
        ->assertRedirect("/simulator?buyer={$buyer->id}")
        ->assertSessionHas('success', 'Pesan terdeteksi bukan pesanan, sehingga tidak dimasukkan ke Pesanan Masuk.');

    expect(SalesOrder::query()->count())->toBe($ordersBefore);
    Bus::assertNotDispatched(RunFulfillmentAgent::class);
});

test('buyer clarification reply merges into recent NEEDS_REVIEW order instead of creating a new SO', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $reviewOrder = SalesOrder::create([
        'order_code' => 'SO-REVIEW-0001',
        'buyer_id' => $buyer->id,
        'source' => 'SIMULATOR',
        'raw_text' => 'mi sedap 2 dus deh',
        'status' => OrderStatus::NEEDS_REVIEW,
        'revision' => 1,
        'total_amount' => 0,
        'anomaly_flags' => ['LOW_CONFIDENCE_MATCH'],
    ]);
    $ordersBefore = SalesOrder::query()->count();

    $router = app(InboundMessageRouter::class);
    $result = $router->handleInbound($buyer->phone, 'mi sedap yang goreng mas', null, MessageChannel::SIMULATOR);

    $reviewOrder->refresh();

    expect($result['action'])->toBe('DISPATCHED_REVIEW_CLARIFICATION_AGENT')
        ->and($result['order']?->id)->toBe($reviewOrder->id)
        ->and($result['message']->sales_order_id)->toBe($reviewOrder->id)
        ->and(SalesOrder::query()->count())->toBe($ordersBefore)
        ->and($reviewOrder->raw_text)->toContain('mi sedap 2 dus deh')
        ->and($reviewOrder->raw_text)->toContain('mi sedap yang goreng mas');

    Bus::assertDispatched(RunFulfillmentAgent::class, function (RunFulfillmentAgent $job) use ($reviewOrder): bool {
        return $job->salesOrderId === $reviewOrder->id
            && $job->trigger === AgentTrigger::RERUN
            && $job->inboundText === 'mi sedap yang goreng mas';
    });
});

test('pure greeting does not overwrite or rerun a recent NEEDS_REVIEW order', function () {
    Bus::fake([RunFulfillmentAgent::class]);

    $buyer = Buyer::query()->where('store_name', 'Toko Sumber Rejeki')->firstOrFail();
    $reviewOrder = SalesOrder::create([
        'order_code' => 'SO-REVIEW-0002',
        'buyer_id' => $buyer->id,
        'source' => 'SIMULATOR',
        'raw_text' => 'mi sedap 2 dus deh',
        'status' => OrderStatus::NEEDS_REVIEW,
        'revision' => 1,
        'total_amount' => 0,
        'anomaly_flags' => ['LOW_CONFIDENCE_MATCH'],
    ]);
    $ordersBefore = SalesOrder::query()->count();

    $router = app(InboundMessageRouter::class);
    $result = $router->handleInbound($buyer->phone, 'halo admin', null, MessageChannel::SIMULATOR);

    $reviewOrder->refresh();

    expect($result['action'])->toBe('IGNORED_NON_ORDER')
        ->and(SalesOrder::query()->count())->toBe($ordersBefore)
        ->and($reviewOrder->raw_text)->toBe('mi sedap 2 dus deh');

    Bus::assertNotDispatched(RunFulfillmentAgent::class);
});
