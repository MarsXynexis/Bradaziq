<?php

use App\Services\OrderExpiryService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('erp:expire-orders', function (OrderExpiryService $expiry) {
    $stats = $expiry->expireOverdueOrders();
    $this->info(
        "Expired confirmations: {$stats['expired_confirmations']}, expired payments: {$stats['expired_payments']}, settled payments: {$stats['settled_payments']}",
    );
})->purpose('Expire overdue buyer confirmations and unpaid Midtrans invoices');

Schedule::command('erp:expire-orders')->everyMinute()->withoutOverlapping();
