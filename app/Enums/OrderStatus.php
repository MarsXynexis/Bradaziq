<?php

namespace App\Enums;

enum OrderStatus: string
{
    case RECEIVED = 'RECEIVED';
    case PROCESSING = 'PROCESSING';
    case NEEDS_REVIEW = 'NEEDS_REVIEW';
    case AGENT_FAILED = 'AGENT_FAILED';
    case AWAITING_BUYER = 'AWAITING_BUYER';
    case PENDING_APPROVAL = 'PENDING_APPROVAL';
    case AWAITING_PAYMENT = 'AWAITING_PAYMENT';
    case PAID = 'PAID';
    case SHIPPED = 'SHIPPED';
    case REJECTED = 'REJECTED';
    case CANCELLED = 'CANCELLED';
    case EXPIRED = 'EXPIRED';
    case WAITING_STOCK = 'WAITING_STOCK';
}
