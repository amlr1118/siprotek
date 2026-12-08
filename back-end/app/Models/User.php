<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'id_pengguna',
        'id_unit',
        'nama_lengkap',
        'role',
        'jenis_profesi',
        'masa_kerja',
        'password',
        'avatar'
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected $casts = [
        'email_verified_at' => 'datetime',
        'password' => 'hashed',
    ];

    public function relasiKeUnitKerja()
    {
        return $this->belongsTo(UnitKerjaModel::class, 'id_unit', 'id');
    }

    public function relasiUserKePenilaianResiko()
    {
        return $this->hasMany(PenilaianResikoModel::class, 'id_pengguna', 'id');
    }
    public function logAktivitas()
    {
        return $this->hasMany(LogAktivitasModel::class, 'id_pengguna', 'id');
    }

    /**
     * Cek otorisasi inspeksi unit berdasarkan Role ("1"-"4") dan id_unit pengguna.
     */
    public function canInspectUnit(int $unitId): bool
    {
        $role = (string) $this->role;

        if ($role === '2') {
            return false; // Manajemen RS: Mode baca & verifikasi saja
        }

        if ($role === '1') {
            return true; // Super Admin: Akses penuh 24 unit
        }

        // Komite K3 RS ("3") & Nakes/Staf ("4"): sesuai unit yang ditugaskan pada id_unit
        return (int) $this->id_unit === $unitId;
    }
}
