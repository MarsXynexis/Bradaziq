import { Head, Link } from '@inertiajs/react';
import {
    ArrowUpDown,
    Clock,
    Link2,
    MessageSquare,
    Phone,
} from 'lucide-react';
import { useState } from 'react';
import {
    AnomalyFlagBadge,
    OrderStatusBadge,
    PillBadge,
} from '@/components/erp/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useLiveReload } from '@/hooks/use-live-reload';
import { formatRelativeTime, formatRupiah } from '@/lib/format';
import {
    formatBuyerDecision,
    formatDecisionSource,
} from '@/lib/labels';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem } from '@/types';

type ApprovalItem = {
    id: number;
    order_code: string;
    buyer_name: string;
    buyer_phone?: string | null;
    source: string;
    status: string;
    items_count: number;
    fulfillable_total?: number;
    backorder_total?: number;
    backorder_codes?: string[];
    total_amount: number;
    anomaly_flags: string[];
    buyer_decision: string | null;
    buyer_decision_source: string | null;
    summary?: string;
    has_backorder?: boolean;
    created_at: string | null;
};

type Props = {
    orders: ApprovalItem[];
    flaggedCount: number;
    totalPending: number;
};

function formatWaitDuration(iso: string | null): string {
    if (!iso) {
        return '-';
    }

    const diffMs = Date.now() - new Date(iso).getTime();
    if (Number.isNaN(diffMs) || diffMs < 60_000) {
        return 'Baru masuk';
    }

    const totalMinutes = Math.floor(diffMs / 60_000);
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;

    if (days > 0) {
        return hours > 0 ? `${days} hr ${hours} jam` : `${days} hr`;
    }
    if (hours > 0) {
        return minutes > 0 ? `${hours} jam ${minutes} mnt` : `${hours} jam`;
    }
    return `${minutes} mnt`;
}

function getPriorityTone(order: ApprovalItem): 'rose' | 'amber' | 'emerald' {
    if (
        order.anomaly_flags.includes('QTY_OUTLIER') ||
        order.anomaly_flags.includes('OUT_OF_STOCK') ||
        order.anomaly_flags.includes('UNKNOWN_BUYER')
    ) {
        return 'rose';
    }
    if (order.anomaly_flags.length > 0 || order.has_backorder) {
        return 'amber';
    }
    return 'emerald';
}

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Operasional', href: '/dashboard' },
    { title: 'Antrean Persetujuan', href: '/approvals' },
];

