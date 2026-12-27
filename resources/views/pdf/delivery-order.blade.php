<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Surat Jalan {{ $deliveryOrder->do_no }}</title>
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
        .sign td { border: none; padding-top: 40px; text-align: center; width: 33%; }
    </style>
</head>
<body>
    <div class="header">
        <h1>DELIVERY ORDER / SURAT JALAN</h1>
        <div class="muted">{{ config('app.name') }}</div>
    </div>

    <table class="meta">
        <tr>
            <td style="width: 50%;">
                <strong>Tujuan Pengiriman:</strong><br>
                {{ $order->buyer?->store_name ?? 'Mitra Belum Terdaftar' }}<br>
                {{ $order->buyer?->owner_name ?? '' }}<br>
                {{ $order->buyer?->address ?? '-' }}<br>
                Telp: {{ $order->buyer?->phone ?? '-' }}
            </td>
            <td style="width: 50%; vertical-align: top;">
                <strong>No. DO:</strong> {{ $deliveryOrder->do_no }}<br>
                <strong>No. Sales Order:</strong> {{ $order->order_code }}<br>
                <strong>No. Invoice:</strong> {{ $order->invoice?->invoice_no ?? '-' }}<br>
                <strong>Tanggal Terbit:</strong> {{ $deliveryOrder->issued_at->format('d/m/Y H:i') }} WIB<br>
                <strong>Status Pembayaran:</strong> LUNAS
            </td>
        </tr>
    </table>

    <table>
        <thead>
            <tr>
                <th style="width: 6%;">No</th>
                <th style="width: 18%;">SKU</th>
                <th style="width: 52%;">Nama Produk</th>
                <th style="width: 12%;" class="num">Qty</th>
                <th style="width: 12%;">Satuan</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($order->items as $index => $item)
                @php
                    $shipQty = $item->approved_qty ?? $item->fulfillable_qty;
                @endphp
                @if ($shipQty > 0)
                    <tr>
                        <td>{{ $index + 1 }}</td>
                        <td>{{ $item->product?->sku ?? '-' }}</td>
                        <td>{{ $item->product?->name ?? $item->raw_name }}</td>
                        <td class="num">{{ $shipQty }}</td>
                        <td>{{ $item->product?->unit ?? $item->raw_unit ?? '-' }}</td>
                    </tr>
                @endif
            @endforeach
        </tbody>
    </table>

    <table class="sign">
        <tr>
            <td>Petugas Gudang<br><br><br>(____________________)</td>
            <td>Kurir / Pengirim<br><br><br>(____________________)</td>
            <td>Penerima Toko<br><br><br>(____________________)</td>
        </tr>
    </table>
</body>
</html>
