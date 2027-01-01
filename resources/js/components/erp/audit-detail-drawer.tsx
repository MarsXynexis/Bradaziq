import { Button } from '@/components/ui/button';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { formatDateTime } from '@/lib/format';
import {
    formatAuditAction,
    formatEntityType,
    formatRole,
    humanizeTechnicalText,
} from '@/lib/labels';
import type { AuditLogData } from '@/types';

type Props = {
    entry: AuditLogData | null;
    onOpenChange: (open: boolean) => void;
};

export function AuditDetailDrawer({ entry, onOpenChange }: Props) {
    return (
        <Sheet open={entry !== null} onOpenChange={onOpenChange}>
            <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-[460px]">
                <SheetHeader className="shrink-0 border-b border-border px-6 py-4 text-left">
                    <SheetTitle className="font-mono text-base font-bold text-[#312E81] dark:text-indigo-200">
                        Detail Catatan #AUD-{entry?.id}
                    </SheetTitle>
                    <SheetDescription className="text-xs text-[#312E81]/80 dark:text-indigo-300/80">
                        {formatDateTime(entry?.created_at)} WIB ·{' '}
                        {formatEntityType(entry?.entity_type)} #
                        {entry?.entity_id}
                    </SheetDescription>
                </SheetHeader>

                {entry && (
                    <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm">
                        <dl className="grid grid-cols-2 gap-4 rounded-[10px] border border-border bg-[#F8FAFC] p-4 dark:bg-muted/30">
                            <div>
                                <dt className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                    Pelaksana
                                </dt>
                                <dd className="mt-1 text-xs font-semibold text-foreground">
                                    {entry.actor_name}
                                    {entry.actor_role
                                        ? ` (${formatRole(entry.actor_role)})`
                                        : ''}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                    Aksi
                                </dt>
                                <dd className="mt-1 truncate text-xs text-foreground">
                                    {formatAuditAction(entry.action)}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                    Entitas
                                </dt>
                                <dd className="mt-1 text-xs text-foreground">
                                    {formatEntityType(entry.entity_type)} #
                                    {entry.entity_id}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                    Status
                                </dt>
                                <dd className="mt-1">
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-semibold text-[#065F46] dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200">
                                        <span
                                            aria-hidden="true"
                                            className="size-1.5 rounded-full bg-[#059669]"
                                        />
                                        Berhasil
                                    </span>
                                </dd>
                            </div>
                            {entry.reason && (
                                <div className="col-span-2 border-t border-border pt-3">
                                    <dt className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                        Alasan / Catatan
                                    </dt>
                                    <dd className="mt-1 text-xs leading-relaxed text-foreground">
                                        {humanizeTechnicalText(entry.reason)}
                                    </dd>
                                </div>
                            )}
                        </dl>

                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-foreground">
                                    Data Sebelumnya
                                </h3>
                                <span className="font-mono text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                    Data Rinci
                                </span>
                            </div>
                            <pre className="max-h-60 overflow-auto rounded-[10px] bg-[#0F172A] p-4 font-mono text-xs leading-relaxed text-slate-100">
                                {JSON.stringify(entry.before ?? {}, null, 2)}
                            </pre>
                        </div>

                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-foreground">
                                    Data Sesudahnya
                                </h3>
                                <span className="font-mono text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                    Data Rinci
                                </span>
                            </div>
                            <pre className="max-h-60 overflow-auto rounded-[10px] bg-[#0F172A] p-4 font-mono text-xs leading-relaxed text-slate-100">
                                {JSON.stringify(entry.after ?? {}, null, 2)}
                            </pre>
                        </div>
                    </div>
                )}

                <div className="flex shrink-0 items-center justify-end border-t border-border bg-card px-6 py-4">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        className="h-9 rounded-[8px] px-5 text-xs font-medium"
                    >
                        Tutup
                    </Button>
                </div>
            </SheetContent>
        </Sheet>
    );
}
