<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Expense extends Model
{
    use HasFactory;

    protected $fillable = [
        'spent_on',
        'amount',
        'category',
        'note',
    ];

    protected $casts = [
        'spent_on' => 'date',
    ];
}
