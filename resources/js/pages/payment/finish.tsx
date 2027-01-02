import { Head, Link } from '@inertiajs/react';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type PaymentState = 'paid' | 'pending' | 'failed' | 'unknown';

type Props = {
    state: PaymentState;
    invoiceNo?: string | null;
    isAuthenticated: boolean;
};

const STATE_CONFIG: Record<
    PaymentState,
    {
        title: string;
        description: string;
        icon: typeof CheckCircle2;
        iconWrap: string;
        badgeText: string;
        badgeClass: string;
    }
> = {
    paid: {
        title: 'Pembayaran Berhasil Diterima',
        description:
            'Kwitansi pembayaran (PDF) telah dikirim ke WhatsApp Anda. Mohon menunggu konfirmasi selanjutnya untuk status pengiriman.',
        icon: CheckCircle2,
        iconWrap:
            'border-[#A7F3D0] bg-[#ECFDF5] text-[#059669] dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400',
        badgeText: 'Lunas',
        badgeClass:
            'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    },
    pending: {
        title: 'Menunggu Penyelesaian Pembayaran',
        description:
            'Transaksi Anda masih menunggu konfirmasi pembayaran dari Midtrans. Kwitansi akan otomatis dikirim ke WhatsApp begitu pembayaran terverifikasi.',
        icon: Clock,
        iconWrap:
            'border-[#FDE68A] bg-[#FFFBEB] text-[#D97706] dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-400',
        badgeText: 'Menunggu Konfirmasi',
        badgeClass:
            'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    },
    failed: {
        title: 'Pembayaran Belum Berhasil',
        description:
            'Transaksi pembayaran dibatalkan atau telah melewati batas waktu. Silakan hubungi tim kami melalui WhatsApp jika memerlukan tautan pembayaran baru.',
        icon: XCircle,
        iconWrap:
            'border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48] dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-400',
        badgeText: 'Belum Berhasil',
        badgeClass:
            'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
    },
    unknown: {
        title: 'Status Pembayaran',
        description:
            'Terima kasih. Rincian status pembayaran dan kwitansi pesanan Anda akan dikirimkan melalui WhatsApp.',
        icon: CheckCircle2,
        iconWrap:
            'border-[#C7D2FE] bg-[#EEF2FF] text-[#312E81] dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
        badgeText: 'Informasi',
        badgeClass:
            'border-[#C7D2FE] bg-[#EEF2FF] text-[#312E81] dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200',
    },
};

export default function PaymentFinish({
    state,
    invoiceNo,
    isAuthenticated,
}: Props) {
    const config = STATE_CONFIG[state] ?? STATE_CONFIG.unknown;
    const StatusIcon = config.icon;

    return (
        <>
            <Head title={config.title} />

            <div className="flex min-h-svh flex-col items-center justify-center bg-background p-6 md:p-10">
                <div className="w-full max-w-[460px]">
                    <Link
                        href="/"
                        className="mb-5 inline-flex items-center gap-2.5"
                    >
                        <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-[#312E81]">
                            <img
                                src="/images/pasokin-logo.svg"
                                alt="Logo PasokIN"
                                width={26}
                                height={19}
                                className="h-[19px] w-[26px] shrink-0 brightness-0 invert"
                            />
                        </div>
                        <div className="leading-tight">
                            <span className="block text-base font-bold tracking-[-0.25px] text-[#312E81] uppercase dark:text-indigo-200">
                                PASOKIN
                            </span>
                            <span className="block text-xs font-medium text-muted-foreground">
                                Pasok Tanpa Ribet
                            </span>
                        </div>
                    </Link>

                    <main>
                        <Card className="gap-0 rounded-[14px] border-border bg-card p-6 shadow-none md:p-7">
                            <div className="flex items-start justify-between gap-3">
                                <span
                                    className={cn(
                                        'flex size-11 shrink-0 items-center justify-center rounded-[10px] border',
                                        config.iconWrap,
                                    )}
                                >
                                    <StatusIcon
                                        className="size-5"
                                        aria-hidden="true"
                                    />
                                </span>
                                <span
                                    className={cn(
                                        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                                        config.badgeClass,
                                    )}
                                >
                                    {config.badgeText}
                                </span>
                            </div>

                            <h1 className="mt-5 text-xl font-bold tracking-tight text-foreground">
                                {config.title}
                            </h1>
                            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                                {config.description}
                            </p>

                            {invoiceNo && (
                                <div className="mt-4 rounded-[8px] border border-border bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">
                                    No. Invoice:{' '}
                                    <span className="font-mono font-semibold text-foreground">
                                        {invoiceNo}
                                    </span>
                                </div>
                            )}

                            <div className="mt-6 flex flex-col gap-3">
                                <Button
                                    asChild
                                    className="min-h-[44px] w-full rounded-[8px] bg-[#312E81] text-sm font-medium text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground"
                                >
                                    <Link
                                        href={
                                            isAuthenticated ? '/dashboard' : '/'
                                        }
                                    >
                                        {isAuthenticated
                                            ? 'Kembali ke Dasbor'
                                            : 'Kembali ke Beranda'}
                                    </Link>
                                </Button>
                                <p className="text-center text-xs text-muted-foreground">
                                    Anda dapat menutup halaman ini dan kembali
                                    ke chat WhatsApp.
                                </p>
                            </div>
                        </Card>
                    </main>

                    <p className="mt-5 text-center text-xs text-muted-foreground">
                        © 2026 PasokIN · Pengelolaan Pesanan & Stok Distributor
                    </p>
                </div>
            </div>
        </>
    );
}
