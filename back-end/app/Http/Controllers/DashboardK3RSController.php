<?php

namespace App\Http\Controllers;

use App\Models\DetailEvaluasiAturanModel;
use App\Models\DimensiBahayaModel;
use App\Models\HierarkiNioshModel;
use App\Models\LogAktivitasModel;
use App\Models\PenilaianResikoModel;
use App\Models\UnitKerjaModel;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class DashboardK3RSController extends Controller
{
    /**
     * Normalisasi label level risiko menjadi: Kritis, Tinggi, Sedang, atau Rendah.
     */
    private function normalizeRiskLevel(?string $raw): string
    {
        $val = strtolower(trim((string) $raw));
        if (str_contains($val, 'kritis') || str_contains($val, 'ekstrem')) {
            return 'Kritis';
        }
        if (str_contains($val, 'tinggi')) {
            return 'Tinggi';
        }
        if (str_contains($val, 'sedang')) {
            return 'Sedang';
        }
        return 'Rendah';
    }

    /**
     * Ambil data agregat seluruh unit kerja, profil 5 dimensi, distribusi NIOSH, dan log evaluasi.
     */
    public function index(Request $request)
    {
        $user = $request->user();
        $role = (string) $user->role;
        $totalSemuaUnit = UnitKerjaModel::count();

        // Super Admin ("1") & Manajemen RS ("2") memantau seluruh unit;
        // Komite K3 RS ("3") & Nakes/Staf ("4") difokuskan pada unit yang ditugaskan.
        if (in_array($role, ['1', '2'], true)) {
            $units = UnitKerjaModel::orderBy('kode_unit')->get();
        } else {
            $units = $user->id_unit
                ? UnitKerjaModel::where('id', $user->id_unit)->orderBy('kode_unit')->get()
                : collect();
        }

        $dimensiList = DimensiBahayaModel::orderBy('id')->get();
        $hierarkiList = HierarkiNioshModel::orderBy('urutan_efektivitas')->get();

        $penilaianCols = Schema::getColumnListing('penilaian_resiko_models');
        $inspectionQuery = PenilaianResikoModel::with([
            'relasiPenilaianResikoKeUser:id,nama_lengkap',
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

        $latestByUnit = $inspectionQuery
            ->latest('id')
            ->get()
            ->unique('id_unit')
            ->keyBy('id_unit');

        // Ambil nama verifikator jika kolom verifikator_id tersedia
        $verifikatorIds = $latestByUnit->pluck('verifikator_id')->filter()->unique()->values();
        $verifikatorNames = $verifikatorIds->isNotEmpty()
            ? User::whereIn('id', $verifikatorIds)->pluck('nama_lengkap', 'id')
            : collect();

        $dashboardUnits = $units->map(function ($unit) use ($latestByUnit, $dimensiList, $verifikatorNames) {
            /** @var PenilaianResikoModel|null $insp */
            $insp = $latestByUnit->get($unit->id);

            // Default profil 5 dimensi jika belum ada inspeksi
            $profilDimensi = [];
            foreach ($dimensiList as $dim) {
                $profilDimensi[$dim->nama_dimensi] = 'Rendah';
            }

            if (!$insp) {
                return [
                    'id' => $unit->id,
                    'kode_unit' => $unit->kode_unit,
                    'nama_unit' => $unit->nama_unit,
                    'kategori_area' => $unit->kategori_area,
                    'status_resiko_akhir' => $this->normalizeRiskLevel($unit->status_resiko_akhir),
                    'has_inspection' => false,
                    'penilaian_id' => null,
                    'kode_penilaian' => 'BELUM-INSPEKSI',
                    'tanggal_penilaian' => '-',
                    'petugas_nama' => 'Belum diinspeksi',
                    'total_aturan_dievaluasi' => 0,
                    'total_aturan_aktif' => 0,
                    'dimensi_dominan' => [],
                    'status_verifikasi' => 'menunggu',
                    'verifikator_nama' => null,
                    'catatan_verifikasi' => null,
                    'profil_dimensi' => $profilDimensi,
                    'detail_evaluasi' => [],
                ];
            }

            $evalList = $insp->relasiPenilaianResikoKeDetailEvaluasiAturan;
            $faktaByAturan = $insp->relasiPenilaianResikoKeDetailInputFakta->keyBy('id_aturan');

            // Hitung level tertinggi per dimensi bahaya dari aturan yang menyala
            $dimensiDominan = [];
            foreach ($dimensiList as $dim) {
                $rulesInDim = $evalList->filter(function ($ev) use ($dim) {
                    return (int) ($ev->relasiDetailEvaluasiAturanKeAturanK3?->id_dimensi ?? 0) === (int) $dim->id;
                });

                if ($rulesInDim->isNotEmpty()) {
                    $dimensiDominan[] = $dim->nama_dimensi;
                    $maxBobot = 1;
                    $topLabel = 'Rendah';

                    foreach ($rulesInDim as $ev) {
                        $kat = $ev->relasiDetailEvaluasiAturanKeKategoriResiko;
                        $bobot = (int) ($kat->bobot_prioritas ?? 1);
                        if ($bobot > $maxBobot) {
                            $maxBobot = $bobot;
                            $topLabel = $this->normalizeRiskLevel($kat?->level_reisko);
                        }
                    }
                    $profilDimensi[$dim->nama_dimensi] = $topLabel;
                }
            }

            // Urutkan detail evaluasi berdasarkan efektivitas Hierarki NIOSH (1 -> 5)
            $detailEvaluasi = $evalList
                ->sortBy(function ($ev) {
                    return (int) ($ev->relasiDetailEvaluasiAturanKeAturanK3?->relasiAturanK3KeHierarkiNiosh?->urutan_efektivitas ?? 99);
                })
                ->values()
                ->map(function ($ev) use ($faktaByAturan) {
                    $rule = $ev->relasiDetailEvaluasiAturanKeAturanK3;
                    $kat = $ev->relasiDetailEvaluasiAturanKeKategoriResiko;
                    $dim = $rule?->relasiAturanK3KeDimensiBahaya;
                    $niosh = $rule?->relasiAturanK3KeHierarkiNiosh;
                    $fakta = $faktaByAturan->get($ev->id_aturan);

                    $urutan = (int) ($niosh->urutan_efektivitas ?? 5);
                    $namaHierarki = $niosh?->nama_hierarki ?? 'Pengendalian K3';

                    return [
                        'id' => $ev->id,
                        'kode_rule' => $rule?->kode_rule ?? 'RULE-' . $ev->id_aturan,
                        'dimensi' => $dim?->nama_dimensi ?? 'Umum',
                        'level_risiko' => $this->normalizeRiskLevel($kat?->level_reisko),
                        'hierarki_niosh' => "{$urutan}. {$namaHierarki}",
                        'urutan_niosh' => $urutan,
                        'kondisi_if' => $rule?->kondisi_if ?? '-',
                        'kondisi_and' => $rule?->kondisi_and,
                        'tindakan_then' => $ev->tindakan_then ?? $rule?->tindakan_then ?? '-',
                        'rekomendasi_mitigasi' => $ev->rekomendasi_mitigasi ?? $rule?->rekomendasi_mitigasi ?? '-',
                        'dasar_regulasi' => $ev->dasar_regulasi ?? $rule?->basis_temuan_tahap1 ?? '-',
                        'catatan_lapangan' => $fakta?->catatan_lapangan ?? $fakta?->catatan ?? null,
                        'foto_bukti' => $fakta?->foto_bukti ?? $fakta?->bukti_foto ?? null,
                        'status_tindak_lanjut' => in_array($ev->status_tindak_lanjut, ['belum', 'proses', 'selesai'], true)
                            ? $ev->status_tindak_lanjut
                            : 'belum',
                    ];
                })
                ->all();

            $rawStatus = $insp->status_risiko_akhir
                ?? $insp->status_akhir
                ?? $insp->relasiPenilaianResikoKeKategoriResiko?->level_reisko
                ?? $unit->status_resiko_akhir;

            $tanggalRaw = $insp->tanggal_penilaian
                ?? $insp->waktu_penilaian
                ?? $insp->created_at?->format('Y-m-d');

            return [
                'id' => $unit->id,
                'kode_unit' => $unit->kode_unit,
                'nama_unit' => $unit->nama_unit,
                'kategori_area' => $unit->kategori_area,
                'status_resiko_akhir' => $this->normalizeRiskLevel($rawStatus),
                'has_inspection' => true,
                'penilaian_id' => $insp->id,
                'kode_penilaian' => $insp->kode_penilaian ?? ('PNL-' . $insp->id),
                'tanggal_penilaian' => is_string($tanggalRaw) ? substr($tanggalRaw, 0, 10) : '-',
                'petugas_nama' => $insp->relasiPenilaianResikoKeUser?->nama_lengkap ?? 'Petugas K3RS',
                'total_aturan_dievaluasi' => (int) ($insp->total_aturan_dievaluasi ?? $evalList->count()),
                'total_aturan_aktif' => (int) ($insp->jumlah_aturan_menyala ?? $insp->total_aturan_aktif ?? $evalList->count()),
                'dimensi_dominan' => $dimensiDominan,
                'status_verifikasi' => ($insp->status_verifikasi === 'disetujui') ? 'disetujui' : 'menunggu',
                'verifikator_nama' => $insp->verifikator_id ? ($verifikatorNames->get($insp->verifikator_id) ?? 'Manajemen RS') : null,
                'catatan_verifikasi' => $insp->catatan_verifikasi ?? null,
                'profil_dimensi' => $profilDimensi,
                'detail_evaluasi' => $detailEvaluasi,
            ];
        })->values();

        return response()->json([
            'data' => [
                'user' => [
                    'id' => $user->id,
                    'id_pengguna' => $user->id_pengguna,
                    'id_unit' => $user->id_unit,
                    'nama_lengkap' => $user->nama_lengkap,
                    'role' => $role,
                    'total_semua_unit' => $totalSemuaUnit,
                ],
                'dimensi' => $dimensiList,
                'hierarki_niosh' => $hierarkiList,
                'units' => $dashboardUnits,
            ],
        ]);
    }

    /**
     * Perbarui progres tindak lanjut mitigasi NIOSH (belum -> proses -> selesai).
     */
    public function updateStatusMitigasi(Request $request, int $id)
    {
        $user = $request->user();

        $validated = $request->validate([
            'status_tindak_lanjut' => 'required|in:belum,proses,selesai',
        ]);

        $evaluasi = DetailEvaluasiAturanModel::with([
            'relasiDetailEvaluasiAturanKePenilaianResiko.relasiPenilaianResikoKeUnitKerja',
            'relasiDetailEvaluasiAturanKeAturanK3',
        ])->findOrFail($id);

        $penilaian = $evaluasi->relasiDetailEvaluasiAturanKePenilaianResiko;

        // Pastikan user berwenang pada unit tersebut
        if ($penilaian && method_exists($user, 'canInspectUnit') && !$user->canInspectUnit((int) $penilaian->id_unit)) {
            return response()->json([
                'message' => 'Anda tidak memiliki hak akses untuk mengubah status mitigasi unit ini.'
            ], 403);
        }

        $evaluasi->update([
            'status_tindak_lanjut' => $validated['status_tindak_lanjut'],
        ]);

        $kodeRule = $evaluasi->relasiDetailEvaluasiAturanKeAturanK3?->kode_rule ?? $evaluasi->id_aturan;
        $namaUnit = $penilaian?->relasiPenilaianResikoKeUnitKerja?->nama_unit ?? 'Unit Kerja';

        LogAktivitasModel::create([
            'id_pengguna' => $user->id,
            'aktivitas' => 'Update Progres Mitigasi NIOSH',
            'deskripsi' => "Mengubah status tindak lanjut aturan [{$kodeRule}] pada {$namaUnit} menjadi '{$validated['status_tindak_lanjut']}'.",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'message' => 'Status tindak lanjut mitigasi berhasil diperbarui.',
            'data' => [
                'id' => $evaluasi->id,
                'status_tindak_lanjut' => $evaluasi->status_tindak_lanjut,
            ],
        ]);
    }

    /**
     * Verifikasi & persetujuan laporan penilaian risiko oleh Manajemen RS ("2") atau Super Admin ("1").
     */
    /**
     * Verifikasi & persetujuan laporan penilaian risiko oleh Manajemen RS ("2") atau Super Admin ("1").
     */
    public function verifikasiLaporan(Request $request, int $id)
    {
        $user = $request->user();

        if (!in_array((string) $user->role, ['1', '2'], true)) {
            return response()->json([
                'message' => 'Hanya Manajemen RS atau Super Admin yang berwenang memverifikasi laporan.'
            ], 403);
        }

        $validated = $request->validate([
            'catatan_verifikasi' => 'nullable|string|max:1000',
        ]);

        $penilaian = PenilaianResikoModel::with('relasiPenilaianResikoKeUnitKerja')->findOrFail($id);
        $penilaianCols = Schema::getColumnListing('penilaian_resiko_models');

        if (!in_array('status_verifikasi', $penilaianCols, true)) {
            return response()->json([
                'message' => 'Kolom status_verifikasi belum tersedia di database. Jalankan php artisan migrate terlebih dahulu.'
            ], 422);
        }

        $catatan = trim((string) ($validated['catatan_verifikasi'] ?? ''))
            ?: 'Laporan dan rencana mitigasi NIOSH telah disetujui Manajemen RS.';

        $updatePayload = array_intersect_key([
            'status_verifikasi' => 'disetujui',
            'verifikator_id' => $user->id,
            'verified_at' => now(),
            'catatan_verifikasi' => $catatan,
        ], array_flip($penilaianCols));

        $penilaian->update($updatePayload);
        $penilaian->refresh();

        $namaUnit = $penilaian->relasiPenilaianResikoKeUnitKerja?->nama_unit ?? 'Unit Kerja';

        LogAktivitasModel::create([
            'id_pengguna' => $user->id,
            'aktivitas' => 'Verifikasi Laporan Risiko Unit',
            'deskripsi' => "Menyetujui laporan penilaian risiko [{$penilaian->kode_penilaian}] untuk unit {$namaUnit}.",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'message' => 'Laporan penilaian risiko unit resmi diverifikasi.',
            'data' => [
                'penilaian_id' => $penilaian->id,
                'status_verifikasi' => $penilaian->status_verifikasi,
                'verifikator_nama' => $user->nama_lengkap,
                'catatan_verifikasi' => $penilaian->catatan_verifikasi,
            ],
        ]);
    }
}
