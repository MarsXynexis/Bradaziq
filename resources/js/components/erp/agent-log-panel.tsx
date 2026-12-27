import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Clock,
    Cpu,
    PauseCircle,
    RefreshCw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatTimeOnly } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AgentStepData } from '@/types';
import { ToolTierBadge } from './status-badge';

type AgentLogPanelProps = {
    title?: string;
    initialSteps: AgentStepData[];
    channelName?: string;
    reloadOnly?: string[];
    showOrderCode?: boolean;
    compact?: boolean;
};

type EchoStepPayload = {
    id: number;
    sales_order_id: number;
    step_no: number;
    kind: AgentStepData['kind'];
    tool_name: string | null;
    tool_tier: AgentStepData['tool_tier'];
    input_summary: string | null;
    output_summary: string | null;
    input_json: Record<string, unknown> | null;
    output_json: Record<string, unknown> | null;
    status: AgentStepData['status'];
    duration_ms: number | null;
    actor_user_id?: number | null;
    created_at: string | null;
};

function stepIcon(step: AgentStepData) {
    if (step.kind === 'HUMAN_GATE') {
        if (step.status === 'SUCCESS') {
            return (
                <CheckCircle2
                    className="size-4 shrink-0 text-[#059669]"
                    aria-hidden="true"
                />
            );
        }
        return (
            <PauseCircle
                className="size-4 shrink-0 text-[#D97706]"
                aria-hidden="true"
            />
        );
    }

    if (step.kind === 'ERROR' || step.status === 'FAILED') {
        return (
            <AlertTriangle
                className="size-4 shrink-0 text-[#E11D48]"
                aria-hidden="true"
            />
        );
    }

    if (step.status === 'SUCCESS') {
        return (
            <CheckCircle2
                className="size-4 shrink-0 text-[#059669]"
                aria-hidden="true"
            />
        );
    }

    if (step.status === 'WAITING') {
        return (
            <Clock
                className="size-4 shrink-0 text-[#D97706]"
                aria-hidden="true"
            />
        );
    }

    return (
        <Cpu
            className="size-4 shrink-0 text-[#312E81] dark:text-indigo-300"
            aria-hidden="true"
        />
    );
}

