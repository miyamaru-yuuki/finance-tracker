<?php

namespace App\Http\Controllers;

use App\Http\Requests\ListExpensesRequest;
use App\Http\Requests\StoreHouseholdInvitationRequest;
use App\Http\Requests\StoreHouseholdRequest;
use App\Http\Requests\UpdateHouseholdRequest;
use App\Http\Resources\ExpenseResource;
use App\Http\Resources\HouseholdInvitationResource;
use App\Http\Resources\HouseholdMemberResource;
use App\Http\Resources\HouseholdResource;
use App\Models\Household;
use App\Models\HouseholdInvitation;
use App\Models\HouseholdMember;
use App\Models\OutboxMessage;
use App\Services\AuditLogService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use OpenApi\Attributes as OA;

#[OA\Tag(name: 'Households')]
class HouseholdController extends Controller
{
    #[OA\Get(
        path: '/api/households',
        summary: 'List current user households',
        tags: ['Households'],
        security: [['cookieAuth' => []]],
        responses: [
            new OA\Response(response: 200, description: 'Household list', content: new OA\JsonContent(properties: [
                new OA\Property(property: 'data', type: 'array', items: new OA\Items(ref: '#/components/schemas/Household')),
            ])),
        ]
    )]
    public function index(Request $request)
    {
        $households = Household::query()
            ->with(['members' => fn ($query) => $query->where('user_id', $request->user()->id)])
            ->whereHas('members', fn ($query) => $query->where('user_id', $request->user()->id))
            ->orderBy('name')
            ->get();

        return HouseholdResource::collection($households);
    }

    #[OA\Post(
        path: '/api/households',
        summary: 'Create household',
        tags: ['Households'],
        security: [['cookieAuth' => []]],
        requestBody: new OA\RequestBody(required: true, content: new OA\JsonContent(required: ['name'], properties: [
            new OA\Property(property: 'name', type: 'string', maxLength: 100, example: '山田家'),
        ])),
        responses: [
            new OA\Response(response: 201, description: 'Created', content: new OA\JsonContent(properties: [
                new OA\Property(property: 'data', ref: '#/components/schemas/Household'),
            ])),
        ]
    )]
    public function store(StoreHouseholdRequest $request, AuditLogService $auditLogService)
    {
        $household = DB::transaction(function () use ($request, $auditLogService): Household {
            $household = Household::create([
                'name' => $request->validated('name'),
                'created_by' => $request->user()->id,
            ]);

            HouseholdMember::create([
                'household_id' => $household->id,
                'user_id' => $request->user()->id,
                'role' => Household::ROLE_ADMIN,
                'joined_at' => now(),
            ]);

            $auditLogService->record(
                action: 'household.created',
                actor: $request->user(),
                request: $request,
                target: $household,
                after: $household->getAttributes(),
            );

            return $household;
        });

        return (new HouseholdResource($household->load(['members' => fn ($query) => $query->where('user_id', $request->user()->id)])))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(Request $request, Household $household)
    {
        $this->authorize('view', $household);

        return new HouseholdResource($household->load(['members' => fn ($query) => $query->where('user_id', $request->user()->id)]));
    }

    public function update(UpdateHouseholdRequest $request, Household $household, AuditLogService $auditLogService)
    {
        $this->authorize('update', $household);
        $before = $household->getAttributes();

        $household->update($request->validated());

        $auditLogService->record(
            action: 'household.updated',
            actor: $request->user(),
            request: $request,
            target: $household,
            before: $before,
            after: $household->getAttributes(),
        );

        return new HouseholdResource($household->load(['members' => fn ($query) => $query->where('user_id', $request->user()->id)]));
    }

    #[OA\Delete(
        path: '/api/households/{household}',
        summary: 'Delete household',
        tags: ['Households'],
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(name: 'household', in: 'path', required: true, schema: new OA\Schema(type: 'integer')),
        ],
        responses: [
            new OA\Response(response: 204, description: 'Deleted'),
            new OA\Response(response: 403, description: 'Forbidden'),
            new OA\Response(response: 404, description: 'Not found'),
        ]
    )]
    public function destroy(Request $request, Household $household, AuditLogService $auditLogService)
    {
        $this->authorize('delete', $household);

        $before = $household->getAttributes();
        $household->delete();

        $auditLogService->record(
            action: 'household.deleted',
            actor: $request->user(),
            request: $request,
            targetType: 'Household',
            targetId: $household->id,
            before: $before,
        );

        return response()->noContent();
    }

    public function members(Request $request, Household $household)
    {
        $this->authorize('viewMembers', $household);

        return HouseholdMemberResource::collection(
            $household->members()->with('user')->orderBy('role')->orderBy('joined_at')->get()
        );
    }

    public function removeMember(Request $request, Household $household, HouseholdMember $member, AuditLogService $auditLogService)
    {
        $this->authorize('removeMember', $household);
        abort_unless($member->household_id === $household->id, Response::HTTP_NOT_FOUND);
        abort_if($member->user_id === $request->user()->id, Response::HTTP_UNPROCESSABLE_ENTITY, '自分自身は削除できません。');

        $before = $member->getAttributes();
        $member->delete();

        $auditLogService->record(
            action: 'household.member_removed',
            actor: $request->user(),
            request: $request,
            targetType: 'HouseholdMember',
            targetId: $member->id,
            before: $before,
            metadata: ['household_id' => $household->id],
        );

        return response()->noContent();
    }

    public function invite(StoreHouseholdInvitationRequest $request, Household $household, AuditLogService $auditLogService)
    {
        $this->authorize('invite', $household);

        $email = Str::lower($request->validated('email'));
        $invitation = DB::transaction(function () use ($request, $household, $email, $auditLogService): HouseholdInvitation {
            $invitation = HouseholdInvitation::query()
                ->where('household_id', $household->id)
                ->where('invited_email', $email)
                ->whereNull('accepted_at')
                ->where('expires_at', '>', now())
                ->first();

            if (! $invitation) {
                $invitation = HouseholdInvitation::create([
                    'household_id' => $household->id,
                    'invited_email' => $email,
                    'invited_by' => $request->user()->id,
                    'token' => Str::random(64),
                    'expires_at' => now()->addDays(7),
                ]);
            } else {
                $invitation->forceFill([
                    'invited_by' => $request->user()->id,
                    'expires_at' => now()->addDays(7),
                ])->save();
            }

            $inviteUrl = $this->inviteUrl($request, $invitation->token);
            OutboxMessage::create([
                'event_type' => 'HouseholdInvitationMail',
                'payload' => [
                    'household_id' => $household->id,
                    'household_name' => $household->name,
                    'invited_email' => $email,
                    'invited_by' => $request->user()->id,
                    'invite_url' => $inviteUrl,
                    'expires_at' => $invitation->expires_at->toIso8601String(),
                    'occurred_at' => now()->toIso8601String(),
                ],
                'status' => OutboxMessage::STATUS_PENDING,
            ]);

            $auditLogService->record(
                action: 'household.invitation_created',
                actor: $request->user(),
                request: $request,
                target: $invitation,
                after: $invitation->getAttributes(),
                metadata: ['household_id' => $household->id],
            );

            return $invitation;
        });

        $invitation->invite_url = $this->inviteUrl($request, $invitation->token);

        return (new HouseholdInvitationResource($invitation))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function invitation(Request $request, string $token)
    {
        $invitation = HouseholdInvitation::query()
            ->with('household')
            ->whereHas('household')
            ->where('token', $token)
            ->firstOrFail();

        return new HouseholdInvitationResource($invitation);
    }

    public function acceptInvitation(Request $request, string $token, AuditLogService $auditLogService)
    {
        $invitation = HouseholdInvitation::query()
            ->whereHas('household')
            ->where('token', $token)
            ->firstOrFail();

        abort_if($invitation->isExpired(), Response::HTTP_UNPROCESSABLE_ENTITY, '招待の有効期限が切れています。');

        $existingMember = HouseholdMember::query()
            ->where('household_id', $invitation->household_id)
            ->where('user_id', $request->user()->id)
            ->first();

        if ($existingMember) {
            if (! $invitation->isAccepted()) {
                $before = $invitation->getAttributes();
                $invitation->forceFill(['accepted_at' => now()])->save();

                $auditLogService->record(
                    action: 'household.invitation_accepted',
                    actor: $request->user(),
                    request: $request,
                    target: $invitation,
                    before: $before,
                    after: $invitation->getAttributes(),
                    metadata: ['household_id' => $invitation->household_id, 'already_member' => true],
                );
            }

            return new HouseholdResource($invitation->household()->firstOrFail()->load(['members' => fn ($query) => $query->where('user_id', $request->user()->id)]));
        }

        abort_if($invitation->isAccepted(), Response::HTTP_UNPROCESSABLE_ENTITY, 'この招待はすでに承認されています。');

        DB::transaction(function () use ($request, $invitation, $auditLogService): void {
            HouseholdMember::firstOrCreate(
                [
                    'household_id' => $invitation->household_id,
                    'user_id' => $request->user()->id,
                ],
                [
                    'role' => Household::ROLE_MEMBER,
                    'joined_at' => now(),
                ]
            );

            $before = $invitation->getAttributes();
            $invitation->forceFill(['accepted_at' => now()])->save();

            $auditLogService->record(
                action: 'household.invitation_accepted',
                actor: $request->user(),
                request: $request,
                target: $invitation,
                before: $before,
                after: $invitation->getAttributes(),
                metadata: ['household_id' => $invitation->household_id],
            );
        });

        return new HouseholdResource($invitation->household()->firstOrFail()->load(['members' => fn ($query) => $query->where('user_id', $request->user()->id)]));
    }

    public function expenses(ListExpensesRequest $request, Household $household)
    {
        $this->authorize('viewExpenses', $household);

        $validated = $request->validated();

        $expenses = $household->expenses()
            ->with(['expenseCategory', 'user'])
            ->filter($validated)
            ->sort($validated['sort'] ?? 'spent_at', $validated['order'] ?? 'desc')
            ->paginate($validated['per_page'] ?? 20)
            ->appends($request->query());

        return ExpenseResource::collection($expenses);
    }

    private function inviteUrl(Request $request, string $token): string
    {
        $frontendUrl = config('app.frontend_url') ?: $request->headers->get('origin') ?: config('app.url');

        return rtrim($frontendUrl, '/').'/household-invitations/'.$token;
    }
}
