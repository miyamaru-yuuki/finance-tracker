<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AuditLog extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'actor_id',
        'action',
        'target_type',
        'target_id',
        'request_id',
        'path',
        'method',
        'status_code',
        'ip',
        'user_agent',
        'before',
        'after',
        'metadata',
        'created_at',
    ];

    protected $casts = [
        'before' => 'array',
        'after' => 'array',
        'metadata' => 'array',
        'created_at' => 'datetime',
    ];

    public function actor()
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    public static function sanitizePayload(array $payload): array
    {
        $sensitiveKeys = [
            'password',
            'password_confirmation',
            'token',
            'plain_text_token',
            'remember_token',
            'idempotency_key',
        ];

        return collect($payload)
            ->mapWithKeys(function ($value, string|int $key) use ($sensitiveKeys): array {
                if (is_string($key) && in_array(strtolower($key), $sensitiveKeys, true)) {
                    return [$key => '[REDACTED]'];
                }

                if (is_array($value)) {
                    return [$key => self::sanitizePayload($value)];
                }

                return [$key => $value];
            })
            ->all();
    }
}
