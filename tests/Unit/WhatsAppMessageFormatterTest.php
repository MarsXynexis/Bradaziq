<?php

use App\Models\Invoice;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;
use App\Services\WhatsAppMessageFormatter;
use Illuminate\Database\Eloquent\Collection;

test('order confirmation formats full-stock items cleanly with single stock summary line', function () {
    $formatter = new WhatsAppMessageFormatter;

    $order = new SalesOrder([
        'order_code' => 'SO-20270102-0005',
        'revision' => 1,
        'total_amount' => 840000,
    ]);

    $item1 = new SalesOrderItem([
        'raw_name' => 'Sabun Mandi Lifebuoy Total 10 (72 pcs)',
        'raw_unit' => 'dus',
        'requested_qty' => 1,
        'fulfillable_qty' => 1,
        'backorder_qty' => 0,
        'unit_price' => 324000,
        'subtotal' => 324000,
    ]);
    $item1->setRelation('product', new Product(['name' => 'Sabun Mandi Lifebuoy Total 10 (72 pcs)', 'unit' => 'dus']));

    $item2 = new SalesOrderItem([
        'raw_name' => 'Saus Sambal ABC 335ml (24 botol)',
        'raw_unit' => 'dus',
        'requested_qty' => 1,
        'fulfillable_qty' => 1,
        'backorder_qty' => 0,
        'unit_price' => 312000,
        'subtotal' => 312000,
    ]);
    $item2->setRelation('product', new Product(['name' => 'Saus Sambal ABC 335ml (24 botol)', 'unit' => 'dus']));

    $order->setRelation('items', new Collection([$item1, $item2]));

    $text = $formatter->orderConfirmation($order);

    expect($text)->toContain('*KONFIRMASI PESANAN*')
        ->and($text)->toContain('No. Pesanan: *SO-20270102-0005* (Rev. 1)')
        ->and($text)->toContain('1. *Sabun Mandi Lifebuoy Total 10 (72 pcs)*')
        ->and($text)->toContain('   1 dus x Rp324.000 = *Rp324.000*')
        ->and($text)->toContain('Status Stok: Seluruh item tersedia penuh')
        ->and($text)->toContain('*Total Sementara: Rp840.000*')
        ->and($text)->not->toContain('_Stok:');
});

test('order confirmation displays per-item stock shortage details when backorder exists', function () {
    $formatter = new WhatsAppMessageFormatter;

    $order = new SalesOrder([
        'order_code' => 'SO-20270102-0009',
        'revision' => 2,
        'total_amount' => 2256000,
    ]);

    $shortItem = new SalesOrderItem([
        'raw_name' => 'Sabun Mandi Lifebuoy Total 10 (72 pcs)',
        'raw_unit' => 'dus',
        'requested_qty' => 10,
        'fulfillable_qty' => 6,
        'backorder_qty' => 4,
        'unit_price' => 324000,
        'subtotal' => 1944000,
    ]);
    $shortItem->setRelation('product', new Product(['name' => 'Sabun Mandi Lifebuoy Total 10 (72 pcs)', 'unit' => 'dus']));

    $fullItem = new SalesOrderItem([
        'raw_name' => 'Saus Sambal ABC 335ml (24 botol)',
        'raw_unit' => 'dus',
        'requested_qty' => 1,
        'fulfillable_qty' => 1,
        'backorder_qty' => 0,
        'unit_price' => 312000,
        'subtotal' => 312000,
    ]);
    $fullItem->setRelation('product', new Product(['name' => 'Saus Sambal ABC 335ml (24 botol)', 'unit' => 'dus']));

    $order->setRelation('items', new Collection([$shortItem, $fullItem]));

    $text = $formatter->orderConfirmation($order);

    expect($text)->toContain('Pesan: 10 dus | 6 dus x Rp324.000 = *Rp1.944.000*')
        ->and($text)->toContain('_Stok: Tersedia 6 dus, kurang 4 dus_')
        ->and($text)->toContain('_Stok: Tersedia penuh (1 dus)_')
        ->and($text)->not->toContain('Seluruh item tersedia penuh')
        ->and($text)->toContain('Sebagian stok belum mencukupi');
});

test('approved invoice caption omits URL while fallback includes download URL', function () {
    $formatter = new WhatsAppMessageFormatter;
    $order = new SalesOrder(['order_code' => 'SO-20270102-0005']);
    $invoice = new Invoice(['invoice_no' => 'INV-20270102-0005', 'amount' => 840000]);
    $url = 'https://example.test/documents/invoices/46?signature=abc';

    $caption = $formatter->orderApprovedInvoiceCaption($order, $invoice, ['Indomie: 10 -> 8 dus']);
    $fallback = $formatter->orderApprovedInvoiceFallback($order, $invoice, $url, ['Indomie: 10 -> 8 dus']);

    expect($caption)->toContain('*PESANAN DISETUJUI*')
        ->and($caption)->toContain('No. Invoice: *INV-20270102-0005*')
        ->and($caption)->toContain('*Penyesuaian Kuantitas:*')
        ->and($caption)->toContain('- Indomie: 10 -> 8 dus')
        ->and($caption)->not->toContain($url)
        ->and($fallback)->toContain("Unduh Invoice PDF:\n{$url}");
});
