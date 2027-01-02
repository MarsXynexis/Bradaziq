<?php

namespace App\Services;

use App\Enums\OrderStatus;
use App\Models\Invoice;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;

class WhatsAppMessageFormatter
{
    public function orderConfirmation(SalesOrder $order): string
    {
        if (! $order->relationLoaded('items')) {
            $order->loadMissing('items.product');
        }

        $hasBackorder = $order->items->contains(fn (SalesOrderItem $item): bool => $item->backorder_qty > 0);
        $lines = [
            '*KONFIRMASI PESANAN*',
            "No. Pesanan: *{$order->order_code}* (Rev. {$order->revision})",
            '',
            'Mohon periksa rincian pesanan berikut:',
            '',
        ];

        $index = 1;
        foreach ($order->items as $item) {
            $name = $item->product->name ?? $item->raw_name;
            $unit = $item->product->unit ?? ($item->raw_unit ?? 'unit');
            $unitPrice = $this->rupiah($item->unit_price);
            $subtotal = $this->rupiah($item->subtotal);

            $lines[] = "{$index}. *{$name}*";

            if ($hasBackorder) {
                if ($item->backorder_qty > 0) {
                    if ($item->fulfillable_qty > 0) {
                        $lines[] = "   Pesan: {$item->requested_qty} {$unit} | {$item->fulfillable_qty} {$unit} x {$unitPrice} = *{$subtotal}*";
                        $lines[] = "   _Stok: Tersedia {$item->fulfillable_qty} {$unit}, kurang {$item->backorder_qty} {$unit}_";
                    } else {
                        $lines[] = "   Pesan: {$item->requested_qty} {$unit} | Estimasi: {$unitPrice}/{$unit} = *{$subtotal}*";
                        $lines[] = "   _Stok: Kosong, kurang {$item->backorder_qty} {$unit}_";
                    }
                } else {
                    $lines[] = "   {$item->requested_qty} {$unit} x {$unitPrice} = *{$subtotal}*";
                    $lines[] = "   _Stok: Tersedia penuh ({$item->fulfillable_qty} {$unit})_";
                }
            } else {
                $lines[] = "   {$item->requested_qty} {$unit} x {$unitPrice} = *{$subtotal}*";
            }

            $lines[] = '';
            $index++;
        }

        if (! $hasBackorder) {
            $lines[] = 'Status Stok: Seluruh item tersedia penuh';
        }

        $lines[] = "*Total Sementara: {$this->rupiah($order->total_amount)}*";
        $lines[] = '';
        $lines[] = $hasBackorder
            ? '_Catatan: Sebagian stok belum mencukupi. Total dihitung dari jumlah tersedia; harga bersifat estimasi dan final setelah verifikasi Manajer._'
            : '_Catatan: Harga di atas bersifat estimasi dan final setelah verifikasi Manajer._';

        return implode("\n", $lines);
    }

    /**
     * @param  array<int, string>  $adjustmentNotes
     */
    public function orderApprovedInvoiceCaption(
        SalesOrder $order,
        Invoice $invoice,
        array $adjustmentNotes = [],
    ): string {
        $lines = [
            '*PESANAN DISETUJUI*',
            '',
            'Pesanan Anda telah diverifikasi dan disetujui. Invoice resmi terlampir pada dokumen PDF di atas.',
            '',
            "No. Pesanan: *{$order->order_code}*",
            "No. Invoice: *{$invoice->invoice_no}*",
            "Total Tagihan: *{$this->rupiah($invoice->amount)}*",
        ];

        if ($adjustmentNotes !== []) {
            $lines[] = '';
            $lines[] = '*Penyesuaian Kuantitas:*';
            foreach ($adjustmentNotes as $note) {
                $lines[] = "- {$note}";
            }
        }

        return implode("\n", $lines);
    }

    /**
     * @param  array<int, string>  $adjustmentNotes
     */
    public function orderApprovedInvoiceFallback(
        SalesOrder $order,
        Invoice $invoice,
        string $invoiceUrl,
        array $adjustmentNotes = [],
    ): string {
        $lines = [
            '*PESANAN DISETUJUI*',
            '',
            'Pesanan Anda telah diverifikasi dan disetujui.',
            '',
            "No. Pesanan: *{$order->order_code}*",
            "No. Invoice: *{$invoice->invoice_no}*",
            "Total Tagihan: *{$this->rupiah($invoice->amount)}*",
        ];

        if ($adjustmentNotes !== []) {
            $lines[] = '';
            $lines[] = '*Penyesuaian Kuantitas:*';
            foreach ($adjustmentNotes as $note) {
                $lines[] = "- {$note}";
            }
        }

        $lines[] = '';
        $lines[] = "Unduh Invoice PDF:\n{$invoiceUrl}";

        return implode("\n", $lines);
    }

    public function paymentLinkMessage(int $expiryHours, ?string $paymentUrl): string
    {
        if ($paymentUrl !== null) {
            return implode("\n", [
                '*TAUTAN PEMBAYARAN*',
                '',
                "Silakan selesaikan pembayaran melalui tautan berikut (berlaku {$expiryHours} jam):",
                $paymentUrl,
                '',
                '_Stok pesanan akan dikunci setelah pembayaran terkonfirmasi lunas._',
            ]);
        }

        return implode("\n", [
            '*TAUTAN PEMBAYARAN*',
            '',
            'Tautan pembayaran sedang diproses. Mohon menunggu informasi selanjutnya dari tim kami.',
        ]);
    }

