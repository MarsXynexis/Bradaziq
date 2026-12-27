<?php

use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function (User $user, string $id): bool {
    return (string) $user->id === $id;
});

Broadcast::channel('orders.{salesOrderId}', function (User $user, string $salesOrderId): bool {
    return true;
});

Broadcast::channel('agent-feed', function (User $user): bool {
    return true;
});
