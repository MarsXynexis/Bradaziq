import { Head, Link, router } from '@inertiajs/react';
import {
    AnomalyFlagBadge,
    OrderStatusBadge,
    SourceBadge,
} from '@/components/erp/status-badge';
import { Button } from '@/components/ui/button';
import { formatRelativeTime, formatRupiah } from '@/lib/format';
import type { BreadcrumbItem } from '@/types';

type ApprovalItem = {
    id: number;
    order_code: string;
    buyer_name: string;
    source: string;
    status: string;
    items_count: number;
    total_amount: number;
    anomaly_flags: string[];
    buyer_decision: string | null;
    buyer_decision_source: string | null;
    created_at: string | null;
};

type Props = {
    orders: ApprovalItem[];
    flaggedOnly: boolean;
    flaggedCount: number;
    totalPending: number;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Operasional', href: '/dashboard' },
    { title: 'Antrean Persetujuan', href: '/approvals' },
];

export default function ApprovalsIndex({
    orders,
    flaggedOnly,
    flaggedCount,
    totalPending,
}: Props) {
    const toggleFlagged = () => {
        router.get(
            '/approvals',
            flaggedOnly ? {} : { flagged: 1 },
            { preserveState: true, replace: true },
        );
    };

    return (
        <>
            <Head title="Antrean Persetujuan" />

            <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold text-foreground">
                            Antrean Persetujuan
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Diurutkan dari pesanan terlama yang sudah
                            dikonfirmasi pembeli dan menunggu otorisasi Manajer.
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            variant={flaggedOnly ? 'default' : 'outline'}
                            className="min-h-[40px]"
                            onClick={toggleFlagged}
                        >
                            {flaggedOnly
                                ? `Menampilkan Flag (${flaggedCount})`
                                : `Hanya Perlu Perhatian (${flaggedCount})`}
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-border bg-card p-4">
                        <p className="text-xs font-medium text-muted-foreground">
                            Total Menunggu Persetujuan
                        </p>
                        <p className="tabular-data mt-1 text-2xl font-bold text-foreground">
                            {totalPending} SO
                        </p>
                    </div>
                    <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-4 dark:border-amber-800 dark:bg-amber-950/30">
                        <p className="text-xs font-medium text-[#78350F] dark:text-amber-200">
                            Dengan Flag Peringatan
                        </p>
                        <p className="tabular-data mt-1 text-2xl font-bold text-[#78350F] dark:text-amber-100">
                            {flaggedCount} SO
                        </p>
                    </div>
                </div>

                {orders.length === 0 ? (
                    <section className="rounded-lg border border-border bg-card px-4 py-12 text-center">
                        <p className="text-sm font-medium text-foreground">
                            {flaggedOnly
                                ? 'Tidak ada pesanan dengan flag peringatan'
                                : 'Antrean persetujuan kosong'}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Konfirmasi pesanan di WA Chat Simulator agar pesanan
                            masuk ke antrean ini.
                        </p>
                    </section>
                ) : (
                    <ol className="space-y-3">
                        {orders.map((order, idx) => (
                            <li
                                key={order.id}
                                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card p-4"
                            >
                                <div className="min-w-0 flex-1 space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-mono text-xs text-muted-foreground">
                                            #{idx + 1}
                                        </span>
                                        <span className="font-mono text-sm font-bold text-foreground">
                                            {order.order_code}
                                        </span>
                                        <OrderStatusBadge
                                            status={order.status}
                                        />
                                        <SourceBadge source={order.source} />
                                    </div>
                                    <p className="text-sm font-medium text-foreground">
                                        {order.buyer_name} ({order.items_count}{' '}
                                        item) | Masuk{' '}
                                        {formatRelativeTime(order.created_at)}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {order.buyer_decision && (
                                            <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                                                Keputusan:{' '}
                                                {order.buyer_decision} (
                                                {order.buyer_decision_source})
                                            </span>
                                        )}
                                        {order.anomaly_flags.map((flag) => (
                                            <AnomalyFlagBadge
                                                key={flag}
                                                flag={flag}
                                            />
                                        ))}
                                    </div>
                                </div>

                                <div className="flex shrink-0 flex-col items-end gap-2">
                                    <div className="text-right">
                                        <span className="block text-xs text-muted-foreground">
                                            Total Pesanan
                                        </span>
                                        <span className="tabular-data text-lg font-bold text-foreground">
                                            {formatRupiah(order.total_amount)}
                                        </span>
                                    </div>
                                    <Button asChild className="min-h-[40px]">
                                        <Link href={`/orders/${order.id}`}>
                                            Tinjau & Putuskan
                                        </Link>
                                    </Button>
                                </div>
                            </li>
                        ))}
                    </ol>
                )}
            </main>
        </>
    );
}

ApprovalsIndex.layout = {
    breadcrumbs,
};
