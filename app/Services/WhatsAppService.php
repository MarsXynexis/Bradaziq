<?php

namespace App\Services;

use App\Enums\BuyerChannel;
use App\Enums\MessageChannel;
use App\Enums\MessageDirection;
use App\Enums\MessageStatus;
use App\Enums\MessageType;
use App\Models\Buyer;
use App\Models\SalesOrder;
use App\Models\WaMessage;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Throwable;

class WhatsAppService
{
    /** @var array<int, string> */
    public const array ALLOWED_TEMPLATES = [
        'order_payment_link',
        'payment_received',
        'order_shipped',
        'backorder_ready',
        'order_expired',
    ];

    public function verifyWebhookSignature(string $rawPayload, ?string $signatureHeader): bool
    {
        $secret = (string) config('services.meta_wa.app_secret', '');
        if ($secret === '' || $signatureHeader === null || ! str_starts_with($signatureHeader, 'sha256=')) {
            return false;
        }

        $expected = 'sha256='.hash_hmac('sha256', $rawPayload, $secret);

        return hash_equals($expected, $signatureHeader);
    }

    public function isWithinServiceWindow(Buyer $buyer): bool
    {
        return $buyer->last_inbound_at !== null
            && $buyer->last_inbound_at->greaterThan(now()->subHours(24));
    }

    /**
     * @param  array<int, string>  $templateParams
     */
    public function sendText(
        Buyer $buyer,
        string $body,
        ?SalesOrder $order = null,
        ?string $templateFallback = null,
        array $templateParams = [],
    ): WaMessage {
        if ($buyer->channel === BuyerChannel::SIMULATOR) {
            return $this->storeSimulatorMessage($buyer, $order, MessageType::TEXT, $body);
        }

        if ($this->isBaileys()) {
            return $this->dispatchBaileys($buyer, $order, MessageType::TEXT, $body, [
                'to' => ltrim($buyer->phone, '+'),
                'text' => $body,
            ]);
        }

        if (! $this->isWithinServiceWindow($buyer)) {
            if ($templateFallback !== null && in_array($templateFallback, self::ALLOWED_TEMPLATES, true)) {
                return $this->sendTemplate($buyer, $templateFallback, $templateParams, $body, $order);
            }

            return $this->storeFallback(
                $buyer,
                $order,
                MessageType::TEXT,
                $body,
                null,
                'Di luar jendela layanan 24 jam Meta dan tidak ada template yang ditentukan.',
            );
        }

        $payload = [
            'messaging_product' => 'whatsapp',
            'to' => ltrim($buyer->phone, '+'),
            'type' => 'text',
            'text' => ['body' => $body],
        ];

        return $this->dispatchMeta($buyer, $order, MessageType::TEXT, $body, $payload);
    }

    /**
     * @param  array<int, array{id: string, title: string}>  $buttons
     */
    public function sendInteractiveButtons(
        Buyer $buyer,
        string $body,
        array $buttons,
        ?SalesOrder $order = null,
    ): WaMessage {
        $limitedButtons = array_slice(array_values($buttons), 0, 3);
        $metaPayload = [
            'messaging_product' => 'whatsapp',
            'to' => ltrim($buyer->phone, '+'),
            'type' => 'interactive',
            'interactive' => [
                'type' => 'button',
                'body' => ['text' => $body],
                'action' => [
                    'buttons' => array_map(
                        fn (array $btn): array => [
                            'type' => 'reply',
                            'reply' => [
                                'id' => $btn['id'],
                                'title' => mb_substr($btn['title'], 0, 20),
                            ],
                        ],
                        $limitedButtons,
                    ),
                ],
            ],
        ];

        if ($buyer->channel === BuyerChannel::SIMULATOR) {
            return $this->storeSimulatorMessage($buyer, $order, MessageType::INTERACTIVE, $body, [
                'buttons' => $limitedButtons,
            ]);
        }

        if ($this->isBaileys()) {
            $baileysButtons = array_map(
                fn (array $btn): array => [
                    'id' => $btn['id'],
                    'title' => mb_substr($btn['title'], 0, 20),
                ],
                $limitedButtons,
            );
            $optionsText = collect($baileysButtons)
                ->map(fn (array $btn): string => "- {$btn['title']}")
                ->implode("\n");
            $textWithOptions = $optionsText !== ''
                ? "{$body}\n\n*Balas pesan ini dengan salah satu pilihan:*\n{$optionsText}"
                : $body;
            $useButtons = (bool) config('services.baileys.use_buttons', true) && $baileysButtons !== [];

            if ($useButtons) {
                return $this->dispatchBaileys(
                    $buyer,
                    $order,
                    MessageType::INTERACTIVE,
                    $body,
                    [
                        'to' => ltrim($buyer->phone, '+'),
                        'text' => $body,
                        'buttons' => $baileysButtons,
                        'use_buttons' => true,
                    ],
                    [
                        'to' => ltrim($buyer->phone, '+'),
                        'text' => $body,
                        'footer' => 'PasokIN ERP',
                        'fallback_text' => $textWithOptions,
                        'buttons' => $baileysButtons,
                    ],
                );
            }

            return $this->dispatchBaileys(
                $buyer,
                $order,
                MessageType::INTERACTIVE,
                $textWithOptions,
                [
                    'to' => ltrim($buyer->phone, '+'),
                    'text' => $textWithOptions,
                    'buttons' => $baileysButtons,
                    'use_buttons' => false,
                ],
            );
        }

        if (! $this->isWithinServiceWindow($buyer)) {
            return $this->storeFallback(
                $buyer,
                $order,
                MessageType::INTERACTIVE,
                $body,
                ['buttons' => $limitedButtons],
                'Di luar jendela layanan 24 jam Meta untuk pesan interaktif.',
            );
        }

        return $this->dispatchMeta($buyer, $order, MessageType::INTERACTIVE, $body, $metaPayload);
    }

