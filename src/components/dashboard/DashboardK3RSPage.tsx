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

export interface HierarkiNiosh {
  id: number;
  urutan_efektivitas: number;
  nama_hierarki: string;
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
  total_semua_unit: number;
}

// ============================================================================
// KONSTANTA PALET DIMENSI & HELPER STYLING
// ============================================================================

const DIMENSION_COLORS = [
  "#ef4444", // Biologis
  "#f97316", // Kimia
  "#3b82f6", // Fisik
  "#8b5cf6", // Ergonomi
  "#14b8a6", // Psikososial
];

const getRoleLabel = (role?: string): string => {
  switch (String(role)) {
    case "1":
      return "Super Admin K3";
    case "2":
      return "Manajemen RS";
    case "3":
      return "Komite K3 RS";
    case "4":
      return "Nakes / Staf Unit";
    default:
      return "Pengguna SIPROTEK";
  }
};

const getRiskStyle = (level: RiskLevelKey) => {
  switch (level) {
    case "Kritis":
      return {
        badge:
          "bg-red-100 text-red-800 border-red-300 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40",
        topBorder: "border-t-4 border-t-red-600",
        dot: "bg-red-600",
        cardBg:
          "bg-red-50/70 border-red-200 text-red-900 dark:bg-red-950/30 dark:border-red-800/70 dark:text-red-200",
        sla: "≤ 24 Jam (Segera)",
      };
    case "Tinggi":
      return {
        badge:
          "bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/40",
        topBorder: "border-t-4 border-t-orange-500",
        dot: "bg-orange-500",
        cardBg:
          "bg-orange-50/70 border-orange-200 text-orange-900 dark:bg-orange-950/30 dark:border-orange-800/70 dark:text-orange-200",
        sla: "≤ 72 Jam (Mendesak)",
      };
    case "Sedang":
      return {
        badge:
          "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40",
        topBorder: "border-t-4 border-t-amber-400",
        dot: "bg-amber-400",
        cardBg:
          "bg-amber-50/70 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800/70 dark:text-amber-200",
        sla: "≤ 7 Hari (Terjadwal)",
      };
    default:
      return {
        badge:
          "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40",
        topBorder: "border-t-4 border-t-emerald-500",
        dot: "bg-emerald-500",
        cardBg:
          "bg-emerald-50/70 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-800/70 dark:text-emerald-200",
        sla: "Rutin (Aman)",
      };
  }
};

// ============================================================================
// KOMPONEN UTAMA DASHBOARD EXECUTIVE COMMAND CENTER
// ============================================================================

