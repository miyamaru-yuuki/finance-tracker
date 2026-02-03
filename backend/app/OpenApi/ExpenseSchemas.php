<?php

namespace App\OpenApi;

use OpenApi\Attributes as OA;

#[OA\Schema(
    schema: 'Expense',
    required: ['id', 'spent_on', 'amount', 'category', 'created_at', 'updated_at'],
    properties: [
        new OA\Property(property: 'id', type: 'integer', format: 'int64'),
        new OA\Property(property: 'spent_on', type: 'string', format: 'date'),
        new OA\Property(property: 'amount', type: 'integer', minimum: 1),
        new OA\Property(property: 'category', type: 'string', maxLength: 50),
        new OA\Property(property: 'note', type: 'string', nullable: true, maxLength: 255),
        new OA\Property(property: 'created_at', type: 'string', format: 'date-time'),
        new OA\Property(property: 'updated_at', type: 'string', format: 'date-time'),
    ]
)]
class ExpenseSchemas
{
}

#[OA\Schema(
    schema: 'ExpenseCreate',
    required: ['spent_on', 'amount', 'category'],
    properties: [
        new OA\Property(property: 'spent_on', type: 'string', format: 'date'),
        new OA\Property(property: 'amount', type: 'integer', minimum: 1),
        new OA\Property(property: 'category', type: 'string', maxLength: 50),
        new OA\Property(property: 'note', type: 'string', nullable: true, maxLength: 255),
    ]
)]
class ExpenseCreateSchema
{
}

#[OA\Schema(
    schema: 'ExpenseUpdate',
    required: ['spent_on', 'amount', 'category'],
    properties: [
        new OA\Property(property: 'spent_on', type: 'string', format: 'date'),
        new OA\Property(property: 'amount', type: 'integer', minimum: 1),
        new OA\Property(property: 'category', type: 'string', maxLength: 50),
        new OA\Property(property: 'note', type: 'string', nullable: true, maxLength: 255),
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
