import { Head, router } from '@inertiajs/react';
import { CircleCheck, RotateCcw, Trash2, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PillBadge } from '@/components/erp/status-badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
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
import type { BreadcrumbItem } from '@/types';

type IntegrationItem = {
    key: string;
    label: string;
    ready: boolean;
    status_label: string;
    detail: string;
};

type Props = {
    integrations: IntegrationItem[];
    rules: {
        demo_mode: boolean;
        confirm_expiry_hours: number;
        payment_expiry_hours: number;
        gemini_model: string;
    };
    orderCounts?: {
        orders: number;
        pending_approvals: number;
        wa_messages: number;
        queue_jobs: number;
    };
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Kontrol & Sistem', href: '/audit-logs' },
    { title: 'Pengaturan Demo & Status Integrasi', href: '/demo-settings' },
];

export default function DemoSettings({
    integrations,
    rules,
    orderCounts,
}: Props) {
    const [checking, setChecking] = useState(false);
    const [clearOrdersOpen, setClearOrdersOpen] = useState(false);
    const [clearConfirmText, setClearConfirmText] = useState('');
    const [clearingOrders, setClearingOrders] = useState(false);
    const [resetOpen, setResetOpen] = useState(false);
    const [confirmText, setConfirmText] = useState('');
    const [resetting, setResetting] = useState(false);

    const handleCheck = () => {
        setChecking(true);
        router.post(
            '/demo-settings/check',
            {},
            {
                preserveScroll: true,
                onFinish: () => setChecking(false),
            },
        );
    };

    const handleClearOrders = (e: React.FormEvent) => {
        e.preventDefault();
        if (clearConfirmText !== 'HAPUS') {
            return;
        }
        setClearingOrders(true);
        router.post(
            '/demo/clear-orders',
            {},
            {
                preserveScroll: true,
                onFinish: () => {
                    setClearingOrders(false);
                    setClearOrdersOpen(false);
                    setClearConfirmText('');
                },
            },
        );
    };

    const handleReset = (e: React.FormEvent) => {
        e.preventDefault();
        if (confirmText !== 'RESET') {
            return;
        }
        setResetting(true);
        router.post(
            '/demo/reset',
            {},
            {
                onFinish: () => {
                    setResetting(false);
                    setResetOpen(false);
                    setConfirmText('');
                },
            },
        );
    };

    return (
        <>
            <Head title="Pengaturan Demo & Status Integrasi" />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground">
                            Pengaturan Demo & Status Integrasi
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Cek status koneksi layanan, pratinjau notifikasi,
                            dan reset data simulasi.
                        </p>
                    </div>
                    <PillBadge tone="slate" className="font-mono text-xs">
                        {rules.demo_mode ? 'Mode Demo Aktif' : 'Mode Produksi'}
                    </PillBadge>
                </div>

                <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">
                    <Card className="flex h-full flex-col gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                        <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border px-5 py-4">
                            <div className="min-w-0 space-y-0.5">
                                <CardTitle className="text-base font-semibold">
                                    Status Koneksi Layanan
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Cek kesiapan AI, basis data, notifikasi, dan
                                    pembayaran.
                                </CardDescription>
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 shrink-0 text-xs font-medium"
                                disabled={checking}
                                onClick={handleCheck}
                            >
                                {checking && <Spinner />}
                                Uji Koneksi
                            </Button>
                        </CardHeader>

                        <ul className="divide-y divide-border">
                            {integrations.map((item) => (
                                <li
                                    key={item.key}
                                    className="flex items-start justify-between gap-3 px-5 py-3.5"
                                >
                                    <div className="min-w-0 space-y-0.5">
                                        <p className="text-sm font-semibold text-foreground">
                                            {item.label}
                                        </p>
                                        <p className="truncate font-mono text-xs text-muted-foreground">
                                            {item.detail}
                                        </p>
                                    </div>
                                    <PillBadge
                                        tone={item.ready ? 'emerald' : 'amber'}
                                        className="shrink-0"
                                    >
                                        {item.status_label}
                                    </PillBadge>
                                </li>
                            ))}
                        </ul>
                    </Card>

                    <Card className="flex h-full flex-col gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                        <CardHeader className="border-b border-border px-5 py-4">
                            <div className="space-y-0.5">
                                <CardTitle className="text-base font-semibold">
                                    Pratinjau Notifikasi
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Contoh tampilan notifikasi saat aksi
                                    berhasil atau menemukan peringatan stok.
                                </CardDescription>
                            </div>
                        </CardHeader>
                        <CardContent className="flex flex-1 flex-col justify-between gap-4 p-5">
                            <div className="space-y-2.5 rounded-[10px] border border-border bg-muted/40 p-3">
                                <div className="relative overflow-hidden rounded-[10px] border border-border bg-card px-3.5 py-3 shadow-xs">
                                    <div className="flex items-start gap-3">
                                        <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] text-[#059669] dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400">
                                            <CircleCheck
                                                className="size-4"
                                                aria-hidden="true"
                                            />
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-semibold text-foreground">
                                                Pesanan Disetujui
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                Pesanan terkunci & tagihan
                                                terbit.
                                            </p>
                                        </div>
                                    </div>
                                    <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[#ECFDF5] dark:bg-emerald-950/60">
                                        <div className="h-full w-3/4 bg-[#059669] dark:bg-emerald-400" />
                                    </div>
                                </div>
                                <div className="relative overflow-hidden rounded-[10px] border border-border bg-card px-3.5 py-3 shadow-xs">
                                    <div className="flex items-start gap-3">
                                        <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-[#FCD34D] bg-[#FFFBEB] text-[#D97706] dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-400">
                                            <TriangleAlert
                                                className="size-4"
                                                aria-hidden="true"
                                            />
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-semibold text-foreground">
                                                Stok Kurang dari Permintaan
                                                Terdeteksi
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                Produk tersedia 25 dari 40
                                                karton.
                                            </p>
                                        </div>
                                    </div>
                                    <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[#FFFBEB] dark:bg-amber-950/60">
                                        <div className="h-full w-3/5 bg-[#D97706] dark:bg-amber-400" />
                                    </div>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 text-xs font-medium"
                                    onClick={() =>
                                        toast.success('Pesanan Disetujui', {
                                            description:
                                                'Pesanan terkunci & tagihan terbit.',
                                        })
                                    }
                                >
                                    Coba Notifikasi Berhasil
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 text-xs font-medium"
                                    onClick={() =>
                                        toast.warning(
                                            'Stok Kurang dari Permintaan Terdeteksi',
                                            {
                                                description:
                                                    'Produk tersedia 25 dari 40 karton.',
                                            },
                                        )
                                    }
                                >
                                    Coba Notifikasi Peringatan
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                <Card className="gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                    <CardHeader className="border-b border-border px-5 py-4">
                        <div className="space-y-0.5">
                            <CardTitle className="text-base font-semibold">
                                Kelola & Reset Data
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Pilih bersihkan transaksi saja atau reset
                                seluruh data ke kondisi demo awal.
                            </CardDescription>
                        </div>
                    </CardHeader>
                    <div className="divide-y divide-border">
                        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-2 text-[#B45309] dark:text-amber-300">
                                    <Trash2
                                        className="size-4 shrink-0"
                                        aria-hidden="true"
                                    />
                                    <h2 className="text-sm font-semibold">
                                        Reset Pesanan & Antrean
                                    </h2>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    Mengosongkan semua pesanan masuk, antrean
                                    persetujuan, chat simulator, reservasi stok,
                                    tagihan, surat jalan, serta tugas antrean.
                                    Data produk, harga, mitra pembeli, dan
                                    barang masuk tetap aman.
                                </p>
                                {orderCounts && (
                                    <p className="tabular-data pt-0.5 text-xs text-muted-foreground">
                                        {orderCounts.orders} Pesanan ·{' '}
                                        {orderCounts.pending_approvals} Menunggu
                                        Persetujuan · {orderCounts.wa_messages}{' '}
                                        Pesan WA · {orderCounts.queue_jobs}{' '}
                                        Tugas Antrean
                                    </p>
                                )}
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                className="h-9 shrink-0 border-[#FCD34D] bg-[#FFFBEB] text-xs font-medium text-[#92400E] hover:bg-[#FEF3C7] dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/70"
                                onClick={() => setClearOrdersOpen(true)}
                            >
                                <Trash2 className="size-4" aria-hidden="true" />
                                Reset Pesanan & Antrean
                            </Button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-2 text-[#991B1B] dark:text-rose-300">
                                    <TriangleAlert
                                        className="size-4 shrink-0"
                                        aria-hidden="true"
                                    />
                                    <h2 className="text-sm font-semibold">
                                        Reset Seluruh Data Demo
                                    </h2>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    Menghapus semua pesanan uji, riwayat chat
                                    simulator, dan mutasi stok, lalu
                                    mengembalikan data demo awal. Jeda reset 60
                                    detik.
                                </p>
                            </div>
                            <Button
                                type="button"
                                variant="destructive"
                                className="h-9 shrink-0 bg-[#B91C1C] text-xs font-medium hover:bg-[#991B1B]"
                                onClick={() => setResetOpen(true)}
                            >
                                <RotateCcw
                                    className="size-4"
                                    aria-hidden="true"
                                />
                                Reset Seluruh Data Demo
                            </Button>
                        </div>
                    </div>
                </Card>
            </div>

            <Dialog
                open={clearOrdersOpen}
                onOpenChange={(open) => {
                    setClearOrdersOpen(open);
                    if (!open) setClearConfirmText('');
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Konfirmasi Reset Pesanan & Antrean
                        </DialogTitle>
                        <DialogDescription>
                            Ketik <strong>HAPUS</strong> untuk mengosongkan
                            seluruh pesanan masuk, antrean persetujuan, riwayat
                            chat, reservasi stok, dan tugas antrean. Data master
                            tidak akan terhapus.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleClearOrders} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="clear-orders-confirm">
                                Konfirmasi Ganda
                            </Label>
                            <Input
                                id="clear-orders-confirm"
                                required
                                value={clearConfirmText}
                                onChange={(e) =>
                                    setClearConfirmText(
                                        e.target.value.toUpperCase(),
                                    )
                                }
                                placeholder="HAPUS"
                                className="font-mono"
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => {
                                    setClearOrdersOpen(false);
                                    setClearConfirmText('');
                                }}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={
                                    clearingOrders ||
                                    clearConfirmText !== 'HAPUS'
                                }
                            >
                                {clearingOrders && <Spinner />}
                                Ya, Kosongkan Pesanan
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog open={resetOpen} onOpenChange={setResetOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Konfirmasi Reset Data Demo</DialogTitle>
                        <DialogDescription>
                            Ketik <strong>RESET</strong> untuk mengembalikan
                            seluruh data transaksi ke kondisi contoh awal.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleReset} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="reset-confirm">
                                Konfirmasi Ganda
                            </Label>
                            <Input
                                id="reset-confirm"
                                required
                                value={confirmText}
                                onChange={(e) =>
                                    setConfirmText(e.target.value.toUpperCase())
                                }
                                placeholder="RESET"
                                className="font-mono"
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setResetOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={resetting || confirmText !== 'RESET'}
                            >
                                {resetting && <Spinner />}
                                Ya, Reset Data
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}

DemoSettings.layout = {
    breadcrumbs,
};
