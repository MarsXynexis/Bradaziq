import { Link, usePage } from '@inertiajs/react';
import { Bell, Plus } from 'lucide-react';
import { useState } from 'react';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { InputPoModal } from '@/components/erp/input-po-modal';
import { Button } from '@/components/ui/button';
import { SidebarTrigger } from '@/components/ui/sidebar';
import type {
    BreadcrumbItem as BreadcrumbItemType,
    NavCounts,
} from '@/types';

export function AppSidebarHeader({
    breadcrumbs = [],
}: {
    breadcrumbs?: BreadcrumbItemType[];
}) {
    const { navCounts } = usePage<{ navCounts?: NavCounts | null }>().props;
    const [poModalOpen, setPoModalOpen] = useState(false);
    const activeAgents = navCounts?.activeAgents ?? 0;
    const pendingApproval = navCounts?.pendingApproval ?? 0;

    return (
        <>
            <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 md:px-6">
                <div className="flex min-w-0 items-center gap-2">
                    <SidebarTrigger
                        className="-ml-1"
                        aria-label="Buka atau tutup menu navigasi"
                    />
                    <Breadcrumbs breadcrumbs={breadcrumbs} />
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    <span className="hidden items-center gap-1.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-medium text-[#064E3B] sm:inline-flex dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                        <span
                            className="size-1.5 rounded-full bg-[#059669]"
                            aria-hidden="true"
                        />
                        Live
                    </span>

                    {activeAgents > 0 && (
                        <span className="hidden items-center rounded-md border border-[#C7D2FE] bg-[#EEF2FF] px-2.5 py-1 font-mono text-xs font-medium text-[#1E1B4B] md:inline-flex dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200">
                            {activeAgents} Agen Aktif
                        </span>
                    )}

                    <Button
                        type="button"
                        size="sm"
                        className="min-h-[38px]"
                        onClick={() => setPoModalOpen(true)}
                    >
                        <Plus className="size-4" aria-hidden="true" />
                        Input PO
                    </Button>

                    <Button
                        asChild
                        variant="outline"
                        size="icon"
                        className="relative size-[38px]"
                    >
                        <Link
                            href="/approvals"
                            aria-label={`Antrean persetujuan (${pendingApproval})`}
                        >
                            <Bell className="size-4" aria-hidden="true" />
                            {pendingApproval > 0 && (
                                <span className="tabular-data absolute -top-1 -right-1 flex min-w-[18px] items-center justify-center rounded-full bg-[#D97706] px-1 text-[10px] font-semibold text-white">
                                    {pendingApproval}
                                </span>
                            )}
                        </Link>
                    </Button>
                </div>
            </header>

            <InputPoModal open={poModalOpen} onOpenChange={setPoModalOpen} />
        </>
    );
}
