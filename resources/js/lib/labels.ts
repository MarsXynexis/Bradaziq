const ORDER_STATUS_LABELS: Record<string, string> = {
    RECEIVED: 'Diterima',
    PROCESSING: 'Diproses',
    NEEDS_REVIEW: 'Perlu Tinjauan',
    AGENT_FAILED: 'Gagal Proses',
    AWAITING_BUYER: 'Menunggu Pembeli',
    PENDING_APPROVAL: 'Menunggu Persetujuan',
    AWAITING_PAYMENT: 'Menunggu Pembayaran',
    PAID: 'Lunas',
    SHIPPED: 'Dikirim',
    REJECTED: 'Ditolak',
    CANCELLED: 'Dibatalkan',
    EXPIRED: 'Kedaluwarsa',
    WAITING_STOCK: 'Menunggu Stok',
};

const ANOMALY_FLAG_LABELS: Record<string, string> = {
    PARTIAL_STOCK: 'Stok Kurang dari Permintaan',
    OUT_OF_STOCK: 'Stok Habis',
    UNMAPPED_SKU: 'Produk Belum Cocok',
    LOW_CONFIDENCE_MATCH: 'Produk Belum Cocok',
    UNKNOWN_BUYER: 'Pembeli Baru',
    DUPLICATE_ORDER: 'Potensi Duplikat',
    QTY_OUTLIER: 'Jumlah Tidak Wajar',
};

const SOURCE_LABELS: Record<string, string> = {
    WA_WEBHOOK: 'WhatsApp',
    SIMULATOR: 'Simulator',
    UPLOAD: 'Unggah Nota',
    PASTE: 'Tempel Teks',
};

const BUYER_DECISION_LABELS: Record<string, string> = {
    CONFIRM: 'Konfirmasi Lanjut',
    BACKORDER_REST: 'Kirim Tersedia & Tunggu Sisa',
    CANCEL_REST: 'Kirim Tersedia & Batal Sisa',
    CANCEL_ALL: 'Batalkan Semua',
};

const DECISION_SOURCE_LABELS: Record<string, string> = {
    BUTTON: 'Tombol',
    TEXT: 'Balasan Teks',
    MANUAL: 'Input Manual',
};

const INVOICE_STATUS_LABELS: Record<string, string> = {
    UNPAID: 'Belum Dibayar',
    PAID: 'Lunas',
    EXPIRED: 'Kedaluwarsa',
};

const MESSAGE_STATUS_LABELS: Record<string, string> = {
    RECEIVED: 'Diterima',
    SENT: 'Terkirim',
    DELIVERED: 'Sampai',
    READ: 'Dibaca',
    FAILED: 'Gagal',
    FALLBACK: 'Mode Simulator',
};

const ROLE_LABELS: Record<string, string> = {
    MANAGER: 'Manajer',
    ADMIN: 'Admin',
    SYSTEM: 'Sistem',
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
    'demo.reset': 'Reset Data Demo',
    'demo.clear_orders': 'Reset Pesanan & Antrean',
    'order.approved': 'Pesanan Disetujui',
    'order.rejected': 'Pesanan Ditolak',
    'order.payment_simulated': 'Simulasi Pembayaran',
    'order.shipped': 'Pesanan Dikirim',
    'order.buyer_decision': 'Keputusan Pembeli',
    'order.buyer_decision_manual': 'Keputusan Pembeli (Manual)',
    'order.review_resolved': 'Tinjauan Admin Selesai',
    'order.message_sent': 'Pesan Dikirim ke Pembeli',
    'stock.adjusted': 'Penyesuaian Stok',
    'buyer.deleted': 'Mitra Pembeli Dihapus',
    'product.deleted': 'Produk Dihapus',
};

const ENTITY_TYPE_LABELS: Record<string, string> = {
    sales_order: 'Pesanan',
    product: 'Produk',
    system: 'Sistem',
    goods_receipt: 'Penerimaan Barang',
    stock_adjustment: 'Penyesuaian Stok',
    buyer: 'Mitra Pembeli',
    invoice: 'Tagihan',
    delivery_order: 'Surat Jalan',
    order: 'Pesanan',
};

