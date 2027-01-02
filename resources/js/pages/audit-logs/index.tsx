import { Head } from '@inertiajs/react';
import { Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AgentLogPanel } from '@/components/erp/agent-log-panel';
import { AuditDetailDrawer } from '@/components/erp/audit-detail-drawer';
import {
    buildClientPaginator,
    PaginationBar,
} from '@/components/erp/pagination-bar';
import { PillBadge } from '@/components/erp/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useLiveReload } from '@/hooks/use-live-reload';
import { formatDateTime } from '@/lib/format';
import {
    formatAuditAction,
    formatEntityType,
    formatRole,
    humanizeTechnicalText,
} from '@/lib/labels';
import type {
    AgentStepData,
    AuditLogData,
    BreadcrumbItem,
    Paginated,
} from '@/types';

type Props = {
    logs: Paginated<AuditLogData>;
    actions: string[];
    actors?: Array<{ id: string; name: string }>;
    recentAgentSteps?: AgentStepData[];
    filters: { q: string; action: string; actor?: string };
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Kontrol & Sistem', href: '/audit-logs' },
    { title: 'Catatan Aktivitas Sistem & AI', href: '/audit-logs' },
];

export default function AuditLogsIndex({
    logs,
    actions,
    actors = [],
    recentAgentSteps = [],
    filters,
}: Props) {
    const [search, setSearch] = useState(filters.q);
    const [actorFilter, setActorFilter] = useState(filters.actor ?? '');
    const [actionFilter, setActionFilter] = useState(filters.action);
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState<AuditLogData | null>(null);

    useLiveReload({
        only: ['logs', 'actions', 'actors', 'recentAgentSteps', 'navCounts'],
        channelName: 'agent-feed',
        intervalMs: 30000,
    });

    const exportParams = new URLSearchParams();
    if (search.trim()) {
        exportParams.set('q', search.trim());
    }
    if (actionFilter) {
        exportParams.set('action', actionFilter);
    }
    if (actorFilter) {
        exportParams.set('actor', actorFilter);
    }
    const exportUrl = `/audit-logs/export${exportParams.toString() ? `?${exportParams.toString()}` : ''}`;

    const selectedActorName = useMemo(() => {
        if (!actorFilter || actorFilter === 'system') {
            return '';
        }
        return actors.find((a) => a.id === actorFilter)?.name ?? '';
    }, [actorFilter, actors]);

    const filteredLogs = useMemo(() => {
        const q = search.trim().toLowerCase();

        return logs.data.filter((log) => {
            if (actorFilter === 'system' && log.actor_name !== 'Sistem') {
                return false;
            }
            if (selectedActorName && log.actor_name !== selectedActorName) {
                return false;
            }
            if (actionFilter && log.action !== actionFilter) {
                return false;
            }
            if (q) {
                const haystack = [
                    log.actor_name,
                    log.action,
                    formatAuditAction(log.action),
                    log.entity_type,
                    formatEntityType(log.entity_type),
                    log.reason ?? '',
                    humanizeTechnicalText(log.reason),
                    `#${log.entity_id}`,
                ]
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(q)) {
                    return false;
                }
            }
            return true;
        });
    }, [logs.data, search, actorFilter, selectedActorName, actionFilter]);

    const paginatedLogs = useMemo(
        () => buildClientPaginator(filteredLogs, page, 20),
        [filteredLogs, page],
    );

    return (
        <>
            <Head title="Catatan Aktivitas" />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground">
                            Catatan Aktivitas
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Riwayat persetujuan manajer, mutasi stok, dan
                            pemrosesan pesanan.
                        </p>
                    </div>
                    <Button
                        asChild
                        variant="outline"
                        className="h-9 rounded-[8px] text-xs font-medium"
                    >
                        <a href={exportUrl}>
                            <Download className="size-4" aria-hidden="true" />
                            Unduh Laporan (CSV)
                        </a>
                    </Button>
                </div>

                <Card className="gap-0 rounded-[12px] border-border bg-card p-3.5 shadow-none">
                    <div className="flex flex-wrap items-center gap-3">
                        <form
                            onSubmit={(e) => e.preventDefault()}
                            className="relative min-w-[240px] flex-1"
                        >
                            <Search
                                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                                aria-hidden="true"
                            />
                            <Input
                                type="search"
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setPage(1);
                                }}
                                placeholder="Cari kode pesanan, pelaksana, atau aktivitas..."
                                aria-label="Cari catatan aktivitas"
                                className="h-9 rounded-[8px] pl-9 text-xs"
                            />
                        </form>

                        <Select
                            value={actorFilter || '__all__'}
                            onValueChange={(value) => {
                                setActorFilter(
                                    value === '__all__' ? '' : value,
                                );
                                setPage(1);
                            }}
                        >
                            <SelectTrigger
                                aria-label="Filter pelaksana"
                                className="h-9 w-[190px] rounded-[8px] text-xs"
                            >
                                <SelectValue placeholder="Semua Pelaksana" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="__all__">
                                    Semua Pelaksana
                                </SelectItem>
                                <SelectItem value="system">
                                    Sistem / Asisten AI
                                </SelectItem>
                                {actors.map((actor) => (
                                    <SelectItem key={actor.id} value={actor.id}>
                                        {actor.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Select
                            value={actionFilter || '__all__'}
                            onValueChange={(value) => {
                                setActionFilter(
                                    value === '__all__' ? '' : value,
                                );
                                setPage(1);
                            }}
                        >
                            <SelectTrigger
                                aria-label="Filter jenis aksi"
                                className="h-9 w-[200px] rounded-[8px] text-xs"
                            >
                                <SelectValue placeholder="Semua Jenis" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="__all__">
                                    Semua Jenis
                                </SelectItem>
                                {actions.map((action) => (
                                    <SelectItem key={action} value={action}>
                                        {formatAuditAction(action)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </Card>

                <Card className="gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                    {filteredLogs.length === 0 ? (
                        <p className="px-4 py-12 text-center text-sm text-muted-foreground">
                            Belum ada catatan aktivitas sesuai filter.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[820px] text-left text-sm">
                                <thead className="border-b border-border bg-muted/30 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-5 py-3">
                                            Waktu (WIB)
                                        </th>
                                        <th className="px-3 py-3">Pelaksana</th>
                                        <th className="px-3 py-3">Jenis</th>
                                        <th className="px-3 py-3">Aktivitas</th>
                                        <th className="px-3 py-3">
                                            Data Terkait
                                        </th>
                                        <th className="px-3 py-3">Ringkasan</th>
                                        <th className="px-5 py-3 text-right">
                                            Detail
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {paginatedLogs.data.map((log) => (
                                        <tr
                                            key={log.id}
                                            className="hover:bg-muted/20"
                                        >
                                            <td className="px-5 py-3.5 font-mono text-xs whitespace-nowrap text-muted-foreground">
                                                {formatDateTime(log.created_at)}
                                            </td>
                                            <td className="px-3 py-3.5 text-sm font-semibold text-foreground">
                                                {log.actor_name}
                                            </td>
                                            <td className="px-3 py-3.5">
                                                <PillBadge
                                                    tone="slate"
                                                    className="text-xs"
                                                >
                                                    {formatRole(log.actor_role)}
                                                </PillBadge>
                                            </td>
                                            <td className="px-3 py-3.5 text-xs text-foreground">
                                                {formatAuditAction(log.action)}
                                            </td>
                                            <td className="px-3 py-3.5 text-xs text-muted-foreground">
                                                {formatEntityType(
                                                    log.entity_type,
                                                )}{' '}
                                                #{log.entity_id}
                                            </td>
                                            <td className="max-w-xs truncate px-3 py-3.5 text-xs text-muted-foreground">
                                                {log.reason
                                                    ? humanizeTechnicalText(
                                                          log.reason,
                                                      )
                                                    : '-'}
                                            </td>
                                            <td className="px-5 py-3.5 text-right">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-8 rounded-[6px] text-xs font-medium"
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

                    <PaginationBar
                        paginator={paginatedLogs}
                        label="catatan aktivitas"
                        onPageChange={setPage}
                    />
                </Card>

                <AgentLogPanel
                    title="Feed Eksekusi Agen (Global)"
                    initialSteps={recentAgentSteps}
                    channelName="agent-feed"
                    reloadOnly={['recentAgentSteps']}
                    showOrderCode
                    compact
                />
            </div>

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