export default function DashboardK3RSPage(): React.ReactElement {

  const navigate = useNavigate();
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [currentUser, setCurrentUser] = useState<DashboardUser | null>(null);
  const [dimensiList, setDimensiList] = useState<DimensiBahaya[]>([]);
  const [hierarkiList, setHierarkiList] = useState<HierarkiNiosh[]>([]);
  const [unitsData, setUnitsData] = useState<UnitDashboardItem[]>([]);

  // State Filter & Kontrol Interaktif
  const [selectedRiskFilter, setSelectedRiskFilter] = useState<string>("Semua");
  const [selectedAreaFilter, setSelectedAreaFilter] =
    useState<string>("Semua Area");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [chartMode, setChartMode] = useState<"count" | "severity">("count");

  // State Slide-Over Drawer Detail Unit
  const [drawerUnitId, setDrawerUnitId] = useState<number | null>(null);
  const [verifNoteInput, setVerifNoteInput] = useState<string>("");

  const fetchDashboardData = async (): Promise<void> => {
    setLoading(true);
    try {
      const response = await api.get("/dashboard-k3rs");
      const payload = response.data.data || response.data;

      setCurrentUser(payload.user || null);
      setDimensiList(payload.dimensi || []);
      setHierarkiList(payload.hierarki_niosh || []);
      setUnitsData(payload.units || []);
    } catch (error: any) {
      console.error(error);
      Swal.fire(
        "Gagal Memuat Dashboard",
        error?.response?.data?.message ||
          "Terjadi kendala saat mengambil data monitoring risiko K3RS.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchDashboardData();
  }, []);

  const activeDrawerUnit = useMemo(
    () => unitsData.find((u) => u.id === drawerUnitId) || null,
    [unitsData, drawerUnitId],
  );

  // 1. Statistik Hero KPI Cards
  const kpiStats = useMemo(() => {
    const total = unitsData.length;
    const kritis = unitsData.filter((u) => u.status_resiko_akhir === "Kritis");
    const tinggi = unitsData.filter((u) => u.status_resiko_akhir === "Tinggi");
    const sedang = unitsData.filter((u) => u.status_resiko_akhir === "Sedang");
    const rendah = unitsData.filter((u) => u.status_resiko_akhir === "Rendah");
    const menungguVerif = unitsData.filter(
      (u) => u.has_inspection && u.status_verifikasi === "menunggu",
    );
    const belumInspeksi = unitsData.filter((u) => !u.has_inspection);

    return {
      total,
      kritis,
      tinggi,
      sedang,
      rendah,
      menungguVerif,
      belumInspeksi,
      pctKritis: total ? ((kritis.length / total) * 100).toFixed(1) : "0",
      pctTinggi: total ? ((tinggi.length / total) * 100).toFixed(1) : "0",
      pctSedang: total ? ((sedang.length / total) * 100).toFixed(1) : "0",
      pctRendah: total ? ((rendah.length / total) * 100).toFixed(1) : "0",
    };
  }, [unitsData]);

  // 2. Agregasi Analitik per 5 Dimensi Bahaya
  const dimensiAnalytics = useMemo(() => {
    const allFired = unitsData.flatMap((u) => u.detail_evaluasi);
    const sourceDimensi =
      dimensiList.length > 0
        ? dimensiList
        : [
            { id: 1, nama_dimensi: "Biologis" },
            { id: 2, nama_dimensi: "Kimia" },
            { id: 3, nama_dimensi: "Fisik" },
            { id: 4, nama_dimensi: "Ergonomi" },
            { id: 5, nama_dimensi: "Psikososial" },
          ];

    const maxRules = Math.max(
      1,
      ...sourceDimensi.map(
        (d) => allFired.filter((r) => r.dimensi === d.nama_dimensi).length,
      ),
    );

    return sourceDimensi.map((dim, idx) => {
      const rules = allFired.filter((r) => r.dimensi === dim.nama_dimensi);
      const kritisCount = rules.filter(
        (r) => r.level_risiko === "Kritis",
      ).length;
      const tinggiCount = rules.filter(
        (r) => r.level_risiko === "Tinggi",
      ).length;
      const sedangCount = rules.filter(
        (r) => r.level_risiko === "Sedang",
      ).length;
      const unitsAffected = unitsData.filter((u) =>
        u.detail_evaluasi.some((r) => r.dimensi === dim.nama_dimensi),
      ).length;

      return {
        id: dim.id,
        nama_dimensi: dim.nama_dimensi,
        warna: DIMENSION_COLORS[idx % DIMENSION_COLORS.length],
        totalTemuan: rules.length,
        kritisCount,
        tinggiCount,
        sedangCount,
        unitsAffected,
        barPercent:
          rules.length === 0 ? 0 : Math.round((rules.length / maxRules) * 100),
      };
    });
  }, [unitsData, dimensiList]);

  // 3. Agregasi Efektivitas Pengendalian NIOSH
  const nioshAnalytics = useMemo(() => {
    const allFired = unitsData.flatMap((u) => u.detail_evaluasi);
    const total = Math.max(1, allFired.length);

    const levels =
      hierarkiList.length > 0
        ? hierarkiList.map((h) => ({
            order: h.urutan_efektivitas,
            label: `${h.urutan_efektivitas}. ${h.nama_hierarki}`,
          }))
        : [
            { order: 1, label: "1. Eliminasi" },
            { order: 2, label: "2. Substitusi" },
            { order: 3, label: "3. Rekayasa Teknik" },
            { order: 4, label: "4. Pengendalian Administratif" },
            { order: 5, label: "5. Alat Pelindung Diri (APD)" },
          ];

    return levels.map((lvl) => {
      const count = allFired.filter((r) => r.urutan_niosh === lvl.order).length;
      return {
        ...lvl,
        count,
        percent: allFired.length === 0 ? 0 : Math.round((count / total) * 100),
      };
    });
  }, [unitsData, hierarkiList]);

  // 4. Filter Daftar Unit Kerja (Zona 4 & Zona 5)
  const areaOptions = useMemo(() => {
    const areas = Array.from(new Set(unitsData.map((u) => u.kategori_area)));
    return ["Semua Area", ...areas];
  }, [unitsData]);

  const filteredUnits = useMemo(() => {
    return unitsData.filter((u) => {
      const matchSearch =
        u.nama_unit.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.kode_unit.toLowerCase().includes(searchQuery.toLowerCase());

      const matchArea =
        selectedAreaFilter === "Semua Area" ||
        u.kategori_area === selectedAreaFilter;

      let matchRisk = true;
      if (selectedRiskFilter === "Menunggu Verifikasi") {
        matchRisk = u.has_inspection && u.status_verifikasi === "menunggu";
      } else if (selectedRiskFilter === "Belum Diinspeksi") {
        matchRisk = !u.has_inspection;
      } else if (selectedRiskFilter === "Prioritas") {
        matchRisk =
          u.status_resiko_akhir === "Kritis" ||
          u.status_resiko_akhir === "Tinggi";
      } else if (selectedRiskFilter !== "Semua") {
        matchRisk = u.status_resiko_akhir === selectedRiskFilter;
      }

      return matchSearch && matchArea && matchRisk;
    });
  }, [unitsData, searchQuery, selectedAreaFilter, selectedRiskFilter]);

  // 5. API Call: Ubah Status Tindak Lanjut NIOSH
  const handleChangeMitigasiStatus = async (
    unitId: number,
    evalId: number,
    nextStatus: "belum" | "proses" | "selesai",
  ): Promise<void> => {
    try {
      await api.patch(`/dashboard-k3rs/mitigasi/${evalId}/status`, {
        status_tindak_lanjut: nextStatus,
      });

      setUnitsData((prev) =>
        prev.map((unit) => {
          if (unit.id !== unitId) return unit;
          return {
            ...unit,
            detail_evaluasi: unit.detail_evaluasi.map((item) =>
              item.id === evalId
                ? { ...item, status_tindak_lanjut: nextStatus }
                : item,
            ),
          };
        }),
      );
    } catch (error: any) {
      console.error(error);
      Swal.fire(
        "Gagal",
        error?.response?.data?.message ||
          "Gagal memperbarui status tindak lanjut mitigasi.",
        "error",
      );
    }
  };

  // 6. API Call: Verifikasi Laporan Unit oleh Manajemen RS ("2") atau Super Admin ("1")
  const handleApproveUnitReport = async (
    unit: UnitDashboardItem,
  ): Promise<void> => {
    if (!unit.penilaian_id) return;

    setSubmitting(true);
    try {
      const response = await api.patch(
        `/dashboard-k3rs/penilaian/${unit.penilaian_id}/verifikasi`,
        {
          catatan_verifikasi: verifNoteInput,
        },
      );

      const resData = response.data.data;

      setUnitsData((prev) =>
        prev.map((u) =>
          u.id === unit.id
            ? {
                ...u,
                status_verifikasi: "disetujui",
                verifikator_nama:
                  resData?.verifikator_nama ||
                  currentUser?.nama_lengkap ||
                  "Manajemen RS",
                catatan_verifikasi:
                  resData?.catatan_verifikasi || verifNoteInput,
              }
            : u,
        ),
      );
      setVerifNoteInput("");

      // Sinkronkan ulang data dari database
      await fetchDashboardData();

      Swal.fire({
        icon: "success",
        title: "Laporan Diverifikasi!",
        text: `Penilaian risiko ${unit.nama_unit} resmi disetujui.`,
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (error: any) {
      console.error(error);
      Swal.fire(
        "Gagal",
        error?.response?.data?.message ||
          "Gagal memverifikasi laporan penilaian risiko.",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  };

  // 7. Export Rekap CSV
  const handleExportCsv = (): void => {
    const headers = [
      "Kode Unit",
      "Nama Unit",
      "Kategori Area",
      "Level Risiko",
      "Aturan Aktif",
      "Tanggal Inspeksi",
      "Petugas",
      "Status Verifikasi",
    ];
    const rows = filteredUnits.map((u) => [
      u.kode_unit,
      `"${u.nama_unit}"`,
      `"${u.kategori_area}"`,
      u.status_resiko_akhir,
      u.total_aturan_aktif,
      u.tanggal_penilaian,
      `"${u.petugas_nama}"`,
      u.has_inspection ? u.status_verifikasi : "belum_inspeksi",
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute(
      "download",
      `Rekap_Risiko_K3RS_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
          Memuat data monitoring risiko K3RS seluruh unit...
        </p>
      </div>
    );
  }

  const roleCode = String(currentUser?.role || "");
  const canVerifyReport = roleCode === "1" || roleCode === "2";

  // Hitung Keliling Donut Chart SVG
  const donutRadius = 54;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const totalUnitsCount = Math.max(1, kpiStats.total);
  const segKritis =
    (kpiStats.kritis.length / totalUnitsCount) * donutCircumference;
  const segTinggi =
    (kpiStats.tinggi.length / totalUnitsCount) * donutCircumference;
  const segSedang =
    (kpiStats.sedang.length / totalUnitsCount) * donutCircumference;
  const segRendah =
    (kpiStats.rendah.length / totalUnitsCount) * donutCircumference;

  const inspectedList = filteredUnits.filter((u) => u.has_inspection);

  return (
    <div className="space-y-6 mt-6 pb-12">
      {/* =================================================================== */}
      {/* ZONA 1: EXECUTIVE HEADER & CONTROL BAR                              */}
      {/* =================================================================== */}
      <div className="rounded-2xl border border-gray-100 bg-white p-5 sm:p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700 border border-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:border-brand-500/30">
                <span className="h-2 w-2 rounded-full bg-brand-600 animate-pulse" />
                {getRoleLabel(currentUser?.role)}
              </span>
              <span className="text-xs text-gray-500 font-medium">
                • Cakupan Pantau: <strong>{unitsData.length}</strong> dari{" "}
                {currentUser?.total_semua_unit ?? unitsData.length} Unit Kerja
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-white mt-2">
              Dashboard Monitoring Risiko K3RS Seluruh Unit
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              Pemetaan tingkat risiko unit kerja, profil 5 dimensi bahaya, dan
              progres mitigasi berjenjang NIOSH secara real-time.
            </p>
          </div>

          {/* Kontrol Filter Area, Refresh, Export & Navigasi Inspeksi */}
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter Area RS"
              value={selectedAreaFilter}
              onChange={(e) => setSelectedAreaFilter(e.target.value)}
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
            >
              {areaOptions.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void fetchDashboardData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
            >
              <span>↻ Muat Ulang</span>
            </button>

            {/* <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 transition-colors dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              <span>↓ Export CSV</span>
            </button> */}

            {roleCode !== "2" && (
              <button
                type="button"
                onClick={() => navigate("/pemeriksaan-unit")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-700 transition-all"
              >
                <span>+ Mulai Inspeksi Unit</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* EARLY WARNING TICKER BANNER                                         */}
      {/* =================================================================== */}
      {(kpiStats.kritis.length > 0 || kpiStats.tinggi.length > 0) && (
        <div className="rounded-2xl bg-gradient-to-r from-red-600 via-red-600 to-orange-600 p-4 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <span className="relative flex h-3 w-3 shrink-0 mt-1 sm:mt-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
            </span>
            <p className="text-xs sm:text-sm leading-relaxed">
              <strong className="font-extrabold uppercase tracking-wide">
                Peringatan Dini K3RS:
              </strong>{" "}
              Terdeteksi <strong>{kpiStats.kritis.length} Unit KRITIS</strong>
              {kpiStats.kritis.length > 0
                ? ` (${kpiStats.kritis.map((u) => u.nama_unit).join(", ")})`
                : ""}{" "}
              dan <strong>{kpiStats.tinggi.length} Unit TINGGI</strong> yang
              memerlukan tindakan pengendalian segera (≤ 24–72 jam).
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              setSelectedRiskFilter(
                selectedRiskFilter === "Prioritas" ? "Semua" : "Prioritas",
              )
            }
            className="shrink-0 rounded-full bg-white/20 hover:bg-white/30 px-4 py-1.5 text-xs font-bold text-white backdrop-blur-sm transition-colors"
          >
            {selectedRiskFilter === "Prioritas"
              ? "Tampilkan Semua Unit"
              : "Filter Unit Prioritas →"}
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* ZONA 2: 5 HERO KPI CARDS                                            */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Total Unit */}
        <button
          type="button"
          onClick={() => setSelectedRiskFilter("Semua")}
          className={`text-left rounded-2xl border p-5 transition-all bg-white dark:bg-gray-900 shadow-sm hover:shadow-md ${
            selectedRiskFilter === "Semua"
              ? "border-brand-500 ring-2 ring-brand-500/20"
              : "border-gray-100 dark:border-gray-800"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Total Unit Kerja
            </span>
            <span className="rounded-lg bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
              {kpiStats.total - kpiStats.belumInspeksi.length} Terinspeksi
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-gray-900 dark:text-white">
              {kpiStats.total}
            </span>
            <span className="text-xs font-medium text-gray-500">Unit RS</span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-brand-100 dark:bg-gray-800 overflow-hidden">
            <div className="h-full w-full rounded-full bg-brand-600" />
          </div>
        </button>

        {/* Card 2: Kritis */}
        <button
          type="button"
          onClick={() => setSelectedRiskFilter("Kritis")}
          className={`text-left rounded-2xl border p-5 transition-all bg-white dark:bg-gray-900 shadow-sm hover:shadow-md ${
            selectedRiskFilter === "Kritis"
              ? "border-red-500 ring-2 ring-red-500/20"
              : "border-gray-100 dark:border-gray-800"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
              Risiko Kritis
            </span>
            <span className="flex h-2.5 w-2.5 relative">
              {kpiStats.kritis.length > 0 && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
              )}
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600"></span>
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-gray-900 dark:text-white">
              {kpiStats.kritis.length}
            </span>
            <span className="text-xs font-semibold text-red-600 dark:text-red-400">
              ({kpiStats.pctKritis}%)
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-red-100 dark:bg-gray-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-red-600 transition-all duration-500"
              style={{ width: `${kpiStats.pctKritis}%` }}
            />
          </div>
        </button>

        {/* Card 3: Tinggi */}
        <button
          type="button"
          onClick={() => setSelectedRiskFilter("Tinggi")}
          className={`text-left rounded-2xl border p-5 transition-all bg-white dark:bg-gray-900 shadow-sm hover:shadow-md ${
            selectedRiskFilter === "Tinggi"
              ? "border-orange-500 ring-2 ring-orange-500/20"
              : "border-gray-100 dark:border-gray-800"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              Risiko Tinggi
            </span>
            <span className="text-[11px] font-bold text-orange-600 dark:text-orange-400">
              ≤ 72 Jam
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-gray-900 dark:text-white">
              {kpiStats.tinggi.length}
            </span>
            <span className="text-xs font-semibold text-orange-600 dark:text-orange-400">
              ({kpiStats.pctTinggi}%)
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-orange-100 dark:bg-gray-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-orange-500 transition-all duration-500"
              style={{ width: `${kpiStats.pctTinggi}%` }}
            />
          </div>
        </button>

        {/* Card 4: Sedang */}
        <button
          type="button"
          onClick={() => setSelectedRiskFilter("Sedang")}
          className={`text-left rounded-2xl border p-5 transition-all bg-white dark:bg-gray-900 shadow-sm hover:shadow-md ${
            selectedRiskFilter === "Sedang"
              ? "border-amber-500 ring-2 ring-amber-500/20"
              : "border-gray-100 dark:border-gray-800"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Risiko Sedang
            </span>
            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
              ≤ 7 Hari
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-gray-900 dark:text-white">
              {kpiStats.sedang.length}
            </span>
            <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
              ({kpiStats.pctSedang}%)
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-amber-100 dark:bg-gray-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-amber-400 transition-all duration-500"
              style={{ width: `${kpiStats.pctSedang}%` }}
            />
          </div>
        </button>

        {/* Card 5: Rendah / Aman */}
        <button
          type="button"
          onClick={() => setSelectedRiskFilter("Rendah")}
          className={`text-left rounded-2xl border p-5 transition-all bg-white dark:bg-gray-900 shadow-sm hover:shadow-md ${
            selectedRiskFilter === "Rendah"
              ? "border-emerald-500 ring-2 ring-emerald-500/20"
              : "border-gray-100 dark:border-gray-800"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Aman / Rendah
            </span>
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              Standar K3
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-gray-900 dark:text-white">
              {kpiStats.rendah.length}
            </span>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              ({kpiStats.pctRendah}%)
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-emerald-100 dark:bg-gray-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${kpiStats.pctRendah}%` }}
            />
          </div>
        </button>
      </div>

      {/* =================================================================== */}
      {/* ZONA 3: ANALITIK VISUAL INTERAKTIF (5 DIMENSI & DONUT + NIOSH)      */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* KIRI (7 Kolom): Grafik Profil Bahaya per 5 Dimensi */}
        <div className="lg:col-span-7 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-gray-800">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-white">
                  Profil Temuan Bahaya per 5 Dimensi K3RS
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Akumulasi aturan menyala (Fired Rules) lintas unit kerja
                </p>
              </div>

              <div className="inline-flex rounded-xl bg-gray-100 p-1 dark:bg-gray-800 self-start">
                <button
                  type="button"
                  onClick={() => setChartMode("count")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    chartMode === "count"
                      ? "bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white"
                      : "text-gray-500 hover:text-gray-700 dark:text-gray-400"
                  }`}
                >
                  Total Temuan
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode("severity")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    chartMode === "severity"
                      ? "bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white"
                      : "text-gray-500 hover:text-gray-700 dark:text-gray-400"
                  }`}
                >
                  Sebaran Level
                </button>
              </div>
            </div>

            {/* Horizontal Bars */}
            <div className="mt-5 space-y-4">
              {dimensiAnalytics.map((dim) => {
                const total = Math.max(1, dim.totalTemuan);
                const wKritis = (dim.kritisCount / total) * dim.barPercent;
                const wTinggi = (dim.tinggiCount / total) * dim.barPercent;
                const wSedang = (dim.sedangCount / total) * dim.barPercent;

                return (
                  <div key={dim.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: dim.warna }}
                        />
                        <span className="font-bold text-gray-800 dark:text-gray-200">
                          {dim.nama_dimensi}
                        </span>
                        <span className="text-[11px] text-gray-400">
                          ({dim.unitsAffected} unit terdampak)
                        </span>
                      </div>
                      <span className="font-extrabold text-gray-900 dark:text-white">
                        {dim.totalTemuan} Aturan Aktif
                      </span>
                    </div>

                    <div className="h-3.5 w-full rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden flex">
                      {chartMode === "count" ? (
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${dim.barPercent}%`,
                            backgroundColor: dim.warna,
                          }}
                        />
                      ) : (
                        <>
                          {wKritis > 0 && (
                            <div
                              title={`Kritis: ${dim.kritisCount}`}
                              className="h-full bg-red-600 transition-all duration-500"
                              style={{ width: `${wKritis}%` }}
                            />
                          )}
                          {wTinggi > 0 && (
                            <div
                              title={`Tinggi: ${dim.tinggiCount}`}
                              className="h-full bg-orange-500 transition-all duration-500"
                              style={{ width: `${wTinggi}%` }}
                            />
                          )}
                          {wSedang > 0 && (
                            <div
                              title={`Sedang: ${dim.sedangCount}`}
                              className="h-full bg-amber-400 transition-all duration-500"
                              style={{ width: `${wSedang}%` }}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 pt-3.5 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
            <span>
              Dimensi tertinggi:{" "}
              <strong className="text-gray-800 dark:text-gray-200">
                {[...dimensiAnalytics].sort(
                  (a, b) => b.totalTemuan - a.totalTemuan,
                )[0]?.nama_dimensi || "-"}
              </strong>
            </span>
            {chartMode === "severity" && (
              <div className="flex items-center gap-3 font-semibold">
                <span className="flex items-center gap-1">
                  <i className="h-2 w-2 rounded-full bg-red-600 inline-block" />{" "}
                  Kritis
                </span>
                <span className="flex items-center gap-1">
                  <i className="h-2 w-2 rounded-full bg-orange-500 inline-block" />{" "}
                  Tinggi
                </span>
                <span className="flex items-center gap-1">
                  <i className="h-2 w-2 rounded-full bg-amber-400 inline-block" />{" "}
                  Sedang
                </span>
              </div>
            )}
          </div>
        </div>

        {/* KANAN (5 Kolom): Donut Chart Proporsi Unit & Distribusi Hierarki NIOSH */}
        <div className="lg:col-span-5 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900 flex flex-col justify-between space-y-5">
          <div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">
              Proporsi Risiko Unit &amp; Hierarki NIOSH
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Komposisi status unit dan tingkat pengendalian yang
              direkomendasikan
            </p>

            {/* Donut Chart SVG + Legend */}
            <div className="mt-4 flex items-center justify-around gap-4">
              <div className="relative flex items-center justify-center">
                <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140">
                  <circle
                    cx="70"
                    cy="70"
                    r={donutRadius}
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth="16"
                    className="text-gray-100 dark:text-gray-800"
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r={donutRadius}
                    fill="transparent"
                    stroke="#10b981"
                    strokeWidth="16"
                    strokeDasharray={`${segRendah} ${donutCircumference}`}
                    strokeDashoffset={0}
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r={donutRadius}
                    fill="transparent"
                    stroke="#f59e0b"
                    strokeWidth="16"
                    strokeDasharray={`${segSedang} ${donutCircumference}`}
                    strokeDashoffset={-segRendah}
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r={donutRadius}
                    fill="transparent"
                    stroke="#f97316"
                    strokeWidth="16"
                    strokeDasharray={`${segTinggi} ${donutCircumference}`}
                    strokeDashoffset={-(segRendah + segSedang)}
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r={donutRadius}
                    fill="transparent"
                    stroke="#dc2626"
                    strokeWidth="16"
                    strokeDasharray={`${segKritis} ${donutCircumference}`}
                    strokeDashoffset={-(segRendah + segSedang + segTinggi)}
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-2xl font-black text-gray-900 dark:text-white block leading-none">
                    {kpiStats.total}
                  </span>
                  <span className="text-[10px] font-bold uppercase text-gray-400">
                    Unit RS
                  </span>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-2 font-semibold text-gray-700 dark:text-gray-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
                    Kritis
                  </span>
                  <span className="font-bold text-gray-900 dark:text-white">
                    {kpiStats.kritis.length} Unit
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-2 font-semibold text-gray-700 dark:text-gray-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
                    Tinggi
                  </span>
                  <span className="font-bold text-gray-900 dark:text-white">
                    {kpiStats.tinggi.length} Unit
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-2 font-semibold text-gray-700 dark:text-gray-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    Sedang
                  </span>
                  <span className="font-bold text-gray-900 dark:text-white">
                    {kpiStats.sedang.length} Unit
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-2 font-semibold text-gray-700 dark:text-gray-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    Rendah
                  </span>
                  <span className="font-bold text-gray-900 dark:text-white">
                    {kpiStats.rendah.length} Unit
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Ringkasan Hierarki NIOSH */}
          <div className="pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
              Distribusi Rekomendasi Hierarki NIOSH
            </p>
            {nioshAnalytics.map((item) => (
              <div
                key={item.order}
                className="flex items-center justify-between text-xs gap-2"
              >
                <span className="text-gray-600 dark:text-gray-300 truncate">
                  {item.label}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-20 h-1.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-teal-600"
                      style={{ width: `${item.percent}%` }}
                    />
                  </div>
                  <span className="font-bold text-gray-800 dark:text-gray-200 w-7 text-right">
                    {item.count}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* ZONA 4: PETA MATRIKS SEMUA UNIT KERJA (HEATMAP GRID)                */}
      {/* =================================================================== */}
      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">
              Peta Status Risiko Unit Kerja ({filteredUnits.length} Unit)
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Klik <strong>Detail Hasil</strong> pada kartu unit untuk membuka
              rincian 5 dimensi, tindak lanjut NIOSH, dan verifikasi laporan.
            </p>
          </div>

          {/* Search Input */}
          <div className="w-full lg:w-72">
            <input
              type="text"
              placeholder="Cari kode atau nama unit kerja..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-gray-50/70 px-3.5 py-2 text-xs font-medium text-gray-700 focus:border-brand-500 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
            />
          </div>
        </div>

        {/* Pill Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { key: "Semua", label: `Semua (${kpiStats.total})` },
            { key: "Kritis", label: `Kritis (${kpiStats.kritis.length})` },
            { key: "Tinggi", label: `Tinggi (${kpiStats.tinggi.length})` },
            { key: "Sedang", label: `Sedang (${kpiStats.sedang.length})` },
            { key: "Rendah", label: `Rendah (${kpiStats.rendah.length})` },
            {
              key: "Menunggu Verifikasi",
              label: `Menunggu Verifikasi (${kpiStats.menungguVerif.length})`,
            },
            {
              key: "Belum Diinspeksi",
              label: `Belum Diinspeksi (${kpiStats.belumInspeksi.length})`,
            },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSelectedRiskFilter(tab.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                selectedRiskFilter === tab.key
                  ? "bg-brand-600 text-white shadow-sm"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Grid Kartu Unit Kerja */}
        {filteredUnits.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">
            Tidak ada unit kerja yang sesuai dengan filter pencarian saat ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {filteredUnits.map((unit) => {
              const style = getRiskStyle(unit.status_resiko_akhir);

              return (
                <div
                  key={unit.id}
                  className={`rounded-2xl border border-gray-200/90 dark:border-gray-800 bg-white dark:bg-gray-900/80 p-4 shadow-sm hover:shadow-md transition-all flex flex-col justify-between ${style.topBorder}`}
                >
                  <div>
                    {/* Baris Kode & Badge Level */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-bold text-gray-400">
                        {unit.kode_unit}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase border ${style.badge}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${style.dot}`}
                        />
                        {unit.status_resiko_akhir}
                      </span>
                    </div>

                    {/* Nama & Area Unit */}
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white mt-2 line-clamp-1">
                      {unit.nama_unit}
                    </h3>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {unit.kategori_area}
                    </p>

                    {/* Info Aturan & Dimensi Bahaya */}
                    <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500">Aturan Menyala:</span>
                        <span className="font-extrabold text-gray-900 dark:text-white">
                          {unit.has_inspection
                            ? `${unit.total_aturan_aktif} / ${unit.total_aturan_dievaluasi}`
                            : "Belum dinilai"}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1 min-h-[22px]">
                        {!unit.has_inspection ? (
                          <span className="text-[11px] text-gray-400 italic">
                            Menunggu inspeksi perdana
                          </span>
                        ) : unit.dimensi_dominan.length === 0 ? (
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                            ✓ Seluruh 5 dimensi aman
                          </span>
                        ) : (
                          unit.dimensi_dominan.map((d) => (
                            <span
                              key={d}
                              className="rounded-md bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                            >
                              {d}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Footer Kartu: Verifikasi & Aksi */}
                  <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-gray-400">
                        {unit.tanggal_penilaian}
                      </span>
                      {!unit.has_inspection ? (
                        <span className="font-semibold text-gray-400">
                          Belum ada laporan
                        </span>
                      ) : unit.status_verifikasi === "disetujui" ? (
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          ✓ Terverifikasi
                        </span>
                      ) : (
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          • Menunggu Verif
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setDrawerUnitId(unit.id)}
                        className="rounded-xl bg-gray-900 hover:bg-gray-800 dark:bg-gray-800 dark:hover:bg-gray-700 py-1.5 text-[11px] font-bold text-white transition-colors"
                      >
                        Detail Hasil
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate("/pemeriksaan-unit")}
                        className="rounded-xl border border-gray-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800 py-1.5 text-[11px] font-bold text-gray-700 dark:text-gray-200 transition-colors"
                      >
                        Inspeksi →
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* ZONA 5: TABEL MONITORING PENILAIAN & PROGRES TINDAK LANJUT MITIGASI */}
      {/* =================================================================== */}
      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-4">
          <h2 className="text-base font-bold text-gray-900 dark:text-white">
            Log Penilaian Risiko &amp; Progres Tindak Lanjut Mitigasi
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Rekapitulasi sesi inferensi terbaru beserta status penyelesaian
            rekomendasi NIOSH di tiap unit
          </p>
        </div>

        {inspectedList.length === 0 ? (
          <div className="py-10 text-center text-xs text-gray-500">
            Belum ada sesi penilaian risiko yang tersimpan untuk filter unit
            terpilih.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-gray-600 dark:text-gray-400">
              <thead className="bg-gray-50/80 border-b border-gray-100 text-gray-700 dark:bg-gray-800/50 dark:border-gray-700 dark:text-gray-300">
                <tr>
                  <th className="px-4 py-3 font-bold">Kode Penilaian</th>
                  <th className="px-4 py-3 font-bold">Unit Kerja</th>
                  <th className="px-4 py-3 font-bold">Level Risiko</th>
                  <th className="px-4 py-3 font-bold">Aturan Menyala</th>
                  <th className="px-4 py-3 font-bold">Progres Mitigasi</th>
                  <th className="px-4 py-3 font-bold">Verifikasi</th>
                  <th className="px-4 py-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {inspectedList.map((unit) => {
                  const style = getRiskStyle(unit.status_resiko_akhir);
                  const totalMitigasi = unit.detail_evaluasi.length;
                  const doneMitigasi = unit.detail_evaluasi.filter(
                    (d) => d.status_tindak_lanjut === "selesai",
                  ).length;

                  return (
                    <tr
                      key={unit.id}
                      className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-gray-700 dark:text-gray-300">
                        {unit.kode_penilaian}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-gray-900 dark:text-white">
                          {unit.nama_unit}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          Oleh {unit.petugas_nama} • {unit.tanggal_penilaian}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase border ${style.badge}`}
                        >
                          {unit.status_resiko_akhir}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold text-gray-800 dark:text-gray-200">
                        {unit.total_aturan_aktif} Aturan
                      </td>
                      <td className="px-4 py-3">
                        {totalMitigasi === 0 ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            Tidak ada temuan
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="w-20 h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-teal-600"
                                style={{
                                  width: `${Math.round(
                                    (doneMitigasi / totalMitigasi) * 100,
                                  )}%`,
                                }}
                              />
                            </div>
                            <span className="font-bold text-gray-700 dark:text-gray-300">
                              {doneMitigasi}/{totalMitigasi}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {unit.status_verifikasi === "disetujui" ? (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                            Disetujui
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                            Menunggu
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDrawerUnitId(unit.id)}
                          className="rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700 hover:bg-brand-100 dark:bg-brand-500/20 dark:text-brand-300"
                        >
                          Lihat Detail
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* SLIDE-OVER DRAWER: DETAIL HASIL UNIT, MITIGASI NIOSH & VERIFIKASI   */}
      {/* =================================================================== */}
      {activeDrawerUnit && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
          <div className="relative w-full max-w-2xl bg-white dark:bg-gray-900 h-full overflow-y-auto shadow-2xl p-6 space-y-6">
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-gray-100 dark:border-gray-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-gray-400">
                    {activeDrawerUnit.kode_unit} •{" "}
                    {activeDrawerUnit.kode_penilaian}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase border ${
                      getRiskStyle(activeDrawerUnit.status_resiko_akhir).badge
                    }`}
                  >
                    {activeDrawerUnit.status_resiko_akhir}
                  </span>
                </div>
                <h3 className="text-xl font-black text-gray-900 dark:text-white mt-1">
                  {activeDrawerUnit.nama_unit}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {activeDrawerUnit.has_inspection ? (
                    <>
                      Diinspeksi oleh{" "}
                      <strong>{activeDrawerUnit.petugas_nama}</strong> pada{" "}
                      {activeDrawerUnit.tanggal_penilaian} • Target SLA:{" "}
                      <strong>
                        {getRiskStyle(activeDrawerUnit.status_resiko_akhir).sla}
                      </strong>
                    </>
                  ) : (
                    "Unit ini belum memiliki riwayat penilaian risiko."
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setDrawerUnitId(null)}
                className="rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 px-3 py-1.5 text-xs font-bold text-gray-700 dark:text-gray-200"
              >
                ✕ Tutup
              </button>
            </div>

            {/* Profil 5 Dimensi Bahaya Unit */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2.5">
                Profil Risiko per 5 Dimensi Bahaya
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(dimensiList.length > 0
                  ? dimensiList
                  : [
                      { id: 1, nama_dimensi: "Biologis" },
                      { id: 2, nama_dimensi: "Kimia" },
                      { id: 3, nama_dimensi: "Fisik" },
                      { id: 4, nama_dimensi: "Ergonomi" },
                      { id: 5, nama_dimensi: "Psikososial" },
                    ]
                ).map((dim) => {
                  const lvl =
                    activeDrawerUnit.profil_dimensi[dim.nama_dimensi] ||
                    "Rendah";
                  const dStyle = getRiskStyle(lvl);

                  return (
                    <div
                      key={dim.id}
                      className={`rounded-xl border p-2.5 ${dStyle.cardBg}`}
                    >
                      <p className="text-[11px] font-bold">
                        {dim.nama_dimensi}
                      </p>
                      <p className="text-xs font-black uppercase mt-0.5">
                        {lvl}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Daftar Aturan Menyala & Tindak Lanjut NIOSH */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                Rekomendasi Mitigasi Berjenjang NIOSH (
                {activeDrawerUnit.detail_evaluasi.length} Temuan)
              </h4>

              {!activeDrawerUnit.has_inspection ? (
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-xs text-gray-600 dark:border-gray-800 dark:bg-gray-800/50 dark:text-gray-300 flex items-center justify-between gap-3">
                  <span>
                    Belum ada pemeriksaan lapangan yang dijalankan pada unit
                    ini.
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate("/pemeriksaan-unit")}
                    className="shrink-0 rounded-lg bg-brand-600 px-3 py-1.5 font-bold text-white"
                  >
                    Mulai Inspeksi →
                  </button>
                </div>
              ) : activeDrawerUnit.detail_evaluasi.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
                  Seluruh kondisi kerja pada unit ini aman dan memenuhi standar
                  K3RS. Tidak ada aturan bahaya yang menyala.
                </div>
              ) : (
                activeDrawerUnit.detail_evaluasi.map((det) => {
                  const rStyle = getRiskStyle(det.level_risiko);
                  return (
                    <div
                      key={det.id}
                      className="rounded-2xl border border-gray-200 dark:border-gray-800 p-4 space-y-2.5 bg-gray-50/50 dark:bg-gray-800/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-gray-900 dark:text-white">
                            {det.kode_rule}
                          </span>
                          <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-700 dark:bg-teal-500/20 dark:text-teal-300">
                            {det.hierarki_niosh}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${rStyle.badge}`}
                          >
                            {det.level_risiko}
                          </span>
                        </div>

                        {/* Interactive Status Tindak Lanjut (Tersimpan ke DB) */}
                        <select
                          aria-label="Status Tindak Lanjut"
                          value={det.status_tindak_lanjut}
                          onChange={(e) =>
                            void handleChangeMitigasiStatus(
                              activeDrawerUnit.id,
                              det.id,
                              e.target.value as "belum" | "proses" | "selesai",
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold focus:outline-none ${
                            det.status_tindak_lanjut === "selesai"
                              ? "bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                              : det.status_tindak_lanjut === "proses"
                                ? "bg-amber-50 border-amber-300 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                                : "bg-red-50 border-red-300 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                          }`}
                        >
                          <option value="belum">Status: Belum</option>
                          <option value="proses">Status: Proses</option>
                          <option value="selesai">Status: Selesai</option>
                        </select>
                      </div>

                      <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                        Kondisi: {det.kondisi_if}
                        {det.kondisi_and ? ` AND ${det.kondisi_and}` : ""}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                        <div className="rounded-xl bg-white dark:bg-gray-900 p-2.5 border border-gray-100 dark:border-gray-800">
                          <span className="text-[10px] font-bold uppercase text-red-600 block">
                            Tindakan Segera (THEN)
                          </span>
                          <p className="text-gray-700 dark:text-gray-300 mt-0.5">
                            {det.tindakan_then}
                          </p>
                        </div>
                        <div className="rounded-xl bg-white dark:bg-gray-900 p-2.5 border border-gray-100 dark:border-gray-800">
                          <span className="text-[10px] font-bold uppercase text-teal-600 block">
                            Mitigasi Jangka Panjang
                          </span>
                          <p className="text-gray-700 dark:text-gray-300 mt-0.5">
                            {det.rekomendasi_mitigasi}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
                        <span>
                          <strong>Regulasi:</strong> {det.dasar_regulasi}
                          {det.catatan_lapangan
                            ? ` • Catatan: "${det.catatan_lapangan}"`
                            : ""}
                        </span>
                        {det.foto_bukti && (
                          <a
                            href={`http://localhost:8000/storage/${det.foto_bukti}`}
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
                })
              )}
            </div>

            {/* Panel Verifikasi Manajemen RS */}
            {activeDrawerUnit.has_inspection && (
              <div className="pt-4 border-t border-gray-100 dark:border-gray-800">
                {activeDrawerUnit.status_verifikasi === "disetujui" ? (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-300">
                    <p className="font-bold">
                      ✓ Laporan Resmi Diverifikasi oleh{" "}
                      {activeDrawerUnit.verifikator_nama || "Manajemen RS"}
                    </p>
                    {activeDrawerUnit.catatan_verifikasi && (
                      <p className="mt-1 opacity-90">
                        Arahan: "{activeDrawerUnit.catatan_verifikasi}"
                      </p>
                    )}
                  </div>
                ) : canVerifyReport ? (
                  <div className="space-y-2.5">
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                      Verifikasi Laporan Manajemen RS
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        placeholder="Tambahkan arahan tindak lanjut Manajemen RS (opsional)..."
                        value={verifNoteInput}
                        onChange={(e) => setVerifNoteInput(e.target.value)}
                        className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-xs text-gray-700 focus:border-brand-500 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          void handleApproveUnitReport(activeDrawerUnit)
                        }
                        className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors disabled:opacity-50"
                      >
                        {submitting ? "Memproses..." : "Setujui & Verifikasi"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-amber-700 bg-amber-50 rounded-xl p-3 border border-amber-200 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300">
                    Menunggu proses verifikasi oleh Manajemen RS.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
