<?php

return [
    /*
    |--------------------------------------------------------------------------
    | CORS Paths
    |--------------------------------------------------------------------------
    |
    | Apply CORS headers to API routes so the Next.js frontend (localhost:3000)
    | can call the Laravel backend (localhost:8000) during local development.
    |
    */
    'paths' => ['api/*', 'sanctum/csrf-cookie', 'login', 'logout'],

    /*
    |--------------------------------------------------------------------------
    | Allowed Methods / Origins / Headers
    |--------------------------------------------------------------------------
    */
    'allowed_methods' => ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    'allowed_origins' => [
        'http://localhost:3000',
        'http://localhost:3001',
        'http://127.0.0.1:3000',
        'http://127.0.0.1:3001',
    ],
    'allowed_origins_patterns' => [],
    // Allow all headers so custom ones like Idempotency-Key pass preflight.
    'allowed_headers' => ['*'],

    /*
    |--------------------------------------------------------------------------
    | Additional Settings
    |--------------------------------------------------------------------------
    */
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => true,
];
