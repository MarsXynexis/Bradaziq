import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, Info, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem } from '@/types';

type Props = {
    product: {
        id: number;
        sku: string;
        name: string;
        unit: string;
        on_hand: number;
        min_stock: number;
        is_active: boolean;
        tiers: Array<{ min_qty: number; unit_price: number }>;
        aliases: string[];
    } | null;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Master Produk', href: '/products' },
    { title: 'Ubah Produk', href: '#' },
];

export default function ProductForm({ product }: Props) {
    const isEdit = product !== null;
    const [aliasDraft, setAliasDraft] = useState('');

    const form = useForm({
        sku: product?.sku ?? '',
        name: product?.name ?? '',
        unit: product?.unit ?? 'dus',
        on_hand: product?.on_hand ?? 0,
        min_stock: product?.min_stock ?? 10,
        is_active: product?.is_active ?? true,
        tiers:
            product?.tiers && product.tiers.length > 0
                ? product.tiers
                : [{ min_qty: 1, unit_price: 0 }],
        aliases: product?.aliases ?? [],
    });

    const addAlias = () => {
        const clean = aliasDraft.trim().toLowerCase();
        if (!clean || form.data.aliases.includes(clean)) {
            setAliasDraft('');
            return;
        }
        form.setData('aliases', [...form.data.aliases, clean]);
        setAliasDraft('');
    };

    const removeAlias = (value: string) => {
        form.setData(
            'aliases',
            form.data.aliases.filter((a) => a !== value),
        );
    };

    const updateBasePrice = (value: number) => {
        const next = [...form.data.tiers];
        if (next.length === 0) {
            next.push({ min_qty: 1, unit_price: value });
        } else {
            next[0] = { ...next[0], unit_price: value };
        }
        form.setData('tiers', next);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (isEdit && product) {
            form.put(`/products/${product.id}`);
        } else {
            form.post('/products');
        }
    };

    const basePrice = form.data.tiers[0]?.unit_price ?? 0;

    return (
        <>
            <Head title={isEdit ? `Ubah ${product.name}` : 'Tambah Produk'} />

            <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground">
                            {isEdit
                                ? `Ubah Produk: ${product.name} (${product.unit})`
                                : 'Tambah Produk Baru'}
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Perbarui satuan, harga grosir, dan nama alias produk
                            di WhatsApp.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button
                            asChild
                            variant="outline"
                            className="h-9 rounded-[8px] text-xs font-medium"
                        >
                            <Link href="/products">
                                <ArrowLeft
                                    className="size-3.5"
                                    aria-hidden="true"
                                />
                                Kembali
                            </Link>
                        </Button>
                        <Button
                            type="submit"
                            form="product-form"
                            disabled={form.processing}
                            className="h-9 rounded-[8px] bg-[#312E81] px-4 text-xs font-medium text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground"
                        >
                            {form.processing && <Spinner />}
                            {isEdit ? 'Simpan Perubahan' : 'Simpan Produk'}
                        </Button>
                    </div>
                </div>

                <form
                    id="product-form"
                    onSubmit={handleSubmit}
                    className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.5fr_0.8fr]"
                >
                    <div className="space-y-5">
                        <Card className="space-y-4 rounded-[12px] border-border bg-card p-5 shadow-none">
                            <div className="flex items-center justify-between">
                                <h2 className="text-base font-semibold text-foreground">
                                    Informasi Dasar
                                </h2>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={form.data.is_active}
                                    onClick={() =>
                                        form.setData(
                                            'is_active',
                                            !form.data.is_active,
                                        )
                                    }
                                    className="inline-flex items-center gap-2.5 text-xs font-medium text-foreground"
                                >
                                    <span
                                        aria-hidden="true"
                                        className={cn(
                                            'relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors',
                                            form.data.is_active
                                                ? 'border-[#312E81] bg-[#312E81]'
                                                : 'border-border bg-muted',
                                        )}
                                    >
                                        <span
                                            className={cn(
                                                'absolute top-0.5 size-3.5 rounded-full bg-white transition-transform',
                                                form.data.is_active
                                                    ? 'translate-x-4'
                                                    : 'translate-x-0.5',
                                            )}
                                        />
                                    </span>
                                    <span>Produk Aktif</span>
                                </button>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label
                                        htmlFor="sku"
                                        className="text-xs font-medium"
                                    >
                                        Kode Produk
                                    </Label>
                                    <Input
                                        id="sku"
                                        required
                                        value={form.data.sku}
                                        onChange={(e) =>
                                            form.setData('sku', e.target.value)
                                        }
                                        placeholder="IND-GRG-40"
                                        className="h-10 rounded-[8px] font-mono text-xs"
                                    />
                                    <InputError message={form.errors.sku} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label
                                        htmlFor="unit"
                                        className="text-xs font-medium"
                                    >
                                        Satuan
                                    </Label>
                                    <Input
                                        id="unit"
                                        required
                                        value={form.data.unit}
                                        onChange={(e) =>
                                            form.setData('unit', e.target.value)
                                        }
                                        placeholder="dus, sak, karton"
                                        className="h-10 rounded-[8px] text-xs"
                                    />
                                    <InputError message={form.errors.unit} />
                                </div>
                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label
                                        htmlFor="name"
                                        className="text-xs font-medium"
                                    >
                                        Nama Produk
                                    </Label>
                                    <Input
                                        id="name"
                                        required
                                        value={form.data.name}
                                        onChange={(e) =>
                                            form.setData('name', e.target.value)
                                        }
                                        placeholder="Nama lengkap produk FMCG"
                                        className="h-10 rounded-[8px] text-xs"
                                    />
                                    <InputError message={form.errors.name} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label
                                        htmlFor="base_price"
                                        className="text-xs font-medium"
                                    >
                                        Harga Dasar (Rp)
                                    </Label>
                                    <Input
                                        id="base_price"
                                        type="number"
                                        min={1}
                                        value={basePrice}
                                        onChange={(e) =>
                                            updateBasePrice(
                                                Number.parseInt(
                                                    e.target.value || '0',
                                                    10,
                                                ) || 0,
                                            )
                                        }
                                        className="tabular-data h-10 rounded-[8px] text-xs"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label
                                        htmlFor="min_stock"
                                        className="text-xs font-medium"
                                    >
                                        Minimum Stok
                                    </Label>
                                    <div className="relative">
                                        <Input
                                            id="min_stock"
                                            type="number"
                                            min={0}
                                            value={form.data.min_stock}
                                            onChange={(e) =>
                                                form.setData(
                                                    'min_stock',
                                                    Number.parseInt(
                                                        e.target.value || '0',
                                                        10,
                                                    ) || 0,
                                                )
                                            }
                                            className="tabular-data h-10 rounded-[8px] pr-16 text-xs"
                                        />
                                        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                                            {form.data.unit || 'unit'}
                                        </span>
                                    </div>
                                    <InputError
                                        message={form.errors.min_stock}
                                    />
                                </div>
                                {!isEdit && (
                                    <div className="space-y-1.5 sm:col-span-2">
                                        <Label
                                            htmlFor="on_hand"
                                            className="text-xs font-medium"
                                        >
                                            Stok Fisik Awal
                                        </Label>
                                        <Input
                                            id="on_hand"
                                            type="number"
                                            min={0}
                                            value={form.data.on_hand}
                                            onChange={(e) =>
                                                form.setData(
                                                    'on_hand',
                                                    Number.parseInt(
                                                        e.target.value || '0',
                                                        10,
                                                    ) || 0,
                                                )
                                            }
                                            className="tabular-data h-10 rounded-[8px] text-xs"
                                        />
                                        <InputError
                                            message={form.errors.on_hand}
                                        />
                                    </div>
                                )}
                            </div>
                        </Card>

                        <Card className="space-y-3 rounded-[12px] border-border bg-card p-5 shadow-none">
                            <div>
                                <h2 className="text-base font-semibold text-foreground">
                                    Tingkatan Harga Grosir
                                </h2>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    Harga satuan otomatis menyesuaikan jumlah
                                    pembelian mitra toko.
                                </p>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[460px] text-left text-xs">
                                    <thead className="border-b border-border text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                        <tr>
                                            <th className="py-2 pr-2">
                                                Min. Jumlah
                                            </th>
                                            <th className="px-2 py-2">
                                                Maks. Jumlah
                                            </th>
                                            <th className="px-2 py-2">
                                                Harga Satuan (Rp)
                                            </th>
                                            <th className="py-2 pl-2 text-right">
                                                Hapus
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {form.data.tiers.map((tier, idx) => {
                                            const nextTier =
                                                form.data.tiers[idx + 1];
                                            const maxLabel = nextTier
                                                ? String(
                                                      Math.max(
                                                          tier.min_qty,
                                                          nextTier.min_qty - 1,
                                                      ),
                                                  )
                                                : 'Tanpa batas';

                                            return (
                                                <tr key={idx}>
                                                    <td className="py-2.5 pr-2">
                                                        <Input
                                                            id={`tier-min-${idx}`}
                                                            type="number"
                                                            min={1}
                                                            required
                                                            aria-label={`Min jumlah tingkatan ${idx + 1}`}
                                                            value={tier.min_qty}
                                                            onChange={(e) => {
                                                                const next = [
                                                                    ...form.data
                                                                        .tiers,
                                                                ];
                                                                next[idx] = {
                                                                    ...tier,
                                                                    min_qty:
                                                                        Number.parseInt(
                                                                            e
                                                                                .target
                                                                                .value ||
                                                                                '1',
                                                                            10,
                                                                        ) || 1,
                                                                };
                                                                form.setData(
                                                                    'tiers',
                                                                    next,
                                                                );
                                                            }}
                                                            className="tabular-data h-9 w-24 rounded-[8px] text-xs"
                                                        />
                                                    </td>
                                                    <td className="px-2 py-2.5">
                                                        <Input
                                                            readOnly
                                                            disabled
                                                            value={maxLabel}
                                                            aria-label={`Maks jumlah tingkatan ${idx + 1}`}
                                                            className="tabular-data h-9 w-28 rounded-[8px] bg-muted/50 text-xs text-muted-foreground opacity-100"
                                                        />
                                                    </td>
                                                    <td className="px-2 py-2.5">
                                                        <Input
                                                            id={`tier-price-${idx}`}
                                                            type="number"
                                                            min={1}
                                                            required
                                                            aria-label={`Harga satuan tingkatan ${idx + 1}`}
                                                            value={
                                                                tier.unit_price
                                                            }
                                                            onChange={(e) => {
                                                                const next = [
                                                                    ...form.data
                                                                        .tiers,
                                                                ];
                                                                next[idx] = {
                                                                    ...tier,
                                                                    unit_price:
                                                                        Number.parseInt(
                                                                            e
                                                                                .target
                                                                                .value ||
                                                                                '0',
                                                                            10,
                                                                        ) || 0,
                                                                };
                                                                form.setData(
                                                                    'tiers',
                                                                    next,
                                                                );
                                                            }}
                                                            className="tabular-data h-9 w-36 rounded-[8px] text-xs"
                                                        />
                                                    </td>
                                                    <td className="py-2.5 pl-2 text-right">
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            disabled={
                                                                form.data.tiers
                                                                    .length <= 1
                                                            }
                                                            aria-label={`Hapus tingkatan ${idx + 1}`}
                                                            onClick={() =>
                                                                form.setData(
                                                                    'tiers',
                                                                    form.data.tiers.filter(
                                                                        (
                                                                            _,
                                                                            i,
                                                                        ) =>
                                                                            i !==
                                                                            idx,
                                                                    ),
                                                                )
                                                            }
                                                            className="size-8 text-muted-foreground hover:text-destructive"
                                                        >
                                                            <Trash2
                                                                className="size-4"
                                                                aria-hidden="true"
                                                            />
                                                        </Button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            <div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 rounded-[8px] text-xs font-medium"
                                    onClick={() =>
                                        form.setData('tiers', [
                                            ...form.data.tiers,
                                            {
                                                min_qty:
                                                    (form.data.tiers.at(-1)
                                                        ?.min_qty ?? 0) + 10,
                                                unit_price:
                                                    form.data.tiers.at(-1)
                                                        ?.unit_price ?? 0,
                                            },
                                        ])
                                    }
                                >
                                    <Plus
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    Tambah Tingkatan
                                </Button>
                            </div>
                            <InputError message={form.errors.tiers} />
                        </Card>
                    </div>

                    <Card className="space-y-3 rounded-[12px] border-border bg-card p-5 shadow-none">
                        <div>
                            <h2 className="text-base font-semibold text-foreground">
                                Nama Alias di WhatsApp
                            </h2>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Tulis singkatan atau ejaan yang biasa dikirim
                                toko di WhatsApp.
                            </p>
                        </div>

                        <div className="flex min-h-[72px] flex-wrap content-start gap-1.5 rounded-[8px] border border-border bg-background p-2.5">
                            {form.data.aliases.length === 0 ? (
                                <span className="text-xs text-muted-foreground">
                                    Belum ada alias ditambahkan.
                                </span>
                            ) : (
                                form.data.aliases.map((alias) => (
                                    <span
                                        key={alias}
                                        className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground"
                                    >
                                        {alias}
                                        <button
                                            type="button"
                                            aria-label={`Hapus kata kunci ${alias}`}
                                            onClick={() => removeAlias(alias)}
                                            className="text-muted-foreground hover:text-foreground"
                                        >
                                            <X
                                                className="size-3"
                                                aria-hidden="true"
                                            />
                                        </button>
                                    </span>
                                ))
                            )}
                        </div>

                        <Input
                            value={aliasDraft}
                            onChange={(e) => setAliasDraft(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addAlias();
                                }
                            }}
                            placeholder="Ketik alias lalu tekan Enter..."
                            aria-label="Tambah kata kunci AI"
                            className="h-9 rounded-[8px] text-xs"
                        />

                        <div className="flex items-start gap-2 rounded-[8px] border border-border bg-[#F8FAFC] px-3 py-2.5 text-xs text-muted-foreground dark:bg-muted/40">
                            <Info
                                className="mt-0.5 size-3.5 shrink-0"
                                aria-hidden="true"
                            />
                            <span>
                                Contoh: &ldquo;migor 2L&rdquo;, &ldquo;minyak
                                dus&rdquo;, atau &ldquo;indomi grg&rdquo;.
                            </span>
                        </div>
                    </Card>
                </form>
            </div>
        </>
    );
}

ProductForm.layout = {
    breadcrumbs,
};