    /**
     * @param  array<int, string>  $bodyParameters
     */
    public function sendTemplate(
        Buyer $buyer,
        string $templateName,
        array $bodyParameters,
        string $previewBody,
        ?SalesOrder $order = null,
    ): WaMessage {
        $metaPayload = [
            'messaging_product' => 'whatsapp',
            'to' => ltrim($buyer->phone, '+'),
            'type' => 'template',
            'template' => [
                'name' => $templateName,
                'language' => ['code' => 'id'],
                'components' => $bodyParameters === [] ? [] : [
                    [
                        'type' => 'body',
                        'parameters' => array_map(
                            fn (string $value): array => ['type' => 'text', 'text' => $value],
                            array_values($bodyParameters),
                        ),
                    ],
                ],
            ],
        ];

        if ($buyer->channel === BuyerChannel::SIMULATOR) {
            return $this->storeSimulatorMessage($buyer, $order, MessageType::TEMPLATE, $previewBody, [
                'template' => $templateName,
                'parameters' => array_values($bodyParameters),
            ]);
        }

        if ($this->isBaileys()) {
            return $this->dispatchBaileys($buyer, $order, MessageType::TEMPLATE, $previewBody, [
                'to' => ltrim($buyer->phone, '+'),
                'text' => $previewBody,
                'template' => $templateName,
            ]);
        }

        if (! in_array($templateName, self::ALLOWED_TEMPLATES, true)) {
            return $this->storeFallback(
                $buyer,
                $order,
                MessageType::TEMPLATE,
                $previewBody,
                ['template' => $templateName],
                "Template {$templateName} tidak terdaftar.",
            );
        }

        return $this->dispatchMeta($buyer, $order, MessageType::TEMPLATE, $previewBody, $metaPayload);
    }

    /**
     * @param  array<int, string>  $templateParams
     */
    public function sendDocument(
        Buyer $buyer,
        string $caption,
        string $localPath,
        string $filename,
        string $documentUrl,
        ?SalesOrder $order = null,
        ?string $templateFallback = null,
        array $templateParams = [],
        string $mimetype = 'application/pdf',
        ?string $fallbackText = null,
    ): WaMessage {
        $metaInfo = [
            'document_url' => $documentUrl,
            'filename' => $filename,
            'mimetype' => $mimetype,
        ];

        $resolvedFallbackText = $fallbackText;
        if ($resolvedFallbackText === null) {
            $resolvedFallbackText = ($documentUrl !== '' && ! str_contains($caption, $documentUrl))
                ? "{$caption}\n\nUnduh Dokumen PDF:\n{$documentUrl}"
                : $caption;
        }

        if ($buyer->channel === BuyerChannel::SIMULATOR) {
            return $this->storeSimulatorMessage($buyer, $order, MessageType::DOCUMENT, $caption, $metaInfo);
        }

        if ($this->isBaileys()) {
            $httpBody = [
                'to' => ltrim($buyer->phone, '+'),
                'text' => $caption,
                'fallback_text' => $resolvedFallbackText,
            ];

            if (Storage::disk('local')->exists($localPath)) {
                $bytes = Storage::disk('local')->get($localPath);
                if (is_string($bytes) && $bytes !== '') {
                    $httpBody['document'] = [
                        'base64' => base64_encode($bytes),
                        'mimetype' => $mimetype,
                        'filename' => $filename,
                    ];
                }
            }

            return $this->dispatchBaileys(
                $buyer,
                $order,
                MessageType::DOCUMENT,
                $caption,
                array_merge(['to' => ltrim($buyer->phone, '+'), 'text' => $caption], $metaInfo),
                $httpBody,
            );
        }

        return $this->sendText($buyer, $resolvedFallbackText, $order, $templateFallback, $templateParams);
    }

