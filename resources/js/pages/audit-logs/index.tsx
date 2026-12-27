import { Head, router } from '@inertiajs/react';
import { Download, Search } from 'lucide-react';
import { useState } from 'react';
import { AuditDetailDrawer } from '@/components/erp/audit-detail-drawer';
import { PillBadge } from '@/components/erp/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDateTime } from '@/lib/format';
import type { AuditLogData, BreadcrumbItem, Paginated } from '@/types';

type Props = {
    logs: Paginated<AuditLogData>;
    actions: string[];
    filters: { q: string; action: string };
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Kontrol', href: '/audit-logs' },
    { title: 'Catatan Aktivitas Sistem & AI', href: '/audit-logs' },
];

export default function AuditLogsIndex({ logs, actions, filters }: Props) {
    const [search, setSearch] = useState(filters.q);
    const [selected, setSelected] = useState<AuditLogData | null>(null);

    const exportParams = new URLSearchParams();
    if (filters.q) {
        exportParams.set('q', filters.q);
    }
    if (filters.action) {
        exportParams.set('action', filters.action);
    }
    const exportUrl = `/audit-logs/export${exportParams.toString() ? `?${exportParams.toString()}` : ''}`;

    return (
        <>
            <Head title="Audit Log" />

            <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold text-foreground">
                            Catatan Aktivitas Sistem & AI
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Rekam jejak permanen setiap keputusan Manajer,
                            Admin, dan penyesuaian stok.
                        </p>
                    </div>
                    <Button asChild variant="outline" className="min-h-[40px]">
                        <a href={exportUrl}>
                            <Download className="size-4" aria-hidden="true" />
                            Unduh Laporan (CSV)
                        </a>
                    </Button>
                </div>

                <section className="rounded-lg border border-border bg-card">
                    <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                router.get('/audit-logs', {
                                    q: search,
                                    action: filters.action,
                                });
                            }}
                            className="flex min-w-[240px] flex-1 gap-2"
                        >
                            <div className="relative flex-1">
                                <Search
                                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                                    aria-hidden="true"
                                />
                                <Input
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Cari pelaksana, aksi, atau alasan..."
                                    aria-label="Cari audit log"
                                    className="h-10 pl-9"
                                />
                            </div>
                            <Button type="submit" variant="secondary">
                                Cari
                            </Button>
                        </form>
                        <select
                            aria-label="Filter jenis aksi"
                            value={filters.action}
                            onChange={(e) =>
                                router.get('/audit-logs', {
                                    q: filters.q,
                                    action: e.target.value,
                                })
                            }
                            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                        >
                            <option value="">Semua Aksi</option>
                            {actions.map((action) => (
                                <option key={action} value={action}>
                                    {action}
                                </option>
                            ))}
                        </select>
                    </div>

                    {logs.data.length === 0 ? (
                        <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                            Belum ada catatan audit sesuai filter.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[780px] text-left text-sm">
                                <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                                    <tr>
                                        <th className="px-4 py-3">Waktu</th>
                                        <th className="px-4 py-3">Pelaksana</th>
                                        <th className="px-4 py-3">Aksi</th>
                                        <th className="px-4 py-3">
                                            Data Terkait
                                        </th>
                                        <th className="px-4 py-3">Ringkasan</th>
                                        <th className="px-4 py-3 text-right">
                                            Detail
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {logs.data.map((log) => (
                                        <tr
                                            key={log.id}
                                            className="hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3 text-xs text-muted-foreground">
                                                {formatDateTime(log.created_at)}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className="font-medium text-foreground">
                                                    {log.actor_name}
                                                </span>
                                                {log.actor_role && (
                                                    <PillBadge
                                                        tone="indigo"
                                                        className="ml-2 text-[10px]"
                                                    >
                                                        {log.actor_role}
                                                    </PillBadge>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 font-mono text-xs">
                                                {log.action}
                                            </td>
                                            <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                                {log.entity_type} #
                                                {log.entity_id}
                                            </td>
                                            <td className="max-w-xs truncate px-4 py-3 text-xs text-muted-foreground">
                                                {log.reason ?? '-'}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() =>
                                                        setSelected(log)
                                                    }
                                                >
                                                    Lihat
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {logs.last_page > 1 && (
                        <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
                            <span>
                                Halaman {logs.current_page} dari{' '}
                                {logs.last_page} ({logs.total} catatan)
                            </span>
                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={!logs.prev_page_url}
                                    onClick={() =>
                                        logs.prev_page_url &&
                                        router.get(logs.prev_page_url)
                                    }
                                >
                                    Sebelumnya
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={!logs.next_page_url}
                                    onClick={() =>
                                        logs.next_page_url &&
                                        router.get(logs.next_page_url)
                                    }
                                >
                                    Berikutnya
                                </Button>
                            </div>
                        </div>
                    )}
                </section>
            </main>

            <AuditDetailDrawer
                entry={selected}
                onOpenChange={(open) => !open && setSelected(null)}
            />
        </>
    );
}

AuditLogsIndex.layout = {
    breadcrumbs,
};
