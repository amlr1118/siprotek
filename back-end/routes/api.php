<?php



use App\Http\Controllers\AturanK3Controller;
use App\Http\Controllers\DashboardK3RSController;
use App\Http\Controllers\DimensiBahayaController;
use App\Http\Controllers\HierarkiNioshController;
use App\Http\Controllers\KategoriResikoController;
use App\Http\Controllers\LoginController;
use App\Http\Controllers\PemeriksaanUnitController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\UnitKerjaController;


use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "api" middleware group. Make something great!
|
*/

//Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
//    return $request->user();
//});

Route::post('/login', [LoginController::class, 'login']);


Route::middleware(['auth:sanctum'])->group(function () {

    //bisa di akses oleh semua role
    Route::get('/user', function (Request $request) {
        return $request->user(); // INI YANG BENAR;
    });
    Route::post('/logout', [LoginController::class, 'logout']);

    Route::middleware('role:1')->group(function () {
        //Hanya bisa di akses PIC Prolanis
        // CRUD Unit Kerja
        Route::get('/unit-kerja', [UnitKerjaController::class, 'index']);
        Route::post('/simpan-unit-kerja', [UnitKerjaController::class, 'simpanDataUnitKerja']);
        Route::put('/update-unit-kerja/{id}', [UnitKerjaController::class, 'updateDataUnitKerja']);
        Route::delete('/hapus-unit-kerja/{id}', [UnitKerjaController::class, 'hapusDataUnitKerja']);

        //CRUD Dimensi Bahaya
        Route::get('/dimensi-bahaya', [DimensiBahayaController::class, 'index']);
        Route::post('/simpan-dimensi-bahaya', [DimensiBahayaController::class, 'simpanDataDimensiBahaya']);
        Route::put('/update-dimensi-bahaya/{id}', [DimensiBahayaController::class, 'updateDataDimensiBahaya']);
        Route::delete('/hapus-dimensi-bahaya/{id}', [DimensiBahayaController::class, 'hapusDataDimensiBahaya']);

        //CRUD Kategori Resiko
        Route::get('/kategori-resiko', [KategoriResikoController::class, 'index']);
        Route::post('/simpan-kategori-resiko', [KategoriResikoController::class, 'simpanDataKategoriResiko']);
        Route::put('/update-kategori-resiko/{id}', [KategoriResikoController::class, 'updateDataKategoriResiko']);
        Route::delete('/hapus-kategori-resiko/{id}', [KategoriResikoController::class, 'hapusDataKategoriResiko']);

        //CRUD Hierarki Niosh
        Route::get('/hierarki-niosh', [HierarkiNioshController::class, 'index']);
        Route::post('/simpan-hierarki-niosh', [HierarkiNioshController::class, 'simpanDataHierarkiNiosh']);
        Route::put('/update-hierarki-niosh/{id}', [HierarkiNioshController::class, 'updateDataHierarkiNiosh']);
        Route::delete('/hapus-hierarki-niosh/{id}', [HierarkiNioshController::class, 'hapusDataHierarkiNiosh']);

        //API Aturan K3
        Route::get('/aturan-k3', [AturanK3Controller::class, 'index']);
        Route::post('/simpan-aturan-k3', [AturanK3Controller::class, 'simpanDataAturanK3']);
        Route::put('/update-aturan-k3/{id}', [AturanK3Controller::class, 'updateDataAturanK3']);
        Route::patch('/toggle-status-aturan-k3/{id}', [AturanK3Controller::class, 'toggleStatusAturanK3']);
        Route::delete('/hapus-aturan-k3/{id}', [AturanK3Controller::class, 'hapusDataAturanK3']);

        Route::put('/update-pengguna/{id}', [LoginController::class, 'updateDataPengguna']);
        Route::delete('/hapus-pengguna/{id}', [LoginController::class, 'hapusDataPengguna']);
        Route::post('/register', [LoginController::class, 'register']);
        Route::put('/users/{id}', [LoginController::class, 'update']);
        Route::delete('/users/{id}', [LoginController::class, 'destroy']);
    });


    Route::middleware('role:1,2,3,4')->prefix('pemeriksaan-unit')->group(function () {
        Route::get('/init', [PemeriksaanUnitController::class, 'init']);
        Route::post('/proses', [PemeriksaanUnitController::class, 'prosesPrediksi']);
        Route::patch('/{id}/verifikasi', [PemeriksaanUnitController::class, 'verifikasi']);
    });

    Route::middleware('role:1,2,3,4')->group(function () {
        Route::get('/dashboard-k3rs', [DashboardK3RSController::class, 'index']);
        Route::patch('/dashboard-k3rs/mitigasi/{id}/status', [DashboardK3RSController::class, 'updateStatusMitigasi']);
        Route::patch('/dashboard-k3rs/penilaian/{id}/verifikasi', [DashboardK3RSController::class, 'verifikasiLaporan']);
        Route::get('/profile', [ProfileController::class, 'show']);
        Route::post('/profile/update', [ProfileController::class, 'updateProfile']);
        Route::put('/profile/password', [ProfileController::class, 'updatePassword']);
    });




    Route::middleware('role:1,2,3,4')->group(function () {
        Route::get('/pengguna', [LoginController::class, 'index']);
    });


});
