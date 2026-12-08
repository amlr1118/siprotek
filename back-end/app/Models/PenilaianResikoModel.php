<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PenilaianResikoModel extends Model
{
    use HasFactory;

    protected $table = 'penilaian_resiko_models';
    protected $guarded = [];

    protected $casts = [
        'is_early_warning' => 'boolean',
    ];


    public function relasiPenilaianResikoKeUser()
    {
        return $this->belongsTo(User::class, 'id_pengguna', 'id');
    }

    public function relasiPenilaianResikoKeUnitKerja()
    {
        return $this->belongsTo(UnitKerjaModel::class, 'id_unit', 'id');
    }

    public function relasiPenilaianResikoKeKategoriResiko()
    {
        return $this->belongsTo(KategoriResikoModel::class, 'id_resiko_tertinggi', 'id');
    }

    public function relasiPenilaianResikoKeDetailInputFakta()
    {
        return $this->hasMany(DetailInputFaktaModel::class, 'id_penilaian', 'id');
    }

    public function relasiPenilaianResikoKeDetailEvaluasiAturan()
    {
        return $this->hasMany(DetailEvaluasiAturanModel::class, 'id_penilaian', 'id');
    }
}
