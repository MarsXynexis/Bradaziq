import { Head, Link, usePage } from '@inertiajs/react';
import {
    CheckSquare,
    FileCheck2,
    MessageSquare,
    ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { User } from '@/types';

export default function Welcome() {
    const { auth } = usePage<{ auth: { user: User | null } }>().props;
    const isAuthenticated = Boolean(auth?.user);

    return (
        <>
            <Head title="PasokIN ERP" />

            <div className="flex min-h-svh flex-col bg-background text-foreground">
                <header className="border-b border-border bg-card">
                    <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:px-6">
                        <div className="flex items-center gap-2.5">
                            <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#312E81] pl-px">
                                <img
                                    src="/images/pasokin-logo.svg"
                                    alt="Logo PasokIN"
                                    width={26}
                                    height={19}
                                    className="h-[19px] w-[26px] shrink-0 brightness-0 invert"
                                />
                            </div>
                            <div className="leading-tight">
                                <span className="block text-base font-bold tracking-[-0.25px] text-foreground uppercase">
                                    PASOKIN
                                </span>
                                <span className="block text-xs font-medium text-muted-foreground">
                                    Pasok Tanpa Ribet
                                </span>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            {isAuthenticated ? (
                                <Button asChild className="min-h-[40px]">
                                    <Link href="/dashboard">Buka Dasbor</Link>
                                </Button>
                            ) : (
                                <Button asChild className="min-h-[40px]">
                                    <Link href="/login">Masuk ke Sistem</Link>
                                </Button>
                            )}
                        </div>
                    </div>
                </header>

                <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-14 md:px-6 md:py-20">
                    <div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
                        <div className="space-y-5">
                            <h1 className="text-5xl font-bold tracking-tight text-foreground">
                                Pemenuhan pesanan grosir B2B dengan agen AI dan
                                persetujuan Manajer
                            </h1>
                            <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
                                PasokIN memproses pesan WhatsApp dan foto/PDF
                                nota pesanan menjadi draf pesanan tervalidasi,
                                mengecek stok dan harga grosir otomatis, lalu
                                menahan pembayaran hingga Manajer menyetujui.
                            </p>
                            <div className="flex flex-wrap items-center gap-3 pt-2">
                                <Button asChild size="lg" className="h-11 px-6">
                                    <Link
                                        href={
                                            isAuthenticated
                                                ? '/simulator'
                                                : '/login'
                                        }
                                    >
                                        {isAuthenticated
                                            ? 'Buka WA Chat Simulator'
                                            : 'Masuk dengan Akun Demo'}
                                    </Link>
                                </Button>
                                <Button
                                    asChild
                                    size="lg"
                                    variant="outline"
                                    className="h-11 px-6"
                                >
                                    <Link
                                        href={
                                            isAuthenticated
                                                ? '/approvals'
                                                : '/login'
                                        }
                                    >
                                        Lihat Antrean Persetujuan
                                    </Link>
                                </Button>
                            </div>
                        </div>

                        <div className="rounded-xl border border-border bg-card p-6">
                            <h2 className="text-sm font-semibold text-foreground">
                                Alur Kendali Manusia & Agen
                            </h2>
                            <ol className="mt-4 divide-y divide-border text-sm">
                                <li className="flex items-start gap-3 py-3 first:pt-0">
                                    <MessageSquare
                                        className="mt-0.5 size-4 shrink-0 text-primary"
                                        aria-hidden="true"
                                    />
                                    <div>
                                        <p className="font-medium text-foreground">
                                            Pesanan WhatsApp & Nota Manual
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            Pesan dari WhatsApp, Simulator,
                                            unggah PDF/foto, atau tempel teks.
                                        </p>
                                    </div>
                                </li>
                                <li className="flex items-start gap-3 py-3">
                                    <FileCheck2
                                        className="mt-0.5 size-4 shrink-0 text-primary"
                                        aria-hidden="true"
                                    />
                                    <div>
                                        <p className="font-medium text-foreground">
                                            Asisten AI Terbatas (Baca & Draf)
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            Membaca pesanan, mencocokkan nama
                                            produk, cek stok, dan harga grosir.
                                        </p>
                                    </div>
                                </li>
                                <li className="flex items-start gap-3 py-3">
                                    <CheckSquare
                                        className="mt-0.5 size-4 shrink-0 text-[#D97706]"
                                        aria-hidden="true"
                                    />
                                    <div>
                                        <p className="font-medium text-foreground">
                                            Konfirmasi Pembeli & Persetujuan
                                            Manajer
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            Opsi tunggu stok sebagian dikunci
                                            harganya sebelum Manajer menyetujui.
                                        </p>
                                    </div>
                                </li>
                                <li className="flex items-start gap-3 py-3 last:pb-0">
                                    <ShieldCheck
                                        className="mt-0.5 size-4 shrink-0 text-[#059669]"
                                        aria-hidden="true"
                                    />
                                    <div>
                                        <p className="font-medium text-foreground">
                                            Bayar Dulu Baru Kirim
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            Tagihan PDF, pembayaran Midtrans,
                                            potong stok otomatis saat lunas, dan
                                            surat jalan.
                                        </p>
                                    </div>
                                </li>
                            </ol>
                        </div>
                    </div>
                </main>

                <footer className="border-t border-border bg-card py-5">
                    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-muted-foreground md:px-6">
                        <span>PasokIN ERP (Tech League 2026)</span>
                        <span>
                            Seluruh data pada lingkungan demo bersifat sintetis.
                        </span>
                    </div>
                </footer>
            </div>
        </>
    );
}
