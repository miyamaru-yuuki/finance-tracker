<?php

namespace Tests\Feature;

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
    }

    public function test_can_logout(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user);

        $this->postJson('/logout')
            ->assertNoContent();

        $this->assertGuest();
    }
}
