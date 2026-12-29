import { Head, Link } from '@inertiajs/react';
import {
    AlertTriangle,
    CheckSquare,
    Clock,
    CreditCard,
    Warehouse,
} from 'lucide-react';
import { AgentLogPanel } from '@/components/erp/agent-log-panel';
import { AnomalyFlagBadge } from '@/components/erp/status-badge';
import { Button } from '@/components/ui/button';
import { formatRelativeTime, formatRupiah } from '@/lib/format';
import type { AgentStepData, BreadcrumbItem } from '@/types';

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
    }>;
    paidTodayTotal: number;
    paidTodayCount: number;
    recentAgentSteps: AgentStepData[];
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Operasional', href: '/dashboard' },
    { title: 'Dasbor Operasional', href: '/dashboard' },
];

export default function Dashboard({
    statusCounts,
    pendingQueue,
    lowStockCount,
    lowStockProducts,
    paidTodayTotal,
    paidTodayCount,
    recentAgentSteps,
}: Props) {
    const kpis = [
        {
            label: 'Menunggu Persetujuan',
            value: `${statusCounts.PENDING_APPROVAL ?? 0} SO`,
            hint: `${statusCounts.NEEDS_REVIEW ?? 0} perlu tinjauan Admin`,
            href: '/approvals',
            icon: CheckSquare,
            tone: 'text-[#D97706]',
        },
        {
            label: 'Menunggu Pembayaran',
            value: `${statusCounts.AWAITING_PAYMENT ?? 0} SO`,
            hint: `${statusCounts.AWAITING_BUYER ?? 0} menunggu balasan pembeli`,
            href: '/orders?status=AWAITING_PAYMENT',
            icon: Clock,
            tone: 'text-[#312E81] dark:text-indigo-300',
        },
        {
            label: 'Nilai Lunas Hari Ini',
            value: formatRupiah(paidTodayTotal),
            hint: `${paidTodayCount} invoice lunas hari ini`,
            href: '/orders?status=PAID',
            icon: CreditCard,
            tone: 'text-[#059669]',
        },
        {
            label: 'Stok Menipis / Backorder',
            value: `${lowStockCount} SKU`,
            hint: `${statusCounts.WAITING_STOCK ?? 0} SO menunggu stok`,
            href: '/inventory?low=1',
            icon: Warehouse,
            tone: 'text-[#E11D48]',
        },
    ];

    return (
        <>
            <Head title="Dasbor Operasional" />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 p-4 md:p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold text-foreground">
                            Dasbor Operasional
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Pantau antrean persetujuan Manajer, kondisi stok,
                            dan aktivitas asisten AI secara langsung.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            asChild
                            variant="outline"
                            className="min-h-[40px]"
                        >
                            <Link href="/simulator">WA Chat Simulator</Link>
                        </Button>
                        <Button asChild className="min-h-[40px]">
                            <Link href="/approvals">Buka Antrean</Link>
                        </Button>
                    </div>
                </div>

                <section
                    aria-label="Ringkasan operasional"
                    className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
                >
                    {kpis.map((kpi) => (
                        <Link
                            key={kpi.label}
                            href={kpi.href}
                            className="group rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-secondary/20"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-muted-foreground">
                                    {kpi.label}
                                </span>
                                <kpi.icon
                                    className={`size-4 ${kpi.tone}`}
                                    aria-hidden="true"
                                />
                            </div>
                            <p className="tabular-data mt-2 text-2xl font-bold text-foreground">
                                {kpi.value}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {kpi.hint}
                            </p>
                        </Link>
                    ))}
                </section>

                <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.35fr_0.65fr]">
                    <div className="flex min-w-0 flex-col gap-6">
                        <section className="rounded-lg border border-border bg-card">
                            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                                <div>
                                    <h2 className="text-[15px] font-medium text-foreground">
                                        Antrean Persetujuan (Terlama)
                                    </h2>
                                    <p className="text-xs text-muted-foreground">
                                        Pesanan yang sudah dikonfirmasi pembeli
                                        dan menunggu keputusan Manajer.
                                    </p>
                                </div>
                                <Button asChild variant="outline" size="sm">
                                    <Link href="/approvals">Lihat Semua</Link>
                                </Button>
                            </div>

                            {pendingQueue.length === 0 ? (
                                <div className="px-4 py-8 text-center">
                                    <p className="text-sm font-medium text-foreground">
                                        Tidak ada pesanan menunggu persetujuan
                                    </p>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Kirim pesanan baru dari WA Chat
                                        Simulator untuk menguji alur HITL.
                                    </p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[540px] text-left text-sm">
                                        <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                                            <tr>
                                                <th className="px-4 py-2.5">
                                                    Kode SO
                                                </th>
                                                <th className="px-4 py-2.5">
                                                    Mitra Pembeli
                                                </th>
                                                <th className="px-4 py-2.5">
                                                    Flag
                                                </th>
                                                <th className="px-4 py-2.5 text-right">
                                                    Total
                                                </th>
                                                <th className="px-4 py-2.5 text-right">
                                                    Aksi
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border">
                                            {pendingQueue.map((order) => (
                                                <tr
                                                    key={order.id}
                                                    className="hover:bg-muted/30"
                                                >
                                                    <td className="px-4 py-3">
                                                        <span className="tabular-data block text-xs font-semibold text-foreground">
                                                            {order.order_code}
                                                        </span>
                                                        <span className="text-[11px] text-muted-foreground">
                                                            {formatRelativeTime(
                                                                order.created_at,
                                                            )}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 font-medium text-foreground">
                                                        {order.buyer_name}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex flex-wrap gap-1">
                                                            {order.anomaly_flags
                                                                .length ===
                                                            0 ? (
                                                                <span className="text-xs text-muted-foreground">
                                                                    Normal
                                                                </span>
                                                            ) : (
                                                                order.anomaly_flags.map(
                                                                    (flag) => (
                                                                        <AnomalyFlagBadge
                                                                            key={
                                                                                flag
                                                                            }
                                                                            flag={
                                                                                flag
                                                                            }
                                                                        />
                                                                    ),
                                                                )
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="tabular-data px-4 py-3 text-right font-medium text-foreground">
                                                        {formatRupiah(
                                                            order.total_amount,
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <Button
                                                            asChild
                                                            size="sm"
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
                        </section>

                        <section className="rounded-lg border border-border bg-card">
                            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                                <div className="flex items-center gap-2">
                                    <AlertTriangle
                                        className="size-4 text-[#D97706]"
                                        aria-hidden="true"
                                    />
                                    <h2 className="text-[15px] font-medium text-foreground">
                                        Produk Stok Menipis
                                    </h2>
                                </div>
                                <Button asChild variant="outline" size="sm">
                                    <Link href="/inventory">Kelola Stok</Link>
                                </Button>
                            </div>

                            {lowStockProducts.length === 0 ? (
                                <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                                    Seluruh produk berada di atas batas minimum
                                    stok.
                                </p>
                            ) : (
                                <ul className="divide-y divide-border">
                                    {lowStockProducts.map((product) => (
                                        <li
                                            key={product.id}
                                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                                        >
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium text-foreground">
                                                    {product.name}
                                                </p>
                                                <p className="font-mono text-xs text-muted-foreground">
                                                    {product.sku} | Min.{' '}
                                                    {product.min_stock}{' '}
                                                    {product.unit}
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <p className="tabular-data text-sm font-semibold text-[#881337] dark:text-rose-300">
                                                    Fisik: {product.on_hand}{' '}
                                                    {product.unit}
                                                </p>
                                                <p className="tabular-data text-xs text-muted-foreground">
                                                    Tersedia:{' '}
                                                    {product.available} (
                                                    reserved: {product.reserved}
                                                    )
                                                </p>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    </div>

                    <AgentLogPanel
                        title="Feed Eksekusi Agen (Global)"
                        initialSteps={recentAgentSteps}
                        channelName="agent-feed"
                        reloadOnly={['recentAgentSteps']}
                        showOrderCode
                    />
                </div>
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs,
};
