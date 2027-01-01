import { Link, router, usePage } from '@inertiajs/react';
import {
    Box,
    CheckSquare,
    ClipboardList,
    Inbox,
    LayoutGrid,
    LogOut,
    MessageSquare,
    PanelLeftClose,
    Settings,
    ShieldCheck,
    Store,
    Tag,
} from 'lucide-react';
import { useState } from 'react';
import AppLogo from '@/components/app-logo';
import { JudgeGuideDialog } from '@/components/erp/judge-guide-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
    useSidebar,
} from '@/components/ui/sidebar';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { UserInfo } from '@/components/user-info';
import { UserMenuContent } from '@/components/user-menu-content';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { useInitials } from '@/hooks/use-initials';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { logout } from '@/routes';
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
    const { state, isMobile, toggleSidebar } = useSidebar();
    const getInitials = useInitials();
    const isMobileHook = useIsMobile();
    const [guideOpen, setGuideOpen] = useState(false);

    const isCollapsedDesktop = state === 'collapsed' && !isMobile;
    const isManager = auth.user?.role === 'MANAGER';

    const simulatorItem: SidebarNavItem = {
        title: 'WA Chat Simulator',
        href: '/simulator',
        icon: MessageSquare,
    };

    const operationalItems: SidebarNavItem[] = [
        { title: 'Dasbor', href: '/dashboard', icon: LayoutGrid },
        {
            title: 'Pesanan Masuk',
            href: '/orders',
            icon: Inbox,
            badge: navCounts?.ordersActionNeeded || undefined,
            badgeTone: 'amber',
        },
        {
            title: 'Antrean Persetujuan',
            href: '/approvals',
            icon: CheckSquare,
            badge: navCounts?.pendingApproval || undefined,
            badgeTone: 'amber',
        },
        ...(!demoMode ? [simulatorItem] : []),
    ];

    const inventoryItems: SidebarNavItem[] = [
        {
            title: 'Stok & Barang Masuk',
            href: '/inventory',
            icon: Box,
            badge: navCounts?.lowStock || undefined,
            badgeTone: 'rose',
        },
        { title: 'Master Produk', href: '/products', icon: Tag },
        { title: 'Mitra Pembeli', href: '/buyers', icon: Store },
    ];

    const controlItems: SidebarNavItem[] = isManager
        ? [
              {
                  title: 'Catatan Aktivitas',
                  href: '/audit-logs',
                  icon: ShieldCheck,
              },
              {
                  title: 'Pengaturan Demo',
                  href: '/demo-settings',
                  icon: Settings,
              },
          ]
        : [
              {
                  title: 'Antrean Tunggu Stok',
                  href: '/inventory?tab=backorders',
                  icon: ClipboardList,
                  badge: navCounts?.waitingBackorders || undefined,
                  badgeTone: 'amber',
              },
          ];

    const allNavItems = [
        ...operationalItems,
        ...inventoryItems,
        ...controlItems,
        ...(demoMode ? [simulatorItem] : []),
    ];

    const renderGroup = (label: string, items: SidebarNavItem[]) => (
        <SidebarGroup className="px-3 py-0">
            <SidebarGroupLabel className="h-auto px-2.5 pt-0.5 pb-1.5 text-xs font-semibold tracking-[0.6px] text-[#C7D2FE] uppercase">
                {label}
            </SidebarGroupLabel>
            <SidebarMenu className="gap-[3px]">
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
                                className="h-auto min-h-[34px] rounded-[8px] px-2.5 py-2 text-sm font-medium whitespace-nowrap text-[#E0E7FF] transition-colors duration-200 hover:bg-white/10 hover:text-white data-[active=true]:bg-white data-[active=true]:font-semibold data-[active=true]:text-[#312E81]"
                            >
                                <Link
                                    href={item.href}
                                    prefetch
                                    tabIndex={
                                        isCollapsedDesktop ? -1 : undefined
                                    }
                                >
                                    <item.icon
                                        className="size-4"
                                        aria-hidden="true"
                                    />
                                    <span>{item.title}</span>
                                </Link>
                            </SidebarMenuButton>
                            {item.badge !== undefined && item.badge > 0 && (
                                <SidebarMenuBadge
                                    className={cn(
                                        'tabular-data top-1/2 right-2 flex h-5 min-w-5 -translate-y-1/2 items-center justify-center rounded-full border p-0 font-mono text-xs leading-none font-semibold transition-colors duration-200 peer-data-[size=default]/menu-button:top-1/2 peer-data-[size=lg]/menu-button:top-1/2 peer-data-[size=sm]/menu-button:top-1/2',
                                        active
                                            ? 'border-[#312E81]/30 bg-[#EEF2FF] text-[#312E81] peer-hover/menu-button:text-[#312E81] peer-data-[active=true]/menu-button:text-[#312E81]'
                                            : 'border-[#FDE68A]/60 bg-[#FDE68A]/10 text-[#FDE68A] peer-hover/menu-button:text-[#FDE68A]',
                                    )}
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

    const expandedContent = (
        <div
            aria-hidden={isCollapsedDesktop || undefined}
            className={cn(
                'relative z-10 flex h-full w-[240px] flex-col transition-[opacity,transform] ease-in-out',
                isMobile
                    ? 'w-full'
                    : isCollapsedDesktop
                      ? 'pointer-events-none -translate-x-3 opacity-0 duration-200'
                      : 'translate-x-0 opacity-100 delay-150 duration-300',
            )}
        >
            <SidebarHeader className="h-[56px] shrink-0 justify-center border-b border-white/15 px-3 py-0 transition-colors duration-300">
                <div className="flex items-center justify-between gap-2 px-1">
                    <Link
                        href="/dashboard"
                        prefetch
                        tabIndex={isCollapsedDesktop ? -1 : undefined}
                        className="flex min-w-0 flex-1 items-center gap-2 rounded-[6px] py-1 focus-visible:ring-2 focus-visible:ring-white/40"
                    >
                        <AppLogo />
                    </Link>
                    <button
                        type="button"
                        onClick={toggleSidebar}
                        tabIndex={isCollapsedDesktop ? -1 : undefined}
                        aria-label="Tutup menu navigasi"
                        aria-expanded={!isCollapsedDesktop}
                        className="hidden size-7 shrink-0 items-center justify-center rounded-[6px] text-[#C7D2FE] transition-colors duration-200 hover:bg-white/10 hover:text-white md:flex"
                    >
                        <PanelLeftClose className="size-4" aria-hidden="true" />
                    </button>
                </div>
            </SidebarHeader>

            <SidebarContent className="min-h-0 flex-1 gap-[18px] overflow-y-auto pt-4 pb-3">
                {renderGroup('OPERASIONAL', operationalItems)}
                {renderGroup('INVENTARIS', inventoryItems)}
                {renderGroup('KONTROL', controlItems)}
            </SidebarContent>

            <SidebarFooter className="shrink-0 gap-3 p-0">
                {demoMode && (
                    <div className="px-3">
                        <Card className="gap-2 rounded-[12px] border-[#C7D2FE]/28 bg-[#1E1B4B] p-3 text-[#E0E7FF] shadow-none">
                            <CardTitle className="text-xs font-semibold text-[#E0E7FF]">
                                Mode Demo Aktif
                            </CardTitle>
                            <div className="flex flex-col gap-1.5">
                                <Link
                                    href="/simulator"
                                    prefetch
                                    tabIndex={
                                        isCollapsedDesktop ? -1 : undefined
                                    }
                                    className={cn(
                                        'flex h-[32px] w-full items-center justify-center gap-1.5 rounded-[8px] px-2.5 text-xs font-medium transition-colors duration-200',
                                        isCurrentOrParentUrl('/simulator')
                                            ? 'bg-white font-semibold text-[#312E81]'
                                            : 'border border-[#C7D2FE]/30 bg-white/10 text-[#E0E7FF] hover:bg-white/15 hover:text-white',
                                    )}
                                >
                                    <MessageSquare
                                        className="size-3.5 shrink-0"
                                        aria-hidden="true"
                                    />
                                    <span>WA Chat Simulator</span>
                                </Link>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    tabIndex={
                                        isCollapsedDesktop ? -1 : undefined
                                    }
                                    onClick={() => setGuideOpen(true)}
                                    className="h-[30px] w-full rounded-[8px] border-[#C7D2FE]/45 bg-[#312E81] text-xs font-semibold text-white hover:bg-[#3730A3] hover:text-white"
                                >
                                    Panduan Juri
                                </Button>
                            </div>
                        </Card>
                    </div>
                )}
                {auth.user && (
                    <div className="flex items-center justify-between gap-1 border-t border-[#6366F1]/70 px-3 py-2.5">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button
                                    type="button"
                                    tabIndex={
                                        isCollapsedDesktop ? -1 : undefined
                                    }
                                    data-test={
                                        !isCollapsedDesktop
                                            ? 'sidebar-menu-button'
                                            : undefined
                                    }
                                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[8px] p-1 text-left text-white transition-colors duration-200 hover:bg-white/10"
                                >
                                    <UserInfo user={auth.user} />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                                className="min-w-56 rounded-lg"
                                align="start"
                                side="top"
                            >
                                <UserMenuContent user={auth.user} />
                            </DropdownMenuContent>
                        </DropdownMenu>

                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Link
                                    href={logout()}
                                    as="button"
                                    tabIndex={
                                        isCollapsedDesktop ? -1 : undefined
                                    }
                                    aria-label="Keluar"
                                    data-test={
                                        !isCollapsedDesktop
                                            ? 'logout-button'
                                            : undefined
                                    }
                                    onClick={() => router.flushAll()}
                                    className="flex size-8 shrink-0 items-center justify-center rounded-[6px] text-[#C7D2FE] transition-colors duration-200 hover:bg-white/10 hover:text-white"
                                >
                                    <LogOut
                                        className="size-4"
                                        aria-hidden="true"
                                    />
                                </Link>
                            </TooltipTrigger>
                            <TooltipContent side="top">Keluar</TooltipContent>
                        </Tooltip>
                    </div>
                )}
            </SidebarFooter>
        </div>
    );

    return (
        <>
            <Sidebar
                collapsible="icon"
                className={cn(
                    isMobile
                        ? 'border-r border-[#1e293b]/40'
                        : 'border-r-0 bg-transparent [&_[data-sidebar=sidebar]]:overflow-hidden [&_[data-sidebar=sidebar]]:rounded-none [&_[data-sidebar=sidebar]]:bg-background',
                )}
            >
                {isMobile ? (
                    expandedContent
                ) : (
                    <div className="relative h-full w-full overflow-hidden">
                        {/* Single continuous indigo SVG that morphs smoothly between full rounded sidebar and center S-curve wave */}
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 240 720"
                            preserveAspectRatio="none"
                            className={cn(
                                'pointer-events-none absolute inset-y-0 left-0 z-0 h-full w-[240px] transition-[filter] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] select-none',
                                isCollapsedDesktop
                                    ? '[filter:drop-shadow(0_2px_4px_rgba(0,0,0,0.15))]'
                                    : '[filter:none]',
                            )}
                        >
                            <path
                                data-collapsed={
                                    isCollapsedDesktop ? 'true' : 'false'
                                }
                                className="sidebar-morph-path fill-[#312E81] dark:fill-sidebar"
                                d={
                                    isCollapsedDesktop
                                        ? 'M 0 70 L 0 70 C 0 129.611 52.5 119.944 52.5 189.222 L 52.5 360 L 52.5 530.778 C 52.5 600.056 0 590.389 0 650 L 0 650 Z'
                                        : 'M 0 0 L 220 0 C 231.046 0 240 8.954 240 20 L 240 360 L 240 700 C 240 711.046 231.046 720 220 720 L 0 720 Z'
                                }
                            />
                        </svg>

                        {/* Expanded navigation content */}
                        {expandedContent}

                        {/* Collapsed icon rail */}
                        <div
                            aria-hidden={!isCollapsedDesktop || undefined}
                            className={cn(
                                'absolute inset-0 z-10 flex h-full w-[60px] flex-col items-center transition-[opacity,transform] ease-in-out',
                                isCollapsedDesktop
                                    ? 'translate-x-0 opacity-100 delay-200 duration-[250ms]'
                                    : 'pointer-events-none -translate-x-2 opacity-0 duration-[120ms]',
                            )}
                        >
                            <div className="flex h-[56px] w-full shrink-0 items-center justify-center border-b border-border px-3 transition-colors duration-300">
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <button
                                            type="button"
                                            tabIndex={
                                                isCollapsedDesktop
                                                    ? undefined
                                                    : -1
                                            }
                                            onClick={toggleSidebar}
                                            aria-label="Buka menu navigasi"
                                            aria-expanded={!isCollapsedDesktop}
                                            className="flex size-8 items-center justify-center rounded-[8px] bg-[#312E81] transition-[background-color,opacity,transform] duration-300 ease-in-out hover:opacity-90"
                                        >
                                            <img
                                                src="/images/pasokin-logo.svg"
                                                alt="Logo PasokIN"
                                                width={25}
                                                height={18}
                                                className="h-[18px] w-[25px] shrink-0 brightness-0 invert"
                                            />
                                        </button>
                                    </TooltipTrigger>
                                    <TooltipContent side="right">
                                        Perluas Sidebar
                                    </TooltipContent>
                                </Tooltip>
                            </div>

                            <div className="relative flex w-full flex-1 items-center justify-center overflow-hidden">
                                <nav
                                    aria-label="Navigasi utama"
                                    className="relative z-10 flex flex-col items-center gap-2 pr-[7px]"
                                >
                                    {allNavItems.map((item) => {
                                        const active = isCurrentOrParentUrl(
                                            item.href.split('?')[0],
                                        );
                                        const showLowStockDot =
                                            item.href === '/inventory' &&
                                            (item.badge ?? 0) > 0;

                                        return (
                                            <Tooltip key={item.title}>
                                                <TooltipTrigger asChild>
                                                    <Link
                                                        href={item.href}
                                                        prefetch
                                                        tabIndex={
                                                            isCollapsedDesktop
                                                                ? undefined
                                                                : -1
                                                        }
                                                        aria-label={item.title}
                                                        className={cn(
                                                            'relative flex size-8 items-center justify-center rounded-[6px] transition-[background-color,color,box-shadow] duration-200',
                                                            active
                                                                ? 'bg-white text-[#312E81] shadow-sm'
                                                                : 'text-[#E0E7FF] hover:bg-white/15 hover:text-white',
                                                        )}
                                                    >
                                                        <item.icon
                                                            className="size-4"
                                                            aria-hidden="true"
                                                        />
                                                        {showLowStockDot && (
                                                            <span
                                                                aria-hidden="true"
                                                                className="absolute top-1 right-1 size-[5px] rounded-full bg-[#FB7185]"
                                                            />
                                                        )}
                                                    </Link>
                                                </TooltipTrigger>
                                                <TooltipContent side="right">
                                                    {item.title}
                                                    {item.badge !== undefined &&
                                                    item.badge > 0
                                                        ? ` (${item.badge})`
                                                        : ''}
                                                </TooltipContent>
                                            </Tooltip>
                                        );
                                    })}
                                </nav>
                            </div>

                            <div className="flex w-full shrink-0 items-center justify-center px-3 py-3">
                                {auth.user && (
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <button
                                                type="button"
                                                tabIndex={
                                                    isCollapsedDesktop
                                                        ? undefined
                                                        : -1
                                                }
                                                aria-label="Menu pengguna"
                                                data-test={
                                                    isCollapsedDesktop
                                                        ? 'sidebar-menu-button'
                                                        : undefined
                                                }
                                                className="rounded-full transition-transform duration-200 hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring"
                                            >
                                                <Avatar className="size-[34px] overflow-hidden rounded-full">
                                                    <AvatarImage
                                                        src={auth.user.avatar}
                                                        alt={auth.user.name}
                                                    />
                                                    <AvatarFallback className="rounded-full bg-[#E0E7FF] text-xs font-semibold text-[#312E81] transition-colors duration-300">
                                                        {getInitials(
                                                            auth.user.name,
                                                        )}
                                                    </AvatarFallback>
                                                </Avatar>
                                            </button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent
                                            className="min-w-56 rounded-lg"
                                            align="end"
                                            side={
                                                isMobileHook
                                                    ? 'bottom'
                                                    : 'right'
                                            }
                                        >
                                            <UserMenuContent user={auth.user} />
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </Sidebar>

            <JudgeGuideDialog open={guideOpen} onOpenChange={setGuideOpen} />
        </>
    );
}
