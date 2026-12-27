import { Head, Link, router } from '@inertiajs/react';
import { Search } from 'lucide-react';
import { useState } from 'react';
import {
    AnomalyFlagBadge,
    OrderStatusBadge,
    SourceBadge,
} from '@/components/erp/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatRelativeTime, formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem, Paginated } from '@/types';

type OrderRow = {
    id: number;
    order_code: string;
    buyer_name: string;
    source: string;
    status: string;
    revision: number;
    items_count: number;
    total_amount: number;
    anomaly_flags: string[];
    created_at: string | null;
};

type Props = {
    orders: Paginated<OrderRow>;
    filters: { q: string; status: string; source: string };
    statusCounts: Record<string, number>;
};

const QUICK_FILTERS = [
    { key: '', label: 'Semua' },
    { key: 'PROCESSING', label: 'Diproses AI' },
    { key: 'NEEDS_REVIEW', label: 'Perlu Tinjauan' },
    { key: 'AWAITING_BUYER', label: 'Menunggu Pembeli' },
    { key: 'PENDING_APPROVAL', label: 'Menunggu Persetujuan' },
    { key: 'AWAITING_PAYMENT', label: 'Menunggu Pembayaran' },
    { key: 'PAID', label: 'Lunas' },
    { key: 'WAITING_STOCK', label: 'Menunggu Stok' },
    { key: 'AGENT_FAILED', label: 'Agen Gagal' },
];

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Operasional', href: '/dashboard' },
    { title: 'Incoming Orders', href: '/orders' },
];

export default function OrdersIndex({ orders, filters, statusCounts }: Props) {
    const [search, setSearch] = useState(filters.q);

    const applyFilter = (next: Partial<typeof filters>) => {
        router.get(
            '/orders',
            {
                q: next.q ?? filters.q,
                status: next.status ?? filters.status,
                source: next.source ?? filters.source,
            },
            { preserveState: true, replace: true },
        );
    };

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        applyFilter({ q: search });
    };

    return (
        <>
            <Head title="Incoming Orders" />

            <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold text-foreground">
                            Incoming Orders
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Seluruh pesanan masuk dari WhatsApp, Simulator,
                            unggahan PO, dan tempel teks.
                        </p>
                    </div>
                </div>

                <div className="space-y-3 rounded-lg border border-border bg-card p-4">
                    <div className="flex flex-wrap items-center gap-3">
                        <form
                            onSubmit={handleSearchSubmit}
                            className="relative flex min-w-[240px] flex-1 gap-2"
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
                                    placeholder="Cari kode SO atau nama toko..."
                                    aria-label="Cari pesanan"
                                    className="h-10 pl-9"
                                />
                            </div>
                            <Button
                                type="submit"
                                variant="secondary"
                                className="h-10"
                            >
                                Cari
                            </Button>
                        </form>

                        <select
                            aria-label="Filter sumber pesanan"
                            value={filters.source}
                            onChange={(e) =>
                                applyFilter({ source: e.target.value })
                            }
                            className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
                        >
                            <option value="">Semua Sumber</option>
                            <option value="WA_WEBHOOK">WhatsApp</option>
                            <option value="SIMULATOR">Simulator</option>
                            <option value="UPLOAD">Unggah PO</option>
                            <option value="PASTE">Tempel Teks</option>
                        </select>
                    </div>

                    <div
                        className="flex flex-wrap gap-1.5"
                        role="group"
                        aria-label="Filter status pesanan"
                    >
                        {QUICK_FILTERS.map((item) => {
                            const active = filters.status === item.key;
                            const count =
                                item.key === ''
                                    ? Object.values(statusCounts).reduce(
                                          (a, b) => a + b,
                                          0,
                                      )
                                    : (statusCounts[item.key] ?? 0);

                            return (
                                <button
                                    key={item.key || 'all'}
                                    type="button"
                                    onClick={() =>
                                        applyFilter({ status: item.key })
                                    }
                                    className={cn(
                                        'inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors',
                                        active
                                            ? 'border-primary bg-primary text-primary-foreground'
                                            : 'border-border bg-background text-foreground hover:bg-muted',
                                    )}
                                >
                                    <span>{item.label}</span>
                                    <span className="tabular-data opacity-80">
                                        {count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <section className="rounded-lg border border-border bg-card">
                    {orders.data.length === 0 ? (
                        <div className="px-4 py-12 text-center">
                            <p className="text-sm font-medium text-foreground">
                                Tidak ada pesanan yang sesuai filter
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Ubah kata kunci atau klik Input PO untuk membuat
                                pesanan baru.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[780px] text-left text-sm">
                                <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                                    <tr>
                                        <th className="px-4 py-3">Kode SO</th>
                                        <th className="px-4 py-3">
                                            Mitra Pembeli
                                        </th>
                                        <th className="px-4 py-3">Kanal</th>
                                        <th className="px-4 py-3 text-right">
                                            Item
                                        </th>
                                        <th className="px-4 py-3 text-right">
                                            Total Estimasi
                                        </th>
                                        <th className="px-4 py-3">Flag</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3 text-right">
                                            Waktu
                                        </th>
                                        <th className="px-4 py-3 text-right">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {orders.data.map((order) => (
                                        <tr
                                            key={order.id}
                                            className="hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3 font-mono text-xs font-semibold text-foreground">
                                                {order.order_code}
                                                {order.revision > 1 && (
                                                    <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                                                        r{order.revision}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 font-medium text-foreground">
                                                {order.buyer_name}
                                            </td>
                                            <td className="px-4 py-3">
                                                <SourceBadge
                                                    source={order.source}
                                                />
                                            </td>
                                            <td className="tabular-data px-4 py-3 text-right text-muted-foreground">
                                                {order.items_count}
                                            </td>
                                            <td className="tabular-data px-4 py-3 text-right font-medium text-foreground">
                                                {formatRupiah(
                                                    order.total_amount,
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex flex-wrap gap-1">
                                                    {order.anomaly_flags
                                                        .length === 0 ? (
                                                        <span className="text-xs text-muted-foreground">
                                                            Normal
                                                        </span>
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
                                            <td className="px-4 py-3">
                                                <OrderStatusBadge
                                                    status={order.status}
                                                />
                                            </td>
                                            <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                                                {formatRelativeTime(
                                                    order.created_at,
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <Button
                                                    asChild
                                                    variant={
                                                        order.status ===
                                                            'PENDING_APPROVAL' ||
                                                        order.status ===
                                                            'NEEDS_REVIEW'
                                                            ? 'default'
                                                            : 'outline'
                                                    }
                                                    size="sm"
                                                >
                                                    <Link
                                                        href={`/orders/${order.id}`}
                                                    >
                                                        {order.status ===
                                                        'PENDING_APPROVAL'
                                                            ? 'Tinjau'
                                                            : 'Detail'}
                                                    </Link>
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {orders.last_page > 1 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
                            <span>
                                Menampilkan {orders.from ?? 0}-{orders.to ?? 0}{' '}
                                dari {orders.total} pesanan
                            </span>
                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={!orders.prev_page_url}
                                    onClick={() =>
                                        orders.prev_page_url &&
                                        router.get(orders.prev_page_url)
                                    }
                                >
                                    Sebelumnya
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={!orders.next_page_url}
                                    onClick={() =>
                                        orders.next_page_url &&
                                        router.get(orders.next_page_url)
                                    }
                                >
                                    Berikutnya
                                </Button>
                            </div>
                        </div>
                    )}
                </section>
            </main>
        </>
    );
}

OrdersIndex.layout = {
    breadcrumbs,
};
