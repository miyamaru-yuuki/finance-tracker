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
    'paths' => ['api/*'],

    /*
    |--------------------------------------------------------------------------
    | Allowed Methods / Origins / Headers
    |--------------------------------------------------------------------------
    */
    'allowed_methods' => ['*'],
    'allowed_origins' => ['*'],
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],

    /*
    |--------------------------------------------------------------------------
    | Additional Settings
    |--------------------------------------------------------------------------
    */
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => false,
];
