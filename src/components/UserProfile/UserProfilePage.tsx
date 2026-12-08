import React, { useState, useEffect, useRef, useMemo } from "react";
import Swal from "sweetalert2";
import api from "../../services/api";

// ============================================================================
// INTERFACES (Selaras dengan Tabel `users` SIPROTEK)
// ============================================================================

interface UnitKerjaInfo {
  id: number;
  kode_unit: string;
  nama_unit: string;
  kategori_area?: string;
}

interface UserProfileData {
  id: number;
  id_pengguna: string;
  id_unit: number | null;
  nama_lengkap: string;
  role: string | number;
  jenis_profesi?: string | null;
  masa_kerja?: string | null;
  status_aktif?: boolean | number;
  avatar?: string | null;
  avatar_url?: string | null;
  unit_kerja?: UnitKerjaInfo | null;
}

// ============================================================================
// HELPER ROLE, INISIAL & KEKUATAN PASSWORD
// ============================================================================

const getRoleMeta = (roleId?: string | number) => {
  switch (String(roleId)) {
    case "1":
      return {
        label: "Super Admin K3",
        badge:
          "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-500/20 dark:text-blue-300 dark:border-blue-500/30",
      };
    case "2":
      return {
        label: "Manajemen RS",
        badge:
          "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30",
      };
    case "3":
      return {
        label: "Komite K3 RS",
        badge:
          "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-500/30",
      };
    case "4":
      return {
        label: "Nakes / Staf Unit",
        badge:
          "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30",
      };
    default:
      return {
        label: "Pengguna SIPROTEK",
        badge:
          "bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700",
      };
  }
};

