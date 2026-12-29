import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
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
    { title: 'Form Produk', href: '#' },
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

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (isEdit && product) {
            form.put(`/products/${product.id}`);
        } else {
            form.post('/products');
        }
    };

    return (
        <>
            <Head title={isEdit ? `Ubah ${product.name}` : 'Tambah Produk'} />

            <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <Link
                            href="/products"
                            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                        >
                            <ArrowLeft
                                className="size-3.5"
                                aria-hidden="true"
                            />
                            Kembali ke Daftar Produk
                        </Link>
                        <h1 className="mt-1 text-2xl font-bold text-foreground">
                            {isEdit
                                ? `Ubah Produk: ${product.name}`
                                : 'Tambah Produk Baru'}
                        </h1>
                    </div>
                </div>

                <form
                    onSubmit={handleSubmit}
                    className="grid grid-cols-1 gap-5 lg:grid-cols-[1.35fr_0.65fr]"
                >
                    <div className="space-y-5">
                        <section className="space-y-4 rounded-lg border border-border bg-card p-5">
                            <div className="flex items-center justify-between">
                                <h2 className="text-[15px] font-medium text-foreground">
                                    Informasi Dasar
                                </h2>
                                <label className="flex items-center gap-2 text-sm">
                                    <Checkbox
                                        checked={form.data.is_active}
                                        onCheckedChange={(checked) =>
                                            form.setData(
                                                'is_active',
                                                checked === true,
                                            )
                                        }
                                    />
                                    <span>Produk Aktif</span>
                                </label>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="sku">Kode SKU</Label>
                                    <Input
                                        id="sku"
                                        required
                                        value={form.data.sku}
                                        onChange={(e) =>
                                            form.setData('sku', e.target.value)
                                        }
                                        placeholder="IND-GRG-40"
                                        className="font-mono"
                                    />
                                    <InputError message={form.errors.sku} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="unit">Satuan Jual</Label>
                                    <Input
                                        id="unit"
                                        required
                                        value={form.data.unit}
                                        onChange={(e) =>
                                            form.setData('unit', e.target.value)
                                        }
                                        placeholder="dus, sak, karton"
                                    />
                                    <InputError message={form.errors.unit} />
                                </div>
                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label htmlFor="name">Nama Produk</Label>
                                    <Input
                                        id="name"
                                        required
                                        value={form.data.name}
                                        onChange={(e) =>
                                            form.setData('name', e.target.value)
                                        }
                                        placeholder="Nama lengkap produk FMCG"
                                    />
                                    <InputError message={form.errors.name} />
                                </div>
                                {!isEdit && (
                                    <div className="space-y-1.5">
                                        <Label htmlFor="on_hand">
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
                                            className="tabular-data"
                                        />
                                        <InputError
                                            message={form.errors.on_hand}
                                        />
                                    </div>
                                )}
                                <div className="space-y-1.5">
                                    <Label htmlFor="min_stock">
                                        Minimum Stok
                                    </Label>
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
                                        className="tabular-data"
                                    />
                                    <InputError
                                        message={form.errors.min_stock}
                                    />
                                </div>
                            </div>
                        </section>

                        <section className="space-y-3 rounded-lg border border-border bg-card p-5">
                            <div>
                                <h2 className="text-[15px] font-medium text-foreground">
                                    Tingkatan Harga Grosir
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    Harga satuan otomatis menyesuaikan jumlah
                                    komitmen pembelian mitra.
                                </p>
                            </div>

                            {form.data.tiers.map((tier, idx) => (
                                <div
                                    key={idx}
                                    className="grid grid-cols-[1fr_1fr_auto] items-end gap-2"
                                >
                                    <div className="space-y-1">
                                        <Label htmlFor={`tier-min-${idx}`}>
                                            Min. Jumlah
                                        </Label>
                                        <Input
                                            id={`tier-min-${idx}`}
                                            type="number"
                                            min={1}
                                            required
                                            value={tier.min_qty}
                                            onChange={(e) => {
                                                const next = [
                                                    ...form.data.tiers,
                                                ];
                                                next[idx] = {
                                                    ...tier,
                                                    min_qty:
                                                        Number.parseInt(
                                                            e.target.value ||
                                                                '1',
                                                            10,
                                                        ) || 1,
                                                };
                                                form.setData('tiers', next);
                                            }}
                                            className="tabular-data"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor={`tier-price-${idx}`}>
                                            Harga Satuan (Rp)
                                        </Label>
                                        <Input
                                            id={`tier-price-${idx}`}
                                            type="number"
                                            min={1}
                                            required
                                            value={tier.unit_price}
                                            onChange={(e) => {
                                                const next = [
                                                    ...form.data.tiers,
                                                ];
                                                next[idx] = {
                                                    ...tier,
                                                    unit_price:
                                                        Number.parseInt(
                                                            e.target.value ||
                                                                '0',
                                                            10,
                                                        ) || 0,
                                                };
                                                form.setData('tiers', next);
                                            }}
                                            className="tabular-data"
                                        />
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        disabled={form.data.tiers.length <= 1}
                                        aria-label={`Hapus tingkatan ${idx + 1}`}
                                        onClick={() =>
                                            form.setData(
                                                'tiers',
                                                form.data.tiers.filter(
                                                    (_, i) => i !== idx,
                                                ),
                                            )
                                        }
                                    >
                                        <Trash2
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                    </Button>
                                </div>
                            ))}

                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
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
                                <Plus className="size-4" aria-hidden="true" />
                                Tambah Tingkatan
                            </Button>
                            <InputError message={form.errors.tiers} />
                        </section>
                    </div>

                    <div className="space-y-5">
                        <section className="space-y-3 rounded-lg border border-border bg-card p-5">
                            <div>
                                <h2 className="text-[15px] font-medium text-foreground">
                                    Kata Kunci untuk Asisten AI
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    Tambahkan variasi nama atau singkatan yang
                                    sering ditulis pembeli di WhatsApp.
                                </p>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                                {form.data.aliases.map((alias) => (
                                    <span
                                        key={alias}
                                        className="inline-flex items-center gap-1 rounded-md border border-border bg-muted px-2 py-1 text-xs"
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
                                ))}
                            </div>

                            <div className="flex gap-2">
                                <Input
                                    value={aliasDraft}
                                    onChange={(e) =>
                                        setAliasDraft(e.target.value)
                                    }
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            addAlias();
                                        }
                                    }}
                                    placeholder="Ketik kata kunci lalu tekan Enter"
                                    aria-label="Tambah kata kunci AI"
                                />
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={addAlias}
                                >
                                    Tambah
                                </Button>
                            </div>
                        </section>

                        <Button
                            type="submit"
                            className="h-11 w-full"
                            disabled={form.processing}
                        >
                            {form.processing && <Spinner />}
                            {isEdit ? 'Simpan Perubahan' : 'Simpan Produk'}
                        </Button>
                    </div>
                </form>
            </div>
        </>
    );
}

ProductForm.layout = {
    breadcrumbs,
};
