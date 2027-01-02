export type OrderStatus =
    | 'RECEIVED'
    | 'PROCESSING'
    | 'NEEDS_REVIEW'
    | 'AGENT_FAILED'
    | 'AWAITING_BUYER'
    | 'PENDING_APPROVAL'
    | 'AWAITING_PAYMENT'
    | 'PAID'
    | 'SHIPPED'
    | 'REJECTED'
    | 'CANCELLED'
    | 'EXPIRED'
    | 'WAITING_STOCK';

export type OrderSource = 'WA_WEBHOOK' | 'SIMULATOR' | 'UPLOAD' | 'PASTE';

export type AnomalyFlag =
    | 'PARTIAL_STOCK'
    | 'OUT_OF_STOCK'
    | 'UNMAPPED_SKU'
    | 'LOW_CONFIDENCE_MATCH'
    | 'UNKNOWN_BUYER'
    | 'DUPLICATE_ORDER'
    | 'QTY_OUTLIER';

export type ToolTier = 'READ' | 'DRAFT' | 'EXECUTE';

export type AgentStepKind =
    | 'PLAN'
    | 'TOOL_CALL'
    | 'HUMAN_GATE'
    | 'SYSTEM_ACTION'
    | 'ERROR';

export type AgentStepStatus = 'RUNNING' | 'SUCCESS' | 'FAILED' | 'WAITING';

export type NavCounts = {
    pendingApproval: number;
    lowStock: number;
    activeAgents: number;
    waitingBackorders: number;
    ordersActionNeeded: number;
};

export type QuickBuyer = {
    id: number;
    store_name: string;
    phone: string;
};

export type Paginated<T> = {
    data: T[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
    prev_page_url: string | null;
    next_page_url: string | null;
};

export type AgentStepData = {
    id: number;
    sales_order_id: number;
    order_code?: string;
    buyer_name?: string | null;
    step_no: number;
    kind: AgentStepKind;
    tool_name: string | null;
    tool_tier: ToolTier | null;
    input_summary: string | null;
    output_summary: string | null;
    input_json: Record<string, unknown> | null;
    output_json: Record<string, unknown> | null;
    status: AgentStepStatus;
    duration_ms: number | null;
    actor_name: string | null;
    created_at: string | null;
};

export type WaMessageButton = {
    id: string;
    title: string;
};

export type WaMessageData = {
    id: number;
    sales_order_id: number | null;
    direction: 'IN' | 'OUT';
    channel: 'META' | 'SIMULATOR';
    type: 'TEXT' | 'INTERACTIVE' | 'TEMPLATE' | 'DOCUMENT';
    body: string | null;
    payload: {
        buttons?: WaMessageButton[];
        document_url?: string;
        filename?: string;
        mimetype?: string;
        [key: string]: unknown;
    } | null;
    status: string;
    error: string | null;
    created_at: string | null;
};

export type SalesOrderItemData = {
    id: number;
    product_id: number | null;
    sku: string | null;
    product_name: string | null;
    unit: string | null;
    raw_name: string;
    raw_unit: string | null;
    requested_qty: number;
    fulfillable_qty: number;
    backorder_qty: number;
    approved_qty: number | null;
    unit_price: number;
    price_locked: boolean;
    subtotal: number;
    match_score: number | null;
    match_candidates: Array<{
        product_id: number;
        sku: string;
        name: string;
        unit: string;
        score: number;
    }>;
    adjust_reason: string | null;
    on_hand: number | null;
    available: number;
};

export type ProductOption = {
    id: number;
    sku: string;
    name: string;
    unit: string;
    on_hand: number;
};

export type AuditLogData = {
    id: number;
    actor_name: string;
    actor_role: string | null;
    action: string;
    entity_type: string;
    entity_id: number;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
    reason: string | null;
    created_at: string | null;
};
