// ── Auth ──
export interface User {
  id: string;
  username: string;
  display_name: string;
  department_id: string;
  department?: Department;
  is_active: boolean;
  permissions: string[];
  menu_permissions?: string[];
  roles?: { role: Role }[];
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

// ── Master Data ──
export interface Department {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  parent_id?: string;
  module_id?: string;
  children?: Department[];
}

export interface Role {
  id: string;
  name: string;
  description?: string;
}

export interface Vendor {
  id: string;
  code: string;
  name: string;
  phone?: string;
  email?: string;
  lead_time_days: number;
  is_active: boolean;
}

export interface Item {
  id: string;
  item_code: string;
  name: string;
  category: string;
  stats_bucket?: string;
  expense_scope?: string;
  uom: string;
  pack_size: number;
  default_vendor_id?: string;
  min_order_qty: number;
  is_regular_order: boolean;
  reorder_days_threshold: number;
  is_active: boolean;
  image_url?: string;
}

export interface PriceHistory {
  id: string;
  item_id: string;
  vendor_id: string;
  price: number;
  currency: string;
  effective_from: string;
  effective_to?: string;
  source: string;
}

// ── Requests ──
export type RequestStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'PARTIAL_APPROVED' | 'REJECTED' | 'CANCELLED';
export type RequestType = 'CONSUMABLE_REGULAR' | 'CONSUMABLE_MEDICAL' | 'DIAPER' | 'NIGHT_SNACK' | 'ADHOC' | 'EQUIPMENT';

export interface WardRequest {
  id: string;
  request_no: string;
  department_id: string;
  department?: Department;
  requester_id: string;
  requester?: Pick<User, 'id' | 'display_name'>;
  status: RequestStatus;
  request_type: RequestType;
  is_emergency: boolean;
  note?: string;
  submitted_at?: string;
  items: WardRequestItem[];
  created_at: string;
}

export interface WardRequestItem {
  id: string;
  item_id?: string;
  custom_name?: string;
  requested_qty: number;
  baseline_qty?: number;
  diff_pct?: number;
  note?: string;
}

// ── Purchase Orders ──
export type POStatus = 'DRAFT' | 'SENT' | 'PARTIAL_RECEIVED' | 'CLOSED' | 'CANCELLED';

export interface PurchaseOrder {
  id: string;
  po_no: string;
  vendor_id: string;
  vendor?: Vendor;
  status: POStatus;
  total_amount: number;
  items: PurchaseOrderItem[];
  created_at: string;
}

export interface PurchaseOrderItem {
  id: string;
  item_id: string;
  ordered_qty: number;
  unit_price: number;
  line_amount: number;
}

// ── Inventory ──
export interface Inventory {
  id: string;
  item_id: string;
  item?: Item;
  location_id: string;
  on_hand_qty: number;
  avg_unit_cost: number;
}

export interface InventoryLocation {
  id: string;
  code: string;
  name: string;
  department_id?: string;
}

export interface StockOut {
  id: string;
  so_no: string;
  department_id: string;
  status: string;
  items: StockOutItem[];
  created_at: string;
}

export interface StockOutItem {
  id: string;
  item_id: string;
  issued_qty: number;
  received_qty?: number;
}

// ── Patients ──
export interface Patient {
  id: string;
  patient_no: string;
  chart_no?: string;
  name: string;
  department_id: string;
  department?: Department;
  room_no?: string;
  bed_no?: string;
  gender: string;
  status: string;
  insurance_type?: string;
  mobility_type?: string;
  patient_group: string;
}

// ── Alerts ──
export interface DepletionAlert {
  id: string;
  item_id: string;
  item?: Item;
  current_qty: number;
  daily_usage_avg: number;
  predicted_depletion_date: string;
  days_remaining: number;
  source: string;
  is_active: boolean;
}

export interface ReorderRecommendation {
  id: string;
  item_id: string;
  item?: Item;
  recommended_qty: number;
  recommended_date: string;
  estimated_cost: number;
  reason: string;
  urgency: string;
  status: string;
  safety_stock_qty: number;
  reorder_point: number;
  lead_time_days: number;
  avg_daily_usage: number;
}

export interface UsageAnomaly {
  id: string;
  item_id: string;
  item?: Item;
  department_id: string;
  anomaly_type: string;
  expected_usage: number;
  actual_usage: number;
  deviation_pct: number;
  description: string;
  severity: string;
  resolved: boolean;
}

export interface AlertDashboard {
  depletion_critical: number;
  reorder_pending: number;
  anomaly_unresolved: number;
}

// ── Paginated Response ──
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

// ── Audit ──
export interface AuditLog {
  id: string;
  occurred_at: string;
  actor_user_id?: string;
  action: string;
  entity_type: string;
  entity_id: string;
  before_json?: any;
  after_json?: any;
  ip?: string;
}