const TOOL_NAME_LABELS: Record<string, string> = {
    extract_order_entities: 'Baca Data Pesanan',
    identify_buyer: 'Cek Data Pembeli',
    match_products: 'Cocokkan Produk',
    check_warehouse_stock: 'Cek Stok Gudang',
    calculate_volume_price: 'Hitung Harga Grosir',
    create_draft_order: 'Buat Draf Pesanan',
    send_order_confirmation: 'Kirim Konfirmasi Pesanan',
    record_buyer_decision: 'Catat Keputusan Pembeli',
    revise_order_items: 'Revisi Item Pesanan',
    agent_plan: 'Rencana Pemrosesan',
    incomplete_run_guard: 'Pemeriksaan Kelengkapan',
    safety_guard: 'Pemeriksaan Keamanan',
    gemini_agent: 'Asisten AI',
    agent_job_failed: 'Pemrosesan Gagal',
    admin_review: 'Tinjauan Admin',
    buyer_confirmation: 'Konfirmasi Pembeli',
    manager_approval: 'Persetujuan Manajer',
    manager_rejection: 'Penolakan Manajer',
    commit_reservation: 'Kunci Stok & Buat Tagihan',
    generate_invoice_pdf: 'Buat PDF Tagihan',
    create_payment_link: 'Buat Tautan Bayar',
    send_whatsapp_message: 'Kirim Pesan WhatsApp',
    deduct_stock: 'Potong Stok Fisik',
    generate_delivery_order: 'Buat Surat Jalan',
    expire_order: 'Pesanan Kedaluwarsa',
    mark_shipped: 'Tandai Dikirim',
    create_backorder: 'Buat Antrean Tunggu Stok',
    PLAN: 'Rencana Pemrosesan',
    TOOL_CALL: 'Proses Otomatis',
    HUMAN_GATE: 'Menunggu Tindakan Tim',
    SYSTEM_ACTION: 'Aksi Sistem',
    ERROR: 'Terjadi Kendala',
};

const TECHNICAL_TERM_REPLACEMENTS: Record<string, string> = {
    ...ORDER_STATUS_LABELS,
    ...ANOMALY_FLAG_LABELS,
    ...SOURCE_LABELS,
    ...BUYER_DECISION_LABELS,
    ...DECISION_SOURCE_LABELS,
    ...TOOL_NAME_LABELS,
    NEW_ORDER: 'Pesanan Baru',
    BUYER_REPLY: 'Balasan Pembeli',
    REVIEW_RESOLVED: 'Tinjauan Selesai',
    BACKORDER_RESTOCK: 'Stok Tambahan Masuk',
    RERUN: 'Jalankan Ulang',
    WAITING_HUMAN: 'Menunggu Tim',
    EMPTY_ORDER: 'Pesanan Kosong',
    FALLBACK: 'Mode Simulator',
    sales_order_id: 'ID pesanan',
    product_id: 'ID produk',
    gross_amount: 'nominal tagihan',
    delivery_status: 'status pengiriman',
    redirect_url: 'tautan pembayaran',
};

export function humanizeIdentifier(value: string | null | undefined): string {
    if (!value) {
        return '-';
    }

    return value
        .replace(/[._]+/g, ' ')
        .trim()
        .toLowerCase()
        .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatOrderStatus(status: string | null | undefined): string {
    if (!status) {
        return '-';
    }

    return ORDER_STATUS_LABELS[status] ?? humanizeIdentifier(status);
}

export function formatAnomalyFlag(flag: string | null | undefined): string {
    if (!flag) {
        return '-';
    }

    return ANOMALY_FLAG_LABELS[flag] ?? humanizeIdentifier(flag);
}

export function formatSource(source: string | null | undefined): string {
    if (!source) {
        return '-';
    }

    return SOURCE_LABELS[source] ?? humanizeIdentifier(source);
}

export function formatBuyerDecision(
    decision: string | null | undefined,
): string {
    if (!decision) {
        return '-';
    }

    return BUYER_DECISION_LABELS[decision] ?? humanizeIdentifier(decision);
}

export function formatDecisionSource(
    source: string | null | undefined,
): string {
    if (!source) {
        return '-';
    }

    return DECISION_SOURCE_LABELS[source] ?? humanizeIdentifier(source);
}

export function formatInvoiceStatus(status: string | null | undefined): string {
    if (!status) {
        return '-';
    }

    return INVOICE_STATUS_LABELS[status] ?? humanizeIdentifier(status);
}

export function formatMessageStatus(status: string | null | undefined): string {
    if (!status) {
        return '-';
    }

    return MESSAGE_STATUS_LABELS[status] ?? humanizeIdentifier(status);
}

export function formatRole(role: string | null | undefined): string {
    if (!role) {
        return 'Sistem';
    }

    return ROLE_LABELS[role] ?? humanizeIdentifier(role);
}

export function formatAuditAction(action: string | null | undefined): string {
    if (!action) {
        return '-';
    }

    return AUDIT_ACTION_LABELS[action] ?? humanizeIdentifier(action);
}

export function formatEntityType(
    entityType: string | null | undefined,
): string {
    if (!entityType) {
        return '-';
    }

    return ENTITY_TYPE_LABELS[entityType] ?? humanizeIdentifier(entityType);
}

export function formatToolName(toolName: string | null | undefined): string {
    if (!toolName) {
        return '-';
    }

    return TOOL_NAME_LABELS[toolName] ?? humanizeIdentifier(toolName);
}

export function humanizeTechnicalText(text: string | null | undefined): string {
    if (!text) {
        return '';
    }

    return text.replace(
        /\b([a-z][a-z0-9]*(?:_[a-z0-9]+)+|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)\b/g,
        (token) =>
            TECHNICAL_TERM_REPLACEMENTS[token] ?? humanizeIdentifier(token),
    );
}
