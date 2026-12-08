import React, { useState, useEffect, useMemo } from "react";
import Swal from "sweetalert2";
import api from "../../services/api";

// ============================================================================
// INTERFACES (Sesuai Penamaan Relasi Model Laravel SIPROTEK)
// ============================================================================

export interface UnitKerja {
  id: number;
  kode_unit: string;
  nama_unit: string;
  kategori_area: string;
  status_resiko_akhir: string;
}

export interface UserProfile {
  id: number;
  id_pengguna: string;
  id_unit: string | number;
  nama_lengkap: string;
  role: string | number; // "1": Super Admin, "2": Manajemen RS, "3": Komite K3 RS, "4": Nakes / Staf
  jenis_profesi?: string;
  masa_kerja?: string;
  total_semua_unit: number;
}

export interface DimensiBahaya {
  id: number;
  nama_dimensi: string;
  deskripsi?: string | null;
}

export interface KategoriResiko {
  id: number;
  level_reisko: string;
  bobot_prioritas: number;
  makna_resiko?: string | null;
  prioritas_respon?: string | null;
  kode_warna?: string | null;
}

export interface HierarkiNiosh {
  id: number;
  urutan_efektivitas: number;
  nama_hierarki: string;
  deskripsi_kendali?: string | null;
}

export interface AturanK3 {
  id: number;
  kode_rule: string;
  kelompok_aturan?: string | null;
  id_dimensi: number;
  id_unit: number | null;
  kondisi_if: string;
  operator_logika?: string | null;
  kondisi_and?: string | null;
  tindakan_then?: string | null;
  tingkat_keparahan?: number | null;
  tingkat_kemungkinan?: number | null;
  id_kategori_resiko?: number | null;
  id_hierarki?: number | null;
  rekomendasi_mitigasi?: string | null;
  basis_temuan_tahap1?: string | null;
  status_aturan: number | boolean;
  relasi_aturan_k3_ke_dimensi_bahaya?: DimensiBahaya;
  relasi_aturan_k3_ke_kategori_resiko?: KategoriResiko;
  relasi_aturan_k3_ke_hierarki_niosh?: HierarkiNiosh;
}

export interface DetailInputFakta {
  id: number;
  id_penilaian: number;
  id_aturan: number;
  is_if_checked: boolean;
  is_and_checked: boolean;
  catatan_lapangan?: string | null;
  foto_bukti?: string | null;
}

export interface DetailEvaluasiAturan {
  id: number;
  id_penilaian: number;
  id_aturan: number;
  id_kategori_resiko: number;
  tindakan_then?: string | null;
  rekomendasi_mitigasi?: string | null;
  dasar_regulasi?: string | null;
  status_tindak_lanjut: "belum" | "proses" | "selesai";
  relasi_detail_evaluasi_aturan_ke_aturan_k3?: AturanK3;
  relasi_detail_evaluasi_aturan_ke_kategori_resiko?: KategoriResiko;
}

export interface PenilaianResiko {
  id: number;
  kode_penilaian?: string;
  id_unit: number;
  id_pengguna: number;
  tanggal_penilaian: string;
  total_aturan_dievaluasi: number;
  total_aturan_aktif: number;
  id_resiko_tertinggi?: number | null;
  status_risiko_akhir: string;
  is_early_warning: boolean;
  status_verifikasi: "menunggu" | "disetujui";
  verifikator_id?: number | null;
  verified_at?: string | null;
  catatan_verifikasi?: string | null;
  verifikator_nama?: string | null;
  relasi_penilaian_resiko_ke_unit_kerja?: UnitKerja;
  relasi_penilaian_resiko_ke_user?: { id: number; nama_lengkap: string };
  relasi_penilaian_resiko_ke_kategori_resiko?: KategoriResiko | null;
  relasi_penilaian_resiko_ke_detail_input_fakta?: DetailInputFakta[];
  relasi_penilaian_resiko_ke_detail_evaluasi_aturan?: DetailEvaluasiAturan[];
}

interface ChecklistFactState {
  isIfChecked: boolean;
  isAndChecked: boolean;
  catatan: string;
  fotoFile: File | null;
}

interface RiskTheme {
  label: string;
  badge: string;
  heroCard: string;
  heroSub: string;
  dimCard: string;
  defaultWaktu: string;
}

interface DimensiProfileItem {
  dimensi: DimensiBahaya;
  level: string;
  bobot: number;
  firedRules: DetailEvaluasiAturan[];
}

interface OutputSummary {
  inspection: PenilaianResiko;
  firedRules: DetailEvaluasiAturan[];
  profilDimensi: DimensiProfileItem[];
  sortedMitigasi: DetailEvaluasiAturan[];
  criticalAndHigh: DetailEvaluasiAturan[];
}

// ============================================================================
// FUNGSI BANTUAN ROLE & LEVEL RISIKO
// ============================================================================

const getRoleName = (roleId?: string | number): string => {
  switch (String(roleId)) {
    case "1":
      return "Super Admin";
    case "2":
      return "Manajemen RS";
    case "3":
      return "Komite K3 RS";
    case "4":
      return "Nakes / Staf";
    default:
      return "Tidak Diketahui";
  }
};

