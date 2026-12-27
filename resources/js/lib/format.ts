export function formatRupiah(amount: number): string {
    return `Rp${new Intl.NumberFormat('id-ID').format(Math.round(amount))}`;
}

export function formatDateTime(iso: string | null | undefined): string {
    if (!iso) {
        return '-';
    }

    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return '-';
    }

    return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date);
}

export function formatShortDate(iso: string | null | undefined): string {
    if (!iso) {
        return '-';
    }

    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return '-';
    }

    return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    }).format(date);
}

export function formatTimeOnly(iso: string | null | undefined): string {
    if (!iso) {
        return '';
    }

    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return '';
    }

    return new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
    }).format(date);
}

export function formatRelativeTime(iso: string | null | undefined): string {
    if (!iso) {
        return '-';
    }

    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return '-';
    }

    const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSeconds < 60) {
        return 'Baru saja';
    }

    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) {
        return `${diffMinutes} menit lalu`;
    }

    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) {
        return `${diffHours} jam lalu`;
    }

    return formatShortDate(iso);
}
