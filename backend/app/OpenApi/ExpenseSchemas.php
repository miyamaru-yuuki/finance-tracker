<?php

namespace App\OpenApi;

use OpenApi\Attributes as OA;

#[OA\Schema(
    schema: 'Expense',
    required: ['id', 'spent_at', 'amount', 'expense_category_id', 'lock_version', 'created_at', 'updated_at'],
    properties: [
        new OA\Property(property: 'id', type: 'integer', format: 'int64'),
        new OA\Property(property: 'spent_at', type: 'string', format: 'date'),
        new OA\Property(property: 'amount', type: 'integer', minimum: 1, example: 1200),
        new OA\Property(property: 'household_id', type: 'integer', format: 'int64', nullable: true),
        new OA\Property(property: 'expense_category_id', type: 'integer', format: 'int64'),
        new OA\Property(property: 'category', ref: '#/components/schemas/ExpenseCategory'),
        new OA\Property(property: 'memo', type: 'string', nullable: true, maxLength: 255),
        new OA\Property(property: 'lock_version', type: 'integer', minimum: 1, example: 1),
        new OA\Property(property: 'created_at', type: 'string', format: 'date-time'),
        new OA\Property(property: 'updated_at', type: 'string', format: 'date-time'),
    ]
)]
class ExpenseSchemas
{
}

#[OA\Schema(
    schema: 'ExpenseCreateRequest',
    required: ['expense_category_id', 'spent_at', 'amount'],
    properties: [
        new OA\Property(property: 'expense_category_id', type: 'integer', format: 'int64', example: 1),
        new OA\Property(property: 'spent_at', type: 'string', format: 'date', example: '2026-02-03'),
        new OA\Property(property: 'amount', type: 'integer', minimum: 1, example: 1500),
        new OA\Property(property: 'memo', type: 'string', nullable: true, maxLength: 255, example: 'ランチ'),
    ]
)]
class ExpenseCreateSchema
{
}

#[OA\Schema(
    schema: 'ExpenseUpdateRequest',
    required: ['lock_version'],
    properties: [
        new OA\Property(property: 'expense_category_id', type: 'integer', format: 'int64'),
        new OA\Property(property: 'spent_at', type: 'string', format: 'date'),
        new OA\Property(property: 'amount', type: 'integer', minimum: 1),
        new OA\Property(property: 'memo', type: 'string', nullable: true, maxLength: 255),
        new OA\Property(property: 'lock_version', type: 'integer', minimum: 1, example: 1),
    ]
)]
class ExpenseUpdateSchema
{
}

#[OA\Schema(
    schema: 'ValidationError',
    properties: [
        new OA\Property(property: 'message', type: 'string'),
        new OA\Property(
            property: 'errors',
            type: 'object',
            additionalProperties: new OA\AdditionalProperties(
                type: 'array',
                items: new OA\Items(type: 'string')
            )
        ),
    ]
)]
class ValidationErrorSchema
{
}

#[OA\Schema(
    schema: 'ExpenseCategory',
    required: ['id', 'name', 'slug', 'sort_order', 'is_active', 'is_fixed', 'can_update', 'can_delete'],
    properties: [
        new OA\Property(property: 'id', type: 'integer', format: 'int64'),
        new OA\Property(property: 'name', type: 'string', maxLength: 50, example: '食費'),
        new OA\Property(property: 'slug', type: 'string', maxLength: 50, example: 'food'),
        new OA\Property(property: 'sort_order', type: 'integer', example: 10),
        new OA\Property(property: 'is_active', type: 'boolean', example: true),
        new OA\Property(property: 'is_fixed', type: 'boolean', example: false),
        new OA\Property(property: 'can_update', type: 'boolean', example: true),
        new OA\Property(property: 'can_delete', type: 'boolean', example: true),
    ]
)]
class ExpenseCategorySchema
{
}

#[OA\Schema(
    schema: 'ExpenseCategoryListResponse',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'array',
            items: new OA\Items(ref: '#/components/schemas/ExpenseCategory')
        ),
    ]
)]
class ExpenseCategoryListResponseSchema
{
}

#[OA\Schema(
    schema: 'ExpenseCategoryCreateRequest',
    required: ['name', 'slug'],
    properties: [
        new OA\Property(property: 'name', type: 'string', maxLength: 50, example: '交通'),
        new OA\Property(property: 'slug', type: 'string', maxLength: 50, example: 'transport'),
        new OA\Property(property: 'sort_order', type: 'integer', example: 20),
    ]
)]
class ExpenseCategoryCreateRequestSchema
{
}

#[OA\Schema(
    schema: 'ExpenseCategoryUpdateRequest',
    properties: [
        new OA\Property(property: 'name', type: 'string', maxLength: 50),
        new OA\Property(property: 'slug', type: 'string', maxLength: 50),
        new OA\Property(property: 'sort_order', type: 'integer'),
        new OA\Property(property: 'is_active', type: 'boolean'),
    ]
)]
class ExpenseCategoryUpdateRequestSchema
{
}

#[OA\Schema(
    schema: 'Household',
    required: ['id', 'name', 'created_by'],
    properties: [
        new OA\Property(property: 'id', type: 'integer', format: 'int64'),
        new OA\Property(property: 'name', type: 'string', maxLength: 100, example: '山田家'),
        new OA\Property(property: 'created_by', type: 'integer', format: 'int64'),
        new OA\Property(property: 'role', type: 'string', enum: ['admin', 'member'], nullable: true),
        new OA\Property(property: 'created_at', type: 'string', format: 'date-time', nullable: true),
        new OA\Property(property: 'updated_at', type: 'string', format: 'date-time', nullable: true),
    ]
)]
class HouseholdSchema
{
}

#[OA\Schema(
    schema: 'HouseholdMember',
    required: ['id', 'household_id', 'user_id', 'role'],
    properties: [
        new OA\Property(property: 'id', type: 'integer', format: 'int64'),
        new OA\Property(property: 'household_id', type: 'integer', format: 'int64'),
        new OA\Property(property: 'user_id', type: 'integer', format: 'int64'),
        new OA\Property(property: 'role', type: 'string', enum: ['admin', 'member']),
        new OA\Property(property: 'joined_at', type: 'string', format: 'date-time', nullable: true),
        new OA\Property(property: 'user', ref: '#/components/schemas/User'),
    ]
)]
class HouseholdMemberSchema
{
}

#[OA\Schema(
    schema: 'HouseholdInvitation',
    required: ['id', 'household_id', 'invited_email', 'invited_by', 'token', 'expires_at'],
    properties: [
        new OA\Property(property: 'id', type: 'integer', format: 'int64'),
        new OA\Property(property: 'household_id', type: 'integer', format: 'int64'),
        new OA\Property(property: 'invited_email', type: 'string', format: 'email'),
        new OA\Property(property: 'invited_by', type: 'integer', format: 'int64'),
        new OA\Property(property: 'token', type: 'string'),
        new OA\Property(property: 'invite_url', type: 'string', nullable: true),
        new OA\Property(property: 'expires_at', type: 'string', format: 'date-time'),
        new OA\Property(property: 'accepted_at', type: 'string', format: 'date-time', nullable: true),
    ]
)]
class HouseholdInvitationSchema
{
}
