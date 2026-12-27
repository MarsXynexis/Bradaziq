import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { formatDateTime } from '@/lib/format';
import type { AuditLogData } from '@/types';
import { PillBadge } from './status-badge';

type Props = {
    entry: AuditLogData | null;
    onOpenChange: (open: boolean) => void;
};

export function AuditDetailDrawer({ entry, onOpenChange }: Props) {
    return (
        <Sheet open={entry !== null} onOpenChange={onOpenChange}>
            <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
                <SheetHeader>
                    <SheetTitle className="font-mono">
                        Detail Catatan #AUD-{entry?.id}
                    </SheetTitle>
                    <SheetDescription>
                        {formatDateTime(entry?.created_at)} |{' '}
                        {entry?.entity_type} #{entry?.entity_id}
                    </SheetDescription>
                </SheetHeader>

                {entry && (
                    <div className="space-y-4 px-4 pb-6 text-sm">
                        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3">
                            <div>
                                <dt className="text-xs text-muted-foreground">
                                    Pelaksana
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    {entry.actor_name}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs text-muted-foreground">
                                    Peran
                                </dt>
                                <dd className="mt-0.5">
                                    <PillBadge tone="indigo">
                                        {entry.actor_role ?? 'SISTEM'}
                                    </PillBadge>
                                </dd>
                            </div>
                            <div className="col-span-2">
                                <dt className="text-xs text-muted-foreground">
                                    Aksi
                                </dt>
                                <dd className="mt-0.5 font-mono text-xs font-medium text-foreground">
                                    {entry.action}
                                </dd>
                            </div>
                            {entry.reason && (
                                <div className="col-span-2">
                                    <dt className="text-xs text-muted-foreground">
                                        Alasan / Catatan
                                    </dt>
                                    <dd className="mt-0.5 text-foreground">
                                        {entry.reason}
                                    </dd>
                                </div>
                            )}
                        </dl>

                        <div className="space-y-1.5">
                            <h3 className="text-xs font-medium text-muted-foreground">
                                Data Sebelumnya
                            </h3>
                            <pre className="max-h-56 overflow-auto rounded-md border border-border bg-muted/50 p-3 font-mono text-xs text-foreground">
                                {JSON.stringify(entry.before ?? {}, null, 2)}
                            </pre>
                        </div>

                        <div className="space-y-1.5">
                            <h3 className="text-xs font-medium text-muted-foreground">
                                Data Sesudahnya
                            </h3>
                            <pre className="max-h-56 overflow-auto rounded-md border border-[#A7F3D0] bg-[#ECFDF5]/60 p-3 font-mono text-xs text-[#064E3B] dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                                {JSON.stringify(entry.after ?? {}, null, 2)}
                            </pre>
                        </div>
                    </div>
                )}
            </SheetContent>
        </Sheet>
    );
}
