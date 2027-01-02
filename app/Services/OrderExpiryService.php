<?php

namespace App\Services;

use App\Enums\AgentStepKind;
use App\Enums\AgentStepStatus;
use App\Enums\InvoiceStatus;
use App\Enums\OrderStatus;
use App\Enums\ToolTier;
use App\Models\Invoice;
use App\Models\SalesOrder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Throwable;

class OrderExpiryService
{
    public function __construct(
        private InventoryService $inventory,
        private MidtransService $midtrans,
        private FulfillmentService $fulfillment,
        private WhatsAppService $whatsapp,
        private WhatsAppMessageFormatter $formatter,
        private AgentStepRecorder $steps,
    ) {}

    /**
     * @return array{expired_confirmations: int, expired_payments: int, settled_payments: int}
     */
    public function expireOverdueOrders(): array
    {
        $now = Carbon::now();
        $expiredConfirmations = 0;
        $expiredPayments = 0;
        $settledPayments = 0;

        $overdueConfirmations = SalesOrder::query()
            ->where('status', OrderStatus::AWAITING_BUYER)
            ->whereNotNull('confirm_expires_at')
            ->where('confirm_expires_at', '<=', $now)
            ->get();

        foreach ($overdueConfirmations as $candidate) {
            $didExpire = false;

            $order = DB::transaction(function () use ($candidate, &$didExpire): SalesOrder {
                $so = SalesOrder::query()->whereKey($candidate->id)->lockForUpdate()->firstOrFail();
                if ($so->status !== OrderStatus::AWAITING_BUYER) {
                    return $so;
                }

                $this->inventory->releaseReservations($so);
                $so->status = OrderStatus::EXPIRED;
                $so->save();
                $didExpire = true;

                return $so;
            });

            if (! $didExpire) {
                continue;
            }

            $expiredConfirmations++;
            $this->steps->record(
                $order,
                AgentStepKind::SYSTEM_ACTION,
                AgentStepStatus::FAILED,
                toolName: 'expire_order',
                toolTier: ToolTier::DRAFT,
                outputSummary: 'Batas waktu konfirmasi pembeli terlampaui. Soft reserve dilepas.',
                outputJson: ['reason' => 'confirmation_expired'],
            );

            $order->loadMissing('buyer');
            if ($order->buyer !== null) {
                $this->whatsapp->sendText(
                    $order->buyer,
                    $this->formatter->orderExpired($order, 'melewati batas waktu konfirmasi'),
                    $order,
                    'order_expired',
                    [$order->order_code, 'Batas waktu konfirmasi terlampaui'],
                );
            }
        }

        $overdueInvoices = Invoice::query()
            ->with('salesOrder')
            ->where('status', InvoiceStatus::UNPAID)
            ->whereNotNull('expires_at')
            ->where('expires_at', '<=', $now)
            ->whereHas('salesOrder', fn ($query) => $query->where('status', OrderStatus::AWAITING_PAYMENT))
            ->get();

        $hasMidtransKey = (string) config('services.midtrans.server_key', '') !== '';

        foreach ($overdueInvoices as $invoice) {
            $status = '';
            $fraudStatus = '';
            $verified = [];

            if ($hasMidtransKey) {
                try {
                    // Check Midtrans Status API before expiring an unpaid invoice (FR-EXE-06).
                    $verified = $this->midtrans->fetchTransactionStatus($invoice->invoice_no);
                    $status = (string) ($verified['transaction_status'] ?? '');
                    $fraudStatus = (string) ($verified['fraud_status'] ?? '');
                } catch (Throwable) {
                    $status = '';
                }
            }

            if ($status === 'settlement' || ($status === 'capture' && $fraudStatus === 'accept')) {
                $transactionId = (string) ($verified['transaction_id'] ?? "MID-{$invoice->invoice_no}");
                $paymentType = isset($verified['payment_type']) ? (string) $verified['payment_type'] : null;
                $grossAmount = (int) round((float) ($verified['gross_amount'] ?? $invoice->amount));

                $this->fulfillment->settleInvoicePayment(
                    $invoice,
                    $transactionId,
                    $paymentType,
                    $grossAmount,
                    $status,
                    $verified,
                );
                $settledPayments++;
            } else {
                $this->fulfillment->expireInvoicePayment($invoice, 'Batas waktu pembayaran 24 jam terlampaui');
                $expiredPayments++;
            }
        }

        return [
            'expired_confirmations' => $expiredConfirmations,
            'expired_payments' => $expiredPayments,
            'settled_payments' => $settledPayments,
        ];
    }
}
