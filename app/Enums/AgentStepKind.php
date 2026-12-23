<?php

namespace App\Enums;

enum AgentStepKind: string
{
    case PLAN = 'PLAN';
    case TOOL_CALL = 'TOOL_CALL';
    case HUMAN_GATE = 'HUMAN_GATE';
    case SYSTEM_ACTION = 'SYSTEM_ACTION';
    case ERROR = 'ERROR';
}
