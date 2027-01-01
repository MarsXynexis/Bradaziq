import { Head, Link } from '@inertiajs/react';
import { Calendar, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
    buildClientPaginator,
    PaginationBar,
} from '@/components/erp/pagination-bar';
import { OrderStatusBadge } from '@/components/erp/status-badge';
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
import { formatRelativeTime, formatRupiah } from '@/lib/format';
import { formatAnomalyFlag } from '@/lib/labels';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem, Paginated } from '@/types';

type OrderRow = {
    id: number;
    order_code: string;
    parent_order_id?: number | null;
    parent_order_code?: string | null;
    buyer_name: string;
    source: string;
    status: string;
    revision: number;
    items_count: number;
    backorder_total?: number;
    has_backorder?: boolean;
    total_amount: number;
    anomaly_flags: string[];
    created_at: string | null;
};

type Props = {
    orders: Paginated<OrderRow>;
    filters: {
        q: string;
        status: string;
        source: string;
        date_from?: string;
        date_to?: string;
    };
    statusCounts: Record<string, number>;
};

function isWaitingStockHighlight(order: OrderRow): boolean {
    return order.status === 'WAITING_STOCK';
}

const QUICK_FILTERS = [
    { key: '', label: 'Semua' },
    { key: 'PROCESSING', label: 'Sedang Diproses' },
    { key: 'NEEDS_REVIEW', label: 'Perlu Tinjauan' },
    { key: 'AWAITING_BUYER', label: 'Menunggu Pembeli' },
    { key: 'PENDING_APPROVAL', label: 'Menunggu Persetujuan' },
    { key: 'PAID', label: 'Disetujui/Lunas' },
    { key: 'SHIPPED', label: 'Dikirim' },
    { key: 'AGENT_FAILED', label: 'Gagal' },
    { key: 'REJECTED', label: 'Ditolak' },
];

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Operasional', href: '/dashboard' },
    { title: 'Pesanan Masuk', href: '/orders' },
];

function computeDatePreset(preset: string): {
    date_from: string;
    date_to: string;
} {
    if (preset === 'all') {
        return { date_from: '', date_to: '' };
    }
    const today = new Date();
    const formatDate = (d: Date) => d.toISOString().slice(0, 10);
    const to = formatDate(today);
    const fromDate = new Date(today);
    if (preset === '7d') {
        fromDate.setDate(today.getDate() - 6);
    } else if (preset === '30d') {
        fromDate.setDate(today.getDate() - 29);
    }
    return { date_from: formatDate(fromDate), date_to: to };
}

