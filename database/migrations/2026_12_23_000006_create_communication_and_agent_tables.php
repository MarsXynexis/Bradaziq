<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('wa_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('buyer_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('sales_order_id')->nullable()->constrained()->nullOnDelete();
            $table->string('sender_phone', 32)->nullable()->index();
            $table->string('direction', 10);
            $table->string('channel', 20);
            $table->string('wa_message_id', 128)->nullable()->unique();
            $table->string('type', 20)->default('TEXT');
            $table->text('body')->nullable();
            $table->json('payload')->nullable();
            $table->string('status', 20)->default('RECEIVED')->index();
            $table->text('error')->nullable();
            $table->timestamps();

            $table->index(['buyer_id', 'created_at']);
        });

        Schema::create('agent_runs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sales_order_id')->constrained()->cascadeOnDelete();
            $table->string('trigger', 32);
            $table->string('status', 20)->default('RUNNING')->index();
            $table->string('model', 64)->nullable();
            $table->json('plan')->nullable();
            $table->text('summary')->nullable();
            $table->unsignedInteger('input_tokens')->default(0);
            $table->unsignedInteger('output_tokens')->default(0);
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->text('error')->nullable();
            $table->timestamps();
        });

        Schema::create('agent_steps', function (Blueprint $table) {
            $table->id();
            $table->foreignId('agent_run_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('sales_order_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('step_no');
            $table->string('kind', 24);
            $table->string('tool_name', 64)->nullable();
            $table->string('tool_tier', 16)->nullable();
            $table->text('input_summary')->nullable();
            $table->text('output_summary')->nullable();
            $table->json('input_json')->nullable();
            $table->json('output_json')->nullable();
            $table->string('status', 20)->default('RUNNING');
            $table->unsignedInteger('duration_ms')->nullable();
            $table->foreignId('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['sales_order_id', 'created_at']);
            $table->index(['agent_run_id', 'step_no']);
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('action', 64)->index();
            $table->string('entity_type', 64);
            $table->unsignedBigInteger('entity_id');
            $table->json('before')->nullable();
            $table->json('after')->nullable();
            $table->text('reason')->nullable();
            $table->timestamp('created_at')->useCurrent()->index();

            $table->index(['entity_type', 'entity_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('agent_steps');
        Schema::dropIfExists('agent_runs');
        Schema::dropIfExists('wa_messages');
    }
};
