<?php

namespace App\Enums;

enum BuyerDecisionSource: string
{
    case BUTTON = 'BUTTON';
    case TEXT = 'TEXT';
    case MANUAL = 'MANUAL';
}