export default function OrdersIndex({ orders, filters, statusCounts }: Props) {
    const [search, setSearch] = useState(filters.q);
    const [statusFilter, setStatusFilter] = useState(filters.status);
    const [sourceFilter, setSourceFilter] = useState(filters.source);
    const [dateRange, setDateRange] = useState({
        date_from: filters.date_from ?? '',
        date_to: filters.date_to ?? '',
    });
    const [page, setPage] = useState(1);

    useLiveReload({
        only: ['orders', 'statusCounts', 'navCounts'],
        channelName: 'agent-feed',
        intervalMs: 30000,
    });

    const activeDatePreset = (() => {
        if (!dateRange.date_from && !dateRange.date_to) return 'all';
        const today = new Date().toISOString().slice(0, 10);
        if (dateRange.date_from === today && dateRange.date_to === today) {
            return 'today';
        }
        if (dateRange.date_to === today && dateRange.date_from) {
            const diffDays = Math.round(
                (new Date(today).getTime() -
                    new Date(dateRange.date_from).getTime()) /
                    86_400_000,
            );
            if (diffDays === 6) return '7d';
            if (diffDays === 29) return '30d';
        }
        return 'custom';
    })();

    const filteredOrders = useMemo(() => {
        const q = search.trim().toLowerCase();

        const filtered = orders.data.filter((order) => {
            if (
                q &&
                !order.order_code.toLowerCase().includes(q) &&
                !order.buyer_name.toLowerCase().includes(q)
            ) {
                return false;
            }
            if (statusFilter && order.status !== statusFilter) {
                return false;
            }
            if (sourceFilter && order.source !== sourceFilter) {
                return false;
            }
            if (dateRange.date_from || dateRange.date_to) {
                const orderDate = order.created_at
                    ? order.created_at.slice(0, 10)
                    : '';
                if (!orderDate) {
                    return false;
                }
                if (dateRange.date_from && orderDate < dateRange.date_from) {
                    return false;
                }
                if (dateRange.date_to && orderDate > dateRange.date_to) {
                    return false;
                }
            }
            return true;
        });

        return [...filtered].sort((a, b) => {
            const aWaiting = isWaitingStockHighlight(a) ? 0 : 1;
            const bWaiting = isWaitingStockHighlight(b) ? 0 : 1;
            return aWaiting - bWaiting;
        });
    }, [orders.data, search, statusFilter, sourceFilter, dateRange]);

    const paginatedOrders = useMemo(
        () => buildClientPaginator(filteredOrders, page, 15),
        [filteredOrders, page],
    );

    return (
        <>
            <Head title="Pesanan Masuk" />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">
                        Pesanan Masuk
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Pantau seluruh pesanan masuk, status pemrosesan, dan
                        prioritas menunggu stok.
                    </p>
                </div>

                <Card className="gap-3 rounded-[12px] border-border bg-card p-4 shadow-none">
                    <div className="flex flex-wrap items-center gap-3">
                        <form
                            onSubmit={(e) => e.preventDefault()}
                            className="relative min-w-[260px] flex-1"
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
                                placeholder="Cari nomor pesanan atau nama toko..."
                                aria-label="Cari pesanan"
                                className="h-9 rounded-[8px] pl-9"
                            />
                        </form>

                        <Select
                            value={sourceFilter || '__all__'}
                            onValueChange={(value) => {
                                setSourceFilter(
                                    value === '__all__' ? '' : value,
                                );
                                setPage(1);
                            }}
                        >
                            <SelectTrigger
                                aria-label="Filter sumber pesanan"
                                className="h-9 w-[170px] rounded-[8px]"
                            >
                                <SelectValue placeholder="Semua Kanal" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="__all__">
                                    Semua Kanal
                                </SelectItem>
                                <SelectItem value="WA_WEBHOOK">
                                    WhatsApp
                                </SelectItem>
                                <SelectItem value="SIMULATOR">
                                    Simulator
                                </SelectItem>
                                <SelectItem value="UPLOAD">
                                    Unggah Nota
                                </SelectItem>
                                <SelectItem value="PASTE">
                                    Tempel Teks
                                </SelectItem>
                            </SelectContent>
                        </Select>

                        <Select
                            value={
                                activeDatePreset === 'custom'
                                    ? 'all'
                                    : activeDatePreset
                            }
                            onValueChange={(value) => {
                                setDateRange(computeDatePreset(value));
                                setPage(1);
                            }}
                        >
                            <SelectTrigger
                                aria-label="Filter rentang tanggal"
                                className="h-9 w-[190px] rounded-[8px]"
                            >
                                <div className="flex items-center gap-2 truncate">
                                    <Calendar
                                        className="size-3.5 shrink-0 text-muted-foreground"
                                        aria-hidden="true"
                                    />
                                    <SelectValue placeholder="Semua Tanggal" />
                                </div>
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Tanggal
                                </SelectItem>
                                <SelectItem value="today">Hari Ini</SelectItem>
                                <SelectItem value="7d">
                                    7 Hari Terakhir
                                </SelectItem>
                                <SelectItem value="30d">
                                    30 Hari Terakhir
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div
                        className="inline-flex w-fit flex-wrap gap-1 rounded-[10px] border border-border bg-card p-1"
                        role="group"
                        aria-label="Filter status pesanan"
                    >
                        {QUICK_FILTERS.map((item) => {
                            const active = statusFilter === item.key;
                            const count =
                                item.key === ''
                                    ? Object.values(statusCounts).reduce(
                                          (a, b) => a + b,
                                          0,
                                      )
                                    : (statusCounts[item.key] ?? 0);

                            return (
                                <Button
                                    key={item.key || 'all'}
                                    type="button"
                                    variant={active ? 'default' : 'ghost'}
                                    size="sm"
                                    onClick={() => {
                                        setStatusFilter(item.key);
                                        setPage(1);
                                    }}
                                    className={cn(
                                        'h-11 rounded-[6px] px-3.5 text-xs font-medium md:h-8',
                                        active
                                            ? 'bg-[#312E81] text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground'
                                            : 'text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    <span>{item.label}</span>
                                    <span className="tabular-data opacity-80">
                                        ({count})
                                    </span>
                                </Button>
                            );
                        })}
                    </div>
                </Card>

                <Card className="gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                    {filteredOrders.length === 0 ? (
                        <div className="px-4 py-12 text-center">
                            <p className="text-sm font-semibold text-foreground">
                                Tidak ada pesanan yang sesuai filter
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Ubah kata kunci atau klik Input Pesanan untuk
                                membuat pesanan baru.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[820px] text-left text-sm">
                                <thead className="border-b border-border bg-muted/30 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-5 py-2.5">
                                            No. Pesanan
                                        </th>
                                        <th className="px-3 py-2.5">
                                            Mitra Pembeli
                                        </th>
                                        <th className="px-3 py-2.5 text-left">
                                            Item
                                        </th>
                                        <th className="px-3 py-2.5 text-left">
                                            Total
                                        </th>
                                        <th className="px-3 py-2.5 text-center">
                                            Status
                                        </th>
                                        <th className="px-3 py-2.5 text-left">
                                            Catatan
                                        </th>
                                        <th className="px-3 py-2.5 text-center">
                                            Diperbarui
                                        </th>
                                        <th className="px-5 py-2.5 text-right">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {paginatedOrders.data.map((order) => {
                                        const isWaitingHighlight =
                                            isWaitingStockHighlight(order);

                                        return (
                                            <tr
                                                key={order.id}
                                                className={cn(
                                                    isWaitingHighlight
                                                        ? 'bg-[#FFFBEB]/90 hover:bg-[#FEF3C7]/80 dark:bg-amber-950/25 dark:hover:bg-amber-950/40'
                                                        : 'hover:bg-muted/20',
                                                )}
                                            >
                                                <td
                                                    className={cn(
                                                        'px-5 py-3.5 font-mono text-xs font-medium whitespace-nowrap text-muted-foreground',
                                                        isWaitingHighlight &&
                                                            'border-l-4 border-l-[#D97706] pl-4',
                                                    )}
                                                >
                                                    {order.order_code}
                                                </td>
                                                <td className="px-3 py-3.5 text-sm font-semibold text-foreground">
                                                    {order.buyer_name}
                                                </td>
                                                <td className="tabular-data px-3 py-3.5 text-left text-xs whitespace-nowrap text-muted-foreground">
                                                    {order.items_count} Produk
                                                </td>
                                                <td className="tabular-data px-3 py-3.5 text-left text-xs font-semibold whitespace-nowrap text-foreground">
                                                    {formatRupiah(
                                                        order.total_amount,
                                                    )}
                                                </td>
                                                <td className="px-3 py-3.5 text-center">
                                                    <div className="flex justify-center">
                                                        <OrderStatusBadge
                                                            status={
                                                                order.status
                                                            }
                                                        />
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3.5 text-xs leading-snug text-muted-foreground">
                                                    {(() => {
                                                        const notes: string[] =
                                                            [];
                                                        const isFollowUp =
                                                            Boolean(
                                                                order.parent_order_id,
                                                            ) ||
                                                            order.status ===
                                                                'WAITING_STOCK';

                                                        if (isFollowUp) {
                                                            notes.push(
                                                                'Pengiriman Susulan',
                                                            );
                                                        }

                                                        for (const flag of order.anomaly_flags) {
                                                            notes.push(
                                                                formatAnomalyFlag(
                                                                    flag,
                                                                ),
                                                            );
                                                        }

                                                        if (notes.length > 0) {
                                                            return (
                                                                <span
                                                                    className={cn(
                                                                        order.status ===
                                                                            'WAITING_STOCK' &&
                                                                            'font-medium text-[#B45309] dark:text-amber-300',
                                                                    )}
                                                                >
                                                                    {notes.join(
                                                                        ' · ',
                                                                    )}
                                                                </span>
                                                            );
                                                        }

                                                        if (
                                                            order.status ===
                                                                'PAID' ||
                                                            order.status ===
                                                                'SHIPPED'
                                                        ) {
                                                            return (
                                                                <span className="font-medium text-[#065F46] dark:text-emerald-300">
                                                                    Aman
                                                                </span>
                                                            );
                                                        }

                                                        return '-';
                                                    })()}
                                                </td>
                                                <td className="px-3 py-3.5 text-center text-xs whitespace-nowrap text-muted-foreground">
                                                    {formatRelativeTime(
                                                        order.created_at,
                                                    )}
                                                </td>
                                                <td className="px-5 py-3.5 text-right whitespace-nowrap">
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
                                                        className={cn(
                                                            'h-11 rounded-[6px] px-3.5 text-xs font-medium md:h-8',
                                                            (order.status ===
                                                                'PENDING_APPROVAL' ||
                                                                order.status ===
                                                                    'NEEDS_REVIEW') &&
                                                                'bg-[#312E81] text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground',
                                                        )}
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
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <PaginationBar
                        paginator={paginatedOrders}
                        label="pesanan"
                        onPageChange={setPage}
                    />
                </Card>
            </div>
        </>
    );
}

OrdersIndex.layout = {
    breadcrumbs,
};
