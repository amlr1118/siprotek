<?php

namespace App\Http\Controllers;

use App\Models\LogAktivitasModel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;

class ProfileController extends Controller
{
    private function formatUserResponse($user): array
    {
        if (method_exists($user, 'unitKerja')) {
            $user->loadMissing('unitKerja:id,kode_unit,nama_unit,kategori_area');
        }

        $rawAvatar = $user->avatar ?? null;
        $cleanPath = $rawAvatar
            ? preg_replace('#^/?storage/#', '', ltrim((string) $rawAvatar, '/'))
            : null;
        $avatarUrl = $cleanPath
            ? (str_starts_with($cleanPath, 'http')
                ? $cleanPath
                : asset('storage/' . $cleanPath))
            : null;

        return [
            'id' => $user->id,
            'id_pengguna' => $user->id_pengguna,
            'id_unit' => $user->id_unit,
            'nama_lengkap' => $user->nama_lengkap,
            'role' => (string) $user->role,
            'jenis_profesi' => $user->jenis_profesi,
            'masa_kerja' => $user->masa_kerja,
            'status_aktif' => $user->status_aktif,
            'avatar' => $cleanPath,
            'avatar_url' => $avatarUrl,
            'unit_kerja' => $user->unitKerja ?? null,
        ];
    }

    public function show(Request $request)
    {
        return response()->json([
            'data' => $this->formatUserResponse($request->user()),
        ]);
    }

    public function updateProfile(Request $request)
    {
        $user = $request->user();

        $validated = $request->validate([
            'nama_lengkap' => 'required|string|max:150',
            'jenis_profesi' => 'nullable|string|max:100',
            'avatar' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
            'remove_avatar' => 'nullable|boolean',
        ]);

        $userCols = Schema::getColumnListing('users');
        $payload = [
            'nama_lengkap' => $validated['nama_lengkap'],
        ];

        if (in_array('jenis_profesi', $userCols, true)) {
            $payload['jenis_profesi'] = $validated['jenis_profesi'] ?? null;
        }

        if (in_array('avatar', $userCols, true)) {
            $oldPath = $user->avatar
                ? preg_replace('#^/?storage/#', '', ltrim((string) $user->avatar, '/'))
                : null;

            if ($request->boolean('remove_avatar')) {
                if ($oldPath && Storage::disk('public')->exists($oldPath)) {
                    Storage::disk('public')->delete($oldPath);
                }
                $payload['avatar'] = null;
            } elseif ($request->hasFile('avatar')) {
                if ($oldPath && Storage::disk('public')->exists($oldPath)) {
                    Storage::disk('public')->delete($oldPath);
                }
                $storedPath = $request->file('avatar')->store('avatars', 'public');
                $payload['avatar'] = $storedPath;
            }
        }

        $user->update($payload);
        $user->refresh();

        LogAktivitasModel::create([
            'id_pengguna' => $user->id,
            'aktivitas' => 'Pembaruan Profil Pengguna',
            'deskripsi' => "Pengguna {$user->nama_lengkap} memperbarui informasi profil dan/atau foto akun.",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'message' => 'Profil pengguna berhasil diperbarui.',
            'data' => $this->formatUserResponse($user),
        ]);
    }

    public function updatePassword(Request $request)
    {
        $user = $request->user();

        $validated = $request->validate([
            'current_password' => 'required|string',
            'password' => 'required|string|min:8|confirmed|different:current_password',
        ], [
            'password.min' => 'Password baru minimal 8 karakter.',
            'password.confirmed' => 'Konfirmasi password baru tidak sesuai.',
            'password.different' => 'Password baru tidak boleh sama dengan password saat ini.',
        ]);

        if (!Hash::check($validated['current_password'], $user->password)) {
            return response()->json([
                'message' => 'Password saat ini yang Anda masukkan salah.',
            ], 422);
        }

        $user->update([
            'password' => Hash::make($validated['password']),
        ]);

        LogAktivitasModel::create([
            'id_pengguna' => $user->id,
            'aktivitas' => 'Perubahan Password Akun',
            'deskripsi' => "Pengguna {$user->nama_lengkap} mengganti password akunnya.",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'message' => 'Password berhasil diperbarui.',
        ]);
    }
}
