<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use Illuminate\Support\Carbon;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class AuditLogController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user()?->isAdmin(), Response::HTTP_FORBIDDEN);

        $validated = $request->validate([
            'actor_id' => ['sometimes', 'integer'],
            'action' => ['sometimes', 'string', 'max:255'],
            'target_type' => ['sometimes', 'string', 'max:255'],
            'from' => ['sometimes', 'date'],
            'to' => ['sometimes', 'date'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $from = isset($validated['from'])
            ? Carbon::parse($validated['from'])->utc()->format('Y-m-d H:i:s')
            : null;
        $to = isset($validated['to'])
            ? Carbon::parse($validated['to'])->utc()->format('Y-m-d H:i:s')
            : null;

        $logs = AuditLog::query()
            ->with('actor:id,name,email')
            ->when(isset($validated['actor_id']), fn ($query) => $query->where('actor_id', $validated['actor_id']))
            ->when(isset($validated['action']), fn ($query) => $query->where('action', $validated['action']))
            ->when(isset($validated['target_type']), fn ($query) => $query->where('target_type', $validated['target_type']))
            ->when($from !== null, fn ($query) => $query->where('created_at', '>=', $from))
            ->when($to !== null, fn ($query) => $query->where('created_at', '<=', $to))
            ->orderByDesc('created_at')
            ->paginate($validated['per_page'] ?? 20)
            ->appends($request->query());

        return response()->json([
            'data' => $logs->getCollection()->map(fn (AuditLog $log): array => [
                'id' => $log->id,
                'actor' => $log->actor ? [
                    'id' => $log->actor->id,
                    'name' => $log->actor->name,
                    'email' => $log->actor->email,
                ] : null,
                'action' => $log->action,
                'target_type' => $log->target_type,
                'target_id' => $log->target_id,
                'request_id' => $log->request_id,
                'path' => $log->path,
                'method' => $log->method,
                'status_code' => $log->status_code,
                'ip' => $log->ip,
                'user_agent' => $log->user_agent,
                'before' => $log->before,
                'after' => $log->after,
                'metadata' => $log->metadata,
                'created_at' => $log->created_at?->toIso8601String(),
            ]),
            'links' => [
                'first' => $logs->url(1),
                'last' => $logs->url($logs->lastPage()),
                'prev' => $logs->previousPageUrl(),
                'next' => $logs->nextPageUrl(),
            ],
            'meta' => [
                'current_page' => $logs->currentPage(),
                'last_page' => $logs->lastPage(),
                'per_page' => $logs->perPage(),
                'total' => $logs->total(),
            ],
        ]);
    }
}
