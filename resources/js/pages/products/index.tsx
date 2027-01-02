import { Head, Link, router } from '@inertiajs/react';
import { Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
    buildClientPaginator,
    PaginationBar,
} from '@/components/erp/pagination-bar';
import { PillBadge } from '@/components/erp/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { formatRupiah } from '@/lib/format';
import type { BreadcrumbItem, Paginated } from '@/types';

type ProductRow = {
    id: number;
    sku: string;
    name: string;
    unit: string;
    on_hand: number;
    min_stock: number;
    is_active: boolean;
    base_price: number;
    tiers_count: number;
    aliases: string[];
};

type Props = {
    products: Paginated<ProductRow>;
    filters: { q: string; status: string };
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Master Produk', href: '/products' },
    { title: 'Daftar Produk', href: '/products' },
];

export default function ProductsIndex({ products, filters }: Props) {
    const [search, setSearch] = useState(filters.q);
    const [statusFilter, setStatusFilter] = useState(filters.status || 'all');
    const [page, setPage] = useState(1);
    const [deletingProduct, setDeletingProduct] = useState<ProductRow | null>(
        null,
    );
    const [deleting, setDeleting] = useState(false);

    const handleDelete = () => {
        if (!deletingProduct) {
            return;
        }
        setDeleting(true);
        router.delete(`/products/${deletingProduct.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingProduct(null),
            onFinish: () => setDeleting(false),
        });
    };

    const filteredProducts = useMemo(() => {
        const q = search.trim().toLowerCase();

        return products.data.filter((p) => {
            if (statusFilter === 'active' && !p.is_active) {
                return false;
            }
            if (statusFilter === 'inactive' && p.is_active) {
                return false;
            }
            if (q) {
                const matchAlias = p.aliases.some((alias) =>
                    alias.toLowerCase().includes(q),
                );
                if (
                    !p.sku.toLowerCase().includes(q) &&
                    !p.name.toLowerCase().includes(q) &&
                    !matchAlias
                ) {
                    return false;
                }
            }
            return true;
        });
    }, [products.data, search, statusFilter]);

    const paginatedProducts = useMemo(
        () => buildClientPaginator(filteredProducts, page, 20),
        [filteredProducts, page],
    );

    return (
        <>
            <Head title="Daftar Produk" />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground">
                            Daftar Produk
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Atur daftar produk, harga grosir, dan nama alias
                            yang sering ditulis pembeli.
                        </p>
                    </div>
                    <Button
                        asChild
                        className="h-9 rounded-[8px] bg-[#312E81] px-4 text-xs font-medium text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground"
                    >
                        <Link href="/products/create">
                            <Plus className="size-4" aria-hidden="true" />
                            Tambah Produk
                        </Link>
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
                                placeholder="Cari kode, nama produk, atau alias..."
                                aria-label="Cari produk"
                                className="h-9 rounded-[8px] pl-9 text-xs"
                            />
                        </form>
                        <Select
                            value={statusFilter}
                            onValueChange={(value) => {
                                setStatusFilter(value);
                                setPage(1);
                            }}
                        >
                            <SelectTrigger
                                aria-label="Filter status produk"
                                className="h-9 w-[160px] rounded-[8px] text-xs"
                            >
                                <SelectValue placeholder="Semua Status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Status
                                </SelectItem>
                                <SelectItem value="active">Aktif</SelectItem>
                                <SelectItem value="inactive">
                                    Nonaktif
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </Card>

                <Card className="gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px] text-left text-sm">
                            <thead className="border-b border-border bg-muted/30 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                <tr>
                                    <th className="px-5 py-3">Kode Produk</th>
                                    <th className="px-3 py-3">
                                        Nama Produk & Satuan
                                    </th>
                                    <th className="px-3 py-3">Alias Produk</th>
                                    <th className="px-3 py-3 text-right">
                                        Harga Dasar
                                    </th>
                                    <th className="px-3 py-3 text-center">
                                        Harga Grosir
                                    </th>
                                    <th className="px-3 py-3 text-right">
                                        Min. Stok
                                    </th>
                                    <th className="px-3 py-3">Status</th>
                                    <th className="px-5 py-3 text-right">
                                        Aksi
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {filteredProducts.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-5 py-12 text-center text-sm text-muted-foreground"
                                        >
                                            Tidak ada produk yang sesuai filter.
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedProducts.data.map((p) => (
                                        <tr
                                            key={p.id}
                                            className="hover:bg-muted/20"
                                        >
                                            <td className="px-5 py-3.5 font-mono text-xs text-muted-foreground">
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
                                            <td className="px-3 py-3.5">
                                                <div className="flex flex-wrap gap-1">
                                                    {p.aliases
                                                        .slice(0, 3)
                                                        .map((alias) => (
                                                            <span
                                                                key={alias}
                                                                className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground"
                                                            >
                                                                {alias}
                                                            </span>
                                                        ))}
                                                    {p.aliases.length > 3 && (
                                                        <span className="text-xs text-muted-foreground">
                                                            +
                                                            {p.aliases.length -
                                                                3}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="tabular-data px-3 py-3.5 text-right text-xs font-medium text-foreground">
                                                {formatRupiah(p.base_price)}
                                            </td>
                                            <td className="px-3 py-3.5 text-center">
                                                <PillBadge
                                                    tone={
                                                        p.tiers_count > 1
                                                            ? 'indigo'
                                                            : 'slate'
                                                    }
                                                >
                                                    {p.tiers_count > 1
                                                        ? `${p.tiers_count} Tingkatan`
                                                        : 'Harga Normal'}
                                                </PillBadge>
                                            </td>
                                            <td className="tabular-data px-3 py-3.5 text-right text-xs text-muted-foreground">
                                                {p.min_stock} {p.unit}
                                            </td>
                                            <td className="px-3 py-3.5">
                                                <PillBadge
                                                    tone={
                                                        p.is_active
                                                            ? 'indigo'
                                                            : 'slate'
                                                    }
                                                >
                                                    {p.is_active
                                                        ? 'Aktif'
                                                        : 'Nonaktif'}
                                                </PillBadge>
                                            </td>
                                            <td className="px-5 py-3.5 text-right">
                                                <div className="flex justify-end gap-1.5">
                                                    <Button
                                                        asChild
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-8 rounded-[6px] text-xs font-medium"
                                                    >
                                                        <Link
                                                            href={`/products/${p.id}/edit`}
                                                        >
                                                            Ubah
                                                        </Link>
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-8 rounded-[6px] border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50 hover:text-rose-800 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                                                        aria-label={`Hapus ${p.name}`}
                                                        onClick={() =>
                                                            setDeletingProduct(
                                                                p,
                                                            )
                                                        }
                                                    >
                                                        Hapus
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    <PaginationBar
                        paginator={paginatedProducts}
                        label="produk"
                        onPageChange={setPage}
                    />
                </Card>
            </div>

            <Dialog
                open={deletingProduct !== null}
                onOpenChange={(open) => {
                    if (!open && !deleting) {
                        setDeletingProduct(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Hapus Produk</DialogTitle>
                        <DialogDescription>
                            {deletingProduct && (
                                <>
                                    Produk{' '}
                                    <span className="font-mono text-xs text-foreground">
                                        {deletingProduct.sku}
                                    </span>{' '}
                                    (
                                    <span className="font-semibold text-foreground">
                                        {deletingProduct.name}
                                    </span>
                                    ) akan dihapus dari katalog aktif. Riwayat
                                    pesanan dan mutasi stok tetap tersimpan, dan
                                    penghapusan ditolak bila produk masih
                                    digunakan pada pesanan aktif atau memiliki
                                    stok terpesan.
                                </>
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={deleting}
                            onClick={() => setDeletingProduct(null)}
                        >
                            Batal
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={deleting}
                            className="dark:text-destructive-foreground"
                            onClick={handleDelete}
                        >
                            {deleting && <Spinner />}
                            Hapus Produk
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

ProductsIndex.layout = {
    breadcrumbs,
};
