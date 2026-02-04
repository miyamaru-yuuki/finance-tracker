<?php

namespace App\OpenApi;

use OpenApi\Attributes as OA;

#[OA\Info(title: 'Finance Tracker API', version: '1.1.0')]
#[OA\SecurityScheme(
    securityScheme: 'cookieAuth',
    type: 'apiKey',
    in: 'cookie',
    name: 'laravel_session',
    description: 'Authenticated via Laravel Sanctum SPA cookie'
)]
class OpenApi
{
}
