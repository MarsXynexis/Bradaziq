<?php

namespace App\Enums;

enum OrderSource: string
{
    case WA_WEBHOOK = 'WA_WEBHOOK';
    case SIMULATOR = 'SIMULATOR';
    case UPLOAD = 'UPLOAD';
    case PASTE = 'PASTE';
}