const getInitials = (name?: string): string => {
  if (!name) return "US";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const evaluatePasswordStrength = (pwd: string) => {
  const checks = {
    minLength: pwd.length >= 8,
    hasUpperAndLower: /[a-z]/.test(pwd) && /[A-Z]/.test(pwd),
    hasNumber: /\d/.test(pwd),
    hasSymbol: /[^A-Za-z0-9]/.test(pwd),
  };

  const score = Object.values(checks).filter(Boolean).length;

  if (!pwd) {
    return {
      score: 0,
      label: "Belum diisi",
      barColor: "bg-gray-200 dark:bg-gray-700",
      textColor: "text-gray-400",
      checks,
    };
  }
  if (score <= 1) {
    return {
      score: 1,
      label: "Lemah",
      barColor: "bg-red-500",
      textColor: "text-red-600 dark:text-red-400",
      checks,
    };
  }
  if (score === 2) {
    return {
      score: 2,
      label: "Cukup",
      barColor: "bg-amber-500",
      textColor: "text-amber-600 dark:text-amber-400",
      checks,
    };
  }
  if (score === 3) {
    return {
      score: 3,
      label: "Kuat",
      barColor: "bg-teal-500",
      textColor: "text-teal-600 dark:text-teal-400",
      checks,
    };
  }
  return {
    score: 4,
    label: "Sangat Kuat",
    barColor: "bg-emerald-600",
    textColor: "text-emerald-600 dark:text-emerald-400",
    checks,
  };
};

// ============================================================================
// KOMPONEN HALAMAN PROFIL PENGGUNA
// ============================================================================

export default function UserProfilePage(): React.ReactElement {
  const [loading, setLoading] = useState<boolean>(true);
  const [savingProfile, setSavingProfile] = useState<boolean>(false);
  const [savingPassword, setSavingPassword] = useState<boolean>(false);

  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [namaLengkap, setNamaLengkap] = useState<string>("");
  const [jenisProfesi, setJenisProfesi] = useState<string>("");

  // State Foto Profil
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [removeAvatarFlag, setRemoveAvatarFlag] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // State Ubah Password
  const [currentPassword, setCurrentPassword] = useState<string>("");
  const [newPassword, setNewPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [showCurrentPwd, setShowCurrentPwd] = useState<boolean>(false);
  const [showNewPwd, setShowNewPwd] = useState<boolean>(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState<boolean>(false);

  const fetchProfile = async (): Promise<void> => {
    setLoading(true);
    try {
      const response = await api.get("/profile");
      const userData: UserProfileData = response.data.data || response.data;

      setProfile(userData);
      setNamaLengkap(userData.nama_lengkap || "");
      setJenisProfesi(userData.jenis_profesi || "");
      setAvatarPreview(userData.avatar_url || null);
      setAvatarFile(null);
      setRemoveAvatarFlag(false);
    } catch {
      // Fallback ke data sesi lokal jika endpoint belum diakses
      const rawLocal = localStorage.getItem("user");
      if (rawLocal) {
        const parsed = JSON.parse(rawLocal) as UserProfileData;
        setProfile(parsed);
        setNamaLengkap(parsed.nama_lengkap || "");
        setJenisProfesi(parsed.jenis_profesi || "");
        setAvatarPreview(
          parsed.avatar_url ||
            (parsed.avatar
              ? `http://localhost:8000/storage/${parsed.avatar}`
              : null)
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchProfile();
  }, []);

  // Bersihkan ObjectURL saat preview diganti/unmount
  useEffect(() => {
    return () => {
      if (avatarPreview && avatarPreview.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  const handleSelectAvatarFile = (file?: File | null): void => {
    if (!file) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      Swal.fire(
        "Format Tidak Didukung",
        "Gunakan gambar berformat JPG, PNG, atau WEBP.",
        "warning"
      );
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      Swal.fire(
        "Ukuran Terlalu Besar",
        "Ukuran maksimal foto profil adalah 2 MB.",
        "warning"
      );
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setAvatarFile(file);
    setAvatarPreview(previewUrl);
    setRemoveAvatarFlag(false);
  };

  const handleRemoveAvatar = (): void => {
    setAvatarFile(null);
    setAvatarPreview(null);
    setRemoveAvatarFlag(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSaveProfileAndAvatar = async (
    e: React.FormEvent
  ): Promise<void> => {
    e.preventDefault();
    if (!namaLengkap.trim()) {
      Swal.fire("Validasi", "Nama lengkap tidak boleh kosong.", "warning");
      return;
    }

    const formData = new FormData();
    formData.append("nama_lengkap", namaLengkap.trim());
    formData.append("jenis_profesi", jenisProfesi.trim());
    if (avatarFile) {
      formData.append("avatar", avatarFile);
    }
    if (removeAvatarFlag) {
      formData.append("remove_avatar", "1");
    }

    setSavingProfile(true);
    try {
      const response = await api.post("/profile/update", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const updated: UserProfileData = response.data.data;
      setProfile(updated);
      setAvatarFile(null);
      setRemoveAvatarFlag(false);
      setAvatarPreview(updated.avatar_url || null);

      // Sinkronkan ke localStorage agar header/sidebar ikut ter-update
      const rawLocal = localStorage.getItem("user");
      if (rawLocal) {
        const merged = { ...JSON.parse(rawLocal), ...updated };
        localStorage.setItem("user", JSON.stringify(merged));
        window.dispatchEvent(new Event("user-profile-updated"));
      }

      Swal.fire({
        icon: "success",
        title: "Profil Diperbarui!",
        text: "Foto profil dan data akun berhasil disimpan.",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (error: any) {
      console.error(error);
      Swal.fire(
        "Gagal Menyimpan",
        error?.response?.data?.message ||
          "Terjadi kesalahan saat memperbarui profil.",
        "error"
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const passwordStrength = useMemo(
    () => evaluatePasswordStrength(newPassword),
    [newPassword]
  );

  const isPasswordMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;

  const handleUpdatePassword = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();

    if (!currentPassword || !newPassword || !confirmPassword) {
      Swal.fire(
        "Data Belum Lengkap",
        "Harap isi password saat ini, password baru, dan konfirmasi password.",
        "warning"
      );
      return;
    }

    if (newPassword.length < 8) {
      Swal.fire(
        "Password Terlalu Pendek",
        "Password baru minimal terdiri dari 8 karakter.",
        "warning"
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      Swal.fire(
        "Konfirmasi Tidak Cocok",
        "Password baru dan konfirmasi password harus sama.",
        "warning"
      );
      return;
    }

    setSavingPassword(true);
    try {
      await api.put("/profile/password", {
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      });

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      Swal.fire({
        icon: "success",
        title: "Password Berhasil Diubah!",
        text: "Gunakan password baru Anda pada sesi login berikutnya.",
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (error: any) {
      console.error(error);
      Swal.fire(
        "Gagal Mengubah Password",
        error?.response?.data?.message ||
          "Password saat ini tidak sesuai atau terjadi kendala server.",
        "error"
      );
    } finally {
      setSavingPassword(false);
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
        <p className="text-sm font-semibold">Memuat profil pengguna...</p>
      </div>
    );
  }

  const roleMeta = getRoleMeta(profile?.role);
  const hasUnsavedAvatarChange = Boolean(avatarFile) || removeAvatarFlag;

  return (
    <div className="space-y-6 mt-6 pb-12 max-w-6xl mx-auto">
      {/* =================================================================== */}
      {/* ZONA 1: HERO PROFILE BANNER & AVATAR UPLOADER                       */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-gray-100 bg-white shadow-sm overflow-hidden dark:border-gray-800 dark:bg-gray-900">
        {/* Gradient Cover */}
        <div className="h-36 sm:h-44 bg-gradient-to-r from-brand-600 via-teal-600 to-cyan-700 relative overflow-hidden">
          <div className="pointer-events-none absolute -right-10 -top-10 h-52 w-52 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute left-1/4 -bottom-16 h-44 w-44 rounded-full bg-black/10 blur-2xl" />
          <div className="absolute top-4 right-5 hidden sm:flex items-center gap-2 rounded-full bg-black/20 backdrop-blur-xs px-3.5 py-1 text-[11px] font-semibold text-white/90">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            Akun Aktif • SIPROTEK K3RS
          </div>
        </div>

        {/* Konten Profil Utama */}
        <div className="px-6 pb-6 sm:px-8 sm:pb-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 -mt-14 sm:-mt-16 relative z-10">
            {/* Avatar Interaktif (Klik / Drag & Drop) */}
            <div className="flex flex-col sm:flex-row sm:items-end gap-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleSelectAvatarFile(e.dataTransfer.files?.[0]);
                }}
                className={`relative group h-28 w-28 sm:h-32 sm:w-32 rounded-3xl p-1.5 bg-white dark:bg-gray-900 shadow-lg transition-transform ${
                  isDragging ? "scale-105 ring-4 ring-brand-500/40" : ""
                }`}
              >
                <div
                  onClick={() => fileInputRef.current?.click()}
                  title="Klik atau seret foto ke sini untuk mengganti foto profil"
                  className="h-full w-full rounded-2xl overflow-hidden bg-gradient-to-br from-brand-500 to-teal-600 flex items-center justify-center cursor-pointer relative"
                >
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt={profile?.nama_lengkap || "Foto Profil"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-3xl sm:text-4xl font-black text-white tracking-wider select-none">
                      {getInitials(namaLengkap || profile?.nama_lengkap)}
                    </span>
                  )}

                  {/* Overlay Hover */}
                  <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[11px] font-bold gap-1">
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                    </svg>
                    <span>Ganti Foto</span>
                  </div>
                </div>

                {/* Tombol Floating Kamera */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Pilih Foto Profil"
                  className="absolute -bottom-2 -right-2 h-9 w-9 rounded-xl bg-brand-600 hover:bg-brand-700 text-white shadow-md border-2 border-white dark:border-gray-900 flex items-center justify-center transition-transform active:scale-95"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) =>
                    handleSelectAvatarFile(e.target.files?.[0] || null)
                  }
                  className="hidden"
                />
              </div>

              {/* Nama, Role & Unit Kerja */}
              <div className="pt-1 sm:pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider border ${roleMeta.badge}`}
                  >
                    {roleMeta.label}
                  </span>
                  <span className="text-xs font-mono font-bold text-gray-500 dark:text-gray-400">
                    ID: {profile?.id_pengguna || "-"}
                  </span>
                </div>

                <h1 className="text-2xl font-black text-gray-900 dark:text-white mt-1.5">
                  {namaLengkap || profile?.nama_lengkap}
                </h1>

                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                  {jenisProfesi || profile?.jenis_profesi || "Tenaga Kesehatan / Staf RS"}
                  {profile?.unit_kerja
                    ? ` • ${profile.unit_kerja.nama_unit} (${profile.unit_kerja.kode_unit})`
                    : ""}
                </p>
              </div>
            </div>

            {/* Kontrol Aksi Foto Profil */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 px-3.5 py-2 text-xs font-bold text-gray-700 transition-colors dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
              >
                Pilih Foto Baru
              </button>

              {avatarPreview && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className="rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 px-3.5 py-2 text-xs font-bold text-red-600 transition-colors dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400"
                >
                  Hapus Foto
                </button>
              )}
            </div>
          </div>

          {hasUnsavedAvatarChange && (
            <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300 flex items-center justify-between gap-3">
              <span>
                Perubahan foto profil belum disimpan. Klik{" "}
                <strong>Simpan Perubahan Profil</strong> di bawah untuk
                menerapkannya.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* ZONA 2: GRID PENGATURAN PROFIL & KEAMANAN PASSWORD                  */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* KOLOM KIRI (6 Kolom): Informasi Akun & Foto Profil */}
        <form
          onSubmit={handleSaveProfileAndAvatar}
          className="lg:col-span-6 rounded-3xl border border-gray-100 bg-white p-6 sm:p-7 shadow-sm dark:border-gray-800 dark:bg-gray-900 space-y-5"
        >
          <div className="pb-4 border-b border-gray-100 dark:border-gray-800">
            <h2 className="text-base font-bold text-gray-900 dark:text-white">
              Informasi Profil &amp; Foto Akun
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Perbarui identitas tampilan serta foto profil akun SIPROTEK Anda
              (JPG/PNG/WEBP, maks. 2 MB).
            </p>
          </div>

          <div className="space-y-4">
            {/* Field Read-Only: ID Pengguna & Unit Kerja */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-1.5">
                  ID Pengguna / NIP
                </label>
                <input
                  type="text"
                  readOnly
                  value={profile?.id_pengguna || "-"}
                  className="w-full rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2.5 text-sm font-mono font-bold text-gray-600 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-400 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-1.5">
                  Unit Kerja Penugasan
                </label>
                <input
                  type="text"
                  readOnly
                  value={
                    profile?.unit_kerja
                      ? `${profile.unit_kerja.nama_unit} (${profile.unit_kerja.kode_unit})`
                      : "Semua Unit / Manajemen"
                  }
                  className="w-full rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2.5 text-sm font-semibold text-gray-600 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-400 cursor-not-allowed"
                />
              </div>
            </div>

            {/* Field Editable: Nama Lengkap */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 mb-1.5">
                Nama Lengkap &amp; Gelar <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={namaLengkap}
                onChange={(e) => setNamaLengkap(e.target.value)}
                placeholder="Masukkan nama lengkap beserta gelar..."
                className="w-full rounded-xl border border-gray-200 bg-gray-50/60 px-3.5 py-2.5 text-sm font-medium text-gray-900 focus:border-brand-500 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
            </div>

            {/* Field Editable: Jenis Profesi */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 mb-1.5">
                  Jenis Profesi / Jabatan
                </label>
                <input
                  type="text"
                  value={jenisProfesi}
                  onChange={(e) => setJenisProfesi(e.target.value)}
                  placeholder="Contoh: Perawat IGD / Analis Lab"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50/60 px-3.5 py-2.5 text-sm font-medium text-gray-900 focus:border-brand-500 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-1.5">
                  Masa Kerja
                </label>
                <input
                  type="text"
                  readOnly
                  value={profile?.masa_kerja || "-"}
                  className="w-full rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2.5 text-sm font-medium text-gray-600 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-400 cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 dark:border-gray-800 flex items-center justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-xl bg-brand-600 hover:bg-brand-700 px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md shadow-brand-500/20 transition-all active:scale-95 disabled:opacity-50"
            >
              {savingProfile ? "Menyimpan..." : "Simpan Perubahan Profil"}
            </button>
          </div>
        </form>

        {/* KOLOM KANAN (6 Kolom): Ubah Password & Keamanan Akun */}
        <form
          onSubmit={handleUpdatePassword}
          className="lg:col-span-6 rounded-3xl border border-gray-100 bg-white p-6 sm:p-7 shadow-sm dark:border-gray-800 dark:bg-gray-900 space-y-5"
        >
          <div className="pb-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                Keamanan &amp; Ganti Password
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Gunakan kombinasi huruf besar, kecil, angka, dan simbol untuk
                melindungi akun Anda.
              </p>
            </div>
            <span className="h-9 w-9 rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400 flex items-center justify-center shrink-0">
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                />
              </svg>
            </span>
          </div>

          <div className="space-y-4">
            {/* Password Saat Ini */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 mb-1.5">
                Password Saat Ini <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showCurrentPwd ? "text" : "password"}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Masukkan password lama Anda..."
                  className="w-full rounded-xl border border-gray-200 bg-gray-50/60 pl-3.5 pr-11 py-2.5 text-sm text-gray-900 focus:border-brand-500 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPwd((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan password saat ini"
                  className="absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  {showCurrentPwd ? (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {/* Password Baru */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 mb-1.5">
                Password Baru <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showNewPwd ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 8 karakter..."
                  className="w-full rounded-xl border border-gray-200 bg-gray-50/60 pl-3.5 pr-11 py-2.5 text-sm text-gray-900 focus:border-brand-500 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPwd((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan password baru"
                  className="absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  {showNewPwd ? (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>

              {/* Indikator Kekuatan Password */}
              <div className="mt-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-gray-400 font-medium">
                    Kekuatan Password:
                  </span>
                  <span className={`font-bold ${passwordStrength.textColor}`}>
                    {passwordStrength.label}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-1.5 rounded-full transition-colors ${
                        passwordStrength.score >= step
                          ? passwordStrength.barColor
                          : "bg-gray-100 dark:bg-gray-800"
                      }`}
                    />
                  ))}
                </div>

                {/* Checklist Kriteria Sandi */}
                <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                  <span
                    className={
                      passwordStrength.checks.minLength
                        ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                        : "text-gray-400"
                    }
                  >
                    {passwordStrength.checks.minLength ? "✓" : "•"} Minimal 8
                    karakter
                  </span>
                  <span
                    className={
                      passwordStrength.checks.hasUpperAndLower
                        ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                        : "text-gray-400"
                    }
                  >
                    {passwordStrength.checks.hasUpperAndLower ? "✓" : "•"}{" "}
                    Huruf besar &amp; kecil
                  </span>
                  <span
                    className={
                      passwordStrength.checks.hasNumber
                        ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                        : "text-gray-400"
                    }
                  >
                    {passwordStrength.checks.hasNumber ? "✓" : "•"} Mengandung
                    angka
                  </span>
                  <span
                    className={
                      passwordStrength.checks.hasSymbol
                        ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                        : "text-gray-400"
                    }
                  >
                    {passwordStrength.checks.hasSymbol ? "✓" : "•"} Simbol
                    (!@#$)
                  </span>
                </div>
              </div>
            </div>

            {/* Konfirmasi Password Baru */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 mb-1.5">
                Konfirmasi Password Baru <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showConfirmPwd ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang password baru..."
                  className="w-full rounded-xl border border-gray-200 bg-gray-50/60 pl-3.5 pr-11 py-2.5 text-sm text-gray-900 focus:border-brand-500 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPwd((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan konfirmasi password"
                  className="absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  {showConfirmPwd ? (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>

              {confirmPassword.length > 0 && (
                <p
                  className={`text-[11px] font-semibold mt-1.5 ${
                    isPasswordMatch
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-red-600 dark:text-red-400"
                  }`}
                >
                  {isPasswordMatch
                    ? "✓ Konfirmasi password sudah cocok"
                    : "✕ Konfirmasi password belum sama dengan password baru"}
                </p>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 dark:border-gray-800 flex items-center justify-end">
            <button
              type="submit"
              disabled={savingPassword}
              className="rounded-xl bg-gray-900 hover:bg-gray-800 dark:bg-teal-600 dark:hover:bg-teal-700 px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition-all active:scale-95 disabled:opacity-50"
            >
              {savingPassword ? "Memperbarui..." : "Ubah Password"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}