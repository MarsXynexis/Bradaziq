import { useForm } from '@inertiajs/react';
import { Info, Plus, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import type { ProductOption } from '@/types';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    products: ProductOption[];
    waitingBackordersCount?: number;
};

export function GoodsReceiptDrawer({
    open,
    onOpenChange,
    products,
    waitingBackordersCount = 0,
}: Props) {
    const today = new Date().toISOString().slice(0, 10);
    const defaultRef = `GR-${today.replaceAll('-', '')}-001`;

    useEffect(() => {
        if (!open) {
            return;
        }
        const handleKeyDown = (event: KeyboardEvent) => {
            if (
                event.key === 'Escape' &&
                !document.querySelector(
                    '[data-slot="select-content"][data-state="open"]',
                )
            ) {
                onOpenChange(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [open, onOpenChange]);

    const form = useForm<{
        ref_no: string;
        supplier_name: string;
        received_at: string;
        note: string;
        items: Array<{ product_id: string; qty: string }>;
    }>({
        ref_no: defaultRef,
        supplier_name: '',
        received_at: today,
        note: '',
        items: [{ product_id: String(products[0]?.id ?? ''), qty: '20' }],
    });

    const addRow = () => {
        form.setData('items', [
            ...form.data.items,
            { product_id: String(products[0]?.id ?? ''), qty: '10' },
        ]);
    };

    const removeRow = (index: number) => {
        if (form.data.items.length <= 1) {
            return;
        }
        form.setData(
            'items',
            form.data.items.filter((_, idx) => idx !== index),
        );
    };

    const updateRow = (
        index: number,
        field: 'product_id' | 'qty',
        value: string,
    ) => {
        form.setData(
            'items',
            form.data.items.map((row, idx) =>
                idx === index ? { ...row, [field]: value } : row,
            ),
        );
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/goods-receipts', {
            onSuccess: () => {
                form.reset();
                onOpenChange(false);
            },
        });
    };

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                onEscapeKeyDown={() => onOpenChange(false)}
                className="flex w-full flex-col gap-0 p-0 sm:max-w-[520px]"
            >
                <SheetHeader className="shrink-0 border-b border-border px-6 py-4 text-left">
                    <SheetTitle className="text-base font-bold text-foreground">
                        Input Barang Masuk
                    </SheetTitle>
                    <SheetDescription className="text-xs text-muted-foreground">
                        Catat stok barang yang baru tiba dari pemasok ke gudang.
                    </SheetDescription>
                </SheetHeader>

                <form
                    id="goods-receipt-form"
                    onSubmit={handleSubmit}
                    className="flex-1 space-y-4 overflow-y-auto px-6 py-5"
                >
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label
                                htmlFor="gr-ref-no"
                                className="text-xs font-semibold"
                            >
                                No. Referensi
                            </Label>
                            <Input
                                id="gr-ref-no"
                                required
                                value={form.data.ref_no}
                                onChange={(e) =>
                                    form.setData('ref_no', e.target.value)
                                }
                                placeholder="GR-20261227-001"
                                className="h-10 rounded-[8px] font-mono text-xs"
                            />
                            <InputError message={form.errors.ref_no} />
                        </div>
                        <div className="space-y-1.5">
                            <Label
                                htmlFor="gr-date"
                                className="text-xs font-semibold"
                            >
                                Tanggal Terima
                            </Label>
                            <Input
                                id="gr-date"
                                type="date"
                                value={form.data.received_at}
                                onChange={(e) =>
                                    form.setData('received_at', e.target.value)
                                }
                                className="h-10 rounded-[8px] text-xs"
                            />
                            <InputError message={form.errors.received_at} />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label
                            htmlFor="gr-supplier"
                            className="text-xs font-semibold"
                        >
                            Nama Pemasok
                        </Label>
                        <Input
                            id="gr-supplier"
                            required
                            value={form.data.supplier_name}
                            onChange={(e) =>
                                form.setData('supplier_name', e.target.value)
                            }
                            placeholder="PT Sumber Pangan Nusantara"
                            className="h-10 rounded-[8px] text-xs"
                        />
                        <InputError message={form.errors.supplier_name} />
                    </div>

                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                            <Label className="text-xs font-semibold">
                                Daftar Barang Diterima
                            </Label>
                            <span className="tabular-data text-xs text-muted-foreground">
                                {form.data.items.length} produk
                            </span>
                        </div>

                        {form.data.items.map((row, idx) => {
                            const selected = products.find(
                                (p) => String(p.id) === row.product_id,
                            );
                            const delta = Math.max(
                                0,
                                Number.parseInt(row.qty || '0', 10) || 0,
                            );

                            return (
                                <div
                                    key={idx}
                                    className="space-y-2.5 rounded-[10px] border border-border bg-card p-3.5"
                                >
                                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_110px_auto] sm:items-end">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-muted-foreground">
                                                Produk
                                            </Label>
                                            <Select
                                                value={row.product_id}
                                                onValueChange={(value) =>
                                                    updateRow(
                                                        idx,
                                                        'product_id',
                                                        value,
                                                    )
                                                }
                                            >
                                                <SelectTrigger
                                                    aria-label={`Produk baris ${idx + 1}`}
                                                    className="h-9 w-full rounded-[8px] text-xs"
                                                >
                                                    <SelectValue placeholder="Pilih produk" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {products.map((product) => (
                                                        <SelectItem
                                                            key={product.id}
                                                            value={String(
                                                                product.id,
                                                            )}
                                                        >
                                                            {product.name} (
                                                            {product.unit})
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-muted-foreground">
                                                Jumlah Masuk
                                            </Label>
                                            <Input
                                                type="number"
                                                min={1}
                                                aria-label={`Jumlah baris ${idx + 1}`}
                                                value={row.qty}
                                                onChange={(e) =>
                                                    updateRow(
                                                        idx,
                                                        'qty',
                                                        e.target.value,
                                                    )
                                                }
                                                className="tabular-data h-9 rounded-[8px] text-right text-xs"
                                            />
                                        </div>

                                        {form.data.items.length > 1 && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => removeRow(idx)}
                                                aria-label={`Hapus baris ${idx + 1}`}
                                                className="size-9 text-muted-foreground hover:text-destructive"
                                            >
                                                <Trash2
                                                    className="size-4"
                                                    aria-hidden="true"
                                                />
                                            </Button>
                                        )}
                                    </div>

                                    {selected && (
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                            <span className="font-mono text-xs text-muted-foreground">
                                                {selected.sku}
                                            </span>
                                            <span className="tabular-data font-semibold text-[#065F46] dark:text-emerald-300">
                                                Stok fisik: {selected.on_hand} →{' '}
                                                {selected.on_hand + delta}{' '}
                                                {selected.unit}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-9 w-full rounded-[8px] text-xs font-semibold text-[#312E81] hover:text-[#1E1B4B] dark:text-indigo-200"
                            onClick={addRow}
                        >
                            <Plus className="size-3.5" aria-hidden="true" />
                            Tambah Baris Produk
                        </Button>
                        <InputError message={form.errors.items} />
                    </div>

                    <div className="space-y-1.5">
                        <Label
                            htmlFor="gr-note"
                            className="text-xs font-semibold"
                        >
                            Catatan{' '}
                            <span className="font-normal text-muted-foreground">
                                (Opsional)
                            </span>
                        </Label>
                        <Textarea
                            id="gr-note"
                            rows={2}
                            value={form.data.note}
                            onChange={(e) =>
                                form.setData('note', e.target.value)
                            }
                            placeholder="Catatan surat jalan pemasok..."
                            className="rounded-[8px] text-xs"
                        />
                    </div>

                    <div className="flex items-start gap-2.5 rounded-[8px] border border-border bg-[#F8FAFC] px-3.5 py-3 text-xs text-foreground dark:bg-muted/40">
                        <Info
                            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                        />
                        <span>
                            {waitingBackordersCount > 0
                                ? `Simpan ini langsung memproses ${waitingBackordersCount} pesanan menunggu stok sesuai urutan terlama.`
                                : 'Sistem otomatis memeriksa antrean pesanan tunggu stok (urutan terlama) setelah barang masuk disimpan.'}
                        </span>
                    </div>
                </form>

                <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-border bg-card px-6 py-4">
                    <Button
                        type="button"
                        variant="outline"
                        className="h-9 rounded-[8px] px-4 text-xs font-medium"
                        onClick={() => onOpenChange(false)}
                    >
                        Batal
                    </Button>
                    <Button
                        type="submit"
                        form="goods-receipt-form"
                        disabled={form.processing}
                        className="h-9 rounded-[8px] bg-[#312E81] px-4 text-xs font-medium text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground"
                    >
                        {form.processing && <Spinner />}
                        Simpan Barang Masuk
                    </Button>
                </div>
            </SheetContent>
        </Sheet>
    );
}
