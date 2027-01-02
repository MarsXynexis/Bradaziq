import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    Check,
    Download,
    ExternalLink,
    FileText,
    Minus,
    Plus,
    RefreshCw,
    Send,
    Store,
    Truck,
    XCircle,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { AgentLogPanel } from '@/components/erp/agent-log-panel';
import { OrderStatusFlow } from '@/components/erp/order-status-flow';
import {
    SearchableCombobox,
    type SearchableComboboxOption,
} from '@/components/erp/searchable-combobox';
import {
    AnomalyFlagBadge,
    OrderStatusBadge,
    PillBadge,
} from '@/components/erp/status-badge';
import { WaMessageContent } from '@/components/erp/wa-message-content';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useLiveReload } from '@/hooks/use-live-reload';
import { formatDateTime, formatRupiah, formatTimeOnly } from '@/lib/format';
import {
    formatInvoiceStatus,
    formatMessageStatus,
    formatSource,
    humanizeTechnicalText,
} from '@/lib/labels';
import { cn } from '@/lib/utils';
import type {
    AgentStepData,
    BreadcrumbItem,
    ProductOption,
    SalesOrderItemData,
    WaMessageData,
} from '@/types';

type Props = {
    order: {
        id: number;
        order_code: string;
        source: string;
        status: string;
        revision: number;
        total_amount: number;
        raw_text: string | null;
        raw_file_url: string | null;
        raw_file_mime: string | null;
        anomaly_flags: string[];
        has_blocking_flags: boolean;
        buyer_decision: string | null;
        buyer_decision_source: string | null;
        buyer_decision_note: string | null;
        agent_summary: string | null;
        confirm_expires_at: string | null;
        approved_by_name: string | null;
        approved_at: string | null;
        rejected_reason: string | null;
        created_at: string | null;
        buyer: {
            id: number;
            store_name: string;
            owner_name: string;
            phone: string;
            address: string | null;
            channel: string;
        } | null;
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
        items: SalesOrderItemData[];
        invoice: {
            id: number;
            invoice_no: string;
            amount: number;
            status: string;
            payment_url: string | null;
            pdf_url: string | null;
            receipt_url?: string | null;
            expires_at: string | null;
            paid_at: string | null;
        } | null;
        delivery_order: {
            id: number;
            do_no: string;
            pdf_url: string | null;
            issued_at: string | null;
            shipped_at: string | null;
        } | null;
        wa_messages: WaMessageData[];
        agent_steps: AgentStepData[];
    };
    products: ProductOption[];
    buyers: Array<{
        id: number;
        store_name: string;
        phone: string;
        channel: string;
    }>;
    canApprove: boolean;
    canSimulatePayment: boolean;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Antrean Persetujuan', href: '/approvals' },
    { title: 'Detail & Persetujuan Pesanan', href: '#' },
];

