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
  status_resiko_akhir?: string;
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
  relasi_penilaian_resiko_ke_detail_input_fakta?: DetailInputFakta[];
}

interface ChecklistFactState {
  isIfChecked: boolean;
  isAndChecked: boolean;
  catatan: string;
  fotoFile: File | null;
}

// ============================================================================
// FUNGSI BANTUAN ROLE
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

// ============================================================================
// KOMPONEN UTAMA FORM PEMERIKSAAN UNIT
// ============================================================================

export default function PemeriksaanUnitPage(): React.ReactElement {
  const [loading, setLoading] = useState<boolean>(true);
  const [processing, setProcessing] = useState<boolean>(false);

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [units, setUnits] = useState<UnitKerja[]>([]);
  const [dimensiList, setDimensiList] = useState<DimensiBahaya[]>([]);
  const [aturanList, setAturanList] = useState<AturanK3[]>([]);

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

  const fetchInitData = async (): Promise<void> => {
    setLoading(true);
    try {
      const response = await api.get("/pemeriksaan-unit/init");
      const data = response.data.data || response.data;

      setCurrentUser(data.user);
      setUnits(data.units || []);
      setDimensiList(data.dimensi || []);
      setAturanList(data.aturan || []);

      if (data.units?.length > 0) {
        setSelectedUnitId(data.units[0].id);
      }
      if (data.dimensi?.length > 0) {
        setActiveDimensiId(data.dimensi[0].id);
      }

      // Pulihkan fakta input terakhir agar siap untuk inspeksi ulang (re-assessment)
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

      const alertResult = await Swal.fire({
        icon: hasil.is_early_warning ? "warning" : "success",
        title: "Pemeriksaan & Prediksi Selesai!",
        html: `Hasil untuk <b>${selectedUnit.nama_unit}</b>: Level Risiko <b>${hasil.status_risiko_akhir.toUpperCase()}</b> (${hasil.total_aturan_aktif} aturan aktif).`,
        showCancelButton: true,
        confirmButtonColor: "#0d9488",
        cancelButtonColor: "#6b7280",
        confirmButtonText: "Lihat Hasil di Dashboard →",
        cancelButtonText: "Tetap di Form",
        reverseButtons: true,
      });

      if (alertResult.isConfirmed) {
        window.location.assign("/");
      }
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
    <div className="space-y-6 mt-8 pb-10">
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
            Centang kondisi bahaya yang ditemukan di lapangan untuk diproses
            oleh mesin inferensi.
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

      {/* GRID UTAMA FORM PEMERIKSAAN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* PANEL KIRI: Pemilih Unit Kerja (Hanya tampil jika user memegang > 1 unit) */}
        {!isSingleUnitMode && (
          <div className="lg:col-span-4 rounded-2xl border border-gray-100 bg-white shadow-sm overflow-hidden dark:border-gray-800 dark:bg-gray-900">
            <div className="p-4 border-b border-gray-100 bg-gray-50/80 dark:border-gray-800 dark:bg-gray-800/50 space-y-3">
              <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                Pilih Unit Kerja ({filteredUnits.length})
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

                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => setSelectedUnitId(unit.id)}
                    className={`w-full text-left p-4 transition-colors block ${
                      isSelected
                        ? "bg-brand-50/70 border-l-4 border-brand-600 dark:bg-brand-500/10"
                        : "hover:bg-gray-50/70 border-l-4 border-transparent dark:hover:bg-gray-800/50"
                    }`}
                  >
                    <span className="text-xs font-mono font-semibold text-gray-400">
                      {unit.kode_unit}
                    </span>
                    <p className="text-sm font-bold text-gray-900 dark:text-white mt-0.5">
                      {unit.nama_unit}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {unit.kategori_area}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* PANEL KANAN: FORM CHECKLIST KONDISI BAHAYA (IF -> AND) */}
        <div
          className={`${
            isSingleUnitMode ? "lg:col-span-12" : "lg:col-span-8"
          }`}
        >
          <div className="rounded-2xl border border-gray-100 bg-white shadow-sm p-6 dark:border-gray-800 dark:bg-gray-900">
            <div className="pb-4 border-b border-gray-100 dark:border-gray-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-gray-900 text-white dark:bg-gray-700">
                  Checklist Kondisi Lapangan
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
                              {/* <input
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
                              /> */}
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
        </div>
      </div>
    </div>
  );
}