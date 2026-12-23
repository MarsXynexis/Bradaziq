<?php

namespace App\Enums;

enum AgentStepStatus: string
{
    case RUNNING = 'RUNNING';
    case SUCCESS = 'SUCCESS';
    case FAILED = 'FAILED';
    case WAITING = 'WAITING';
}
