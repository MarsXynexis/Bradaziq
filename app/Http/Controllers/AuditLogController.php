<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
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

        if ($search !== '') {
            $query->where(function ($q) use ($search): void {
                $q->where('action', 'like', "%{$search}%")
                    ->orWhere('entity_type', 'like', "%{$search}%")
                    ->orWhere('reason', 'like', "%{$search}%")
                    ->orWhereHas('user', fn ($uq) => $uq->where('name', 'like', "%{$search}%"));
            });
        }

        if ($action !== '') {
            $query->where('action', $action);
        }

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

        if ($search !== '') {
            $query->where(function ($q) use ($search): void {
                $q->where('action', 'like', "%{$search}%")
                    ->orWhere('entity_type', 'like', "%{$search}%")
                    ->orWhere('reason', 'like', "%{$search}%");
            });
        }

        if ($action !== '') {
            $query->where('action', $action);
        }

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
}
