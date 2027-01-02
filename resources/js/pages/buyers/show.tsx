import { Head, Link, router, useForm } from '@inertiajs/react';
import { MessageSquare } from 'lucide-react';
import { useState } from 'react';
import {
    AnomalyFlagBadge,
    ChannelBadge,
    OrderStatusBadge,
} from '@/components/erp/status-badge';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { formatDateTime, formatRupiah, formatShortDate } from '@/lib/format';
import type { BreadcrumbItem } from '@/types';

type Props = {
    buyer: {
        id: number;
        store_name: string;
        owner_name: string;
        phone: string;
        address: string | null;
        channel: string;
        last_inbound_at: string | null;
        created_at: string | null;
    };
    stats: {
        paid_total: number;
        paid_count: number;
        active_count: number;
        pending_approval_count: number;
        waiting_stock_count: number;
    };
    orders: Array<{
        id: number;
        order_code: string;
        source: string;
        status: string;
        total_amount: number;
        anomaly_flags: string[];
        created_at: string | null;
    }>;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Mitra Pembeli', href: '/buyers' },
    { title: 'Detail Mitra', href: '#' },
];

export default function BuyerShow({ buyer, stats, orders }: Props) {
    const [editOpen, setEditOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const form = useForm({
        store_name: buyer.store_name,
        owner_name: buyer.owner_name,
        phone: buyer.phone,
        address: buyer.address ?? '',
        channel: buyer.channel,
    });

    const openEdit = () => {
        form.setData({
            store_name: buyer.store_name,
            owner_name: buyer.owner_name,
            phone: buyer.phone,
            address: buyer.address ?? '',
            channel: buyer.channel,
        });
        form.clearErrors();
        setEditOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        form.put(`/buyers/${buyer.id}`, {
            preserveScroll: true,
            onSuccess: () => setEditOpen(false),
        });
    };

    const handleDelete = () => {
        setDeleting(true);
        router.delete(`/buyers/${buyer.id}`, {
            onFinish: () => {
                setDeleting(false);
                setDeleteOpen(false);
            },
        });
    };

    return (
        <>
            <Head title={`${buyer.store_name} - Mitra Pembeli`} />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="text-3xl font-bold tracking-tight text-foreground">
                            {buyer.store_name}
                        </h1>
                        <ChannelBadge channel={buyer.channel} />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            asChild
                            variant="outline"
                            className="h-9 rounded-[8px] text-xs font-medium"
                        >
                            <Link href={`/simulator?buyer=${buyer.id}`}>
                                <MessageSquare
                                    className="size-4"
                                    aria-hidden="true"
                                />
                                Buka di Simulator
                            </Link>
                        </Button>
                        <Button
                            type="button"
                            onClick={openEdit}
                            className="h-9 rounded-[8px] bg-[#312E81] px-4 text-xs font-medium text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground"
                        >
                            Ubah Profil
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeleteOpen(true)}
                            className="h-9 rounded-[8px] border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50 hover:text-rose-800 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                        >
                            Hapus Mitra
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-3">
                    <Card className="h-full justify-between gap-1.5 rounded-[12px] border-border bg-card p-5 shadow-none">
                        <span className="text-sm font-medium text-muted-foreground">
                            Total Transaksi (Lunas)
                        </span>
                        <span className="font-sans text-2xl leading-tight font-bold tracking-tight text-foreground tabular-nums">
                            {formatRupiah(stats.paid_total)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            {stats.paid_count} pesanan selesai dibayar
                        </span>
                    </Card>
                    <Card className="h-full justify-between gap-1.5 rounded-[12px] border-border bg-card p-5 shadow-none">
                        <span className="text-sm font-medium text-muted-foreground">
                            Pesanan Aktif
                        </span>
                        <span className="font-sans text-2xl leading-tight font-bold tracking-tight text-foreground tabular-nums">
                            {stats.active_count}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            {stats.pending_approval_count} menunggu persetujuan,{' '}
                            {stats.waiting_stock_count} menunggu stok
                        </span>
                    </Card>
                    <Card className="h-full justify-between gap-1.5 rounded-[12px] border-border bg-card p-5 shadow-none">
                        <span className="text-sm font-medium text-muted-foreground">
                            Pesanan Menunggu Stok
                        </span>
                        <span className="font-sans text-2xl leading-tight font-bold tracking-tight text-foreground tabular-nums">
                            {stats.waiting_stock_count} Pesanan
                        </span>
                        <span className="text-xs text-muted-foreground">
                            Masuk terakhir:{' '}
                            {formatDateTime(buyer.last_inbound_at)}
                        </span>
                    </Card>
                </div>

                <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[0.34fr_0.66fr]">
                    <Card className="gap-0 rounded-[12px] border-border bg-card py-0 shadow-none">
                        <CardHeader className="border-b border-border px-5 py-4">
                            <CardTitle className="text-base font-semibold">
                                Profil & Pengiriman
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-5">
                            <dl className="space-y-4 text-sm">
                                <div>
                                    <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                        Penanggung Jawab
                                    </dt>
                                    <dd className="mt-0.5 text-xs font-semibold text-foreground">
                                        {buyer.owner_name}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                        Nomor WhatsApp
                                    </dt>
                                    <dd className="mt-0.5 font-mono text-xs text-foreground">
                                        {buyer.phone}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                        Alamat Gudang
                                    </dt>
                                    <dd className="mt-0.5 text-xs leading-relaxed text-foreground">
                                        {buyer.address || '-'}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                        Metode Pembayaran
                                    </dt>
                                    <dd className="mt-0.5 text-xs font-medium text-foreground">
                                        Bayar di muka (Midtrans)
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                        Catatan Internal
                                    </dt>
                                    <dd className="mt-1 rounded-[8px] border border-border bg-[#F8FAFC] p-3 text-xs leading-relaxed text-muted-foreground dark:bg-muted/40">
                                        Mitra terdaftar sejak{' '}
                                        {formatShortDate(buyer.created_at)}.
                                        Harap konfirmasi jadwal kirim melalui
                                        WhatsApp sebelum truk berangkat.
                                    </dd>
                                </div>
                            </dl>
                        </CardContent>
                    </Card>

                    <Card className="gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                        <CardHeader className="flex-row items-center justify-between border-b border-border px-5 py-4">
                            <CardTitle className="text-base font-semibold">
                                Riwayat Pesanan
                            </CardTitle>
                            <span className="text-xs text-muted-foreground">
                                {orders.length} pesanan terakhir
                            </span>
                        </CardHeader>
                        {orders.length === 0 ? (
                            <CardContent className="px-5 py-10 text-center text-sm text-muted-foreground">
                                Mitra ini belum memiliki pesanan.
                            </CardContent>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[560px] text-left text-sm">
                                    <thead className="border-b border-border bg-muted/30 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                        <tr>
                                            <th className="px-5 py-2.5">
                                                Kode Pesanan
                                            </th>
                                            <th className="px-3 py-2.5">
                                                Tanggal
                                            </th>
                                            <th className="px-3 py-2.5 text-right">
                                                Total
                                            </th>
                                            <th className="px-3 py-2.5">
                                                Status
                                            </th>
                                            <th className="px-5 py-2.5 text-right">
                                                Detail
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {orders.map((order) => (
                                            <tr
                                                key={order.id}
                                                className="hover:bg-muted/20"
                                            >
                                                <td className="px-5 py-3.5">
                                                    <span className="block font-mono text-xs font-medium text-foreground">
                                                        {order.order_code}
                                                    </span>
                                                    {order.anomaly_flags
                                                        .length > 0 && (
                                                        <div className="mt-1 flex flex-wrap gap-1">
                                                            {order.anomaly_flags.map(
                                                                (flag) => (
                                                                    <AnomalyFlagBadge
                                                                        key={
                                                                            flag
                                                                        }
                                                                        flag={
                                                                            flag
                                                                        }
                                                                    />
                                                                ),
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-3.5 text-xs text-muted-foreground">
                                                    {formatShortDate(
                                                        order.created_at,
                                                    )}
                                                </td>
                                                <td className="tabular-data px-3 py-3.5 text-right text-xs font-semibold text-foreground">
                                                    {formatRupiah(
                                                        order.total_amount,
                                                    )}
                                                </td>
                                                <td className="px-3 py-3.5">
                                                    <OrderStatusBadge
                                                        status={order.status}
                                                    />
                                                </td>
                                                <td className="px-5 py-3.5 text-right">
                                                    <Button
                                                        asChild
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-8 rounded-[6px] text-xs font-medium"
                                                    >
                                                        <Link
                                                            href={`/orders/${order.id}`}
                                                        >
                                                            Detail
                                                        </Link>
                                                    </Button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>
                </div>
            </div>

            <Dialog open={editOpen} onOpenChange={setEditOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Ubah Profil Mitra Pembeli</DialogTitle>
                        <DialogDescription>
                            Nomor WhatsApp otomatis dirapikan ke format
                            internasional (+62...).
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleSubmit} className="space-y-3.5">
                        <div className="space-y-1.5">
                            <Label htmlFor="bs-store">Nama Toko</Label>
                            <Input
                                id="bs-store"
                                required
                                value={form.data.store_name}
                                onChange={(e) =>
                                    form.setData('store_name', e.target.value)
                                }
                            />
                            <InputError message={form.errors.store_name} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="bs-owner">Nama Pemilik</Label>
                            <Input
                                id="bs-owner"
                                required
                                value={form.data.owner_name}
                                onChange={(e) =>
                                    form.setData('owner_name', e.target.value)
                                }
                            />
                            <InputError message={form.errors.owner_name} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="bs-phone">Nomor WhatsApp</Label>
                            <Input
                                id="bs-phone"
                                required
                                value={form.data.phone}
                                onChange={(e) =>
                                    form.setData('phone', e.target.value)
                                }
                                className="font-mono"
                            />
                            <InputError message={form.errors.phone} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="bs-channel">Saluran Utama</Label>
                            <Select
                                value={form.data.channel}
                                onValueChange={(value) =>
                                    form.setData('channel', value)
                                }
                            >
                                <SelectTrigger
                                    id="bs-channel"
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
                            <Label htmlFor="bs-address">
                                Alamat (Opsional)
                            </Label>
                            <Textarea
                                id="bs-address"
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
                                onClick={() => setEditOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={form.processing}
                                className="bg-[#312E81] text-white hover:bg-[#1E1B4B]"
                            >
                                {form.processing && <Spinner />}
                                Simpan Perubahan
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog
                open={deleteOpen}
                onOpenChange={(open) => {
                    if (!open && !deleting) {
                        setDeleteOpen(open);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Hapus Mitra Pembeli</DialogTitle>
                        <DialogDescription>
                            Mitra{' '}
                            <span className="font-semibold text-foreground">
                                {buyer.store_name}
                            </span>{' '}
                            (
                            <span className="font-mono text-xs text-foreground">
                                {buyer.phone}
                            </span>
                            ) akan dihapus dari daftar aktif. Riwayat pesanan
                            tetap tersimpan, dan penghapusan dibatalkan otomatis
                            bila mitra masih memiliki pesanan aktif.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={deleting}
                            onClick={() => setDeleteOpen(false)}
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

BuyerShow.layout = {
    breadcrumbs,
};
