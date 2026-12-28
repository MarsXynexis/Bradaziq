import { Head, Link, router, useForm } from '@inertiajs/react';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { ChannelBadge } from '@/components/erp/status-badge';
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
import { formatRupiah } from '@/lib/format';
import type { BreadcrumbItem, Paginated } from '@/types';

type BuyerRow = {
    id: number;
    store_name: string;
    owner_name: string;
    phone: string;
    address: string | null;
    channel: string;
    orders_count: number;
    paid_total: number;
    last_inbound_at: string | null;
};

type Props = {
    buyers: Paginated<BuyerRow>;
    filters: { q: string; channel: string };
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Inventaris', href: '/inventory' },
    { title: 'Mitra Pembeli', href: '/buyers' },
];

export default function BuyersIndex({ buyers, filters }: Props) {
    const [search, setSearch] = useState(filters.q);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<BuyerRow | null>(null);

    const form = useForm({
        store_name: '',
        owner_name: '',
        phone: '',
        address: '',
        channel: 'WHATSAPP',
    });

    const openCreate = () => {
        setEditing(null);
        form.setData({
            store_name: '',
            owner_name: '',
            phone: '',
            address: '',
            channel: 'WHATSAPP',
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const openEdit = (buyer: BuyerRow) => {
        setEditing(buyer);
        form.setData({
            store_name: buyer.store_name,
            owner_name: buyer.owner_name,
            phone: buyer.phone,
            address: buyer.address ?? '',
            channel: buyer.channel,
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`/buyers/${editing.id}`, {
                onSuccess: () => setModalOpen(false),
            });
        } else {
            form.post('/buyers', {
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    return (
        <>
            <Head title="Mitra Pembeli" />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold text-foreground">
                            Mitra Pembeli
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Daftar toko pelanggan, kontak WhatsApp, dan saluran
                            pemesanan utama.
                        </p>
                    </div>
                    <Button
                        type="button"
                        className="min-h-[40px]"
                        onClick={openCreate}
                    >
                        <Plus className="size-4" aria-hidden="true" />
                        Tambah Mitra
                    </Button>
                </div>

                <section className="rounded-lg border border-border bg-card">
                    <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                router.get('/buyers', {
                                    q: search,
                                    channel: filters.channel,
                                });
                            }}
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
                                    placeholder="Cari nama toko, pemilik, atau nomor WA..."
                                    aria-label="Cari mitra"
                                    className="h-10 pl-9"
                                />
                            </div>
                            <Button type="submit" variant="secondary">
                                Cari
                            </Button>
                        </form>
                        <select
                            aria-label="Filter saluran"
                            value={filters.channel}
                            onChange={(e) =>
                                router.get('/buyers', {
                                    q: filters.q,
                                    channel: e.target.value,
                                })
                            }
                            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                        >
                            <option value="">Semua Saluran</option>
                            <option value="WHATSAPP">WhatsApp</option>
                            <option value="SIMULATOR">Simulator</option>
                        </select>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] text-left text-sm">
                            <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                                <tr>
                                    <th className="px-4 py-3">
                                        Nama Toko & Pemilik
                                    </th>
                                    <th className="px-4 py-3">
                                        Nomor WhatsApp
                                    </th>
                                    <th className="px-4 py-3">Saluran</th>
                                    <th className="px-4 py-3 text-right">
                                        Pesanan
                                    </th>
                                    <th className="px-4 py-3 text-right">
                                        Total Lunas
                                    </th>
                                    <th className="px-4 py-3 text-right">
                                        Aksi
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {buyers.data.map((buyer) => (
                                    <tr
                                        key={buyer.id}
                                        className="hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3">
                                            <span className="block font-medium text-foreground">
                                                {buyer.store_name}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                {buyer.owner_name}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs">
                                            {buyer.phone}
                                        </td>
                                        <td className="px-4 py-3">
                                            <ChannelBadge
                                                channel={buyer.channel}
                                            />
                                        </td>
                                        <td className="tabular-data px-4 py-3 text-right">
                                            {buyer.orders_count}
                                        </td>
                                        <td className="tabular-data px-4 py-3 text-right font-medium">
                                            {formatRupiah(buyer.paid_total)}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <div className="flex justify-end gap-2">
                                                <Button
                                                    asChild
                                                    variant="outline"
                                                    size="sm"
                                                >
                                                    <Link
                                                        href={`/buyers/${buyer.id}`}
                                                    >
                                                        Detail
                                                    </Link>
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() =>
                                                        openEdit(buyer)
                                                    }
                                                >
                                                    Ubah
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editing
                                ? 'Ubah Mitra Pembeli'
                                : 'Tambah Mitra Baru'}
                        </DialogTitle>
                        <DialogDescription>
                            Nomor WhatsApp otomatis dinormalisasi ke format
                            internasional E.164 (+62...).
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleSubmit} className="space-y-3.5">
                        <div className="space-y-1.5">
                            <Label htmlFor="b-store">Nama Toko</Label>
                            <Input
                                id="b-store"
                                required
                                value={form.data.store_name}
                                onChange={(e) =>
                                    form.setData('store_name', e.target.value)
                                }
                            />
                            <InputError message={form.errors.store_name} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="b-owner">Nama Pemilik</Label>
                            <Input
                                id="b-owner"
                                required
                                value={form.data.owner_name}
                                onChange={(e) =>
                                    form.setData('owner_name', e.target.value)
                                }
                            />
                            <InputError message={form.errors.owner_name} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="b-phone">Nomor WhatsApp</Label>
                            <Input
                                id="b-phone"
                                required
                                placeholder="+62800..."
                                value={form.data.phone}
                                onChange={(e) =>
                                    form.setData('phone', e.target.value)
                                }
                                className="font-mono"
                            />
                            <InputError message={form.errors.phone} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="b-channel">Saluran Utama</Label>
                            <select
                                id="b-channel"
                                value={form.data.channel}
                                onChange={(e) =>
                                    form.setData('channel', e.target.value)
                                }
                                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="WHATSAPP">WhatsApp</option>
                                <option value="SIMULATOR">Simulator</option>
                            </select>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="b-address">Alamat (Opsional)</Label>
                            <textarea
                                id="b-address"
                                rows={2}
                                value={form.data.address}
                                onChange={(e) =>
                                    form.setData('address', e.target.value)
                                }
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setModalOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button type="submit" disabled={form.processing}>
                                {form.processing && <Spinner />}
                                Simpan
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}

BuyersIndex.layout = {
    breadcrumbs,
};
