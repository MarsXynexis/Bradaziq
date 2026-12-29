import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, MessageSquare } from 'lucide-react';
import {
    AnomalyFlagBadge,
    ChannelBadge,
    OrderStatusBadge,
} from '@/components/erp/status-badge';
import { Button } from '@/components/ui/button';
import { formatDateTime, formatRupiah, formatShortDate } from '@/lib/format';
import type { BreadcrumbItem } from '@/types';

type Props = {
    buyer: {
        id: number;
        store_name: string;
        owner_name: string;
        phone: string;
        address: string | null;
        channel: string;
        last_inbound_at: string | null;
        created_at: string | null;
    };
    stats: {
        paid_total: number;
        paid_count: number;
        active_count: number;
        pending_approval_count: number;
        waiting_stock_count: number;
    };
    orders: Array<{
        id: number;
        order_code: string;
        source: string;
        status: string;
        total_amount: number;
        anomaly_flags: string[];
        created_at: string | null;
    }>;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Mitra Pembeli', href: '/buyers' },
    { title: 'Detail Mitra', href: '#' },
];

export default function BuyerShow({ buyer, stats, orders }: Props) {
    return (
        <>
            <Head title={`${buyer.store_name} - Mitra Pembeli`} />

            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <Link
                            href="/buyers"
                            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                        >
                            <ArrowLeft
                                className="size-3.5"
                                aria-hidden="true"
                            />
                            Kembali ke Mitra Pembeli
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                            <h1 className="text-2xl font-bold text-foreground">
                                {buyer.store_name}
                            </h1>
                            <ChannelBadge channel={buyer.channel} />
                        </div>
                    </div>

                    <Button asChild className="min-h-[40px]">
                        <Link href={`/simulator?buyer=${buyer.id}`}>
                            <MessageSquare
                                className="size-4"
                                aria-hidden="true"
                            />
                            Buka di Simulator
                        </Link>
                    </Button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-lg border border-border bg-card p-4">
                        <p className="text-xs text-muted-foreground">
                            Total Transaksi (Lunas)
                        </p>
                        <p className="tabular-data mt-1 text-2xl font-bold text-foreground">
                            {formatRupiah(stats.paid_total)}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {stats.paid_count} pesanan selesai dibayar
                        </p>
                    </div>
                    <div className="rounded-lg border border-border bg-card p-4">
                        <p className="text-xs text-muted-foreground">
                            Pesanan Aktif
                        </p>
                        <p className="tabular-data mt-1 text-2xl font-bold text-foreground">
                            {stats.active_count}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {stats.pending_approval_count} menunggu persetujuan,{' '}
                            {stats.waiting_stock_count} menunggu stok
                        </p>
                    </div>
                    <div className="rounded-lg border border-border bg-card p-4">
                        <p className="text-xs text-muted-foreground">
                            Pesan Masuk Terakhir
                        </p>
                        <p className="mt-1 text-sm font-semibold text-foreground">
                            {formatDateTime(buyer.last_inbound_at)}
                        </p>
                        <p className="mt-1 font-mono text-xs text-muted-foreground">
                            {buyer.phone}
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-[0.38fr_0.62fr]">
                    <section className="rounded-lg border border-border bg-card p-5">
                        <h2 className="text-[15px] font-medium text-foreground">
                            Profil & Pengiriman
                        </h2>
                        <dl className="mt-4 space-y-3 text-sm">
                            <div>
                                <dt className="text-xs text-muted-foreground">
                                    Penanggung Jawab
                                </dt>
                                <dd className="font-medium text-foreground">
                                    {buyer.owner_name}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs text-muted-foreground">
                                    Nomor WhatsApp
                                </dt>
                                <dd className="font-mono text-xs font-medium text-foreground">
                                    {buyer.phone}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs text-muted-foreground">
                                    Alamat
                                </dt>
                                <dd className="text-foreground">
                                    {buyer.address || '-'}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs text-muted-foreground">
                                    Terdaftar Sejak
                                </dt>
                                <dd className="text-foreground">
                                    {formatShortDate(buyer.created_at)}
                                </dd>
                            </div>
                        </dl>
                    </section>

                    <section className="rounded-lg border border-border bg-card">
                        <div className="flex items-center justify-between border-b border-border px-4 py-3">
                            <h2 className="text-[15px] font-medium text-foreground">
                                Riwayat Pesanan
                            </h2>
                            <span className="text-xs text-muted-foreground">
                                {orders.length} terbaru
                            </span>
                        </div>
                        {orders.length === 0 ? (
                            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                                Mitra ini belum memiliki pesanan.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[520px] text-left text-sm">
                                    <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                                        <tr>
                                            <th className="px-4 py-2.5">
                                                Kode SO
                                            </th>
                                            <th className="px-4 py-2.5">
                                                Tanggal
                                            </th>
                                            <th className="px-4 py-2.5 text-right">
                                                Total
                                            </th>
                                            <th className="px-4 py-2.5">
                                                Status
                                            </th>
                                            <th className="px-4 py-2.5 text-right">
                                                Detail
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {orders.map((order) => (
                                            <tr key={order.id}>
                                                <td className="px-4 py-3">
                                                    <span className="block font-mono text-xs font-semibold">
                                                        {order.order_code}
                                                    </span>
                                                    <div className="mt-1 flex flex-wrap gap-1">
                                                        {order.anomaly_flags.map(
                                                            (flag) => (
                                                                <AnomalyFlagBadge
                                                                    key={flag}
                                                                    flag={flag}
                                                                />
                                                            ),
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-xs text-muted-foreground">
                                                    {formatShortDate(
                                                        order.created_at,
                                                    )}
                                                </td>
                                                <td className="tabular-data px-4 py-3 text-right font-medium">
                                                    {formatRupiah(
                                                        order.total_amount,
                                                    )}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <OrderStatusBadge
                                                        status={order.status}
                                                    />
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <Button
                                                        asChild
                                                        variant="outline"
                                                        size="sm"
                                                    >
                                                        <Link
                                                            href={`/orders/${order.id}`}
                                                        >
                                                            Lihat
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
                </div>
            </div>
        </>
    );
}

BuyerShow.layout = {
    breadcrumbs,
};
