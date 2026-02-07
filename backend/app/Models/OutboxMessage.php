<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class OutboxMessage extends Model
{
    use HasUuids;

    public const STATUS_PENDING = 'pending';
    public const STATUS_PROCESSING = 'processing';
    public const STATUS_SENT = 'sent';
    public const STATUS_FAILED = 'failed';

    protected $fillable = [
        'event_type',
        'payload',
        'status',
        'attempts',
        'available_at',
        'last_error',
        'sent_at',
        'locked_at',
        'locked_by',
    ];

    protected $casts = [
        'payload' => 'array',
        'available_at' => 'datetime',
        'sent_at' => 'datetime',
        'locked_at' => 'datetime',
    ];

    public $incrementing = false;

    protected $keyType = 'string';
}
