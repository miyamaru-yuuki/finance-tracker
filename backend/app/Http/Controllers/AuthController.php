<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use OpenApi\Attributes as OA;

#[OA\Tag(name: 'Auth')]
class AuthController extends Controller
{
    #[OA\Post(
        path: '/api/tokens',
        summary: 'Issue personal access token',
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(
                required: ['email', 'password'],
                properties: [
                    new OA\Property(property: 'email', type: 'string', format: 'email'),
                    new OA\Property(property: 'password', type: 'string', format: 'password'),
                    new OA\Property(property: 'device_name', type: 'string', example: 'curl'),
                ]
            )
        ),
        responses: [
            new OA\Response(
                response: 200,
                description: 'Token issued',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(property: 'token', type: 'string'),
                        new OA\Property(property: 'token_type', type: 'string', example: 'Bearer'),
                    ]
                )
            ),
            new OA\Response(response: 422, description: 'Invalid credentials'),
        ]
    )]
    public function token(Request $request, AuditLogService $auditLogService): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['sometimes', 'string', 'max:100'],
        ]);

        $user = User::where('email', $credentials['email'])->first();

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            $auditLogService->record(
                action: 'auth.token.failed',
                actor: null,
                request: $request,
                metadata: ['email' => $credentials['email']],
                statusCode: 422,
                targetType: 'Auth',
            );

            return response()->json([
                'message' => 'Invalid credentials.',
            ], 422);
        }

        $token = $user->createToken($credentials['device_name'] ?? 'curl')->plainTextToken;

        $auditLogService->record(
            action: 'auth.token.issued',
            actor: $user,
            request: $request,
            target: $user,
            metadata: ['device_name' => $credentials['device_name'] ?? 'curl'],
            statusCode: 200,
        );

        return response()->json([
            'token' => $token,
            'token_type' => 'Bearer',
        ]);
    }

    #[OA\Post(
        path: '/login',
        summary: 'Login (SPA cookie)',
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(
                required: ['email', 'password'],
                properties: [
                    new OA\Property(property: 'email', type: 'string', format: 'email'),
                    new OA\Property(property: 'password', type: 'string', format: 'password'),
                ]
            )
        ),
        responses: [
            new OA\Response(response: 200, description: 'Authenticated', content: new OA\JsonContent(
                properties: [
                    new OA\Property(property: 'data', ref: '#/components/schemas/User'),
                ]
            )),
            new OA\Response(response: 422, description: 'Invalid credentials'),
        ]
    )]
    public function login(Request $request, AuditLogService $auditLogService): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::attempt($credentials, false)) {
            $auditLogService->record(
                action: 'auth.login.failed',
                actor: null,
                request: $request,
                metadata: ['email' => $credentials['email']],
                statusCode: 422,
                targetType: 'Auth',
            );

            return response()->json([
                'message' => 'Invalid credentials.',
            ], 422);
        }

        $request->session()->regenerate();
        $user = $request->user();

        $auditLogService->record(
            action: 'auth.login.succeeded',
            actor: $user,
            request: $request,
            target: $user,
            statusCode: 200,
        );

        return response()->json([
            'data' => $user,
        ]);
    }

    #[OA\Post(
        path: '/logout',
        summary: 'Logout (invalidate session)',
        responses: [
            new OA\Response(response: 204, description: 'Logged out'),
        ]
    )]
    public function logout(Request $request, AuditLogService $auditLogService): JsonResponse
    {
        $user = $request->user();

        Auth::guard('web')->logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        $auditLogService->record(
            action: 'auth.logout',
            actor: $user,
            request: $request,
            target: $user,
            statusCode: 204,
        );

        return response()->json([], 204);
    }

    #[OA\Get(
        path: '/api/me',
        summary: 'Get current user',
        security: [['cookieAuth' => []]],
        responses: [
            new OA\Response(response: 200, description: 'Authenticated user', content: new OA\JsonContent(
                properties: [
                    new OA\Property(property: 'data', ref: '#/components/schemas/User'),
                ]
            )),
            new OA\Response(response: 401, description: 'Unauthorized'),
        ]
    )]
    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'data' => $request->user(),
        ]);
    }
}
