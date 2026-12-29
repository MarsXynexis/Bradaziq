import { Link, usePage } from '@inertiajs/react';
import {
    CheckSquare,
    ClipboardList,
    History,
    Inbox,
    LayoutGrid,
    MessageSquare,
    Package,
    Settings2,
    Users,
    Warehouse,
} from 'lucide-react';
import { useState } from 'react';
import AppLogo from '@/components/app-logo';
import { JudgeGuideDialog } from '@/components/erp/judge-guide-dialog';
import { NavUser } from '@/components/nav-user';
import { Button } from '@/components/ui/button';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuBadge,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { useCurrentUrl } from '@/hooks/use-current-url';
import type { NavCounts, User } from '@/types';

type SidebarNavItem = {
    title: string;
    href: string;
    icon: typeof LayoutGrid;
    badge?: number;
    badgeTone?: 'amber' | 'rose';
};

export function AppSidebar() {
    const { auth, demoMode, navCounts } = usePage<{
        auth: { user: User };
        demoMode?: boolean;
        navCounts?: NavCounts | null;
    }>().props;
    const { isCurrentOrParentUrl } = useCurrentUrl();
    const [guideOpen, setGuideOpen] = useState(false);

    const isManager = auth.user?.role === 'MANAGER';

    const operationalItems: SidebarNavItem[] = [
        { title: 'Dasbor', href: '/dashboard', icon: LayoutGrid },
        { title: 'Incoming Orders', href: '/orders', icon: Inbox },
        {
            title: 'Antrean Persetujuan',
            href: '/approvals',
            icon: CheckSquare,
            badge: navCounts?.pendingApproval || undefined,
            badgeTone: 'amber',
        },
        {
            title: 'WA Chat Simulator',
            href: '/simulator',
            icon: MessageSquare,
        },
    ];

    const inventoryItems: SidebarNavItem[] = [
        {
            title: 'Stok & Barang Masuk',
            href: '/inventory',
            icon: Warehouse,
            badge: navCounts?.lowStock || undefined,
            badgeTone: 'rose',
        },
        { title: 'Master Produk', href: '/products', icon: Package },
        { title: 'Mitra Pembeli', href: '/buyers', icon: Users },
    ];

    const controlItems: SidebarNavItem[] = isManager
        ? [
              { title: 'Audit Log', href: '/audit-logs', icon: History },
              {
                  title: 'Pengaturan Demo',
                  href: '/demo-settings',
                  icon: Settings2,
              },
          ]
        : [
              {
                  title: 'Antrean Backorder',
                  href: '/inventory?tab=backorders',
                  icon: ClipboardList,
                  badge: navCounts?.waitingBackorders || undefined,
                  badgeTone: 'amber',
              },
          ];

    const renderGroup = (label: string, items: SidebarNavItem[]) => (
        <SidebarGroup>
            <SidebarGroupLabel className="text-[11px] font-medium tracking-wider text-[#C7D2FE]/90">
                {label}
            </SidebarGroupLabel>
            <SidebarMenu>
                {items.map((item) => {
                    const active = isCurrentOrParentUrl(
                        item.href.split('?')[0],
                    );

                    return (
                        <SidebarMenuItem key={item.title}>
                            <SidebarMenuButton
                                asChild
                                isActive={active}
                                tooltip={{ children: item.title }}
                                className="min-h-[38px] text-[#E0E7FF] hover:bg-white/10 hover:text-white data-[active=true]:bg-white data-[active=true]:font-semibold data-[active=true]:text-[#312E81]"
                            >
                                <Link href={item.href} prefetch>
                                    <item.icon
                                        className="size-4"
                                        aria-hidden="true"
                                    />
                                    <span>{item.title}</span>
                                </Link>
                            </SidebarMenuButton>
                            {item.badge !== undefined && item.badge > 0 && (
                                <SidebarMenuBadge
                                    className={
                                        item.badgeTone === 'rose'
                                            ? 'bg-[#FFE4E6] text-[#881337]'
                                            : 'bg-[#FEF3C7] text-[#78350F]'
                                    }
                                >
                                    {item.badge}
                                </SidebarMenuBadge>
                            )}
                        </SidebarMenuItem>
                    );
                })}
            </SidebarMenu>
        </SidebarGroup>
    );

    return (
        <>
            <Sidebar
                collapsible="icon"
                className="border-r border-sidebar-border"
            >
                <SidebarHeader className="border-b border-white/10 pb-3">
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <SidebarMenuButton
                                size="lg"
                                asChild
                                className="hover:bg-white/10"
                            >
                                <Link href="/dashboard" prefetch>
                                    <AppLogo />
                                </Link>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarHeader>

                <SidebarContent className="py-2">
                    {renderGroup('OPERASIONAL', operationalItems)}
                    {renderGroup('INVENTARIS', inventoryItems)}
                    {renderGroup('KONTROL', controlItems)}
                </SidebarContent>

                <SidebarFooter className="gap-2 border-t border-white/10 pt-3">
                    {demoMode && (
                        <div className="mx-1 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[#78350F] group-data-[collapsible=icon]:hidden dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-100">
                            <p className="text-xs font-semibold">
                                Mode Demo Aktif
                            </p>
                            <p className="mt-0.5 text-[11px] leading-snug">
                                Data sintetis FMCG untuk pengujian alur penuh.
                            </p>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setGuideOpen(true)}
                                className="mt-2 h-8 w-full border-[#D97706]/40 bg-white text-xs font-medium text-[#78350F] hover:bg-amber-50 dark:border-amber-600/50 dark:bg-amber-900/50 dark:text-amber-100 dark:hover:bg-amber-900/80"
                            >
                                Panduan Juri
                            </Button>
                        </div>
                    )}
                    <div className="text-white [&_button]:text-[#E0E7FF] [&_button:hover]:bg-white/10 [&_button:hover]:text-white">
                        <NavUser />
                    </div>
                </SidebarFooter>
            </Sidebar>

            <JudgeGuideDialog open={guideOpen} onOpenChange={setGuideOpen} />
        </>
    );
}
