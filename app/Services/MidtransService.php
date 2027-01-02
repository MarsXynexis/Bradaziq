<?php

namespace App\Services;

use App\Models\Invoice;
use App\Models\SalesOrder;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Throwable;

class MidtransService
{
    /**
     * @return array{snap_token: string, payment_url: string}
     */
    public function createSnapTransaction(Invoice $invoice, SalesOrder $order): array
    {
        $serverKey = (string) config('services.midtrans.server_key', '');
        if ($serverKey === '') {
            if ((bool) config('erp.demo_mode')) {
                return [
                    'snap_token' => "DEMO-SNAP-{$invoice->invoice_no}",
                    'payment_url' => url("/orders/{$order->id}?demo_pay=1"),
                ];
            }

            throw new RuntimeException('MIDTRANS_SERVER_KEY belum dikonfigurasi.');
        }

        $order->loadMissing('buyer', 'items.product');

        $itemDetails = [];
        foreach ($order->items as $item) {
            $qty = max(0, $item->approved_qty ?? $item->fulfillable_qty);
            if ($qty === 0) {
                continue;
            }

            $itemDetails[] = [
                'id' => $item->product->sku ?? "ITEM-{$item->id}",
                'price' => $item->unit_price,
                'quantity' => $qty,
                'name' => mb_substr($item->product->name ?? $item->raw_name, 0, 50),
            ];
        }

        $expiryHours = (int) config('erp.order_payment_expiry_hours', 24);
        $payload = [
            'transaction_details' => [
                'order_id' => $invoice->invoice_no,
                'gross_amount' => $invoice->amount,
            ],
            'item_details' => $itemDetails,
            'customer_details' => [
                'first_name' => $order->buyer->store_name ?? 'Mitra B2B',
                'phone' => $order->buyer->phone ?? '',
            ],
            'expiry' => [
                'unit' => 'hour',
                'duration' => max(1, $expiryHours),
            ],
            'credit_card' => [
                'secure' => (bool) config('services.midtrans.is_3ds', true),
            ],
            'callbacks' => [
                'finish' => route('payment.finish'),
            ],
        ];

        /** @var Response $response */
        $response = $this->httpClient($serverKey)
            ->post("{$this->snapBaseUrl()}/transactions", $payload);

        if (! $response->successful()) {
            throw new RuntimeException("Gagal membuat transaksi Midtrans Snap (HTTP {$response->status()}).");
        }

        $json = $response->json();
        if (! is_array($json) || empty($json['token']) || empty($json['redirect_url'])) {
            throw new RuntimeException('Respons Midtrans Snap tidak memuat token atau redirect_url.');
        }

        return [
            'snap_token' => (string) $json['token'],
            'payment_url' => (string) $json['redirect_url'],
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function verifyWebhookSignature(array $payload): bool
    {
        $signatureSecret = (string) config('services.midtrans.signature_key', '');
        $signingKey = $signatureSecret !== ''
            ? $signatureSecret
            : (string) config('services.midtrans.server_key', '');
        $orderId = isset($payload['order_id']) ? (string) $payload['order_id'] : '';
        $statusCode = isset($payload['status_code']) ? (string) $payload['status_code'] : '';
        // Keep exact raw string from payload (e.g. "100000.00") as Midtrans hashes that literal.
        $grossAmount = isset($payload['gross_amount']) ? (string) $payload['gross_amount'] : '';
        $signatureKey = isset($payload['signature_key']) ? (string) $payload['signature_key'] : '';

        if ($signingKey === '' || $orderId === '' || $statusCode === '' || $grossAmount === '' || $signatureKey === '') {
            return false;
        }

        $expected = hash('sha512', $orderId.$statusCode.$grossAmount.$signingKey);

        return hash_equals($expected, $signatureKey);
    }

    /**
     * @return array<string, mixed>
     */
    public function fetchTransactionStatus(string $orderId): array
    {
        $serverKey = (string) config('services.midtrans.server_key', '');
        if ($serverKey === '') {
            throw new RuntimeException('MIDTRANS_SERVER_KEY belum dikonfigurasi.');
        }

        /** @var Response $response */
        $response = $this->httpClient($serverKey)
            ->get("{$this->apiBaseUrl()}/v2/{$orderId}/status");

        if (! $response->successful()) {
            throw new RuntimeException("Gagal memeriksa status Midtrans {$orderId} (HTTP {$response->status()}).");
        }

        $json = $response->json();

        return is_array($json) ? $json : [];
    }

    private function httpClient(string $serverKey): PendingRequest
    {
        return Http::withBasicAuth($serverKey, '')
            ->acceptJson()
            ->timeout(15)
            ->retry(
                3,
                800,
                fn (Throwable $e, PendingRequest $request): bool => $e instanceof ConnectionException
                    || ($e instanceof RequestException && $e->response->serverError()),
                throw: false,
            );
    }

    private function snapBaseUrl(): string
    {
        return (bool) config('services.midtrans.is_production', false)
            ? 'https://app.midtrans.com/snap/v1'
            : 'https://app.sandbox.midtrans.com/snap/v1';
    }

    private function apiBaseUrl(): string
    {
        return (bool) config('services.midtrans.is_production', false)
            ? 'https://api.midtrans.com'
            : 'https://api.sandbox.midtrans.com';
    }
}
