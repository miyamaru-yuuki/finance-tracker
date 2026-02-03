<?php

namespace App\OpenApi;

use OpenApi\Attributes as OA;

#[OA\Info(
    version: '1.0.0',
    title: 'Finance Tracker API'
)]
#[OA\Server(
    url: 'http://localhost:8000',
    description: 'Local development'
)]
class OpenApi
{
}
