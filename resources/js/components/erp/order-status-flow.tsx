import { Link } from '@inertiajs/react';
import { formatDateTime, formatRupiah, formatTimeOnly } from '@/lib/format';
import {
    formatBuyerDecision,
    formatDecisionSource,
    formatOrderStatus,
    formatSource,
} from '@/lib/labels';
import { cn } from '@/lib/utils';
import type { AgentStepData } from '@/types';
import { PillBadge } from './status-badge';

type Tone = 'amber' | 'indigo' | 'emerald' | 'rose' | 'slate';
type MarkerState = 'done' | 'waiting' | 'processing' | 'error';

type FlowStep = {
    key: string;
    label: string;
    tone: Tone;
    marker: MarkerState;
    timestamp: string | null;
    description: string;
    note?: string | null;
    noteLabel?: string;
    links?: Array<{
        href: string;
        code: string;
        meta?: string;
    }>;
};

export type OrderStatusFlowProps = {
    order: {
        order_code: string;
        source: string;
        status: string;
        created_at: string | null;
        buyer_decision: string | null;
        buyer_decision_source: string | null;
        buyer_decision_note: string | null;
        confirm_expires_at: string | null;
        approved_by_name: string | null;
        approved_at: string | null;
        rejected_reason: string | null;
        parent_order: {
            id: number;
            order_code: string;
            status: string;
        } | null;
        backorders: Array<{
            id: number;
            order_code: string;
            status: string;
            total_amount: number;
        }>;
        invoice: {
            id: number;
            invoice_no: string;
            status: string;
            expires_at: string | null;
            paid_at: string | null;
        } | null;
        delivery_order: {
            id: number;
            do_no: string;
            issued_at: string | null;
            shipped_at: string | null;
        } | null;
        agent_steps: AgentStepData[];
    };
    canApprove: boolean;
    className?: string;
};

const MARKER_BORDER: Record<MarkerState, string> = {
    done: 'border-[#059669]',
    waiting: 'border-[#D97706]',
    processing: 'border-[#312E81] dark:border-indigo-400',
    error: 'border-[#E11D48]',
};

function findStepTime(
    steps: AgentStepData[],
    predicate: (step: AgentStepData) => boolean,
): string | null {
    for (let i = steps.length - 1; i >= 0; i--) {
        if (predicate(steps[i]) && steps[i].created_at) {
            return steps[i].created_at;
        }
    }

    return null;
}

function formatFlowTimestamp(iso: string | null): string {
    if (!iso) {
        return '';
    }

    return formatDateTime(iso) !== '-' ? formatDateTime(iso) : formatTimeOnly(iso);
}

