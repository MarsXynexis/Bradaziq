<?php

namespace App\Http\Controllers;

use App\Models\AgentStep;
use App\Models\AuditLog;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AuditLogController extends Controller
{
    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', AuditLog::class);

        $search = trim((string) $request->query('q', ''));
        $action = trim((string) $request->query('action', ''));
        $actor = trim((string) $request->query('actor', ''));

        $query = AuditLog::query()->with('user:id,name,email,role')->latest('id');
        $this->applyFilters($query, $search, $action, $actor);

        $logs = $query->paginate(200)->withQueryString()->through(fn (AuditLog $log): array => [
            'id' => $log->id,
            'actor_name' => $log->user->name ?? 'Sistem',
            'actor_role' => $log->user?->role->value,
            'action' => $log->action,
            'entity_type' => $log->entity_type,
            'entity_id' => $log->entity_id,
            'before' => $log->before,
            'after' => $log->after,
            'reason' => $log->reason,
            'created_at' => $log->created_at->toIso8601String(),
        ]);

        $actions = AuditLog::query()->distinct()->orderBy('action')->pluck('action')->all();
        $actors = AuditLog::query()
            ->whereNotNull('user_id')
            ->with('user:id,name')
            ->select('user_id')
            ->distinct()
            ->get()
            ->map(fn (AuditLog $log): array => [
                'id' => (string) $log->user_id,
                'name' => $log->user->name ?? 'Pengguna #'.$log->user_id,
            ])
            ->sortBy('name')
            ->values()
            ->all();

        $recentAgentSteps = AgentStep::query()
            ->with(['salesOrder:id,order_code,buyer_id', 'salesOrder.buyer:id,store_name', 'actor:id,name'])
            ->latest('id')
            ->limit(15)
            ->get()
            ->map(fn (AgentStep $step): array => [
                'id' => $step->id,
                'sales_order_id' => $step->sales_order_id,
                'order_code' => $step->salesOrder->order_code ?? '-',
                'buyer_name' => $step->salesOrder->buyer->store_name ?? null,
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
            ]);

        return Inertia::render('audit-logs/index', [
            'logs' => $logs,
            'actions' => $actions,
            'actors' => $actors,
            'recentAgentSteps' => $recentAgentSteps,
            'filters' => [
                'q' => $search,
                'action' => $action,
                'actor' => $actor,
            ],
        ]);
    }

    public function export(Request $request): StreamedResponse
    {
        Gate::authorize('viewAny', AuditLog::class);

        $search = trim((string) $request->query('q', ''));
        $action = trim((string) $request->query('action', ''));
        $actor = trim((string) $request->query('actor', ''));

        $query = AuditLog::query()->with('user:id,name,role')->latest('id');
        $this->applyFilters($query, $search, $action, $actor);

        $filename = 'audit-log-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($query): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            fputcsv($handle, ['ID', 'Waktu', 'Pelaksana', 'Peran', 'Aksi', 'Entitas', 'ID Entitas', 'Alasan']);

            $query->chunk(200, function ($rows) use ($handle): void {
                foreach ($rows as $log) {
                    fputcsv($handle, [
                        $log->id,
                        $log->created_at->toIso8601String(),
                        $log->user->name ?? 'Sistem',
                        $log->user?->role->value ?? '',
                        $log->action,
                        $log->entity_type,
                        $log->entity_id,
                        $log->reason ?? '',
                    ]);
                }
            });

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * @param  Builder<AuditLog>  $query
     */
    private function applyFilters(Builder $query, string $search, string $action, string $actor = ''): void
    {
        if ($search !== '') {
            $like = '%'.mb_strtolower($search).'%';
            $query->where(function (Builder $q) use ($like): void {
                $q->whereRaw('LOWER(action) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(entity_type) LIKE ?', [$like])
                    ->orWhereRaw("LOWER(COALESCE(reason, '')) LIKE ?", [$like])
                    ->orWhereHas('user', fn (Builder $uq) => $uq->whereRaw('LOWER(name) LIKE ?', [$like]));
            });
        }

        if ($action !== '') {
            $query->where('action', $action);
        }

        if ($actor === 'system') {
            $query->whereNull('user_id');
        } elseif ($actor !== '' && ctype_digit($actor)) {
            $query->where('user_id', (int) $actor);
        }
    }
}
