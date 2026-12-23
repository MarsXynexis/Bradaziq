<?php

namespace App\Enums;

enum BuyerDecision: string
{
    case CONFIRM = 'CONFIRM';
    case BACKORDER_REST = 'BACKORDER_REST';
    case CANCEL_REST = 'CANCEL_REST';
    case CANCEL_ALL = 'CANCEL_ALL';
}
