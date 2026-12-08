<?php

namespace App\Http\Controllers;

use App\Models\AturanK3Model;
use App\Models\DetailEvaluasiAturanModel;
use App\Models\DetailInputFaktaModel;
use App\Models\DimensiBahayaModel;
use App\Models\KategoriResikoModel;
use App\Models\LogAktivitasModel;
use App\Models\PenilaianResikoModel;
use App\Models\UnitKerjaModel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class PemeriksaanUnitController extends Controller
{
    /**
     * Petakan atribut ke kolom aktual tabel MySQL dan isi otomatis kolom NOT NULL tanpa default.
     */
    private function prepareTableAttributes(string $table, array $candidateValues): array
    {
        $columnsInfo = DB::select("DESCRIBE `{$table}`");
        $result = [];

        foreach ($columnsInfo as $col) {
            $field = $col->Field;
            $type = strtolower((string) $col->Type);
            $isNotNull = strtoupper((string) $col->Null) === 'NO';
            $hasNoDefault = $col->Default === null;
            $isAutoIncrement = str_contains(strtolower((string) $col->Extra), 'auto_increment');

            if ($isAutoIncrement || in_array($field, ['created_at', 'updated_at'], true)) {
                continue;
            }

            if (array_key_exists($field, $candidateValues) && $candidateValues[$field] !== null) {
                $val = $candidateValues[$field];
                if (is_array($val)) {
                    $val = json_encode($val, JSON_UNESCAPED_UNICODE);
                } elseif ($type === 'date' && is_string($val) && strlen($val) > 10) {
                    $val = substr($val, 0, 10);
                }
                $result[$field] = $val;
                continue;
            }

            if ($isNotNull && $hasNoDefault) {
                if (str_contains($type, 'json')) {
                    $result[$field] = '[]';
                } elseif (str_starts_with($type, 'enum(')) {
                    preg_match("/^enum\('([^']+)'/", $type, $matches);
                    $result[$field] = $matches[1] ?? '';
                } elseif (str_contains($type, 'datetime') || str_contains($type, 'timestamp')) {
                    $result[$field] = now()->format('Y-m-d H:i:s');
                } elseif ($type === 'date') {
                    $result[$field] = now()->format('Y-m-d');
                } elseif (
                    str_contains($type, 'int') ||
                    str_contains($type, 'decimal') ||
                    str_contains($type, 'float') ||
                    str_contains($type, 'double')
                ) {
                    $result[$field] = 0;
                } else {
                    $result[$field] = '-';
                }
            }
        }

        return $result;
    }

    /**
     * Lengkapi atribut respons JSON menggunakan relasi PenilaianResikoModel.
     */
    private function hydratePenilaianResponse(PenilaianResikoModel $penilaian, ?int $totalDievaluasi = null): PenilaianResikoModel
    {
        $evalList = $penilaian->relasiPenilaianResikoKeDetailEvaluasiAturan;
        $faktaList = $penilaian->relasiPenilaianResikoKeDetailInputFakta;
        $resiko = $penilaian->relasiPenilaianResikoKeKategoriResiko;

        $firedCount = $penilaian->jumlah_aturan_menyala
            ?? $penilaian->total_aturan_aktif
            ?? $evalList->count();

        $bobot = (int) ($resiko->bobot_prioritas ?? 1);
        $statusAkhir = $penilaian->status_risiko_akhir
            ?? $penilaian->status_akhir
            ?? $resiko?->level_reisko
            ?? 'Rendah';

        $penilaian->setAttribute(
            'tanggal_penilaian',
            $penilaian->tanggal_penilaian ?? $penilaian->waktu_penilaian ?? $penilaian->created_at?->toDateString()
        );
        $penilaian->setAttribute('status_risiko_akhir', $statusAkhir);
        $penilaian->setAttribute('total_aturan_aktif', (int) $firedCount);
        $penilaian->setAttribute(
            'total_aturan_dievaluasi',
            $penilaian->total_aturan_dievaluasi ?? $totalDievaluasi ?? (int) $firedCount
        );
        $penilaian->setAttribute(
            'is_early_warning',
            (bool) ($penilaian->is_early_warning ?? ($firedCount > 0 && $bobot >= 3))
        );
        $penilaian->setAttribute('status_verifikasi', $penilaian->status_verifikasi ?? 'menunggu');

        $firedRuleIds = $evalList->pluck('id_aturan')->all();

        foreach ($faktaList as $fakta) {
            if ($fakta->getAttribute('is_if_checked') === null) {
                $fakta->setAttribute('is_if_checked', true);
            }
            if ($fakta->getAttribute('is_and_checked') === null) {
                $fakta->setAttribute('is_and_checked', in_array($fakta->id_aturan, $firedRuleIds, true));
            }
            if ($fakta->getAttribute('catatan_lapangan') === null) {
                $fakta->setAttribute('catatan_lapangan', $fakta->catatan ?? $fakta->keterangan ?? '');
            }
        }

        foreach ($evalList as $eval) {
            $rule = $eval->relasiDetailEvaluasiAturanKeAturanK3;
            if ($eval->getAttribute('tindakan_then') === null) {
                $eval->setAttribute('tindakan_then', $rule?->tindakan_then);
            }
            if ($eval->getAttribute('rekomendasi_mitigasi') === null) {
                $eval->setAttribute('rekomendasi_mitigasi', $rule?->rekomendasi_mitigasi);
            }
            if ($eval->getAttribute('dasar_regulasi') === null) {
                $eval->setAttribute('dasar_regulasi', $rule?->basis_temuan_tahap1);
            }
        }

        return $penilaian;
    }

    /**
     * Memuat konfigurasi awal berdasarkan role login & penugasan id_unit user.
     */
    public function init(Request $request)
    {
        $user = $request->user();
        $role = (string) $user->role;
        $totalSemuaUnit = UnitKerjaModel::count();

        if (in_array($role, ['1', '2'])) {
            $units = UnitKerjaModel::orderBy('kode_unit')->get();
        } else {
            $units = $user->id_unit
                ? UnitKerjaModel::where('id', $user->id_unit)->orderBy('kode_unit')->get()
                : collect();
        }

        $dimensiList = DimensiBahayaModel::orderBy('id')->get();
        $kategoriResikoList = KategoriResikoModel::orderByDesc('bobot_prioritas')->get();

        $aturanList = AturanK3Model::with([
            'relasiAturanK3KeDimensiBahaya',
            'relasiAturanK3KeKategoriResiko',
            'relasiAturanK3KeHierarkiNiosh',
        ])
            ->where('status_aturan', 1)
            ->orderBy('kode_rule')
            ->get();

        $penilaianCols = Schema::getColumnListing('penilaian_resiko_models');
        $inspectionQuery = PenilaianResikoModel::with([
            'relasiPenilaianResikoKeUser:id,nama_lengkap',
            'relasiPenilaianResikoKeUnitKerja',
            'relasiPenilaianResikoKeKategoriResiko',
            'relasiPenilaianResikoKeDetailInputFakta',
            'relasiPenilaianResikoKeDetailEvaluasiAturan.relasiDetailEvaluasiAturanKeAturanK3.relasiAturanK3KeDimensiBahaya',
            'relasiPenilaianResikoKeDetailEvaluasiAturan.relasiDetailEvaluasiAturanKeAturanK3.relasiAturanK3KeHierarkiNiosh',
            'relasiPenilaianResikoKeDetailEvaluasiAturan.relasiDetailEvaluasiAturanKeKategoriResiko',
        ])->whereIn('id_unit', $units->pluck('id'));

        if (in_array('waktu_penilaian', $penilaianCols, true)) {
            $inspectionQuery->latest('waktu_penilaian');
        } elseif (in_array('tanggal_penilaian', $penilaianCols, true)) {
            $inspectionQuery->latest('tanggal_penilaian');
        }

        $latestInspections = $inspectionQuery
            ->latest('id')
            ->get()
            ->unique('id_unit')
            ->map(fn ($item) => $this->hydratePenilaianResponse($item))
            ->keyBy('id_unit');

        return response()->json([
            'data' => [
                'user' => [
                    'id' => $user->id,
                    'id_pengguna' => $user->id_pengguna,
                    'id_unit' => $user->id_unit,
                    'nama_lengkap' => $user->nama_lengkap,
                    'role' => $role,
                    'jenis_profesi' => $user->jenis_profesi,
                    'masa_kerja' => $user->masa_kerja,
                    'total_semua_unit' => $totalSemuaUnit,
                ],
                'units' => $units,
                'dimensi' => $dimensiList,
                'kategori_resiko' => $kategoriResikoList,
                'aturan' => $aturanList,
                'latest_inspections' => $latestInspections,
            ],
        ]);
    }

    /**
     * Eksekusi Mesin Inferensi Forward Chaining & Simpan Hasil Prediksi Risiko Unit.
     */
    public function prosesPrediksi(Request $request)
    {
        $user = $request->user();

        $validated = $request->validate([
            'unit_kerja_id' => 'required|exists:unit_kerja_models,id',
            'tanggal_inspeksi' => 'required|date',
            'facts' => 'nullable|array',
            'facts.*.aturan_k3_id' => 'required|exists:aturan_k3_models,id',
            'facts.*.is_if_checked' => 'required|boolean',
            'facts.*.is_and_checked' => 'required|boolean',
            'facts.*.catatan_lapangan' => 'nullable|string',
        ]);

        $unitId = (int) $validated['unit_kerja_id'];

        if (!$user->canInspectUnit($unitId)) {
            return response()->json([
                'message' => 'Akses ditolak. Anda tidak ditugaskan untuk menginspeksi unit kerja ini.'
            ], 403);
        }

        $applicableRules = AturanK3Model::with([
            'relasiAturanK3KeDimensiBahaya',
            'relasiAturanK3KeKategoriResiko',
            'relasiAturanK3KeHierarkiNiosh',
        ])
            ->where('status_aturan', 1)
            ->where(function ($query) use ($unitId) {
                $query->where('id_unit', $unitId)
                      ->orWhereNull('id_unit');
            })
            ->orderBy('kode_rule')
            ->get();

        $dimensiList = DimensiBahayaModel::orderBy('id')->get();
        $workingMemory = collect($validated['facts'] ?? [])->keyBy('aturan_k3_id');
        $kategoriRendah = KategoriResikoModel::orderBy('bobot_prioritas', 'asc')->first();

        return DB::transaction(function () use ($request, $user, $validated, $unitId, $applicableRules, $dimensiList, $workingMemory, $kategoriRendah) {
            $kodePenilaian = 'PNL-' . now()->format('Ymd') . '-' . str_pad((string) $unitId, 2, '0', STR_PAD_LEFT) . '-' . strtoupper(Str::random(4));
            $waktuPenilaian = $validated['tanggal_inspeksi'] . ' ' . now()->format('H:i:s');

            $penilaian = PenilaianResikoModel::create(
                $this->prepareTableAttributes('penilaian_resiko_models', [
                    'kode_penilaian' => $kodePenilaian,
                    'id_unit' => $unitId,
                    'id_pengguna' => $user->id,
                    'waktu_penilaian' => $waktuPenilaian,
                    'tanggal_penilaian' => $validated['tanggal_inspeksi'],
                    'tanggal_inspeksi' => $validated['tanggal_inspeksi'],
                    'total_aturan_dievaluasi' => $applicableRules->count(),
                    'total_aturan_aktif' => 0,
                    'jumlah_aturan_menyala' => 0,
                    'id_resiko_tertinggi' => $kategoriRendah?->id,
                    'ringkasan_dimensi' => [],
                    'status_risiko_akhir' => $kategoriRendah->level_reisko ?? 'Rendah',
                    'status_akhir' => $kategoriRendah->level_reisko ?? 'Rendah',
                    'is_early_warning' => false,
                    'status_verifikasi' => 'menunggu',
                ])
            );

            $firedCount = 0;
            $highestBobot = 0;
            $highestKategori = $kategoriRendah;
            $firedRulesCollection = collect();

            foreach ($applicableRules as $rule) {
                $fact = $workingMemory->get($rule->id);
                $ifChecked = (bool) ($fact['is_if_checked'] ?? false);
                $andChecked = (bool) ($fact['is_and_checked'] ?? false);
                $hasAndCondition = !empty(trim((string) $rule->kondisi_and));

                if (!$ifChecked) {
                    continue;
                }

                $fotoPath = null;
                if ($request->hasFile("fotos.{$rule->id}")) {
                    $fotoPath = $request->file("fotos.{$rule->id}")
                        ->store('bukti-inspeksi', 'public');
                }

                $catatan = $fact['catatan_lapangan'] ?? null;

                DetailInputFaktaModel::create(
                    $this->prepareTableAttributes('detail_input_fakta_models', [
                        'id_penilaian' => $penilaian->id,
                        'id_aturan' => $rule->id,
                        'is_if_checked' => $ifChecked,
                        'is_and_checked' => $andChecked,
                        'kondisi_if_terpenuhi' => $ifChecked,
                        'kondisi_and_terpenuhi' => $andChecked,
                        'status_fakta' => true,
                        'nilai_fakta' => 1,
                        'catatan_lapangan' => $catatan,
                        'catatan' => $catatan,
                        'keterangan' => $catatan,
                        'foto_bukti' => $fotoPath,
                        'bukti_foto' => $fotoPath,
                    ])
                );

                $isFired = !$hasAndCondition || $andChecked;

                if ($isFired) {
                    $firedCount++;
                    $firedRulesCollection->push($rule);

                    $kategoriRule = $rule->relasiAturanK3KeKategoriResiko;
                    $bobotRule = (int) ($kategoriRule->bobot_prioritas ?? 1);

                    if ($bobotRule > $highestBobot) {
                        $highestBobot = $bobotRule;
                        $highestKategori = $kategoriRule;
                    }

                    DetailEvaluasiAturanModel::create(
                        $this->prepareTableAttributes('detail_evaluasi_aturan_models', [
                            'id_penilaian' => $penilaian->id,
                            'id_aturan' => $rule->id,
                            'id_kategori_resiko' => $rule->id_kategori_resiko ?? $kategoriRendah?->id,
                            'tindakan_then' => $rule->tindakan_then,
                            'rekomendasi_mitigasi' => $rule->rekomendasi_mitigasi,
                            'dasar_regulasi' => $rule->basis_temuan_tahap1,
                            'status_tindak_lanjut' => 'belum',
                        ])
                    );
                }
            }

            $ringkasanDimensi = $dimensiList->map(function ($dim) use ($firedRulesCollection, $kategoriRendah) {
                $rulesInDim = $firedRulesCollection->where('id_dimensi', $dim->id);
                $maxBobotDim = 1;
                $topLevelDim = $kategoriRendah->level_reisko ?? 'Rendah';

                foreach ($rulesInDim as $r) {
                    $kat = $r->relasiAturanK3KeKategoriResiko;
                    $b = (int) ($kat->bobot_prioritas ?? 1);
                    if ($b > $maxBobotDim) {
                        $maxBobotDim = $b;
                        $topLevelDim = $kat->level_reisko ?? $topLevelDim;
                    }
                }

                return [
                    'id_dimensi' => $dim->id,
                    'nama_dimensi' => $dim->nama_dimensi,
                    'level_risiko' => $topLevelDim,
                    'bobot_prioritas' => $maxBobotDim,
                    'jumlah_aturan_aktif' => $rulesInDim->count(),
                    'kode_aturan_aktif' => $rulesInDim->pluck('kode_rule')->values()->all(),
                ];
            })->values()->all();

            $statusAkhirLabel = $highestKategori->level_reisko ?? 'Rendah';
            $isEarlyWarning = $firedCount > 0 && $highestBobot >= 3;

            $penilaianCols = Schema::getColumnListing('penilaian_resiko_models');
            $updatePayload = array_intersect_key([
                'total_aturan_aktif' => $firedCount,
                'jumlah_aturan_menyala' => $firedCount,
                'id_resiko_tertinggi' => $highestKategori?->id,
                'ringkasan_dimensi' => json_encode($ringkasanDimensi, JSON_UNESCAPED_UNICODE),
                'status_risiko_akhir' => $statusAkhirLabel,
                'status_akhir' => $statusAkhirLabel,
                'is_early_warning' => $isEarlyWarning,
            ], array_flip($penilaianCols));

            $penilaian->update($updatePayload);

            $unit = UnitKerjaModel::find($unitId);
            if ($unit) {
                $unit->update(['status_resiko_akhir' => $statusAkhirLabel]);
            }

            LogAktivitasModel::create(
                $this->prepareTableAttributes('log_aktivitas_models', [
                    'id_pengguna' => $user->id,
                    'aktivitas' => 'Proses Prediksi Risiko K3RS',
                    'deskripsi' => "Menjalankan inferensi forward chaining [{$kodePenilaian}] pada {$unit?->nama_unit} ({$unit?->kode_unit}). Hasil: {$statusAkhirLabel} ({$firedCount} aturan aktif).",
                    'ip_address' => $request->ip(),
                ])
            );

            $penilaian->load([
                'relasiPenilaianResikoKeUnitKerja',
                'relasiPenilaianResikoKeUser:id,nama_lengkap',
                'relasiPenilaianResikoKeKategoriResiko',
                'relasiPenilaianResikoKeDetailInputFakta',
                'relasiPenilaianResikoKeDetailEvaluasiAturan.relasiDetailEvaluasiAturanKeAturanK3.relasiAturanK3KeDimensiBahaya',
                'relasiPenilaianResikoKeDetailEvaluasiAturan.relasiDetailEvaluasiAturanKeAturanK3.relasiAturanK3KeHierarkiNiosh',
                'relasiPenilaianResikoKeDetailEvaluasiAturan.relasiDetailEvaluasiAturanKeKategoriResiko',
            ]);

            $this->hydratePenilaianResponse($penilaian, $applicableRules->count());

            return response()->json([
                'message' => 'Proses prediksi risiko selesai dijalankan.',
                'data' => $penilaian,
            ], 201);
        });
    }

    /**
     * Verifikasi laporan oleh Manajemen RS ("2") atau Super Admin ("1").
     */
    public function verifikasi(Request $request, int $id)
    {
        $user = $request->user();

        if (!in_array((string) $user->role, ['1', '2'])) {
            return response()->json([
                'message' => 'Hanya Manajemen RS atau Super Admin yang berwenang memverifikasi laporan.'
            ], 403);
        }

        $validated = $request->validate([
            'catatan_verifikasi' => 'nullable|string',
        ]);

        $penilaian = PenilaianResikoModel::with('relasiPenilaianResikoKeUnitKerja')->findOrFail($id);
        $penilaianCols = Schema::getColumnListing('penilaian_resiko_models');

        $updatePayload = array_intersect_key([
            'status_verifikasi' => 'disetujui',
            'verifikator_id' => $user->id,
            'verified_at' => now(),
            'catatan_verifikasi' => $validated['catatan_verifikasi'] ?? 'Telah diverifikasi oleh Manajemen RS.',
        ], array_flip($penilaianCols));

        if (!empty($updatePayload)) {
            $penilaian->update($updatePayload);
        }

        LogAktivitasModel::create(
            $this->prepareTableAttributes('log_aktivitas_models', [
                'id_pengguna' => $user->id,
                'aktivitas' => 'Verifikasi Laporan Risiko Unit',
                'deskripsi' => "Memverifikasi laporan penilaian risiko unit {$penilaian->relasiPenilaianResikoKeUnitKerja?->nama_unit} ({$penilaian->kode_penilaian}).",
                'ip_address' => $request->ip(),
            ])
        );

        return response()->json([
            'message' => 'Laporan penilaian risiko unit resmi diverifikasi.',
            'data' => $penilaian->load(['relasiPenilaianResikoKeUser:id,nama_lengkap']),
            'verifikator' => [
                'id' => $user->id,
                'nama_lengkap' => $user->nama_lengkap,
            ],
        ]);
    }
}
