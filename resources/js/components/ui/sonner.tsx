import {
    CircleCheck,
    CircleX,
    Info,
    Loader2,
    TriangleAlert,
} from 'lucide-react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { useAppearance } from '@/hooks/use-appearance';
import { useFlashToast } from '@/hooks/use-flash-toast';

function Toaster({ ...props }: ToasterProps) {
    const { appearance } = useAppearance();

    useFlashToast();

    return (
        <Sonner
            theme={appearance}
            className="toaster group"
            position="bottom-right"
            closeButton
            icons={{
                success: (
                    <span
                        className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] text-[#059669] dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                        aria-hidden="true"
                    >
                        <CircleCheck className="size-[17px]" />
                    </span>
                ),
                warning: (
                    <span
                        className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-[#FCD34D] bg-[#FFFBEB] text-[#D97706] dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-300"
                        aria-hidden="true"
                    >
                        <TriangleAlert className="size-[17px]" />
                    </span>
                ),
                error: (
                    <span
                        className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48] dark:border-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                        aria-hidden="true"
                    >
                        <CircleX className="size-[17px]" />
                    </span>
                ),
                info: (
                    <span
                        className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-[#C7D2FE] bg-[#EEF2FF] text-[#312E81] dark:border-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                        aria-hidden="true"
                    >
                        <Info className="size-[17px]" />
                    </span>
                ),
                loading: (
                    <span
                        className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-[#E2E8F0] bg-[#F1F5F9] text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        aria-hidden="true"
                    >
                        <Loader2 className="size-[17px] animate-spin" />
                    </span>
                ),
            }}
            toastOptions={{
                duration: 4000,
                classNames: {
                    toast: 'pasokin-toast group relative overflow-hidden !rounded-[12px] !border !border-[#E2E8F0] !bg-white !pl-[14px] !pr-[12px] !pt-[14px] !pb-[17px] !gap-3 !items-start !shadow-[0px_2px_6px_-1px_#0f172a0d,0px_8px_24px_-4px_#0f172a1a] dark:!border-border dark:!bg-popover',
                    icon: '!m-0 !size-8 !shrink-0',
                    content: '!gap-0.5 !min-w-0 !flex-1',
                    title: '!text-sm !font-semibold !leading-[18px] !text-[#0F172A] dark:!text-foreground',
                    description:
                        '!text-xs !font-normal !leading-[17px] !text-[#475569] dark:!text-muted-foreground',
                    closeButton:
                        '!static !order-last !ml-auto !self-start !size-5 !shrink-0 !transform-none !rounded-[4px] !border-0 !bg-transparent !text-[#64748B] hover:!bg-[#F1F5F9] hover:!text-[#0F172A] dark:!text-muted-foreground dark:hover:!bg-muted dark:hover:!text-foreground',
                },
            }}
            style={
                {
                    '--normal-bg': 'var(--popover)',
                    '--normal-text': 'var(--popover-foreground)',
                    '--normal-border': 'var(--border)',
                } as React.CSSProperties
            }
            {...props}
        />
    );
}

export { Toaster };
