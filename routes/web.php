<?php

use App\Http\Controllers\AuditLogController;
use App\Http\Controllers\BuyerController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DemoSettingsController;
use App\Http\Controllers\DocumentDownloadController;
use App\Http\Controllers\InventoryController;
use App\Http\Controllers\PaymentReturnController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\SalesOrderController;
use App\Http\Controllers\SimulatorController;
use App\Http\Controllers\WebhookController;
use Illuminate\Support\Facades\Route;

Route::inertia('/', 'welcome')->name('home');
Route::get('payment/finish', PaymentReturnController::class)
    ->middleware('throttle:20,1')
    ->name('payment.finish');

Route::prefix('webhooks')->name('webhooks.')->group(function () {
    Route::get('whatsapp', [WebhookController::class, 'verifyWhatsApp'])->name('whatsapp.verify');
    Route::post('whatsapp', [WebhookController::class, 'handleWhatsApp'])->name('whatsapp.handle');
    Route::post('baileys', [WebhookController::class, 'handleBaileys'])->name('baileys.handle');
    Route::post('midtrans', [WebhookController::class, 'handleMidtrans'])->name('midtrans.handle');
});

Route::middleware('signed')->prefix('documents')->name('documents.')->group(function () {
    Route::get('invoices/{invoice}', [DocumentDownloadController::class, 'invoice'])->name('invoice');
    Route::get('receipts/{invoice}', [DocumentDownloadController::class, 'receipt'])->name('receipt');
    Route::get('delivery-orders/{deliveryOrder}', [DocumentDownloadController::class, 'deliveryOrder'])->name('delivery-order');
});

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('dashboard', [DashboardController::class, 'index'])->name('dashboard');

    Route::get('orders', [SalesOrderController::class, 'index'])->name('orders.index');
    Route::get('approvals', [SalesOrderController::class, 'approvals'])->name('approvals.index');
    Route::post('orders/upload', [SalesOrderController::class, 'upload'])->middleware('throttle:20,1')->name('orders.upload');
    Route::post('orders/paste', [SalesOrderController::class, 'paste'])->middleware('throttle:20,1')->name('orders.paste');
    Route::get('orders/{salesOrder}', [SalesOrderController::class, 'show'])->name('orders.show');
    Route::get('orders/{salesOrder}/raw-file', [SalesOrderController::class, 'rawFile'])->name('orders.raw-file');
    Route::post('orders/{salesOrder}/resolve', [SalesOrderController::class, 'resolve'])->middleware('throttle:10,1')->name('orders.resolve');
    Route::post('orders/{salesOrder}/buyer-decision', [SalesOrderController::class, 'buyerDecision'])->name('orders.buyer-decision');
    Route::post('orders/{salesOrder}/rerun', [SalesOrderController::class, 'rerun'])->middleware('throttle:10,1')->name('orders.rerun');
    Route::post('orders/{salesOrder}/approve', [SalesOrderController::class, 'approve'])->name('orders.approve');
    Route::post('orders/{salesOrder}/reject', [SalesOrderController::class, 'reject'])->name('orders.reject');
    Route::post('orders/{salesOrder}/cancel', [SalesOrderController::class, 'cancel'])->name('orders.cancel');
    Route::post('orders/{salesOrder}/simulate-payment', [SalesOrderController::class, 'simulatePayment'])->name('orders.simulate-payment');
    Route::post('orders/{salesOrder}/ship', [SalesOrderController::class, 'ship'])->name('orders.ship');
    Route::post('orders/{salesOrder}/messages', [SalesOrderController::class, 'sendMessage'])->middleware('throttle:20,1')->name('orders.messages.send');

    Route::get('simulator', [SimulatorController::class, 'index'])->name('simulator.index');
    Route::post('simulator/{buyer}/messages', [SimulatorController::class, 'sendMessage'])->middleware('throttle:10,1')->name('simulator.messages');

    Route::get('inventory', [InventoryController::class, 'index'])->name('inventory.index');
    Route::post('goods-receipts', [InventoryController::class, 'storeGoodsReceipt'])->name('goods-receipts.store');
    Route::post('inventory/products/{product}/adjust', [InventoryController::class, 'adjustStock'])->name('inventory.adjust');

    Route::resource('products', ProductController::class)->except(['show']);

    Route::get('buyers', [BuyerController::class, 'index'])->name('buyers.index');
    Route::post('buyers', [BuyerController::class, 'store'])->name('buyers.store');
    Route::get('buyers/{buyer}', [BuyerController::class, 'show'])->name('buyers.show');
    Route::put('buyers/{buyer}', [BuyerController::class, 'update'])->name('buyers.update');
    Route::delete('buyers/{buyer}', [BuyerController::class, 'destroy'])->name('buyers.destroy');

    Route::get('audit-logs', [AuditLogController::class, 'index'])->name('audit-logs.index');
    Route::get('audit-logs/export', [AuditLogController::class, 'export'])->name('audit-logs.export');

    Route::get('demo-settings', [DemoSettingsController::class, 'index'])->name('demo.settings');
    Route::post('demo-settings/check', [DemoSettingsController::class, 'checkIntegrations'])->name('demo.check');
    Route::post('demo/clear-orders', [DemoSettingsController::class, 'clearOrders'])->name('demo.clear-orders');
    Route::post('demo/reset', [DemoSettingsController::class, 'reset'])->name('demo.reset');
});

require __DIR__.'/settings.php';
