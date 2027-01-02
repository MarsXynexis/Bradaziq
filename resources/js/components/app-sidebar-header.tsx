import { Link, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Bell,
    CheckSquare,
    ChevronDown,
    FileText,
    Inbox,
    Plus,
    Upload,
} from 'lucide-react';
import { useState } from 'react';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { InputPoModal } from '@/components/erp/input-po-modal';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem as BreadcrumbItemType, NavCounts } from '@/types';

export function AppSidebarHeader({
    breadcrumbs = [],
}: {
    breadcrumbs?: BreadcrumbItemType[];
}) {
    const { navCounts } = usePage<{ navCounts?: NavCounts | null }>().props;
    const [poMenuOpen, setPoMenuOpen] = useState(false);
    const [poModalOpen, setPoModalOpen] = useState(false);
    const [poModalMode, setPoModalMode] = useState<'upload' | 'paste'>(
        'upload',
    );
    const pendingApproval = navCounts?.pendingApproval ?? 0;
    const ordersActionNeeded = navCounts?.ordersActionNeeded ?? 0;
    const lowStock = navCounts?.lowStock ?? 0;
    const totalNotifications = pendingApproval + ordersActionNeeded + lowStock;

    const notificationItems = [
        {
            key: 'approvals',
            title: 'Antrean Persetujuan',
            description:
                pendingApproval > 0
                    ? `${pendingApproval} pesanan menunggu keputusan`
                    : 'Tidak ada antrean persetujuan',
            count: pendingApproval,
            href: '/approvals',
            icon: CheckSquare,
            iconClass:
                'border-[#FDE68A] bg-[#FFFBEB] text-[#D97706] dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
            badgeClass:
                'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200',
        },
        {
            key: 'orders',
            title: 'Pesanan Perlu Tindakan',
            description:
                ordersActionNeeded > 0
                    ? 'Tinjauan, perlu dikirim, tunggu stok, atau gagal'
                    : 'Tidak ada pesanan perlu tindakan',
            count: ordersActionNeeded,
            href: '/orders',
            icon: Inbox,
            iconClass:
                'border-[#C7D2FE] bg-[#EEF2FF] text-[#312E81] dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200',
            badgeClass:
                'border-[#C7D2FE] bg-[#EEF2FF] text-[#312E81] dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200',
        },
        {
            key: 'inventory',
            title: 'Stok Kritis & Menipis',
            description:
                lowStock > 0
                    ? `${lowStock} produk di bawah batas minimum`
                    : 'Seluruh stok produk aman',
            count: lowStock,
            href: '/inventory',
            icon: AlertTriangle,
            iconClass:
                'border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48] dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
            badgeClass:
                'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200',
        },
    ];

    const openPoModal = (mode: 'upload' | 'paste') => {
        setPoMenuOpen(false);
        setPoModalMode(mode);
        requestAnimationFrame(() => setPoModalOpen(true));
    };

    return (
        <>
            <header className="sticky top-0 z-20 flex h-[56px] shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-4 md:px-6">
                <div className="flex min-w-0 items-center gap-2">
                    <SidebarTrigger
                        className="-ml-1 size-11 md:hidden"
                        aria-label="Buka atau tutup menu navigasi"
                    />
                    <Breadcrumbs breadcrumbs={breadcrumbs} />
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                    <DropdownMenu
                        open={poMenuOpen}
                        onOpenChange={setPoMenuOpen}
                    >
                        <DropdownMenuTrigger asChild>
                            <Button
                                type="button"
                                size="sm"
                                className="h-11 gap-1.5 rounded-[6px] bg-[#312e81] px-3 text-xs font-medium text-white hover:bg-[#1e1b4b] md:h-8 dark:bg-primary dark:text-primary-foreground"
                            >
                                <Plus className="size-3.5" aria-hidden="true" />
                                Input Pesanan
                                <ChevronDown
                                    className="size-3.5 opacity-80"
                                    aria-hidden="true"
                                />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuItem
                                onSelect={() => openPoModal('upload')}
                            >
                                <Upload
                                    className="mr-2 size-4 text-muted-foreground"
                                    aria-hidden="true"
                                />
                                Unggah Nota (PDF/Foto)
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onSelect={() => openPoModal('paste')}
                            >
                                <FileText
                                    className="mr-2 size-4 text-muted-foreground"
                                    aria-hidden="true"
                                />
                                Tempel Teks Pesanan
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                aria-label={`Notifikasi (${totalNotifications})`}
                                className="relative size-11 rounded-[6px] border-border bg-card md:size-8"
                            >
                                <Bell className="size-4" aria-hidden="true" />
                                {totalNotifications > 0 && (
                                    <span
                                        aria-hidden="true"
                                        className="absolute -top-1 -right-1 size-2.5 rounded-full bg-[#F59E0B] ring-2 ring-background"
                                    />
                                )}
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            align="end"
                            className="w-80 rounded-[12px] p-0"
                        >
                            <DropdownMenuLabel className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                                <span className="text-sm font-semibold text-foreground">
                                    Notifikasi
                                </span>
                                <span
                                    className={cn(
                                        'tabular-data rounded-full border px-2 py-0.5 text-xs font-medium',
                                        totalNotifications > 0
                                            ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200'
                                            : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200',
                                    )}
                                >
                                    {totalNotifications > 0
                                        ? `${totalNotifications} aktif`
                                        : 'Semua aman'}
                                </span>
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator className="my-0" />
                            <div className="divide-y divide-border">
                                {notificationItems.map((item) => (
                                    <DropdownMenuItem
                                        key={item.key}
                                        asChild
                                        className="cursor-pointer rounded-none px-3.5 py-3 focus:bg-muted/60"
                                    >
                                        <Link
                                            href={item.href}
                                            className="flex w-full items-start gap-3"
                                        >
                                            <span
                                                className={cn(
                                                    'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[8px] border',
                                                    item.iconClass,
                                                )}
                                            >
                                                <item.icon
                                                    className="size-4"
                                                    aria-hidden="true"
                                                />
                                            </span>
                                            <span className="min-w-0 flex-1 space-y-0.5">
                                                <span className="flex items-center justify-between gap-2">
                                                    <span className="truncate text-xs font-semibold text-foreground">
                                                        {item.title}
                                                    </span>
                                                    <span
                                                        className={cn(
                                                            'tabular-data shrink-0 rounded-full border px-1.5 py-0 text-xs font-semibold',
                                                            item.count > 0
                                                                ? item.badgeClass
                                                                : 'border-border bg-muted/50 text-muted-foreground',
                                                        )}
                                                    >
                                                        {item.count}
                                                    </span>
                                                </span>
                                                <span className="block text-xs leading-snug text-muted-foreground">
                                                    {item.description}
                                                </span>
                                            </span>
                                        </Link>
                                    </DropdownMenuItem>
                                ))}
                            </div>
                            <DropdownMenuSeparator className="my-0" />
                            <DropdownMenuItem
                                asChild
                                className="justify-center rounded-none rounded-b-[12px] py-2.5 text-xs font-medium text-primary focus:bg-muted/60 focus:text-primary"
                            >
                                <Link href="/dashboard">
                                    Buka Dasbor Operasional
                                </Link>
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </header>

            <InputPoModal
                open={poModalOpen}
                onOpenChange={setPoModalOpen}
                initialMode={poModalMode}
            />
        </>
    );
}
