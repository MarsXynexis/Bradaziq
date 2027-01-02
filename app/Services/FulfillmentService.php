<?php

namespace App\Services;

use App\Enums\AgentStepKind;
use App\Enums\AgentStepStatus;
use App\Enums\AnomalyFlag;
use App\Enums\InvoiceStatus;
use App\Enums\OrderStatus;
use App\Enums\ToolTier;
use App\Exceptions\InsufficientStockException;
use App\Exceptions\InvalidSignatureException;
use App\Models\DeliveryOrder;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\SalesOrder;
use App\Models\User;
use DomainException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

class FulfillmentService
{
    public function __construct(
        private InventoryService $inventory,
        private PricingService $pricing,
        private PdfDocumentService $pdf,
        private MidtransService $midtrans,
        private WhatsAppService $whatsapp,
        private WhatsAppMessageFormatter $formatter,
        private AuditService $audit,
        private AgentStepRecorder $steps,
    ) {}

    /**
     * @param  array<int, int>  $approvedQuantities  Keyed by sales_order_item_id
     * @param  array<int, string>  $adjustReasons  Keyed by sales_order_item_id
     */
    public function approveOrder(
        SalesOrder $order,
        User $manager,
        array $approvedQuantities = [],
        array $adjustReasons = [],
    ): SalesOrder {
        if (! $manager->isManager()) {
            throw new DomainException('Hanya Manajer yang berwenang menyetujui pesanan.');
        }

        $expiryHours = max(1, (int) config('erp.order_payment_expiry_hours', 24));
        $adjustmentNotes = [];
        $didTransition = false;
        $invoice = null;

        try {
            $lockedOrder = DB::transaction(function () use (
                $order,
                $manager,
                $approvedQuantities,
                $adjustReasons,
                $expiryHours,
                &$adjustmentNotes,
                &$didTransition,
                &$invoice,
            ): SalesOrder {
                $so = SalesOrder::query()->whereKey($order->id)->lockForUpdate()->firstOrFail();

                if ($so->status === OrderStatus::AWAITING_PAYMENT) {
                    $invoice = $so->invoice;

                    return $so;
                }

                if ($so->status !== OrderStatus::PENDING_APPROVAL) {
                    throw new DomainException("Pesanan dengan status {$so->status->value} tidak dapat disetujui.");
                }

                $so->load('items.product', 'buyer');
                $before = [
                    'status' => $so->status->value,
                    'total_amount' => $so->total_amount,
                    'items' => $so->items->map(fn ($item): array => [
                        'id' => $item->id,
                        'fulfillable_qty' => $item->fulfillable_qty,
                        'approved_qty' => $item->approved_qty,
                    ])->all(),
                ];

                foreach ($so->items as $item) {
                    $maxQty = $item->fulfillable_qty;
                    $targetQty = array_key_exists($item->id, $approvedQuantities)
                        ? $approvedQuantities[$item->id]
                        : $maxQty;

                    if ($targetQty < 0 || $targetQty > $maxQty) {
                        throw new DomainException(
                            "Kuantitas disetujui untuk {$item->raw_name} hanya boleh antara 0 dan {$maxQty}.",
                        );
                    }

                    $reason = isset($adjustReasons[$item->id]) ? trim($adjustReasons[$item->id]) : '';
                    if ($targetQty < $maxQty && $reason === '') {
                        throw new DomainException(
                            "Alasan wajib diisi saat menurunkan kuantitas {$item->raw_name}.",
                        );
                    }

                    $item->approved_qty = $targetQty;
                    $item->adjust_reason = $targetQty < $maxQty ? $reason : null;
                    $item->save();

                    if ($targetQty < $maxQty) {
                        $label = $item->product->name ?? $item->raw_name;
                        $adjustmentNotes[] = "{$label}: {$maxQty} -> {$targetQty} ({$reason})";
                    }
                }

                $total = $this->pricing->recalculateOrderTotal($so);
                if ($total <= 0) {
                    throw new DomainException('Total tagihan harus lebih dari Rp0 untuk disetujui.');
                }

                $expiresAt = now()->addHours($expiryHours);
                $this->inventory->promoteSoftToHardReservations($so, $expiresAt);

                $so->status = OrderStatus::AWAITING_PAYMENT;
                $so->approved_by = $manager->id;
                $so->approved_at = Carbon::now();
                $so->save();

                $invoice = Invoice::create([
                    'sales_order_id' => $so->id,
                    'invoice_no' => $this->nextDocumentNumber('INV', $so),
                    'amount' => $total,
                    'status' => InvoiceStatus::UNPAID,
                    'expires_at' => $expiresAt,
                ]);

                $this->audit->log(
                    $manager,
                    'order.approved',
                    'sales_order',
                    $so->id,
                    $before,
                    [
                        'status' => $so->status->value,
                        'total_amount' => $so->total_amount,
                        'invoice_no' => $invoice->invoice_no,
                        'adjustments' => $adjustmentNotes,
                    ],
                    $adjustmentNotes === [] ? 'Disetujui sesuai konfirmasi pembeli' : implode('; ', $adjustmentNotes),
                );

                $didTransition = true;

                return $so;
            });
        } catch (InsufficientStockException $e) {
            // Re-flag outside the rolled-back transaction so Manager sees the shortage (FR-HITL-04).
            $failedOrder = SalesOrder::query()->find($order->id);
            if ($failedOrder instanceof SalesOrder) {
                $flags = is_array($failedOrder->anomaly_flags) ? $failedOrder->anomaly_flags : [];
                if (! in_array(AnomalyFlag::PARTIAL_STOCK->value, $flags, true)) {
                    $flags[] = AnomalyFlag::PARTIAL_STOCK->value;
                    $failedOrder->anomaly_flags = array_values($flags);
                    $failedOrder->save();
                }
            }

            throw $e;
        }

        if (! $didTransition || ! $invoice instanceof Invoice) {
            return $lockedOrder->load('items.product', 'invoice', 'buyer');
        }

        $this->steps->record(
            $lockedOrder,
            AgentStepKind::HUMAN_GATE,
            AgentStepStatus::SUCCESS,
            toolName: 'manager_approval',
            toolTier: ToolTier::EXECUTE,
            outputSummary: "Disetujui oleh {$manager->name} pada ".now()->format('d/m/Y H:i').' WIB',
            outputJson: ['approved_by' => $manager->name, 'adjustments' => $adjustmentNotes],
            actor: $manager,
        );

        $this->steps->record(
            $lockedOrder,
            AgentStepKind::SYSTEM_ACTION,
            AgentStepStatus::SUCCESS,
            toolName: 'commit_reservation',
            toolTier: ToolTier::EXECUTE,
            outputSummary: "Soft reserve diubah ke hard reserve; invoice {$invoice->invoice_no} dibuat.",
            outputJson: ['invoice_no' => $invoice->invoice_no, 'amount' => $invoice->amount],
            actor: $manager,
        );

        $startPdf = hrtime(true);
        $invoicePath = $this->pdf->generateInvoicePdf($invoice);
        $invoiceUrl = $this->pdf->signedInvoiceUrl($invoice);
        $this->steps->record(
            $lockedOrder,
            AgentStepKind::SYSTEM_ACTION,
            AgentStepStatus::SUCCESS,
            toolName: 'generate_invoice_pdf',
            toolTier: ToolTier::EXECUTE,
            outputSummary: "Invoice PDF {$invoice->invoice_no} diterbitkan.",
            outputJson: ['pdf_path' => $invoice->pdf_path],
            durationMs: (int) ((hrtime(true) - $startPdf) / 1_000_000),
            actor: $manager,
        );

        $paymentUrl = null;
        $startMid = hrtime(true);
        try {
            $snap = $this->midtrans->createSnapTransaction($invoice, $lockedOrder);
            $invoice->snap_token = $snap['snap_token'];
            $invoice->payment_url = $snap['payment_url'];
            $invoice->save();
            $paymentUrl = $snap['payment_url'];

            $this->steps->record(
                $lockedOrder,
                AgentStepKind::SYSTEM_ACTION,
                AgentStepStatus::SUCCESS,
                toolName: 'create_payment_link',
                toolTier: ToolTier::EXECUTE,
                outputSummary: "Tautan pembayaran Midtrans dibuat untuk {$invoice->invoice_no}.",
                outputJson: ['payment_url' => $paymentUrl],
                durationMs: (int) ((hrtime(true) - $startMid) / 1_000_000),
                actor: $manager,
            );
        } catch (Throwable $e) {
            $this->steps->record(
                $lockedOrder,
                AgentStepKind::ERROR,
                AgentStepStatus::FAILED,
                toolName: 'create_payment_link',
                toolTier: ToolTier::EXECUTE,
                outputSummary: 'Gagal membuat tautan Midtrans: '.$e->getMessage(),
                outputJson: ['error' => $e->getMessage()],
                durationMs: (int) ((hrtime(true) - $startMid) / 1_000_000),
                actor: $manager,
            );
        }

        if ($lockedOrder->buyer !== null) {
            $formattedTotal = number_format($invoice->amount, 0, ',', '.');
            $invoiceCaption = $this->formatter->orderApprovedInvoiceCaption($lockedOrder, $invoice, $adjustmentNotes);
            $invoiceFallback = $this->formatter->orderApprovedInvoiceFallback($lockedOrder, $invoice, $invoiceUrl, $adjustmentNotes);

            $invoiceMessage = $this->whatsapp->sendDocument(
                $lockedOrder->buyer,
                $invoiceCaption,
                $invoicePath,
                "{$invoice->invoice_no}.pdf",
                $invoiceUrl,
                $lockedOrder,
                'order_payment_link',
                [$invoice->invoice_no, "Rp{$formattedTotal}", $paymentUrl ?? $invoiceUrl],
                'application/pdf',
                $invoiceFallback,
            );

            $paymentBody = $this->formatter->paymentLinkMessage($expiryHours, $paymentUrl);
            $paymentMessage = $this->whatsapp->sendText(
                $lockedOrder->buyer,
                $paymentBody,
                $lockedOrder,
                'order_payment_link',
                [$invoice->invoice_no, "Rp{$formattedTotal}", $paymentUrl ?? $invoiceUrl],
            );

            $this->steps->record(
                $lockedOrder,
                AgentStepKind::SYSTEM_ACTION,
                AgentStepStatus::SUCCESS,
                toolName: 'send_whatsapp_message',
                toolTier: ToolTier::EXECUTE,
                outputSummary: "Invoice PDF & tautan pembayaran dikirim ke {$lockedOrder->buyer->store_name} ({$invoiceMessage->status->value}).",
                outputJson: [
                    'wa_message_id' => $invoiceMessage->id,
                    'status' => $invoiceMessage->status->value,
                    'payment_link_message_id' => $paymentMessage->id,
                ],
                actor: $manager,
            );
        }

        return $lockedOrder->load('items.product', 'invoice', 'buyer');
    }

