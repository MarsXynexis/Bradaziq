<?php

namespace App\Http\Controllers;

use App\Enums\AgentTrigger;
use App\Enums\AnomalyFlag;
use App\Enums\BuyerChannel;
use App\Enums\BuyerDecision;
use App\Enums\BuyerDecisionSource;
use App\Enums\InvoiceStatus;
use App\Enums\MessageStatus;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Enums\ReservationStatus;
use App\Exceptions\InsufficientStockException;
use App\Jobs\RunFulfillmentAgent;
use App\Models\Buyer;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;
use App\Models\User;
use App\Services\AuditService;
use App\Services\FulfillmentService;
use App\Services\InboundMessageRouter;
use App\Services\OrderDecisionService;
use App\Services\PdfDocumentService;
use App\Services\WhatsAppService;
use DomainException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SalesOrderController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('q', ''));
        $statusFilter = trim((string) $request->query('status', ''));
        $sourceFilter = trim((string) $request->query('source', ''));
        $dateFrom = trim((string) $request->query('date_from', ''));
        $dateTo = trim((string) $request->query('date_to', ''));

        $query = SalesOrder::query()
            ->with(['buyer', 'parentOrder:id,order_code'])
            ->withCount('items')
            ->withSum('items as backorder_total', 'backorder_qty')
            ->latest('created_at')
            ->latest('id');

        if ($search !== '') {
            $like = '%'.mb_strtolower($search).'%';
            $query->where(function ($q) use ($like): void {
                $q->whereRaw('LOWER(order_code) LIKE ?', [$like])
                    ->orWhereHas('buyer', fn ($bq) => $bq->whereRaw('LOWER(store_name) LIKE ?', [$like]));
            });
        }

        if ($statusFilter !== '' && OrderStatus::tryFrom($statusFilter) !== null) {
            $query->where('status', $statusFilter);
        }

        if ($sourceFilter !== '' && OrderSource::tryFrom($sourceFilter) !== null) {
            $query->where('source', $sourceFilter);
        }

        if ($dateFrom !== '') {
            $query->whereDate('created_at', '>=', $dateFrom);
        }

        if ($dateTo !== '') {
            $query->whereDate('created_at', '<=', $dateTo);
        }

        $orders = $query->paginate(200)->withQueryString()->through(fn (SalesOrder $order): array => [
            'id' => $order->id,
            'order_code' => $order->order_code,
            'parent_order_id' => $order->parent_order_id,
            'parent_order_code' => $order->parentOrder?->order_code,
            'buyer_id' => $order->buyer_id,
            'buyer_name' => $order->buyer->store_name ?? 'Mitra Belum Terdaftar',
            'source' => $order->source->value,
            'status' => $order->status->value,
            'revision' => $order->revision,
            'items_count' => (int) ($order->items_count ?? 0),
            'backorder_total' => (int) ($order->backorder_total ?? 0),
            'has_backorder' => ((int) ($order->backorder_total ?? 0)) > 0,
            'total_amount' => $order->total_amount,
            'anomaly_flags' => $order->anomaly_flags ?? [],
            'created_at' => $order->created_at?->toIso8601String(),
        ]);

        $rawCounts = SalesOrder::query()
            ->selectRaw('status, COUNT(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status');

        $statusCounts = [];
        foreach (OrderStatus::cases() as $status) {
            $statusCounts[$status->value] = (int) ($rawCounts[$status->value] ?? 0);
        }

        return Inertia::render('orders/index', [
            'orders' => $orders,
            'filters' => [
                'q' => $search,
                'status' => $statusFilter,
                'source' => $sourceFilter,
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
            ],
            'statusCounts' => $statusCounts,
        ]);
    }

    public function approvals(Request $request): Response
    {
        $flaggedOnly = $request->boolean('flagged');

        $allPending = SalesOrder::query()
            ->with(['buyer', 'items.product', 'backorders:id,parent_order_id,order_code'])
            ->where('status', OrderStatus::PENDING_APPROVAL)
            ->orderBy('created_at')
            ->orderBy('id')
            ->get();

        $flaggedCount = $allPending->filter(fn (SalesOrder $order): bool => ($order->anomaly_flags ?? []) !== [])->count();

        $filtered = $flaggedOnly
            ? $allPending->filter(fn (SalesOrder $order): bool => ($order->anomaly_flags ?? []) !== [])->values()
            : $allPending;

        $orders = $filtered->map(function (SalesOrder $order): array {
            $partialItem = $order->items->first(fn (SalesOrderItem $item): bool => $item->backorder_qty > 0);
            $summary = $partialItem instanceof SalesOrderItem
                ? sprintf(
                    '%s %d/%d %s, %d menunggu stok',
                    $partialItem->product->name ?? $partialItem->raw_name,
                    $partialItem->fulfillable_qty,
                    $partialItem->requested_qty,
                    $partialItem->product->unit ?? $partialItem->raw_unit ?? 'unit',
                    $partialItem->backorder_qty,
                )
                : ($order->agent_summary ?: 'Seluruh stok tersedia, konfirmasi pembeli lengkap');

            return [
                'id' => $order->id,
                'order_code' => $order->order_code,
                'buyer_name' => $order->buyer->store_name ?? 'Mitra Belum Terdaftar',
                'buyer_phone' => $order->buyer?->phone,
                'source' => $order->source->value,
                'status' => $order->status->value,
                'items_count' => $order->items->count(),
                'fulfillable_total' => (int) $order->items->sum('fulfillable_qty'),
                'backorder_total' => (int) $order->items->sum('backorder_qty'),
                'backorder_codes' => $order->backorders->pluck('order_code')->values()->all(),
                'total_amount' => $order->total_amount,
                'anomaly_flags' => $order->anomaly_flags ?? [],
                'buyer_decision' => $order->buyer_decision?->value,
                'buyer_decision_source' => $order->buyer_decision_source?->value,
                'summary' => $summary,
                'has_backorder' => $order->items->contains(fn (SalesOrderItem $item): bool => $item->backorder_qty > 0),
                'created_at' => $order->created_at?->toIso8601String(),
            ];
        })->all();

        return Inertia::render('orders/approvals', [
            'orders' => $orders,
            'flaggedOnly' => $flaggedOnly,
            'flaggedCount' => $flaggedCount,
            'totalPending' => $allPending->count(),
        ]);
    }

    public function show(Request $request, SalesOrder $salesOrder, PdfDocumentService $pdf): Response
    {
        $salesOrder->load([
            'buyer',
            'items.product.activeReservations',
            'parentOrder:id,order_code,status',
            'backorders:id,parent_order_id,order_code,status,total_amount',
            'invoice',
            'deliveryOrder',
            'approver:id,name',
            'waMessages' => fn ($query) => $query->orderBy('id'),
            'agentRuns' => fn ($query) => $query->latest('id'),
            'agentSteps' => fn ($query) => $query->with('actor:id,name')->orderBy('step_no'),
        ]);

        $products = Product::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'sku', 'name', 'unit', 'on_hand']);

        $buyers = Buyer::query()->orderBy('store_name')->get(['id', 'store_name', 'phone', 'channel']);

        $user = $request->user();
        $canApprove = $user instanceof User && $user->can('approve', $salesOrder);
        $canSimulatePayment = Gate::allows('simulate-payment');

        $invoice = $salesOrder->invoice;
        $deliveryOrder = $salesOrder->deliveryOrder;
        $rawMime = $salesOrder->raw_file_path !== null && Storage::disk('local')->exists($salesOrder->raw_file_path)
            ? (Storage::disk('local')->mimeType($salesOrder->raw_file_path) ?: null)
            : null;

        return Inertia::render('orders/show', [
            'order' => [
                'id' => $salesOrder->id,
                'order_code' => $salesOrder->order_code,
                'source' => $salesOrder->source->value,
                'status' => $salesOrder->status->value,
                'revision' => $salesOrder->revision,
                'total_amount' => $salesOrder->total_amount,
                'raw_text' => $salesOrder->raw_text,
                'raw_file_url' => $salesOrder->raw_file_path !== null ? route('orders.raw-file', $salesOrder) : null,
                'raw_file_mime' => $rawMime,
                'anomaly_flags' => $salesOrder->anomaly_flags ?? [],
                'has_blocking_flags' => collect($salesOrder->anomaly_flags ?? [])
                    ->contains(fn (string $flag): bool => AnomalyFlag::tryFrom($flag)?->isBlocking() === true),
                'buyer_decision' => $salesOrder->buyer_decision?->value,
                'buyer_decision_source' => $salesOrder->buyer_decision_source?->value,
                'buyer_decision_note' => $salesOrder->buyer_decision_note,
                'agent_summary' => $salesOrder->agent_summary,
                'confirm_expires_at' => $salesOrder->confirm_expires_at?->toIso8601String(),
                'approved_by_name' => $salesOrder->approver?->name,
                'approved_at' => $salesOrder->approved_at?->toIso8601String(),
                'rejected_reason' => $salesOrder->rejected_reason,
                'created_at' => $salesOrder->created_at?->toIso8601String(),
                'buyer' => $salesOrder->buyer !== null ? [
                    'id' => $salesOrder->buyer->id,
                    'store_name' => $salesOrder->buyer->store_name,
                    'owner_name' => $salesOrder->buyer->owner_name,
                    'phone' => $salesOrder->buyer->phone,
                    'address' => $salesOrder->buyer->address,
                    'channel' => $salesOrder->buyer->channel->value,
                ] : null,
                'parent_order' => $salesOrder->parentOrder !== null ? [
                    'id' => $salesOrder->parentOrder->id,
                    'order_code' => $salesOrder->parentOrder->order_code,
                    'status' => $salesOrder->parentOrder->status->value,
                ] : null,
                'backorders' => $salesOrder->backorders->map(fn (SalesOrder $bo): array => [
                    'id' => $bo->id,
                    'order_code' => $bo->order_code,
                    'status' => $bo->status->value,
                    'total_amount' => $bo->total_amount,
                ])->all(),
                'items' => $salesOrder->items->map(function (SalesOrderItem $item): array {
                    $product = $item->product;
                    $reserved = $product instanceof Product
                        ? (int) $product->activeReservations->where('status', ReservationStatus::ACTIVE)->sum('qty')
                        : 0;
                    $available = $product instanceof Product ? max(0, $product->on_hand - $reserved) : 0;

                    return [
                        'id' => $item->id,
                        'product_id' => $item->product_id,
                        'sku' => $product?->sku,
                        'product_name' => $product?->name,
                        'unit' => $product->unit ?? $item->raw_unit,
                        'raw_name' => $item->raw_name,
                        'raw_unit' => $item->raw_unit,
                        'requested_qty' => $item->requested_qty,
                        'fulfillable_qty' => $item->fulfillable_qty,
                        'backorder_qty' => $item->backorder_qty,
                        'approved_qty' => $item->approved_qty,
                        'unit_price' => $item->unit_price,
                        'price_locked' => $item->price_locked,
                        'subtotal' => $item->subtotal,
                        'match_score' => $item->match_score,
                        'match_candidates' => $item->match_candidates ?? [],
                        'adjust_reason' => $item->adjust_reason,
                        'on_hand' => $product?->on_hand,
                        'available' => $available,
                    ];
                })->all(),
                'invoice' => $invoice !== null ? [
                    'id' => $invoice->id,
                    'invoice_no' => $invoice->invoice_no,
                    'amount' => $invoice->amount,
                    'status' => $invoice->status->value,
                    'payment_url' => $invoice->payment_url,
                    'pdf_url' => $invoice->pdf_path !== null ? $pdf->signedInvoiceUrl($invoice) : null,
                    'receipt_url' => $invoice->status === InvoiceStatus::PAID ? $pdf->signedReceiptUrl($invoice) : null,
                    'expires_at' => $invoice->expires_at?->toIso8601String(),
                    'paid_at' => $invoice->paid_at?->toIso8601String(),
                ] : null,
                'delivery_order' => $deliveryOrder !== null ? [
                    'id' => $deliveryOrder->id,
                    'do_no' => $deliveryOrder->do_no,
                    'pdf_url' => $deliveryOrder->pdf_path !== null ? $pdf->signedDeliveryOrderUrl($deliveryOrder) : null,
                    'issued_at' => $deliveryOrder->issued_at->toIso8601String(),
                    'shipped_at' => $deliveryOrder->shipped_at?->toIso8601String(),
                ] : null,
                'wa_messages' => $salesOrder->waMessages->map(fn ($msg): array => [
                    'id' => $msg->id,
                    'direction' => $msg->direction->value,
                    'channel' => $msg->channel->value,
                    'type' => $msg->type->value,
                    'body' => $msg->body,
                    'payload' => $msg->payload,
                    'status' => $msg->status->value,
                    'error' => $msg->error,
                    'created_at' => $msg->created_at?->toIso8601String(),
                ])->all(),
                'agent_steps' => $salesOrder->agentSteps->map(fn ($step): array => [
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
            ],
            'products' => $products,
            'buyers' => $buyers,
            'canApprove' => $canApprove,
            'canSimulatePayment' => $canSimulatePayment,
        ]);
    }

    public function rawFile(SalesOrder $salesOrder): StreamedResponse
    {
        abort_if(
            $salesOrder->raw_file_path === null || ! Storage::disk('local')->exists($salesOrder->raw_file_path),
            404,
        );

        return Storage::disk('local')->response($salesOrder->raw_file_path);
    }

    public function upload(Request $request, InboundMessageRouter $router): RedirectResponse
    {
        $validated = $request->validate([
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:5120'],
            'buyer_id' => ['nullable', 'integer', Rule::exists('buyers', 'id')->whereNull('deleted_at')],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        /** @var UploadedFile $file */
        $file = $validated['file'];
        $path = $file->store('po', 'local');

        $order = $router->createManualOrder(
            OrderSource::UPLOAD,
            isset($validated['buyer_id']) ? (int) $validated['buyer_id'] : null,
            isset($validated['notes']) ? trim((string) $validated['notes']) : null,
            is_string($path) ? $path : null,
        );

        return redirect()
            ->route('orders.show', $order)
            ->with('success', "PO berhasil diunggah ({$order->order_code}). Asisten AI sedang memproses.");
    }

    public function paste(Request $request, InboundMessageRouter $router): RedirectResponse
    {
        $validated = $request->validate([
            'raw_text' => ['required', 'string', 'max:10000'],
            'buyer_id' => ['nullable', 'integer', Rule::exists('buyers', 'id')->whereNull('deleted_at')],
        ]);

        $order = $router->createManualOrder(
            OrderSource::PASTE,
            isset($validated['buyer_id']) ? (int) $validated['buyer_id'] : null,
            trim((string) $validated['raw_text']),
        );

        return redirect()
            ->route('orders.show', $order)
            ->with('success', "Teks pesanan tersimpan ({$order->order_code}). Asisten AI sedang memproses.");
    }

    public function resolve(Request $request, SalesOrder $salesOrder, OrderDecisionService $decisions): RedirectResponse
    {
        $validated = $request->validate([
            'buyer_id' => ['nullable', 'integer', Rule::exists('buyers', 'id')->whereNull('deleted_at')],
            'item_mappings' => ['nullable', 'array'],
            'item_mappings.*' => ['required', 'integer', Rule::exists('products', 'id')->whereNull('deleted_at')],
            'new_buyer' => ['nullable', 'array'],
            'new_buyer.store_name' => ['required_with:new_buyer', 'string', 'max:255'],
            'new_buyer.owner_name' => ['required_with:new_buyer', 'string', 'max:255'],
            'new_buyer.phone' => ['required_with:new_buyer', 'string', 'max:30'],
            'new_buyer.address' => ['nullable', 'string', 'max:500'],
            'new_buyer.channel' => ['nullable', 'string', 'in:WHATSAPP,SIMULATOR'],
        ]);

        /** @var array<int, int> $mappings */
        $mappings = [];
        foreach ($validated['item_mappings'] ?? [] as $itemId => $productId) {
            $mappings[(int) $itemId] = (int) $productId;
        }

        /** @var array{store_name: string, owner_name: string, phone: string, address?: string|null, channel?: BuyerChannel|string}|null $newBuyer */
        $newBuyer = $validated['new_buyer'] ?? null;

        /** @var User $actor */
        $actor = $request->user();

        try {
            $decisions->resolveReview(
                $salesOrder,
                $actor,
                $mappings,
                $newBuyer,
                isset($validated['buyer_id']) ? (int) $validated['buyer_id'] : null,
            );
        } catch (DomainException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', 'Review diselesaikan. Asisten AI dilanjutkan.');
    }

    public function buyerDecision(Request $request, SalesOrder $salesOrder, OrderDecisionService $decisions): RedirectResponse
    {
        $validated = $request->validate([
            'decision' => ['required', 'string', 'in:CONFIRM,BACKORDER_REST,CANCEL_REST,CANCEL_ALL'],
            'note' => ['required', 'string', 'max:500'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        try {
            $decisions->applyBuyerDecision(
                $salesOrder,
                BuyerDecision::from((string) $validated['decision']),
                BuyerDecisionSource::MANUAL,
                (string) $validated['note'],
                $actor,
            );
        } catch (DomainException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', 'Keputusan pembeli manual berhasil dicatat.');
    }

    public function rerun(SalesOrder $salesOrder): RedirectResponse
    {
        $allowedStatuses = [
            OrderStatus::RECEIVED,
            OrderStatus::AGENT_FAILED,
            OrderStatus::NEEDS_REVIEW,
        ];

        if (! in_array($salesOrder->status, $allowedStatuses, true)) {
            return back()->with('error', "Agen tidak dapat dijalankan ulang untuk pesanan berstatus {$salesOrder->status->value}.");
        }

        RunFulfillmentAgent::dispatch($salesOrder->id, AgentTrigger::RERUN);

        return back()->with('success', "Asisten AI dijalankan ulang untuk {$salesOrder->order_code}.");
    }

    public function approve(Request $request, SalesOrder $salesOrder, FulfillmentService $fulfillment): RedirectResponse
    {
        Gate::authorize('approve', $salesOrder);

        $validated = $request->validate([
            'approved_quantities' => ['nullable', 'array'],
            'approved_quantities.*' => ['required', 'integer', 'min:0'],
            'adjust_reasons' => ['nullable', 'array'],
            'adjust_reasons.*' => ['nullable', 'string', 'max:500'],
        ]);

        $quantities = [];
        foreach ($validated['approved_quantities'] ?? [] as $itemId => $qty) {
            $quantities[(int) $itemId] = (int) $qty;
        }

        $reasons = [];
        foreach ($validated['adjust_reasons'] ?? [] as $itemId => $reason) {
            if (is_string($reason)) {
                $reasons[(int) $itemId] = $reason;
            }
        }

        /** @var User $manager */
        $manager = $request->user();

        try {
            $fulfillment->approveOrder($salesOrder, $manager, $quantities, $reasons);
        } catch (InsufficientStockException|DomainException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', "Pesanan {$salesOrder->order_code} disetujui. Invoice dan tautan bayar diterbitkan.");
    }

    public function reject(Request $request, SalesOrder $salesOrder, FulfillmentService $fulfillment): RedirectResponse
    {
        Gate::authorize('reject', $salesOrder);

        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
        ]);

        /** @var User $manager */
        $manager = $request->user();

        try {
            $fulfillment->rejectOrder($salesOrder, $manager, (string) $validated['reason']);
        } catch (DomainException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', "Pesanan {$salesOrder->order_code} ditolak dan reservasi stok dilepas.");
    }

    public function cancel(Request $request, SalesOrder $salesOrder, OrderDecisionService $decisions): RedirectResponse
    {
        Gate::authorize('cancel', $salesOrder);

        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        try {
            $decisions->cancelOrder($salesOrder, $actor, (string) $validated['reason']);
        } catch (DomainException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', "Pesanan {$salesOrder->order_code} telah dibatalkan dan reservasi stok dilepas.");
    }

    public function simulatePayment(Request $request, SalesOrder $salesOrder, FulfillmentService $fulfillment): RedirectResponse
    {
        Gate::authorize('simulate-payment');

        /** @var User $manager */
        $manager = $request->user();

        try {
            $fulfillment->simulateDemoPayment($salesOrder, $manager);
        } catch (DomainException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', "Pembayaran DEMO berhasil disimulasikan untuk {$salesOrder->order_code}. Stok terkunci menunggu pengiriman dan DO terbit.");
    }

    public function ship(Request $request, SalesOrder $salesOrder, FulfillmentService $fulfillment): RedirectResponse
    {
        Gate::authorize('ship', $salesOrder);

        /** @var User $actor */
        $actor = $request->user();

        try {
            $fulfillment->markShipped($salesOrder, $actor);
        } catch (DomainException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', "Pesanan {$salesOrder->order_code} ditandai dikirim.");
    }

    public function sendMessage(
        Request $request,
        SalesOrder $salesOrder,
        WhatsAppService $whatsapp,
        AuditService $audit,
    ): RedirectResponse {
        $validated = $request->validate([
            'body' => ['required', 'string', 'max:2000'],
        ]);

        $salesOrder->loadMissing('buyer');
        if ($salesOrder->buyer === null) {
            return back()->with('error', 'Pesanan ini belum terhubung ke mitra pembeli.');
        }

        $body = trim((string) $validated['body']);
        $message = $whatsapp->sendText($salesOrder->buyer, $body, $salesOrder);
        $salesOrder->touch();

        /** @var User $actor */
        $actor = $request->user();
        $audit->log(
            $actor,
            'order.message_sent',
            'sales_order',
            $salesOrder->id,
            null,
            [
                'wa_message_id' => $message->id,
                'status' => $message->status->value,
                'preview' => mb_substr($body, 0, 160),
            ],
            "Pesan dikirim ke {$salesOrder->buyer->store_name}",
        );

        return back()->with(
            'success',
            $message->status === MessageStatus::FALLBACK
                ? 'Pesan dicatat (tidak terkirim ke WhatsApp eksternal).'
                : "Pesan berhasil dikirim ke {$salesOrder->buyer->store_name}.",
        );
    }
}