export default function OrderShow({
    order,
    products,
    buyers,
    canApprove,
    canSimulatePayment,
}: Props) {
    const initialQtys: Record<number, number> = {};
    const initialReasons: Record<number, string> = {};
    for (const item of order.items) {
        initialQtys[item.id] = item.approved_qty ?? item.fulfillable_qty;
        initialReasons[item.id] = item.adjust_reason ?? '';
    }

    const [approvedQtys, setApprovedQtys] =
        useState<Record<number, number>>(initialQtys);
    const [adjustReasons, setAdjustReasons] =
        useState<Record<number, string>>(initialReasons);
    const [managerNote, setManagerNote] = useState('');
    const [leftTab, setLeftTab] = useState<'summary' | 'logs'>('summary');

    useLiveReload({
        only: ['order', 'navCounts'],
        channelName: `orders.${order.id}`,
        intervalMs: 15000,
    });
    const [approving, setApproving] = useState(false);
    const [rejectOpen, setRejectOpen] = useState(false);
    const [rejectReason, setRejectReason] = useState('');
    const [rejecting, setRejecting] = useState(false);
    const [cancelOpen, setCancelOpen] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [cancelling, setCancelling] = useState(false);

    const resolveMappingsInit: Record<number, string> = {};
    for (const item of order.items) {
        if (!item.product_id) {
            resolveMappingsInit[item.id] = String(
                item.match_candidates[0]?.product_id ?? products[0]?.id ?? '',
            );
        }
    }
    const [resolveBuyerId, setResolveBuyerId] = useState<string>(
        order.buyer ? String(order.buyer.id) : '',
    );
    const [registerNewBuyer, setRegisterNewBuyer] = useState(false);
    const [newBuyer, setNewBuyer] = useState({
        store_name: '',
        owner_name: '',
        phone: '',
        address: '',
        channel: 'WHATSAPP',
    });
    const [itemMappings, setItemMappings] =
        useState<Record<number, string>>(resolveMappingsInit);
    const [resolving, setResolving] = useState(false);

    const orderSyncKey = [
        order.id,
        order.revision,
        order.status,
        order.buyer?.id ?? '',
        ...order.items.map(
            (item) =>
                `${item.id}:${item.product_id ?? ''}:${item.fulfillable_qty}:${item.approved_qty ?? ''}:${item.adjust_reason ?? ''}`,
        ),
    ].join('|');

    useEffect(() => {
        const nextQtys: Record<number, number> = {};
        const nextReasons: Record<number, string> = {};
        const nextMappings: Record<number, string> = {};

        for (const item of order.items) {
            nextQtys[item.id] = item.approved_qty ?? item.fulfillable_qty;
            nextReasons[item.id] = item.adjust_reason ?? '';
            if (!item.product_id) {
                nextMappings[item.id] = String(
                    item.match_candidates[0]?.product_id ??
                        products[0]?.id ??
                        '',
                );
            }
        }

        setApprovedQtys(nextQtys);
        setAdjustReasons(nextReasons);
        setItemMappings(nextMappings);
        setResolveBuyerId(order.buyer ? String(order.buyer.id) : '');
    }, [orderSyncKey]);

    const manualDecisionForm = useForm({
        decision: 'CONFIRM',
        note: '',
    });

    const messageForm = useForm({
        body: '',
    });

    const handleSendMessage = (e: React.FormEvent) => {
        e.preventDefault();
        if (!messageForm.data.body.trim()) {
            return;
        }
        messageForm.post(`/orders/${order.id}/messages`, {
            preserveScroll: true,
            onSuccess: () => messageForm.reset('body'),
        });
    };

    const isPendingApproval = order.status === 'PENDING_APPROVAL';
    const isNeedsReview = order.status === 'NEEDS_REVIEW';
    const isAwaitingBuyer = order.status === 'AWAITING_BUYER';
    const isAwaitingPayment = order.status === 'AWAITING_PAYMENT';
    const isWaitingStock = order.status === 'WAITING_STOCK';
    const isPaid = order.status === 'PAID';
    const isFailed = order.status === 'AGENT_FAILED';
    const canCancelPreApproval =
        isNeedsReview ||
        isFailed ||
        isWaitingStock ||
        order.status === 'RECEIVED';

    const buyerOptions = useMemo<SearchableComboboxOption[]>(
        () =>
            buyers.map((b) => ({
                value: String(b.id),
                label: b.store_name,
                sublabel: b.phone,
                searchText: `${b.store_name} ${b.phone} ${b.channel}`,
            })),
        [buyers],
    );

    const productOptionsByItemId = useMemo<
        Record<number, SearchableComboboxOption[]>
    >(() => {
        const map: Record<number, SearchableComboboxOption[]> = {};
        for (const item of order.items) {
            if (item.product_id) {
                continue;
            }
            const candidateIds = new Set<number>();
            const candidateOptions: SearchableComboboxOption[] =
                item.match_candidates.map((candidate) => {
                    candidateIds.add(candidate.product_id);

                    return {
                        value: String(candidate.product_id),
                        label: `${candidate.name} (${candidate.unit})`,
                        sublabel: candidate.sku,
                        badge: `${Math.round(candidate.score * 100)}%`,
                        searchText: `${candidate.sku} ${candidate.name} ${candidate.unit}`,
                    };
                });

            const restOptions: SearchableComboboxOption[] = products
                .filter((product) => !candidateIds.has(product.id))
                .map((product) => ({
                    value: String(product.id),
                    label: `${product.name} (${product.unit})`,
                    sublabel: product.sku,
                    searchText: `${product.sku} ${product.name} ${product.unit}`,
                }));

            map[item.id] = [...candidateOptions, ...restOptions];
        }

        return map;
    }, [order.items, products]);

    const liveGrandTotal = order.items.reduce((sum, item) => {
        const qty = isPendingApproval
            ? (approvedQtys[item.id] ?? item.fulfillable_qty)
            : (item.approved_qty ?? item.fulfillable_qty);
        return sum + qty * item.unit_price;
    }, 0);

    const setItemQty = (item: SalesOrderItemData, nextValue: number) => {
        const clamped = Math.max(0, Math.min(item.fulfillable_qty, nextValue));
        setApprovedQtys((prev) => ({ ...prev, [item.id]: clamped }));
    };

    const handleApprove = () => {
        const mergedReasons: Record<number, string> = { ...adjustReasons };
        for (const item of order.items) {
            const qty = approvedQtys[item.id] ?? item.fulfillable_qty;
            if (
                qty < item.fulfillable_qty &&
                !mergedReasons[item.id]?.trim() &&
                managerNote.trim()
            ) {
                mergedReasons[item.id] = managerNote.trim();
            }
        }

        setApproving(true);
        router.post(
            `/orders/${order.id}/approve`,
            {
                approved_quantities: approvedQtys,
                adjust_reasons: mergedReasons,
            },
            {
                preserveScroll: true,
                onFinish: () => setApproving(false),
            },
        );
    };

    const handleReject = (e: React.FormEvent) => {
        e.preventDefault();
        setRejecting(true);
        router.post(
            `/orders/${order.id}/reject`,
            { reason: rejectReason },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setRejectOpen(false);
                    setRejectReason('');
                },
                onFinish: () => setRejecting(false),
            },
        );
    };

    const handleCancel = (e: React.FormEvent) => {
        e.preventDefault();
        setCancelling(true);
        router.post(
            `/orders/${order.id}/cancel`,
            { reason: cancelReason },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setCancelOpen(false);
                    setCancelReason('');
                },
                onFinish: () => setCancelling(false),
            },
        );
    };

    const handleResolve = (e: React.FormEvent) => {
        e.preventDefault();
        setResolving(true);
        const mappedPayload: Record<number, number> = {};
        for (const [itemId, pid] of Object.entries(itemMappings)) {
            if (pid) {
                mappedPayload[Number(itemId)] = Number(pid);
            }
        }
        router.post(
            `/orders/${order.id}/resolve`,
            {
                buyer_id:
                    !registerNewBuyer && resolveBuyerId
                        ? Number(resolveBuyerId)
                        : null,
                new_buyer: registerNewBuyer ? newBuyer : null,
                item_mappings: mappedPayload,
            },
            {
                preserveScroll: true,
                onFinish: () => setResolving(false),
            },
        );
    };

    const handleManualDecision = (e: React.FormEvent) => {
        e.preventDefault();
        manualDecisionForm.post(`/orders/${order.id}/buyer-decision`, {
            preserveScroll: true,
            onSuccess: () => manualDecisionForm.reset(),
        });
    };

    const handleRerun = () => {
        router.post(`/orders/${order.id}/rerun`, {}, { preserveScroll: true });
    };

    const handleSimulatePayment = () => {
        router.post(
            `/orders/${order.id}/simulate-payment`,
            {},
            { preserveScroll: true },
        );
    };

    const handleShip = () => {
        router.post(`/orders/${order.id}/ship`, {}, { preserveScroll: true });
    };

    return (
        <>
            <Head title={`${order.order_code} - Detail Persetujuan Pesanan`} />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground">
                            Detail Persetujuan Pesanan
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Tinjau pesan pembeli, rincian produk, dan tentukan
                            jumlah pesanan yang disetujui.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {order.invoice?.pdf_url ? (
                            <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-[8px] text-xs font-medium"
                            >
                                <a
                                    href={order.invoice.pdf_url}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <FileText
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    Lihat PDF Invoice
                                </a>
                            </Button>
                        ) : (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled
                                className="h-9 rounded-[8px] text-xs font-medium"
                            >
                                <FileText
                                    className="size-3.5"
                                    aria-hidden="true"
                                />
                                Lihat PDF Invoice
                            </Button>
                        )}
                        {order.invoice?.receipt_url && (
                            <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-[8px] text-xs font-medium"
                            >
                                <a
                                    href={order.invoice.receipt_url}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <Download
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    Kwitansi (PDF)
                                </a>
                            </Button>
                        )}
                        {order.delivery_order?.pdf_url && (
                            <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-[8px] text-xs font-medium"
                            >
                                <a
                                    href={order.delivery_order.pdf_url}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <Download
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    Surat Jalan (PDF)
                                </a>
                            </Button>
                        )}
                        {(isFailed ||
                            isNeedsReview ||
                            order.status === 'RECEIVED') && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleRerun}
                                className="h-9 rounded-[8px] text-xs font-medium"
                            >
                                <RefreshCw
                                    className="size-3.5"
                                    aria-hidden="true"
                                />
                                Jalankan Ulang Agen
                            </Button>
                        )}
                        {canCancelPreApproval && !isNeedsReview && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setCancelOpen(true)}
                                className="h-11 rounded-[8px] border-[#FECDD3] bg-card text-xs font-medium text-[#BE123C] hover:bg-[#FFF1F2] hover:text-[#9F1239] md:h-9 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/50"
                            >
                                <XCircle
                                    className="size-3.5"
                                    aria-hidden="true"
                                />
                                Batalkan Pesanan
                            </Button>
                        )}
                        {isAwaitingPayment && canSimulatePayment && (
                            <Button
                                type="button"
                                size="sm"
                                onClick={handleSimulatePayment}
                                className="h-9 rounded-[8px] bg-[#312E81] text-xs font-medium text-white hover:bg-[#1E1B4B]"
                            >
                                Simulasikan Pembayaran Lunas (DEMO)
                            </Button>
                        )}
                        {isPaid && (
                            <Button
                                type="button"
                                size="sm"
                                onClick={handleShip}
                                className="h-9 rounded-[8px] bg-[#059669] text-xs font-medium text-white hover:bg-[#047857]"
                            >
                                <Truck
                                    className="size-3.5"
                                    aria-hidden="true"
                                />
                                Tandai Dikirim
                            </Button>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[0.78fr_1.22fr]">
                    <div className="flex min-w-0 flex-col gap-4">
                        <section className="overflow-hidden rounded-[12px] border border-border bg-card">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
                                <div
                                    role="tablist"
                                    aria-label="Informasi pesanan"
                                    className="inline-flex w-fit flex-wrap gap-1 rounded-[10px] border border-border bg-muted/30 p-1"
                                >
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={leftTab === 'summary'}
                                        onClick={() => setLeftTab('summary')}
                                        className={cn(
                                            'h-8 rounded-[6px] px-3.5 text-xs font-medium transition-colors',
                                            leftTab === 'summary'
                                                ? 'bg-[#312E81] text-white shadow-xs dark:bg-primary dark:text-primary-foreground'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        Pesan Pembeli
                                    </button>
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={leftTab === 'logs'}
                                        onClick={() => setLeftTab('logs')}
                                        className={cn(
                                            'inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3.5 text-xs font-medium transition-colors',
                                            leftTab === 'logs'
                                                ? 'bg-[#312E81] text-white shadow-xs dark:bg-primary dark:text-primary-foreground'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        Catatan Pemrosesan
                                        <span
                                            className={cn(
                                                'tabular-data rounded-full px-1.5 py-0.5 text-xs leading-none',
                                                leftTab === 'logs'
                                                    ? 'bg-white/20 text-white'
                                                    : 'bg-background text-muted-foreground',
                                            )}
                                        >
                                            {order.agent_steps.length}
                                        </span>
                                    </button>
                                </div>
                            </div>

                            {leftTab === 'summary' ? (
                                <div className="space-y-3 p-5">
                                    {order.raw_text &&
                                        !order.wa_messages.some(
                                            (m) => m.direction === 'IN',
                                        ) && (
                                            <div className="space-y-1.5">
                                                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                                    Pesan Asli Pembeli (
                                                    {formatSource(order.source)}{' '}
                                                    ·{' '}
                                                    {formatTimeOnly(
                                                        order.created_at,
                                                    )}{' '}
                                                    WIB)
                                                </p>
                                                <blockquote className="rounded-[8px] border border-border bg-[#F8FAFC] p-3.5 text-xs leading-relaxed [overflow-wrap:anywhere] break-words whitespace-pre-line text-foreground dark:bg-muted/40">
                                                    {order.raw_text}
                                                </blockquote>
                                            </div>
                                        )}

                                    {(order.wa_messages.length > 0 ||
                                        order.buyer) && (
                                        <div
                                            aria-label="Pratinjau pesan WhatsApp"
                                            className="overflow-hidden rounded-[10px] border border-border bg-card"
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-4 py-2.5">
                                                <div className="min-w-0">
                                                    <p className="truncate text-xs font-semibold text-foreground">
                                                        {order.buyer ? (
                                                            <>
                                                                {
                                                                    order.buyer
                                                                        .store_name
                                                                }{' '}
                                                                ·{' '}
                                                                <span className="font-mono font-normal text-muted-foreground">
                                                                    {
                                                                        order
                                                                            .buyer
                                                                            .phone
                                                                    }
                                                                </span>
                                                            </>
                                                        ) : (
                                                            'Percakapan WhatsApp'
                                                        )}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {formatSource(
                                                            order.source,
                                                        )}{' '}
                                                        ·{' '}
                                                        {
                                                            order.wa_messages
                                                                .length
                                                        }{' '}
                                                        Pesan
                                                    </p>
                                                </div>
                                                {order.buyer && (
                                                    <Button
                                                        asChild
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-7 shrink-0 rounded-[6px] px-2.5 text-xs font-medium"
                                                    >
                                                        <Link
                                                            href={`/simulator?buyer=${order.buyer.id}`}
                                                        >
                                                            Buka Simulator
                                                        </Link>
                                                    </Button>
                                                )}
                                            </div>

                                            <div className="max-h-[420px] space-y-3 overflow-x-hidden overflow-y-auto bg-[#F8FAFC] p-4 dark:bg-slate-900/50">
                                                {order.wa_messages.length ===
                                                0 ? (
                                                    <p className="py-6 text-center text-xs text-muted-foreground">
                                                        Belum ada riwayat pesan
                                                        WhatsApp. Kirim pesan
                                                        pertama di bawah.
                                                    </p>
                                                ) : (
                                                    order.wa_messages.map(
                                                        (msg) => {
                                                            const isIn =
                                                                msg.direction ===
                                                                'IN';
                                                            const buttons =
                                                                msg.payload
                                                                    ?.buttons ??
                                                                [];

                                                            return (
                                                                <div
                                                                    key={msg.id}
                                                                    className={cn(
                                                                        'flex min-w-0 flex-col gap-1',
                                                                        isIn
                                                                            ? 'items-start'
                                                                            : 'items-end',
                                                                    )}
                                                                >
                                                                    <div
                                                                        className={cn(
                                                                            'max-w-[85%] min-w-0 overflow-hidden rounded-[10px] border px-4 py-3 text-xs leading-relaxed whitespace-pre-line',
                                                                            isIn
                                                                                ? 'border-border bg-card text-foreground'
                                                                                : 'border-[#C7D2FE] bg-[#EEF2FF]/70 text-[#1E1B4B] dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-100',
                                                                        )}
                                                                    >
                                                                        <div className="mb-1.5 flex min-w-0 items-center justify-between gap-4 text-xs">
                                                                            <span
                                                                                className={cn(
                                                                                    'min-w-0 truncate font-semibold',
                                                                                    isIn
                                                                                        ? 'text-foreground'
                                                                                        : 'text-[#312E81] dark:text-indigo-200',
                                                                                )}
                                                                            >
                                                                                {isIn
                                                                                    ? `${order.buyer?.store_name ?? 'Pembeli'} (Pelanggan)`
                                                                                    : 'PasokIN (Supplier)'}
                                                                            </span>
                                                                            <span
                                                                                className="tabular-data shrink-0 text-muted-foreground"
                                                                                title={formatDateTime(
                                                                                    msg.created_at,
                                                                                )}
                                                                            >
                                                                                {formatTimeOnly(
                                                                                    msg.created_at,
                                                                                )}
                                                                            </span>
                                                                        </div>
                                                                        <WaMessageContent
                                                                            message={
                                                                                msg
                                                                            }
                                                                        />
                                                                        {buttons.length >
                                                                            0 && (
                                                                            <div className="mt-3 flex flex-wrap gap-2 border-t border-[#C7D2FE]/70 pt-2.5 dark:border-indigo-800">
                                                                                {buttons.map(
                                                                                    (
                                                                                        btn,
                                                                                        btnIdx,
                                                                                    ) => (
                                                                                        <Button
                                                                                            key={
                                                                                                btn.id
                                                                                            }
                                                                                            type="button"
                                                                                            size="sm"
                                                                                            variant={
                                                                                                btnIdx ===
                                                                                                    0 &&
                                                                                                btn.id !==
                                                                                                    'CANCEL_ALL'
                                                                                                    ? 'default'
                                                                                                    : 'outline'
                                                                                            }
                                                                                            disabled
                                                                                            className={cn(
                                                                                                'h-8 rounded-[6px] text-xs opacity-80',
                                                                                                btnIdx ===
                                                                                                    0 &&
                                                                                                    btn.id !==
                                                                                                        'CANCEL_ALL' &&
                                                                                                    'bg-[#312E81] text-white',
                                                                                            )}
                                                                                        >
                                                                                            {
                                                                                                btn.title
                                                                                            }
                                                                                        </Button>
                                                                                    ),
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                    {msg.status ===
                                                                        'FALLBACK' && (
                                                                        <PillBadge tone="amber">
                                                                            {formatMessageStatus(
                                                                                msg.status,
                                                                            )}
                                                                        </PillBadge>
                                                                    )}
                                                                </div>
                                                            );
                                                        },
                                                    )
                                                )}
                                            </div>

                                            {order.buyer && (
                                                <form
                                                    onSubmit={handleSendMessage}
                                                    className="space-y-1.5 border-t border-border bg-card p-3"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <Input
                                                            value={
                                                                messageForm.data
                                                                    .body
                                                            }
                                                            onChange={(e) =>
                                                                messageForm.setData(
                                                                    'body',
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            placeholder="Tulis pesan untuk pembeli..."
                                                            aria-label="Kirim pesan ke pembeli"
                                                            disabled={
                                                                messageForm.processing
                                                            }
                                                            className="h-9 flex-1 rounded-[8px] text-xs"
                                                        />
                                                        <Button
                                                            type="submit"
                                                            size="sm"
                                                            disabled={
                                                                messageForm.processing ||
                                                                !messageForm.data.body.trim()
                                                            }
                                                            className="h-9 shrink-0 rounded-[8px] bg-[#312E81] px-3.5 text-xs font-medium text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground"
                                                        >
                                                            {messageForm.processing ? (
                                                                <Spinner />
                                                            ) : (
                                                                <Send
                                                                    className="size-3.5"
                                                                    aria-hidden="true"
                                                                />
                                                            )}
                                                            Kirim
                                                        </Button>
                                                    </div>
                                                    <InputError
                                                        message={
                                                            messageForm.errors
                                                                .body
                                                        }
                                                    />
                                                </form>
                                            )}
                                        </div>
                                    )}

                                    {order.raw_file_url && (
                                        <div className="rounded-[8px] border border-border p-3">
                                            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                                                <span>Lampiran Nota Asli</span>
                                                <a
                                                    href={order.raw_file_url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                                                >
                                                    Buka Tab Baru
                                                    <ExternalLink
                                                        className="size-3"
                                                        aria-hidden="true"
                                                    />
                                                </a>
                                            </div>
                                            {order.raw_file_mime?.startsWith(
                                                'image/',
                                            ) ? (
                                                <img
                                                    src={order.raw_file_url}
                                                    alt={`Lampiran Nota ${order.order_code}`}
                                                    width={640}
                                                    height={480}
                                                    className="aspect-[4/3] max-h-72 w-full rounded border border-border object-contain"
                                                />
                                            ) : (
                                                <iframe
                                                    src={order.raw_file_url}
                                                    title={`Pratinjau PDF ${order.order_code}`}
                                                    className="h-72 w-full rounded border border-border"
                                                />
                                            )}
                                        </div>
                                    )}
                                    {isNeedsReview && (
                                        <section className="rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB]/60 p-5 dark:border-amber-800 dark:bg-amber-950/20">
                                            <h2 className="text-base font-semibold text-[#78350F] dark:text-amber-200">
                                                Selesaikan Tinjauan Admin
                                            </h2>
                                            <p className="mt-1 text-xs text-[#78350F]/90 dark:text-amber-200/90">
                                                Pilih produk yang belum cocok
                                                atau daftarkan mitra baru.
                                                Sistem otomatis mengingat nama
                                                panggilan produk tersebut dan
                                                melanjutkan proses.
                                            </p>

                                            <form
                                                onSubmit={handleResolve}
                                                className="mt-4 space-y-4"
                                            >
                                                {!order.buyer && (
                                                    <div className="space-y-3 rounded-[8px] border border-border bg-card p-3.5">
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <Label htmlFor="resolve-buyer">
                                                                Identifikasi
                                                                Mitra Pembeli
                                                            </Label>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setRegisterNewBuyer(
                                                                        (v) =>
                                                                            !v,
                                                                    )
                                                                }
                                                                className="cursor-pointer text-xs font-medium text-primary hover:underline"
                                                            >
                                                                {registerNewBuyer
                                                                    ? 'Pilih Mitra Terdaftar'
                                                                    : 'Daftarkan Mitra Baru'}
                                                            </button>
                                                        </div>
                                                        {!registerNewBuyer ? (
                                                            <SearchableCombobox
                                                                id="resolve-buyer"
                                                                options={
                                                                    buyerOptions
                                                                }
                                                                value={
                                                                    resolveBuyerId
                                                                }
                                                                onChange={
                                                                    setResolveBuyerId
                                                                }
                                                                placeholder="Cari nama toko atau nomor WA..."
                                                                emptyText="Mitra pembeli tidak ditemukan."
                                                            />
                                                        ) : (
                                                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                                                <Input
                                                                    required
                                                                    placeholder="Nama Toko"
                                                                    value={
                                                                        newBuyer.store_name
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        setNewBuyer(
                                                                            {
                                                                                ...newBuyer,
                                                                                store_name:
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                            },
                                                                        )
                                                                    }
                                                                />
                                                                <Input
                                                                    required
                                                                    placeholder="Nama Pemilik"
                                                                    value={
                                                                        newBuyer.owner_name
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        setNewBuyer(
                                                                            {
                                                                                ...newBuyer,
                                                                                owner_name:
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                            },
                                                                        )
                                                                    }
                                                                />
                                                                <Input
                                                                    required
                                                                    placeholder="Nomor WA (+62...)"
                                                                    value={
                                                                        newBuyer.phone
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        setNewBuyer(
                                                                            {
                                                                                ...newBuyer,
                                                                                phone: e
                                                                                    .target
                                                                                    .value,
                                                                            },
                                                                        )
                                                                    }
                                                                />
                                                                <Input
                                                                    placeholder="Alamat"
                                                                    value={
                                                                        newBuyer.address
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        setNewBuyer(
                                                                            {
                                                                                ...newBuyer,
                                                                                address:
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                            },
                                                                        )
                                                                    }
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {order.items
                                                    .filter(
                                                        (item) =>
                                                            !item.product_id,
                                                    )
                                                    .map((item) => (
                                                        <div
                                                            key={item.id}
                                                            className="space-y-1.5 rounded-[8px] border border-border bg-card p-3.5"
                                                        >
                                                            <Label
                                                                htmlFor={`map-${item.id}`}
                                                            >
                                                                Petakan item:{' '}
                                                                <span className="font-mono">
                                                                    {
                                                                        item.raw_name
                                                                    }
                                                                </span>{' '}
                                                                (
                                                                {
                                                                    item.requested_qty
                                                                }{' '}
                                                                {item.raw_unit ??
                                                                    'unit'}
                                                                )
                                                            </Label>
                                                            {item
                                                                .match_candidates
                                                                .length > 0 && (
                                                                <p className="text-xs text-muted-foreground">
                                                                    Kandidat AI:{' '}
                                                                    {item.match_candidates
                                                                        .map(
                                                                            (
                                                                                c,
                                                                            ) =>
                                                                                `${c.sku} (${Math.round(c.score * 100)}%)`,
                                                                        )
                                                                        .join(
                                                                            ', ',
                                                                        )}
                                                                </p>
                                                            )}
                                                            <SearchableCombobox
                                                                id={`map-${item.id}`}
                                                                options={
                                                                    productOptionsByItemId[
                                                                        item.id
                                                                    ] ?? []
                                                                }
                                                                value={
                                                                    itemMappings[
                                                                        item.id
                                                                    ] ?? ''
                                                                }
                                                                onChange={(
                                                                    value,
                                                                ) =>
                                                                    setItemMappings(
                                                                        {
                                                                            ...itemMappings,
                                                                            [item.id]:
                                                                                value,
                                                                        },
                                                                    )
                                                                }
                                                                placeholder="Cari SKU atau nama produk..."
                                                                emptyText="Produk tidak ditemukan."
                                                            />
                                                        </div>
                                                    ))}

                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Button
                                                        type="submit"
                                                        disabled={resolving}
                                                        className="h-11 rounded-[8px] bg-[#312E81] text-white hover:bg-[#1E1B4B] md:h-9"
                                                    >
                                                        {resolving && (
                                                            <Spinner />
                                                        )}
                                                        Simpan & Lanjutkan Agen
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        onClick={() =>
                                                            setCancelOpen(true)
                                                        }
                                                        className="h-11 rounded-[8px] border-[#FECDD3] bg-card text-xs font-medium text-[#BE123C] hover:bg-[#FFF1F2] hover:text-[#9F1239] md:h-9 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/50"
                                                    >
                                                        <XCircle
                                                            className="size-3.5"
                                                            aria-hidden="true"
                                                        />
                                                        Batalkan Pesanan
                                                    </Button>
                                                </div>
                                            </form>
                                        </section>
                                    )}

                                    {isAwaitingBuyer && (
                                        <section className="rounded-[12px] border border-border bg-card p-5">
                                            <h2 className="text-base font-semibold text-foreground">
                                                Catat Keputusan Pembeli Manual
                                            </h2>
                                            <p className="mt-0.5 text-xs text-muted-foreground">
                                                Gunakan form ini jika pembeli
                                                mengonfirmasi melalui telepon
                                                atau di luar WhatsApp.
                                            </p>
                                            <form
                                                onSubmit={handleManualDecision}
                                                className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[200px_1fr_auto]"
                                            >
                                                <Select
                                                    value={
                                                        manualDecisionForm.data
                                                            .decision
                                                    }
                                                    onValueChange={(value) =>
                                                        manualDecisionForm.setData(
                                                            'decision',
                                                            value,
                                                        )
                                                    }
                                                >
                                                    <SelectTrigger
                                                        aria-label="Keputusan pembeli"
                                                        className="w-full"
                                                    >
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="CONFIRM">
                                                            Konfirmasi Semua
                                                        </SelectItem>
                                                        <SelectItem value="BACKORDER_REST">
                                                            Kirim + Tunggu Stok
                                                        </SelectItem>
                                                        <SelectItem value="CANCEL_REST">
                                                            Kirim + Batal Sisa
                                                        </SelectItem>
                                                        <SelectItem value="CANCEL_ALL">
                                                            Batalkan Semua
                                                        </SelectItem>
                                                    </SelectContent>
                                                </Select>
                                                <Input
                                                    required
                                                    placeholder="Catatan wajib (mis. dikonfirmasi via telepon 10.15)"
                                                    value={
                                                        manualDecisionForm.data
                                                            .note
                                                    }
                                                    onChange={(e) =>
                                                        manualDecisionForm.setData(
                                                            'note',
                                                            e.target.value,
                                                        )
                                                    }
                                                />
                                                <Button
                                                    type="submit"
                                                    disabled={
                                                        manualDecisionForm.processing
                                                    }
                                                >
                                                    Catat
                                                </Button>
                                            </form>
                                            <InputError
                                                message={
                                                    manualDecisionForm.errors
                                                        .note
                                                }
                                            />
                                        </section>
                                    )}
                                    {(order.agent_summary ||
                                        order.anomaly_flags.length > 0) && (
                                        <div className="space-y-2 rounded-[8px] border border-border bg-[#F1F5F9]/70 p-3.5 text-xs leading-relaxed text-foreground dark:bg-indigo-950/30">
                                            {order.agent_summary && (
                                                <p className="[overflow-wrap:anywhere] break-words">
                                                    {humanizeTechnicalText(
                                                        order.agent_summary,
                                                    )}
                                                </p>
                                            )}
                                            {order.anomaly_flags.length > 0 && (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {order.anomaly_flags.map(
                                                        (flag) => (
                                                            <AnomalyFlagBadge
                                                                key={flag}
                                                                flag={flag}
                                                            />
                                                        ),
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <AgentLogPanel
                                    title="Catatan Pemrosesan"
                                    variant="detail"
                                    hideHeader
                                    initialSteps={order.agent_steps}
                                    channelName={`orders.${order.id}`}
                                    reloadOnly={['order']}
                                    className="rounded-none border-0"
                                />
                            )}
                        </section>
                    </div>

                    <div className="flex min-w-0 flex-col gap-4">
                        <section className="overflow-hidden rounded-[12px] border border-border bg-card">
                            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
                                <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="font-mono text-base font-bold text-foreground">
                                            {order.order_code}
                                        </p>
                                        <OrderStatusBadge
                                            status={order.status}
                                        />
                                    </div>
                                    <h2 className="text-xs text-muted-foreground">
                                        Rincian Produk & Jumlah Disetujui
                                    </h2>
                                </div>
                                <span className="tabular-data shrink-0 text-xs text-muted-foreground">
                                    {order.items.length} Produk
                                </span>
                            </div>

                            <div className="border-b border-border bg-muted/20 px-5 py-3.5">
                                {order.buyer ? (
                                    <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2">
                                        <div className="min-w-0">
                                            <dt className="text-xs text-muted-foreground">
                                                Nama Pelanggan
                                            </dt>
                                            <dd className="mt-0.5 flex items-center gap-1.5 truncate text-sm font-semibold text-foreground">
                                                <Store
                                                    className="size-3.5 shrink-0 text-muted-foreground"
                                                    aria-hidden="true"
                                                />
                                                <span className="truncate">
                                                    {order.buyer.store_name}
                                                </span>
                                            </dd>
                                        </div>
                                        <div className="min-w-0">
                                            <dt className="text-xs text-muted-foreground">
                                                Pemilik & Kontak
                                            </dt>
                                            <dd className="mt-0.5 truncate text-xs text-foreground">
                                                <span className="font-semibold">
                                                    {order.buyer.owner_name}
                                                </span>{' '}
                                                ·{' '}
                                                <span className="font-mono text-muted-foreground">
                                                    {order.buyer.phone}
                                                </span>
                                            </dd>
                                        </div>
                                        <div className="min-w-0">
                                            <dt className="text-xs text-muted-foreground">
                                                Alamat Pengiriman
                                            </dt>
                                            <dd className="mt-0.5 text-xs leading-relaxed text-foreground">
                                                {order.buyer.address || '-'}
                                            </dd>
                                        </div>
                                        <div className="min-w-0">
                                            <dt className="text-xs text-muted-foreground">
                                                Sumber & Revisi
                                            </dt>
                                            <dd className="mt-0.5 text-xs text-foreground">
                                                <span className="font-semibold">
                                                    {formatSource(order.source)}
                                                </span>
                                                {order.revision > 1 && (
                                                    <span className="ml-1.5 font-mono text-muted-foreground">
                                                        (Rev. {order.revision})
                                                    </span>
                                                )}
                                            </dd>
                                        </div>
                                    </dl>
                                ) : (
                                    <p className="text-xs font-medium text-[#92400E] dark:text-amber-200">
                                        Mitra pembeli belum terdaftar. Silakan
                                        identifikasi atau daftarkan mitra baru
                                        melalui panel Tinjauan Admin.
                                    </p>
                                )}
                            </div>

                            {order.items.length === 0 ? (
                                <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                                    Belum ada item terekstrak untuk pesanan ini.
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[540px] text-left text-sm">
                                        <thead className="border-b border-border bg-muted/30 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                            <tr>
                                                <th className="py-2.5 pr-2 pl-4">
                                                    Kode & Produk
                                                </th>
                                                <th className="px-2 py-2.5 text-center">
                                                    Skor Cocok
                                                </th>
                                                <th className="px-2 py-2.5 text-right">
                                                    Diminta
                                                </th>
                                                <th className="min-w-[84px] px-2 py-2.5 text-right whitespace-nowrap">
                                                    Tersedia
                                                </th>
                                                <th className="px-2 py-2.5 text-center">
                                                    Jumlah Disetujui
                                                </th>
                                                <th className="px-2 py-2.5 text-right">
                                                    Harga Satuan
                                                </th>
                                                <th className="py-2.5 pr-4 pl-2 text-right">
                                                    Subtotal
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border">
                                            {order.items.map((item) => {
                                                const currentQty =
                                                    approvedQtys[item.id] ??
                                                    item.fulfillable_qty;
                                                const lowered =
                                                    isPendingApproval &&
                                                    currentQty <
                                                        item.fulfillable_qty;
                                                const isPartial =
                                                    item.fulfillable_qty <
                                                    item.requested_qty;

                                                return (
                                                    <Fragment key={item.id}>
                                                        <tr>
                                                            <td className="py-3.5 pr-2 pl-4">
                                                                <p className="font-mono text-xs text-muted-foreground">
                                                                    {item.sku ??
                                                                        'BELUM DIPETAKAN'}
                                                                </p>
                                                                <p className="text-sm font-semibold text-foreground">
                                                                    {item.product_name ??
                                                                        item.raw_name}
                                                                    {item.unit
                                                                        ? ` (${item.unit})`
                                                                        : ''}
                                                                </p>
                                                                {item.price_locked && (
                                                                    <PillBadge
                                                                        tone="indigo"
                                                                        className="mt-1 text-xs"
                                                                    >
                                                                        Harga
                                                                        Terkunci
                                                                    </PillBadge>
                                                                )}
                                                            </td>
                                                            <td className="tabular-data px-2 py-3.5 text-center text-xs text-muted-foreground">
                                                                {item.match_score !==
                                                                null
                                                                    ? `${Math.round(item.match_score * 100)}%`
                                                                    : '-'}
                                                            </td>
                                                            <td className="tabular-data px-2 py-3.5 text-right text-xs text-foreground">
                                                                {
                                                                    item.requested_qty
                                                                }
                                                            </td>
                                                            <td className="tabular-data min-w-[84px] px-2 py-3.5 text-right text-xs whitespace-nowrap">
                                                                <span
                                                                    className={cn(
                                                                        'font-semibold',
                                                                        isPartial
                                                                            ? 'text-[#B45309] dark:text-amber-300'
                                                                            : 'text-foreground',
                                                                    )}
                                                                >
                                                                    {
                                                                        item.fulfillable_qty
                                                                    }
                                                                </span>
                                                                {item.backorder_qty >
                                                                    0 && (
                                                                    <span className="block text-xs whitespace-nowrap text-[#92400E] dark:text-amber-300">
                                                                        +
                                                                        {
                                                                            item.backorder_qty
                                                                        }{' '}
                                                                        menyusul
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="px-2 py-3.5 text-center">
                                                                {isPendingApproval &&
                                                                canApprove ? (
                                                                    <div className="inline-flex flex-col items-center gap-1">
                                                                        <div className="inline-flex items-center rounded-[8px] border border-border bg-card focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40">
                                                                            <button
                                                                                type="button"
                                                                                aria-label={`Kurangi jumlah ${item.raw_name}`}
                                                                                disabled={
                                                                                    currentQty <=
                                                                                    0
                                                                                }
                                                                                onClick={() =>
                                                                                    setItemQty(
                                                                                        item,
                                                                                        currentQty -
                                                                                            1,
                                                                                    )
                                                                                }
                                                                                className="flex h-8 w-7 items-center justify-center rounded-l-[7px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
                                                                            >
                                                                                <Minus
                                                                                    className="size-3"
                                                                                    aria-hidden="true"
                                                                                />
                                                                            </button>
                                                                            <input
                                                                                type="number"
                                                                                min={
                                                                                    0
                                                                                }
                                                                                max={
                                                                                    item.fulfillable_qty
                                                                                }
                                                                                aria-label={`Jumlah disetujui untuk ${item.raw_name}`}
                                                                                value={
                                                                                    currentQty
                                                                                }
                                                                                onChange={(
                                                                                    e,
                                                                                ) =>
                                                                                    setItemQty(
                                                                                        item,
                                                                                        Number.parseInt(
                                                                                            e
                                                                                                .target
                                                                                                .value ||
                                                                                                '0',
                                                                                            10,
                                                                                        ) ||
                                                                                            0,
                                                                                    )
                                                                                }
                                                                                className="tabular-data h-8 w-11 [appearance:textfield] border-x border-border bg-transparent text-center text-xs font-semibold text-foreground outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                                                            />
                                                                            <button
                                                                                type="button"
                                                                                aria-label={`Tambah jumlah ${item.raw_name}`}
                                                                                disabled={
                                                                                    currentQty >=
                                                                                    item.fulfillable_qty
                                                                                }
                                                                                onClick={() =>
                                                                                    setItemQty(
                                                                                        item,
                                                                                        currentQty +
                                                                                            1,
                                                                                    )
                                                                                }
                                                                                className="flex h-8 w-7 items-center justify-center rounded-r-[7px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
                                                                            >
                                                                                <Plus
                                                                                    className="size-3"
                                                                                    aria-hidden="true"
                                                                                />
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    <span className="tabular-data text-xs font-semibold text-foreground">
                                                                        {item.approved_qty ??
                                                                            item.fulfillable_qty}
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="tabular-data px-2 py-3.5 text-right text-xs whitespace-nowrap text-muted-foreground">
                                                                {formatRupiah(
                                                                    item.unit_price,
                                                                )}
                                                            </td>
                                                            <td className="tabular-data py-3.5 pr-4 pl-2 text-right text-xs font-semibold whitespace-nowrap text-foreground">
                                                                {formatRupiah(
                                                                    currentQty *
                                                                        item.unit_price,
                                                                )}
                                                            </td>
                                                        </tr>
                                                        {lowered && (
                                                            <tr className="bg-[#FFFBEB]/60 dark:bg-amber-950/20">
                                                                <td
                                                                    colSpan={7}
                                                                    className="px-5 py-2.5"
                                                                >
                                                                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                                                                        <label
                                                                            htmlFor={`adjust-reason-${item.id}`}
                                                                            className="shrink-0 text-xs font-medium text-[#92400E] dark:text-amber-200"
                                                                        >
                                                                            Alasan
                                                                            penurunan{' '}
                                                                            <span className="font-semibold">
                                                                                {item.product_name ??
                                                                                    item.raw_name}
                                                                            </span>
                                                                            :
                                                                        </label>
                                                                        <Input
                                                                            id={`adjust-reason-${item.id}`}
                                                                            required
                                                                            placeholder="Alasan penurunan kuantitas (wajib diisi)"
                                                                            value={
                                                                                adjustReasons[
                                                                                    item
                                                                                        .id
                                                                                ] ??
                                                                                ''
                                                                            }
                                                                            onChange={(
                                                                                e,
                                                                            ) =>
                                                                                setAdjustReasons(
                                                                                    {
                                                                                        ...adjustReasons,
                                                                                        [item.id]:
                                                                                            e
                                                                                                .target
                                                                                                .value,
                                                                                    },
                                                                                )
                                                                            }
                                                                            className="h-8 flex-1 bg-card text-xs"
                                                                        />
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </Fragment>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/15 px-5 py-3.5">
                                <p className="max-w-xs text-xs text-muted-foreground">
                                    {order.status === 'SHIPPED'
                                        ? 'Stok fisik telah dipotong otomatis saat pesanan dikirim.'
                                        : order.status === 'PAID'
                                          ? 'Pembayaran lunas. Stok dikunci tetap dan akan dipotong saat pesanan ditandai dikirim.'
                                          : 'Stok sudah dipesan sementara, stok fisik di gudang belum dipotong.'}
                                </p>
                                <div className="text-right">
                                    <span className="mr-2 text-sm font-semibold text-foreground">
                                        Total Pesanan:
                                    </span>
                                    <span className="tabular-data text-base font-bold text-foreground">
                                        {formatRupiah(liveGrandTotal)}
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-4 border-t border-border p-5">
                                <OrderStatusFlow
                                    order={order}
                                    canApprove={canApprove}
                                />

                                {isPendingApproval && (
                                    <div className="space-y-3 border-t border-border pt-4">
                                        <div className="space-y-1.5">
                                            <Label
                                                htmlFor="manager-decision-note"
                                                className="text-xs font-semibold text-foreground"
                                            >
                                                Catatan Keputusan Manajer
                                            </Label>
                                            <Textarea
                                                id="manager-decision-note"
                                                rows={2}
                                                value={managerNote}
                                                onChange={(e) =>
                                                    setManagerNote(
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Wajib diisi jika menurunkan jumlah atau menolak pesanan."
                                                className="rounded-[8px] text-xs"
                                            />
                                        </div>

                                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                disabled={!canApprove}
                                                onClick={() => {
                                                    if (
                                                        !rejectReason &&
                                                        managerNote.trim()
                                                    ) {
                                                        setRejectReason(
                                                            managerNote.trim(),
                                                        );
                                                    }
                                                    setRejectOpen(true);
                                                }}
                                                className="h-9 rounded-[8px] text-xs font-medium"
                                            >
                                                Tolak Pesanan
                                            </Button>

                                            <div className="flex flex-col items-end gap-1">
                                                <Button
                                                    type="button"
                                                    disabled={
                                                        !canApprove || approving
                                                    }
                                                    onClick={handleApprove}
                                                    className="h-9 rounded-[8px] bg-[#312E81] px-4 text-xs font-medium text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground"
                                                >
                                                    {approving ? (
                                                        <Spinner />
                                                    ) : (
                                                        <Check
                                                            className="size-3.5"
                                                            aria-hidden="true"
                                                        />
                                                    )}
                                                    Setujui & Proses Pesanan
                                                </Button>
                                                <span className="text-right text-xs text-muted-foreground">
                                                    {canApprove
                                                        ? 'Stok dikunci, invoice PDF & tautan bayar Midtrans dikirim.'
                                                        : 'Hanya akun Manajer yang dapat menyetujui atau menolak pesanan.'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                            {order.invoice && (
                                <div className="border-t border-border px-5 py-4 text-sm">
                                    <h2 className="text-base font-semibold text-foreground">
                                        Informasi Invoice & Pembayaran
                                    </h2>
                                    <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                                        <div>
                                            <dt className="text-xs text-muted-foreground">
                                                No. Invoice
                                            </dt>
                                            <dd className="font-mono text-xs font-semibold">
                                                {order.invoice.invoice_no}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-xs text-muted-foreground">
                                                Status
                                            </dt>
                                            <dd>
                                                <PillBadge
                                                    tone={
                                                        order.invoice.status ===
                                                        'PAID'
                                                            ? 'emerald'
                                                            : order.invoice
                                                                    .status ===
                                                                'EXPIRED'
                                                              ? 'rose'
                                                              : 'amber'
                                                    }
                                                >
                                                    {formatInvoiceStatus(
                                                        order.invoice.status,
                                                    )}
                                                </PillBadge>
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-xs text-muted-foreground">
                                                Nominal
                                            </dt>
                                            <dd className="tabular-data text-xs font-semibold text-foreground">
                                                {formatRupiah(
                                                    order.invoice.amount,
                                                )}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-xs text-muted-foreground">
                                                Tautan Bayar
                                            </dt>
                                            <dd>
                                                {order.invoice.payment_url ? (
                                                    <a
                                                        href={
                                                            order.invoice
                                                                .payment_url
                                                        }
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                                    >
                                                        Buka Midtrans
                                                        <ExternalLink
                                                            className="size-3"
                                                            aria-hidden="true"
                                                        />
                                                    </a>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">
                                                        -
                                                    </span>
                                                )}
                                            </dd>
                                        </div>
                                    </dl>
                                </div>
                            )}
                        </section>
                    </div>
                </div>
            </div>

            <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Tolak Pesanan {order.order_code}
                        </DialogTitle>
                        <DialogDescription>
                            Reservasi stok akan dilepas. Alasan internal wajib
                            diisi dan hanya dicatat pada audit log (tidak
                            dikirim ke pembeli).
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleReject} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="reject-reason">
                                Alasan Internal Penolakan
                            </Label>
                            <Textarea
                                id="reject-reason"
                                required
                                rows={3}
                                value={rejectReason}
                                onChange={(e) =>
                                    setRejectReason(e.target.value)
                                }
                                placeholder="Tuliskan alasan penolakan untuk catatan internal..."
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setRejectOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={rejecting || !rejectReason.trim()}
                            >
                                {rejecting && <Spinner />}
                                Konfirmasi Tolak
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Batalkan Pesanan {order.order_code}
                        </DialogTitle>
                        <DialogDescription>
                            Reservasi stok sementara (jika ada) akan dilepas dan
                            pembeli akan diberi tahu bahwa pesanan dibatalkan.
                            Catatan alasan hanya disimpan untuk audit internal.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleCancel} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="cancel-reason">
                                Alasan Pembatalan
                            </Label>
                            <Textarea
                                id="cancel-reason"
                                required
                                rows={3}
                                value={cancelReason}
                                onChange={(e) =>
                                    setCancelReason(e.target.value)
                                }
                                placeholder="Contoh: Produk tidak tersedia dan pembeli menolak alternatif."
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setCancelOpen(false)}
                            >
                                Kembali
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={cancelling || !cancelReason.trim()}
                            >
                                {cancelling && <Spinner />}
                                Konfirmasi Batalkan
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}

OrderShow.layout = {
    breadcrumbs,
};
