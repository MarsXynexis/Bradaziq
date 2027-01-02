<?php

namespace App\Policies;

use App\Models\Buyer;
use App\Models\User;

class BuyerPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Buyer $buyer): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return true;
    }

    public function update(User $user, Buyer $buyer): bool
    {
        return true;
    }

    public function delete(User $user, Buyer $buyer): bool
    {
        return true;
    }
}
