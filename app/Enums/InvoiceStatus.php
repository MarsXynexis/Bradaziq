<?php

namespace App\Enums;

enum InvoiceStatus: string
{
    case UNPAID = 'UNPAID';
    case PAID = 'PAID';
    case EXPIRED = 'EXPIRED';
}
