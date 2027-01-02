<?php

namespace App\Http\Controllers;

use App\Enums\InvoiceStatus;
use App\Models\Invoice;
use App\Services\FulfillmentService;
use App\Services\MidtransService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class PaymentReturnController extends Controller
{
    public function __invoke(
        Request $request,
        MidtransService $midtrans,
        FulfillmentService $fulfillment,
    ): Response {
        $orderId = trim((string) $request->query('order_id', ''));
        $txStatus = strtolower(trim((string) $request->query('transaction_status', '')));

        $invoice = $orderId !== ''
            ? Invoice::query()->where('invoice_no', $orderId)->first()
            : null;

        if (
            $invoice instanceof Invoice
            && $invoice->status === InvoiceStatus::UNPAID
            && (string) config('services.midtrans.server_key', '') !== ''
            && in_array($txStatus, ['settlement', 'capture'], true)
        ) {
            try {
                $verified = $midtrans->fetchTransactionStatus($invoice->invoice_no);
                $verifiedStatus = strtolower((string) ($verified['transaction_status'] ?? ''));
                $fraudStatus = strtolower((string) ($verified['fraud_status'] ?? ''));
                $rawGross = $verified['gross_amount'] ?? null;
                $currency = strtoupper((string) ($verified['currency'] ?? 'IDR'));

                $isPaid = ($verifiedStatus === 'settlement' || ($verifiedStatus === 'capture' && $fraudStatus === 'accept'))
                    && $currency === 'IDR'
                    && $rawGross !== null
                    && is_numeric($rawGross)
                    && (int) round((float) $rawGross) === $invoice->amount;

                if ($isPaid) {
                    $txId = trim((string) ($verified['transaction_id'] ?? ''));
                    $paymentType = isset($verified['payment_type']) ? (string) $verified['payment_type'] : null;

                    $fulfillment->settleInvoicePayment(
                        $invoice,
                        $txId !== '' ? $txId : "MID-{$invoice->invoice_no}",
                        $paymentType,
                        (int) round((float) $rawGross),
                        $verifiedStatus,
                        $verified,
                        isDemo: false,
                    );

                    $invoice->refresh();
                }
            } catch (Throwable) {
                // Keep pending state when Midtrans verification cannot be completed immediately.
            }
        }

        if ($invoice instanceof Invoice) {
            $state = match ($invoice->status) {
                InvoiceStatus::PAID => 'paid',
                InvoiceStatus::EXPIRED => 'failed',
                InvoiceStatus::UNPAID => in_array($txStatus, ['deny', 'cancel', 'expire'], true) ? 'failed' : 'pending',
            };
        } else {
            $state = in_array($txStatus, ['deny', 'cancel', 'expire'], true)
                ? 'failed'
                : ($txStatus === 'pending' ? 'pending' : 'unknown');
        }

        return Inertia::render('payment/finish', [
            'state' => $state,
            'invoiceNo' => $invoice?->invoice_no,
            'isAuthenticated' => $request->user() !== null,
        ]);
    }
}
