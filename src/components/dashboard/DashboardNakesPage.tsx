import React, { useState, useEffect, useMemo } from "react";
import Swal from "sweetalert2";
import api from "../../services/api";
import { useNavigate } from "react-router"; // gunakan "react-router-dom" jika proyek Anda memakai v6
// ============================================================================
// INTERFACES (Selaras dengan Response JSON DashboardK3RSController)
// ============================================================================

export type RiskLevelKey = "Kritis" | "Tinggi" | "Sedang" | "Rendah";

export interface DimensiBahaya {
  id: number;
  nama_dimensi: string;
  deskripsi?: string | null;
}

export interface DetailMitigasiItem {
  id: number;
  kode_rule: string;
  dimensi: string;
  level_risiko: RiskLevelKey;
  hierarki_niosh: string;
  urutan_niosh: number;
  kondisi_if: string;
  kondisi_and?: string | null;
  tindakan_then: string;
  rekomendasi_mitigasi: string;
  dasar_regulasi: string;
  catatan_lapangan?: string | null;
  foto_bukti?: string | null;
  status_tindak_lanjut: "belum" | "proses" | "selesai";
}

export interface UnitDashboardItem {
  id: number;
  kode_unit: string;
  nama_unit: string;
  kategori_area: string;
  status_resiko_akhir: RiskLevelKey;
  has_inspection: boolean;
  penilaian_id: number | null;
  kode_penilaian: string;
  tanggal_penilaian: string;
  petugas_nama: string;
  total_aturan_dievaluasi: number;
  total_aturan_aktif: number;
  dimensi_dominan: string[];
  status_verifikasi: "menunggu" | "disetujui";
  verifikator_nama?: string | null;
  catatan_verifikasi?: string | null;
  profil_dimensi: Record<string, RiskLevelKey>;
  detail_evaluasi: DetailMitigasiItem[];
}

interface DashboardUser {
  id: number;
  id_pengguna: string;
  id_unit: number | null;
  nama_lengkap: string;
  role: string;
  jenis_profesi?: string;
  masa_kerja?: string;
  total_semua_unit: number;
}

// ============================================================================
// HELPER TEMA RISIKO & SKOR RADAR 5 DIMENSI
// ============================================================================

const DEFAULT_DIMENSI: DimensiBahaya[] = [
  { id: 1, nama_dimensi: "Biologis" },
  { id: 2, nama_dimensi: "Kimia" },
  { id: 3, nama_dimensi: "Fisik" },
  { id: 4, nama_dimensi: "Ergonomi" },
  { id: 5, nama_dimensi: "Psikososial" },
];

const getRiskScore = (level: RiskLevelKey): number => {
  switch (level) {
    case "Kritis":
      return 4;
    case "Tinggi":
      return 3;
    case "Sedang":
      return 2;
    default:
      return 1;
  }
};

const getRiskTheme = (level: RiskLevelKey) => {
  switch (level) {
    case "Kritis":
      return {
        label: "KRITIS",
        gradient: "from-red-600 via-red-600 to-rose-700",
        badge:
          "bg-red-100 text-red-800 border-red-300 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40",
        softCard:
          "bg-red-50/80 border-red-200 text-red-900 dark:bg-red-950/30 dark:border-red-800/60 dark:text-red-200",
        dot: "bg-red-600",
        sla: "≤ 24 Jam (Tindakan Segera)",
        guidance:
          "Terdapat bahaya berpotensi fatal/cedera berat. Segera lakukan pengamanan awal di ruangan dan koordinasikan dengan Komite K3RS.",
      };
    case "Tinggi":
      return {
        label: "TINGGI",
        gradient: "from-orange-500 via-orange-600 to-amber-600",
        badge:
          "bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/40",
        softCard:
          "bg-orange-50/80 border-orange-200 text-orange-900 dark:bg-orange-950/30 dark:border-orange-800/60 dark:text-orange-200",
        dot: "bg-orange-500",
        sla: "≤ 72 Jam (Mendesak)",
        guidance:
          "Diperlukan tindakan korektif prioritas di area kerja. Pastikan seluruh staf shift mematuhi instruksi pengendalian sementara.",
      };
    case "Sedang":
      return {
        label: "SEDANG",
        gradient: "from-amber-500 via-amber-500 to-yellow-600",
        badge:
          "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40",
        softCard:
          "bg-amber-50/80 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800/60 dark:text-amber-200",
        dot: "bg-amber-400",
        sla: "≤ 7 Hari (Terjadwal)",
        guidance:
          "Terdapat ketidaksesuaian standar K3 minor/menengah. Lakukan perbaikan administratif dan ergonomi sesuai jadwal unit.",
      };
    default:
      return {
        label: "AMAN / RENDAH",
        gradient: "from-emerald-600 via-teal-600 to-cyan-700",
        badge:
          "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40",
        softCard:
          "bg-emerald-50/80 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-800/60 dark:text-emerald-200",
        dot: "bg-emerald-500",
        sla: "Pemantauan Rutin",
        guidance:
          "Lingkungan kerja memenuhi standar keselamatan K3RS. Pertahankan kepatuhan SOP, penggunaan APD, dan kebersihan area kerja.",
      };
  }
};

