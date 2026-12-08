<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DetailInputFaktaModel extends Model
{
    use HasFactory;

    protected $table = 'detail_input_fakta_models';
    protected $guarded = [];

    protected $casts = [
        'is_if_checked' => 'boolean',
        'is_and_checked' => 'boolean',
    ];

    public function relasiDetailInputFaktaKePenilaianResiko()
    {
        return $this->belongsTo(PenilaianResikoModel::class, 'id_penilaian', 'id');
    }

    public function relasiDetailInputFaktaKeAturanK3()
    {
        return $this->belongsTo(AturanK3Model::class, 'id_aturan', 'id');
    }
}
