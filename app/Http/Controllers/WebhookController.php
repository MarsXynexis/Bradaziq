<?php

namespace App\Http\Controllers;

use App\Enums\BuyerDecision;
use App\Enums\MessageChannel;
use App\Exceptions\InvalidSignatureException;
use App\Services\FulfillmentService;
use App\Services\InboundMessageRouter;
use App\Services\WhatsAppService;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class WebhookController extends Controller
{
    public function verifyWhatsApp(Request $request): Response
    {
        $mode = (string) $request->query('hub_mode', '');
        $token = (string) $request->query('hub_verify_token', '');
        $challenge = (string) $request->query('hub_challenge', '');
        $expected = (string) config('services.meta_wa.verify_token', '');

        if ($mode === 'subscribe' && $expected !== '' && hash_equals($expected, $token)) {
            return response($challenge, 200)->header('Content-Type', 'text/plain');
        }

        return response('Forbidden', 403);
    }

    public function handleWhatsApp(
        Request $request,
        WhatsAppService $whatsapp,
        InboundMessageRouter $router,
    ): JsonResponse {
        $signature = $request->header('X-Hub-Signature-256');
        if (! $whatsapp->verifyWebhookSignature($request->getContent(), is_string($signature) ? $signature : null)) {
            return response()->json(['ok' => false, 'message' => 'Invalid signature'], 401);
        }

        $payload = $request->json()->all();
        $entries = is_array($payload['entry'] ?? null) ? $payload['entry'] : [];

        foreach ($entries as $entry) {
            if (! is_array($entry)) {
                continue;
            }

            $changes = is_array($entry['changes'] ?? null) ? $entry['changes'] : [];
            foreach ($changes as $change) {
                $messages = is_array($change['value']['messages'] ?? null) ? $change['value']['messages'] : [];
                foreach ($messages as $message) {
                    if (! is_array($message)) {
                        continue;
                    }

                    $from = isset($message['from']) ? (string) $message['from'] : '';
                    if ($from === '') {
                        continue;
                    }

                    $waMessageId = isset($message['id']) ? (string) $message['id'] : null;
                    $text = null;
                    $buttonPayload = null;

                    if (isset($message['interactive']['button_reply']) && is_array($message['interactive']['button_reply'])) {
                        $buttonPayload = isset($message['interactive']['button_reply']['id'])
                            ? trim((string) $message['interactive']['button_reply']['id'])
                            : null;
                        $text = isset($message['interactive']['button_reply']['title'])
                            ? trim((string) $message['interactive']['button_reply']['title'])
                            : null;
                    } elseif (isset($message['text']['body'])) {
                        $text = trim((string) $message['text']['body']);
                    }

                    $text = $text !== '' ? $text : null;
                    $buttonPayload = $buttonPayload !== '' ? $buttonPayload : null;

                    if ($text === null && $buttonPayload === null) {
                        continue;
                    }

                    $router->handleInbound(
                        senderPhone: $from,
                        text: $text,
                        buttonPayload: $buttonPayload,
                        channel: MessageChannel::META,
                        waMessageId: $waMessageId,
                        rawPayload: $message,
                    );
                }
            }
        }

        return response()->json(['ok' => true]);
    }

    public function handleBaileys(
        Request $request,
        InboundMessageRouter $router,
    ): JsonResponse {
        $expectedSecret = (string) config('services.baileys.secret', '');
        $providedSecret = (string) $request->header('X-Baileys-Secret', '');

        if ($expectedSecret === '' || ! hash_equals($expectedSecret, $providedSecret)) {
            return response()->json(['ok' => false, 'message' => 'Invalid gateway secret'], 401);
        }

        $from = trim((string) $request->input('from', ''));
        $text = trim((string) $request->input('text', ''));
        $incomingButtonPayload = trim((string) $request->input('button_payload', ''));
        $waMessageId = $request->input('message_id');
        $raw = $request->input('raw');

        if ($from === '' || ($text === '' && $incomingButtonPayload === '')) {
            return response()->json(['ok' => true, 'ignored' => true]);
        }

        $buttonPayload = $incomingButtonPayload !== ''
            ? $incomingButtonPayload
            : $this->resolveBaileysButtonPayload($text);

        $router->handleInbound(
            senderPhone: $from,
            text: $text !== '' ? $text : null,
            buttonPayload: $buttonPayload,
            channel: MessageChannel::META,
            waMessageId: is_string($waMessageId) && $waMessageId !== '' ? $waMessageId : null,
            rawPayload: is_array($raw) ? $raw : $request->all(),
        );

        return response()->json(['ok' => true]);
    }

    private function resolveBaileysButtonPayload(string $text): ?string
    {
        $normalized = preg_replace('/\s+/', ' ', mb_strtolower(trim($text)));
        $normalized = ltrim(trim((string) $normalized), "-* \t");

        return match ($normalized) {
            'konfirmasi' => BuyerDecision::CONFIRM->value,
            'kirim + backorder' => BuyerDecision::BACKORDER_REST->value,
            'kirim + batal sisa', 'batal sisa' => BuyerDecision::CANCEL_REST->value,
            'batalkan', 'batal semua' => BuyerDecision::CANCEL_ALL->value,
            default => null,
        };
    }

    public function handleMidtrans(Request $request, FulfillmentService $fulfillment): JsonResponse
    {
        try {
            $fulfillment->handleMidtransNotification($request->all());
        } catch (InvalidSignatureException) {
            return response()->json(['ok' => false, 'message' => 'Invalid signature'], 401);
        } catch (DomainException $e) {
            $status = str_contains($e->getMessage(), 'tidak ditemukan') ? 404 : 422;

            return response()->json(['ok' => false, 'message' => $e->getMessage()], $status);
        }

        return response()->json(['ok' => true]);
    }
}
