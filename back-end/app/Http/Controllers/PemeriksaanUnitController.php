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

class PemeriksaanUnitController extends Controller
{
    /**
     * Memuat konfigurasi awal berdasarkan role login & penugasan id_unit user.
     */
    public function init(Request $request)
    {
        $user = $request->user();
        $role = (string) $user->role;
        $totalSemuaUnit = UnitKerjaModel::count();

        if (in_array($role, ['1', '2'])) {
            // Super Admin ("1") & Manajemen RS ("2"): akses pantau seluruh unit
            $units = UnitKerjaModel::orderBy('kode_unit')->get();
        } else {
            // Komite K3 RS ("3") & Nakes/Staf ("4"): unit yang ditugaskan pada id_unit
            $units = $user->id_unit
                ? UnitKerjaModel::where('id', $user->id_unit)->orderBy('kode_unit')->get()
                : collect();
        }

        $dimensiList = DimensiBahayaModel::orderBy('id')->get();
        $kategoriResikoList = KategoriResikoModel::orderByDesc('bobot_prioritas')->get();

        $aturanList = AturanK3Model::with(['dimensiBahaya', 'kategoriResiko', 'hierarkiNiosh'])
            ->where('status_aturan', 'aktif')
            ->orderBy('kode_rule')
            ->get();

        $latestInspections = PenilaianResikoModel::with([
            'pengguna:id,nama_lengkap',
            'verifikator:id,nama_lengkap',
            'resikoTertinggi',
            'detailInputFakta',
            'detailEvaluasiAturan.aturanK3.dimensiBahaya',
            'detailEvaluasiAturan.aturanK3.hierarkiNiosh',
            'detailEvaluasiAturan.kategoriResiko',
        ])
            ->whereIn('id_unit', $units->pluck('id'))
            ->latest('tanggal_penilaian')
            ->latest('id')
            ->get()
            ->unique('id_unit')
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
     * Eksekusi Mesin Inferensi Forward Chaining:
     * Simpan fakta ke detail_input_fakta_models, aturan menyala ke detail_evaluasi_aturan_models,
     * kesimpulan ke penilaian_resiko_models, dan rekam jejak ke log_aktivitas_models.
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

        // Ambil aturan spesifik unit + aturan umum "Semua Unit" (id_unit IS NULL)
        $applicableRules = AturanK3Model::with(['dimensiBahaya', 'kategoriResiko', 'hierarkiNiosh'])
            ->where('status_aturan', 'aktif')
            ->where(function ($query) use ($unitId) {
                $query->where('id_unit', $unitId)
                      ->orWhereNull('id_unit');
            })
            ->orderBy('kode_rule')
            ->get();

        // PROSES 1: Working Memory
        $workingMemory = collect($validated['facts'] ?? [])->keyBy('aturan_k3_id');
        $kategoriRendah = KategoriResikoModel::orderBy('bobot_prioritas', 'asc')->first();

        return DB::transaction(function () use ($request, $user, $validated, $unitId, $applicableRules, $workingMemory, $kategoriRendah) {
            $penilaian = PenilaianResikoModel::create([
                'id_unit' => $unitId,
                'id_pengguna' => $user->id,
                'tanggal_penilaian' => $validated['tanggal_inspeksi'],
                'total_aturan_dievaluasi' => $applicableRules->count(),
                'total_aturan_aktif' => 0,
                'id_resiko_tertinggi' => $kategoriRendah?->id,
                'status_risiko_akhir' => $kategoriRendah->level_reisko ?? 'Rendah',
                'is_early_warning' => false,
                'status_verifikasi' => 'menunggu',
            ]);

            $firedCount = 0;
            $highestBobot = 0;
            $highestKategori = $kategoriRendah;

            // PROSES 2 & 3: Pattern Matching (IF && AND) & Rule Firing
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

                // Simpan fakta kondisi lapangan ke tabel detail_input_fakta_models
                DetailInputFaktaModel::create([
                    'id_penilaian' => $penilaian->id,
                    'id_aturan' => $rule->id,
                    'is_if_checked' => $ifChecked,
                    'is_and_checked' => $andChecked,
                    'catatan_lapangan' => $fact['catatan_lapangan'] ?? null,
                    'foto_bukti' => $fotoPath,
                ]);

                // Evaluasi syarat penyalaan aturan (FIRE)
                $isFired = !$hasAndCondition || $andChecked;

                if ($isFired) {
                    $firedCount++;
                    $kategoriRule = $rule->kategoriResiko;
                    $bobotRule = (int) ($kategoriRule->bobot_prioritas ?? 1);

                    // PROSES 4: Conflict Resolution (Ambil Bobot Risiko Tertinggi)
                    if ($bobotRule > $highestBobot) {
                        $highestBobot = $bobotRule;
                        $highestKategori = $kategoriRule;
                    }

                    // Simpan aturan yang menyala ke tabel detail_evaluasi_aturan_models
                    DetailEvaluasiAturanModel::create([
                        'id_penilaian' => $penilaian->id,
                        'id_aturan' => $rule->id,
                        'id_kategori_resiko' => $rule->id_kategori_resiko,
                        'tindakan_then' => $rule->tindakan_then,
                        'rekomendasi_mitigasi' => $rule->rekomendasi_mitigasi,
                        'dasar_regulasi' => $rule->basis_temuan_tahap1,
                        'status_tindak_lanjut' => 'belum',
                    ]);
                }
            }

            $statusAkhirLabel = $highestKategori->level_reisko ?? 'Rendah';

            // PROSES 5: Early Warning aktif jika bobot >= 3 (Tinggi atau Kritis)
            $isEarlyWarning = $firedCount > 0 && $highestBobot >= 3;

            $penilaian->update([
                'total_aturan_aktif' => $firedCount,
                'id_resiko_tertinggi' => $highestKategori?->id,
                'status_risiko_akhir' => $statusAkhirLabel,
                'is_early_warning' => $isEarlyWarning,
            ]);

            // Sinkronisasi status risiko terakhir ke tabel master unit_kerja_models
            $unit = UnitKerjaModel::find($unitId);
            if ($unit) {
                $unit->update(['status_resiko_akhir' => $statusAkhirLabel]);
            }

            // Rekam Audit Trail ke tabel log_aktivitas_models
            LogAktivitasModel::create([
                'id_pengguna' => $user->id,
                'aktivitas' => 'Proses Prediksi Risiko K3RS',
                'deskripsi' => "Menjalankan inferensi forward chaining pada {$unit?->nama_unit} ({$unit?->kode_unit}). Hasil: {$statusAkhirLabel} ({$firedCount} aturan aktif).",
                'ip_address' => $request->ip(),
            ]);

            $penilaian->load([
                'unitKerja',
                'pengguna:id,nama_lengkap',
                'resikoTertinggi',
                'detailInputFakta',
                'detailEvaluasiAturan.aturanK3.dimensiBahaya',
                'detailEvaluasiAturan.aturanK3.hierarkiNiosh',
                'detailEvaluasiAturan.kategoriResiko',
            ]);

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

        $penilaian = PenilaianResikoModel::with('unitKerja')->findOrFail($id);
        $penilaian->update([
            'status_verifikasi' => 'disetujui',
            'verifikator_id' => $user->id,
            'verified_at' => now(),
            'catatan_verifikasi' => $validated['catatan_verifikasi'] ?? 'Telah diverifikasi oleh Manajemen RS.',
        ]);

        LogAktivitasModel::create([
            'id_pengguna' => $user->id,
            'aktivitas' => 'Verifikasi Laporan Risiko Unit',
            'deskripsi' => "Memverifikasi laporan penilaian risiko unit {$penilaian->unitKerja?->nama_unit} (ID Penilaian: {$penilaian->id}).",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'message' => 'Laporan penilaian risiko unit resmi diverifikasi.',
            'data' => $penilaian->load(['verifikator:id,nama_lengkap']),
        ]);
    }
}
