import { Head, Link, usePage } from '@inertiajs/react';
import {
    CheckSquare,
    FileCheck2,
    MessageSquare,
    Package,
    ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { User } from '@/types';

export default function Welcome() {
    const { auth } = usePage<{ auth: { user: User | null } }>().props;
    const isAuthenticated = Boolean(auth?.user);

    return (
        <>
            <Head title="NusaSupply ERP" />

            <div className="flex min-h-svh flex-col bg-background text-foreground">
                <header className="border-b border-border bg-card">
                    <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:px-6">
                        <div className="flex items-center gap-2.5">
                            <div className="flex size-9 items-center justify-center rounded-lg bg-[#312E81] text-white">
                                <Package
                                    className="size-4"
                                    aria-hidden="true"
                                />
                            </div>
                            <div className="leading-tight">
                                <span className="block text-sm font-bold text-foreground">
                                    NusaSupply
                                </span>
                                <span className="block text-[11px] text-muted-foreground">
                                    Agentic B2B ERP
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
                            <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
                                Pemenuhan pesanan grosir B2B dengan agen AI dan
                                persetujuan Manajer
                            </h1>
                            <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
                                NusaSupply memproses pesan WhatsApp dan dokumen
                                PO (PDF/gambar) menjadi draf Sales Order
                                tervalidasi, mengecek stok dan tier harga volume
                                dari basis data, lalu menahan eksekusi finansial
                                hingga Manajer menyetujui.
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
                                            Ingesti WhatsApp & PO Manual
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            Webhook Meta, WA Chat Simulator,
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
                                            Agen READ / DRAFT Terbatas
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            9 tool tervalidasi untuk ekstraksi,
                                            pencocokan SKU, cek stok, dan harga
                                            grosir.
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
                                            Opsi backorder parsial dikunci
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
                                            Eksekusi Pay-First Deterministik
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            Invoice PDF, Midtrans Snap, potong
                                            stok atomik saat lunas, dan DO
                                            otomatis.
                                        </p>
                                    </div>
                                </li>
                            </ol>
                        </div>
                    </div>
                </main>

                <footer className="border-t border-border bg-card py-5">
                    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-muted-foreground md:px-6">
                        <span>NusaSupply ERP (Tech League 2026)</span>
                        <span>
                            Seluruh data pada lingkungan demo bersifat sintetis.
                        </span>
                    </div>
                </footer>
            </div>
        </>
    );
}
