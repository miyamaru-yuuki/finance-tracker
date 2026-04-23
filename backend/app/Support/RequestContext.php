<?php

namespace App\Support;

use Illuminate\Http\Request;

class RequestContext
{
    public function __construct(
        public readonly ?string $requestId,
        public readonly ?string $ip,
        public readonly ?string $userAgent,
    ) {
    }

    public static function fromRequest(Request $request): self
    {
        return new self(
            $request->header('X-Request-Id'),
            $request->ip(),
            $request->userAgent(),
        );
    }
}
