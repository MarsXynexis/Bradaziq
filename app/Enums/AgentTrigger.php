<?php

namespace App\Enums;

enum AgentTrigger: string
{
    case NEW_ORDER = 'NEW_ORDER';
    case BUYER_REPLY = 'BUYER_REPLY';
    case REVIEW_RESOLVED = 'REVIEW_RESOLVED';
    case BACKORDER_RESTOCK = 'BACKORDER_RESTOCK';
    case RERUN = 'RERUN';
}
