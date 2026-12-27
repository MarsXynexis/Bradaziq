import { Link } from '@inertiajs/react';
import { Package } from 'lucide-react';
import { PillBadge } from '@/components/erp/status-badge';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

export default function AuthSimpleLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    return (
        <div className="flex min-h-svh flex-col items-center justify-center bg-background p-6 md:p-10">
            <div className="w-full max-w-[440px]">
                <div className="mb-5 flex items-center justify-between gap-3">
                    <Link href={home()} className="flex items-center gap-2.5">
                        <div className="flex size-10 items-center justify-center rounded-lg bg-[#312E81] text-white">
                            <Package className="size-5" aria-hidden="true" />
                        </div>
                        <div className="leading-tight">
                            <span className="block text-base font-bold text-foreground">
                                NusaSupply
                            </span>
                            <span className="block text-xs text-muted-foreground">
                                Agentic B2B ERP
                            </span>
                        </div>
                    </Link>
                    <PillBadge tone="amber" className="font-mono text-[11px]">
                        DEMO MODE
                    </PillBadge>
                </div>

                <main className="rounded-xl border border-border bg-card p-6 md:p-7">
                    <div className="mb-6 space-y-1">
                        <h1 className="text-xl font-bold text-foreground">
                            {title}
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            {description}
                        </p>
                    </div>
                    {children}
                </main>

                <p className="mt-5 text-center text-xs text-muted-foreground">
                    2026 NusaSupply ERP. Sistem Distribusi & Agen Pemenuhan
                    Pesanan B2B.
                </p>
            </div>
        </div>
    );
}
