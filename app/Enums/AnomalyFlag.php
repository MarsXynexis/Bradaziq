<?php

namespace App\Enums;

enum AnomalyFlag: string
{
    case PARTIAL_STOCK = 'PARTIAL_STOCK';
    case OUT_OF_STOCK = 'OUT_OF_STOCK';
    case UNMAPPED_SKU = 'UNMAPPED_SKU';
    case LOW_CONFIDENCE_MATCH = 'LOW_CONFIDENCE_MATCH';
    case UNKNOWN_BUYER = 'UNKNOWN_BUYER';
    case DUPLICATE_ORDER = 'DUPLICATE_ORDER';
    case QTY_OUTLIER = 'QTY_OUTLIER';

    public function isBlocking(): bool
    {
        return match ($this) {
            self::UNMAPPED_SKU, self::LOW_CONFIDENCE_MATCH, self::UNKNOWN_BUYER => true,
            default => false,
        };
    }
}
