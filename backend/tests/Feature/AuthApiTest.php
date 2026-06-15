<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_can_login_with_valid_credentials(): void
    {
        $user = User::factory()->create([
            'password' => bcrypt('password'),
        ]);

        // fetch CSRF cookie to mimic SPA flow
        $this->get('/sanctum/csrf-cookie');

        $response = $this->postJson('/login', [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $response->assertOk()
            ->assertJsonPath('data.email', $user->email);

        $this->assertAuthenticatedAs($user);

        $log = AuditLog::first();
        $this->assertSame('auth.login.succeeded', $log->action);
        $this->assertSame($user->id, $log->actor_id);
        $this->assertSame('User', $log->target_type);
    }

    public function test_login_fails_with_wrong_credentials(): void
    {
        $user = User::factory()->create([
            'password' => bcrypt('password'),
        ]);

        $this->get('/sanctum/csrf-cookie');

        $this->postJson('/login', [
            'email' => $user->email,
            'password' => 'wrong-password',
        ])->assertStatus(422)
            ->assertJson(['message' => 'Invalid credentials.']);

        $this->assertGuest();

        $log = AuditLog::first();
        $this->assertSame('auth.login.failed', $log->action);
        $this->assertNull($log->actor_id);
        $this->assertSame($user->email, $log->metadata['email']);
        $this->assertArrayNotHasKey('password', $log->metadata);
    }

    public function test_can_logout(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user);

        $this->postJson('/logout')
            ->assertNoContent();

        $this->assertGuest();

        $log = AuditLog::first();
        $this->assertSame('auth.logout', $log->action);
        $this->assertSame($user->id, $log->actor_id);
        $this->assertSame(204, $log->status_code);
    }

    public function test_personal_access_token_attempt_is_audited_without_token_value(): void
    {
        $user = User::factory()->create([
            'password' => bcrypt('password'),
        ]);

        $this->postJson('/api/tokens', [
            'email' => $user->email,
            'password' => 'password',
            'device_name' => 'test-device',
        ])->assertOk()
            ->assertJsonStructure(['token', 'token_type']);

        $log = AuditLog::first();
        $this->assertSame('auth.token.issued', $log->action);
        $this->assertSame('test-device', $log->metadata['device_name']);
        $this->assertStringNotContainsString('password', json_encode($log->metadata));
        $this->assertStringNotContainsString('plainTextToken', json_encode($log->metadata));
    }
}
