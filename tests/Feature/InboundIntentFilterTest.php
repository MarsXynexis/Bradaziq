<?php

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
