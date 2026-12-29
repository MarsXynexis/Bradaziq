import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Download,
    ExternalLink,
    RefreshCw,
    Truck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AgentLogPanel } from '@/components/erp/agent-log-panel';
import {
    AnomalyFlagBadge,
    OrderStatusBadge,
    PillBadge,
    SourceBadge,
} from '@/components/erp/status-badge';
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
import { Spinner } from '@/components/ui/spinner';
import { formatDateTime, formatRupiah } from '@/lib/format';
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
    { title: 'Incoming Orders', href: '/orders' },
    { title: 'Detail & Persetujuan SO', href: '#' },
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
    const [approving, setApproving] = useState(false);
    const [rejectOpen, setRejectOpen] = useState(false);
    const [rejectReason, setRejectReason] = useState('');
    const [rejecting, setRejecting] = useState(false);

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

    const isPendingApproval = order.status === 'PENDING_APPROVAL';
    const isNeedsReview = order.status === 'NEEDS_REVIEW';
    const isAwaitingBuyer = order.status === 'AWAITING_BUYER';
    const isAwaitingPayment = order.status === 'AWAITING_PAYMENT';
    const isPaid = order.status === 'PAID';
    const isFailed = order.status === 'AGENT_FAILED';

    const liveGrandTotal = order.items.reduce((sum, item) => {
        const qty = isPendingApproval
            ? (approvedQtys[item.id] ?? item.fulfillable_qty)
            : (item.approved_qty ?? item.fulfillable_qty);
        return sum + qty * item.unit_price;
    }, 0);

    const handleApprove = () => {
        setApproving(true);
        router.post(
            `/orders/${order.id}/approve`,
            {
                approved_quantities: approvedQtys,
                adjust_reasons: adjustReasons,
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
            <Head title={`${order.order_code} - Detail SO`} />

            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                        <Link
                            href="/orders"
                            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                        >
                            <ArrowLeft
                                className="size-3.5"
                                aria-hidden="true"
                            />
                            Kembali ke Incoming Orders
                        </Link>
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="font-mono text-2xl font-bold text-foreground">
                                {order.order_code}
                            </h1>
                            <OrderStatusBadge status={order.status} />
                            <SourceBadge source={order.source} />
                            <span className="font-mono text-xs text-muted-foreground">
                                Rev. {order.revision}
                            </span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {order.buyer
                                ? `${order.buyer.store_name} (${order.buyer.phone})`
                                : 'Mitra pembeli belum terdaftar'}{' '}
                            | Masuk {formatDateTime(order.created_at)}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {order.invoice?.pdf_url && (
                            <Button asChild variant="outline" size="sm">
                                <a
                                    href={order.invoice.pdf_url}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <Download
                                        className="size-4"
                                        aria-hidden="true"
                                    />
                                    PDF Invoice
                                </a>
                            </Button>
                        )}
                        {order.delivery_order?.pdf_url && (
                            <Button asChild variant="outline" size="sm">
                                <a
                                    href={order.delivery_order.pdf_url}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <Download
                                        className="size-4"
                                        aria-hidden="true"
                                    />
                                    PDF DO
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
                            >
                                <RefreshCw
                                    className="size-4"
                                    aria-hidden="true"
                                />
                                Jalankan Ulang Agen
                            </Button>
                        )}
                        {isAwaitingPayment && canSimulatePayment && (
                            <Button
                                type="button"
                                size="sm"
                                onClick={handleSimulatePayment}
                            >
                                Simulasikan Pembayaran Lunas (DEMO)
                            </Button>
                        )}
                        {isPaid && (
                            <Button
                                type="button"
                                size="sm"
                                onClick={handleShip}
                            >
                                <Truck className="size-4" aria-hidden="true" />
                                Tandai Dikirim
                            </Button>
                        )}
                    </div>
                </div>

                {order.anomaly_flags.length > 0 && (
                    <section
                        aria-label="Peringatan anomali pesanan"
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-sm text-[#78350F] dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
                    >
                        <AlertTriangle
                            className="size-4 shrink-0 text-[#D97706]"
                            aria-hidden="true"
                        />
                        <span className="font-medium">Flag terdeteksi:</span>
                        {order.anomaly_flags.map((flag) => (
                            <AnomalyFlagBadge key={flag} flag={flag} />
                        ))}
                    </section>
                )}

                <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.35fr_0.65fr]">
                    <div className="flex min-w-0 flex-col gap-5">
                        <section className="rounded-lg border border-border bg-card p-4">
                            <h2 className="text-[15px] font-medium text-foreground">
                                Pesan / Dokumen Asli & Ringkasan Asisten AI
                            </h2>

                            {order.raw_text && (
                                <blockquote className="mt-3 rounded-md border border-border bg-muted/40 p-3 text-sm whitespace-pre-line text-foreground">
                                    {order.raw_text}
                                </blockquote>
                            )}

                            {order.raw_file_url && (
                                <div className="mt-3 rounded-md border border-border p-3">
                                    <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                                        <span>Lampiran PO Asli</span>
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
                                            alt={`Lampiran PO ${order.order_code}`}
                                            className="max-h-72 w-auto rounded border border-border object-contain"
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

                            {order.agent_summary && (
                                <div className="mt-3 rounded-md border border-[#C7D2FE] bg-[#EEF2FF] p-3 text-sm leading-relaxed text-[#1E1B4B] dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-100">
                                    <p className="mb-1 text-xs font-semibold">
                                        Ringkasan Asisten AI
                                    </p>
                                    <p>{order.agent_summary}</p>
                                </div>
                            )}

                            {(order.parent_order ||
                                order.backorders.length > 0 ||
                                order.buyer_decision) && (
                                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                                    {order.buyer_decision && (
                                        <PillBadge tone="emerald">
                                            Keputusan Pembeli:{' '}
                                            {order.buyer_decision} (
                                            {order.buyer_decision_source})
                                        </PillBadge>
                                    )}
                                    {order.parent_order && (
                                        <Link
                                            href={`/orders/${order.parent_order.id}`}
                                            className="inline-flex items-center rounded-md border border-[#C7D2FE] bg-[#EEF2FF] px-2.5 py-1 font-mono text-[#1E1B4B] hover:underline"
                                        >
                                            Induk:{' '}
                                            {order.parent_order.order_code}
                                        </Link>
                                    )}
                                    {order.backorders.map((bo) => (
                                        <Link
                                            key={bo.id}
                                            href={`/orders/${bo.id}`}
                                            className="inline-flex items-center rounded-md border border-[#C7D2FE] bg-[#EEF2FF] px-2.5 py-1 font-mono text-[#1E1B4B] hover:underline"
                                        >
                                            Backorder: {bo.order_code} (
                                            {bo.status})
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </section>

                        {isNeedsReview && (
                            <section className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB]/60 p-4 dark:border-amber-800 dark:bg-amber-950/20">
                                <h2 className="text-[15px] font-semibold text-[#78350F] dark:text-amber-200">
                                    Selesaikan Tinjauan Admin (NEEDS_REVIEW)
                                </h2>
                                <p className="mt-1 text-xs text-[#78350F]/90 dark:text-amber-200/90">
                                    Petakan SKU yang belum pasti atau daftarkan
                                    mitra baru. Sistem otomatis menyimpan alias
                                    baru (learnAlias) dan melanjutkan agen.
                                </p>

                                <form
                                    onSubmit={handleResolve}
                                    className="mt-4 space-y-4"
                                >
                                    {!order.buyer && (
                                        <div className="space-y-3 rounded-md border border-border bg-card p-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <Label>
                                                    Identifikasi Mitra Pembeli
                                                </Label>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setRegisterNewBuyer(
                                                            (v) => !v,
                                                        )
                                                    }
                                                    className="text-xs font-medium text-primary hover:underline"
                                                >
                                                    {registerNewBuyer
                                                        ? 'Pilih Mitra Terdaftar'
                                                        : 'Daftarkan Mitra Baru'}
                                                </button>
                                            </div>
                                            {!registerNewBuyer ? (
                                                <select
                                                    value={resolveBuyerId}
                                                    onChange={(e) =>
                                                        setResolveBuyerId(
                                                            e.target.value,
                                                        )
                                                    }
                                                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                                                >
                                                    <option value="">
                                                        Pilih mitra...
                                                    </option>
                                                    {buyers.map((b) => (
                                                        <option
                                                            key={b.id}
                                                            value={b.id}
                                                        >
                                                            {b.store_name} (
                                                            {b.phone})
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : (
                                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                                    <Input
                                                        required
                                                        placeholder="Nama Toko"
                                                        value={
                                                            newBuyer.store_name
                                                        }
                                                        onChange={(e) =>
                                                            setNewBuyer({
                                                                ...newBuyer,
                                                                store_name:
                                                                    e.target
                                                                        .value,
                                                            })
                                                        }
                                                    />
                                                    <Input
                                                        required
                                                        placeholder="Nama Pemilik"
                                                        value={
                                                            newBuyer.owner_name
                                                        }
                                                        onChange={(e) =>
                                                            setNewBuyer({
                                                                ...newBuyer,
                                                                owner_name:
                                                                    e.target
                                                                        .value,
                                                            })
                                                        }
                                                    />
                                                    <Input
                                                        required
                                                        placeholder="Nomor WA (+62...)"
                                                        value={newBuyer.phone}
                                                        onChange={(e) =>
                                                            setNewBuyer({
                                                                ...newBuyer,
                                                                phone: e.target
                                                                    .value,
                                                            })
                                                        }
                                                    />
                                                    <Input
                                                        placeholder="Alamat"
                                                        value={newBuyer.address}
                                                        onChange={(e) =>
                                                            setNewBuyer({
                                                                ...newBuyer,
                                                                address:
                                                                    e.target
                                                                        .value,
                                                            })
                                                        }
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {order.items
                                        .filter((item) => !item.product_id)
                                        .map((item) => (
                                            <div
                                                key={item.id}
                                                className="space-y-1.5 rounded-md border border-border bg-card p-3"
                                            >
                                                <Label
                                                    htmlFor={`map-${item.id}`}
                                                >
                                                    Petakan item:{' '}
                                                    <span className="font-mono">
                                                        {item.raw_name}
                                                    </span>{' '}
                                                    ({item.requested_qty}{' '}
                                                    {item.raw_unit ?? 'unit'})
                                                </Label>
                                                {item.match_candidates.length >
                                                    0 && (
                                                    <p className="text-xs text-muted-foreground">
                                                        Kandidat AI:{' '}
                                                        {item.match_candidates
                                                            .map(
                                                                (c) =>
                                                                    `${c.sku} (${Math.round(c.score * 100)}%)`,
                                                            )
                                                            .join(', ')}
                                                    </p>
                                                )}
                                                <select
                                                    id={`map-${item.id}`}
                                                    value={
                                                        itemMappings[item.id] ??
                                                        ''
                                                    }
                                                    onChange={(e) =>
                                                        setItemMappings({
                                                            ...itemMappings,
                                                            [item.id]:
                                                                e.target.value,
                                                        })
                                                    }
                                                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                                                >
                                                    {products.map((p) => (
                                                        <option
                                                            key={p.id}
                                                            value={p.id}
                                                        >
                                                            {p.sku} - {p.name} (
                                                            {p.unit})
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        ))}

                                    <Button type="submit" disabled={resolving}>
                                        {resolving && <Spinner />}
                                        Simpan & Lanjutkan Agen
                                    </Button>
                                </form>
                            </section>
                        )}

                        {isAwaitingBuyer && (
                            <section className="rounded-lg border border-border bg-card p-4">
                                <h2 className="text-[15px] font-medium text-foreground">
                                    Catat Keputusan Pembeli Manual
                                </h2>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    Gunakan form ini jika pembeli mengonfirmasi
                                    melalui telepon atau di luar WhatsApp.
                                </p>
                                <form
                                    onSubmit={handleManualDecision}
                                    className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[200px_1fr_auto]"
                                >
                                    <select
                                        aria-label="Keputusan pembeli"
                                        value={manualDecisionForm.data.decision}
                                        onChange={(e) =>
                                            manualDecisionForm.setData(
                                                'decision',
                                                e.target.value,
                                            )
                                        }
                                        className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                                    >
                                        <option value="CONFIRM">
                                            Konfirmasi Semua
                                        </option>
                                        <option value="BACKORDER_REST">
                                            Kirim + Backorder
                                        </option>
                                        <option value="CANCEL_REST">
                                            Kirim + Batal Sisa
                                        </option>
                                        <option value="CANCEL_ALL">
                                            Batalkan Semua
                                        </option>
                                    </select>
                                    <Input
                                        required
                                        placeholder="Catatan wajib (mis. dikonfirmasi via telepon 10.15)"
                                        value={manualDecisionForm.data.note}
                                        onChange={(e) =>
                                            manualDecisionForm.setData(
                                                'note',
                                                e.target.value,
                                            )
                                        }
                                    />
                                    <Button
                                        type="submit"
                                        disabled={manualDecisionForm.processing}
                                    >
                                        Catat
                                    </Button>
                                </form>
                                <InputError
                                    message={manualDecisionForm.errors.note}
                                />
                            </section>
                        )}

                        <section className="rounded-lg border border-border bg-card">
                            <div className="flex items-center justify-between border-b border-border px-4 py-3">
                                <h2 className="text-[15px] font-medium text-foreground">
                                    Rincian Item & Kuantitas Disetujui
                                </h2>
                                <span className="font-mono text-xs text-muted-foreground">
                                    {order.items.length} baris
                                </span>
                            </div>

                            {order.items.length === 0 ? (
                                <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                                    Belum ada item terekstrak untuk pesanan ini.
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[540px] text-left text-sm">
                                        <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                                            <tr>
                                                <th className="py-2.5 pr-2.5 pl-4">
                                                    SKU & Produk
                                                </th>
                                                <th className="px-2.5 py-2.5 text-center">
                                                    Skor
                                                </th>
                                                <th className="px-2.5 py-2.5 text-right">
                                                    Diminta
                                                </th>
                                                <th className="px-2.5 py-2.5 text-right">
                                                    Alokasi
                                                </th>
                                                <th className="px-2.5 py-2.5 text-right">
                                                    Disetujui
                                                </th>
                                                <th className="px-2.5 py-2.5 text-right">
                                                    Harga
                                                </th>
                                                <th className="py-2.5 pr-4 pl-2.5 text-right">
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

                                                return (
                                                    <tr key={item.id}>
                                                        <td className="py-2.5 pr-2.5 pl-4">
                                                            <p className="font-mono text-xs font-semibold text-foreground">
                                                                {item.sku ??
                                                                    'UNMAPPED'}
                                                            </p>
                                                            <p className="text-sm text-foreground">
                                                                {item.product_name ??
                                                                    item.raw_name}
                                                            </p>
                                                            {item.price_locked && (
                                                                <PillBadge
                                                                    tone="indigo"
                                                                    className="mt-1 text-[10px]"
                                                                >
                                                                    Harga
                                                                    Terkunci
                                                                </PillBadge>
                                                            )}
                                                            {lowered && (
                                                                <Input
                                                                    required
                                                                    placeholder="Alasan penurunan kuantitas (wajib)"
                                                                    value={
                                                                        adjustReasons[
                                                                            item
                                                                                .id
                                                                        ] ?? ''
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
                                                                    className="mt-2 h-8 text-xs"
                                                                />
                                                            )}
                                                        </td>
                                                        <td className="tabular-data px-2.5 py-2.5 text-center text-xs whitespace-nowrap">
                                                            {item.match_score !==
                                                            null
                                                                ? `${Math.round(item.match_score * 100)}%`
                                                                : '-'}
                                                        </td>
                                                        <td className="tabular-data px-2.5 py-2.5 text-right whitespace-nowrap">
                                                            {item.requested_qty}
                                                        </td>
                                                        <td className="tabular-data px-2.5 py-2.5 text-right text-xs whitespace-nowrap">
                                                            <span className="block text-foreground">
                                                                {
                                                                    item.fulfillable_qty
                                                                }{' '}
                                                                {item.unit ??
                                                                    ''}
                                                            </span>
                                                            {item.backorder_qty >
                                                                0 && (
                                                                <span className="text-[#78350F] dark:text-amber-300">
                                                                    Backorder:{' '}
                                                                    {
                                                                        item.backorder_qty
                                                                    }
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-2.5 py-2.5 text-right">
                                                            {isPendingApproval &&
                                                            canApprove ? (
                                                                <Input
                                                                    type="number"
                                                                    min={0}
                                                                    max={
                                                                        item.fulfillable_qty
                                                                    }
                                                                    aria-label={`Jumlah disetujui untuk ${item.raw_name}`}
                                                                    value={
                                                                        currentQty
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) => {
                                                                        const parsed =
                                                                            Math.max(
                                                                                0,
                                                                                Math.min(
                                                                                    item.fulfillable_qty,
                                                                                    Number.parseInt(
                                                                                        e
                                                                                            .target
                                                                                            .value ||
                                                                                            '0',
                                                                                        10,
                                                                                    ) ||
                                                                                        0,
                                                                                ),
                                                                            );
                                                                        setApprovedQtys(
                                                                            {
                                                                                ...approvedQtys,
                                                                                [item.id]:
                                                                                    parsed,
                                                                            },
                                                                        );
                                                                    }}
                                                                    className="tabular-data ml-auto h-9 w-20 text-right"
                                                                />
                                                            ) : (
                                                                <span className="tabular-data font-medium whitespace-nowrap">
                                                                    {item.approved_qty ??
                                                                        item.fulfillable_qty}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="tabular-data px-2.5 py-2.5 text-right text-xs whitespace-nowrap">
                                                            {formatRupiah(
                                                                item.unit_price,
                                                            )}
                                                        </td>
                                                        <td className="tabular-data py-2.5 pr-4 pl-2.5 text-right font-medium whitespace-nowrap">
                                                            {formatRupiah(
                                                                currentQty *
                                                                    item.unit_price,
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-4 py-3">
                                <p className="text-xs text-muted-foreground">
                                    {order.status === 'PAID' ||
                                    order.status === 'SHIPPED'
                                        ? 'Stok fisik telah dipotong atomik saat pembayaran lunas.'
                                        : 'Stok fisik di gudang belum dipotong sampai pembayaran lunas.'}
                                </p>
                                <div className="text-right">
                                    <span className="mr-2 text-xs text-muted-foreground">
                                        Grand Total:
                                    </span>
                                    <span className="tabular-data text-lg font-bold text-foreground">
                                        {formatRupiah(liveGrandTotal)}
                                    </span>
                                </div>
                            </div>
                        </section>

                        {isPendingApproval && (
                            <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
                                <div>
                                    <h2 className="text-[15px] font-medium text-foreground">
                                        Keputusan Persetujuan Manajer (HITL)
                                    </h2>
                                    <p className="text-xs text-muted-foreground">
                                        {canApprove
                                            ? 'Menyetujui akan mengunci stok (hard reserve), menerbitkan invoice PDF, dan membuat tautan pembayaran.'
                                            : 'Butuh persetujuan Manajer. Akun Admin tidak dapat menyetujui atau menolak pesanan.'}
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        disabled={!canApprove}
                                        onClick={() => setRejectOpen(true)}
                                    >
                                        Tolak Pesanan
                                    </Button>
                                    <Button
                                        type="button"
                                        disabled={!canApprove || approving}
                                        onClick={handleApprove}
                                        className="bg-[#059669] text-white hover:bg-[#047857]"
                                    >
                                        {approving && <Spinner />}
                                        Approve & Eksekusi
                                    </Button>
                                </div>
                            </section>
                        )}

                        {order.invoice && (
                            <section className="rounded-lg border border-border bg-card p-4 text-sm">
                                <h2 className="text-[15px] font-medium text-foreground">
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
                                                {order.invoice.status}
                                            </PillBadge>
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-xs text-muted-foreground">
                                            Nominal
                                        </dt>
                                        <dd className="tabular-data font-medium">
                                            {formatRupiah(order.invoice.amount)}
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
                            </section>
                        )}

                        {order.wa_messages.length > 0 && (
                            <section className="rounded-lg border border-border bg-card p-4">
                                <h2 className="text-[15px] font-medium text-foreground">
                                    Pratinjau Pesan WhatsApp
                                </h2>
                                <ul className="mt-3 space-y-2.5">
                                    {order.wa_messages.map((msg) => (
                                        <li
                                            key={msg.id}
                                            className="rounded-md border border-border bg-muted/30 p-3 text-xs"
                                        >
                                            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                                <span className="font-semibold text-foreground">
                                                    {msg.direction === 'IN'
                                                        ? 'Masuk (Pembeli)'
                                                        : 'Keluar (Sistem)'}
                                                </span>
                                                <div className="flex items-center gap-2">
                                                    <PillBadge
                                                        tone={
                                                            msg.status ===
                                                            'FALLBACK'
                                                                ? 'amber'
                                                                : 'slate'
                                                        }
                                                    >
                                                        {msg.status}
                                                    </PillBadge>
                                                    <span className="text-muted-foreground">
                                                        {formatDateTime(
                                                            msg.created_at,
                                                        )}
                                                    </span>
                                                </div>
                                            </div>
                                            <p className="whitespace-pre-line text-foreground/90">
                                                {msg.body}
                                            </p>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </div>

                    <AgentLogPanel
                        title="Catatan Kerja Asisten AI"
                        initialSteps={order.agent_steps}
                        channelName={`orders.${order.id}`}
                        reloadOnly={['order']}
                    />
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
                            <textarea
                                id="reject-reason"
                                required
                                rows={3}
                                value={rejectReason}
                                onChange={(e) =>
                                    setRejectReason(e.target.value)
                                }
                                placeholder="Tuliskan alasan penolakan untuk catatan internal..."
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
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
        </>
    );
}

OrderShow.layout = {
    breadcrumbs,
};
