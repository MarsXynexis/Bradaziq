import { Head, Link, router, useForm } from '@inertiajs/react';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { GoodsReceiptDrawer } from '@/components/erp/goods-receipt-drawer';
import { PillBadge } from '@/components/erp/status-badge';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { formatDateTime, formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem, Paginated, ProductOption } from '@/types';

type StockProduct = {
    id: number;
    sku: string;
    name: string;
    unit: string;
    on_hand: number;
    reserved: number;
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
    filters: { q: string; low: boolean };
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

export default function InventoryIndex({
    tab,
    filters,
    products,
    allProducts,
    movements,
    backorders,
    canAdjustStock,
}: Props) {
    const [receiptOpen, setReceiptOpen] = useState(false);
    const [search, setSearch] = useState(filters.q);
    const [adjustProduct, setAdjustProduct] = useState<StockProduct | null>(
        null,
    );

    const adjustForm = useForm({
        delta_qty: '0',
        reason: '',
    });

    const switchTab = (nextTab: 'stock' | 'movements' | 'backorders') => {
        router.get(
            '/inventory',
            { tab: nextTab, q: filters.q, low: filters.low ? 1 : undefined },
            { preserveState: true, replace: true },
        );
    };

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        router.get(
            '/inventory',
            { tab: 'stock', q: search, low: filters.low ? 1 : undefined },
            { preserveState: true, replace: true },
        );
    };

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
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold text-foreground">
                            Stok & Barang Masuk
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Pantau stok fisik, reservasi aktif, riwayat mutasi,
                            dan antrean backorder FIFO.
                        </p>
                    </div>
                    <Button
                        type="button"
                        className="min-h-[40px]"
                        onClick={() => setReceiptOpen(true)}
                    >
                        <Plus className="size-4" aria-hidden="true" />
                        Input Barang Masuk
                    </Button>
                </div>

                <div
                    role="tablist"
                    aria-label="Bagian inventaris"
                    className="flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1"
                >
                    {(
                        [
                            {
                                id: 'stock',
                                label: `Ringkasan Stok (${products.length})`,
                            },
                            { id: 'movements', label: 'Riwayat Mutasi' },
                            {
                                id: 'backorders',
                                label: `Pesanan Menunggu Stok (${backorders.length})`,
                            },
                        ] as const
                    ).map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={tab === item.id}
                            onClick={() => switchTab(item.id)}
                            className={cn(
                                'min-h-[38px] rounded-md px-3.5 text-sm font-medium transition-colors',
                                tab === item.id
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                            )}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                {tab === 'stock' && (
                    <section className="rounded-lg border border-border bg-card">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
                            <form
                                onSubmit={handleSearch}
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
                                        onChange={(e) =>
                                            setSearch(e.target.value)
                                        }
                                        placeholder="Cari SKU atau nama produk..."
                                        aria-label="Cari produk"
                                        className="h-10 pl-9"
                                    />
                                </div>
                                <Button type="submit" variant="secondary">
                                    Cari
                                </Button>
                            </form>
                            <Button
                                type="button"
                                variant={filters.low ? 'default' : 'outline'}
                                onClick={() =>
                                    router.get('/inventory', {
                                        tab: 'stock',
                                        q: filters.q,
                                        low: filters.low ? undefined : 1,
                                    })
                                }
                            >
                                Hanya Stok Menipis
                            </Button>
                        </div>

                        {products.length === 0 ? (
                            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                                Tidak ada produk sesuai filter.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[700px] text-left text-sm">
                                    <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                                        <tr>
                                            <th className="px-4 py-3">SKU</th>
                                            <th className="px-4 py-3">
                                                Produk
                                            </th>
                                            <th className="px-4 py-3 text-right">
                                                Fisik (on_hand)
                                            </th>
                                            <th className="px-4 py-3 text-right">
                                                Reserved
                                            </th>
                                            <th className="px-4 py-3 text-right">
                                                Tersedia
                                            </th>
                                            <th className="px-4 py-3 text-right">
                                                Min. Stok
                                            </th>
                                            <th className="px-4 py-3">
                                                Status
                                            </th>
                                            {canAdjustStock && (
                                                <th className="px-4 py-3 text-right">
                                                    Aksi
                                                </th>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {products.map((p) => (
                                            <tr
                                                key={p.id}
                                                className="hover:bg-muted/30"
                                            >
                                                <td className="px-4 py-3 font-mono text-xs font-semibold">
                                                    {p.sku}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className="font-medium text-foreground">
                                                        {p.name}
                                                    </span>
                                                    <span className="ml-1.5 text-xs text-muted-foreground">
                                                        ({p.unit})
                                                    </span>
                                                </td>
                                                <td className="tabular-data px-4 py-3 text-right">
                                                    {p.on_hand}
                                                </td>
                                                <td className="tabular-data px-4 py-3 text-right text-muted-foreground">
                                                    {p.reserved}
                                                </td>
                                                <td className="tabular-data px-4 py-3 text-right font-semibold">
                                                    {p.available}
                                                </td>
                                                <td className="tabular-data px-4 py-3 text-right text-muted-foreground">
                                                    {p.min_stock}
                                                </td>
                                                <td className="px-4 py-3">
                                                    {p.available === 0 ? (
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
                                                </td>
                                                {canAdjustStock && (
                                                    <td className="px-4 py-3 text-right">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() =>
                                                                setAdjustProduct(
                                                                    p,
                                                                )
                                                            }
                                                        >
                                                            Opname
                                                        </Button>
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                )}

                {tab === 'movements' && (
                    <section className="rounded-lg border border-border bg-card">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[740px] text-left text-sm">
                                <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                                    <tr>
                                        <th className="px-4 py-3">Waktu</th>
                                        <th className="px-4 py-3">SKU</th>
                                        <th className="px-4 py-3">Tipe</th>
                                        <th className="px-4 py-3 text-right">
                                            Qty
                                        </th>
                                        <th className="px-4 py-3 text-right">
                                            Saldo Akhir
                                        </th>
                                        <th className="px-4 py-3">Catatan</th>
                                        <th className="px-4 py-3">Oleh</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {movements.data.map((m) => (
                                        <tr key={m.id}>
                                            <td className="px-4 py-3 text-xs text-muted-foreground">
                                                {formatDateTime(m.created_at)}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className="block font-mono text-xs font-semibold">
                                                    {m.product_sku}
                                                </span>
                                                <span className="text-xs text-muted-foreground">
                                                    {m.product_name}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <PillBadge
                                                    tone={
                                                        m.type === 'IN'
                                                            ? 'emerald'
                                                            : m.type === 'OUT'
                                                              ? 'rose'
                                                              : 'indigo'
                                                    }
                                                >
                                                    {m.type}
                                                </PillBadge>
                                            </td>
                                            <td className="tabular-data px-4 py-3 text-right font-medium">
                                                {m.qty > 0
                                                    ? `+${m.qty}`
                                                    : m.qty}
                                            </td>
                                            <td className="tabular-data px-4 py-3 text-right">
                                                {m.balance_after}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-muted-foreground">
                                                {m.note ?? '-'}
                                            </td>
                                            <td className="px-4 py-3 text-xs">
                                                {m.actor_name}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {movements.last_page > 1 && (
                            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
                                <span>
                                    Halaman {movements.current_page} dari{' '}
                                    {movements.last_page}
                                </span>
                                <div className="flex gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={!movements.prev_page_url}
                                        onClick={() =>
                                            movements.prev_page_url &&
                                            router.get(movements.prev_page_url)
                                        }
                                    >
                                        Sebelumnya
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={!movements.next_page_url}
                                        onClick={() =>
                                            movements.next_page_url &&
                                            router.get(movements.next_page_url)
                                        }
                                    >
                                        Berikutnya
                                    </Button>
                                </div>
                            </div>
                        )}
                    </section>
                )}

                {tab === 'backorders' && (
                    <section className="rounded-lg border border-border bg-card">
                        <div className="border-b border-border bg-[#EEF2FF]/60 px-4 py-3 text-xs text-[#1E1B4B] dark:bg-indigo-950/40 dark:text-indigo-200">
                            Pesanan dalam antrean ini diproses otomatis sesuai
                            urutan FIFO paling awal begitu stok barang masuk
                            mencukupi seluruh kuantitas baris pesanan.
                        </div>
                        {backorders.length === 0 ? (
                            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                                Tidak ada pesanan backorder yang menunggu stok.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[720px] text-left text-sm">
                                    <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                                        <tr>
                                            <th className="px-4 py-3">
                                                Urutan
                                            </th>
                                            <th className="px-4 py-3">
                                                Kode Backorder
                                            </th>
                                            <th className="px-4 py-3">Mitra</th>
                                            <th className="px-4 py-3">
                                                Item Menunggu
                                            </th>
                                            <th className="px-4 py-3 text-right">
                                                Nilai Terkunci
                                            </th>
                                            <th className="px-4 py-3 text-right">
                                                Aksi
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {backorders.map((bo, idx) => (
                                            <tr key={bo.id}>
                                                <td className="px-4 py-3 font-mono text-xs font-semibold">
                                                    #{idx + 1}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className="block font-mono text-xs font-semibold">
                                                        {bo.order_code}
                                                    </span>
                                                    {bo.parent_order_code && (
                                                        <span className="font-mono text-[11px] text-muted-foreground">
                                                            Induk:{' '}
                                                            {
                                                                bo.parent_order_code
                                                            }
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 font-medium">
                                                    {bo.buyer_name}
                                                </td>
                                                <td className="px-4 py-3 text-xs">
                                                    <ul className="space-y-1">
                                                        {bo.items.map(
                                                            (item) => (
                                                                <li
                                                                    key={
                                                                        item.id
                                                                    }
                                                                >
                                                                    <span className="font-mono">
                                                                        {
                                                                            item.sku
                                                                        }
                                                                    </span>
                                                                    : butuh{' '}
                                                                    {
                                                                        item.requested_qty
                                                                    }{' '}
                                                                    (tersedia{' '}
                                                                    {
                                                                        item.available
                                                                    }
                                                                    )
                                                                </li>
                                                            ),
                                                        )}
                                                    </ul>
                                                </td>
                                                <td className="tabular-data px-4 py-3 text-right font-medium">
                                                    {formatRupiah(
                                                        bo.total_amount,
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <Button
                                                        asChild
                                                        variant="outline"
                                                        size="sm"
                                                    >
                                                        <Link
                                                            href={`/orders/${bo.id}`}
                                                        >
                                                            Lihat Pesanan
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
                )}
            </div>

            <GoodsReceiptDrawer
                open={receiptOpen}
                onOpenChange={setReceiptOpen}
                products={allProducts}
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
                                Alasan Opname (Wajib)
                            </Label>
                            <textarea
                                id="adjust-reason"
                                required
                                rows={3}
                                value={adjustForm.data.reason}
                                onChange={(e) =>
                                    adjustForm.setData('reason', e.target.value)
                                }
                                placeholder="Contoh: hasil stock opname fisik rak A2"
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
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
