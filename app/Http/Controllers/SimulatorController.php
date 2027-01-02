<?php

namespace App\Http\Controllers;

use App\Enums\BuyerChannel;
use App\Enums\MessageChannel;
use App\Models\Buyer;
use App\Models\SalesOrder;
use App\Models\WaMessage;
use App\Services\InboundMessageRouter;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SimulatorController extends Controller
{
    public function index(Request $request): Response
    {
        $buyers = Buyer::query()
            ->with(['latestWaMessage', 'latestSalesOrder'])
            ->orderByRaw('CASE WHEN channel = ? THEN 0 ELSE 1 END', [BuyerChannel::SIMULATOR->value])
            ->orderBy('store_name')
            ->get()
            ->map(function (Buyer $buyer): array {
                $latestMessage = $buyer->latestWaMessage;
                $latestOrder = $buyer->latestSalesOrder;

                return [
                    'id' => $buyer->id,
                    'store_name' => $buyer->store_name,
                    'owner_name' => $buyer->owner_name,
                    'phone' => $buyer->phone,
                    'channel' => $buyer->channel->value,
                    'last_message_body' => $latestMessage?->body,
                    'last_message_at' => $latestMessage?->created_at?->toIso8601String(),
                    'latest_order_code' => $latestOrder?->order_code,
                    'latest_order_status' => $latestOrder?->status->value,
                ];
            });

        $selectedBuyerId = (int) $request->query('buyer', (string) ($buyers->first()['id'] ?? 0));
        $selectedBuyer = Buyer::query()->find($selectedBuyerId);

        $messages = [];
        $activeOrder = null;

        if ($selectedBuyer instanceof Buyer) {
            $messages = WaMessage::query()
                ->where('buyer_id', $selectedBuyer->id)
                ->orderBy('id')
                ->limit(100)
                ->get()
                ->map(fn (WaMessage $msg): array => [
                    'id' => $msg->id,
                    'sales_order_id' => $msg->sales_order_id,
                    'direction' => $msg->direction->value,
                    'channel' => $msg->channel->value,
                    'type' => $msg->type->value,
                    'body' => $msg->body,
                    'payload' => $msg->payload,
                    'status' => $msg->status->value,
                    'error' => $msg->error,
                    'created_at' => $msg->created_at?->toIso8601String(),
                ])->all();

            $latestOrder = SalesOrder::query()
                ->with(['agentSteps' => fn ($query) => $query->with('actor:id,name')->orderBy('step_no')])
                ->where('buyer_id', $selectedBuyer->id)
                ->latest('id')
                ->first();

            if ($latestOrder instanceof SalesOrder) {
                $activeOrder = [
                    'id' => $latestOrder->id,
                    'order_code' => $latestOrder->order_code,
                    'status' => $latestOrder->status->value,
                    'revision' => $latestOrder->revision,
                    'total_amount' => $latestOrder->total_amount,
                    'anomaly_flags' => $latestOrder->anomaly_flags ?? [],
                    'agent_steps' => $latestOrder->agentSteps->map(fn ($step): array => [
                        'id' => $step->id,
                        'sales_order_id' => $step->sales_order_id,
                        'step_no' => $step->step_no,
                        'kind' => $step->kind->value,
                        'tool_name' => $step->tool_name,
                        'tool_tier' => $step->tool_tier?->value,
                        'input_summary' => $step->input_summary,
                        'output_summary' => $step->output_summary,
                        'input_json' => $step->input_json,
                        'output_json' => $step->output_json,
                        'status' => $step->status->value,
                        'duration_ms' => $step->duration_ms,
                        'actor_name' => $step->actor?->name,
                        'created_at' => $step->created_at?->toIso8601String(),
                    ])->all(),
                ];
            }
        }

        return Inertia::render('simulator/index', [
            'buyers' => $buyers,
            'selectedBuyerId' => $selectedBuyer?->id,
            'messages' => $messages,
            'activeOrder' => $activeOrder,
        ]);
    }

    public function sendMessage(Request $request, Buyer $buyer, InboundMessageRouter $router): RedirectResponse
    {
        $validated = $request->validate([
            'text' => ['nullable', 'string', 'max:2000'],
            'button_payload' => ['nullable', 'string', 'in:CONFIRM,BACKORDER_REST,CANCEL_REST,CANCEL_ALL'],
        ]);

        $text = isset($validated['text']) ? trim((string) $validated['text']) : null;
        $buttonPayload = isset($validated['button_payload']) ? trim((string) $validated['button_payload']) : null;

        if (($text === null || $text === '') && ($buttonPayload === null || $buttonPayload === '')) {
            return back()->with('error', 'Pesan atau pilihan tombol tidak boleh kosong.');
        }

        $result = $router->handleInbound(
            senderPhone: $buyer->phone,
            text: $text !== '' ? $text : null,
            buttonPayload: $buttonPayload !== '' ? $buttonPayload : null,
            channel: MessageChannel::SIMULATOR,
        );

        $flash = match ($result['action']) {
            'DETERMINISTIC_BUTTON_DECISION' => 'Keputusan tombol diproses langsung tanpa LLM.',
            'DISPATCHED_BUYER_REPLY_AGENT' => 'Balasan teks diteruskan ke Asisten AI.',
            'DISPATCHED_REVIEW_CLARIFICATION_AGENT' => 'Klarifikasi pembeli digabungkan ke pesanan yang sedang ditinjau.',
            'ANSWERED_AVAILABILITY' => 'Pertanyaan ketersediaan produk dijawab otomatis berdasarkan stok gudang.',
            'IGNORED_NON_ORDER' => 'Pesan terdeteksi bukan pesanan, sehingga tidak dimasukkan ke Pesanan Masuk.',
            default => 'Pesanan baru masuk ke antrean Asisten AI.',
        };

        return redirect()
            ->route('simulator.index', ['buyer' => $buyer->id])
            ->with('success', $flash);
    }
}
