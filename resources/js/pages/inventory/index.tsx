import { Head, useForm } from '@inertiajs/react';
import { Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { GoodsReceiptDrawer } from '@/components/erp/goods-receipt-drawer';
import {
    buildClientPaginator,
    PaginationBar,
} from '@/components/erp/pagination-bar';
import { PillBadge } from '@/components/erp/status-badge';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useLiveReload } from '@/hooks/use-live-reload';
import { formatDateTime } from '@/lib/format';
import { formatEntityType } from '@/lib/labels';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem, Paginated, ProductOption } from '@/types';

type StockProduct = {
    id: number;
    sku: string;
    name: string;
    unit: string;
    on_hand: number;
    reserved: number;
    soft_reserved?: number;
    hard_reserved?: number;
    waiting_stock_qty?: number;
    available: number;
    min_stock: number;
    is_active: boolean;
    is_low_stock: boolean;
};

type MovementRow = {
    id: number;
    product_sku: string;
    product_name: string;
    unit: string;
    type: string;
    qty: number;
    balance_after: number;
    ref_type: string | null;
    ref_id: number | null;
    actor_name: string;
    note: string | null;
    created_at: string | null;
};

type BackorderRow = {
    id: number;
    order_code: string;
    parent_order_code: string | null;
    buyer_name: string;
    total_amount: number;
    created_at: string | null;
    items: Array<{
        id: number;
        sku: string;
        product_name: string;
        unit: string | null;
        requested_qty: number;
        available: number;
        unit_price: number;
        price_locked: boolean;
    }>;
};

type Props = {
    tab: 'stock' | 'movements' | 'backorders';
    filters: { q: string; low: boolean; mq?: string; mtype?: string };
    products: StockProduct[];
    allProducts: ProductOption[];
    movements: Paginated<MovementRow>;
    backorders: BackorderRow[];
    canAdjustStock: boolean;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Inventaris', href: '/inventory' },
    { title: 'Stok & Barang Masuk', href: '/inventory' },
];

const MOVEMENT_META: Record<
    string,
    { label: string; tone: 'slate' | 'amber' | 'indigo' | 'rose' | 'emerald' }
> = {
    IN: { label: 'Barang Masuk', tone: 'slate' },
    OUT: { label: 'Dikirim', tone: 'slate' },
    ADJUST: { label: 'Penyesuaian', tone: 'amber' },
};

