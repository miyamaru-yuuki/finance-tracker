<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class HouseholdInvitationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'household_id' => $this->household_id,
            'invited_email' => $this->invited_email,
            'invited_by' => $this->invited_by,
            'token' => $this->token,
            'invite_url' => $this->invite_url ?? null,
            'expires_at' => $this->expires_at?->toISOString(),
            'accepted_at' => $this->accepted_at?->toISOString(),
            'household' => new HouseholdResource($this->whenLoaded('household')),
        ];
    }
}