export function AgentLogPanel({
    title = 'Catatan Kerja Asisten AI',
    initialSteps,
    channelName,
    reloadOnly,
    showOrderCode = false,
    compact = false,
}: AgentLogPanelProps) {
    const [steps, setSteps] = useState<AgentStepData[]>(initialSteps);
    const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        setSteps(initialSteps);
    }, [initialSteps]);

    useEffect(() => {
        if (!channelName || typeof window === 'undefined') {
            return;
        }

        let active = true;
        let cleanup: (() => void) | undefined;

        void import('@laravel/echo-react')
            .then(({ echo, echoIsConfigured }) => {
                if (!active || !echoIsConfigured()) {
                    return;
                }
                const instance = echo();
                const channel = instance.private(channelName);
                const listener = (payload: EchoStepPayload) => {
                    setSteps((current) => {
                        const normalized: AgentStepData = {
                            id: payload.id,
                            sales_order_id: payload.sales_order_id,
                            step_no: payload.step_no,
                            kind: payload.kind,
                            tool_name: payload.tool_name,
                            tool_tier: payload.tool_tier,
                            input_summary: payload.input_summary,
                            output_summary: payload.output_summary,
                            input_json: payload.input_json,
                            output_json: payload.output_json,
                            status: payload.status,
                            duration_ms: payload.duration_ms,
                            actor_name: null,
                            created_at: payload.created_at,
                        };
                        const existsIndex = current.findIndex(
                            (item) => item.id === normalized.id,
                        );
                        if (existsIndex >= 0) {
                            const updated = [...current];
                            updated[existsIndex] = {
                                ...updated[existsIndex],
                                ...normalized,
                            };
                            return updated;
                        }
                        return showOrderCode
                            ? [normalized, ...current].slice(0, 25)
                            : [...current, normalized];
                    });
                };

                channel.listen('.agent.step.logged', listener);
                cleanup = () => {
                    channel.stopListening('.agent.step.logged');
                    instance.leave(channelName);
                };
            })
            .catch(() => {
                // Skip realtime subscription when Reverb is unreachable in demo/offline runs.
            });

        return () => {
            active = false;
            cleanup?.();
        };
    }, [channelName, showOrderCode]);

    const toggleExpand = (id: number) => {
        setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    const handleRefresh = () => {
        setRefreshing(true);
        router.reload({
            ...(reloadOnly ? { only: reloadOnly } : {}),
            onFinish: () => setRefreshing(false),
        });
    };

    return (
        <section
            aria-label={title}
            className="flex flex-col rounded-lg border border-border bg-card"
        >
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                <div className="min-w-0">
                    <h2 className="truncate text-[15px] font-medium text-foreground">
                        {title}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        {steps.length} langkah tercatat
                    </p>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRefresh}
                    disabled={refreshing}
                    aria-label="Muat ulang log agen"
                >
                    <RefreshCw
                        className={cn(
                            'size-3.5',
                            refreshing && 'animate-spin',
                        )}
                        aria-hidden="true"
                    />
                    <span className="hidden sm:inline">Muat Ulang</span>
                </Button>
            </div>

            {steps.length === 0 ? (
                <div className="px-4 py-8 text-center">
                    <p className="text-sm font-medium text-foreground">
                        Belum ada aktivitas agen
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                        Kirim pesanan lewat WA Chat Simulator atau tombol Input
                        PO untuk melihat langkah eksekusi.
                    </p>
                </div>
            ) : (
                <ol
                    className={cn(
                        'divide-y divide-border overflow-y-auto',
                        compact ? 'max-h-[420px]' : 'max-h-[640px]',
                    )}
                >
                    {steps.map((step) => {
                        const isGate = step.kind === 'HUMAN_GATE';
                        const isExpanded = Boolean(expandedIds[step.id]);
                        const hasJson =
                            Boolean(step.input_json) ||
                            Boolean(step.output_json);

                        return (
                            <li
                                key={step.id}
                                className={cn(
                                    'px-4 py-3 transition-colors',
                                    isGate && step.status === 'WAITING'
                                        ? 'bg-[#FFFBEB]/70 dark:bg-amber-950/25'
                                        : isGate && step.status === 'SUCCESS'
                                          ? 'bg-[#ECFDF5]/60 dark:bg-emerald-950/20'
                                          : 'hover:bg-muted/40',
                                )}
                            >
                                <div className="flex items-start gap-2.5">
                                    <div className="mt-0.5">
                                        {stepIcon(step)}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <ToolTierBadge
                                                    tier={step.tool_tier}
                                                />
                                                <span className="font-mono text-xs font-medium text-foreground">
                                                    {step.tool_name ??
                                                        step.kind}
                                                </span>
                                                {showOrderCode &&
                                                    step.order_code && (
                                                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                                                            {step.order_code}
                                                        </span>
                                                    )}
                                            </div>
                                            <span className="tabular-data text-[11px] text-muted-foreground">
                                                {step.duration_ms !== null
                                                    ? `${step.duration_ms} ms`
                                                    : formatTimeOnly(
                                                          step.created_at,
                                                      )}
                                            </span>
                                        </div>

                                        <p className="mt-1 text-xs leading-relaxed text-foreground/90">
                                            {step.output_summary ??
                                                step.input_summary ??
                                                step.kind}
                                        </p>

                                        {(step.actor_name || hasJson) && (
                                            <div className="mt-1.5 flex items-center justify-between gap-2">
                                                <span className="text-[11px] text-muted-foreground">
                                                    {step.actor_name
                                                        ? `Oleh: ${step.actor_name}`
                                                        : `Langkah #${step.step_no}`}
                                                </span>
                                                {hasJson && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            toggleExpand(
                                                                step.id,
                                                            )
                                                        }
                                                        aria-expanded={
                                                            isExpanded
                                                        }
                                                        className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                                                    >
                                                        {isExpanded ? (
                                                            <>
                                                                <ChevronDown
                                                                    className="size-3"
                                                                    aria-hidden="true"
                                                                />
                                                                Tutup JSON
                                                            </>
                                                        ) : (
                                                            <>
                                                                <ChevronRight
                                                                    className="size-3"
                                                                    aria-hidden="true"
                                                                />
                                                                Lihat JSON
                                                            </>
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        )}

                                        {isExpanded && hasJson && (
                                            <pre className="mt-2 max-h-48 overflow-auto rounded-md border border-border bg-muted/60 p-2 font-mono text-[11px] leading-snug text-foreground">
                                                {JSON.stringify(
                                                    {
                                                        input: step.input_json,
                                                        output: step.output_json,
                                                    },
                                                    null,
                                                    2,
                                                )}
                                            </pre>
                                        )}
                                    </div>
                                </div>
                            </li>
                        );
                    })}
                </ol>
            )}
        </section>
    );
}
