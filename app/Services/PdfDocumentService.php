<?php

namespace App\Services;

use App\Models\DeliveryOrder;
use App\Models\Invoice;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

class PdfDocumentService
{
    public function generateInvoicePdf(Invoice $invoice): string
    {
        $invoice->loadMissing('salesOrder.buyer', 'salesOrder.items.product');

        $path = "documents/invoices/{$invoice->invoice_no}.pdf";
        $content = Pdf::loadView('pdf.invoice', [
            'invoice' => $invoice,
            'order' => $invoice->salesOrder,
        ])->setPaper('a4')->output();

        Storage::disk('local')->put($path, $content);

        $invoice->pdf_path = $path;
        $invoice->save();

        return $path;
    }

    public function receiptNumber(Invoice $invoice): string
    {
        $suffix = str_starts_with($invoice->invoice_no, 'INV-')
            ? substr($invoice->invoice_no, 4)
            : $invoice->invoice_no;

        return "KWT-{$suffix}";
    }

    public function receiptPath(Invoice $invoice): string
    {
        return "documents/receipts/{$this->receiptNumber($invoice)}.pdf";
    }

    public function generateReceiptPdf(Invoice $invoice): string
    {
        $invoice->loadMissing('salesOrder.buyer', 'salesOrder.items.product', 'payments');

        $receiptNo = $this->receiptNumber($invoice);
        $path = $this->receiptPath($invoice);
        $payment = $invoice->payments->sortByDesc('id')->first();

        $content = Pdf::loadView('pdf.receipt', [
            'invoice' => $invoice,
            'order' => $invoice->salesOrder,
            'receiptNo' => $receiptNo,
            'payment' => $payment,
        ])->setPaper('a4')->output();

        Storage::disk('local')->put($path, $content);

        return $path;
    }

    public function generateDeliveryOrderPdf(DeliveryOrder $deliveryOrder): string
    {
        $deliveryOrder->loadMissing('salesOrder.buyer', 'salesOrder.invoice', 'salesOrder.items.product');

        $path = "documents/delivery-orders/{$deliveryOrder->do_no}.pdf";
        $content = Pdf::loadView('pdf.delivery-order', [
            'deliveryOrder' => $deliveryOrder,
            'order' => $deliveryOrder->salesOrder,
        ])->setPaper('a4')->output();

        Storage::disk('local')->put($path, $content);

        $deliveryOrder->pdf_path = $path;
        $deliveryOrder->save();

        return $path;
    }

    public function signedInvoiceUrl(Invoice $invoice): string
    {
        return URL::temporarySignedRoute(
            'documents.invoice',
            now()->addDays(7),
            ['invoice' => $invoice->id],
        );
    }

    public function signedReceiptUrl(Invoice $invoice): string
    {
        return URL::temporarySignedRoute(
            'documents.receipt',
            now()->addDays(7),
            ['invoice' => $invoice->id],
        );
    }

    public function signedDeliveryOrderUrl(DeliveryOrder $deliveryOrder): string
    {
        return URL::temporarySignedRoute(
            'documents.delivery-order',
            now()->addDays(7),
            ['deliveryOrder' => $deliveryOrder->id],
        );
    }
}
