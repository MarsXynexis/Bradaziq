<?php

namespace App\Enums;

enum ToolTier: string
{
    case READ = 'READ';
    case DRAFT = 'DRAFT';
    case EXECUTE = 'EXECUTE';
}
