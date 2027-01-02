import { Head, Link, router, useForm } from '@inertiajs/react';
import { Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
    buildClientPaginator,
    PaginationBar,
} from '@/components/erp/pagination-bar';
import { ChannelBadge, PillBadge } from '@/components/erp/status-badge';
import InputError from '@/components/input-error';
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
    { title: 'Inventaris & Master Data', href: '/inventory' },
    { title: 'Mitra Pembeli', href: '/buyers' },
];

export default function BuyersIndex({ buyers, filters }: Props) {
    const [search, setSearch] = useState(filters.q);
    const [channelFilter, setChannelFilter] = useState(filters.channel);
    const [page, setPage] = useState(1);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<BuyerRow | null>(null);
    const [deletingBuyer, setDeletingBuyer] = useState<BuyerRow | null>(null);
    const [deleting, setDeleting] = useState(false);

    const filteredBuyers = useMemo(() => {
        const q = search.trim().toLowerCase();

        return buyers.data.filter((buyer) => {
            if (channelFilter && buyer.channel !== channelFilter) {
                return false;
            }
            if (q) {
                const match =
                    buyer.store_name.toLowerCase().includes(q) ||
                    buyer.owner_name.toLowerCase().includes(q) ||
                    buyer.phone.toLowerCase().includes(q);
                if (!match) {
                    return false;
                }
            }
            return true;
        });
    }, [buyers.data, search, channelFilter]);

    const paginatedBuyers = useMemo(
        () => buildClientPaginator(filteredBuyers, page, 20),
        [filteredBuyers, page],
    );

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

    const handleDelete = () => {
        if (!deletingBuyer) {
            return;
        }
        setDeleting(true);
        router.delete(`/buyers/${deletingBuyer.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingBuyer(null),
            onFinish: () => setDeleting(false),
        });
    };

    return (
        <>
            <Head title="Mitra Pembeli" />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground">
                            Mitra Pembeli
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Daftar toko pelanggan, kontak penanggung jawab,
                            total belanja, dan saluran pemesanan utama.
                        </p>
                    </div>
                    <Button
                        type="button"
                        className="h-9 rounded-[8px] bg-[#312E81] px-4 text-xs font-medium text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground"
                        onClick={openCreate}
                    >
                        <Plus className="size-4" aria-hidden="true" />
                        Tambah Mitra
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
                                placeholder="Cari nama toko, penanggung jawab, atau nomor WA..."
                                aria-label="Cari mitra"
                                className="h-9 rounded-[8px] pl-9 text-xs"
                            />
                        </form>
                        <Select
                            value={channelFilter || '__all__'}
                            onValueChange={(value) => {
                                setChannelFilter(
                                    value === '__all__' ? '' : value,
                                );
                                setPage(1);
                            }}
                        >
                            <SelectTrigger
                                aria-label="Filter saluran"
                                className="h-9 w-[170px] rounded-[8px] text-xs"
                            >
                                <SelectValue placeholder="Semua Saluran" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="__all__">
                                    Semua Saluran
                                </SelectItem>
                                <SelectItem value="WHATSAPP">
                                    WhatsApp
                                </SelectItem>
                                <SelectItem value="SIMULATOR">
                                    Simulator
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
                                    <th className="px-5 py-3">
                                        Nama Toko & Penanggung Jawab
                                    </th>
                                    <th className="px-3 py-3">
                                        Nomor WhatsApp
                                    </th>
                                    <th className="px-3 py-3">Saluran Utama</th>
                                    <th className="px-3 py-3">
                                        Metode Bayar / Total
                                    </th>
                                    <th className="px-3 py-3 text-right">
                                        Total Pesanan
                                    </th>
                                    <th className="px-3 py-3">Status</th>
                                    <th className="px-5 py-3 text-right">
                                        Aksi
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {filteredBuyers.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-5 py-12 text-center text-sm text-muted-foreground"
                                        >
                                            Tidak ada mitra pembeli yang sesuai
                                            filter.
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedBuyers.data.map((buyer) => (
                                        <tr
                                            key={buyer.id}
                                            className="hover:bg-muted/20"
                                        >
                                            <td className="px-5 py-3.5">
                                                <span className="block text-sm font-semibold text-foreground">
                                                    {buyer.store_name}
                                                </span>
                                                <span className="text-xs text-muted-foreground">
                                                    {buyer.owner_name}
                                                </span>
                                            </td>
                                            <td className="px-3 py-3.5 font-mono text-xs text-muted-foreground">
                                                {buyer.phone}
                                            </td>
                                            <td className="px-3 py-3.5">
                                                <ChannelBadge
                                                    channel={buyer.channel}
                                                />
                                            </td>
                                            <td className="px-3 py-3.5">
                                                <span className="tabular-data block text-xs font-semibold text-foreground">
                                                    {formatRupiah(
                                                        buyer.paid_total,
                                                    )}
                                                </span>
                                                <span className="text-xs text-muted-foreground">
                                                    Lunas via Midtrans
                                                </span>
                                            </td>
                                            <td className="tabular-data px-3 py-3.5 text-right text-xs">
                                                <strong className="font-semibold text-foreground">
                                                    {buyer.orders_count}
                                                </strong>{' '}
                                                <span className="text-muted-foreground">
                                                    pesanan
                                                </span>
                                            </td>
                                            <td className="px-3 py-3.5">
                                                <PillBadge tone="indigo">
                                                    Aktif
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
                                                            href={`/buyers/${buyer.id}`}
                                                        >
                                                            Detail
                                                        </Link>
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-8 rounded-[6px] text-xs font-medium"
                                                        onClick={() =>
                                                            openEdit(buyer)
                                                        }
                                                    >
                                                        Ubah
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-8 rounded-[6px] border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50 hover:text-rose-800 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                                                        aria-label={`Hapus ${buyer.store_name}`}
                                                        onClick={() =>
                                                            setDeletingBuyer(
                                                                buyer,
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
                        paginator={paginatedBuyers}
                        label="mitra pembeli"
                        onPageChange={setPage}
                    />
                </Card>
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
                            Nomor WhatsApp otomatis dirapikan ke format
                            internasional (+62...).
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
                            <Select
                                value={form.data.channel}
                                onValueChange={(value) =>
                                    form.setData('channel', value)
                                }
                            >
                                <SelectTrigger
                                    id="b-channel"
                                    className="w-full"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="WHATSAPP">
                                        WhatsApp
                                    </SelectItem>
                                    <SelectItem value="SIMULATOR">
                                        Simulator
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="b-address">Alamat (Opsional)</Label>
                            <Textarea
                                id="b-address"
                                rows={2}
                                value={form.data.address}
                                onChange={(e) =>
                                    form.setData('address', e.target.value)
                                }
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
                            <Button
                                type="submit"
                                disabled={form.processing}
                                className="bg-[#312E81] text-white hover:bg-[#1E1B4B]"
                            >
                                {form.processing && <Spinner />}
                                Simpan
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog
                open={deletingBuyer !== null}
                onOpenChange={(open) => {
                    if (!open && !deleting) {
                        setDeletingBuyer(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Hapus Mitra Pembeli</DialogTitle>
                        <DialogDescription>
                            {deletingBuyer && (
                                <>
                                    Mitra{' '}
                                    <span className="font-semibold text-foreground">
                                        {deletingBuyer.store_name}
                                    </span>{' '}
                                    (
                                    <span className="font-mono text-xs text-foreground">
                                        {deletingBuyer.phone}
                                    </span>
                                    ) akan dihapus dari daftar aktif. Riwayat
                                    pesanan tetap tersimpan, dan penghapusan
                                    dibatalkan otomatis bila mitra masih
                                    memiliki pesanan aktif.
                                </>
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={deleting}
                            onClick={() => setDeletingBuyer(null)}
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
                            Hapus Mitra
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

BuyersIndex.layout = {
    breadcrumbs,
};