const getRoleBadgeColor = (roleId?: string | number): string => {
  switch (String(roleId)) {
    case "1":
      return "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/20 dark:text-blue-400";
    case "2":
      return "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-400";
    case "3":
      return "bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-500/20 dark:text-teal-400";
    case "4":
      return "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-500/20 dark:text-purple-400";
    default:
      return "bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-400";
  }
};

const getRiskTheme = (levelRaw?: string): RiskTheme => {
  const level = (levelRaw || "Rendah").toLowerCase();
  if (level.includes("kritis") || level.includes("ekstrem")) {
    return {
      label: "KRITIS",
      badge:
        "bg-red-100 text-red-800 border-red-300 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40",
      heroCard: "bg-red-600 text-white border-red-700",
      heroSub: "text-red-100",
      dimCard:
        "bg-red-50 border-red-300 text-red-900 dark:bg-red-950/40 dark:border-red-800 dark:text-red-200",
      defaultWaktu:
        "SEGERA (≤ 24 Jam) — Potensi fatal/kematian; hentikan aktivitas berbahaya",
    };
  }
  if (level.includes("tinggi")) {
    return {
      label: "TINGGI",
      badge:
        "bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/40",
      heroCard: "bg-orange-500 text-white border-orange-600",
      heroSub: "text-orange-100",
      dimCard:
        "bg-orange-50 border-orange-300 text-orange-900 dark:bg-orange-950/40 dark:border-orange-800 dark:text-orange-200",
      defaultWaktu:
        "MENDESAK (≤ 72 Jam) — Perlu tindakan korektif segera oleh unit & K3RS",
    };
  }
  if (level.includes("sedang")) {
    return {
      label: "SEDANG",
      badge:
        "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40",
      heroCard: "bg-amber-400 text-gray-900 border-amber-500",
      heroSub: "text-amber-950",
      dimCard:
        "bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200",
      defaultWaktu:
        "TERJADWAL (≤ 1 Minggu) — Lakukan perbaikan administratif/teknis terjadwal",
    };
  }
  return {
    label: "RENDAH / AMAN",
    badge:
      "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40",
    heroCard: "bg-emerald-600 text-white border-emerald-700",
    heroSub: "text-emerald-100",
    dimCard:
      "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200",
    defaultWaktu: "PEMANTAUAN RUTIN — Kondisi kerja aman sesuai standar K3RS",
  };
};

// ============================================================================
// KOMPONEN UTAMA
// ============================================================================

