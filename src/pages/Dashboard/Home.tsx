
import PageMeta from "../../components/common/PageMeta";

import PemeriksaanUnitPage from "../../components/dashboard/PemeriksaanUnit";
import { useAuth } from "../../context/AuthContext";

export default function Home() {
  // 2. Ambil data user yang sedang login
  const { user } = useAuth();

  // 3. Fungsi helper untuk mengecek hak akses (PIC Prolanis otomatis True)
  const hasAccess = (allowedRoles: number[]) => {
    if (!user) return false;
    //if (user.role === 6) return true; // 6 = PIC Prolanis / Superadmin
    return allowedRoles.includes(user.role);
  };
  return (
    <>
      <PageMeta
        title="Dashboard | Smart-PROLANIS"
        description="Dashboard utama sistem Smart-PROLANIS"
      />
      <div className="grid grid-cols-12 gap-4 md:gap-6">

        {hasAccess([3]) && (
          <div className="col-span-12">
            <PemeriksaanUnitPage />
          </div>
        )}

        {hasAccess([1]) && (
          <div className="col-span-12">
            <PemeriksaanUnitPage />
          </div>
        )}

        {hasAccess([4]) && (
          <div className="col-span-12">
            <PemeriksaanUnitPage />
          </div>
        )}
      
      </div>
    </>
  );
}
