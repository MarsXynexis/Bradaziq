<?php

namespace App\Enums;

enum AgentRunStatus: string
{
    case RUNNING = 'RUNNING';
    case WAITING_HUMAN = 'WAITING_HUMAN';
    case COMPLETED = 'COMPLETED';
    case FAILED = 'FAILED';
}
