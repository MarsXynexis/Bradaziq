<?php

namespace App\Http\Controllers;

use App\Enums\InvoiceStatus;
use App\Models\DeliveryOrder;
use App\Models\Invoice;
use App\Services\PdfDocumentService;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DocumentDownloadController extends Controller
{
    public function invoice(Invoice $invoice): StreamedResponse
    {
        if (! $invoice->pdf_path || ! Storage::disk('local')->exists($invoice->pdf_path)) {
            abort(404);
        }

        return Storage::disk('local')->download(
            $invoice->pdf_path,
            "{$invoice->invoice_no}.pdf",
            ['Content-Type' => 'application/pdf'],
        );
    }

    public function receipt(Invoice $invoice, PdfDocumentService $pdf): StreamedResponse
    {
        if ($invoice->status !== InvoiceStatus::PAID) {
            abort(404);
        }

        $receiptNo = $pdf->receiptNumber($invoice);
        $path = $pdf->receiptPath($invoice);

        if (! Storage::disk('local')->exists($path)) {
            $pdf->generateReceiptPdf($invoice);
        }

        return Storage::disk('local')->download(
            $path,
            "{$receiptNo}.pdf",
            ['Content-Type' => 'application/pdf'],
        );
    }

    public function deliveryOrder(DeliveryOrder $deliveryOrder): StreamedResponse
    {
        if (! $deliveryOrder->pdf_path || ! Storage::disk('local')->exists($deliveryOrder->pdf_path)) {
            abort(404);
        }

        return Storage::disk('local')->download(
            $deliveryOrder->pdf_path,
            "{$deliveryOrder->do_no}.pdf",
            ['Content-Type' => 'application/pdf'],
        );
    }
}