export default function InventoryIndex({
    tab,
    filters,
    products,
    allProducts,
    movements,
    backorders,
    canAdjustStock,
}: Props) {
    const [activeTab, setActiveTab] = useState<'stock' | 'movements'>(
        tab === 'movements' ? 'movements' : 'stock',
    );
    const [receiptOpen, setReceiptOpen] = useState(false);
    const [search, setSearch] = useState(filters.q);
    const [lowOnly, setLowOnly] = useState(filters.low);
    const [movementSearch, setMovementSearch] = useState(filters.mq ?? '');
    const [movementType, setMovementType] = useState(filters.mtype ?? '');
    const [movementPage, setMovementPage] = useState(1);
    const [adjustProduct, setAdjustProduct] = useState<StockProduct | null>(
        null,
    );

    useLiveReload({
        only: ['products', 'movements', 'backorders', 'navCounts'],
        channelName: 'agent-feed',
        intervalMs: 30000,
        enabled: !receiptOpen && adjustProduct === null,
    });

    const adjustForm = useForm({
        delta_qty: '0',
        reason: '',
    });

    const filteredProducts = useMemo(() => {
        const q = search.trim().toLowerCase();

        return products
            .filter((p) => {
                if (lowOnly && !p.is_low_stock) {
                    return false;
                }
                if (
                    q &&
                    !p.sku.toLowerCase().includes(q) &&
                    !p.name.toLowerCase().includes(q)
                ) {
                    return false;
                }
                return true;
            })
            .sort((a, b) => {
                const aWait = a.waiting_stock_qty ?? 0;
                const bWait = b.waiting_stock_qty ?? 0;
                if (aWait > 0 !== bWait > 0) {
                    return bWait > 0 ? 1 : -1;
                }
                if (bWait !== aWait) {
                    return bWait - aWait;
                }
                return a.name.localeCompare(b.name);
            });
    }, [products, search, lowOnly]);

    const filteredMovements = useMemo(() => {
        const q = movementSearch.trim().toLowerCase();

        return movements.data.filter((m) => {
            if (movementType && m.type !== movementType) {
                return false;
            }
            if (q) {
                const haystack = [
                    m.product_sku,
                    m.product_name,
                    m.ref_type ?? '',
                    formatEntityType(m.ref_type),
                    m.note ?? '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(q)) {
                    return false;
                }
            }
            return true;
        });
    }, [movements.data, movementSearch, movementType]);

    const paginatedMovements = useMemo(
        () => buildClientPaginator(filteredMovements, movementPage, 20),
        [filteredMovements, movementPage],
    );

    const handleAdjustSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!adjustProduct) {
            return;
        }
        adjustForm.post(`/inventory/products/${adjustProduct.id}/adjust`, {
            onSuccess: () => {
                adjustForm.reset();
                setAdjustProduct(null);
            },
        });
    };

    return (
        <>
            <Head title="Stok & Barang Masuk" />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-bold text-foreground">
                            Stok & Barang Masuk
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Pantau stok fisik, stok dipesan, dan riwayat
                            keluar-masuk barang.
                        </p>
                    </div>
                    <Button
                        type="button"
                        className="h-11 rounded-[8px] bg-[#312E81] px-4 text-xs font-medium text-white hover:bg-[#1E1B4B] md:h-9 dark:bg-primary dark:text-primary-foreground"
                        onClick={() => setReceiptOpen(true)}
                    >
                        <Plus className="size-4" aria-hidden="true" />
                        Input Barang Masuk
                    </Button>
                </div>

                <div
                    role="tablist"
                    aria-label="Bagian inventaris"
                    className="inline-flex w-fit flex-wrap gap-1 rounded-[10px] border border-border bg-card p-1"
                >
                    {(
                        [
                            { id: 'stock', label: 'Ringkasan Stok' },
                            { id: 'movements', label: 'Riwayat Mutasi' },
                        ] as const
                    ).map((item) => (
                        <Button
                            key={item.id}
                            type="button"
                            variant={
                                activeTab === item.id ? 'default' : 'ghost'
                            }
                            size="sm"
                            role="tab"
                            aria-selected={activeTab === item.id}
                            onClick={() => setActiveTab(item.id)}
                            className={cn(
                                'h-8 rounded-[6px] px-3.5 text-xs font-medium',
                                activeTab === item.id
                                    ? 'bg-[#312E81] text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {item.label}
                        </Button>
                    ))}
                </div>

                {activeTab === 'stock' && (
                    <div className="space-y-4">
                        <Card className="gap-0 rounded-[12px] border-border bg-card p-3.5 shadow-none">
                            <div className="flex flex-wrap items-center justify-between gap-3">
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
                                        onChange={(e) =>
                                            setSearch(e.target.value)
                                        }
                                        placeholder="Cari kode atau nama produk..."
                                        aria-label="Cari produk"
                                        className="h-9 rounded-[8px] pl-9 text-xs"
                                    />
                                </form>

                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={lowOnly}
                                    onClick={() => setLowOnly((prev) => !prev)}
                                    className="inline-flex h-9 items-center gap-2.5 text-xs font-medium text-foreground"
                                >
                                    <span
                                        aria-hidden="true"
                                        className={cn(
                                            'relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors',
                                            lowOnly
                                                ? 'border-[#312E81] bg-[#312E81]'
                                                : 'border-border bg-muted',
                                        )}
                                    >
                                        <span
                                            className={cn(
                                                'absolute top-0.5 size-3.5 rounded-full bg-white transition-transform',
                                                lowOnly
                                                    ? 'translate-x-4'
                                                    : 'translate-x-0.5',
                                            )}
                                        />
                                    </span>
                                    <span>Hanya Stok Menipis</span>
                                </button>
                            </div>
                        </Card>

                        <Card className="gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                            {filteredProducts.length === 0 ? (
                                <p className="px-4 py-12 text-center text-sm text-muted-foreground">
                                    Tidak ada produk sesuai filter.
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[820px] text-left text-sm">
                                        <thead className="border-b border-border bg-muted/30 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                            <tr>
                                                <th className="w-[120px] px-5 py-2.5 whitespace-nowrap">
                                                    Kode
                                                </th>
                                                <th className="min-w-[200px] px-3 py-2.5">
                                                    Produk & Satuan
                                                </th>
                                                <th className="w-[96px] px-2.5 py-2.5 text-center leading-tight">
                                                    Stok Fisik
                                                </th>
                                                <th className="w-[84px] px-2.5 py-2.5 text-center whitespace-nowrap">
                                                    Dipesan
                                                </th>
                                                <th className="w-[236px] px-3 py-2.5">
                                                    Sisa Stok Tersedia
                                                </th>
                                                <th className="w-[96px] px-2.5 py-2.5 text-center leading-tight">
                                                    Menunggu Stok
                                                </th>
                                                <th className="w-[116px] px-3 py-2.5 text-center whitespace-nowrap">
                                                    Status
                                                </th>
                                                {canAdjustStock && (
                                                    <th className="w-[112px] px-5 py-2.5 text-right whitespace-nowrap">
                                                        Aksi
                                                    </th>
                                                )}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border">
                                            {filteredProducts.map((p) => {
                                                const maxScale = Math.max(
                                                    p.on_hand,
                                                    p.min_stock,
                                                    1,
                                                );
                                                const pct = Math.min(
                                                    100,
                                                    Math.round(
                                                        (p.available /
                                                            maxScale) *
                                                            100,
                                                    ),
                                                );
                                                const minPct =
                                                    p.min_stock > 0
                                                        ? Math.min(
                                                              100,
                                                              Math.round(
                                                                  (p.min_stock /
                                                                      maxScale) *
                                                                      100,
                                                              ),
                                                          )
                                                        : 0;
                                                const isOut = p.available <= 0;
                                                const isWaiting =
                                                    (p.waiting_stock_qty ?? 0) >
                                                    0;

                                                return (
                                                    <tr
                                                        key={p.id}
                                                        className={cn(
                                                            isWaiting
                                                                ? 'bg-[#FFFBEB]/90 hover:bg-[#FEF3C7]/80 dark:bg-amber-950/25 dark:hover:bg-amber-950/40'
                                                                : 'hover:bg-muted/20',
                                                        )}
                                                    >
                                                        <td
                                                            className={cn(
                                                                'px-5 py-3.5 font-mono text-xs whitespace-nowrap text-muted-foreground',
                                                                isWaiting &&
                                                                    'border-l-4 border-l-[#D97706] pl-4',
                                                            )}
                                                        >
                                                            {p.sku}
                                                        </td>
                                                        <td className="px-3 py-3.5">
                                                            <span className="block text-sm font-semibold text-foreground">
                                                                {p.name}
                                                            </span>
                                                            <span className="text-xs text-muted-foreground">
                                                                {p.unit}
                                                            </span>
                                                        </td>
                                                        <td className="tabular-data px-2.5 py-3.5 text-center text-xs font-medium whitespace-nowrap text-foreground">
                                                            {p.on_hand}
                                                        </td>
                                                        <td className="tabular-data px-2.5 py-3.5 text-center text-xs whitespace-nowrap text-muted-foreground">
                                                            {p.reserved}
                                                        </td>
                                                        <td className="w-[236px] px-3 py-3.5">
                                                            <div className="flex w-52 flex-col gap-1.5">
                                                                <div className="flex items-center justify-between gap-2 text-xs">
                                                                    <span className="tabular-data font-semibold text-foreground">
                                                                        {
                                                                            p.available
                                                                        }{' '}
                                                                        <span className="font-normal text-muted-foreground">
                                                                            /{' '}
                                                                            {
                                                                                p.on_hand
                                                                            }
                                                                        </span>
                                                                    </span>
                                                                    <span className="tabular-data text-muted-foreground">
                                                                        min.{' '}
                                                                        {
                                                                            p.min_stock
                                                                        }
                                                                    </span>
                                                                </div>
                                                                <div
                                                                    className="relative flex items-center"
                                                                    title={`Tersedia ${p.available} dari ${p.on_hand} ${p.unit} · Batas min. ${p.min_stock} ${p.unit}`}
                                                                >
                                                                    <div
                                                                        className={cn(
                                                                            'h-2 w-full overflow-hidden rounded-full',
                                                                            isOut
                                                                                ? 'border border-[#FCA5A5] bg-[#FFF1F2] dark:border-rose-700 dark:bg-rose-950/30'
                                                                                : 'bg-muted',
                                                                        )}
                                                                    >
                                                                        {pct >
                                                                            0 && (
                                                                            <div
                                                                                className={cn(
                                                                                    'h-full rounded-full transition-all',
                                                                                    isOut
                                                                                        ? 'bg-[#E11D48]'
                                                                                        : p.is_low_stock
                                                                                          ? 'bg-[#D97706]'
                                                                                          : 'bg-[#059669]',
                                                                                )}
                                                                                style={{
                                                                                    width: `${pct}%`,
                                                                                }}
                                                                            />
                                                                        )}
                                                                    </div>
                                                                    {p.min_stock >
                                                                        0 && (
                                                                        <span
                                                                            aria-hidden="true"
                                                                            className="pointer-events-none absolute top-1/2 h-3.5 w-0 -translate-x-1/2 -translate-y-1/2 border-l-[1.5px] border-dashed border-[#0F172A]/60 dark:border-white/45"
                                                                            style={{
                                                                                left: `${minPct}%`,
                                                                            }}
                                                                        />
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td
                                                            className={cn(
                                                                'tabular-data px-2.5 py-3.5 text-center text-xs whitespace-nowrap',
                                                                isWaiting
                                                                    ? 'font-bold text-[#B45309] dark:text-amber-300'
                                                                    : 'text-muted-foreground',
                                                            )}
                                                        >
                                                            {p.waiting_stock_qty ??
                                                                0}
                                                        </td>
                                                        <td className="px-3 py-3.5 text-center">
                                                            <div className="flex justify-center">
                                                                {isOut ? (
                                                                    <PillBadge tone="rose">
                                                                        Habis
                                                                    </PillBadge>
                                                                ) : p.is_low_stock ? (
                                                                    <PillBadge tone="amber">
                                                                        Menipis
                                                                    </PillBadge>
                                                                ) : (
                                                                    <PillBadge tone="emerald">
                                                                        Aman
                                                                    </PillBadge>
                                                                )}
                                                            </div>
                                                        </td>
                                                        {canAdjustStock && (
                                                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                                                <Button
                                                                    type="button"
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="h-7 rounded-[6px] text-xs"
                                                                    onClick={() =>
                                                                        setAdjustProduct(
                                                                            p,
                                                                        )
                                                                    }
                                                                >
                                                                    Koreksi Stok
                                                                </Button>
                                                            </td>
                                                        )}
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </Card>
                    </div>
                )}

                {activeTab === 'movements' && (
                    <div className="space-y-4">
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
                                        value={movementSearch}
                                        onChange={(e) => {
                                            setMovementSearch(e.target.value);
                                            setMovementPage(1);
                                        }}
                                        placeholder="Cari kode produk atau referensi..."
                                        aria-label="Cari riwayat mutasi"
                                        className="h-9 rounded-[8px] pl-9 text-xs"
                                    />
                                </form>

                                <Select
                                    value={movementType || '__all__'}
                                    onValueChange={(value) => {
                                        setMovementType(
                                            value === '__all__' ? '' : value,
                                        );
                                        setMovementPage(1);
                                    }}
                                >
                                    <SelectTrigger
                                        aria-label="Filter tipe mutasi"
                                        className="h-9 w-[190px] rounded-[8px] text-xs"
                                    >
                                        <SelectValue placeholder="Semua Tipe Mutasi" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="__all__">
                                            Semua Tipe Mutasi
                                        </SelectItem>
                                        <SelectItem value="IN">
                                            Barang Masuk
                                        </SelectItem>
                                        <SelectItem value="OUT">
                                            Dikirim
                                        </SelectItem>
                                        <SelectItem value="ADJUST">
                                            Penyesuaian
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </Card>

                        <Card className="gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[780px] text-left text-sm">
                                    <thead className="border-b border-border bg-muted/30 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                        <tr>
                                            <th className="px-5 py-3">
                                                Waktu (WIB)
                                            </th>
                                            <th className="px-3 py-3">
                                                Kode & Produk
                                            </th>
                                            <th className="px-3 py-3">
                                                Tipe Mutasi
                                            </th>
                                            <th className="px-3 py-3 text-right">
                                                Perubahan
                                            </th>
                                            <th className="px-3 py-3 text-right">
                                                Stok Akhir
                                            </th>
                                            <th className="px-3 py-3">
                                                Referensi
                                            </th>
                                            <th className="px-5 py-3">Oleh</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {filteredMovements.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={7}
                                                    className="px-5 py-12 text-center text-sm text-muted-foreground"
                                                >
                                                    Belum ada riwayat mutasi
                                                    yang sesuai filter.
                                                </td>
                                            </tr>
                                        ) : (
                                            paginatedMovements.data.map((m) => {
                                                const meta = MOVEMENT_META[
                                                    m.type
                                                ] ?? {
                                                    label: m.type,
                                                    tone: 'slate' as const,
                                                };
                                                const isPos = m.qty > 0;

                                                return (
                                                    <tr
                                                        key={m.id}
                                                        className="hover:bg-muted/20"
                                                    >
                                                        <td className="px-5 py-3.5 text-xs whitespace-nowrap text-muted-foreground">
                                                            {formatDateTime(
                                                                m.created_at,
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-3.5">
                                                            <span className="block font-mono text-xs text-muted-foreground">
                                                                {m.product_sku}
                                                            </span>
                                                            <span className="text-xs font-semibold text-foreground">
                                                                {m.product_name}{' '}
                                                                ({m.unit})
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-3.5">
                                                            <PillBadge
                                                                tone={meta.tone}
                                                            >
                                                                {meta.label}
                                                            </PillBadge>
                                                        </td>
                                                        <td
                                                            className={cn(
                                                                'tabular-data px-3 py-3.5 text-right text-xs font-semibold',
                                                                isPos
                                                                    ? 'text-[#059669]'
                                                                    : 'text-[#B45309] dark:text-amber-300',
                                                            )}
                                                        >
                                                            {isPos
                                                                ? `+${m.qty}`
                                                                : m.qty}
                                                        </td>
                                                        <td className="tabular-data px-3 py-3.5 text-right text-xs font-medium text-foreground">
                                                            {m.balance_after}
                                                        </td>
                                                        <td className="px-3 py-3.5 text-xs text-muted-foreground">
                                                            {m.ref_type
                                                                ? `${formatEntityType(m.ref_type)}${m.ref_id ? ` #${m.ref_id}` : ''}`
                                                                : m.note || '-'}
                                                        </td>
                                                        <td className="px-5 py-3.5 text-xs text-foreground">
                                                            {m.actor_name}
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            <PaginationBar
                                paginator={paginatedMovements}
                                label="mutasi"
                                onPageChange={setMovementPage}
                            />
                        </Card>
                    </div>
                )}
            </div>

            <GoodsReceiptDrawer
                open={receiptOpen}
                onOpenChange={setReceiptOpen}
                products={allProducts}
                waitingBackordersCount={backorders.length}
            />

            <Dialog
                open={adjustProduct !== null}
                onOpenChange={(open) => !open && setAdjustProduct(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Penyesuaian Stok ({adjustProduct?.sku})
                        </DialogTitle>
                        <DialogDescription>
                            Stok fisik saat ini: {adjustProduct?.on_hand}{' '}
                            {adjustProduct?.unit}. Masukkan nilai selisih
                            positif atau negatif.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleAdjustSubmit} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="adjust-delta">
                                Selisih Kuantitas (+ / -)
                            </Label>
                            <Input
                                id="adjust-delta"
                                type="number"
                                required
                                value={adjustForm.data.delta_qty}
                                onChange={(e) =>
                                    adjustForm.setData(
                                        'delta_qty',
                                        e.target.value,
                                    )
                                }
                                className="tabular-data"
                            />
                            <InputError message={adjustForm.errors.delta_qty} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="adjust-reason">
                                Alasan Koreksi Stok (Wajib)
                            </Label>
                            <Textarea
                                id="adjust-reason"
                                required
                                rows={3}
                                value={adjustForm.data.reason}
                                onChange={(e) =>
                                    adjustForm.setData('reason', e.target.value)
                                }
                                placeholder="Contoh: hasil hitung fisik rak A2"
                            />
                            <InputError message={adjustForm.errors.reason} />
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setAdjustProduct(null)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={adjustForm.processing}
                                className="bg-[#312E81] text-white hover:bg-[#1E1B4B]"
                            >
                                {adjustForm.processing && <Spinner />}
                                Simpan Penyesuaian
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}

InventoryIndex.layout = {
    breadcrumbs,
};
