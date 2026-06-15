<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

class AuditLogService
{
    public function record(
        string $action,
        ?User $actor,
        Request $request,
        ?Model $target = null,
        ?array $before = null,
        ?array $after = null,
        array $metadata = [],
        ?int $statusCode = null,
        ?string $targetType = null,
        ?int $targetId = null,
    ): AuditLog {
        return AuditLog::create([
            'actor_id' => $actor?->id,
            'action' => $action,
            'target_type' => $target ? class_basename($target) : ($targetType ?? 'System'),
            'target_id' => $target?->getKey() ?? $targetId ?? 0,
            'request_id' => $request->header('X-Request-Id'),
            'path' => $request->path(),
            'method' => $request->method(),
            'status_code' => $statusCode,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'before' => $before === null ? null : AuditLog::sanitizePayload($before),
            'after' => $after === null ? null : AuditLog::sanitizePayload($after),
            'metadata' => $metadata === [] ? null : AuditLog::sanitizePayload($metadata),
        ]);
    }
}
