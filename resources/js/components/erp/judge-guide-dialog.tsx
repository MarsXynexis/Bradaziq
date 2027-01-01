import { Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
};

const STEPS = [
    {
        title: '1. Kirim pesanan dari WA Chat Simulator',
        body: 'Pilih Toko Sumber Rejeki lalu kirim contoh pesan stok parsial (50 dus Indomie goreng, 40 minyak 2L, 20 sak beras 5kg). Pantau langkah agen secara langsung di panel kanan.',
        href: '/simulator',
        cta: 'Buka Simulator',
    },
    {
        title: '2. Pilih opsi konfirmasi pembeli',
        body: 'Klik tombol interaktif Kirim + Tunggu Stok pada balasan simulator. Sistem memproses pilihan secara langsung dan membuat pesanan tunggu stok dengan harga terkunci.',
        href: '/orders',
        cta: 'Lihat Pesanan Masuk',
    },
    {
        title: '3. Tinjau dan Setujui (Manajer)',
        body: 'Masuk sebagai Manajer, buka Antrean Persetujuan, cek tanda stok sebagian, lalu tekan Setujui & Proses Pesanan. Stok akan dikunci permanen, invoice PDF terbit, dan stok fisik belum dipotong.',
        href: '/approvals',
        cta: 'Buka Antrean Persetujuan',
    },
    {
        title: '4. Lunasi dan penuhi pesanan tunggu stok',
        body: 'Gunakan tombol Simulasikan Pembayaran Lunas (DEMO) pada detail pesanan untuk memotong stok dan menerbitkan surat jalan. Lalu catat Barang Masuk untuk memproses antrean tunggu stok otomatis.',
        href: '/inventory',
        cta: 'Buka Stok & Barang Masuk',
    },
];

export function JudgeGuideDialog({ open, onOpenChange }: Props) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>Panduan Pengujian Demo (Juri)</DialogTitle>
                    <DialogDescription>
                        Ikuti 4 langkah singkat ini untuk menguji alur lengkap
                        persetujuan manajer dari chat pesanan hingga pemotongan
                        stok dan antrean tunggu stok.
                    </DialogDescription>
                </DialogHeader>

                <ol className="space-y-3">
                    {STEPS.map((step) => (
                        <li
                            key={step.title}
                            className="rounded-lg border border-border bg-muted/30 p-3"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-medium text-foreground">
                                    {step.title}
                                </h3>
                                <Button
                                    asChild
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onOpenChange(false)}
                                >
                                    <Link href={step.href}>{step.cta}</Link>
                                </Button>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                {step.body}
                            </p>
                        </li>
                    ))}
                </ol>
            </DialogContent>
        </Dialog>
    );
}
