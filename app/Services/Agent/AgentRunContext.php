<?php

namespace App\Services\Agent;

use App\Enums\AgentTrigger;
use App\Exceptions\AgentLimitExceededException;
use App\Models\AgentRun;
use App\Models\SalesOrder;

class AgentRunContext
{
    public int $startedAtNs;

    public int $toolCallCount = 0;

    public int $extraInputTokens = 0;

    public int $extraOutputTokens = 0;

    public bool $productsMatched = false;

    /** @var array<string, array<string, mixed>> */
    public array $matchedByRawName = [];

    /** @var array<int, array<string, mixed>> */
    public array $stockByProductId = [];

    /** @var array<int, array<string, mixed>> */
    public array $pricingByProductId = [];

    /** @var array<int, int> */
    public array $resolvedProductIdsByItemIndex = [];

    public bool $confirmationSent = false;

    public bool $buyerDecisionRecorded = false;

    public bool $needsReview = false;

    public bool $noOrderItemsFound = false;

    public function __construct(
        public SalesOrder $order,
        public AgentRun $run,
        public AgentTrigger $trigger,
        public ?string $latestInboundText = null,
        public int $maxToolCalls = 12,
        public int $maxDurationSeconds = 90,
    ) {
        $this->startedAtNs = hrtime(true);

        if ($this->trigger === AgentTrigger::REVIEW_RESOLVED) {
            $this->order->loadMissing('items');
            $index = 0;
            foreach ($this->order->items as $item) {
                if ($item->product_id !== null) {
                    $this->resolvedProductIdsByItemIndex[$index] = $item->product_id;
                }
                $index++;
            }
        }
    }

    public function consumeToolCallSlot(): void
    {
        $elapsedSeconds = (hrtime(true) - $this->startedAtNs) / 1_000_000_000;
        if ($elapsedSeconds > $this->maxDurationSeconds) {
            throw new AgentLimitExceededException(
                "Batas waktu eksekusi agen ({$this->maxDurationSeconds} detik) terlampaui.",
            );
        }

        if ($this->toolCallCount >= $this->maxToolCalls) {
            throw new AgentLimitExceededException(
                "Batas maksimum panggilan tool ({$this->maxToolCalls} langkah) terlampaui.",
            );
        }

        $this->toolCallCount++;
    }

    public function hasResolvedItemsFromReview(): bool
    {
        if ($this->trigger !== AgentTrigger::REVIEW_RESOLVED) {
            return false;
        }

        $this->order->loadMissing('items');

        return $this->order->items->isNotEmpty()
            && $this->order->items->every(fn ($item): bool => $item->product_id !== null);
    }

    public static function normalizeKey(string $value): string
    {
        $lower = mb_strtolower(trim($value));
        $cleaned = preg_replace('/[^a-z0-9\s]+/u', ' ', $lower) ?? $lower;

        return preg_replace('/\s+/u', ' ', trim($cleaned)) ?? trim($cleaned);
    }
}
