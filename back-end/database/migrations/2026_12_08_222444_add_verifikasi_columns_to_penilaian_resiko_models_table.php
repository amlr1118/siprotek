<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('penilaian_resiko_models', function (Blueprint $table) {
            if (!Schema::hasColumn('penilaian_resiko_models', 'status_verifikasi')) {
                $table->string('status_verifikasi', 30)->default('menunggu');
            }
            if (!Schema::hasColumn('penilaian_resiko_models', 'verifikator_id')) {
                $table->foreignId('verifikator_id')
                    ->nullable()
                    ->constrained('users')
                    ->nullOnDelete();
            }
            if (!Schema::hasColumn('penilaian_resiko_models', 'verified_at')) {
                $table->timestamp('verified_at')->nullable();
            }
            if (!Schema::hasColumn('penilaian_resiko_models', 'catatan_verifikasi')) {
                $table->text('catatan_verifikasi')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('penilaian_resiko_models', function (Blueprint $table) {
            if (Schema::hasColumn('penilaian_resiko_models', 'verifikator_id')) {
                $table->dropForeign(['verifikator_id']);
                $table->dropColumn('verifikator_id');
            }
            foreach (['status_verifikasi', 'verified_at', 'catatan_verifikasi'] as $col) {
                if (Schema::hasColumn('penilaian_resiko_models', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
