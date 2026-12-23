<?php

namespace App\Enums;

enum MessageType: string
{
    case TEXT = 'TEXT';
    case INTERACTIVE = 'INTERACTIVE';
    case TEMPLATE = 'TEMPLATE';
    case DOCUMENT = 'DOCUMENT';
}
