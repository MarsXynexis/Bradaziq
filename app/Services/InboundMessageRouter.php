<?php

namespace App\Services;

use App\Enums\AgentTrigger;
use App\Enums\BuyerDecision;
use App\Enums\BuyerDecisionSource;
use App\Enums\MessageChannel;
use App\Enums\MessageDirection;
use App\Enums\MessageStatus;
use App\Enums\MessageType;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Jobs\RunFulfillmentAgent;
use App\Models\Buyer;
use App\Models\SalesOrder;
use App\Models\WaMessage;
use App\Services\Agent\AvailabilityInquiryService;
use App\Services\Agent\InboundIntentClassifier;
use Illuminate\Support\Carbon;

class InboundMessageRouter
{
    public function __construct(
        private OrderDecisionService $decisions,
        private InboundIntentClassifier $classifier,
        private AvailabilityInquiryService $availability,
        private WhatsAppService $whatsapp,
        private WhatsAppMessageFormatter $formatter,
    ) {}

    /**
     * @param  array<string, mixed>|null  $rawPayload
     * @return array{duplicate: bool, message: WaMessage, order: SalesOrder|null, action: string}
     */
    public function handleInbound(
        string $senderPhone,
        ?string $text,
        ?string $buttonPayload,
        MessageChannel $channel,
        ?string $waMessageId = null,
        ?array $rawPayload = null,
        ?string $rawFilePath = null,
    ): array {
        $normalizedPhone = OrderDecisionService::normalizePhone($senderPhone);

        if ($waMessageId !== null && $waMessageId !== '') {
            $existing = WaMessage::query()->with('salesOrder')->where('wa_message_id', $waMessageId)->first();
            if ($existing instanceof WaMessage) {
                return [
                    'duplicate' => true,
                    'message' => $existing,
                    'order' => $existing->salesOrder,
                    'action' => 'IGNORED_DUPLICATE',
                ];
            }
        }

        $buyer = $normalizedPhone !== ''
            ? Buyer::query()->where('phone', $normalizedPhone)->first()
            : null;

        if ($buyer instanceof Buyer) {
            $buyer->last_inbound_at = Carbon::now();
            $buyer->save();
        }

        $activeOrder = $buyer instanceof Buyer
            ? SalesOrder::query()
                ->where('buyer_id', $buyer->id)
                ->where('status', OrderStatus::AWAITING_BUYER)
                ->latest('id')
                ->first()
            : null;

        $type = $buttonPayload !== null && $buttonPayload !== ''
            ? MessageType::INTERACTIVE
            : ($rawFilePath !== null && $rawFilePath !== '' ? MessageType::DOCUMENT : MessageType::TEXT);

        $decision = $buttonPayload !== null ? BuyerDecision::tryFrom(trim($buttonPayload)) : null;

        if ($activeOrder instanceof SalesOrder && $decision instanceof BuyerDecision) {
            $message = WaMessage::create([
                'buyer_id' => $buyer->id,
                'sales_order_id' => $activeOrder->id,
                'sender_phone' => $normalizedPhone,
                'direction' => MessageDirection::IN,
                'channel' => $channel,
                'wa_message_id' => $waMessageId,
                'type' => $type,
                'body' => $text ?? $decision->value,
                'payload' => $rawPayload ?? ['button_payload' => $decision->value],
                'status' => MessageStatus::RECEIVED,
            ]);

            // Button replies are processed deterministically without calling the LLM (FR-AGT-10).
            $updated = $this->decisions->applyBuyerDecision(
                $activeOrder,
                $decision,
                BuyerDecisionSource::BUTTON,
                $text,
            );

            return [
                'duplicate' => false,
                'message' => $message,
                'order' => $updated,
                'action' => 'DETERMINISTIC_BUTTON_DECISION',
            ];
        }

        if ($activeOrder instanceof SalesOrder) {
            $message = WaMessage::create([
                'buyer_id' => $buyer->id,
                'sales_order_id' => $activeOrder->id,
                'sender_phone' => $normalizedPhone,
                'direction' => MessageDirection::IN,
                'channel' => $channel,
                'wa_message_id' => $waMessageId,
                'type' => $type,
                'body' => $text,
                'payload' => $rawPayload,
                'status' => MessageStatus::RECEIVED,
            ]);

            RunFulfillmentAgent::dispatch($activeOrder->id, AgentTrigger::BUYER_REPLY, $text);

            $this->whatsapp->sendText(
                $buyer,
                $this->formatter->buyerReplyReceived($activeOrder),
                $activeOrder,
            );

            return [
                'duplicate' => false,
                'message' => $message,
                'order' => $activeOrder,
                'action' => 'DISPATCHED_BUYER_REPLY_AGENT',
            ];
        }

        $classification = $this->classifier->classify($text, $rawFilePath);

        if ($classification['intent'] === 'STOCK_INQUIRY') {
            $reply = $this->availability->buildReply((string) $text);

            $message = WaMessage::create([
                'buyer_id' => $buyer?->id,
                'sales_order_id' => null,
                'sender_phone' => $normalizedPhone !== '' ? $normalizedPhone : $senderPhone,
                'direction' => MessageDirection::IN,
                'channel' => $channel,
                'wa_message_id' => $waMessageId,
                'type' => $type,
                'body' => $text,
                'payload' => array_merge($rawPayload ?? [], [
                    'intent_filter' => [
                        'intent' => $classification['intent'],
                        'confidence' => $classification['confidence'],
                        'source' => $classification['source'],
                    ],
                ]),
                'status' => MessageStatus::RECEIVED,
            ]);

            if ($buyer instanceof Buyer) {
                $this->whatsapp->sendText($buyer, $reply, null);
            }

            return [
                'duplicate' => false,
                'message' => $message,
                'order' => null,
                'action' => 'ANSWERED_AVAILABILITY',
            ];
        }

        // If the buyer has a recent NEEDS_REVIEW order (e.g. admin asked to clarify an ambiguous SKU),
        // route non-greeting, non-attachment text replies back into that same order instead of creating a duplicate SO.
        $reviewOrder = ($buyer instanceof Buyer && $rawFilePath === null && $text !== null && trim($text) !== '' && ! in_array($classification['intent'], ['GREETING', 'CHITCHAT'], true))
            ? SalesOrder::query()
                ->where('buyer_id', $buyer->id)
                ->where('status', OrderStatus::NEEDS_REVIEW)
                ->where('updated_at', '>=', Carbon::now()->subHours(24))
                ->latest('updated_at')
                ->latest('id')
                ->first()
            : null;

        if ($reviewOrder instanceof SalesOrder) {
            $trimmedReply = trim((string) $text);
            $reviewOrder->raw_text = trim(($reviewOrder->raw_text ?? '')."\n[Balasan pembeli]: {$trimmedReply}");
            $reviewOrder->save();

            $message = WaMessage::create([
                'buyer_id' => $buyer->id,
                'sales_order_id' => $reviewOrder->id,
                'sender_phone' => $normalizedPhone,
                'direction' => MessageDirection::IN,
                'channel' => $channel,
                'wa_message_id' => $waMessageId,
                'type' => $type,
                'body' => $text,
                'payload' => $rawPayload,
                'status' => MessageStatus::RECEIVED,
            ]);

            RunFulfillmentAgent::dispatch($reviewOrder->id, AgentTrigger::RERUN, $trimmedReply);

            $this->whatsapp->sendText(
                $buyer,
                $this->formatter->buyerReplyReceived($reviewOrder),
                $reviewOrder,
            );

            return [
                'duplicate' => false,
                'message' => $message,
                'order' => $reviewOrder,
                'action' => 'DISPATCHED_REVIEW_CLARIFICATION_AGENT',
            ];
        }

        $isOrder = $classification['intent'] === 'ORDER'
            && $classification['has_order_items']
            && $classification['confidence'] >= 0.7;

        if (! $isOrder) {
            $message = WaMessage::create([
                'buyer_id' => $buyer?->id,
                'sales_order_id' => null,
                'sender_phone' => $normalizedPhone !== '' ? $normalizedPhone : $senderPhone,
                'direction' => MessageDirection::IN,
                'channel' => $channel,
                'wa_message_id' => $waMessageId,
                'type' => $type,
                'body' => $text,
                'payload' => array_merge($rawPayload ?? [], [
                    'intent_filter' => [
                        'intent' => $classification['intent'],
                        'confidence' => $classification['confidence'],
                        'source' => $classification['source'],
                    ],
                ]),
                'status' => MessageStatus::RECEIVED,
            ]);

            if ($buyer instanceof Buyer && $classification['reply'] !== null) {
                $this->whatsapp->sendText($buyer, $classification['reply'], null);
            }

            return [
                'duplicate' => false,
                'message' => $message,
                'order' => null,
                'action' => 'IGNORED_NON_ORDER',
            ];
        }

        $newOrder = SalesOrder::create([
            'order_code' => $this->decisions->generateOrderCode(),
            'buyer_id' => $buyer?->id,
            'source' => $channel === MessageChannel::SIMULATOR ? OrderSource::SIMULATOR : OrderSource::WA_WEBHOOK,
            'raw_text' => $text,
            'raw_file_path' => $rawFilePath,
            'status' => OrderStatus::RECEIVED,
            'revision' => 1,
            'total_amount' => 0,
            'anomaly_flags' => [],
        ]);

        $message = WaMessage::create([
            'buyer_id' => $buyer?->id,
            'sales_order_id' => $newOrder->id,
            'sender_phone' => $normalizedPhone !== '' ? $normalizedPhone : $senderPhone,
            'direction' => MessageDirection::IN,
            'channel' => $channel,
            'wa_message_id' => $waMessageId,
            'type' => $type,
            'body' => $text,
            'payload' => $rawPayload,
            'status' => MessageStatus::RECEIVED,
        ]);

        RunFulfillmentAgent::dispatch($newOrder->id, AgentTrigger::NEW_ORDER);

        if ($buyer instanceof Buyer) {
            $this->whatsapp->sendText(
                $buyer,
                $this->formatter->orderReceived($newOrder),
                $newOrder,
            );
        }

        return [
            'duplicate' => false,
            'message' => $message,
            'order' => $newOrder,
            'action' => 'DISPATCHED_NEW_ORDER_AGENT',
        ];
    }

    public function createManualOrder(
        OrderSource $source,
        ?int $buyerId,
        ?string $rawText,
        ?string $rawFilePath = null,
    ): SalesOrder {
        $order = SalesOrder::create([
            'order_code' => $this->decisions->generateOrderCode(),
            'buyer_id' => $buyerId,
            'source' => $source,
            'raw_text' => $rawText,
            'raw_file_path' => $rawFilePath,
            'status' => OrderStatus::RECEIVED,
            'revision' => 1,
            'total_amount' => 0,
            'anomaly_flags' => [],
        ]);

        RunFulfillmentAgent::dispatch($order->id, AgentTrigger::NEW_ORDER);

        return $order;
    }
}