export default function ApprovalsIndex({
    orders,
    flaggedCount,
    totalPending,
}: Props) {
    const [flagFilter, setFlagFilter] = useState<string>('ALL');
    const [sortDir, setSortDir] = useState<'oldest' | 'newest'>('oldest');

    useLiveReload({
        only: ['orders', 'flaggedCount', 'totalPending', 'navCounts'],
        channelName: 'agent-feed',
        intervalMs: 5000,
    });

    const totalQueueValue = orders.reduce(
        (sum, order) => sum + order.total_amount,
        0,
    );
    const backorderCount = orders.filter(
        (o) => o.has_backorder || o.anomaly_flags.includes('PARTIAL_STOCK'),
    ).length;
    const partialCount = orders.filter((o) =>
        o.anomaly_flags.includes('PARTIAL_STOCK'),
    ).length;
    const outlierCount = orders.filter((o) =>
        o.anomaly_flags.includes('QTY_OUTLIER'),
    ).length;
    const cleanCount = orders.filter(
        (o) => o.anomaly_flags.length === 0,
    ).length;

    const filteredOrders = orders
        .filter((order) => {
            if (flagFilter === 'ALL') return true;
            if (flagFilter === 'CLEAN') return order.anomaly_flags.length === 0;
            return order.anomaly_flags.includes(flagFilter);
        })
        .sort((a, b) => {
            const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
            const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
            return sortDir === 'oldest' ? ta - tb : tb - ta;
        });

    const filterChips = [
        { key: 'ALL', label: `Semua ${orders.length}` },
        {
            key: 'PARTIAL_STOCK',
            label: `Stok Kurang dari Permintaan ${partialCount}`,
        },
        { key: 'QTY_OUTLIER', label: `Jumlah Tidak Wajar ${outlierCount}` },
        { key: 'CLEAN', label: `Aman ${cleanCount}` },
    ];

    return (
        <>
            <Head title="Antrean Persetujuan" />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">
                        Antrean Persetujuan Manajer
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Pesanan yang sudah dikonfirmasi pembeli dan menunggu
                        keputusan Anda.
                    </p>
                </div>

                <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Card className="h-full justify-between gap-1.5 rounded-[12px] border-border bg-card p-5 shadow-none">
                        <span className="text-sm font-medium text-muted-foreground">
                            Menunggu Persetujuan
                        </span>
                        <span className="font-sans text-2xl leading-tight font-bold tracking-tight tabular-nums text-foreground">
                            {totalPending}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            Diurutkan dari konfirmasi paling awal
                        </span>
                    </Card>
                    <Card className="h-full justify-between gap-1.5 rounded-[12px] border-border bg-card p-5 shadow-none">
                        <span className="text-sm font-medium text-muted-foreground">
                            Total Nilai Antrean
                        </span>
                        <span className="font-sans text-2xl leading-tight font-bold tracking-tight tabular-nums text-foreground">
                            {formatRupiah(totalQueueValue)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            Dari {orders.length} pesanan aktif
                        </span>
                    </Card>
                    <Card className="h-full justify-between gap-1.5 rounded-[12px] border-border bg-card p-5 shadow-none">
                        <span className="text-sm font-medium text-muted-foreground">
                            Ada Menunggu Stok
                        </span>
                        <span className="font-sans text-2xl leading-tight font-bold tracking-tight tabular-nums text-foreground">
                            {backorderCount}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            Berpotensi dibagi kirim + tunggu stok
                        </span>
                    </Card>
                    <Card className="h-full justify-between gap-1.5 rounded-[12px] border-border bg-card p-5 shadow-none">
                        <span className="text-sm font-medium text-muted-foreground">
                            Perlu Diperiksa
                        </span>
                        <span className="font-sans text-2xl leading-tight font-bold tracking-tight tabular-nums text-foreground">
                            {flaggedCount}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            {partialCount} Stok Kurang dari Permintaan,{' '}
                            {outlierCount} Jumlah Tidak Wajar
                        </span>
                    </Card>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                        className="inline-flex w-fit flex-wrap gap-1 rounded-[10px] border border-border bg-card p-1"
                        role="group"
                        aria-label="Filter peringatan antrean"
                    >
                        {filterChips.map((chip) => {
                            const active = flagFilter === chip.key;

                            return (
                                <Button
                                    key={chip.key}
                                    type="button"
                                    size="sm"
                                    variant={active ? 'default' : 'ghost'}
                                    onClick={() => setFlagFilter(chip.key)}
                                    className={cn(
                                        'h-8 rounded-[6px] px-3.5 text-xs font-medium',
                                        active
                                            ? 'bg-[#312E81] text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground'
                                            : 'text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    {chip.label}
                                </Button>
                            );
                        })}
                    </div>

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                            setSortDir((prev) =>
                                prev === 'oldest' ? 'newest' : 'oldest',
                            )
                        }
                        className="h-8 gap-1.5 rounded-[8px] text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                        <ArrowUpDown className="size-3.5" aria-hidden="true" />
                        Urutkan:{' '}
                        {sortDir === 'oldest'
                            ? 'Terlama menunggu'
                            : 'Terbaru masuk'}
                    </Button>
                </div>

                {filteredOrders.length === 0 ? (
                    <Card className="gap-0 rounded-[12px] border-border bg-card px-4 py-12 text-center shadow-none">
                        <p className="text-sm font-semibold text-foreground">
                            {flagFilter !== 'ALL'
                                ? 'Tidak ada pesanan yang cocok dengan filter'
                                : 'Antrean persetujuan kosong'}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Konfirmasi pesanan di WA Chat Simulator agar
                            pesanan masuk ke antrean ini.
                        </p>
                    </Card>
                ) : (
                    <div className="flex flex-col gap-3">
                        {filteredOrders.map((order, idx) => {
                            const tone = getPriorityTone(order);
                            const accentClass =
                                tone === 'rose'
                                    ? 'bg-destructive'
                                    : tone === 'amber'
                                      ? 'bg-[#D97706]'
                                      : 'bg-[#059669]';
                            const isManual =
                                order.buyer_decision_source === 'MANUAL';
                            const DecisionIcon = isManual
                                ? Phone
                                : MessageSquare;
                            const hasOutlier =
                                order.anomaly_flags.includes('QTY_OUTLIER');
                            const fulfillable = order.fulfillable_total ?? 0;
                            const backorder = order.backorder_total ?? 0;
                            const backorderCodes = order.backorder_codes ?? [];

                            return (
                                <Card
                                    key={order.id}
                                    className="flex flex-col gap-0 overflow-hidden rounded-[12px] border-border bg-card p-0 shadow-xs sm:flex-row sm:items-center"
                                >
                                    <div
                                        aria-hidden="true"
                                        className={cn(
                                            'h-1 w-full shrink-0 sm:h-auto sm:w-[4px] sm:self-stretch',
                                            accentClass,
                                        )}
                                    />

                                    <div className="flex min-w-0 flex-1 flex-col gap-2.5 px-5 py-4">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="shrink-0 rounded-[6px] border border-border bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-muted-foreground">
                                                #{idx + 1}
                                            </span>
                                            <span className="font-mono text-base font-bold text-foreground">
                                                {order.order_code}
                                            </span>
                                            <OrderStatusBadge
                                                status={order.status}
                                            />
                                            {order.anomaly_flags.length ===
                                            0 ? (
                                                <PillBadge tone="emerald">
                                                    Aman
                                                </PillBadge>
                                            ) : (
                                                order.anomaly_flags.map(
                                                    (flag) => (
                                                        <AnomalyFlagBadge
                                                            key={flag}
                                                            flag={flag}
                                                        />
                                                    ),
                                                )
                                            )}
                                            {hasOutlier && (
                                                <span className="text-xs font-medium text-destructive">
                                                    Melebihi 5× pesanan biasa
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                            <span className="text-sm font-semibold text-foreground">
                                                {order.buyer_name}
                                            </span>
                                            {order.buyer_phone && (
                                                <>
                                                    <span
                                                        aria-hidden="true"
                                                        className="text-muted-foreground/60"
                                                    >
                                                        ·
                                                    </span>
                                                    <span className="tabular-data text-muted-foreground">
                                                        {order.buyer_phone}
                                                    </span>
                                                </>
                                            )}
                                            <span
                                                aria-hidden="true"
                                                className="text-muted-foreground/60"
                                            >
                                                ·
                                            </span>
                                            <span className="text-muted-foreground">
                                                {order.items_count} produk
                                                {fulfillable > 0 &&
                                                    ` · ${fulfillable} dikirim`}
                                                {backorder > 0 &&
                                                    ` · ${backorder} menunggu stok`}
                                            </span>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                                            <span className="inline-flex items-center gap-1.5">
                                                <Clock
                                                    className={cn(
                                                        'size-3.5 shrink-0',
                                                        tone === 'amber'
                                                            ? 'text-[#D97706]'
                                                            : 'text-muted-foreground',
                                                    )}
                                                    aria-hidden="true"
                                                />
                                                <span>
                                                    Menunggu{' '}
                                                    <strong
                                                        className={cn(
                                                            'font-semibold',
                                                            tone === 'amber'
                                                                ? 'text-[#92400E] dark:text-amber-300'
                                                                : 'text-foreground',
                                                        )}
                                                    >
                                                        {formatWaitDuration(
                                                            order.created_at,
                                                        )}
                                                    </strong>
                                                </span>
                                            </span>

                                            {order.buyer_decision && (
                                                <span className="inline-flex items-center gap-1.5">
                                                    <DecisionIcon
                                                        className="size-3.5 shrink-0 text-muted-foreground"
                                                        aria-hidden="true"
                                                    />
                                                    <span>
                                                        Keputusan pembeli:{' '}
                                                        <strong className="font-medium text-foreground">
                                                            {formatDecisionSource(
                                                                order.buyer_decision_source,
                                                            )}{' '}
                                                            (
                                                            {formatBuyerDecision(
                                                                order.buyer_decision,
                                                            )}
                                                            )
                                                        </strong>
                                                    </span>
                                                </span>
                                            )}

                                            {backorderCodes.map((code) => (
                                                <span
                                                    key={code}
                                                    className="inline-flex items-center gap-1.5 rounded-full border border-[#C7D2FE] bg-accent px-2.5 py-0.5 font-mono text-xs font-medium text-accent-foreground"
                                                >
                                                    <Link2
                                                        className="size-3 shrink-0"
                                                        aria-hidden="true"
                                                    />
                                                    Tunggu Stok: {code}
                                                </span>
                                            ))}

                                            {!order.buyer_decision &&
                                                order.created_at && (
                                                    <span>
                                                        Masuk{' '}
                                                        {formatRelativeTime(
                                                            order.created_at,
                                                        )}
                                                    </span>
                                                )}
                                        </div>
                                    </div>

                                    <div
                                        aria-hidden="true"
                                        className="hidden h-[84px] w-px shrink-0 bg-border sm:block"
                                    />

                                    <div className="flex shrink-0 flex-row items-center justify-between gap-2.5 border-t border-border px-5 py-3.5 sm:w-[210px] sm:flex-col sm:items-end sm:justify-center sm:border-t-0 sm:py-4">
                                        <div className="flex flex-col gap-0.5 sm:items-end">
                                            <span className="text-xs text-muted-foreground">
                                                Total Pesanan
                                            </span>
                                            <span className="tabular-data text-base font-bold text-foreground">
                                                {formatRupiah(
                                                    order.total_amount,
                                                )}
                                            </span>
                                        </div>
                                        <Button
                                            asChild
                                            size="sm"
                                            className="h-9 rounded-[8px] bg-primary px-4 text-xs font-medium text-primary-foreground hover:bg-[#1E1B4B] dark:hover:bg-primary/90"
                                        >
                                            <Link href={`/orders/${order.id}`}>
                                                Tinjau & Putuskan
                                            </Link>
                                        </Button>
                                    </div>
                                </Card>
                            );
                        })}
                    </div>
                )}
            </div>
        </>
    );
}

ApprovalsIndex.layout = {
    breadcrumbs,
};
