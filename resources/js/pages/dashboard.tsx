import { Head, Link } from '@inertiajs/react';
import { AlertTriangle, CheckSquare, Clock } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
    buildClientPaginator,
    PaginationBar,
} from '@/components/erp/pagination-bar';
import { AnomalyFlagBadge, PillBadge } from '@/components/erp/status-badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { useLiveReload } from '@/hooks/use-live-reload';
import { formatRelativeTime, formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem } from '@/types';

type BlockedOrder = {
    id: number;
    order_code: string;
    buyer_name: string;
    status: string;
    anomaly_flags: string[];
    unmapped_count: number;
};

type Props = {
    statusCounts: Record<string, number>;
    pendingQueue: Array<{
        id: number;
        order_code: string;
        buyer_name: string;
        total_amount: number;
        anomaly_flags: string[];
        created_at: string | null;
    }>;
    lowStockCount: number;
    lowStockProducts: Array<{
        id: number;
        sku: string;
        name: string;
        unit: string;
        on_hand: number;
        reserved: number;
        available: number;
        min_stock: number;
        waiting_backorder_qty?: number;
    }>;
    blockedOrders?: BlockedOrder[];
    paidTodayTotal: number;
    paidTodayCount: number;
};

const KPI_TONE_CLASS = {
    indigo: {
        icon: 'border-[#C7D2FE] bg-[#EEF2FF] text-[#312E81] dark:border-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200',
    },
    amber: {
        icon: 'border-[#FDE68A] bg-[#FFFBEB] text-[#D97706] dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    },
    emerald: {
        icon: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#059669] dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    },
} as const;

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Operasional', href: '/dashboard' },
    { title: 'Dasbor Operasional', href: '/dashboard' },
];

export default function Dashboard({
    statusCounts,
    pendingQueue,
    lowStockCount,
    lowStockProducts,
    blockedOrders = [],
    paidTodayTotal,
}: Props) {
    useLiveReload({
        only: [
            'statusCounts',
            'pendingQueue',
            'lowStockCount',
            'lowStockProducts',
            'blockedOrders',
            'paidTodayTotal',
            'paidTodayCount',
            'navCounts',
        ],
        channelName: 'agent-feed',
        intervalMs: 30000,
    });
    const kpis = [
        {
            label: 'Menunggu Persetujuan',
            value: `${statusCounts.PENDING_APPROVAL ?? 0} Pesanan`,
            href: '/approvals',
            icon: Clock,
            tone: 'indigo' as const,
        },
        {
            label: 'Produk Stok Tipis / Menunggu Restock',
            value: `${lowStockCount} Produk`,
            href: '/inventory?low=1',
            icon: AlertTriangle,
            tone: 'amber' as const,
        },
        {
            label: 'Pesanan Lunas Hari Ini',
            value: formatRupiah(paidTodayTotal),
            href: '/orders?status=PAID',
            icon: CheckSquare,
            tone: 'emerald' as const,
        },
    ];

    const [blockedPage, setBlockedPage] = useState(1);
    const [lowStockPage, setLowStockPage] = useState(1);

    const blockedPaginator = useMemo(
        () => buildClientPaginator(blockedOrders, blockedPage, 5),
        [blockedOrders, blockedPage],
    );
    const lowStockPaginator = useMemo(
        () => buildClientPaginator(lowStockProducts, lowStockPage, 5),
        [lowStockProducts, lowStockPage],
    );

    const blockedTotal =
        (statusCounts.WAITING_STOCK ?? 0) +
        (statusCounts.NEEDS_REVIEW ?? 0) +
        (statusCounts.AWAITING_BUYER ?? 0);

    return (
        <>
            <Head title="Dasbor Operasional" />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">
                        Dasbor Operasional
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Ringkasan antrean persetujuan, stok kritis, dan pesanan
                        lunas hari ini.
                    </p>
                </div>

                <section
                    aria-label="Ringkasan operasional"
                    className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-3"
                >
                    {kpis.map((kpi) => {
                        const tone = KPI_TONE_CLASS[kpi.tone];

                        return (
                            <Link
                                key={kpi.label}
                                href={kpi.href}
                                className="group h-full"
                            >
                                <Card className="flex h-full flex-col justify-between gap-3 rounded-[12px] border border-border bg-card p-5 shadow-none transition-colors group-hover:border-[#C7D2FE]">
                                    <div className="flex items-start justify-between gap-3">
                                        <span className="text-sm leading-snug font-medium text-muted-foreground">
                                            {kpi.label}
                                        </span>
                                        <span
                                            className={cn(
                                                'flex size-8 shrink-0 items-center justify-center rounded-[8px] border',
                                                tone.icon,
                                            )}
                                        >
                                            <kpi.icon
                                                className="size-4"
                                                aria-hidden="true"
                                            />
                                        </span>
                                    </div>
                                    <p className="font-sans text-2xl leading-tight font-bold tracking-tight text-foreground tabular-nums">
                                        {kpi.value}
                                    </p>
                                </Card>
                            </Link>
                        );
                    })}
                </section>

                <Card className="gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                    <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border px-5 py-4">
                        <div className="min-w-0 space-y-0.5">
                            <CardTitle className="text-base font-semibold">
                                Antrean Persetujuan
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Pesanan terkonfirmasi pembeli, diurutkan dari
                                yang paling awal.
                            </CardDescription>
                        </div>
                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="h-11 shrink-0 rounded-[6px] text-xs font-medium md:h-8"
                        >
                            <Link href="/approvals">Lihat Semua</Link>
                        </Button>
                    </CardHeader>

                    {pendingQueue.length === 0 ? (
                        <CardContent className="px-5 py-10 text-center">
                            <p className="text-sm font-semibold text-foreground">
                                Tidak ada pesanan menunggu persetujuan
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Kirim pesanan baru dari WA Chat Simulator untuk
                                menguji alur persetujuan manajer.
                            </p>
                        </CardContent>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[680px] text-left text-sm">
                                <thead className="border-b border-border bg-muted/30 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-5 py-2.5">
                                            No. Pesanan
                                        </th>
                                        <th className="px-3 py-2.5">
                                            Mitra Pembeli
                                        </th>
                                        <th className="px-3 py-2.5 text-center">
                                            Status
                                        </th>
                                        <th className="px-3 py-2.5 text-left">
                                            Total
                                        </th>
                                        <th className="px-3 py-2.5 text-center">
                                            Waktu
                                        </th>
                                        <th className="px-5 py-2.5 text-right">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {pendingQueue.map((order, idx) => (
                                        <tr
                                            key={order.id}
                                            className="hover:bg-muted/20"
                                        >
                                            <td className="px-5 py-3.5 font-mono text-xs font-medium whitespace-nowrap text-muted-foreground">
                                                {order.order_code}
                                            </td>
                                            <td className="px-3 py-3.5 text-sm font-semibold text-foreground">
                                                {order.buyer_name}
                                            </td>
                                            <td className="px-3 py-3.5">
                                                <div className="flex flex-wrap justify-center gap-1">
                                                    {order.anomaly_flags
                                                        .length === 0 ? (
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
                                                </div>
                                            </td>
                                            <td className="tabular-data px-3 py-3.5 text-left text-xs font-semibold whitespace-nowrap text-foreground">
                                                {formatRupiah(
                                                    order.total_amount,
                                                )}
                                            </td>
                                            <td className="px-3 py-3.5 text-center text-xs whitespace-nowrap text-muted-foreground">
                                                {formatRelativeTime(
                                                    order.created_at,
                                                )}
                                            </td>
                                            <td className="px-5 py-3.5 text-right">
                                                <Button
                                                    asChild
                                                    variant={
                                                        idx === 0
                                                            ? 'default'
                                                            : 'outline'
                                                    }
                                                    size="sm"
                                                    className={cn(
                                                        'h-11 rounded-[6px] px-3.5 text-xs font-medium md:h-8',
                                                        idx === 0 &&
                                                            'bg-[#312E81] text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground',
                                                    )}
                                                >
                                                    <Link
                                                        href={`/orders/${order.id}`}
                                                    >
                                                        Tinjau
                                                    </Link>
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Card>

                <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">
                    <Card className="flex h-full flex-col gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                        <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border px-5 py-4">
                            <div className="min-w-0 space-y-0.5">
                                <CardTitle className="text-base font-semibold">
                                    Pesanan Tertahan
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Menunggu stok, pencocokan produk, atau
                                    konfirmasi pembeli
                                </CardDescription>
                            </div>
                            <span className="tabular-data shrink-0 text-xs font-medium whitespace-nowrap text-muted-foreground">
                                {blockedTotal} Pesanan
                            </span>
                        </CardHeader>

                        {blockedOrders.length > 0 ? (
                            <>
                                <ul className="divide-y divide-border">
                                    {blockedPaginator.data.map((order) => {
                                        const isWaitingStock =
                                            order.status === 'WAITING_STOCK';
                                        const isAwaitingBuyer =
                                            order.status === 'AWAITING_BUYER';
                                        const badgeLabel = isWaitingStock
                                            ? 'Menunggu Stok'
                                            : isAwaitingBuyer
                                              ? 'Menunggu Pembeli'
                                              : 'Produk Belum Cocok';
                                        const badgeTone = isAwaitingBuyer
                                            ? 'indigo'
                                            : 'amber';
                                        const description = isWaitingStock
                                            ? 'Menunggu barang masuk sebelum dipenuhi'
                                            : isAwaitingBuyer
                                              ? 'Menunggu konfirmasi dari pembeli'
                                              : order.unmapped_count > 0
                                                ? `${order.unmapped_count} produk belum cocok`
                                                : 'Perlu verifikasi produk / pembeli';
                                        const actionHref = isWaitingStock
                                            ? '/inventory'
                                            : `/orders/${order.id}`;
                                        const actionLabel = isWaitingStock
                                            ? 'Isi Stok'
                                            : isAwaitingBuyer
                                              ? 'Lihat'
                                              : 'Pilih Produk';

                                        return (
                                            <li
                                                key={order.id}
                                                className="flex items-center justify-between gap-3 px-5 py-3.5"
                                            >
                                                <div className="min-w-0 space-y-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="truncate text-sm font-semibold text-foreground">
                                                            {order.buyer_name}
                                                        </span>
                                                        <PillBadge
                                                            tone={badgeTone}
                                                        >
                                                            {badgeLabel}
                                                        </PillBadge>
                                                    </div>
                                                    <p className="text-xs text-muted-foreground">
                                                        <span className="font-mono">
                                                            {order.order_code}
                                                        </span>{' '}
                                                        · {description}
                                                    </p>
                                                </div>

                                                <Button
                                                    asChild
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-11 shrink-0 rounded-[6px] text-xs font-medium md:h-8"
                                                >
                                                    <Link href={actionHref}>
                                                        {actionLabel}
                                                    </Link>
                                                </Button>
                                            </li>
                                        );
                                    })}
                                </ul>
                                <PaginationBar
                                    paginator={blockedPaginator}
                                    label="pesanan"
                                    onPageChange={setBlockedPage}
                                    className="mt-auto"
                                />
                            </>
                        ) : (
                            <CardContent className="flex flex-1 flex-col divide-y divide-border p-0">
                                <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                                    <div className="min-w-0 space-y-0.5">
                                        <p className="text-sm font-semibold text-foreground">
                                            Menunggu Stok
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {statusCounts.WAITING_STOCK ?? 0}{' '}
                                            pesanan menunggu barang masuk
                                        </p>
                                    </div>
                                    <Button
                                        asChild
                                        variant="outline"
                                        size="sm"
                                        className="h-11 shrink-0 rounded-[6px] text-xs font-medium md:h-8"
                                    >
                                        <Link href="/orders?status=WAITING_STOCK">
                                            Buka
                                        </Link>
                                    </Button>
                                </div>
                                <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                                    <div className="min-w-0 space-y-0.5">
                                        <p className="text-sm font-semibold text-foreground">
                                            Produk Belum Cocok
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {statusCounts.NEEDS_REVIEW ?? 0}{' '}
                                            pesanan menunggu pemilihan produk /
                                            data pembeli
                                        </p>
                                    </div>
                                    <Button
                                        asChild
                                        variant="outline"
                                        size="sm"
                                        className="h-11 shrink-0 rounded-[6px] text-xs font-medium md:h-8"
                                    >
                                        <Link href="/orders?status=NEEDS_REVIEW">
                                            Buka
                                        </Link>
                                    </Button>
                                </div>
                                <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                                    <div className="min-w-0 space-y-0.5">
                                        <p className="text-sm font-semibold text-foreground">
                                            Menunggu Pembeli
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {statusCounts.AWAITING_BUYER ?? 0}{' '}
                                            pesanan menunggu konfirmasi pembeli
                                        </p>
                                    </div>
                                    <Button
                                        asChild
                                        variant="outline"
                                        size="sm"
                                        className="h-11 shrink-0 rounded-[6px] text-xs font-medium md:h-8"
                                    >
                                        <Link href="/orders?status=AWAITING_BUYER">
                                            Buka
                                        </Link>
                                    </Button>
                                </div>
                            </CardContent>
                        )}
                    </Card>

                    <Card className="flex h-full flex-col gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                        <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border px-5 py-4">
                            <div className="min-w-0 space-y-0.5">
                                <CardTitle className="text-base font-semibold">
                                    Stok Kritis
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Produk habis atau menipis di gudang
                                </CardDescription>
                            </div>
                            <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-11 shrink-0 rounded-[6px] text-xs font-medium md:h-8"
                            >
                                <Link href="/inventory">
                                    Input Barang Masuk
                                </Link>
                            </Button>
                        </CardHeader>

                        {lowStockProducts.length === 0 ? (
                            <CardContent className="flex flex-1 items-center justify-center px-5 py-10 text-center text-xs text-muted-foreground">
                                Seluruh produk berada di atas batas minimum
                                stok.
                            </CardContent>
                        ) : (
                            <>
                                <ul className="divide-y divide-border">
                                    {lowStockPaginator.data.map((product) => {
                                        const isOut = product.available <= 0;
                                        const shortage = Math.max(
                                            0,
                                            product.min_stock -
                                                product.available,
                                        );
                                        const pct =
                                            product.min_stock > 0
                                                ? Math.min(
                                                      100,
                                                      Math.round(
                                                          (product.available /
                                                              product.min_stock) *
                                                              100,
                                                      ),
                                                  )
                                                : 0;
                                        const waitingQty =
                                            product.waiting_backorder_qty ?? 0;

                                        return (
                                            <li
                                                key={product.id}
                                                className="space-y-2.5 px-5 py-4"
                                            >
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="min-w-0 space-y-0.5">
                                                        <p className="truncate text-sm font-semibold text-foreground">
                                                            {product.name}
                                                        </p>
                                                        <p className="text-xs text-muted-foreground">
                                                            <span className="font-mono">
                                                                {product.sku}
                                                            </span>
                                                            {waitingQty > 0 && (
                                                                <>
                                                                    {' · '}
                                                                    <span className="font-medium text-[#B45309] dark:text-amber-300">
                                                                        Pengiriman{' '}
                                                                        {
                                                                            waitingQty
                                                                        }{' '}
                                                                        {
                                                                            product.unit
                                                                        }{' '}
                                                                        menunggu
                                                                        stok
                                                                    </span>
                                                                </>
                                                            )}
                                                        </p>
                                                    </div>
                                                    <div className="flex shrink-0 items-center justify-end gap-1.5">
                                                        <PillBadge
                                                            tone={
                                                                isOut
                                                                    ? 'rose'
                                                                    : 'amber'
                                                            }
                                                        >
                                                            {isOut
                                                                ? 'Habis'
                                                                : 'Menipis'}
                                                        </PillBadge>
                                                    </div>
                                                </div>

                                                <div className="space-y-1.5">
                                                    <div
                                                        className={cn(
                                                            'h-2 w-full overflow-hidden rounded-full',
                                                            isOut
                                                                ? 'border border-[#FCA5A5] bg-[#FFF1F2] dark:border-rose-700 dark:bg-rose-950/30'
                                                                : 'bg-muted',
                                                        )}
                                                    >
                                                        {pct > 0 && (
                                                            <div
                                                                className={cn(
                                                                    'h-full rounded-full transition-all',
                                                                    isOut
                                                                        ? 'bg-[#E11D48]'
                                                                        : 'bg-[#D97706]',
                                                                )}
                                                                style={{
                                                                    width: `${pct}%`,
                                                                }}
                                                            />
                                                        )}
                                                    </div>
                                                    <div className="flex items-center justify-between gap-2 text-xs">
                                                        <span className="text-muted-foreground">
                                                            Sisa{' '}
                                                            <span
                                                                className={cn(
                                                                    'font-semibold tabular-nums',
                                                                    isOut
                                                                        ? 'text-[#BE123C] dark:text-rose-300'
                                                                        : 'text-foreground',
                                                                )}
                                                            >
                                                                {
                                                                    product.available
                                                                }{' '}
                                                                {product.unit}
                                                            </span>{' '}
                                                            dari min.{' '}
                                                            <span className="tabular-nums">
                                                                {
                                                                    product.min_stock
                                                                }{' '}
                                                                {product.unit}
                                                            </span>
                                                        </span>
                                                        {shortage > 0 && (
                                                            <span
                                                                className={cn(
                                                                    'shrink-0 font-medium tabular-nums',
                                                                    isOut
                                                                        ? 'text-[#BE123C] dark:text-rose-300'
                                                                        : 'text-[#B45309] dark:text-amber-300',
                                                                )}
                                                            >
                                                                Kurang{' '}
                                                                {shortage}{' '}
                                                                {product.unit}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                                <PaginationBar
                                    paginator={lowStockPaginator}
                                    label="produk"
                                    onPageChange={setLowStockPage}
                                    className="mt-auto"
                                />
                            </>
                        )}
                    </Card>
                </div>
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs,
};
