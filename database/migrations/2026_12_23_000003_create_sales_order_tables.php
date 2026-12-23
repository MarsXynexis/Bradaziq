<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sales_orders', function (Blueprint $table) {
            $table->id();
            $table->string('order_code', 32)->unique();
            $table->foreignId('buyer_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('parent_order_id')->nullable()->constrained('sales_orders')->nullOnDelete();
            $table->string('source', 20)->index();
            $table->text('raw_text')->nullable();
            $table->string('raw_file_path')->nullable();
            $table->string('status', 32)->default('RECEIVED')->index();
            $table->unsignedInteger('revision')->default(1);
            $table->unsignedBigInteger('total_amount')->default(0);
            $table->json('anomaly_flags')->nullable();
            $table->string('buyer_decision', 32)->nullable();
            $table->string('buyer_decision_source', 20)->nullable();
            $table->text('buyer_decision_note')->nullable();
            $table->text('agent_summary')->nullable();
            $table->timestamp('confirm_expires_at')->nullable()->index();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->text('rejected_reason')->nullable();
            $table->timestamps();

            $table->index(['buyer_id', 'status']);
            $table->index(['status', 'created_at']);
        });

        Schema::create('sales_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sales_order_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->nullable()->constrained()->nullOnDelete();
            $table->string('raw_name');
            $table->string('raw_unit', 32)->nullable();
            $table->unsignedInteger('requested_qty');
            $table->unsignedInteger('fulfillable_qty')->default(0);
            $table->unsignedInteger('backorder_qty')->default(0);
            $table->unsignedInteger('approved_qty')->nullable();
            $table->unsignedBigInteger('unit_price')->default(0);
            $table->boolean('price_locked')->default(false);
            $table->unsignedBigInteger('subtotal')->default(0);
            $table->decimal('match_score', 4, 3)->nullable();
            $table->json('match_candidates')->nullable();
            $table->text('adjust_reason')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sales_order_items');
        Schema::dropIfExists('sales_orders');
    }
};
