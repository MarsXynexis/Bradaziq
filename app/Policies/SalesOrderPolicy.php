<?php

namespace App\Policies;

use App\Models\SalesOrder;
use App\Models\User;

class SalesOrderPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, SalesOrder $salesOrder): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return true;
    }

    public function resolveReview(User $user, SalesOrder $salesOrder): bool
    {
        return true;
    }

    public function recordBuyerDecision(User $user, SalesOrder $salesOrder): bool
    {
        return true;
    }

    public function rerunAgent(User $user, SalesOrder $salesOrder): bool
    {
        return true;
    }

    public function ship(User $user, SalesOrder $salesOrder): bool
    {
        return true;
    }

    public function approve(User $user, SalesOrder $salesOrder): bool
    {
        return $user->isManager();
    }

    public function reject(User $user, SalesOrder $salesOrder): bool
    {
        return $user->isManager();
    }

    public function cancel(User $user, SalesOrder $salesOrder): bool
    {
        return true;
    }

    public function adjustApprovedQty(User $user, SalesOrder $salesOrder): bool
    {
        return $user->isManager();
    }
}
