<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('buyers', function (Blueprint $table) {
            $table->softDeletes();
            $table->dropUnique(['phone']);
        });

        Schema::table('products', function (Blueprint $table) {
            $table->softDeletes();
            $table->dropUnique(['sku']);
        });

        DB::statement('CREATE UNIQUE INDEX buyers_phone_active_unique ON buyers (phone) WHERE deleted_at IS NULL');
        DB::statement('CREATE UNIQUE INDEX products_sku_active_unique ON products (sku) WHERE deleted_at IS NULL');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS buyers_phone_active_unique');
        DB::statement('DROP INDEX IF EXISTS products_sku_active_unique');

        Schema::table('buyers', function (Blueprint $table) {
            $table->unique('phone');
            $table->dropSoftDeletes();
        });

        Schema::table('products', function (Blueprint $table) {
            $table->unique('sku');
            $table->dropSoftDeletes();
        });
    }
};
