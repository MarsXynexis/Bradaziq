import {
    Ban,
    Bot,
    CircleAlert,
    CircleCheck,
    CircleHelp,
    CircleMinus,
    CircleX,
    ClipboardPaste,
    Clock,
    Copy,
    CreditCard,
    Eye,
    Hourglass,
    Inbox,
    Info,
    LoaderCircle,
    MessageCircle,
    MessageSquare,
    PackageX,
    Pencil,
    TrendingUp,
    TriangleAlert,
    Truck,
    Upload,
    UserPlus,
    Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { humanizeIdentifier } from '@/lib/labels';

type Tone = 'amber' | 'indigo' | 'emerald' | 'rose' | 'slate';
type IconComponent = typeof Info;

const TONE_ICONS: Record<Tone, IconComponent> = {
    emerald: CircleCheck,
    amber: TriangleAlert,
    rose: CircleX,
    indigo: Info,
    slate: CircleMinus,
};

const ORDER_STATUS_META: Record<
    string,
    { label: string; tone: Tone; icon: IconComponent }
> = {
    RECEIVED: { label: 'Diterima', tone: 'indigo', icon: Inbox },
    PROCESSING: { label: 'Diproses', tone: 'indigo', icon: LoaderCircle },
    NEEDS_REVIEW: {
        label: 'Perlu Tinjauan',
        tone: 'amber',
        icon: CircleAlert,
    },
    AGENT_FAILED: { label: 'Gagal Proses', tone: 'rose', icon: CircleX },
    AWAITING_BUYER: {
        label: 'Menunggu Pembeli',
        tone: 'amber',
        icon: MessageSquare,
    },
    PENDING_APPROVAL: {
        label: 'Menunggu Persetujuan',
        tone: 'amber',
        icon: Clock,
    },
    AWAITING_PAYMENT: {
        label: 'Menunggu Pembayaran',
        tone: 'amber',
        icon: CreditCard,
    },
    PAID: { label: 'Lunas', tone: 'emerald', icon: CircleCheck },
    SHIPPED: { label: 'Dikirim', tone: 'emerald', icon: Truck },
    REJECTED: { label: 'Ditolak', tone: 'rose', icon: Ban },
    CANCELLED: { label: 'Dibatalkan', tone: 'rose', icon: CircleX },
    EXPIRED: { label: 'Kedaluwarsa', tone: 'rose', icon: Clock },
    WAITING_STOCK: {
        label: 'Menunggu Stok',
        tone: 'amber',
        icon: Hourglass,
    },
};

const FLAG_META: Record<
    string,
    { label: string; tone: Tone; icon: IconComponent }
> = {
    PARTIAL_STOCK: {
        label: 'Stok Kurang dari Permintaan',
        tone: 'amber',
        icon: TriangleAlert,
    },
    OUT_OF_STOCK: { label: 'Stok Habis', tone: 'rose', icon: PackageX },
    UNMAPPED_SKU: {
        label: 'Produk Belum Cocok',
        tone: 'amber',
        icon: CircleHelp,
    },
    LOW_CONFIDENCE_MATCH: {
        label: 'Kecocokan Rendah',
        tone: 'amber',
        icon: TriangleAlert,
    },
    UNKNOWN_BUYER: { label: 'Pembeli Baru', tone: 'rose', icon: UserPlus },
    DUPLICATE_ORDER: {
        label: 'Potensi Duplikat',
        tone: 'amber',
        icon: Copy,
    },
    QTY_OUTLIER: {
        label: 'Jumlah Tidak Wajar',
        tone: 'rose',
        icon: TrendingUp,
    },
};

const SOURCE_META: Record<string, { label: string; icon: IconComponent }> = {
    WA_WEBHOOK: { label: 'WhatsApp', icon: MessageCircle },
    SIMULATOR: { label: 'Simulator', icon: Bot },
    UPLOAD: { label: 'Unggah Nota', icon: Upload },
    PASTE: { label: 'Tempel Teks', icon: ClipboardPaste },
};

export function PillBadge({
    tone,
    children,
    className,
    showIcon = true,
    icon,
}: {
    tone: Tone;
    children: React.ReactNode;
    className?: string;
    showIcon?: boolean;
    icon?: React.ReactNode;
}) {
    const DefaultIcon = TONE_ICONS[tone];

    return (
        <Badge variant={tone} className={className}>
            {showIcon &&
                (icon ?? <DefaultIcon className="size-3" aria-hidden="true" />)}
            {children}
        </Badge>
    );
}

export function OrderStatusBadge({ status }: { status: string }) {
    const meta = ORDER_STATUS_META[status];
    const Icon = meta?.icon ?? TONE_ICONS.slate;

    return (
        <PillBadge
            tone={meta?.tone ?? 'slate'}
            icon={
                <Icon
                    className={
                        status === 'PROCESSING'
                            ? 'size-3 animate-spin'
                            : 'size-3'
                    }
                    aria-hidden="true"
                />
            }
        >
            {meta?.label ?? humanizeIdentifier(status)}
        </PillBadge>
    );
}

export function AnomalyFlagBadge({ flag }: { flag: string }) {
    const meta = FLAG_META[flag];
    const Icon = meta?.icon ?? TriangleAlert;

    return (
        <PillBadge
            tone={meta?.tone ?? 'amber'}
            icon={<Icon className="size-3" aria-hidden="true" />}
        >
            {meta?.label ?? humanizeIdentifier(flag)}
        </PillBadge>
    );
}

export function ToolTierBadge({ tier }: { tier: string | null }) {
    if (!tier) {
        return null;
    }

    const label =
        tier === 'EXECUTE' ? 'PROSES' : tier === 'DRAFT' ? 'DRAF' : 'BACA';
    const Icon = tier === 'EXECUTE' ? Zap : tier === 'DRAFT' ? Pencil : Eye;

    return (
        <PillBadge
            tone="indigo"
            icon={<Icon className="size-3" aria-hidden="true" />}
            className="rounded-full px-2 py-0.5 font-mono text-xs font-semibold tracking-wide"
        >
            {label}
        </PillBadge>
    );
}

export function SourceBadge({ source }: { source: string }) {
    const meta = SOURCE_META[source];
    const Icon = meta?.icon ?? Info;

    return (
        <PillBadge
            tone={source === 'SIMULATOR' ? 'indigo' : 'slate'}
            icon={<Icon className="size-3" aria-hidden="true" />}
            className="text-xs"
        >
            {meta?.label ?? humanizeIdentifier(source)}
        </PillBadge>
    );
}

export function ChannelBadge({ channel }: { channel: string }) {
    const isSimulator = channel === 'SIMULATOR';
    const Icon = isSimulator ? Bot : MessageCircle;

    return (
        <PillBadge
            tone={isSimulator ? 'indigo' : 'emerald'}
            icon={<Icon className="size-3" aria-hidden="true" />}
        >
            {isSimulator ? 'Simulator' : 'WhatsApp'}
        </PillBadge>
    );
}