export function OrderStatusFlow({
    order,
    canApprove,
    className,
}: OrderStatusFlowProps) {
    const steps = order.agent_steps;
    const status = order.status;
    const items: FlowStep[] = [];

    // 1. Diterima
    items.push({
        key: 'received',
        label: 'Diterima',
        tone: 'emerald',
        marker: 'done',
        timestamp: order.created_at,
        description: `Pesanan masuk melalui ${formatSource(order.source)}.`,
        links: order.parent_order
            ? [
                  {
                      href: `/orders/${order.parent_order.id}`,
                      code: order.parent_order.order_code,
                      meta: `Pesanan induk (${formatOrderStatus(order.parent_order.status)})`,
                  },
              ]
            : undefined,
    });

    // 2. Pemrosesan / Tinjauan Admin
    const adminReviewDoneTime = findStepTime(
        steps,
        (step) =>
            step.tool_name === 'admin_review' && step.status === 'SUCCESS',
    );
    const hasProcessingHistory = steps.some(
        (step) =>
            step.tool_name === 'create_draft_order' ||
            step.tool_name === 'check_warehouse_stock' ||
            step.tool_name === 'extract_order_entities',
    );

    if (status === 'RECEIVED') {
        items.push({
            key: 'processing',
            label: 'Menunggu Proses',
            tone: 'indigo',
            marker: 'processing',
            timestamp: null,
            description: 'Pesanan masuk antrean pemrosesan otomatis.',
        });
    } else if (status === 'PROCESSING') {
        items.push({
            key: 'processing',
            label: 'Diproses',
            tone: 'indigo',
            marker: 'processing',
            timestamp: findStepTime(
                steps,
                (step) =>
                    step.status === 'RUNNING' ||
                    step.tool_name === 'agent_plan',
            ),
            description:
                'Asisten AI sedang membaca pesanan, mencocokkan produk, dan mengecek stok.',
        });
    } else if (status === 'NEEDS_REVIEW') {
        items.push({
            key: 'review',
            label: 'Perlu Tinjauan',
            tone: 'amber',
            marker: 'waiting',
            timestamp: findStepTime(
                steps,
                (step) =>
                    step.tool_name === 'admin_review' ||
                    step.status === 'WAITING',
            ),
            description:
                'Menunggu Admin memetakan produk yang belum cocok atau mengidentifikasi mitra pembeli.',
        });
    } else if (status === 'AGENT_FAILED') {
        items.push({
            key: 'failed',
            label: 'Gagal Proses',
            tone: 'rose',
            marker: 'error',
            timestamp: findStepTime(
                steps,
                (step) => step.kind === 'ERROR' || step.status === 'FAILED',
            ),
            description:
                'Pemrosesan otomatis mengalami kendala. Periksa catatan pemrosesan atau jalankan ulang agen.',
        });
    } else if (adminReviewDoneTime) {
        items.push({
            key: 'review-done',
            label: 'Tinjauan Selesai',
            tone: 'emerald',
            marker: 'done',
            timestamp: adminReviewDoneTime,
            description: 'Admin telah menyelesaikan pemetaan data pesanan.',
        });
    } else if (hasProcessingHistory) {
        items.push({
            key: 'processed',
            label: 'Diproses',
            tone: 'emerald',
            marker: 'done',
            timestamp: findStepTime(
                steps,
                (step) =>
                    step.tool_name === 'create_draft_order' ||
                    step.tool_name === 'check_warehouse_stock',
            ),
            description: 'Produk dan ketersediaan stok telah diperiksa.',
        });
    }

    // 3. Konfirmasi Pembeli
    if (order.buyer_decision) {
        const isBuyerCancel = order.buyer_decision === 'CANCEL_ALL';
        const decisionTime = findStepTime(
            steps,
            (step) =>
                step.tool_name === 'buyer_confirmation' ||
                step.tool_name === 'record_buyer_decision',
        );
        const sourceSuffix = order.buyer_decision_source
            ? ` melalui ${formatDecisionSource(order.buyer_decision_source)}`
            : '';

        items.push({
            key: 'buyer-decision',
            label: isBuyerCancel
                ? 'Dibatalkan Pembeli'
                : 'Dikonfirmasi Pembeli',
            tone: isBuyerCancel ? 'rose' : 'emerald',
            marker: isBuyerCancel ? 'error' : 'done',
            timestamp: decisionTime,
            description: `${formatBuyerDecision(order.buyer_decision)}${sourceSuffix}.`,
            note: order.buyer_decision_note,
            noteLabel: 'Catatan pembeli',
        });
    } else if (status === 'AWAITING_BUYER') {
        items.push({
            key: 'awaiting-buyer',
            label: 'Menunggu Pembeli',
            tone: 'amber',
            marker: 'waiting',
            timestamp: findStepTime(
                steps,
                (step) => step.tool_name === 'send_order_confirmation',
            ),
            description: order.confirm_expires_at
                ? `Menunggu balasan pembeli sebelum ${formatDateTime(order.confirm_expires_at)}.`
                : 'Menunggu konfirmasi rincian pesanan dari pembeli.',
        });
    }

    // 4. Menunggu Stok (backorder)
    if (status === 'WAITING_STOCK') {
        items.push({
            key: 'waiting-stock',
            label: 'Menunggu Stok',
            tone: 'amber',
            marker: 'waiting',
            timestamp: findStepTime(
                steps,
                (step) => step.tool_name === 'create_backorder',
            ),
            description:
                'Pesanan berada di antrean tunggu stok (FIFO) dan akan dilanjutkan otomatis saat barang masuk.',
        });
    } else if (order.backorders.length > 0) {
        items.push({
            key: 'backorders',
            label: 'Tunggu Stok',
            tone: 'indigo',
            marker: 'processing',
            timestamp: findStepTime(
                steps,
                (step) => step.tool_name === 'create_backorder',
            ),
            description:
                'Sebagian item dipisahkan ke antrean tunggu stok otomatis.',
            links: order.backorders.map((backorder) => ({
                href: `/orders/${backorder.id}`,
                code: backorder.order_code,
                meta: `${formatOrderStatus(backorder.status)} · ${formatRupiah(backorder.total_amount)}`,
            })),
        });
    } else if (order.parent_order) {
        items.push({
            key: 'from-backorder',
            label: 'Stok Tersedia',
            tone: 'emerald',
            marker: 'done',
            timestamp: null,
            description:
                'Stok untuk pesanan tunggu ini telah dialokasikan dan siap diproses.',
        });
    }

    // 5. Persetujuan Manajer / Penolakan / Pembatalan / Kedaluwarsa
    if (status === 'PENDING_APPROVAL') {
        items.push({
            key: 'pending-approval',
            label: 'Menunggu Persetujuan',
            tone: 'amber',
            marker: 'waiting',
            timestamp: findStepTime(
                steps,
                (step) =>
                    step.tool_name === 'manager_approval' &&
                    step.status === 'WAITING',
            ),
            description: canApprove
                ? 'Menunggu keputusan Anda untuk menyetujui atau menolak pesanan.'
                : 'Menunggu keputusan Manajer untuk melanjutkan pesanan.',
        });
    } else if (status === 'REJECTED') {
        items.push({
            key: 'rejected',
            label: 'Ditolak',
            tone: 'rose',
            marker: 'error',
            timestamp: findStepTime(
                steps,
                (step) => step.tool_name === 'manager_rejection',
            ),
            description: 'Pesanan ditolak dan reservasi stok telah dilepas.',
            note: order.rejected_reason,
            noteLabel: 'Alasan internal',
        });
    } else if (status === 'CANCELLED') {
        items.push({
            key: 'cancelled',
            label: 'Dibatalkan',
            tone: 'rose',
            marker: 'error',
            timestamp: findStepTime(
                steps,
                (step) =>
                    step.tool_name === 'buyer_confirmation' ||
                    step.tool_name === 'record_buyer_decision',
            ),
            description:
                'Pesanan dibatalkan dan reservasi stok telah dilepas.',
            note: order.rejected_reason,
            noteLabel: 'Alasan pembatalan',
        });
    } else if (status === 'EXPIRED') {
        items.push({
            key: 'expired',
            label: 'Kedaluwarsa',
            tone: 'rose',
            marker: 'error',
            timestamp:
                findStepTime(
                    steps,
                    (step) => step.tool_name === 'expire_order',
                ) ??
                order.invoice?.expires_at ??
                order.confirm_expires_at,
            description:
                'Batas waktu pesanan berakhir dan reservasi stok telah dilepas.',
        });
    } else if (
        order.approved_at ||
        order.approved_by_name ||
        status === 'AWAITING_PAYMENT' ||
        status === 'PAID' ||
        status === 'SHIPPED'
    ) {
        items.push({
            key: 'approved',
            label: 'Disetujui Manajer',
            tone: 'emerald',
            marker: 'done',
            timestamp: order.approved_at,
            description: order.approved_by_name
                ? `Disetujui oleh ${order.approved_by_name}. Stok dikunci.`
                : 'Pesanan disetujui dan stok dikunci.',
        });
    }

    // 6. Pembayaran
    if (order.invoice) {
        if (order.invoice.status === 'PAID') {
            items.push({
                key: 'payment-paid',
                label: 'Lunas',
                tone: 'emerald',
                marker: 'done',
                timestamp: order.invoice.paid_at,
                description: `Tagihan ${order.invoice.invoice_no} telah dibayar.`,
            });
        } else if (order.invoice.status === 'EXPIRED') {
            items.push({
                key: 'payment-expired',
                label: 'Tagihan Kedaluwarsa',
                tone: 'rose',
                marker: 'error',
                timestamp: order.invoice.expires_at,
                description: `Tagihan ${order.invoice.invoice_no} ditandai kedaluwarsa.`,
            });
        } else if (status === 'AWAITING_PAYMENT') {
            items.push({
                key: 'payment-pending',
                label: 'Menunggu Pembayaran',
                tone: 'amber',
                marker: 'waiting',
                timestamp: order.invoice.expires_at,
                description: `Tagihan ${order.invoice.invoice_no} menunggu pembayaran pembeli.`,
            });
        }
    } else if (status === 'AWAITING_PAYMENT') {
        items.push({
            key: 'payment-pending',
            label: 'Menunggu Pembayaran',
            tone: 'amber',
            marker: 'waiting',
            timestamp: null,
            description: 'Menunggu pembayaran dari pembeli.',
        });
    }

    // 7. Pengiriman
    if (status === 'SHIPPED' || order.delivery_order?.shipped_at) {
        items.push({
            key: 'shipped',
            label: 'Dikirim',
            tone: 'emerald',
            marker: 'done',
            timestamp:
                order.delivery_order?.shipped_at ??
                order.delivery_order?.issued_at ??
                null,
            description: order.delivery_order
                ? `Surat jalan ${order.delivery_order.do_no} diterbitkan dan barang dikirim.`
                : 'Pesanan telah dikirim ke pembeli.',
        });
    } else if (status === 'PAID') {
        items.push({
            key: 'ready-to-ship',
            label: 'Siap Dikirim',
            tone: 'indigo',
            marker: 'processing',
            timestamp: null,
            description:
                'Pembayaran lunas. Menunggu pesanan ditandai dikirim.',
        });
    }

    return (
        <div
            aria-label="Alur status pesanan"
            className={cn('space-y-3', className)}
        >
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Alur Status Pesanan
            </h3>
            <ol className="relative space-y-4">
                {items.length > 1 && (
                    <span
                        aria-hidden="true"
                        className="absolute top-3 bottom-3 left-[6.5px] w-px bg-border"
                    />
                )}
                {items.map((item) => {
                    const timeText = formatFlowTimestamp(item.timestamp);

                    return (
                        <li
                            key={item.key}
                            className="relative flex min-w-0 items-start gap-3"
                        >
                            <span
                                aria-hidden="true"
                                className={cn(
                                    'relative z-10 mt-1 size-3.5 shrink-0 rounded-full border-2 bg-card',
                                    MARKER_BORDER[item.marker],
                                )}
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <PillBadge tone={item.tone}>
                                        {item.label}
                                    </PillBadge>
                                    {timeText && (
                                        <span className="tabular-data text-xs text-muted-foreground">
                                            {timeText}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs leading-relaxed text-foreground">
                                    {item.description}
                                </p>
                                {item.note && (
                                    <p className="rounded-[6px] border border-border bg-muted/40 px-2.5 py-1.5 text-xs leading-relaxed break-words text-muted-foreground [overflow-wrap:anywhere]">
                                        <span className="font-medium text-foreground">
                                            {item.noteLabel ?? 'Catatan'}:{' '}
                                        </span>
                                        {item.note}
                                    </p>
                                )}
                                {item.links && item.links.length > 0 && (
                                    <ul className="space-y-1 pt-0.5">
                                        {item.links.map((link) => (
                                            <li
                                                key={link.href}
                                                className="flex flex-wrap items-center gap-1.5 text-xs"
                                            >
                                                <Link
                                                    href={link.href}
                                                    className="font-mono font-medium text-primary hover:underline"
                                                >
                                                    {link.code}
                                                </Link>
                                                {link.meta && (
                                                    <span className="text-muted-foreground">
                                                        {link.meta}
                                                    </span>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}
