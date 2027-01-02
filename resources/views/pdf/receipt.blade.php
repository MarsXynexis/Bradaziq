<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Kwitansi {{ $receiptNo }}</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #1f2937; margin: 24px; }
        .header { border-bottom: 2px solid #111827; padding-bottom: 12px; margin-bottom: 16px; }
        .header-table { width: 100%; border-collapse: collapse; margin: 0; }
        .header-table td { border: none; padding: 0; vertical-align: middle; }
        .header h1 { margin: 0 0 4px 0; font-size: 18px; }
        .badge-paid { display: inline-block; padding: 4px 10px; border: 1px solid #059669; background-color: #ecfdf5; color: #065f46; font-weight: bold; font-size: 11px; letter-spacing: 0.5px; }
        .muted { color: #6b7280; font-size: 10px; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; }
        th { background-color: #f3f4f6; font-weight: bold; }
        .num { text-align: right; }
        .meta td { border: none; padding: 2px 0; }
        .total-row td { font-weight: bold; background-color: #ecfdf5; color: #065f46; }
        .note { margin-top: 16px; padding: 8px 10px; background-color: #ecfdf5; border: 1px solid #059669; color: #065f46; font-size: 10px; }
    </style>
</head>
<body>
    <div class="header">
        <table class="header-table">
            <tr>
                <td>
                    <h1>KWITANSI PEMBAYARAN</h1>
                    <div class="muted">{{ config('app.name') }}</div>
                </td>
                <td style="text-align: right;">
                    <span class="badge-paid">LUNAS</span>
                </td>
            </tr>
        </table>
    </div>

    <table class="meta">
        <tr>
            <td style="width: 50%; vertical-align: top;">
                <strong>Diterima Dari:</strong><br>
                {{ $order->buyer?->store_name ?? 'Mitra Belum Terdaftar' }}<br>
                {{ $order->buyer?->owner_name ?? '' }}<br>
                {{ $order->buyer?->address ?? '-' }}<br>
                Telp: {{ $order->buyer?->phone ?? '-' }}
            </td>
            <td style="width: 50%; vertical-align: top;">
                <strong>No. Kwitansi:</strong> {{ $receiptNo }}<br>
                <strong>No. Invoice:</strong> {{ $invoice->invoice_no }}<br>
                <strong>No. Sales Order:</strong> {{ $order->order_code }}<br>
                <strong>Status:</strong> LUNAS<br>
                <strong>Tanggal Bayar:</strong> {{ $invoice->paid_at?->format('d/m/Y H:i') ?? now()->format('d/m/Y H:i') }} WIB
                @if ($payment)
                    <br><strong>ID Transaksi:</strong> {{ $payment->transaction_id }}
                    <br><strong>Metode:</strong> {{ $payment->payment_type ?? 'Midtrans' }}
                @endif
            </td>
        </tr>
    </table>

    <table>
        <thead>
            <tr>
                <th style="width: 6%;">No</th>
                <th style="width: 44%;">Produk</th>
                <th style="width: 12%;" class="num">Qty</th>
                <th style="width: 10%;">Satuan</th>
                <th style="width: 14%;" class="num">Harga Satuan</th>
                <th style="width: 14%;" class="num">Subtotal</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($order->items as $index => $item)
                @php
                    $billableQty = $item->approved_qty ?? $item->fulfillable_qty;
                @endphp
                @if ($billableQty > 0)
                    <tr>
                        <td>{{ $index + 1 }}</td>
                        <td>{{ $item->product?->name ?? $item->raw_name }}</td>
                        <td class="num">{{ $billableQty }}</td>
                        <td>{{ $item->product?->unit ?? $item->raw_unit ?? '-' }}</td>
                        <td class="num">Rp{{ number_format($item->unit_price, 0, ',', '.') }}</td>
                        <td class="num">Rp{{ number_format($item->subtotal, 0, ',', '.') }}</td>
                    </tr>
                @endif
            @endforeach
            <tr class="total-row">
                <td colspan="5" class="num">TOTAL DIBAYAR (LUNAS)</td>
                <td class="num">Rp{{ number_format($invoice->amount, 0, ',', '.') }}</td>
            </tr>
        </tbody>
    </table>

    <div class="note">
        Kwitansi ini merupakan bukti pembayaran sah atas pesanan Anda. Mohon menunggu konfirmasi selanjutnya untuk status pengiriman.
    </div>
</body>
</html>