export default function PemeriksaanUnitPage(): React.ReactElement {
  const [loading, setLoading] = useState<boolean>(true);
  const [processing, setProcessing] = useState<boolean>(false);

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [units, setUnits] = useState<UnitKerja[]>([]);
  const [dimensiList, setDimensiList] = useState<DimensiBahaya[]>([]);
  const [aturanList, setAturanList] = useState<AturanK3[]>([]);
  const [latestInspections, setLatestInspections] = useState<
    Record<number, PenilaianResiko>
  >({});

  const [selectedUnitId, setSelectedUnitId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedKategori, setSelectedKategori] =
    useState<string>("Semua Kategori");
  const [activeDimensiId, setActiveDimensiId] = useState<number | null>(null);
  const [tanggalInspeksi, setTanggalInspeksi] = useState<string>(
    () => new Date().toISOString().split("T")[0]
  );

  // Working Memory lokal: key = `${id_unit}_${id_aturan}`
  const [checklistState, setChecklistState] = useState<
    Record<string, ChecklistFactState>
  >({});
  const [catatanVerifikasi, setCatatanVerifikasi] = useState<string>("");

  const fetchInitData = async (): Promise<void> => {
    setLoading(true);
    try {
      const response = await api.get("/pemeriksaan-unit/init");
      const data = response.data.data || response.data;

      setCurrentUser(data.user);
      setUnits(data.units || []);
      setDimensiList(data.dimensi || []);
      setAturanList(data.aturan || []);
      setLatestInspections(data.latest_inspections || {});

      if (data.units?.length > 0) {
        setSelectedUnitId(data.units[0].id);
      }
      if (data.dimensi?.length > 0) {
        setActiveDimensiId(data.dimensi[0].id);
      }

      // Pulihkan fakta input dari relasi_penilaian_resiko_ke_detail_input_fakta
      const restored: Record<string, ChecklistFactState> = {};
      Object.values(
        (data.latest_inspections || {}) as Record<string, PenilaianResiko>
      ).forEach((insp) => {
        (insp.relasi_penilaian_resiko_ke_detail_input_fakta || []).forEach(
          (fakta) => {
            restored[`${insp.id_unit}_${fakta.id_aturan}`] = {
              isIfChecked: Boolean(fakta.is_if_checked),
              isAndChecked: Boolean(fakta.is_and_checked),
              catatan: fakta.catatan_lapangan || "",
              fotoFile: null,
            };
          }
        );
      });
      setChecklistState(restored);
    } catch (error: any) {
      console.error(error);
      Swal.fire(
        "Gagal",
        error?.response?.data?.message ||
          "Tidak dapat memuat data penugasan pemeriksaan unit.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchInitData();
  }, []);

  const roleCode = String(currentUser?.role || "");
  const isSingleUnitMode: boolean =
    (roleCode === "3" || roleCode === "4") && units.length === 1;
  const isReadOnlyMode: boolean = roleCode === "2";

  const selectedUnit: UnitKerja | null = useMemo(
    () => units.find((u) => u.id === selectedUnitId) || units[0] || null,
    [units, selectedUnitId]
  );

  const kategoriOptions: string[] = useMemo(() => {
    const unique = Array.from(new Set(units.map((u) => u.kategori_area)));
    return ["Semua Kategori", ...unique];
  }, [units]);

  const filteredUnits: UnitKerja[] = useMemo(() => {
    return units.filter((u) => {
      const keyword = searchQuery.toLowerCase();
      const matchSearch =
        u.nama_unit.toLowerCase().includes(keyword) ||
        u.kode_unit.toLowerCase().includes(keyword);
      const matchKat =
        selectedKategori === "Semua Kategori" ||
        u.kategori_area === selectedKategori;
      return matchSearch && matchKat;
    });
  }, [units, searchQuery, selectedKategori]);

  const unitRules = useMemo(() => {
    if (!selectedUnit) {
      return { all: [] as AturanK3[], specificCount: 0, generalCount: 0 };
    }
    const specific = aturanList.filter(
      (r) =>
        r.id_unit !== null && Number(r.id_unit) === Number(selectedUnit.id)
    );
    const general = aturanList.filter((r) => r.id_unit === null);
    return {
      all: [...specific, ...general],
      specificCount: specific.length,
      generalCount: general.length,
    };
  }, [aturanList, selectedUnit]);

  const handleToggleIf = (rule: AturanK3): void => {
    if (isReadOnlyMode || !selectedUnit) return;
    const key = `${selectedUnit.id}_${rule.id}`;
    const prev: ChecklistFactState = checklistState[key] || {
      isIfChecked: false,
      isAndChecked: false,
      catatan: "",
      fotoFile: null,
    };
    const nextIf = !prev.isIfChecked;

    setChecklistState((state) => ({
      ...state,
      [key]: {
        ...prev,
        isIfChecked: nextIf,
        isAndChecked: nextIf ? prev.isAndChecked : false,
      },
    }));
  };

  const handleToggleAnd = (rule: AturanK3): void => {
    if (isReadOnlyMode || !selectedUnit) return;
    const key = `${selectedUnit.id}_${rule.id}`;
    const prev: ChecklistFactState = checklistState[key] || {
      isIfChecked: true,
      isAndChecked: false,
      catatan: "",
      fotoFile: null,
    };

    setChecklistState((state) => ({
      ...state,
      [key]: {
        ...prev,
        isIfChecked: true,
        isAndChecked: !prev.isAndChecked,
      },
    }));
  };

  const handleCatatanChange = (ruleId: number, value: string): void => {
    if (isReadOnlyMode || !selectedUnit) return;
    const key = `${selectedUnit.id}_${ruleId}`;
    setChecklistState((state) => ({
      ...state,
      [key]: {
        ...(state[key] || {
          isIfChecked: true,
          isAndChecked: false,
          fotoFile: null,
        }),
        catatan: value,
      },
    }));
  };

  const handleFotoChange = (ruleId: number, file: File | null): void => {
    if (isReadOnlyMode || !selectedUnit) return;
    const key = `${selectedUnit.id}_${ruleId}`;
    setChecklistState((state) => ({
      ...state,
      [key]: {
        ...(state[key] || {
          isIfChecked: true,
          isAndChecked: false,
          catatan: "",
        }),
        fotoFile: file,
      },
    }));
  };

  const workingMemoryStats = useMemo(() => {
    if (!selectedUnit) return { ifCount: 0, readyFireCount: 0 };
    let ifCount = 0;
    let readyFireCount = 0;

    unitRules.all.forEach((rule) => {
      const item = checklistState[`${selectedUnit.id}_${rule.id}`];
      if (item?.isIfChecked) {
        ifCount++;
        const hasAnd = Boolean(
          rule.kondisi_and && rule.kondisi_and.trim() !== ""
        );
        if (!hasAnd || item.isAndChecked) {
          readyFireCount++;
        }
      }
    });

    return { ifCount, readyFireCount };
  }, [selectedUnit, unitRules.all, checklistState]);

  const handleProsesPrediksiRisiko = async (): Promise<void> => {
    if (!selectedUnit) return;

    const formData = new FormData();
    formData.append("unit_kerja_id", String(selectedUnit.id));
    formData.append("tanggal_inspeksi", tanggalInspeksi);

    let factIndex = 0;
    unitRules.all.forEach((rule) => {
      const item = checklistState[`${selectedUnit.id}_${rule.id}`];
      if (item?.isIfChecked) {
        formData.append(`facts[${factIndex}][aturan_k3_id]`, String(rule.id));
        formData.append(`facts[${factIndex}][is_if_checked]`, "1");
        formData.append(
          `facts[${factIndex}][is_and_checked]`,
          item.isAndChecked ? "1" : "0"
        );
        formData.append(
          `facts[${factIndex}][catatan_lapangan]`,
          item.catatan || ""
        );

        if (item.fotoFile) {
          formData.append(`fotos[${rule.id}]`, item.fotoFile);
        }
        factIndex++;
      }
    });

    setProcessing(true);
    try {
      const response = await api.post("/pemeriksaan-unit/proses", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const hasil: PenilaianResiko = response.data.data;

      setLatestInspections((prev) => ({
        ...prev,
        [selectedUnit.id]: hasil,
      }));
      setUnits((prev) =>
        prev.map((u) =>
          u.id === selectedUnit.id
            ? { ...u, status_resiko_akhir: hasil.status_risiko_akhir }
            : u
        )
      );

      Swal.fire({
        icon: hasil.is_early_warning ? "warning" : "success",
        title: "Prediksi Risiko Selesai!",
        html: `Status Risiko <b>${selectedUnit.nama_unit}</b>: <b>${hasil.status_risiko_akhir.toUpperCase()}</b> (${hasil.total_aturan_aktif} aturan aktif).`,
        timer: 2200,
        showConfirmButton: false,
      });
    } catch (error: any) {
      console.error(error);
      Swal.fire(
        "Gagal!",
        error?.response?.data?.message ||
          "Terjadi kesalahan saat memproses prediksi risiko.",
        "error"
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleVerifikasi = async (): Promise<void> => {
    if (!selectedUnit) return;
    const activeResult = latestInspections[selectedUnit.id];
    if (!activeResult) return;

    const confirm = await Swal.fire({
      title: "Verifikasi Laporan Unit?",
      html: `Setujui hasil penilaian risiko dan mitigasi K3RS untuk unit <b>${selectedUnit.nama_unit}</b>?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#0d9488",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Ya, Verifikasi!",
      cancelButtonText: "Batal",
      reverseButtons: true,
    });

    if (!confirm.isConfirmed) return;

    setProcessing(true);
    try {
      const response = await api.patch(
        `/pemeriksaan-unit/${activeResult.id}/verifikasi`,
        {
          catatan_verifikasi: catatanVerifikasi,
        }
      );

      const verifikatorNama =
        response.data?.verifikator?.nama_lengkap ||
        currentUser?.nama_lengkap ||
        "Manajemen RS";

      setLatestInspections((prev) => ({
        ...prev,
        [selectedUnit.id]: {
          ...prev[selectedUnit.id],
          status_verifikasi: "disetujui",
          verifikator_nama: verifikatorNama,
        },
      }));

      Swal.fire({
        icon: "success",
        title: "Terverifikasi!",
        text: `Laporan ${selectedUnit.nama_unit} resmi disetujui.`,
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (error: any) {
      console.error(error);
      Swal.fire(
        "Gagal!",
        error?.response?.data?.message || "Gagal memverifikasi laporan unit.",
        "error"
      );
    } finally {
      setProcessing(false);
    }
  };

  // Olah 4 Komponen Output dari relasi_penilaian_resiko_ke_detail_evaluasi_aturan
  const outputData: OutputSummary | null = useMemo(() => {
    if (!selectedUnit) return null;
    const insp = latestInspections[selectedUnit.id];
    if (!insp) return null;

    const firedRules =
      insp.relasi_penilaian_resiko_ke_detail_evaluasi_aturan || [];

    // 1. Profil Risiko per 5 Dimensi Bahaya
    const profilDimensi: DimensiProfileItem[] = dimensiList.map((dim) => {
      const firedInDim = firedRules.filter(
        (d) =>
          Number(d.relasi_detail_evaluasi_aturan_ke_aturan_k3?.id_dimensi) ===
          Number(dim.id)
      );

      if (firedInDim.length === 0) {
        return {
          dimensi: dim,
          level: "RENDAH / AMAN",
          bobot: 1,
          firedRules: [],
        };
      }

      let maxBobot = 1;
      let topLevel = "RENDAH";
      firedInDim.forEach((d) => {
        const kat = d.relasi_detail_evaluasi_aturan_ke_kategori_resiko;
        const b = Number(kat?.bobot_prioritas || 1);
        if (b > maxBobot) {
          maxBobot = b;
          topLevel = kat?.level_reisko || "RENDAH";
        }
      });

      return {
        dimensi: dim,
        level: topLevel.toUpperCase(),
        bobot: maxBobot,
        firedRules: firedInDim,
      };
    });

    // 2. Urutkan Rekomendasi Mitigasi sesuai Hierarki NIOSH (urutan_efektivitas 1 -> 5)
    const sortedMitigasi = [...firedRules].sort((a, b) => {
      const orderA = Number(
        a.relasi_detail_evaluasi_aturan_ke_aturan_k3
          ?.relasi_aturan_k3_ke_hierarki_niosh?.urutan_efektivitas || 99
      );
      const orderB = Number(
        b.relasi_detail_evaluasi_aturan_ke_aturan_k3
          ?.relasi_aturan_k3_ke_hierarki_niosh?.urutan_efektivitas || 99
      );
      if (orderA !== orderB) return orderA - orderB;
      const bobotA = Number(
        a.relasi_detail_evaluasi_aturan_ke_kategori_resiko?.bobot_prioritas || 0
      );
      const bobotB = Number(
        b.relasi_detail_evaluasi_aturan_ke_kategori_resiko?.bobot_prioritas || 0
      );
      return bobotB - bobotA;
    });

    const criticalAndHigh = firedRules.filter(
      (d) =>
        Number(
          d.relasi_detail_evaluasi_aturan_ke_kategori_resiko?.bobot_prioritas ||
            0
        ) >= 3
    );

    return {
      inspection: insp,
      firedRules,
      profilDimensi,
      sortedMitigasi,
      criticalAndHigh,
    };
  }, [selectedUnit, latestInspections, dimensiList]);

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-gray-500">
        <svg
          className="w-8 h-8 text-brand-500 animate-spin"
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
        <p className="font-medium text-sm">
          Memuat data penugasan pemeriksaan unit...
        </p>
      </div>
    );
  }

  if (!selectedUnit) {
    return (
      <div className="mt-8 rounded-2xl border border-gray-100 bg-white p-10 text-center shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <h2 className="text-lg font-bold text-gray-800 dark:text-white">
          Belum Ada Unit Kerja Ditugaskan
        </h2>
        <p className="text-sm text-gray-500 mt-2">
          Akun Anda belum terhubung dengan unit kerja. Hubungi Super Admin untuk
          pengaturan penugasan unit.
        </p>
      </div>
    );
  }

  const rulesInActiveTab = unitRules.all.filter(
    (r) => Number(r.id_dimensi) === Number(activeDimensiId)
  );

  return (
    <div className="space-y-6 mt-8">
      {/* HEADER & METADATA PETUGAS LOGIN */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between bg-white p-5 rounded-2xl shadow-sm border border-gray-100 dark:bg-gray-900 dark:border-gray-800">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider border ${getRoleBadgeColor(
                currentUser?.role
              )}`}
            >
              {getRoleName(currentUser?.role)}
            </span>
            <span className="text-xs text-gray-500 font-medium">
              • Penugasan: <strong>{units.length}</strong> dari{" "}
              {currentUser?.total_semua_unit} Unit Kerja
            </span>
          </div>
          <h2 className="text-xl font-bold text-gray-800 dark:text-white/90 mt-2">
            Pemeriksaan &amp; Prediksi Risiko K3RS (Forward Chaining)
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Evaluasi kondisi bahaya unit kerja berdasarkan 5 dimensi dan
            hierarki pengendalian NIOSH.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider">
              Tanggal Inspeksi
            </label>
            <input
              type="date"
              disabled={isReadOnlyMode}
              value={tanggalInspeksi}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setTanggalInspeksi(e.target.value)
              }
              className="mt-1 rounded-xl border border-gray-200 bg-gray-50/50 px-3.5 py-2 text-sm font-medium text-gray-700 focus:border-brand-500 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider">
              Petugas Login
            </label>
            <input
              type="text"
              readOnly
              value={
                currentUser
                  ? `${currentUser.nama_lengkap} (${currentUser.id_pengguna})`
                  : ""
              }
              className="mt-1 rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2 text-sm font-semibold text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
            />
          </div>
        </div>
      </div>

      {/* GRID UTAMA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* PANEL KIRI: Daftar Unit Kerja Ditugaskan */}
        {!isSingleUnitMode && (
          <div className="lg:col-span-4 rounded-2xl border border-gray-100 bg-white shadow-sm overflow-hidden dark:border-gray-800 dark:bg-gray-900">
            <div className="p-4 border-b border-gray-100 bg-gray-50/80 dark:border-gray-800 dark:bg-gray-800/50 space-y-3">
              <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                Daftar Unit Kerja ({filteredUnits.length})
              </h3>
              <input
                type="text"
                placeholder="Cari kode atau nama unit..."
                value={searchQuery}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setSearchQuery(e.target.value)
                }
                className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-700 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
              {kategoriOptions.length > 2 && (
                <select
                  value={selectedKategori}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                    setSelectedKategori(e.target.value)
                  }
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                >
                  {kategoriOptions.map((kat) => (
                    <option key={kat} value={kat}>
                      {kat}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="divide-y divide-gray-100 dark:divide-gray-800 max-h-[680px] overflow-y-auto">
              {filteredUnits.map((unit) => {
                const isSelected = unit.id === selectedUnit.id;
                const theme = getRiskTheme(unit.status_resiko_akhir);

                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => setSelectedUnitId(unit.id)}
                    className={`w-full text-left p-4 transition-colors flex items-start justify-between gap-2 ${
                      isSelected
                        ? "bg-brand-50/70 border-l-4 border-brand-600 dark:bg-brand-500/10"
                        : "hover:bg-gray-50/70 border-l-4 border-transparent dark:hover:bg-gray-800/50"
                    }`}
                  >
                    <div>
                      <span className="text-xs font-mono font-semibold text-gray-400">
                        {unit.kode_unit}
                      </span>
                      <p className="text-sm font-bold text-gray-900 dark:text-white mt-0.5">
                        {unit.nama_unit}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {unit.kategori_area}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full border ${theme.badge}`}
                    >
                      {theme.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* PANEL KANAN: TAHAP 1 (INPUT CHECKLIST) & TAHAP 3 (4 KOMPONEN OUTPUT) */}
        <div
          className={`${
            isSingleUnitMode ? "lg:col-span-12" : "lg:col-span-8"
          } space-y-6`}
        >
          {/* ================================================================= */}
          {/* TAHAP 1: INPUT — CHECKLIST KONDISI BAHAYA (IF -> AND)             */}
          {/* ================================================================= */}
          <div className="rounded-2xl border border-gray-100 bg-white shadow-sm p-6 dark:border-gray-800 dark:bg-gray-900">
            <div className="pb-4 border-b border-gray-100 dark:border-gray-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-gray-900 text-white dark:bg-gray-700">
                  Tahap 1 • Input Kondisi Lapangan
                </span>
                <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200 dark:bg-teal-500/10 dark:text-teal-300 dark:border-teal-500/30">
                  {selectedUnit.kategori_area}
                </span>
              </div>
              <h3 className="text-lg md:text-xl font-bold text-gray-900 dark:text-white mt-2">
                {selectedUnit.kode_unit} — {selectedUnit.nama_unit}
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                Menampilkan <strong>{unitRules.all.length} daftar kondisi</strong>{" "}
                ({unitRules.specificCount} aturan spesifik{" "}
                {selectedUnit.nama_unit} + {unitRules.generalCount} aturan umum
                Semua Unit). Centang kondisi bahaya yang terlihat di ruangan.
              </p>
            </div>

            {/* Navigasi 5 Tab Dimensi Bahaya */}
            <div className="flex gap-2 overflow-x-auto py-3.5 border-b border-gray-100 dark:border-gray-800">
              {dimensiList.map((dim, idx) => {
                const countCheckedInDim = unitRules.all.filter(
                  (r) =>
                    Number(r.id_dimensi) === Number(dim.id) &&
                    checklistState[`${selectedUnit.id}_${r.id}`]?.isIfChecked
                ).length;

                return (
                  <button
                    key={dim.id}
                    type="button"
                    onClick={() => setActiveDimensiId(dim.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                      Number(activeDimensiId) === Number(dim.id)
                        ? "bg-brand-600 text-white shadow-sm"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
                    }`}
                  >
                    <span>
                      {idx + 1}. {dim.nama_dimensi}
                    </span>
                    {countCheckedInDim > 0 && (
                      <span className="bg-amber-400 text-gray-950 text-[10px] font-black px-1.5 py-0.2 rounded-full">
                        {countCheckedInDim}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Daftar Checklist Kondisi IF & AND */}
            <div className="divide-y divide-gray-100 dark:divide-gray-800 mt-2">
              {rulesInActiveTab.length === 0 ? (
                <p className="py-10 text-center text-xs text-gray-500">
                  Tidak ada daftar kondisi untuk dimensi bahaya ini pada unit
                  terpilih.
                </p>
              ) : (
                rulesInActiveTab.map((rule) => {
                  const key = `${selectedUnit.id}_${rule.id}`;
                  const itemState: ChecklistFactState = checklistState[key] || {
                    isIfChecked: false,
                    isAndChecked: false,
                    catatan: "",
                    fotoFile: null,
                  };
                  const hasAnd = Boolean(
                    rule.kondisi_and && rule.kondisi_and.trim() !== ""
                  );
                  const willFire =
                    itemState.isIfChecked &&
                    (!hasAnd || itemState.isAndChecked);

                  return (
                    <div
                      key={rule.id}
                      className={`py-4 px-3.5 rounded-xl my-1.5 transition-colors ${
                        willFire
                          ? "bg-red-50/70 border border-red-200 dark:bg-red-950/20 dark:border-red-800/60"
                          : itemState.isIfChecked
                            ? "bg-amber-50/60 border border-amber-200 dark:bg-amber-950/20 dark:border-amber-800/60"
                            : "hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                      }`}
                    >
                      {/* Checkbox 1: Kondisi Utama (IF) */}
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={isReadOnlyMode}
                          checked={itemState.isIfChecked}
                          onChange={() => handleToggleIf(rule)}
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                        />
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-mono font-bold text-gray-500">
                              {rule.kode_rule}
                            </span>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                              Kondisi Utama (IF)
                            </span>
                            {rule.id_unit === null ? (
                              <span className="text-[11px] text-gray-400">
                                • Umum Semua Unit
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-teal-600 dark:text-teal-400">
                                • Khusus {selectedUnit.nama_unit}
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-gray-900 dark:text-white mt-1">
                            {rule.kondisi_if}
                          </p>
                        </div>
                      </label>

                      {/* Checkbox 2: Kondisi Penyerta (AND) */}
                      {itemState.isIfChecked && (
                        <div className="mt-3 ml-7 pl-3.5 border-l-2 border-brand-500 space-y-3">
                          {hasAnd && (
                            <label className="flex items-start gap-3 p-3 rounded-xl bg-white border border-gray-200 cursor-pointer dark:bg-gray-800 dark:border-gray-700">
                              <input
                                type="checkbox"
                                disabled={isReadOnlyMode}
                                checked={itemState.isAndChecked}
                                onChange={() => handleToggleAnd(rule)}
                                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-red-600 focus:ring-red-500"
                              />
                              <div className="flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                                    Kondisi Penyerta (
                                    {rule.operator_logika || "AND"})
                                  </span>
                                  {willFire && (
                                    <span className="text-[11px] font-bold text-red-600 dark:text-red-400">
                                      ● Syarat Terpenuhi (Aturan Siap Menyala)
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs font-medium text-gray-800 dark:text-gray-200 mt-1">
                                  {rule.kondisi_and}
                                </p>
                              </div>
                            </label>
                          )}

                          {!isReadOnlyMode && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <input
                                type="text"
                                placeholder="Catatan lokasi/detail temuan (opsional)..."
                                value={itemState.catatan || ""}
                                onChange={(
                                  e: React.ChangeEvent<HTMLInputElement>
                                ) => handleCatatanChange(rule.id, e.target.value)}
                                className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                              />
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(
                                  e: React.ChangeEvent<HTMLInputElement>
                                ) =>
                                  handleFotoChange(
                                    rule.id,
                                    e.target.files?.[0] || null
                                  )
                                }
                                className="text-xs text-gray-600 dark:text-gray-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gray-200 file:text-gray-700 dark:file:bg-gray-700 dark:file:text-gray-200"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Tombol Utama "Proses Prediksi Risiko" */}
            {!isReadOnlyMode && (
              <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-gray-500 font-medium">
                  Fakta di Memori Kerja:{" "}
                  <strong>{workingMemoryStats.ifCount}</strong> kondisi
                  dicentang (
                  <strong className="text-red-600 dark:text-red-400">
                    {workingMemoryStats.readyFireCount} aturan siap menyala
                  </strong>
                  )
                </div>

                <button
                  type="button"
                  disabled={processing}
                  onClick={handleProsesPrediksiRisiko}
                  className="rounded-full bg-brand-600 px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-brand-500/20 hover:bg-brand-700 transition-all active:scale-95 disabled:opacity-50"
                >
                  {processing
                    ? "Memproses Mesin Inferensi..."
                    : "Proses Prediksi Risiko"}
                </button>
              </div>
            )}
          </div>

          {/* ================================================================= */}
          {/* TAHAP 3: OUTPUT — 4 KOMPONEN HASIL & MITIGASI BERJENJANG NIOSH    */}
          {/* ================================================================= */}
          {outputData && (
            <div className="space-y-6">
              {/* KOMPONEN OUTPUT 4: Pita Notifikasi Peringatan Dini (Early Warning) */}
              {outputData.inspection.is_early_warning && (
                <div className="p-4 rounded-2xl bg-red-600 text-white shadow-md border border-red-700 flex items-start gap-3">
                  <span className="px-2.5 py-0.5 text-xs font-black bg-white text-red-700 rounded-full shrink-0">
                    [!] PERINGATAN DINI
                  </span>
                  <div className="text-xs leading-relaxed">
                    <strong>
                      Unit {selectedUnit.nama_unit} berada pada Level{" "}
                      {outputData.inspection.status_risiko_akhir.toUpperCase()}
                    </strong>{" "}
                    (
                    {outputData.criticalAndHigh
                      .map(
                        (d) =>
                          d.relasi_detail_evaluasi_aturan_ke_aturan_k3
                            ?.kode_rule
                      )
                      .filter(Boolean)
                      .join(", ")}
                    ) — Membutuhkan tindak lanjut segera sesuai batas waktu
                    respons dan diteruskan ke Dashboard Komite K3RS &amp;
                    Direktur.
                  </div>
                </div>
              )}

              {/* KOMPONEN OUTPUT 1: Kartu Status Risiko Utama Unit Kerja */}
              {(() => {
                const heroTheme = getRiskTheme(
                  outputData.inspection.status_risiko_akhir
                );
                const kategoriAkhir =
                  outputData.inspection
                    .relasi_penilaian_resiko_ke_kategori_resiko;

                return (
                  <div
                    className={`rounded-2xl p-6 border shadow-sm ${heroTheme.heroCard}`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider opacity-90">
                          Tahap 3 • Hasil Prediksi Risiko Utama Unit Kerja
                        </span>
                        <h3 className="text-2xl font-black mt-1">
                          Status Unit {selectedUnit.nama_unit}:{" "}
                          {heroTheme.label}
                        </h3>
                        <p
                          className={`text-xs mt-1.5 font-medium ${heroTheme.heroSub}`}
                        >
                          <strong>Batas Waktu Respons:</strong>{" "}
                          {kategoriAkhir?.prioritas_respon
                            ? `${kategoriAkhir.prioritas_respon} — ${kategoriAkhir.makna_resiko || ""}`
                            : heroTheme.defaultWaktu}
                        </p>
                      </div>

                      <div className="bg-black/15 rounded-2xl px-5 py-3.5 text-right shrink-0">
                        <p className="text-[11px] uppercase font-semibold opacity-90">
                          Total Bahaya Terdeteksi
                        </p>
                        <p className="text-xl font-black">
                          {outputData.inspection.total_aturan_aktif} Aturan
                          Aktif
                        </p>
                        <p className="text-[11px] opacity-85">
                          dari 5 Dimensi (
                          {outputData.inspection.total_aturan_dievaluasi} aturan
                          dievaluasi)
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* KOMPONEN OUTPUT 2: Rincian Profil Risiko per 5 Dimensi Bahaya */}
              <div className="rounded-2xl border border-gray-100 bg-white shadow-sm p-6 dark:border-gray-800 dark:bg-gray-900">
                <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-3.5">
                  Profil Risiko per 5 Dimensi Bahaya
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {outputData.profilDimensi.map((item) => {
                    const dimTheme = getRiskTheme(item.level);
                    return (
                      <div
                        key={item.dimensi.id}
                        className={`p-3.5 rounded-xl border ${dimTheme.dimCard}`}
                      >
                        <p className="text-xs font-bold">
                          {item.dimensi.nama_dimensi}
                        </p>
                        <p className="text-xs font-black mt-1">{item.level}</p>
                        <p className="text-[11px] mt-1.5 opacity-90">
                          {item.firedRules.length === 0
                            ? "0 aturan aktif"
                            : `${item.firedRules.length} aturan aktif (${item.firedRules
                                .map(
                                  (r) =>
                                    r.relasi_detail_evaluasi_aturan_ke_aturan_k3
                                      ?.kode_rule
                                )
                                .filter(Boolean)
                                .join(", ")})`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* KOMPONEN OUTPUT 3: Tabel Instruksi Tindakan & Rekomendasi Mitigasi Berjenjang NIOSH */}
              <div className="rounded-2xl border border-gray-100 bg-white shadow-sm p-6 dark:border-gray-800 dark:bg-gray-900">
                <div className="mb-4">
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                    Instruksi Tindakan Langsung &amp; Rekomendasi Mitigasi
                    Berjenjang NIOSH
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Diurutkan berdasarkan efektivitas pengendalian NIOSH
                    (Eliminasi → Substitusi → Rekayasa Teknik → Administratif →
                    APD)
                  </p>
                </div>

                {outputData.sortedMitigasi.length === 0 ? (
                  <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-4 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-300">
                    Seluruh kondisi kerja pada{" "}
                    <strong>{selectedUnit.nama_unit}</strong> dalam keadaan
                    aman. Pertahankan kepatuhan SOP K3RS dan lakukan inspeksi
                    rutin sesuai jadwal.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-gray-600 dark:text-gray-400">
                      <thead className="bg-gray-50/80 border-b border-gray-100 text-gray-700 dark:bg-gray-800/50 dark:border-gray-700 dark:text-gray-300">
                        <tr>
                          <th className="px-4 py-3 font-bold">
                            Hierarki NIOSH
                          </th>
                          <th className="px-4 py-3 font-bold">
                            Aturan &amp; Level Risiko
                          </th>
                          <th className="px-4 py-3 font-bold">
                            Tindakan Langsung (THEN)
                          </th>
                          <th className="px-4 py-3 font-bold">
                            Mitigasi Jangka Panjang
                          </th>
                          <th className="px-4 py-3 font-bold">
                            Dasar Regulasi
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {outputData.sortedMitigasi.map((det) => {
                          const rule =
                            det.relasi_detail_evaluasi_aturan_ke_aturan_k3;
                          const katResiko =
                            det.relasi_detail_evaluasi_aturan_ke_kategori_resiko;
                          const niosh =
                            rule?.relasi_aturan_k3_ke_hierarki_niosh;
                          const riskBadge = getRiskTheme(
                            katResiko?.level_reisko
                          );

                          return (
                            <tr
                              key={det.id}
                              className="align-top hover:bg-gray-50/50 dark:hover:bg-gray-800/40"
                            >
                              <td className="px-4 py-3 font-bold text-teal-700 dark:text-teal-400 whitespace-nowrap">
                                {niosh?.urutan_efektivitas
                                  ? `${niosh.urutan_efektivitas}. `
                                  : ""}
                                {niosh?.nama_hierarki || "Pengendalian K3"}
                              </td>
                              <td className="px-4 py-3">
                                <span className="font-mono font-bold text-gray-900 dark:text-white block">
                                  {rule?.kode_rule}
                                </span>
                                <span
                                  className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${riskBadge.badge}`}
                                >
                                  {riskBadge.label}
                                </span>
                                <p className="text-gray-600 dark:text-gray-400 mt-1">
                                  {rule?.kondisi_if}
                                </p>
                              </td>
                              <td className="px-4 py-3 font-semibold text-gray-900 dark:text-gray-200">
                                {det.tindakan_then || "-"}
                              </td>
                              <td className="px-4 py-3 text-gray-700 dark:text-gray-300">
                                {det.rekomendasi_mitigasi || "-"}
                              </td>
                              <td className="px-4 py-3 text-gray-600 dark:text-gray-400 font-medium">
                                {det.dasar_regulasi || "-"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Panel Verifikasi Manajemen RS (Role "2") */}
                {isReadOnlyMode && (
                  <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-end gap-3">
                    {outputData.inspection.status_verifikasi ===
                    "disetujui" ? (
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3.5 py-2 rounded-xl border border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30">
                        ✓ Laporan telah diverifikasi oleh{" "}
                        {outputData.inspection.verifikator_nama ||
                          "Manajemen RS"}
                      </span>
                    ) : (
                      <>
                        <input
                          type="text"
                          placeholder="Catatan arahan Manajemen RS (opsional)..."
                          value={catatanVerifikasi}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                            setCatatanVerifikasi(e.target.value)
                          }
                          className="flex-1 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={processing}
                          onClick={handleVerifikasi}
                          className="rounded-full bg-amber-500 hover:bg-amber-600 px-5 py-2 text-xs font-bold text-white shadow-sm transition-all"
                        >
                          {processing
                            ? "Memproses..."
                            : "Verifikasi & Setujui Laporan Unit"}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}