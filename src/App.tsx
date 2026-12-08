import { BrowserRouter as Router, Routes, Route } from "react-router-dom"; // Pastikan import dari react-router-dom
import SignIn from "./pages/AuthPages/SignIn";
import NotFound from "./pages/OtherPage/NotFound";
import PenggunaComponent from "./components/master-data/PenggunaComponent";
import UnitKerjaComponent from "./components/master-data/DataUnitKerja";
import DimensiBahayaComponent from "./components/master-data/DimensiBahayaComponent";
import KategoriResikoComponent from "./components/master-data/KategoriResikoComponent";
import HierarkiNioshComponent from "./components/master-data/HierarkiNioshComponent";
import AturanK3Component from "./components/master-data/AturanK3Component";
import PemeriksaanUnitPage from "./components/dashboard/PemeriksaanUnit";
import UserProfilePage from "./components/UserProfile/UserProfilePage";
import AppLayout from "./layout/AppLayout";
import { ScrollToTop } from "./components/common/ScrollToTop";
import Home from "./pages/Dashboard/Home";

import PrivateRoute from "./components/route/PrivateRoutes";
import PublicRoute from "./components/route/PublicRoutes";


export default function App() {
  return (
    <>
      <Router>
        <ScrollToTop />
        <Routes>
          {/* Dashboard Layout */}
          <Route element={<AppLayout />}>
            {/* Rute Global (Semua yang login bisa akses) */}
            <Route
              index
              path="/"
              element={
                <PrivateRoute>
                  <Home />
                </PrivateRoute>
              }
            />

            {/* RUTE TERBATAS: Hanya Administrasi (5) dan PIC (6) yang bisa Kelola Pengguna */}
            
            <Route
              path="/pemeriksaan-unit"
              element={
                <PrivateRoute allowedRoles={[1,2,3,4]}>
                  <PemeriksaanUnitPage />
                </PrivateRoute>
              }
            />
            
            <Route
              path="/pengguna"
              element={
                <PrivateRoute allowedRoles={[1]}>
                  <PenggunaComponent />
                </PrivateRoute>
              }
            />

            <Route
              path="/unit-kerja"
              element={
                <PrivateRoute allowedRoles={[1]}>
                  <UnitKerjaComponent />
                </PrivateRoute>
              }
            />

            <Route
              path="/dimensi-bahaya"
              element={
                <PrivateRoute allowedRoles={[1]}>
                  <DimensiBahayaComponent />
                </PrivateRoute>
              }
            />

            <Route
              path="/kategori-resiko"
              element={
                <PrivateRoute allowedRoles={[1]}>
                  <KategoriResikoComponent />
                </PrivateRoute>
              }
            />

            <Route
              path="/hierarki-niosh"
              element={
                <PrivateRoute allowedRoles={[1]}>
                  <HierarkiNioshComponent />
                </PrivateRoute>
              }
            />

            <Route
              path="/aturan-k3"
              element={
                <PrivateRoute allowedRoles={[1]}>
                  <AturanK3Component />
                </PrivateRoute>
              }
            />

            <Route
              path="/profile"
              element={
                <PrivateRoute allowedRoles={[1,2,3,4]}>
                  <UserProfilePage />
                </PrivateRoute>
              }
            />
          </Route>

          {/* Login Route (Public) */}
          <Route
            path="/login"
            element={
              <PublicRoute>
                <SignIn />
              </PublicRoute>
            }
          />

          {/* Fallback Route */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Router>
    </>
  );
}