    public function paymentReceivedReceiptCaption(
        SalesOrder $order,
        string $receiptNo,
        int $amount,
        bool $isDemo = false,
    ): string {
        $demoTag = $isDemo ? ' [DEMO]' : '';

        return implode("\n", [
            "*PEMBAYARAN DITERIMA{$demoTag}*",
            '',
            'Pembayaran untuk pesanan Anda telah kami terima. Kwitansi resmi terlampir pada dokumen PDF di atas.',
            '',
            "No. Pesanan: *{$order->order_code}*",
            "No. Kwitansi: *{$receiptNo}*",
            "Total Dibayar: *{$this->rupiah($amount)}*",
            '',
            '_Mohon menunggu informasi selanjutnya untuk status pengiriman pesanan Anda._',
        ]);
    }

    public function paymentReceivedReceiptFallback(
        SalesOrder $order,
        string $receiptNo,
        int $amount,
        string $receiptUrl,
        bool $isDemo = false,
    ): string {
        $demoTag = $isDemo ? ' [DEMO]' : '';

        return implode("\n", [
            "*PEMBAYARAN DITERIMA{$demoTag}*",
            '',
            'Pembayaran untuk pesanan Anda telah kami terima.',
            '',
            "No. Pesanan: *{$order->order_code}*",
            "No. Kwitansi: *{$receiptNo}*",
            "Total Dibayar: *{$this->rupiah($amount)}*",
            '',
            "Unduh Kwitansi PDF:\n{$receiptUrl}",
            '',
            '_Mohon menunggu informasi selanjutnya untuk status pengiriman pesanan Anda._',
        ]);
    }

    public function orderReceived(SalesOrder $order): string
    {
        return implode("\n", [
            '*PESANAN DITERIMA*',
            '',
            "Pesanan *{$order->order_code}* sudah kami terima dan sedang diproses.",
            '_Mohon tunggu sebentar untuk rincian konfirmasinya._',
        ]);
    }

    public function buyerReplyReceived(SalesOrder $order): string
    {
        return implode("\n", [
            '*PESAN DITERIMA*',
            '',
            "Pesan Anda untuk pesanan *{$order->order_code}* sudah kami terima dan sedang diproses.",
            '_Mohon tunggu sebentar._',
        ]);
    }

    public function buyerDecisionReply(SalesOrder $order, ?SalesOrder $childBackorder = null): string
    {
        return match ($order->status) {
            OrderStatus::PENDING_APPROVAL => $childBackorder instanceof SalesOrder
                ? implode("\n", [
                    '*KONFIRMASI DITERIMA*',
                    '',
                    "Pesanan *{$order->order_code}* diteruskan untuk verifikasi Manajer.",
                    "Sisa stok dicatat sebagai backorder *{$childBackorder->order_code}* dengan harga terkunci.",
                ])
                : implode("\n", [
                    '*KONFIRMASI DITERIMA*',
                    '',
                    "Konfirmasi pesanan *{$order->order_code}* telah kami terima dan sedang menunggu verifikasi Manajer.",
                ]),
            OrderStatus::WAITING_STOCK => implode("\n", [
                '*ANTRIAN TUNGGU STOK*',
                '',
                "Pesanan *{$order->order_code}* dicatat dalam antrean tunggu stok dengan harga terkunci.",
                '_Kami akan segera menginformasikan saat stok kembali tersedia._',
            ]),
            OrderStatus::CANCELLED => implode("\n", [
                '*PESANAN DIBATALKAN*',
                '',
                "Pesanan *{$order->order_code}* telah dibatalkan dan reservasi stok telah dilepas.",
            ]),
            default => implode("\n", [
                '*PEMBARUAN PESANAN*',
                '',
                "Pembaruan pesanan *{$order->order_code}* telah dicatat.",
            ]),
        };
    }

    public function orderRejected(SalesOrder $order): string
    {
        return implode("\n", [
            '*PESANAN BELUM DAPAT DIPROSES*',
            '',
            "Mohon maaf, pesanan *{$order->order_code}* belum dapat kami proses saat ini.",
            '_Silakan hubungi tim kami untuk bantuan lebih lanjut._',
        ]);
    }

    public function orderCancelled(SalesOrder $order): string
    {
        return implode("\n", [
            '*PESANAN DIBATALKAN*',
            '',
            "Pesanan *{$order->order_code}* telah dibatalkan dan reservasi stok telah dilepas.",
            '_Silakan hubungi kami apabila Anda ingin memesan produk lain._',
        ]);
    }

    public function orderExpired(SalesOrder $order, string $reason): string
    {
        return implode("\n", [
            '*PESANAN KEDALUWARSA*',
            '',
            "Pesanan *{$order->order_code}* telah kedaluwarsa ({$reason}).",
            'Reservasi stok telah dilepas.',
        ]);
    }

    public function backorderReady(SalesOrder $order): string
    {
        return implode("\n", [
            '*STOK BACKORDER TERSEDIA*',
            '',
            "Stok untuk pesanan backorder *{$order->order_code}* kini sudah tersedia dan sedang diverifikasi oleh tim kami.",
        ]);
    }

    public function orderShipped(SalesOrder $order, string $doNo): string
    {
        return implode("\n", [
            '*PESANAN DIKIRIM*',
            '',
            "Pesanan *{$order->order_code}* telah dikirim dari gudang.",
            "No. Delivery Order: *{$doNo}*",
        ]);
    }

    private function rupiah(int $amount): string
    {
        return 'Rp'.number_format($amount, 0, ',', '.');
    }
}