    /**
     * @param  array<string, mixed>|null  $payload
     */
    private function storeSimulatorMessage(
        Buyer $buyer,
        ?SalesOrder $order,
        MessageType $type,
        string $body,
        ?array $payload = null,
    ): WaMessage {
        return WaMessage::create([
            'buyer_id' => $buyer->id,
            'sales_order_id' => $order?->id,
            'sender_phone' => $buyer->phone,
            'direction' => MessageDirection::OUT,
            'channel' => MessageChannel::SIMULATOR,
            'type' => $type,
            'body' => $body,
            'payload' => $payload,
            'status' => MessageStatus::SENT,
        ]);
    }

    private function isBaileys(): bool
    {
        return strtolower((string) config('services.wa_provider', 'meta')) === 'baileys';
    }

    /**
     * @param  array<string, mixed>  $payload
     * @param  array<string, mixed>|null  $httpBody
     */
    private function dispatchBaileys(
        Buyer $buyer,
        ?SalesOrder $order,
        MessageType $type,
        string $body,
        array $payload,
        ?array $httpBody = null,
    ): WaMessage {
        $url = (string) config('services.baileys.url', 'http://127.0.0.1:3001');
        $secret = (string) config('services.baileys.secret', '');

        try {
            /** @var Response $response */
            $response = Http::withHeaders(['X-Baileys-Secret' => $secret])
                ->timeout(15)
                ->post("{$url}/send", $httpBody ?? [
                    'to' => ltrim($buyer->phone, '+'),
                    'text' => $body,
                ]);

            if ($response->successful()) {
                $responseJson = $response->json();
                $messageId = is_array($responseJson) && isset($responseJson['id'])
                    ? (string) $responseJson['id']
                    : null;

                return WaMessage::create([
                    'buyer_id' => $buyer->id,
                    'sales_order_id' => $order?->id,
                    'sender_phone' => $buyer->phone,
                    'direction' => MessageDirection::OUT,
                    'channel' => MessageChannel::META,
                    'wa_message_id' => $messageId,
                    'type' => $type,
                    'body' => $body,
                    'payload' => $payload,
                    'status' => MessageStatus::SENT,
                ]);
            }

            return $this->storeFallback(
                $buyer,
                $order,
                $type,
                $body,
                $payload,
                "Baileys Gateway HTTP {$response->status()}: {$response->body()}",
            );
        } catch (Throwable $e) {
            return $this->storeFallback(
                $buyer,
                $order,
                $type,
                $body,
                $payload,
                'Baileys Gateway tidak terhubung: '.$e->getMessage(),
            );
        }
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function dispatchMeta(
        Buyer $buyer,
        ?SalesOrder $order,
        MessageType $type,
        string $body,
        array $payload,
    ): WaMessage {
        $token = (string) config('services.meta_wa.token', '');
        $phoneNumberId = (string) config('services.meta_wa.phone_number_id', '');
        $version = (string) config('services.meta_wa.api_version', 'v21.0');

        if ($token === '' || $phoneNumberId === '') {
            return $this->storeFallback(
                $buyer,
                $order,
                $type,
                $body,
                $payload,
                'Kredensial Meta WhatsApp belum dikonfigurasi.',
            );
        }

        $url = "https://graph.facebook.com/{$version}/{$phoneNumberId}/messages";

        try {
            /** @var Response $response */
            $response = Http::withToken($token)
                ->timeout(15)
                ->post($url, $payload);

            if ($response->successful()) {
                $responseJson = $response->json();
                $messageId = is_array($responseJson) && isset($responseJson['messages'][0]['id'])
                    ? (string) $responseJson['messages'][0]['id']
                    : null;

                return WaMessage::create([
                    'buyer_id' => $buyer->id,
                    'sales_order_id' => $order?->id,
                    'sender_phone' => $buyer->phone,
                    'direction' => MessageDirection::OUT,
                    'channel' => MessageChannel::META,
                    'wa_message_id' => $messageId,
                    'type' => $type,
                    'body' => $body,
                    'payload' => $payload,
                    'status' => MessageStatus::SENT,
                ]);
            }

            return $this->storeFallback(
                $buyer,
                $order,
                $type,
                $body,
                $payload,
                "Meta WA HTTP {$response->status()}: {$response->body()}",
            );
        } catch (Throwable $e) {
            return $this->storeFallback(
                $buyer,
                $order,
                $type,
                $body,
                $payload,
                $e->getMessage(),
            );
        }
    }

    /**
     * @param  array<string, mixed>|null  $payload
     */
    private function storeFallback(
        Buyer $buyer,
        ?SalesOrder $order,
        MessageType $type,
        string $body,
        ?array $payload,
        string $error,
    ): WaMessage {
        return WaMessage::create([
            'buyer_id' => $buyer->id,
            'sales_order_id' => $order?->id,
            'sender_phone' => $buyer->phone,
            'direction' => MessageDirection::OUT,
            'channel' => MessageChannel::META,
            'type' => $type,
            'body' => $body,
            'payload' => $payload,
            'status' => MessageStatus::FALLBACK,
            'error' => mb_substr($error, 0, 500),
        ]);
    }
}
