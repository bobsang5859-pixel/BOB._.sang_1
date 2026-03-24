-- CreateEnum
CREATE TYPE "ItemCategory" AS ENUM ('MEDICAL_FIXED', 'MEDICAL_ACT', 'GENERAL_PATIENT', 'GENERAL_STAFF', 'GENERAL_MGMT', 'GENERAL_SERVICE', 'OFFICE_SUPPLY', 'OFFICE_SEMI', 'EQUIP_MEDICAL', 'EQUIP_AID', 'EQUIP_FURNITURE', 'EQUIP_APPLIANCE', 'EQUIP_IT', 'EQUIP_SAFETY');

-- CreateEnum
CREATE TYPE "StatsBucket" AS ENUM ('MEDICAL', 'GENERAL', 'OFFICE', 'DIAPER_CARE', 'FOOD');

-- CreateEnum
CREATE TYPE "ExpenseScope" AS ENUM ('PATIENT_DIRECT', 'OPS_INDIRECT');

-- CreateEnum
CREATE TYPE "PriceSource" AS ENUM ('PO', 'MANUAL', 'CONTRACT');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('F', 'M', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "MobilityType" AS ENUM ('BEDRIDDEN', 'AMBULATORY');

-- CreateEnum
CREATE TYPE "InsuranceType" AS ENUM ('HEALTH', 'HEALTH_REDUCED_SEVERE', 'HEALTH_REDUCED_RARE', 'MEDICAL_1', 'MEDICAL_2', 'WORKERS_COMP', 'AUTO_INS');

-- CreateEnum
CREATE TYPE "PatientGroup" AS ENUM ('HIGHEST', 'HIGH', 'MEDIUM', 'LOW', 'SELECT', 'UNRATED');

-- CreateEnum
CREATE TYPE "PatientStatus" AS ENUM ('ADMITTED', 'DISCHARGED', 'DECEASED');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('ADMISSION', 'DISCHARGE', 'DEATH', 'TRANSFER');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'PARTIAL_APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RequestType" AS ENUM ('CONSUMABLE_REGULAR', 'CONSUMABLE_MEDICAL', 'DIAPER', 'NIGHT_SNACK', 'ADHOC', 'EQUIPMENT');

-- CreateEnum
CREATE TYPE "ApprovalDecision" AS ENUM ('APPROVE', 'ADJUST', 'REJECT');

-- CreateEnum
CREATE TYPE "POStatus" AS ENUM ('DRAFT', 'SENT', 'PARTIAL_RECEIVED', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReceiptStatus" AS ENUM ('PENDING', 'CONFIRMED', 'DIFF_CONFIRMED', 'REVERSED', 'POSTED');

-- CreateEnum
CREATE TYPE "StockOutStatus" AS ENUM ('RECEIPT_PENDING', 'RECEIPT_CONFIRMED', 'RECEIPT_DIFF', 'REVERSED', 'POSTED');

-- CreateEnum
CREATE TYPE "EquipmentStatus" AS ENUM ('ACTIVE', 'IN_REPAIR', 'DISPOSED');

-- CreateEnum
CREATE TYPE "RecommendationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED');

-- CreateTable
CREATE TABLE "Department" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "parent_id" TEXT,
    "module_id" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMP(3),
    "last_logout_at" TIMESTAMP(3),
    "menu_permissions" JSONB,
    "direct_permissions" JSONB,
    "refresh_token_hash" TEXT,
    "refresh_token_exp" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "role_id" TEXT NOT NULL,
    "permission_id" TEXT NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "UserRole" (
    "user_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,

    CONSTRAINT "UserRole_pkey" PRIMARY KEY ("user_id","role_id")
);

-- CreateTable
CREATE TABLE "Vendor" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "lead_time_days" INTEGER NOT NULL DEFAULT 3,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vendor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL,
    "item_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "ItemCategory" NOT NULL,
    "stats_bucket" "StatsBucket",
    "expense_scope" "ExpenseScope",
    "uom" TEXT NOT NULL DEFAULT 'EA',
    "pack_size" INTEGER NOT NULL DEFAULT 1,
    "default_vendor_id" TEXT,
    "min_order_qty" INTEGER NOT NULL DEFAULT 1,
    "is_regular_order" BOOLEAN NOT NULL DEFAULT true,
    "reorder_days_threshold" INTEGER NOT NULL DEFAULT 7,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "image_url" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemVendorMap" (
    "item_id" TEXT NOT NULL,
    "vendor_id" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "PriceHistory" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "vendor_id" TEXT NOT NULL,
    "price" DECIMAL(65,30) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'KRW',
    "effective_from" TIMESTAMP(3) NOT NULL,
    "effective_to" TIMESTAMP(3),
    "source" "PriceSource" NOT NULL,

    CONSTRAINT "PriceHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Patient" (
    "id" TEXT NOT NULL,
    "patient_no" TEXT NOT NULL,
    "chart_no" TEXT,
    "name" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "room_no" TEXT,
    "bed_no" TEXT,
    "gender" "Gender" NOT NULL DEFAULT 'UNKNOWN',
    "mobility_type" "MobilityType",
    "insurance_type" "InsuranceType",
    "patient_group" "PatientGroup" NOT NULL DEFAULT 'UNRATED',
    "specializations" JSONB,
    "infection_strain" TEXT,
    "period_type" TEXT,
    "period_phase" TEXT,
    "diaper_state" TEXT,
    "diaper_price" DECIMAL(65,30),
    "diaper_start_date" TIMESTAMP(3),
    "diaper_end_date" TIMESTAMP(3),
    "disease_code_id" TEXT,
    "disease_code_registered_at" TIMESTAMP(3),
    "disease_code_expires_at" TIMESTAMP(3),
    "status" "PatientStatus" NOT NULL DEFAULT 'ADMITTED',
    "caregiver_type" TEXT,
    "guardian_name" TEXT,
    "billing_sms_phone" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "Patient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiseaseCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code_type" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "DiseaseCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientDiseaseCode" (
    "id" TEXT NOT NULL,
    "patient_id" TEXT NOT NULL,
    "disease_code_id" TEXT NOT NULL,
    "registered_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3),
    "note" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PatientDiseaseCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WardRoom" (
    "id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "room_no" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "WardRoom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WardRoomBoard" (
    "id" TEXT NOT NULL,
    "board_date" TIMESTAMP(3) NOT NULL,
    "department_id" TEXT NOT NULL,
    "ward_room_id" TEXT NOT NULL,
    "bed_no" TEXT NOT NULL,
    "patient_id" TEXT,
    "patient_no" TEXT,
    "chart_no" TEXT,
    "patient_name" TEXT,
    "gender" "Gender",
    "insurance_type" "InsuranceType",
    "mobility_type" "MobilityType",
    "specializations" JSONB,
    "infection_strain" TEXT,
    "status" TEXT,
    "is_manual" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,

    CONSTRAINT "WardRoomBoard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientEvent" (
    "id" TEXT NOT NULL,
    "patient_id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "event_type" "EventType" NOT NULL,
    "event_date" TIMESTAMP(3) NOT NULL,
    "room_no" TEXT,
    "bed_no" TEXT,
    "prev_hospital" TEXT,
    "memo" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PatientEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientTreatment" (
    "id" TEXT NOT NULL,
    "patient_id" TEXT NOT NULL,
    "treatment_type_id" TEXT NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL,
    "ended_at" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "PatientTreatment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TreatmentType" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "TreatmentType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TreatmentSupplyMap" (
    "id" TEXT NOT NULL,
    "treatment_type_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "qty_per_day" DECIMAL(65,30),
    "qty_per_week" DECIMAL(65,30),
    "note" TEXT,

    CONSTRAINT "TreatmentSupplyMap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsageBaseline" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "department_scope" TEXT NOT NULL DEFAULT 'ALL',
    "period_type" TEXT NOT NULL,
    "qty_per_patient" DECIMAL(65,30) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "effective_from" TIMESTAMP(3) NOT NULL,
    "effective_to" TIMESTAMP(3),

    CONSTRAINT "UsageBaseline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientStat" (
    "id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "period_type" TEXT NOT NULL,
    "period_start" TIMESTAMP(3) NOT NULL,
    "period_end" TIMESTAMP(3) NOT NULL,
    "patient_count" INTEGER NOT NULL,

    CONSTRAINT "PatientStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostStatistic" (
    "id" TEXT NOT NULL,
    "year_month" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "issued_qty" INTEGER NOT NULL DEFAULT 0,
    "issued_amount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "avg_unit_price" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "overuse_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CostStatistic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WardRequest" (
    "id" TEXT NOT NULL,
    "request_no" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "requester_id" TEXT NOT NULL,
    "period_type" TEXT,
    "period_start" TIMESTAMP(3),
    "period_end" TIMESTAMP(3),
    "status" "RequestStatus" NOT NULL DEFAULT 'DRAFT',
    "request_type" "RequestType" NOT NULL,
    "is_emergency" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "submitted_at" TIMESTAMP(3),
    "equipment_request_type" TEXT,
    "equipment_unit_ids" JSONB,
    "attachment_urls" JSONB,
    "source_repair_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WardRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WardRequestItem" (
    "id" TEXT NOT NULL,
    "ward_request_id" TEXT NOT NULL,
    "item_id" TEXT,
    "custom_name" TEXT,
    "custom_spec" TEXT,
    "custom_link" TEXT,
    "requested_qty" INTEGER NOT NULL,
    "baseline_qty" DECIMAL(65,30),
    "diff_pct" DECIMAL(65,30),
    "policy_flags" JSONB,
    "note" TEXT,

    CONSTRAINT "WardRequestItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestSchedule" (
    "id" TEXT NOT NULL,
    "request_type" TEXT NOT NULL,
    "open_from" TIMESTAMP(3) NOT NULL,
    "open_to" TIMESTAMP(3) NOT NULL,
    "period_label" TEXT NOT NULL,
    "note" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequestSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovalAction" (
    "id" TEXT NOT NULL,
    "ward_request_id" TEXT NOT NULL,
    "approver_id" TEXT NOT NULL,
    "action" "ApprovalDecision" NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApprovalAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovalActionItem" (
    "id" TEXT NOT NULL,
    "approval_action_id" TEXT NOT NULL,
    "item_id" TEXT,
    "custom_name" TEXT,
    "requested_qty" INTEGER,
    "approved_qty" INTEGER,
    "baseline_qty" DECIMAL(65,30),
    "diff_qty" INTEGER,
    "diff_pct" DECIMAL(65,30),
    "diff_amount" DECIMAL(65,30),
    "policy_flags" JSONB,

    CONSTRAINT "ApprovalActionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrder" (
    "id" TEXT NOT NULL,
    "po_no" TEXT NOT NULL,
    "vendor_id" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "status" "POStatus" NOT NULL DEFAULT 'DRAFT',
    "ordered_at" TIMESTAMP(3),
    "expected_at" TIMESTAMP(3),
    "pdf_path" TEXT,
    "total_amount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrderItem" (
    "id" TEXT NOT NULL,
    "purchase_order_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "ordered_qty" INTEGER NOT NULL,
    "unit_price" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "line_amount" DECIMAL(65,30) NOT NULL DEFAULT 0,

    CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrderSource" (
    "id" TEXT NOT NULL,
    "po_id" TEXT NOT NULL,
    "ward_request_id" TEXT NOT NULL,

    CONSTRAINT "PurchaseOrderSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoodsReceipt" (
    "id" TEXT NOT NULL,
    "gr_no" TEXT NOT NULL,
    "purchase_order_id" TEXT,
    "received_by" TEXT NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL,
    "status" "ReceiptStatus" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "confirmed_at" TIMESTAMP(3),
    "confirmed_by" TEXT,
    "diff_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GoodsReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockInItem" (
    "id" TEXT NOT NULL,
    "goods_receipt_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "received_qty" INTEGER NOT NULL,
    "expected_qty" INTEGER NOT NULL DEFAULT 0,
    "confirmed_qty" INTEGER,
    "diff_qty" INTEGER,
    "diff_note" TEXT,
    "confirmed_at" TIMESTAMP(3),
    "confirmed_by" TEXT,
    "unit_price" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "location_id" TEXT,

    CONSTRAINT "StockInItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryLot" (
    "id" TEXT NOT NULL,
    "stock_in_item_id" TEXT,
    "goods_receipt_id" TEXT,
    "item_id" TEXT NOT NULL,
    "location_id" TEXT,
    "vendor_id" TEXT,
    "received_at" TIMESTAMP(3) NOT NULL,
    "unit_cost" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "received_qty" INTEGER NOT NULL,
    "remaining_qty" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryLot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inventory" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "location_id" TEXT NOT NULL,
    "on_hand_qty" INTEGER NOT NULL DEFAULT 0,
    "avg_unit_cost" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryLocation" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "department_id" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "InventoryLocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockOut" (
    "id" TEXT NOT NULL,
    "so_no" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "ward_request_id" TEXT,
    "issued_by" TEXT NOT NULL,
    "issued_at" TIMESTAMP(3) NOT NULL,
    "status" "StockOutStatus" NOT NULL DEFAULT 'RECEIPT_PENDING',
    "note" TEXT,
    "receipt_confirmed_at" TIMESTAMP(3),
    "receipt_confirmed_by" TEXT,
    "receipt_diff_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockOut_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockOutItem" (
    "id" TEXT NOT NULL,
    "stock_out_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "issued_qty" INTEGER NOT NULL,
    "location_id" TEXT,
    "received_qty" INTEGER,
    "receipt_note" TEXT,
    "receipt_confirmed_at" TIMESTAMP(3),
    "receipt_confirmed_by" TEXT,

    CONSTRAINT "StockOutItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockOutLotAllocation" (
    "id" TEXT NOT NULL,
    "stock_out_id" TEXT NOT NULL,
    "stock_out_item_id" TEXT,
    "inventory_lot_id" TEXT,
    "issued_qty" INTEGER NOT NULL,
    "unit_cost" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "line_amount" DECIMAL(65,30) NOT NULL DEFAULT 0,

    CONSTRAINT "StockOutLotAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockOutFollowUp" (
    "id" TEXT NOT NULL,
    "stock_out_id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "action_type" TEXT NOT NULL,
    "diff_qty" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "note" TEXT,
    "created_by" TEXT,
    "resolved_at" TIMESTAMP(3),
    "resolved_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockOutFollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PendingReceiptFollowUp" (
    "id" TEXT NOT NULL,
    "goods_receipt_id" TEXT NOT NULL,
    "purchase_order_id" TEXT,
    "vendor_id" TEXT,
    "item_id" TEXT NOT NULL,
    "missing_qty" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "note" TEXT,
    "resolved_at" TIMESTAMP(3),
    "resolved_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingReceiptFollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentUnit" (
    "id" TEXT NOT NULL,
    "serial_no" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "stock_out_id" TEXT,
    "location" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "status" "EquipmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EquipmentUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentRepair" (
    "id" TEXT NOT NULL,
    "equipment_unit_id" TEXT NOT NULL,
    "requesting_dept_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "attachment_urls" JSONB,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "result_note" TEXT,
    "disposal_ward_request_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EquipmentRepair_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DepletionAlert" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "location_id" TEXT,
    "current_qty" INTEGER NOT NULL,
    "daily_usage_avg" DECIMAL(65,30) NOT NULL,
    "predicted_depletion_date" TIMESTAMP(3) NOT NULL,
    "days_remaining" INTEGER NOT NULL,
    "confidence" TEXT NOT NULL DEFAULT 'RULE',
    "source" TEXT NOT NULL DEFAULT 'RULE',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DepletionAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReorderRecommendation" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "recommended_qty" INTEGER NOT NULL,
    "recommended_date" TIMESTAMP(3) NOT NULL,
    "estimated_cost" DECIMAL(65,30) NOT NULL,
    "reason" TEXT NOT NULL,
    "urgency" TEXT NOT NULL DEFAULT 'NORMAL',
    "safety_stock_qty" INTEGER NOT NULL,
    "reorder_point" INTEGER NOT NULL,
    "lead_time_days" INTEGER NOT NULL,
    "avg_daily_usage" DECIMAL(65,30) NOT NULL,
    "status" "RecommendationStatus" NOT NULL DEFAULT 'PENDING',
    "decided_by" TEXT,
    "decided_at" TIMESTAMP(3),
    "source" TEXT NOT NULL DEFAULT 'RULE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReorderRecommendation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsageAnomaly" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "anomaly_type" TEXT NOT NULL,
    "expected_usage" DECIMAL(65,30) NOT NULL,
    "actual_usage" DECIMAL(65,30) NOT NULL,
    "deviation_pct" DECIMAL(65,30) NOT NULL,
    "description" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "detected_at" TIMESTAMP(3) NOT NULL,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "resolved_by" TEXT,
    "resolved_at" TIMESTAMP(3),
    "resolve_note" TEXT,
    "source" TEXT NOT NULL DEFAULT 'RULE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UsageAnomaly_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiFeatureSnapshot" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "snapshot_date" TIMESTAMP(3) NOT NULL,
    "usage_7d" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "usage_14d" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "usage_30d" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "usage_90d" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "trend_slope" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "seasonality" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "patient_count" INTEGER NOT NULL DEFAULT 0,
    "weekday" INTEGER NOT NULL DEFAULT 0,
    "month" INTEGER NOT NULL DEFAULT 1,
    "is_holiday" BOOLEAN NOT NULL DEFAULT false,
    "current_stock" INTEGER NOT NULL DEFAULT 0,
    "days_since_last_order" INTEGER,
    "avg_lead_time" DECIMAL(65,30),

    CONSTRAINT "AiFeatureSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Usage" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "patient_id" TEXT,
    "qty" INTEGER NOT NULL,
    "reason" TEXT,
    "used_by" TEXT NOT NULL,
    "used_at" TIMESTAMP(3) NOT NULL,
    "location_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Loan" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "from_dept_id" TEXT NOT NULL,
    "to_dept_id" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "loaned_by" TEXT NOT NULL,
    "loaned_at" TIMESTAMP(3) NOT NULL,
    "returned_at" TIMESTAMP(3),
    "returned_qty" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Loan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_user_id" TEXT,
    "actor_role_snapshot" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "before_json" JSONB,
    "after_json" JSONB,
    "reason" TEXT,
    "ip" TEXT,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppSetting" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BackupRecord" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "file_path" TEXT NOT NULL,
    "file_size" BIGINT,
    "note" TEXT,
    "last_restore_test_at" TIMESTAMP(3),
    "restore_test_result" TEXT,

    CONSTRAINT "BackupRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeptCalendarEvent" (
    "id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "event_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3),
    "color" TEXT,
    "event_type" TEXT NOT NULL DEFAULT 'TASK',
    "visibility" TEXT NOT NULL DEFAULT 'DEPARTMENT',
    "shared_user_ids" JSONB,
    "start_time" TEXT,
    "end_time" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeptCalendarEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncinerationEntry" (
    "id" TEXT NOT NULL,
    "entry_date" TIMESTAMP(3) NOT NULL,
    "department_id" TEXT NOT NULL,
    "weight_kg" DECIMAL(65,30) NOT NULL,
    "note" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IncinerationEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Department_code_key" ON "Department"("code");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_key_key" ON "Permission"("key");

-- CreateIndex
CREATE UNIQUE INDEX "Vendor_code_key" ON "Vendor"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Item_item_code_key" ON "Item"("item_code");

-- CreateIndex
CREATE UNIQUE INDEX "ItemVendorMap_item_id_vendor_id_key" ON "ItemVendorMap"("item_id", "vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "PriceHistory_item_id_vendor_id_effective_from_key" ON "PriceHistory"("item_id", "vendor_id", "effective_from");

-- CreateIndex
CREATE UNIQUE INDEX "Patient_patient_no_key" ON "Patient"("patient_no");

-- CreateIndex
CREATE UNIQUE INDEX "DiseaseCode_code_key" ON "DiseaseCode"("code");

-- CreateIndex
CREATE UNIQUE INDEX "WardRoom_department_id_room_no_key" ON "WardRoom"("department_id", "room_no");

-- CreateIndex
CREATE UNIQUE INDEX "WardRoomBoard_board_date_department_id_ward_room_id_bed_no_key" ON "WardRoomBoard"("board_date", "department_id", "ward_room_id", "bed_no");

-- CreateIndex
CREATE UNIQUE INDEX "PatientTreatment_patient_id_treatment_type_id_started_at_key" ON "PatientTreatment"("patient_id", "treatment_type_id", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "TreatmentType_code_key" ON "TreatmentType"("code");

-- CreateIndex
CREATE UNIQUE INDEX "TreatmentSupplyMap_treatment_type_id_item_id_key" ON "TreatmentSupplyMap"("treatment_type_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "UsageBaseline_item_id_department_scope_period_type_version_key" ON "UsageBaseline"("item_id", "department_scope", "period_type", "version");

-- CreateIndex
CREATE UNIQUE INDEX "PatientStat_department_id_period_type_period_start_key" ON "PatientStat"("department_id", "period_type", "period_start");

-- CreateIndex
CREATE UNIQUE INDEX "CostStatistic_year_month_department_id_item_id_key" ON "CostStatistic"("year_month", "department_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "WardRequest_request_no_key" ON "WardRequest"("request_no");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrder_po_no_key" ON "PurchaseOrder"("po_no");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrderItem_purchase_order_id_item_id_key" ON "PurchaseOrderItem"("purchase_order_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrderSource_po_id_ward_request_id_key" ON "PurchaseOrderSource"("po_id", "ward_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "GoodsReceipt_gr_no_key" ON "GoodsReceipt"("gr_no");

-- CreateIndex
CREATE UNIQUE INDEX "StockInItem_goods_receipt_id_item_id_key" ON "StockInItem"("goods_receipt_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryLot_stock_in_item_id_key" ON "InventoryLot"("stock_in_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "Inventory_item_id_location_id_key" ON "Inventory"("item_id", "location_id");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryLocation_code_key" ON "InventoryLocation"("code");

-- CreateIndex
CREATE UNIQUE INDEX "StockOut_so_no_key" ON "StockOut"("so_no");

-- CreateIndex
CREATE UNIQUE INDEX "StockOutItem_stock_out_id_item_id_key" ON "StockOutItem"("stock_out_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "EquipmentUnit_serial_no_key" ON "EquipmentUnit"("serial_no");

-- CreateIndex
CREATE INDEX "DepletionAlert_item_id_created_at_idx" ON "DepletionAlert"("item_id", "created_at");

-- CreateIndex
CREATE INDEX "DepletionAlert_days_remaining_idx" ON "DepletionAlert"("days_remaining");

-- CreateIndex
CREATE INDEX "ReorderRecommendation_status_created_at_idx" ON "ReorderRecommendation"("status", "created_at");

-- CreateIndex
CREATE INDEX "UsageAnomaly_department_id_detected_at_idx" ON "UsageAnomaly"("department_id", "detected_at");

-- CreateIndex
CREATE INDEX "UsageAnomaly_resolved_created_at_idx" ON "UsageAnomaly"("resolved", "created_at");

-- CreateIndex
CREATE INDEX "AiFeatureSnapshot_snapshot_date_idx" ON "AiFeatureSnapshot"("snapshot_date");

-- CreateIndex
CREATE UNIQUE INDEX "AiFeatureSnapshot_item_id_snapshot_date_key" ON "AiFeatureSnapshot"("item_id", "snapshot_date");

-- CreateIndex
CREATE INDEX "AuditLog_entity_type_entity_id_idx" ON "AuditLog"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "AuditLog_occurred_at_idx" ON "AuditLog"("occurred_at");

-- CreateIndex
CREATE INDEX "AuditLog_actor_user_id_occurred_at_idx" ON "AuditLog"("actor_user_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "AppSetting_key_key" ON "AppSetting"("key");

-- CreateIndex
CREATE UNIQUE INDEX "IncinerationEntry_entry_date_department_id_key" ON "IncinerationEntry"("entry_date", "department_id");

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "Permission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemVendorMap" ADD CONSTRAINT "ItemVendorMap_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemVendorMap" ADD CONSTRAINT "ItemVendorMap_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceHistory" ADD CONSTRAINT "PriceHistory_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceHistory" ADD CONSTRAINT "PriceHistory_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_disease_code_id_fkey" FOREIGN KEY ("disease_code_id") REFERENCES "DiseaseCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientDiseaseCode" ADD CONSTRAINT "PatientDiseaseCode_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientDiseaseCode" ADD CONSTRAINT "PatientDiseaseCode_disease_code_id_fkey" FOREIGN KEY ("disease_code_id") REFERENCES "DiseaseCode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WardRoom" ADD CONSTRAINT "WardRoom_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WardRoomBoard" ADD CONSTRAINT "WardRoomBoard_ward_room_id_fkey" FOREIGN KEY ("ward_room_id") REFERENCES "WardRoom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WardRoomBoard" ADD CONSTRAINT "WardRoomBoard_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientEvent" ADD CONSTRAINT "PatientEvent_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientTreatment" ADD CONSTRAINT "PatientTreatment_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientTreatment" ADD CONSTRAINT "PatientTreatment_treatment_type_id_fkey" FOREIGN KEY ("treatment_type_id") REFERENCES "TreatmentType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentSupplyMap" ADD CONSTRAINT "TreatmentSupplyMap_treatment_type_id_fkey" FOREIGN KEY ("treatment_type_id") REFERENCES "TreatmentType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsageBaseline" ADD CONSTRAINT "UsageBaseline_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WardRequest" ADD CONSTRAINT "WardRequest_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WardRequest" ADD CONSTRAINT "WardRequest_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WardRequestItem" ADD CONSTRAINT "WardRequestItem_ward_request_id_fkey" FOREIGN KEY ("ward_request_id") REFERENCES "WardRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalAction" ADD CONSTRAINT "ApprovalAction_ward_request_id_fkey" FOREIGN KEY ("ward_request_id") REFERENCES "WardRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalAction" ADD CONSTRAINT "ApprovalAction_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalActionItem" ADD CONSTRAINT "ApprovalActionItem_approval_action_id_fkey" FOREIGN KEY ("approval_action_id") REFERENCES "ApprovalAction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "PurchaseOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderSource" ADD CONSTRAINT "PurchaseOrderSource_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "PurchaseOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderSource" ADD CONSTRAINT "PurchaseOrderSource_ward_request_id_fkey" FOREIGN KEY ("ward_request_id") REFERENCES "WardRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockInItem" ADD CONSTRAINT "StockInItem_goods_receipt_id_fkey" FOREIGN KEY ("goods_receipt_id") REFERENCES "GoodsReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryLot" ADD CONSTRAINT "InventoryLot_stock_in_item_id_fkey" FOREIGN KEY ("stock_in_item_id") REFERENCES "StockInItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryLot" ADD CONSTRAINT "InventoryLot_goods_receipt_id_fkey" FOREIGN KEY ("goods_receipt_id") REFERENCES "GoodsReceipt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryLot" ADD CONSTRAINT "InventoryLot_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryLot" ADD CONSTRAINT "InventoryLot_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "Vendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryLocation" ADD CONSTRAINT "InventoryLocation_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockOut" ADD CONSTRAINT "StockOut_ward_request_id_fkey" FOREIGN KEY ("ward_request_id") REFERENCES "WardRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockOutItem" ADD CONSTRAINT "StockOutItem_stock_out_id_fkey" FOREIGN KEY ("stock_out_id") REFERENCES "StockOut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockOutLotAllocation" ADD CONSTRAINT "StockOutLotAllocation_stock_out_id_fkey" FOREIGN KEY ("stock_out_id") REFERENCES "StockOut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockOutLotAllocation" ADD CONSTRAINT "StockOutLotAllocation_inventory_lot_id_fkey" FOREIGN KEY ("inventory_lot_id") REFERENCES "InventoryLot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockOutFollowUp" ADD CONSTRAINT "StockOutFollowUp_stock_out_id_fkey" FOREIGN KEY ("stock_out_id") REFERENCES "StockOut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PendingReceiptFollowUp" ADD CONSTRAINT "PendingReceiptFollowUp_goods_receipt_id_fkey" FOREIGN KEY ("goods_receipt_id") REFERENCES "GoodsReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentRepair" ADD CONSTRAINT "EquipmentRepair_equipment_unit_id_fkey" FOREIGN KEY ("equipment_unit_id") REFERENCES "EquipmentUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepletionAlert" ADD CONSTRAINT "DepletionAlert_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReorderRecommendation" ADD CONSTRAINT "ReorderRecommendation_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsageAnomaly" ADD CONSTRAINT "UsageAnomaly_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Usage" ADD CONSTRAINT "Usage_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