// ============================================================================
// KOMPONEN SVG PENTAGON RADAR 5 DIMENSI BAHAYA
// ============================================================================

function FiveDimensionRadar({
  dimensiList,
  profilDimensi,
}: {
  dimensiList: DimensiBahaya[];
  profilDimensi: Record<string, RiskLevelKey>;
}): React.ReactElement {
  const dims = dimensiList.length === 5 ? dimensiList : DEFAULT_DIMENSI;
  const cx = 130;
  const cy = 125;
  const maxRadius = 78;

  const getPoint = (index: number, levelRatio: number) => {
    const angle = (Math.PI * 2 * index) / dims.length - Math.PI / 2;
    return {
      x: cx + maxRadius * levelRatio * Math.cos(angle),
      y: cy + maxRadius * levelRatio * Math.sin(angle),
    };
  };

  const gridLevels = [0.25, 0.5, 0.75, 1];

  const dataPoints = dims.map((dim, idx) => {
    const lvl = profilDimensi[dim.nama_dimensi] || "Rendah";
    const score = getRiskScore(lvl);
    return getPoint(idx, score / 4);
  });

  const polygonPoints = dataPoints
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 260 250" className="w-full max-w-[270px] h-auto">
        {/* Jaring Latar Pentagon (4 Tingkat: Rendah -> Kritis) */}
        {gridLevels.map((ratio) => {
          const pts = dims
            .map((_, idx) => {
              const p = getPoint(idx, ratio);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(" ");
          return (
            <polygon
              key={ratio}
              points={pts}
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              className="text-gray-200 dark:text-gray-700"
            />
          );
        })}

        {/* Garis Sumbu dari Pusat ke Tiap Sudut */}
        {dims.map((dim, idx) => {
          const edge = getPoint(idx, 1);
          const labelPos = getPoint(idx, 1.24);
          return (
            <g key={dim.id}>
              <line
                x1={cx}
                y1={cy}
                x2={edge.x}
                y2={edge.y}
                stroke="currentColor"
                strokeWidth="1"
                className="text-gray-200 dark:text-gray-700"
              />
              <text
                x={labelPos.x}
                y={labelPos.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-gray-700 dark:fill-gray-300 text-[10px] font-bold"
              >
                {dim.nama_dimensi}
              </text>
            </g>
          );
        })}

        {/* Area Poligon Profil Risiko Unit */}
        <polygon
          points={polygonPoints}
          fill="rgba(13, 148, 136, 0.22)"
          stroke="#0d9488"
          strokeWidth="2.2"
        />

        {/* Titik Sudut Berwarna Sesuai Level Dimensi */}
        {dims.map((dim, idx) => {
          const pt = dataPoints[idx];
          const lvl = profilDimensi[dim.nama_dimensi] || "Rendah";
          const fill =
            lvl === "Kritis"
              ? "#dc2626"
              : lvl === "Tinggi"
                ? "#f97316"
                : lvl === "Sedang"
                  ? "#f59e0b"
                  : "#10b981";
          return (
            <circle
              key={dim.id}
              cx={pt.x}
              cy={pt.y}
              r="4.5"
              fill={fill}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-center gap-3 text-[10px] font-semibold text-gray-500 mt-1">
        <span className="flex items-center gap-1">
          <i className="h-2 w-2 rounded-full bg-emerald-500 inline-block" />{" "}
          Rendah (1)
        </span>
        <span className="flex items-center gap-1">
          <i className="h-2 w-2 rounded-full bg-amber-400 inline-block" />{" "}
          Sedang (2)
        </span>
        <span className="flex items-center gap-1">
          <i className="h-2 w-2 rounded-full bg-orange-500 inline-block" />{" "}
          Tinggi (3)
        </span>
        <span className="flex items-center gap-1">
          <i className="h-2 w-2 rounded-full bg-red-600 inline-block" /> Kritis
          (4)
        </span>
      </div>
    </div>
  );
}

// ============================================================================
// KOMPONEN UTAMA DASHBOARD STAF / NAKES (UNIT SAFETY COCKPIT)
// ============================================================================

export default function DashboardNakesPage(): React.ReactElement {
  const [loading, setLoading] = useState<boolean>(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const [currentUser, setCurrentUser] = useState<DashboardUser | null>(null);
  const [dimensiList, setDimensiList] = useState<DimensiBahaya[]>([]);
  const [myUnit, setMyUnit] = useState<UnitDashboardItem | null>(null);

  const navigate = useNavigate();

  // Filter papan tugas mitigasi NIOSH
  const [taskFilter, setTaskFilter] = useState<
    "semua" | "belum" | "proses" | "selesai"
  >("semua");

  const fetchUnitDashboard = async (): Promise<void> => {
    setLoading(true);
    try {
      const response = await api.get("/dashboard-k3rs");
      const payload = response.data.data || response.data;

      setCurrentUser(payload.user || null);
      setDimensiList(payload.dimensi || DEFAULT_DIMENSI);

      const units: UnitDashboardItem[] = payload.units || [];
      const assigned =
        units.find(
          (u) => Number(u.id) === Number(payload.user?.id_unit)
        ) ||
        units[0] ||
        null;

      setMyUnit(assigned);
    } catch (error: any) {
      console.error(error);
      Swal.fire(
        "Gagal Memuat Dashboard",
        error?.response?.data?.message ||
          "Tidak dapat mengambil data keselamatan unit kerja Anda.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchUnitDashboard();
  }, []);

  // Hitung statistik progres mitigasi unit
  const taskStats = useMemo(() => {
    const items = myUnit?.detail_evaluasi || [];
    const total = items.length;
    const belum = items.filter((i) => i.status_tindak_lanjut === "belum").length;
    const proses = items.filter(
      (i) => i.status_tindak_lanjut === "proses"
    ).length;
    const selesai = items.filter(
      (i) => i.status_tindak_lanjut === "selesai"
    ).length;
    const percentDone = total === 0 ? 100 : Math.round((selesai / total) * 100);
    const allCompleted = total > 0 && selesai === total;

    return { total, belum, proses, selesai, percentDone, allCompleted };
  }, [myUnit]);

  const filteredTasks = useMemo(() => {
    const items = myUnit?.detail_evaluasi || [];
    if (taskFilter === "semua") return items;
    return items.filter((i) => i.status_tindak_lanjut === taskFilter);
  }, [myUnit, taskFilter]);

  // Update progres tindak lanjut mitigasi NIOSH ke Laravel API
  const handleUpdateTaskStatus = async (
    evalId: number,
    nextStatus: "belum" | "proses" | "selesai"
  ): Promise<void> => {
    if (!myUnit) return;
    setUpdatingId(evalId);
    try {
      await api.patch(`/dashboard-k3rs/mitigasi/${evalId}/status`, {
        status_tindak_lanjut: nextStatus,
      });

      setMyUnit((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          detail_evaluasi: prev.detail_evaluasi.map((item) =>
            item.id === evalId
              ? { ...item, status_tindak_lanjut: nextStatus }
              : item
          ),
        };
      });

      if (nextStatus === "selesai") {
        Swal.fire({
          toast: true,
          position: "top-end",
          icon: "success",
          title: "Tindakan mitigasi ditandai Selesai",
          showConfirmButton: false,
          timer: 1800,
        });
      }
    } catch (error: any) {
      console.error(error);
      Swal.fire(
        "Gagal",
        error?.response?.data?.message ||
          "Tidak dapat memperbarui status tindak lanjut.",
        "error"
      );
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-gray-500">
        <svg
          className="w-9 h-9 text-brand-500 animate-spin"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          ></circle>
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          ></path>
        </svg>
        <p className="text-sm font-semibold">
          Memuat kokpit keselamatan K3RS unit kerja Anda...
        </p>
      </div>
    );
  }

  if (!myUnit) {
    return (
      <div className="mt-8 rounded-2xl border border-gray-100 bg-white p-10 text-center shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          Unit Kerja Belum Terhubung
        </h2>
        <p className="text-xs sm:text-sm text-gray-500 mt-1.5 max-w-md mx-auto">
          Akun Anda belum ditugaskan ke unit ruangan tertentu. Hubungi Super
          Admin K3 untuk mengatur penugasan unit kerja Anda.
        </p>
      </div>
    );
  }

  const theme = getRiskTheme(myUnit.status_resiko_akhir);

  return (
    <div className="space-y-6 mt-6 pb-12">
      {/* =================================================================== */}
      {/* ZONA 1: HERO COCKPIT UNIT KERJA & IDENTITAS STAF / NAKES            */}
      {/* =================================================================== */}
      <div
        className={`rounded-3xl bg-gradient-to-br ${theme.gradient} p-6 sm:p-7 text-white shadow-lg relative overflow-hidden`}
      >
        {/* Dekorasi Geometris Halus */}
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-48 w-48 rounded-full bg-black/10 blur-2xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 backdrop-blur-xs px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
                <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                Kokpit Keselamatan Unit • {myUnit.kode_unit}
              </span>
              <span className="rounded-full bg-black/20 px-3 py-1 text-[11px] font-semibold">
                {myUnit.kategori_area}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              {myUnit.nama_unit}
            </h1>

            <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
              Halo, <strong>{currentUser?.nama_lengkap}</strong> (
              {currentUser?.id_pengguna}) — {theme.guidance}
            </p>
          </div>

          {/* Kartu Status Risiko & Tombol Aksi Utama */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
            <div className="rounded-2xl bg-black/20 backdrop-blur-xs border border-white/15 px-5 py-3.5 text-left lg:text-right">
              <span className="text-[10px] font-bold uppercase tracking-widest text-white/80 block">
                Status Risiko Unit Saat Ini
              </span>
              <span className="text-2xl font-black tracking-wide block mt-0.5">
                {theme.label}
              </span>
              <span className="text-[11px] text-white/85 block mt-0.5">
                Target SLA: <strong>{theme.sla}</strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void fetchUnitDashboard()}
                className="rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 px-3.5 py-2.5 text-xs font-bold text-white transition-all"
              >
                ↻ Refresh
              </button>
              <button
                type="button"
                onClick={() => navigate("/pemeriksaan-unit")}
                className="rounded-xl bg-white text-gray-900 hover:bg-gray-100 px-5 py-2.5 text-xs font-extrabold shadow-md transition-all active:scale-95"
              >
                {myUnit.has_inspection
                  ? "+ Inspeksi Ulang Unit"
                  : "+ Mulai Inspeksi Ruangan"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* BANNER RE-ASSESSMENT OTOMATIS JIKA SEMUA MITIGASI SUDAH SELESAI      */}
      {/* =================================================================== */}
      {taskStats.allCompleted && myUnit.status_resiko_akhir !== "Rendah" && (
        <div className="rounded-2xl border border-teal-300 bg-teal-50 p-4 dark:border-teal-700 dark:bg-teal-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white font-black text-sm">
              ✓
            </span>
            <div className="text-xs text-teal-950 dark:text-teal-200">
              <strong className="text-sm block">
                Seluruh Tindakan Mitigasi NIOSH (100%) Telah Selesai!
              </strong>
              Lakukan <strong>Inspeksi Ulang</strong> pada form penilaian risiko
              agar mesin inferensi memperbarui status unit dari{" "}
              <strong>{myUnit.status_resiko_akhir.toUpperCase()}</strong>{" "}
              menjadi <strong>AMAN / RENDAH</strong>.
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate("/pemeriksaan-unit")}
            className="shrink-0 rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors"
          >
            Jalankan Inspeksi Ulang →
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* ZONA 2: 4 KARTU RINGKASAN OPERASIONAL UNIT                          */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Bahaya Aktif di Ruangan */}
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Temuan Bahaya Aktif
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${theme.badge}`}
            >
              {theme.label}
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-gray-900 dark:text-white">
              {myUnit.total_aturan_aktif}
            </span>
            <span className="text-xs text-gray-500">
              dari {myUnit.total_aturan_dievaluasi} kondisi diperiksa
            </span>
          </div>
          <p className="text-[11px] text-gray-400 mt-2">
            {myUnit.has_inspection
              ? `Inspeksi terakhir: ${myUnit.tanggal_penilaian}`
              : "Belum ada catatan inspeksi"}
          </p>
        </div>

        {/* KPI 2: Progres Perbaikan NIOSH */}
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Progres Mitigasi NIOSH
            </span>
            <span className="text-xs font-extrabold text-teal-600 dark:text-teal-400">
              {taskStats.percentDone}%
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-gray-900 dark:text-white">
              {taskStats.selesai}/{taskStats.total}
            </span>
            <span className="text-xs text-gray-500">tindakan selesai</span>
          </div>
          <div className="mt-3 h-2 w-full rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-teal-600 transition-all duration-500"
              style={{ width: `${taskStats.percentDone}%` }}
            />
          </div>
        </div>

        {/* KPI 3: Status Validasi Manajemen RS */}
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Validasi Manajemen RS
            </span>
            {myUnit.status_verifikasi === "disetujui" ? (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                ✓ Disetujui
              </span>
            ) : (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                • Menunggu
              </span>
            )}
          </div>
          <p className="text-sm font-bold text-gray-900 dark:text-white mt-3 line-clamp-1">
            {!myUnit.has_inspection
              ? "Belum Ada Laporan"
              : myUnit.status_verifikasi === "disetujui"
                ? myUnit.verifikator_nama || "Manajemen RS"
                : "Menunggu Review Pimpinan"}
          </p>
          <p className="text-[11px] text-gray-400 mt-1.5 line-clamp-1">
            {myUnit.kode_penilaian}
          </p>
        </div>

        {/* KPI 4: Dimensi Bahaya Dominan */}
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <span className="text-xs font-bold uppercase tracking-wider text-gray-500 block">
            Fokus Dimensi Bahaya
          </span>
          <div className="mt-3 flex flex-wrap gap-1.5 min-h-[36px] items-center">
            {myUnit.dimensi_dominan.length === 0 ? (
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                ✓ Semua 5 Dimensi Aman
              </span>
            ) : (
              myUnit.dimensi_dominan.map((dim) => (
                <span
                  key={dim}
                  className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700 border border-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:border-brand-500/30"
                >
                  {dim}
                </span>
              ))
            )}
          </div>
          <p className="text-[11px] text-gray-400 mt-2">
            Berdasarkan aturan menyala di ruangan
          </p>
        </div>
      </div>

      {/* =================================================================== */}
      {/* ZONA 3: RADAR 5 DIMENSI & PAPAN TUGAS MITIGASI NIOSH INTERAKTIF     */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* KIRI (5 Kolom): Radar 5 Dimensi + Arahan Manajemen RS */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <h2 className="text-base font-bold text-gray-900 dark:text-white">
              Peta Radar 5 Dimensi Bahaya Unit
            </h2>
            <p className="text-xs text-gray-500 mt-0.5 mb-4">
              Visualisasi tingkat kerawanan per dimensi di {myUnit.nama_unit}
            </p>

            <FiveDimensionRadar
              dimensiList={dimensiList}
              profilDimensi={myUnit.profil_dimensi}
            />

            {/* Grid 5 Kartu Mini Dimensi */}
            <div className="mt-5 grid grid-cols-1 gap-2">
              {(dimensiList.length > 0 ? dimensiList : DEFAULT_DIMENSI).map(
                (dim) => {
                  const lvl = myUnit.profil_dimensi[dim.nama_dimensi] || "Rendah";
                  const dTheme = getRiskTheme(lvl);
                  const countInDim = myUnit.detail_evaluasi.filter(
                    (e) => e.dimensi === dim.nama_dimensi
                  ).length;

                  return (
                    <div
                      key={dim.id}
                      className="flex items-center justify-between rounded-xl border border-gray-100 dark:border-gray-800 px-3.5 py-2.5 bg-gray-50/60 dark:bg-gray-800/40"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${dTheme.dot}`}
                        />
                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200">
                          {dim.nama_dimensi}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-gray-400">
                          {countInDim} temuan
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase border ${dTheme.badge}`}
                        >
                          {lvl}
                        </span>
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </div>

          {/* Kartu Arahan Manajemen RS & Panduan NIOSH */}
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900 space-y-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">
              Catatan &amp; Arahan Pimpinan RS
            </h3>
            {myUnit.catatan_verifikasi ? (
              <div className="rounded-xl bg-teal-50/80 border border-teal-200 p-3.5 text-xs text-teal-950 dark:bg-teal-950/30 dark:border-teal-800 dark:text-teal-200">
                <p className="font-semibold">"{myUnit.catatan_verifikasi}"</p>
                <p className="text-[11px] opacity-80 mt-1.5">
                  — {myUnit.verifikator_nama || "Manajemen RS"}
                </p>
              </div>
            ) : (
              <p className="text-xs text-gray-500">
                Belum ada catatan khusus dari Manajemen RS. Jalankan instruksi
                tindakan segera (THEN) pada daftar tugas di samping sesuai
                prioritas hierarki NIOSH.
              </p>
            )}
          </div>
        </div>

        {/* KANAN (7 Kolom): Papan Tugas Tindakan Segera & Mitigasi NIOSH */}
        <div className="lg:col-span-7 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-gray-800">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                Daftar Tindakan K3 &amp; Mitigasi NIOSH Ruangan
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Perbarui status pelaksanaan perbaikan di ruangan Anda secara
                langsung
              </p>
            </div>

            {/* Filter Tab Status Tugas */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: "semua", label: `Semua (${taskStats.total})` },
                { key: "belum", label: `Belum (${taskStats.belum})` },
                { key: "proses", label: `Proses (${taskStats.proses})` },
                { key: "selesai", label: `Selesai (${taskStats.selesai})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() =>
                    setTaskFilter(
                      tab.key as "semua" | "belum" | "proses" | "selesai"
                    )
                  }
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                    taskFilter === tab.key
                      ? "bg-brand-600 text-white shadow-xs"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Konten Papan Tugas */}
          {!myUnit.has_inspection ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm font-bold text-gray-800 dark:text-gray-200">
                Belum Ada Data Pemeriksaan untuk {myUnit.nama_unit}
              </p>
              <p className="text-xs text-gray-500 max-w-md mx-auto">
                Mulai pemeriksaan kondisi lapangan pertama Anda untuk mendeteksi
                potensi bahaya dan mendapatkan panduan mitigasi NIOSH.
              </p>
              <button
                type="button"
                onClick={() => navigate("/pemeriksaan-unit")}
                className="rounded-full bg-brand-600 hover:bg-brand-700 px-5 py-2 text-xs font-bold text-white shadow-sm"
              >
                + Isi Checklist Pemeriksaan Unit
              </button>
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center dark:border-emerald-800 dark:bg-emerald-950/30">
              <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                {taskStats.total === 0
                  ? "Tidak Ada Bahaya Terdeteksi — Ruangan Aman!"
                  : "Tidak ada item mitigasi pada kategori filter ini."}
              </p>
              <p className="text-xs text-emerald-700/80 dark:text-emerald-400 mt-1">
                Tetap patuhi SOP K3RS, gunakan APD sesuai indikasi tindakan,
                dan laporkan segera jika ditemukan kondisi tidak aman.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredTasks.map((task) => {
                const rTheme = getRiskTheme(task.level_risiko);
                const isDone = task.status_tindak_lanjut === "selesai";
                const isUpdating = updatingId === task.id;

                return (
                  <div
                    key={task.id}
                    className={`rounded-2xl border p-4 sm:p-5 transition-all ${
                      isDone
                        ? "border-emerald-200/80 bg-emerald-50/30 dark:border-emerald-900/50 dark:bg-emerald-950/10"
                        : "border-gray-200 bg-gray-50/40 dark:border-gray-800 dark:bg-gray-800/30"
                    }`}
                  >
                    {/* Header Kartu Tugas */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-gray-900 dark:text-white">
                          {task.kode_rule}
                        </span>
                        <span className="rounded-lg bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-700 border border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30">
                          {task.hierarki_niosh}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase border ${rTheme.badge}`}
                        >
                          {task.level_risiko}
                        </span>
                        <span className="text-[11px] font-semibold text-gray-400">
                          • {task.dimensi}
                        </span>
                      </div>

                      {/* Tombol Aksi Cepat Status Tindak Lanjut */}
                      <div className="flex items-center gap-1.5">
                        {(["belum", "proses", "selesai"] as const).map(
                          (st) => {
                            const active = task.status_tindak_lanjut === st;
                            const labelMap = {
                              belum: "Belum",
                              proses: "Proses",
                              selesai: "✓ Selesai",
                            };
                            const styleMap = {
                              belum: active
                                ? "bg-red-600 text-white border-red-600"
                                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700",
                              proses: active
                                ? "bg-amber-500 text-white border-amber-500"
                                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700",
                              selesai: active
                                ? "bg-emerald-600 text-white border-emerald-600"
                                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700",
                            };

                            return (
                              <button
                                key={st}
                                type="button"
                                disabled={isUpdating}
                                onClick={() =>
                                  void handleUpdateTaskStatus(task.id, st)
                                }
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-all disabled:opacity-50 ${styleMap[st]}`}
                              >
                                {labelMap[st]}
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>

                    {/* Deskripsi Kondisi Terdeteksi */}
                    <p className="text-xs font-semibold text-gray-800 dark:text-gray-200 mt-3">
                      Temuan: {task.kondisi_if}
                      {task.kondisi_and ? ` AND ${task.kondisi_and}` : ""}
                    </p>

                    {/* Kotak Instruksi Tindakan Segera vs Mitigasi */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 text-xs">
                      <div className="rounded-xl bg-white dark:bg-gray-900 p-3 border border-red-100 dark:border-red-900/40">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-red-600 dark:text-red-400 block">
                          Tindakan Segera (THEN)
                        </span>
                        <p className="text-gray-800 dark:text-gray-200 font-medium mt-1 leading-relaxed">
                          {task.tindakan_then}
                        </p>
                      </div>

                      <div className="rounded-xl bg-white dark:bg-gray-900 p-3 border border-teal-100 dark:border-teal-900/40">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400 block">
                          Mitigasi Lanjutan NIOSH
                        </span>
                        <p className="text-gray-700 dark:text-gray-300 mt-1 leading-relaxed">
                          {task.rekomendasi_mitigasi}
                        </p>
                      </div>
                    </div>

                    {/* Footer Item: Regulasi, Catatan Lapangan & Foto Bukti */}
                    <div className="mt-3 pt-2.5 border-t border-gray-200/70 dark:border-gray-700/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
                      <span>
                        <strong>Dasar:</strong> {task.dasar_regulasi}
                        {task.catatan_lapangan
                          ? ` • Catatan: "${task.catatan_lapangan}"`
                          : ""}
                      </span>
                      {task.foto_bukti && (
                        <a
                          href={`http://localhost:8000/storage/${task.foto_bukti}`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-bold text-brand-600 hover:underline"
                        >
                          Lihat Foto Bukti ↗
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}