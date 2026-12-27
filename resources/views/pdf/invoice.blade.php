<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Invoice {{ $invoice->invoice_no }}</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #1f2937; margin: 24px; }
        .header { border-bottom: 2px solid #111827; padding-bottom: 12px; margin-bottom: 16px; }
        .header h1 { margin: 0 0 4px 0; font-size: 18px; }
        .muted { color: #6b7280; font-size: 10px; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; }
        th { background-color: #f3f4f6; font-weight: bold; }
        .num { text-align: right; }
        .meta td { border: none; padding: 2px 0; }
        .total-row td { font-weight: bold; background-color: #f9fafb; }
        .note { margin-top: 16px; padding: 8px 10px; background-color: #fef3c7; border: 1px solid #f59e0b; font-size: 10px; }
    </style>
</head>
<body>
    <div class="header">
        <h1>INVOICE PENJUALAN</h1>
        <div class="muted">{{ config('app.name') }}</div>
    </div>

    <table class="meta">
        <tr>
            <td style="width: 50%;">
                <strong>Kepada:</strong><br>
                {{ $order->buyer?->store_name ?? 'Mitra Belum Terdaftar' }}<br>
                {{ $order->buyer?->owner_name ?? '' }}<br>
                {{ $order->buyer?->address ?? '-' }}<br>
                Telp: {{ $order->buyer?->phone ?? '-' }}
            </td>
            <td style="width: 50%; vertical-align: top;">
                <strong>No. Invoice:</strong> {{ $invoice->invoice_no }}<br>
                <strong>No. Sales Order:</strong> {{ $order->order_code }}<br>
                <strong>Status:</strong> {{ $invoice->status->value }}<br>
                <strong>Tanggal Terbit:</strong> {{ $invoice->created_at?->format('d/m/Y H:i') ?? now()->format('d/m/Y H:i') }} WIB<br>
                <strong>Jatuh Tempo:</strong> {{ $invoice->expires_at?->format('d/m/Y H:i') ?? '-' }} WIB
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
                <tr>
                    <td>{{ $index + 1 }}</td>
                    <td>
                        {{ $item->product?->name ?? $item->raw_name }}
                        @if ($item->adjust_reason)
                            <div class="muted">Penyesuaian: {{ $item->adjust_reason }}</div>
                        @endif
                    </td>
                    <td class="num">{{ $billableQty }}</td>
                    <td>{{ $item->product?->unit ?? $item->raw_unit ?? '-' }}</td>
                    <td class="num">Rp{{ number_format($item->unit_price, 0, ',', '.') }}</td>
                    <td class="num">Rp{{ number_format($item->subtotal, 0, ',', '.') }}</td>
                </tr>
            @endforeach
            <tr class="total-row">
                <td colspan="5" class="num">TOTAL TAGIHAN (Sudah termasuk pajak)</td>
                <td class="num">Rp{{ number_format($invoice->amount, 0, ',', '.') }}</td>
            </tr>
        </tbody>
    </table>

    <div class="note">
        Pembayaran penuh dilakukan di muka melalui tautan pembayaran Midtrans sebelum batas jatuh tempo. Stok fisik gudang baru dipotong setelah pembayaran berstatus lunas.
    </div>
</body>
</html>
