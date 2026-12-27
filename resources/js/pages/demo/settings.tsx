import { Head, router } from '@inertiajs/react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PillBadge } from '@/components/erp/status-badge';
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
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Kontrol', href: '/audit-logs' },
    { title: 'Pengaturan Demo & Status Integrasi', href: '/demo-settings' },
];

export default function DemoSettings({ integrations, rules }: Props) {
    const [checking, setChecking] = useState(false);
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

            <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold text-foreground">
                            Pengaturan Demo & Status Integrasi
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Pantau kesiapan layanan terhubung, aturan
                            operasional, dan kontrol reset data simulasi.
                        </p>
                    </div>
                    <PillBadge tone={rules.demo_mode ? 'amber' : 'slate'}>
                        APP_DEMO_MODE={rules.demo_mode ? 'true' : 'false'}
                    </PillBadge>
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_0.75fr]">
                    <section className="rounded-lg border border-border bg-card">
                        <div className="flex items-center justify-between border-b border-border px-4 py-3">
                            <div>
                                <h2 className="text-[15px] font-medium text-foreground">
                                    Status Koneksi Layanan
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    Pemeriksaan langsung terhadap konfigurasi
                                    dan konektivitas basis data.
                                </p>
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={checking}
                                onClick={handleCheck}
                            >
                                <RefreshCw
                                    className={`size-3.5 ${checking ? 'animate-spin' : ''}`}
                                    aria-hidden="true"
                                />
                                Uji Koneksi
                            </Button>
                        </div>

                        <ul className="divide-y divide-border">
                            {integrations.map((item) => (
                                <li
                                    key={item.key}
                                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                                >
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium text-foreground">
                                            {item.label}
                                        </p>
                                        <p className="font-mono text-xs text-muted-foreground">
                                            {item.detail}
                                        </p>
                                    </div>
                                    <PillBadge
                                        tone={item.ready ? 'emerald' : 'amber'}
                                    >
                                        {item.status_label}
                                    </PillBadge>
                                </li>
                            ))}
                        </ul>
                    </section>

                    <div className="flex flex-col gap-5">
                        <section className="rounded-lg border border-border bg-card p-4">
                            <h2 className="text-[15px] font-medium text-foreground">
                                Parameter Aturan Bisnis
                            </h2>
                            <dl className="mt-3 divide-y divide-border text-sm">
                                <div className="flex items-center justify-between py-2.5">
                                    <dt className="text-muted-foreground">
                                        Batas Konfirmasi Pembeli
                                    </dt>
                                    <dd className="tabular-data font-medium">
                                        {rules.confirm_expiry_hours} jam
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between py-2.5">
                                    <dt className="text-muted-foreground">
                                        Batas Pembayaran Midtrans
                                    </dt>
                                    <dd className="tabular-data font-medium">
                                        {rules.payment_expiry_hours} jam
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between py-2.5">
                                    <dt className="text-muted-foreground">
                                        Model Gemini Aktif
                                    </dt>
                                    <dd className="font-mono text-xs font-medium">
                                        {rules.gemini_model}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between py-2.5">
                                    <dt className="text-muted-foreground">
                                        Mode Agen
                                    </dt>
                                    <dd>
                                        <PillBadge tone="indigo">
                                            Persetujuan Manajer Wajib
                                        </PillBadge>
                                    </dd>
                                </div>
                            </dl>
                        </section>

                        <section className="rounded-lg border border-border bg-card p-4">
                            <h2 className="text-[15px] font-medium text-foreground">
                                Pratinjau Notifikasi (Toast)
                            </h2>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Uji umpan balik instan ketika aksi berhasil atau
                                ditolak.
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        toast.success(
                                            'Pesanan berhasil disetujui dan invoice terbit.',
                                        )
                                    }
                                >
                                    Uji Toast Sukses
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        toast.error(
                                            'Stok tidak mencukupi untuk disetujui.',
                                        )
                                    }
                                >
                                    Uji Toast Gagal
                                </Button>
                            </div>
                        </section>
                    </div>
                </div>

                <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#FECDD3] bg-[#FFF1F2]/70 p-4 dark:border-rose-800 dark:bg-rose-950/30">
                    <div>
                        <h2 className="text-[15px] font-semibold text-[#881337] dark:text-rose-200">
                            Zona Reset Data Demo
                        </h2>
                        <p className="mt-0.5 text-xs text-[#881337]/90 dark:text-rose-200/90">
                            Menghapus seluruh transaksi percobaan, chat
                            simulator, dan mutasi stok lalu menjalankan ulang
                            seeder demo. Jeda minimum 60 detik antar reset.
                        </p>
                    </div>
                    <Button
                        type="button"
                        variant="destructive"
                        onClick={() => setResetOpen(true)}
                    >
                        <RotateCcw className="size-4" aria-hidden="true" />
                        Reset Seluruh Data Demo
                    </Button>
                </section>
            </main>

            <Dialog open={resetOpen} onOpenChange={setResetOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Konfirmasi Reset Data Demo</DialogTitle>
                        <DialogDescription>
                            Ketik <strong>RESET</strong> untuk mengembalikan
                            seluruh data transaksi ke kondisi awal seeder.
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
