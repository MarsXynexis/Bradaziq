import { useForm } from '@inertiajs/react';
import { Plus, Trash2 } from 'lucide-react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import type { ProductOption } from '@/types';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    products: ProductOption[];
};

export function GoodsReceiptDrawer({ open, onOpenChange, products }: Props) {
    const today = new Date().toISOString().slice(0, 10);
    const defaultRef = `GR-${today.replaceAll('-', '')}-001`;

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
            <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
                <SheetHeader>
                    <SheetTitle>Input Barang Masuk</SheetTitle>
                    <SheetDescription>
                        Catat stok baru dari pemasok. Sistem otomatis memeriksa
                        antrean backorder (FIFO) setelah barang masuk disimpan.
                    </SheetDescription>
                </SheetHeader>

                <form onSubmit={handleSubmit} className="space-y-4 px-4 pb-6">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="gr-ref-no">No. Referensi</Label>
                            <Input
                                id="gr-ref-no"
                                required
                                value={form.data.ref_no}
                                onChange={(e) =>
                                    form.setData('ref_no', e.target.value)
                                }
                                placeholder="GR-20261227-001"
                                className="font-mono"
                            />
                            <InputError message={form.errors.ref_no} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="gr-date">Tanggal Terima</Label>
                            <Input
                                id="gr-date"
                                type="date"
                                value={form.data.received_at}
                                onChange={(e) =>
                                    form.setData('received_at', e.target.value)
                                }
                            />
                            <InputError message={form.errors.received_at} />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="gr-supplier">Nama Pemasok</Label>
                        <Input
                            id="gr-supplier"
                            required
                            value={form.data.supplier_name}
                            onChange={(e) =>
                                form.setData('supplier_name', e.target.value)
                            }
                            placeholder="PT Contoh Pemasok"
                        />
                        <InputError message={form.errors.supplier_name} />
                    </div>

                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label>Daftar Barang Diterima</Label>
                            <span className="text-xs text-muted-foreground">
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
                                    className="space-y-2 rounded-md border border-border bg-muted/30 p-3"
                                >
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_100px_auto]">
                                        <select
                                            aria-label={`Produk baris ${idx + 1}`}
                                            value={row.product_id}
                                            onChange={(e) =>
                                                updateRow(
                                                    idx,
                                                    'product_id',
                                                    e.target.value,
                                                )
                                            }
                                            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm text-foreground"
                                        >
                                            {products.map((product) => (
                                                <option
                                                    key={product.id}
                                                    value={product.id}
                                                >
                                                    {product.name} (
                                                    {product.sku})
                                                </option>
                                            ))}
                                        </select>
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
                                            className="tabular-data h-9"
                                        />
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            disabled={
                                                form.data.items.length <= 1
                                            }
                                            onClick={() => removeRow(idx)}
                                            aria-label={`Hapus baris ${idx + 1}`}
                                        >
                                            <Trash2
                                                className="size-4"
                                                aria-hidden="true"
                                            />
                                        </Button>
                                    </div>
                                    {selected && (
                                        <p className="tabular-data text-xs text-muted-foreground">
                                            {selected.sku} | Stok fisik:{' '}
                                            {selected.on_hand} {'->'}{' '}
                                            <strong className="text-[#064E3B] dark:text-emerald-300">
                                                {selected.on_hand + delta}{' '}
                                                {selected.unit}
                                            </strong>
                                        </p>
                                    )}
                                </div>
                            );
                        })}

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full"
                            onClick={addRow}
                        >
                            <Plus className="size-4" aria-hidden="true" />
                            Tambah Baris Produk
                        </Button>
                        <InputError message={form.errors.items} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="gr-note">Catatan (Opsional)</Label>
                        <textarea
                            id="gr-note"
                            rows={2}
                            value={form.data.note}
                            onChange={(e) =>
                                form.setData('note', e.target.value)
                            }
                            placeholder="Catatan surat jalan pemasok..."
                            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Batal
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing && <Spinner />}
                            Simpan Barang Masuk
                        </Button>
                    </div>
                </form>
            </SheetContent>
        </Sheet>
    );
}
