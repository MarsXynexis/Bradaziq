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
import { formatToolName, humanizeTechnicalText } from '@/lib/labels';
import { cn } from '@/lib/utils';
import type { AgentStepData } from '@/types';
import { PillBadge, ToolTierBadge } from './status-badge';

type AgentLogPanelProps = {
    title?: string;
    initialSteps: AgentStepData[];
    channelName?: string;
    reloadOnly?: string[];
    showOrderCode?: boolean;
    compact?: boolean;
    variant?: 'default' | 'simulator' | 'detail';
    hideHeader?: boolean;
    footer?: React.ReactNode;
    className?: string;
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

function stepDotClass(step: AgentStepData): string {
    if (step.kind === 'ERROR' || step.status === 'FAILED') {
        return 'bg-[#E11D48]';
    }
    if (step.kind === 'HUMAN_GATE' && step.status === 'WAITING') {
        return 'bg-[#D97706]';
    }
    if (step.status === 'WAITING') {
        return 'bg-[#D97706]';
    }
    if (step.status === 'RUNNING') {
        return 'bg-[#312E81]';
    }
    return 'bg-[#64748B]';
}

export function AgentLogPanel({
    title = 'Catatan Pemrosesan',
    initialSteps,
    channelName,
    reloadOnly,
    showOrderCode = false,
    compact = false,
    variant = 'default',
    hideHeader = false,
    footer,
    className,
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

    const totalMs = steps.reduce(
        (sum, step) => sum + (step.duration_ms ?? 0),
        0,
    );

    if (variant === 'simulator') {
        return (
            <section
                aria-label={title}
                className={cn(
                    'flex h-full min-h-0 flex-col bg-card',
                    className,
                )}
            >
                <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3.5">
                    <h2 className="truncate text-sm font-semibold text-foreground">
                        {title}
                    </h2>
                    <span className="tabular-data shrink-0 text-xs text-muted-foreground">
                        {steps.length} langkah
                        {totalMs > 0 ? ` · ${totalMs}ms` : ''}
                    </span>
                </div>

                {steps.length === 0 ? (
                    <div className="min-h-0 flex-1 px-4 py-10 text-center">
                        <p className="text-xs font-medium text-foreground">
                            Belum ada aktivitas agen
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Kirim pesan di simulator untuk memantau proses AI.
                        </p>
                    </div>
                ) : (
                    <ol className="max-h-[420px] min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 py-3 xl:max-h-none">
                        {steps.map((step) => {
                            const isExpanded = Boolean(expandedIds[step.id]);
                            const hasJson =
                                Boolean(step.input_json) ||
                                Boolean(step.output_json);
                            const isWarning =
                                step.status === 'WAITING' ||
                                step.kind === 'HUMAN_GATE';
                            const label = step.tool_name
                                ? formatToolName(step.tool_name)
                                : step.input_summary
                                  ? humanizeTechnicalText(step.input_summary)
                                  : formatToolName(step.kind);

                            return (
                                <li
                                    key={step.id}
                                    className={cn(
                                        'rounded-[8px] px-2.5 py-2 transition-colors',
                                        isExpanded
                                            ? 'bg-muted/50'
                                            : 'hover:bg-muted/30',
                                    )}
                                >
                                    <button
                                        type="button"
                                        onClick={() =>
                                            hasJson && toggleExpand(step.id)
                                        }
                                        className="flex w-full items-start gap-2.5 text-left"
                                    >
                                        <span
                                            aria-hidden="true"
                                            className={cn(
                                                'mt-1.5 size-2 shrink-0 rounded-full',
                                                stepDotClass(step),
                                            )}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex min-w-0 items-center justify-between gap-2">
                                                <span
                                                    className={cn(
                                                        'min-w-0 flex-1 truncate text-xs font-medium',
                                                        isWarning
                                                            ? 'text-[#92400E] dark:text-amber-300'
                                                            : 'text-foreground',
                                                    )}
                                                >
                                                    {label}
                                                </span>
                                                <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                                                    {isWarning && (
                                                        <PillBadge
                                                            tone="amber"
                                                            className="px-1.5 py-0 text-xs"
                                                        >
                                                            Perlu Tinjauan
                                                        </PillBadge>
                                                    )}
                                                    {step.duration_ms !==
                                                        null && (
                                                        <span className="tabular-data text-xs whitespace-nowrap text-muted-foreground">
                                                            {step.duration_ms}ms
                                                        </span>
                                                    )}
                                                    {hasJson &&
                                                        (isExpanded ? (
                                                            <ChevronDown
                                                                className="size-3 text-muted-foreground"
                                                                aria-hidden="true"
                                                            />
                                                        ) : (
                                                            <ChevronRight
                                                                className="size-3 text-muted-foreground"
                                                                aria-hidden="true"
                                                            />
                                                        ))}
                                                </span>
                                            </div>
                                            {step.output_summary && (
                                                <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted-foreground">
                                                    {humanizeTechnicalText(
                                                        step.output_summary,
                                                    )}
                                                </p>
                                            )}
                                        </div>
                                    </button>
                                    {isExpanded && hasJson && (
                                        <pre className="mt-2 max-h-40 overflow-auto rounded-[6px] border border-border bg-[#0F172A] p-2 font-mono text-xs leading-snug text-slate-100">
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
                                </li>
                            );
                        })}
                    </ol>
                )}

                {footer && (
                    <div className="shrink-0 border-t border-border p-3">
                        {footer}
                    </div>
                )}
            </section>
        );
    }

    if (variant === 'detail') {
        return (
            <section
                aria-label={title}
                className={cn(
                    'flex flex-col overflow-hidden rounded-[12px] border border-border bg-card',
                    className,
                )}
            >
                {!hideHeader && (
                    <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-4">
                        <h2 className="truncate text-base font-semibold text-foreground">
                            {title}
                        </h2>
                        <span className="rounded-full border border-border bg-muted/40 px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
                            {steps.length} langkah
                        </span>
                    </div>
                )}

                {steps.length === 0 ? (
                    <div className="px-5 py-8 text-center">
                        <p className="text-sm font-medium text-foreground">
                            Belum ada aktivitas agen
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Langkah pemrosesan akan tampil di sini secara
                            langsung.
                        </p>
                    </div>
                ) : (
                    <ol className="relative max-h-[580px] space-y-4 overflow-y-auto px-5 py-4">
                        <span
                            aria-hidden="true"
                            className="absolute top-6 bottom-6 left-[27px] w-px bg-border"
                        />
                        {steps.map((step) => {
                            const isExpanded = Boolean(expandedIds[step.id]);
                            const hasJson =
                                Boolean(step.input_json) ||
                                Boolean(step.output_json);

                            return (
                                <li
                                    key={step.id}
                                    className="relative flex items-start gap-3"
                                >
                                    <span
                                        aria-hidden="true"
                                        className={cn(
                                            'relative z-10 mt-1 flex size-3.5 shrink-0 items-center justify-center rounded-full border-2 bg-card',
                                            step.kind === 'ERROR' ||
                                                step.status === 'FAILED'
                                                ? 'border-[#E11D48]'
                                                : step.status === 'WAITING'
                                                  ? 'border-[#D97706]'
                                                  : 'border-[#334155]',
                                        )}
                                    />
                                    <div className="min-w-0 flex-1 space-y-1">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <ToolTierBadge
                                                tier={step.tool_tier}
                                            />
                                            <span className="tabular-data text-xs text-muted-foreground">
                                                {formatTimeOnly(
                                                    step.created_at,
                                                )}
                                                {step.duration_ms !== null
                                                    ? ` · ${step.duration_ms}ms`
                                                    : ''}
                                            </span>
                                        </div>
                                        <p className="text-xs leading-relaxed font-medium text-foreground">
                                            {step.output_summary
                                                ? humanizeTechnicalText(
                                                      step.output_summary,
                                                  )
                                                : step.input_summary
                                                  ? humanizeTechnicalText(
                                                        step.input_summary,
                                                    )
                                                  : formatToolName(
                                                        step.tool_name ??
                                                            step.kind,
                                                    )}
                                        </p>
                                        {hasJson && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    toggleExpand(step.id)
                                                }
                                                aria-expanded={isExpanded}
                                                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                            >
                                                {isExpanded ? (
                                                    <>
                                                        <ChevronDown
                                                            className="size-3"
                                                            aria-hidden="true"
                                                        />
                                                        Tutup Detail Data
                                                    </>
                                                ) : (
                                                    <>
                                                        <ChevronRight
                                                            className="size-3"
                                                            aria-hidden="true"
                                                        />
                                                        Lihat Detail Data
                                                    </>
                                                )}
                                            </button>
                                        )}
                                        {isExpanded && hasJson && (
                                            <pre className="mt-1.5 max-h-48 overflow-auto rounded-[8px] border border-border bg-[#0F172A] p-2.5 font-mono text-xs leading-snug text-slate-100">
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
                                </li>
                            );
                        })}
                    </ol>
                )}

                {footer && (
                    <div className="space-y-2 border-t border-border p-4">
                        {footer}
                    </div>
                )}
            </section>
        );
    }

    return (
        <section
            aria-label={title}
            className={cn(
                'flex flex-col overflow-hidden rounded-[12px] border border-border bg-card',
                className,
            )}
        >
            <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3.5">
                <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-foreground">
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
                    className="h-8 rounded-[6px] text-xs"
                >
                    <RefreshCw
                        className={cn('size-3.5', refreshing && 'animate-spin')}
                        aria-hidden="true"
                    />
                    <span className="hidden sm:inline">Muat Ulang</span>
                </Button>
            </div>

            {steps.length === 0 ? (
                <div className="px-5 py-8 text-center">
                    <p className="text-sm font-medium text-foreground">
                        Belum ada aktivitas agen
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                        Kirim pesanan lewat WA Chat Simulator atau tombol Input
                        Pesanan untuk melihat langkah eksekusi.
                    </p>
                </div>
            ) : (
                <ol
                    className={cn(
                        'divide-y divide-border overflow-y-auto',
                        compact ? 'max-h-[340px]' : 'max-h-[640px]',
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
                                    'px-5 py-3 transition-colors',
                                    isGate && step.status === 'WAITING'
                                        ? 'bg-[#FFFBEB]/70 dark:bg-amber-950/25'
                                        : isGate && step.status === 'SUCCESS'
                                          ? 'bg-[#ECFDF5]/60 dark:bg-emerald-950/20'
                                          : 'hover:bg-muted/30',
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
                                                <span className="text-xs font-medium text-foreground">
                                                    {formatToolName(
                                                        step.tool_name ??
                                                            step.kind,
                                                    )}
                                                </span>
                                                {showOrderCode &&
                                                    step.order_code && (
                                                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                                                            {step.order_code}
                                                        </span>
                                                    )}
                                            </div>
                                            <span className="tabular-data text-xs text-muted-foreground">
                                                {step.duration_ms !== null
                                                    ? `${step.duration_ms} ms`
                                                    : formatTimeOnly(
                                                          step.created_at,
                                                      )}
                                            </span>
                                        </div>

                                        <p className="mt-1 text-xs leading-relaxed text-foreground/90">
                                            {step.output_summary
                                                ? humanizeTechnicalText(
                                                      step.output_summary,
                                                  )
                                                : step.input_summary
                                                  ? humanizeTechnicalText(
                                                        step.input_summary,
                                                    )
                                                  : formatToolName(step.kind)}
                                        </p>

                                        {(step.actor_name || hasJson) && (
                                            <div className="mt-1.5 flex items-center justify-between gap-2">
                                                <span className="text-xs text-muted-foreground">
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
                                                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                                    >
                                                        {isExpanded ? (
                                                            <>
                                                                <ChevronDown
                                                                    className="size-3"
                                                                    aria-hidden="true"
                                                                />
                                                                Tutup Detail
                                                                Data
                                                            </>
                                                        ) : (
                                                            <>
                                                                <ChevronRight
                                                                    className="size-3"
                                                                    aria-hidden="true"
                                                                />
                                                                Lihat Detail
                                                                Data
                                                            </>
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        )}

                                        {isExpanded && hasJson && (
                                            <pre className="mt-2 max-h-48 overflow-auto rounded-[8px] border border-border bg-[#0F172A] p-2.5 font-mono text-xs leading-snug text-slate-100">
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

            {footer && (
                <div className="border-t border-border p-4">{footer}</div>
            )}
        </section>
    );
}