    public function rejectOrder(SalesOrder $order, User $manager, string $internalReason): SalesOrder
    {
        if (! $manager->isManager()) {
            throw new DomainException('Hanya Manajer yang berwenang menolak pesanan.');
        }

        $trimmedReason = trim($internalReason);
        if ($trimmedReason === '') {
            throw new DomainException('Alasan internal penolakan wajib diisi.');
        }

        $didTransition = false;

        $lockedOrder = DB::transaction(function () use ($order, $manager, $trimmedReason, &$didTransition): SalesOrder {
            $so = SalesOrder::query()->whereKey($order->id)->lockForUpdate()->firstOrFail();

            if ($so->status === OrderStatus::REJECTED) {
                return $so;
            }

            if ($so->status !== OrderStatus::PENDING_APPROVAL) {
                throw new DomainException("Pesanan dengan status {$so->status->value} tidak dapat ditolak.");
            }

            $beforeStatus = $so->status->value;
            $this->inventory->releaseReservations($so);

            $so->status = OrderStatus::REJECTED;
            $so->rejected_reason = $trimmedReason;
            $so->save();

            $this->audit->log(
                $manager,
                'order.rejected',
                'sales_order',
                $so->id,
                ['status' => $beforeStatus],
                ['status' => $so->status->value],
                $trimmedReason,
            );

            $didTransition = true;

            return $so;
        });

        if ($didTransition) {
            $this->steps->record(
                $lockedOrder,
                AgentStepKind::HUMAN_GATE,
                AgentStepStatus::FAILED,
                toolName: 'manager_rejection',
                toolTier: ToolTier::EXECUTE,
                outputSummary: "Ditolak oleh {$manager->name}. Reservasi stok dilepas.",
                outputJson: ['rejected_by' => $manager->name, 'reason' => $trimmedReason],
                actor: $manager,
            );

            $lockedOrder->loadMissing('buyer');
            if ($lockedOrder->buyer !== null) {
                // Keep internal rejection reasons private per BR-12.
                $this->whatsapp->sendText(
                    $lockedOrder->buyer,
                    $this->formatter->orderRejected($lockedOrder),
                    $lockedOrder,
                );
            }
        }

        return $lockedOrder->load('items.product', 'buyer');
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function handleMidtransNotification(array $payload): SalesOrder
    {
        if (! $this->midtrans->verifyWebhookSignature($payload)) {
            throw new InvalidSignatureException('Tanda tangan webhook Midtrans tidak valid.');
        }

        $orderId = (string) ($payload['order_id'] ?? '');
        $invoice = Invoice::query()->where('invoice_no', $orderId)->first();
        if (! $invoice instanceof Invoice) {
            throw new DomainException("Invoice {$orderId} tidak ditemukan.");
        }

        $verified = $this->midtrans->fetchTransactionStatus($orderId);
        $status = (string) ($verified['transaction_status'] ?? $payload['transaction_status'] ?? '');
        $fraudStatus = (string) ($verified['fraud_status'] ?? $payload['fraud_status'] ?? '');
        $transactionId = (string) ($verified['transaction_id'] ?? $payload['transaction_id'] ?? '');
        $paymentType = isset($verified['payment_type']) ? (string) $verified['payment_type'] : (isset($payload['payment_type']) ? (string) $payload['payment_type'] : null);
        $rawGrossAmount = $verified['gross_amount'] ?? $payload['gross_amount'] ?? null;
        if ($rawGrossAmount === null || ! is_numeric($rawGrossAmount)) {
            throw new DomainException('Nominal gross_amount Midtrans tidak valid.');
        }

        $grossAmount = (int) round((float) $rawGrossAmount);
        $currency = strtoupper((string) ($verified['currency'] ?? $payload['currency'] ?? 'IDR'));
        if ($currency !== 'IDR') {
            throw new DomainException("Mata uang pembayaran Midtrans ({$currency}) tidak sesuai (wajib IDR).");
        }

        if ($status === 'settlement' || ($status === 'capture' && $fraudStatus === 'accept')) {
            if ($grossAmount !== $invoice->amount) {
                throw new DomainException("Nominal pembayaran Midtrans (Rp{$grossAmount}) tidak sesuai tagihan invoice (Rp{$invoice->amount}).");
            }

            return $this->settleInvoicePayment(
                $invoice,
                $transactionId !== '' ? $transactionId : "MID-{$invoice->invoice_no}",
                $paymentType,
                $grossAmount,
                $status,
                $verified !== [] ? $verified : $payload,
                isDemo: false,
            );
        }

        if (in_array($status, ['expire', 'cancel', 'deny'], true)) {
            return $this->expireInvoicePayment($invoice, "Status pembayaran Midtrans: {$status}");
        }

        if ($transactionId !== '') {
            Payment::firstOrCreate(
                ['transaction_id' => $transactionId],
                [
                    'invoice_id' => $invoice->id,
                    'provider' => 'MIDTRANS',
                    'payment_type' => $paymentType,
                    'gross_amount' => $grossAmount,
                    'transaction_status' => $status !== '' ? $status : 'pending',
                    'raw_payload' => $verified !== [] ? $verified : $payload,
                    'is_demo' => false,
                ],
            );
        }

        return $invoice->salesOrder()->firstOrFail();
    }

    public function simulateDemoPayment(SalesOrder $order, User $manager): SalesOrder
    {
        if (! $manager->isManager() || ! (bool) config('erp.demo_mode')) {
            throw new DomainException('Simulasi pembayaran hanya tersedia bagi Manajer pada mode demo.');
        }

        if ($order->status !== OrderStatus::AWAITING_PAYMENT) {
            throw new DomainException("Simulasi pembayaran hanya dapat dijalankan untuk pesanan berstatus AWAITING_PAYMENT (status saat ini: {$order->status->value}).");
        }

        $invoice = $order->invoice;
        if (! $invoice instanceof Invoice) {
            throw new DomainException('Invoice belum tersedia untuk pesanan ini.');
        }

        return $this->settleInvoicePayment(
            $invoice,
            "DEMO-{$invoice->invoice_no}-".Str::upper(Str::random(6)),
            'demo_simulation',
            $invoice->amount,
            'settlement',
            ['source' => 'demo_button', 'simulated_by' => $manager->id],
            isDemo: true,
            actor: $manager,
        );
    }

    /**
     * @param  array<string, mixed>|null  $rawPayload
     */
    public function settleInvoicePayment(
        Invoice $invoice,
        string $transactionId,
        ?string $paymentType,
        int $grossAmount,
        string $transactionStatus,
        ?array $rawPayload = null,
        bool $isDemo = false,
        ?User $actor = null,
    ): SalesOrder {
        $didSettle = false;
        $deliveryOrder = null;

        $order = DB::transaction(function () use (
            $invoice,
            $transactionId,
            $paymentType,
            $grossAmount,
            $transactionStatus,
            $rawPayload,
            $isDemo,
            $actor,
            &$didSettle,
            &$deliveryOrder,
        ): SalesOrder {
            $lockedInvoice = Invoice::query()->whereKey($invoice->id)->lockForUpdate()->firstOrFail();
            $so = SalesOrder::query()->whereKey($lockedInvoice->sales_order_id)->lockForUpdate()->firstOrFail();

            $existingPayment = Payment::query()->where('transaction_id', $transactionId)->first();
            if ($existingPayment instanceof Payment && in_array($existingPayment->transaction_status, ['settlement', 'capture'], true)) {
                $deliveryOrder = $so->deliveryOrder;

                return $so;
            }

            if (in_array($so->status, [OrderStatus::PAID, OrderStatus::SHIPPED], true)) {
                $deliveryOrder = $so->deliveryOrder;

                return $so;
            }

            if ($so->status !== OrderStatus::AWAITING_PAYMENT) {
                throw new DomainException("Pembayaran tidak dapat diselesaikan karena status pesanan {$so->status->value}.");
            }

            if ($existingPayment instanceof Payment) {
                $existingPayment->fill([
                    'payment_type' => $paymentType ?? $existingPayment->payment_type,
                    'gross_amount' => $grossAmount,
                    'transaction_status' => $transactionStatus,
                    'raw_payload' => $rawPayload,
                    'is_demo' => $isDemo,
                ]);
                $existingPayment->save();
            } else {
                Payment::create([
                    'invoice_id' => $lockedInvoice->id,
                    'provider' => 'MIDTRANS',
                    'transaction_id' => $transactionId,
                    'payment_type' => $paymentType,
                    'gross_amount' => $grossAmount,
                    'transaction_status' => $transactionStatus,
                    'raw_payload' => $rawPayload,
                    'is_demo' => $isDemo,
                ]);
            }

            $this->inventory->promoteSoftToHardReservations($so, null);

            $lockedInvoice->status = InvoiceStatus::PAID;
            $lockedInvoice->paid_at = Carbon::now();
            $lockedInvoice->save();

            $so->status = OrderStatus::PAID;
            $so->save();

            $deliveryOrder = DeliveryOrder::firstOrCreate(
                ['sales_order_id' => $so->id],
                [
                    'do_no' => $this->nextDocumentNumber('DO', $so),
                    'issued_at' => now(),
                ],
            );

            if ($isDemo && $actor instanceof User) {
                $this->audit->log(
                    $actor,
                    'order.payment_simulated',
                    'sales_order',
                    $so->id,
                    ['status' => OrderStatus::AWAITING_PAYMENT->value],
                    ['status' => OrderStatus::PAID->value, 'transaction_id' => $transactionId],
                    'Simulasi pembayaran lunas (DEMO)',
                );
            }

            $didSettle = true;

            return $so;
        });

        if (! $didSettle || ! $deliveryOrder instanceof DeliveryOrder) {
            return $order->load('items.product', 'invoice', 'deliveryOrder', 'buyer');
        }

        $demoTag = $isDemo ? ' [DEMO]' : '';
        $this->steps->record(
            $order,
            AgentStepKind::SYSTEM_ACTION,
            AgentStepStatus::SUCCESS,
            toolName: 'lock_stock',
            toolTier: ToolTier::EXECUTE,
            outputSummary: "Pembayaran lunas{$demoTag}. Stok terkunci menunggu pengiriman.",
            outputJson: ['transaction_id' => $transactionId, 'is_demo' => $isDemo],
            actor: $actor,
        );

        $startPdf = hrtime(true);
        $this->pdf->generateDeliveryOrderPdf($deliveryOrder);
        $this->steps->record(
            $order,
            AgentStepKind::SYSTEM_ACTION,
            AgentStepStatus::SUCCESS,
            toolName: 'generate_delivery_order',
            toolTier: ToolTier::EXECUTE,
            outputSummary: "Delivery Order {$deliveryOrder->do_no} diterbitkan.",
            outputJson: ['do_no' => $deliveryOrder->do_no, 'pdf_path' => $deliveryOrder->pdf_path],
            durationMs: (int) ((hrtime(true) - $startPdf) / 1_000_000),
            actor: $actor,
        );

        $order->loadMissing('buyer', 'invoice');
        $paidInvoice = $order->invoice;

        if ($paidInvoice instanceof Invoice) {
            $startReceipt = hrtime(true);
            $paidInvoice->loadMissing('payments');
            $receiptPath = $this->pdf->generateReceiptPdf($paidInvoice);
            $receiptNo = $this->pdf->receiptNumber($paidInvoice);
            $receiptUrl = $this->pdf->signedReceiptUrl($paidInvoice);

            $this->steps->record(
                $order,
                AgentStepKind::SYSTEM_ACTION,
                AgentStepStatus::SUCCESS,
                toolName: 'generate_receipt_pdf',
                toolTier: ToolTier::EXECUTE,
                outputSummary: "Kwitansi {$receiptNo} diterbitkan.",
                outputJson: ['receipt_no' => $receiptNo, 'pdf_path' => $receiptPath],
                durationMs: (int) ((hrtime(true) - $startReceipt) / 1_000_000),
                actor: $actor,
            );

            if ($order->buyer !== null) {
                $receiptCaption = $this->formatter->paymentReceivedReceiptCaption(
                    $order,
                    $receiptNo,
                    $paidInvoice->amount,
                    $isDemo,
                );
                $receiptFallback = $this->formatter->paymentReceivedReceiptFallback(
                    $order,
                    $receiptNo,
                    $paidInvoice->amount,
                    $receiptUrl,
                    $isDemo,
                );

                $receiptMessage = $this->whatsapp->sendDocument(
                    $order->buyer,
                    $receiptCaption,
                    $receiptPath,
                    "{$receiptNo}.pdf",
                    $receiptUrl,
                    $order,
                    'payment_received',
                    [$order->order_code, $receiptNo, $receiptUrl],
                    'application/pdf',
                    $receiptFallback,
                );

                $this->steps->record(
                    $order,
                    AgentStepKind::SYSTEM_ACTION,
                    AgentStepStatus::SUCCESS,
                    toolName: 'send_whatsapp_message',
                    toolTier: ToolTier::EXECUTE,
                    outputSummary: "Kwitansi {$receiptNo} & info menunggu status pengiriman dikirim ({$receiptMessage->status->value}).",
                    outputJson: [
                        'wa_message_id' => $receiptMessage->id,
                        'status' => $receiptMessage->status->value,
                    ],
                    actor: $actor,
                );
            }
        }

        return $order->load('items.product', 'invoice', 'deliveryOrder', 'buyer');
    }

    public function expireInvoicePayment(Invoice $invoice, string $reason = 'Pembayaran kedaluwarsa'): SalesOrder
    {
        $didExpire = false;

        $order = DB::transaction(function () use ($invoice, &$didExpire): SalesOrder {
            $lockedInvoice = Invoice::query()->whereKey($invoice->id)->lockForUpdate()->firstOrFail();
            $so = SalesOrder::query()->whereKey($lockedInvoice->sales_order_id)->lockForUpdate()->firstOrFail();

            if ($so->status === OrderStatus::EXPIRED || in_array($so->status, [OrderStatus::PAID, OrderStatus::SHIPPED], true)) {
                return $so;
            }

            $this->inventory->releaseReservations($so);

            $lockedInvoice->status = InvoiceStatus::EXPIRED;
            $lockedInvoice->save();

            $so->status = OrderStatus::EXPIRED;
            $so->save();

            $didExpire = true;

            return $so;
        });

        if ($didExpire) {
            $this->steps->record(
                $order,
                AgentStepKind::SYSTEM_ACTION,
                AgentStepStatus::FAILED,
                toolName: 'expire_order',
                toolTier: ToolTier::EXECUTE,
                outputSummary: "{$reason}. Hard reserve dilepas.",
                outputJson: ['reason' => $reason],
            );

            $order->loadMissing('buyer');
            if ($order->buyer !== null) {
                $this->whatsapp->sendText(
                    $order->buyer,
                    $this->formatter->orderExpired($order, $reason),
                    $order,
                    'order_expired',
                    [$order->order_code, $reason],
                );
            }
        }

        return $order->load('items.product', 'invoice', 'buyer');
    }

    public function markShipped(SalesOrder $order, User $actor): SalesOrder
    {
        $lockedOrder = DB::transaction(function () use ($order, $actor): SalesOrder {
            $so = SalesOrder::query()->whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($so->status !== OrderStatus::PAID) {
                throw new DomainException('Hanya pesanan berstatus PAID yang dapat ditandai dikirim.');
            }

            $this->inventory->consumeReservationsAndDeductStock($so, $actor);

            $so->status = OrderStatus::SHIPPED;
            $so->save();

            $do = $so->deliveryOrder;
            if ($do instanceof DeliveryOrder) {
                $do->shipped_at = Carbon::now();
                $do->save();
            }

            $this->audit->log(
                $actor,
                'order.shipped',
                'sales_order',
                $so->id,
                ['status' => OrderStatus::PAID->value],
                ['status' => OrderStatus::SHIPPED->value],
                'Pesanan ditandai dikirim',
            );

            return $so;
        });

        $this->steps->record(
            $lockedOrder,
            AgentStepKind::SYSTEM_ACTION,
            AgentStepStatus::SUCCESS,
            toolName: 'mark_shipped',
            toolTier: ToolTier::EXECUTE,
            outputSummary: "Pesanan ditandai dikirim oleh {$actor->name}. Stok fisik dipotong atomik.",
            actor: $actor,
        );

        $lockedOrder->loadMissing('buyer', 'deliveryOrder');
        if ($lockedOrder->buyer !== null) {
            $doNo = $lockedOrder->deliveryOrder->do_no ?? '-';
            $this->whatsapp->sendText(
                $lockedOrder->buyer,
                $this->formatter->orderShipped($lockedOrder, $doNo),
                $lockedOrder,
                'order_shipped',
                [$lockedOrder->order_code, $doNo],
            );
        }

        return $lockedOrder->load('items.product', 'deliveryOrder', 'buyer');
    }

    private function nextDocumentNumber(string $prefix, SalesOrder $order): string
    {
        $suffix = Str::startsWith($order->order_code, 'SO-')
            ? Str::after($order->order_code, 'SO-')
            : $order->order_code;

        return "{$prefix}-{$suffix}";
    }
}
