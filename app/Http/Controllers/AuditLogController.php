<?php

namespace App\Http\Controllers;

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

        $query = AuditLog::query()->with('user:id,name,email,role')->latest('id');
        $this->applyFilters($query, $search, $action);

        $logs = $query->paginate(20)->withQueryString()->through(fn (AuditLog $log): array => [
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

        return Inertia::render('audit-logs/index', [
            'logs' => $logs,
            'actions' => $actions,
            'filters' => [
                'q' => $search,
                'action' => $action,
            ],
        ]);
    }

    public function export(Request $request): StreamedResponse
    {
        Gate::authorize('viewAny', AuditLog::class);

        $search = trim((string) $request->query('q', ''));
        $action = trim((string) $request->query('action', ''));

        $query = AuditLog::query()->with('user:id,name,role')->latest('id');
        $this->applyFilters($query, $search, $action);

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
    private function applyFilters(Builder $query, string $search, string $action): void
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
    }
}
