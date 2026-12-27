import { cn } from '@/lib/utils';

type Tone = 'amber' | 'indigo' | 'emerald' | 'rose' | 'slate';

const TONE_CLASSES: Record<Tone, string> = {
    amber: 'bg-[#FFFBEB] text-[#78350F] border-[#FDE68A] dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700',
    indigo: 'bg-[#EEF2FF] text-[#1E1B4B] border-[#C7D2FE] dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-700',
    emerald:
        'bg-[#ECFDF5] text-[#064E3B] border-[#A7F3D0] dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700',
    rose: 'bg-[#FFF1F2] text-[#881337] border-[#FECDD3] dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700',
    slate: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
};

const ORDER_STATUS_META: Record<string, { label: string; tone: Tone }> = {
    RECEIVED: { label: 'Diterima', tone: 'indigo' },
    PROCESSING: { label: 'Diproses AI', tone: 'indigo' },
    NEEDS_REVIEW: { label: 'Perlu Tinjauan', tone: 'amber' },
    AGENT_FAILED: { label: 'Agen Gagal', tone: 'rose' },
    AWAITING_BUYER: { label: 'Menunggu Pembeli', tone: 'amber' },
    PENDING_APPROVAL: { label: 'Menunggu Persetujuan', tone: 'amber' },
    AWAITING_PAYMENT: { label: 'Menunggu Pembayaran', tone: 'amber' },
    PAID: { label: 'Lunas', tone: 'emerald' },
    SHIPPED: { label: 'Dikirim', tone: 'emerald' },
    REJECTED: { label: 'Ditolak', tone: 'rose' },
    CANCELLED: { label: 'Dibatalkan', tone: 'rose' },
    EXPIRED: { label: 'Kedaluwarsa', tone: 'rose' },
    WAITING_STOCK: { label: 'Menunggu Stok', tone: 'indigo' },
};

const FLAG_META: Record<string, { label: string; tone: Tone }> = {
    PARTIAL_STOCK: { label: 'Stok Sebagian', tone: 'amber' },
    OUT_OF_STOCK: { label: 'Stok Habis', tone: 'rose' },
    UNMAPPED_SKU: { label: 'SKU Belum Terpetakan', tone: 'rose' },
    LOW_CONFIDENCE_MATCH: { label: 'Kecocokan Rendah', tone: 'amber' },
    UNKNOWN_BUYER: { label: 'Pembeli Baru', tone: 'rose' },
    DUPLICATE_ORDER: { label: 'Potensi Duplikat', tone: 'amber' },
    QTY_OUTLIER: { label: 'Jumlah Tidak Wajar', tone: 'amber' },
};

const SOURCE_LABELS: Record<string, string> = {
    WA_WEBHOOK: 'WhatsApp',
    SIMULATOR: 'Simulator',
    UPLOAD: 'Unggah PO',
    PASTE: 'Tempel Teks',
};

export function PillBadge({
    tone,
    children,
    className,
}: {
    tone: Tone;
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <span
            className={cn(
                'inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
                TONE_CLASSES[tone],
                className,
            )}
        >
            {children}
        </span>
    );
}

export function OrderStatusBadge({ status }: { status: string }) {
    const meta = ORDER_STATUS_META[status] ?? {
        label: status,
        tone: 'slate' as Tone,
    };

    return <PillBadge tone={meta.tone}>{meta.label}</PillBadge>;
}

export function AnomalyFlagBadge({ flag }: { flag: string }) {
    const meta = FLAG_META[flag] ?? { label: flag, tone: 'amber' as Tone };

    return <PillBadge tone={meta.tone}>{meta.label}</PillBadge>;
}

export function ToolTierBadge({ tier }: { tier: string | null }) {
    if (!tier) {
        return null;
    }

    const tone: Tone =
        tier === 'EXECUTE' ? 'emerald' : tier === 'DRAFT' ? 'amber' : 'indigo';
    const label =
        tier === 'EXECUTE' ? 'EXECUTE' : tier === 'DRAFT' ? 'DRAFT' : 'READ';

    return (
        <PillBadge tone={tone} className="font-mono text-[11px]">
            {label}
        </PillBadge>
    );
}

export function SourceBadge({ source }: { source: string }) {
    return (
        <PillBadge
            tone={source === 'SIMULATOR' ? 'indigo' : 'slate'}
            className="text-[11px]"
        >
            {SOURCE_LABELS[source] ?? source}
        </PillBadge>
    );
}

export function ChannelBadge({ channel }: { channel: string }) {
    return (
        <PillBadge tone={channel === 'SIMULATOR' ? 'indigo' : 'emerald'}>
            {channel === 'SIMULATOR' ? 'Simulator' : 'WhatsApp'}
        </PillBadge>
    );
}
