<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class LogAktivitasModel extends Model
{
    use HasFactory;

    protected $table = 'log_aktivitas_models';

    protected $fillable = [
        'id_pengguna',
        'aktivitas',
        'deskripsi',
        'ip_address',
    ];

    public function pengguna()
    {
        return $this->belongsTo(User::class, 'id_pengguna');
    }
}
