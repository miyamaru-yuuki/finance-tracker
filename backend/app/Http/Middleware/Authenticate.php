<?php

namespace App\Http\Middleware;

use Illuminate\Auth\Middleware\Authenticate as Middleware;

class Authenticate extends Middleware
{
    /**
     * For APIs, just return 401 JSON instead of redirecting to a login page.
     */
    protected function redirectTo($request): ?string
    {
        return null;
    }
}
