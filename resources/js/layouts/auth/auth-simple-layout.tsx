import { Link } from '@inertiajs/react';
import { Card } from '@/components/ui/card';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

export default function AuthSimpleLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    return (
        <div className="flex min-h-svh flex-col items-center justify-center bg-background p-6 md:p-10">
            <div className="w-full max-w-[460px]">
                <Link
                    href={home()}
                    className="mb-5 inline-flex items-center gap-2.5"
                >
                    <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-[#312E81]">
                        <img
                            src="/images/pasokin-logo.svg"
                            alt="Logo PasokIn"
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
                        <div className="mb-5 space-y-1">
                            <h1 className="text-base font-bold text-foreground">
                                {title}
                            </h1>
                            <p className="text-xs text-muted-foreground">
                                {description}
                            </p>
                        </div>
                        {children}
                    </Card>
                </main>

                <p className="mt-5 text-center text-xs text-muted-foreground">
                    © 2026 Pasokin · Pengelolaan Pesanan & Stok Distributor
                </p>
            </div>
        </div>
    );
}
