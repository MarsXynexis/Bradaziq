import { Head, Link, router } from '@inertiajs/react';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { PillBadge } from '@/components/erp/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
    { title: 'Inventaris', href: '/inventory' },
    { title: 'Master Produk', href: '/products' },
];

export default function ProductsIndex({ products, filters }: Props) {
    const [search, setSearch] = useState(filters.q);

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        router.get(
            '/products',
            { q: search, status: filters.status },
            { preserveState: true, replace: true },
        );
    };

    return (
        <>
            <Head title="Daftar Produk" />

            <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold text-foreground">
                            Daftar Produk
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Kelola katalog barang, tingkatan harga grosir, dan
                            kata kunci yang dikenali asisten AI.
                        </p>
                    </div>
                    <Button asChild className="min-h-[40px]">
                        <Link href="/products/create">
                            <Plus className="size-4" aria-hidden="true" />
                            Tambah Produk
                        </Link>
                    </Button>
                </div>

                <section className="rounded-lg border border-border bg-card">
                    <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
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
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Cari kode SKU, nama produk, atau kata kunci..."
                                    aria-label="Cari produk"
                                    className="h-10 pl-9"
                                />
                            </div>
                            <Button type="submit" variant="secondary">
                                Cari
                            </Button>
                        </form>
                        <select
                            aria-label="Filter status produk"
                            value={filters.status}
                            onChange={(e) =>
                                router.get('/products', {
                                    q: filters.q,
                                    status: e.target.value,
                                })
                            }
                            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                        >
                            <option value="all">Semua Status</option>
                            <option value="active">Aktif</option>
                            <option value="inactive">Nonaktif</option>
                        </select>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-left text-sm">
                            <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                                <tr>
                                    <th className="px-4 py-3">Kode SKU</th>
                                    <th className="px-4 py-3">
                                        Nama Produk & Satuan
                                    </th>
                                    <th className="px-4 py-3">Kata Kunci AI</th>
                                    <th className="px-4 py-3 text-right">
                                        Harga Dasar
                                    </th>
                                    <th className="px-4 py-3 text-center">
                                        Harga Grosir
                                    </th>
                                    <th className="px-4 py-3 text-right">
                                        Min. Stok
                                    </th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3 text-right">
                                        Aksi
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {products.data.map((p) => (
                                    <tr
                                        key={p.id}
                                        className="hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3 font-mono text-xs font-semibold">
                                            {p.sku}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="block font-medium text-foreground">
                                                {p.name}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                Satuan: {p.unit}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex flex-wrap gap-1">
                                                {p.aliases
                                                    .slice(0, 3)
                                                    .map((alias) => (
                                                        <span
                                                            key={alias}
                                                            className="rounded border border-border bg-muted/50 px-1.5 py-0.5 text-[11px] text-foreground"
                                                        >
                                                            {alias}
                                                        </span>
                                                    ))}
                                                {p.aliases.length > 3 && (
                                                    <span className="text-[11px] text-muted-foreground">
                                                        +{p.aliases.length - 3}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="tabular-data px-4 py-3 text-right">
                                            {formatRupiah(p.base_price)}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <PillBadge tone="indigo">
                                                {p.tiers_count} Tingkatan
                                            </PillBadge>
                                        </td>
                                        <td className="tabular-data px-4 py-3 text-right text-muted-foreground">
                                            {p.min_stock} {p.unit}
                                        </td>
                                        <td className="px-4 py-3">
                                            <PillBadge
                                                tone={
                                                    p.is_active
                                                        ? 'emerald'
                                                        : 'slate'
                                                }
                                            >
                                                {p.is_active
                                                    ? 'Aktif'
                                                    : 'Nonaktif'}
                                            </PillBadge>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <Button
                                                asChild
                                                variant="outline"
                                                size="sm"
                                            >
                                                <Link
                                                    href={`/products/${p.id}/edit`}
                                                >
                                                    Ubah
                                                </Link>
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {products.last_page > 1 && (
                        <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
                            <span>
                                Menampilkan {products.from ?? 0}-
                                {products.to ?? 0} dari {products.total} produk
                            </span>
                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={!products.prev_page_url}
                                    onClick={() =>
                                        products.prev_page_url &&
                                        router.get(products.prev_page_url)
                                    }
                                >
                                    Sebelumnya
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={!products.next_page_url}
                                    onClick={() =>
                                        products.next_page_url &&
                                        router.get(products.next_page_url)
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

ProductsIndex.layout = {
    breadcrumbs,
};
