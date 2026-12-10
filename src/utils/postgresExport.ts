import {
  AgencyContact,
  BankAccount,
  Company,
  DailyTask,
  DataEntry,
  PortalCredential,
  StaffMember,
  TaxFiling,
  TaxType,
} from '../types/models';

export const POSTGRES_SCHEMA_SQL = `-- ============================================================================
-- ACCWORK — CẤU TRÚC CƠ SỞ DỮ LIỆU POSTGRESQL (PostgreSQL 14+)
-- Hệ thống quản lý công việc Kế toán Doanh nghiệp & Hộ kinh doanh
-- ============================================================================

-- Kích hoạt extension sinh UUID (nếu cần)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Hàm tự động cập nhật cột updated_at khi UPDATE bản ghi
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. BẢNG KHÔNG GIAN LÀM VIỆC (WORKSPACES)
CREATE TABLE IF NOT EXISTS workspaces (
  id           VARCHAR(64) PRIMARY KEY,
  name         VARCHAR(160) NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO workspaces (id, name)
VALUES ('main', 'AccWork — Không gian làm việc chính')
ON CONFLICT (id) DO NOTHING;

-- 2. BẢNG NHÂN SỰ & PHÂN QUYỀN (STAFF_MEMBERS)
CREATE TABLE IF NOT EXISTS staff_members (
  id            VARCHAR(64) PRIMARY KEY,
  workspace_id  VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
  display_name  VARCHAR(120) NOT NULL,
  short_name    VARCHAR(40)  NOT NULL,
  title         VARCHAR(120) NOT NULL DEFAULT '',
  department    VARCHAR(120) NOT NULL DEFAULT 'Kế toán',
  role          VARCHAR(20)  NOT NULL DEFAULT 'READ_ONLY'
                CHECK (role IN ('ADMIN', 'FULL_ACCESS', 'ADD_ONLY', 'READ_ONLY')),
  linked_uid    VARCHAR(128) NOT NULL DEFAULT '',
  active        BOOLEAN      NOT NULL DEFAULT TRUE,
  created_by    VARCHAR(128) NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_workspace ON staff_members(workspace_id);

-- 3. BẢNG DANH MỤC GỐC: CÔNG TY & HỘ KINH DOANH (COMPANIES)
-- Bảng nguồn dùng chung cho cả 5 phân hệ nghiệp vụ kế toán
CREATE TABLE IF NOT EXISTS companies (
  id                       VARCHAR(64) PRIMARY KEY,
  workspace_id             VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
  order_index              INTEGER     NOT NULL DEFAULT 1,
  internal_code            VARCHAR(32) NOT NULL,
  name                     VARCHAR(200) NOT NULL,
  tax_code                 VARCHAR(32) NOT NULL DEFAULT '',
  entity_type              VARCHAR(20) NOT NULL DEFAULT 'DOANH_NGHIEP'
                           CHECK (entity_type IN ('DOANH_NGHIEP', 'HO_KINH_DOANH')),
  business_type            VARCHAR(160) NOT NULL DEFAULT '',
  filing_frequency         VARCHAR(10) NOT NULL DEFAULT 'QUY'
                           CHECK (filing_frequency IN ('THANG', 'QUY')),
  assigned_staff_id        VARCHAR(64) REFERENCES staff_members(id) ON DELETE SET NULL,
  assigned_staff_name      VARCHAR(80) NOT NULL DEFAULT '',
  performer_names          TEXT[]      NOT NULL DEFAULT '{}',
  status                   VARCHAR(24) NOT NULL DEFAULT 'DANG_HOAT_DONG'
                           CHECK (status IN ('DANG_HOAT_DONG', 'TAM_DUNG', 'NGUNG_HOAT_DONG', 'HET_HOP_DONG')),
  pause_from               DATE,
  pause_to                 DATE,
  contract_ended_at        DATE,
  contract_end_reason      VARCHAR(500) NOT NULL DEFAULT '',
  contract_renewed_at      DATE,
  tax_type_configs         JSONB       NOT NULL DEFAULT '{}'::jsonb,
  has_loan                 BOOLEAN     NOT NULL DEFAULT FALSE,
  loan_doc_status          VARCHAR(20) NOT NULL DEFAULT 'KHONG_VAY'
                           CHECK (loan_doc_status IN ('KHONG_VAY', 'DU_HO_SO', 'THIEU_HO_SO')),
  loan_note                VARCHAR(500) NOT NULL DEFAULT '',
  debt_reconciliation_sent BOOLEAN     NOT NULL DEFAULT FALSE,
  debt_note                VARCHAR(500) NOT NULL DEFAULT '',
  bank_review_note         VARCHAR(500) NOT NULL DEFAULT '',
  notes                    VARCHAR(1000) NOT NULL DEFAULT '',
  created_by               VARCHAR(128) NOT NULL DEFAULT '',
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, internal_code)
);

CREATE INDEX IF NOT EXISTS idx_companies_scope ON companies(workspace_id, entity_type, order_index);
CREATE INDEX IF NOT EXISTS idx_companies_tax_code ON companies(tax_code);

-- 4. BẢNG LOẠI TỜ KHAI THUẾ & PHÂN LOẠI ÁP DỤNG (TAX_TYPES & TAX_TYPE_COMPANIES)
CREATE TABLE IF NOT EXISTS tax_types (
  id                  VARCHAR(64) PRIMARY KEY,
  workspace_id        VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
  code                VARCHAR(40) NOT NULL,
  name                VARCHAR(160) NOT NULL,
  default_period_type VARCHAR(10) NOT NULL DEFAULT 'QUY'
                      CHECK (default_period_type IN ('THANG', 'QUY', 'NAM')),
  apply_to_all        BOOLEAN     NOT NULL DEFAULT FALSE,
  active              BOOLEAN     NOT NULL DEFAULT TRUE,
  created_by          VARCHAR(128) NOT NULL DEFAULT '',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, code)
);

-- Bảng trung gian N-N chọn công ty áp dụng cho từng loại tờ khai riêng (Tài nguyên, TTĐB...)
CREATE TABLE IF NOT EXISTS tax_type_companies (
  tax_type_id  VARCHAR(64) NOT NULL REFERENCES tax_types(id) ON DELETE CASCADE,
  company_id   VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  PRIMARY KEY (tax_type_id, company_id)
);

-- 5. NGHIỆP VỤ 1: BẢNG THEO DÕI KÊ KHAI THUẾ & THỜI HẠN NỘP
CREATE TABLE IF NOT EXISTS tax_filings (
  id                     VARCHAR(64) PRIMARY KEY,
  workspace_id           VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
  company_id             VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  tax_type_id            VARCHAR(64) NOT NULL REFERENCES tax_types(id) ON DELETE CASCADE,
  year                   INTEGER     NOT NULL CHECK (year BETWEEN 2020 AND 2100),
  period_type            VARCHAR(10) NOT NULL CHECK (period_type IN ('THANG', 'QUY', 'NAM')),
  period_key             VARCHAR(16) NOT NULL,
  has_bang_ke            BOOLEAN     NOT NULL DEFAULT FALSE,
  has_to_khai            BOOLEAN     NOT NULL DEFAULT FALSE,
  submitted_pending      BOOLEAN     NOT NULL DEFAULT FALSE,
  accepted               BOOLEAN     NOT NULL DEFAULT FALSE,
  note                   VARCHAR(500) NOT NULL DEFAULT '',
  responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '',
  performer_names        TEXT[]       NOT NULL DEFAULT '{}',
  updated_by_name        VARCHAR(120) NOT NULL DEFAULT '',
  created_by             VARCHAR(128) NOT NULL DEFAULT '',
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, tax_type_id, year, period_key)
);

CREATE INDEX IF NOT EXISTS idx_tax_filings_lookup ON tax_filings(workspace_id, year, period_key);

CREATE TABLE IF NOT EXISTS tax_deadlines (
  id          VARCHAR(64) PRIMARY KEY,
  year        INTEGER     NOT NULL,
  period_type VARCHAR(10) NOT NULL CHECK (period_type IN ('THANG', 'QUY', 'NAM')),
  period_key  VARCHAR(16) NOT NULL,
  due_date    DATE        NOT NULL,
  note        VARCHAR(300) NOT NULL DEFAULT '',
  UNIQUE (year, period_type, period_key)
);

-- 6. NGHIỆP VỤ 2: DANH MỤC NGÂN HÀNG VN, NGÂN HÀNG & KHOẢN VAY (2 DÒNG)
CREATE TABLE IF NOT EXISTS vietnam_banks (
  id         VARCHAR(64) PRIMARY KEY,
  short_name VARCHAR(60)  NOT NULL,
  full_name  VARCHAR(200) NOT NULL,
  bin_code   VARCHAR(20)  NOT NULL DEFAULT '',
  swift_code VARCHAR(20)  NOT NULL DEFAULT '',
  color_hex  VARCHAR(32)  NOT NULL DEFAULT '#1d4ed8',
  bg_tint    VARCHAR(32)  NOT NULL DEFAULT '#eff6ff',
  is_custom  BOOLEAN      NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS bank_accounts (
  id                     VARCHAR(64) PRIMARY KEY,
  workspace_id           VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
  company_id             VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  bank_name              VARCHAR(120) NOT NULL,
  bank_code              VARCHAR(40)  NOT NULL DEFAULT '',
  account_number         VARCHAR(64)  NOT NULL DEFAULT '',
  is_closed              BOOLEAN      NOT NULL DEFAULT FALSE,
  year                   INTEGER      NOT NULL CHECK (year BETWEEN 2020 AND 2100),
  client_sent_months     TEXT[]       NOT NULL DEFAULT '{}',
  entered_months         TEXT[]       NOT NULL DEFAULT '{}',
  month_notes            JSONB        NOT NULL DEFAULT '{}'::jsonb,
  month_performers       JSONB        NOT NULL DEFAULT '{}'::jsonb,
  responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '',
  performer_names        TEXT[]       NOT NULL DEFAULT '{}',
  note                   VARCHAR(500) NOT NULL DEFAULT '',
  created_by             VARCHAR(128) NOT NULL DEFAULT '',
  created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bank_accounts_company_year ON bank_accounts(company_id, year);

CREATE TABLE IF NOT EXISTS loan_accounts (
  id                     VARCHAR(64) PRIMARY KEY,
  workspace_id           VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
  company_id             VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  bank_name              VARCHAR(120) NOT NULL,
  bank_code              VARCHAR(40)  NOT NULL DEFAULT '',
  contract_number        VARCHAR(80)  NOT NULL DEFAULT '',
  loan_purpose           VARCHAR(300) NOT NULL DEFAULT '',
  year                   INTEGER      NOT NULL CHECK (year BETWEEN 2020 AND 2100),
  doc_received_months    TEXT[]       NOT NULL DEFAULT '{}',
  entered_months         TEXT[]       NOT NULL DEFAULT '{}',
  month_notes            JSONB        NOT NULL DEFAULT '{}'::jsonb,
  month_performers       JSONB        NOT NULL DEFAULT '{}'::jsonb,
  responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '',
  performer_names        TEXT[]       NOT NULL DEFAULT '{}',
  doc_status             VARCHAR(20)  NOT NULL DEFAULT 'THIEU_HO_SO',
  is_closed              BOOLEAN      NOT NULL DEFAULT FALSE,
  note                   VARCHAR(500) NOT NULL DEFAULT '',
  created_by             VARCHAR(128) NOT NULL DEFAULT '',
  created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loan_accounts_company_year ON loan_accounts(company_id, year);

-- 7. NGHIỆP VỤ 3: TRANG TRUY CẬP & KHO NHÀ CUNG CẤP DÙNG CHUNG
CREATE TABLE IF NOT EXISTS portal_presets (
  id           VARCHAR(64) PRIMARY KEY,
  label        VARCHAR(120) NOT NULL,
  category     VARCHAR(20)  NOT NULL,
  portal_name  VARCHAR(160) NOT NULL,
  url_template VARCHAR(500) NOT NULL DEFAULT '',
  color_hex    VARCHAR(32)  NOT NULL DEFAULT '#1d4ed8',
  bg_tint      VARCHAR(32)  NOT NULL DEFAULT '#eff6ff',
  note         VARCHAR(500) NOT NULL DEFAULT '',
  is_custom    BOOLEAN      NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS portal_credentials (
  id                     VARCHAR(64) PRIMARY KEY,
  workspace_id           VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
  company_id             VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  category               VARCHAR(20) NOT NULL
                         CHECK (category IN ('THUE_DVC', 'HDDT_TCT', 'PHAN_MEM_KT', 'HD_BAN_RA', 'BHXH', 'KHAC')),
  portal_name            VARCHAR(160) NOT NULL,
  url                    VARCHAR(500) NOT NULL DEFAULT '',
  username               VARCHAR(160) NOT NULL DEFAULT '',
  password               VARCHAR(200) NOT NULL DEFAULT '',
  pin_code               VARCHAR(64)  NOT NULL DEFAULT '',
  software_version       VARCHAR(80)  NOT NULL DEFAULT '',
  data_file_name         VARCHAR(200) NOT NULL DEFAULT '',
  contact_info           VARCHAR(200) NOT NULL DEFAULT '',
  responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '',
  performer_names        TEXT[]       NOT NULL DEFAULT '{}',
  color_hex              VARCHAR(32)  NOT NULL DEFAULT '',
  note                   VARCHAR(500) NOT NULL DEFAULT '',
  created_by             VARCHAR(128) NOT NULL DEFAULT '',
  created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portals_company ON portal_credentials(company_id);

-- 8. NGHIỆP VỤ 4: BẢNG QUẢN LÝ NHẬP LIỆU (DATA_ENTRIES)
CREATE TABLE IF NOT EXISTS data_entries (
  id                     VARCHAR(64) PRIMARY KEY,
  workspace_id           VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
  company_id             VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  year                   INTEGER     NOT NULL CHECK (year BETWEEN 2020 AND 2100),
  software_mode          VARCHAR(64) NOT NULL DEFAULT '',
  assigned_staff_name    VARCHAR(160) NOT NULL DEFAULT '',
  responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '',
  performer_names        TEXT[]      NOT NULL DEFAULT '{}',
  last_completed_month   INTEGER     NOT NULL DEFAULT 0 CHECK (last_completed_month BETWEEN 0 AND 12),
  months                 JSONB       NOT NULL DEFAULT '{}'::jsonb,
  general_note           VARCHAR(500) NOT NULL DEFAULT '',
  created_by             VARCHAR(128) NOT NULL DEFAULT '',
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, year)
);

-- 9. NGHIỆP VỤ 5: BẢNG CÔNG VIỆC HẰNG NGÀY & ẢNH ĐÍNH KÈM
CREATE TABLE IF NOT EXISTS daily_tasks (
  id                   VARCHAR(64) PRIMARY KEY,
  workspace_id         VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
  request_date         DATE        NOT NULL,
  due_date             DATE,
  company_id           VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  company_name         VARCHAR(200) NOT NULL DEFAULT '',
  title                VARCHAR(300) NOT NULL,
  description          VARCHAR(2000) NOT NULL DEFAULT '',
  status               VARCHAR(20) NOT NULL DEFAULT 'GIAO_VIEC'
                       CHECK (status IN ('GIAO_VIEC', 'DA_NHAN', 'CHO_KET_QUA', 'DA_HOAN_THANH')),
  priority             VARCHAR(20) NOT NULL DEFAULT 'TRUNG_BINH'
                       CHECK (priority IN ('THAP', 'TRUNG_BINH', 'CAO', 'KHAN_CAP')),
  assigned_to_staff_id VARCHAR(64) REFERENCES staff_members(id) ON DELETE SET NULL,
  assigned_to_uid      VARCHAR(128) NOT NULL DEFAULT '',
  assigned_to_name     VARCHAR(120) NOT NULL DEFAULT '',
  performer_names      TEXT[]       NOT NULL DEFAULT '{}',
  assigned_by_uid      VARCHAR(128) NOT NULL DEFAULT '',
  assigned_by_name     VARCHAR(120) NOT NULL DEFAULT '',
  assignee_note        VARCHAR(1500) NOT NULL DEFAULT '',
  attention_note       VARCHAR(1500) NOT NULL DEFAULT '',
  attachment_count     INTEGER     NOT NULL DEFAULT 0,
  completed_at         TIMESTAMPTZ,
  created_by           VARCHAR(128) NOT NULL DEFAULT '',
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_company_status ON daily_tasks(company_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON daily_tasks(due_date);

CREATE TABLE IF NOT EXISTS task_attachments (
  id               VARCHAR(64) PRIMARY KEY,
  task_id          VARCHAR(64) NOT NULL REFERENCES daily_tasks(id) ON DELETE CASCADE,
  file_name        VARCHAR(255) NOT NULL,
  mime_type        VARCHAR(100) NOT NULL,
  data_url         TEXT        NOT NULL,
  uploaded_by_uid  VARCHAR(128) NOT NULL DEFAULT '',
  uploaded_by_name VARCHAR(120) NOT NULL DEFAULT '',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. BẢNG CÁN BỘ QUẢN LÝ & NGƯỜI HƯỚNG DẪN (THUẾ, BHXH, HĐĐT, NGÂN HÀNG)
CREATE TABLE IF NOT EXISTS agency_contacts (
  id                  VARCHAR(64) PRIMARY KEY,
  workspace_id        VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
  company_id          VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  department          VARCHAR(24) NOT NULL
                      CHECK (department IN ('CAN_BO_THUE', 'CAN_BO_BHXH', 'HO_TRO_HDDT', 'CAN_BO_NGAN_HANG', 'HO_TRO_PM', 'KHAC')),
  role_label          VARCHAR(120) NOT NULL DEFAULT '',
  full_name           VARCHAR(120) NOT NULL,
  phone               VARCHAR(32)  NOT NULL DEFAULT '',
  zalo_name           VARCHAR(120) NOT NULL DEFAULT '',
  zalo_image_data_url TEXT         NOT NULL DEFAULT '',
  note                VARCHAR(500) NOT NULL DEFAULT '',
  created_by          VARCHAR(128) NOT NULL DEFAULT '',
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agency_contacts_company ON agency_contacts(company_id, department);

-- 11. BẢNG NHẬT KÝ LƯU TRỮ HỆ THỐNG & CỔNG KẾT NỐI NỘI BỘ
CREATE TABLE IF NOT EXISTS activity_logs (
  id           VARCHAR(64) PRIMARY KEY,
  workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
  actor_uid    VARCHAR(128) NOT NULL DEFAULT '',
  actor_name   VARCHAR(120) NOT NULL DEFAULT '',
  module       VARCHAR(24)  NOT NULL,
  action       VARCHAR(24)  NOT NULL,
  company_id   VARCHAR(64)  NOT NULL DEFAULT '',
  company_name VARCHAR(200) NOT NULL DEFAULT '',
  summary      VARCHAR(600) NOT NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(workspace_id, created_at DESC);

CREATE TABLE IF NOT EXISTS integration_api_keys (
  id           VARCHAR(64) PRIMARY KEY,
  name         VARCHAR(160) NOT NULL,
  key_prefix   VARCHAR(32)  NOT NULL,
  api_key      VARCHAR(160) NOT NULL UNIQUE,
  scopes       TEXT[]       NOT NULL DEFAULT '{}',
  active       BOOLEAN      NOT NULL DEFAULT TRUE,
  last_used_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS integration_webhooks (
  id                VARCHAR(64) PRIMARY KEY,
  name              VARCHAR(160) NOT NULL,
  target_url        VARCHAR(500) NOT NULL,
  secret            VARCHAR(200) NOT NULL DEFAULT '',
  events            TEXT[]       NOT NULL DEFAULT '{"*"}',
  active            BOOLEAN      NOT NULL DEFAULT TRUE,
  last_status       VARCHAR(64)  NOT NULL DEFAULT 'READY',
  last_triggered_at TIMESTAMPTZ
);

-- Gắn trigger tự động cập nhật updated_at
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'staff_members', 'companies', 'tax_types', 'tax_filings',
    'bank_accounts', 'loan_accounts', 'portal_credentials', 'data_entries',
    'daily_tasks', 'agency_contacts'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', tbl, tbl);
  END LOOP;
END $$;
`;

function sqlStr(val: string | undefined | null): string {
  const safe = (val ?? '').replace(/'/g, "''");
  return `'${safe}'`;
}

function sqlDate(val: string | undefined | null): string {
  const trimmed = (val ?? '').trim();
  if (!trimmed || !/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return 'NULL';
  return `'${trimmed}'::date`;
}

function sqlTextArray(arr: string[] | undefined | null): string {
  const list = arr ?? [];
  if (list.length === 0) return `'{}'::text[]`;
  return `ARRAY[${list.map((item) => sqlStr(item)).join(', ')}]::text[]`;
}

function sqlJsonb(obj: unknown): string {
  const json = JSON.stringify(obj ?? {});
  return `${sqlStr(json)}::jsonb`;
}

export interface LivePostgresDumpInput {
  staff: StaffMember[];
  companies: Company[];
  taxTypes: TaxType[];
  taxFilings: TaxFiling[];
  bankAccounts: BankAccount[];
  portalCredentials: PortalCredential[];
  dataEntries: DataEntry[];
  dailyTasks: DailyTask[];
  agencyContacts: AgencyContact[];
}

export function generateLivePostgresSeedSql(data: LivePostgresDumpInput): string {
  const lines: string[] = [
    '-- ============================================================================',
    `-- ACCWORK — DỮ LIỆU XUẤT TỪ HỆ THỐNG (${new Date().toLocaleString('vi-VN')})`,
    '-- Chạy file này SAU KHI đã chạy file 01_schema_postgresql.sql',
    '-- ============================================================================',
    '',
    'BEGIN;',
    '',
  ];

  // 1. Staff
  if (data.staff.length > 0) {
    lines.push('-- 1. NHÂN SỰ & PHÂN QUYỀN');
    data.staff.forEach((s) => {
      lines.push(
        `INSERT INTO staff_members (id, workspace_id, display_name, short_name, title, department, role, linked_uid, active, created_by) VALUES (${sqlStr(s.id)}, 'main', ${sqlStr(s.displayName)}, ${sqlStr(s.shortName)}, ${sqlStr(s.title)}, ${sqlStr(s.department)}, ${sqlStr(s.role)}, ${sqlStr(s.linkedUid)}, ${s.active ? 'TRUE' : 'FALSE'}, ${sqlStr(s.createdBy)}) ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name, short_name = EXCLUDED.short_name, role = EXCLUDED.role, active = EXCLUDED.active;`
      );
    });
    lines.push('');
  }

  const staffIdSet = new Set(data.staff.map((s) => s.id));

  // 2. Companies
  if (data.companies.length > 0) {
    lines.push('-- 2. DANH SÁCH CÔNG TY & HỘ KINH DOANH');
    data.companies.forEach((c) => {
      const assignedStaffSql =
        c.assignedStaffId && staffIdSet.has(c.assignedStaffId)
          ? sqlStr(c.assignedStaffId)
          : 'NULL';
      lines.push(
        `INSERT INTO companies (id, workspace_id, order_index, internal_code, name, tax_code, entity_type, business_type, filing_frequency, assigned_staff_id, assigned_staff_name, performer_names, status, pause_from, pause_to, has_loan, loan_doc_status, loan_note, debt_reconciliation_sent, debt_note, bank_review_note, notes, created_by) VALUES (${sqlStr(c.id)}, 'main', ${Math.trunc(c.orderIndex) || 1}, ${sqlStr(c.internalCode)}, ${sqlStr(c.name)}, ${sqlStr(c.taxCode)}, ${sqlStr(c.entityType)}, ${sqlStr(c.businessType)}, ${sqlStr(c.filingFrequency)}, ${assignedStaffSql}, ${sqlStr(c.assignedStaffName)}, ${sqlTextArray(c.performerNames)}, ${sqlStr(c.status)}, ${sqlDate(c.pauseFrom)}, ${sqlDate(c.pauseTo)}, ${c.hasLoan ? 'TRUE' : 'FALSE'}, ${sqlStr(c.loanDocStatus)}, ${sqlStr(c.loanNote)}, ${c.debtReconciliationSent ? 'TRUE' : 'FALSE'}, ${sqlStr(c.debtNote)}, ${sqlStr(c.bankReviewNote)}, ${sqlStr(c.notes)}, ${sqlStr(c.createdBy)}) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, tax_code = EXCLUDED.tax_code, entity_type = EXCLUDED.entity_type, filing_frequency = EXCLUDED.filing_frequency, assigned_staff_name = EXCLUDED.assigned_staff_name, status = EXCLUDED.status, pause_from = EXCLUDED.pause_from, pause_to = EXCLUDED.pause_to, has_loan = EXCLUDED.has_loan, loan_doc_status = EXCLUDED.loan_doc_status, debt_reconciliation_sent = EXCLUDED.debt_reconciliation_sent;`
      );
    });
    lines.push('');
  }

  const companyIdSet = new Set(data.companies.map((c) => c.id));

  // 3. Tax Types + Mapping
  if (data.taxTypes.length > 0) {
    lines.push('-- 3. LOẠI TỜ KHAI THUẾ & PHÂN BỔ ĐƠN VỊ');
    data.taxTypes.forEach((t) => {
      lines.push(
        `INSERT INTO tax_types (id, workspace_id, code, name, default_period_type, apply_to_all, active, created_by) VALUES (${sqlStr(t.id)}, 'main', ${sqlStr(t.code)}, ${sqlStr(t.name)}, ${sqlStr(t.defaultPeriodType)}, ${t.applyToAll ? 'TRUE' : 'FALSE'}, ${t.active ? 'TRUE' : 'FALSE'}, ${sqlStr(t.createdBy)}) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, apply_to_all = EXCLUDED.apply_to_all;`
      );
      t.companyIds
        .filter((cid) => companyIdSet.has(cid))
        .forEach((cid) => {
          lines.push(
            `INSERT INTO tax_type_companies (tax_type_id, company_id) VALUES (${sqlStr(t.id)}, ${sqlStr(cid)}) ON CONFLICT DO NOTHING;`
          );
        });
    });
    lines.push('');
  }

  const taxTypeIdSet = new Set(data.taxTypes.map((t) => t.id));

  // 4. Tax Filings
  const validFilings = data.taxFilings.filter(
    (f) => companyIdSet.has(f.companyId) && taxTypeIdSet.has(f.taxTypeId)
  );
  if (validFilings.length > 0) {
    lines.push('-- 4. TIẾN ĐỘ KÊ KHAI THUẾ');
    validFilings.forEach((f) => {
      lines.push(
        `INSERT INTO tax_filings (id, workspace_id, company_id, tax_type_id, year, period_type, period_key, has_bang_ke, has_to_khai, submitted_pending, accepted, note, updated_by_name, created_by) VALUES (${sqlStr(f.id)}, 'main', ${sqlStr(f.companyId)}, ${sqlStr(f.taxTypeId)}, ${Math.trunc(f.year)}, ${sqlStr(f.periodType)}, ${sqlStr(f.periodKey)}, ${f.hasBangKe ? 'TRUE' : 'FALSE'}, ${f.hasToKhai ? 'TRUE' : 'FALSE'}, ${f.submittedPending ? 'TRUE' : 'FALSE'}, ${f.accepted ? 'TRUE' : 'FALSE'}, ${sqlStr(f.note)}, ${sqlStr(f.updatedByName)}, ${sqlStr(f.createdBy)}) ON CONFLICT (company_id, tax_type_id, year, period_key) DO UPDATE SET has_bang_ke = EXCLUDED.has_bang_ke, has_to_khai = EXCLUDED.has_to_khai, submitted_pending = EXCLUDED.submitted_pending, accepted = EXCLUDED.accepted, note = EXCLUDED.note;`
      );
    });
    lines.push('');
  }

  // 5. Bank Accounts
  const validBanks = data.bankAccounts.filter((b) => companyIdSet.has(b.companyId));
  if (validBanks.length > 0) {
    lines.push('-- 5. TÀI KHOẢN NGÂN HÀNG');
    validBanks.forEach((b) => {
      lines.push(
        `INSERT INTO bank_accounts (id, workspace_id, company_id, bank_name, account_number, is_closed, year, client_sent_months, entered_months, month_notes, note, created_by) VALUES (${sqlStr(b.id)}, 'main', ${sqlStr(b.companyId)}, ${sqlStr(b.bankName)}, ${sqlStr(b.accountNumber)}, ${b.isClosed ? 'TRUE' : 'FALSE'}, ${Math.trunc(b.year)}, ${sqlTextArray(b.clientSentMonths)}, ${sqlTextArray(b.enteredMonths)}, ${sqlJsonb(b.monthNotes)}, ${sqlStr(b.note)}, ${sqlStr(b.createdBy)}) ON CONFLICT (id) DO UPDATE SET client_sent_months = EXCLUDED.client_sent_months, entered_months = EXCLUDED.entered_months, month_notes = EXCLUDED.month_notes, note = EXCLUDED.note;`
      );
    });
    lines.push('');
  }

  // 6. Portal Credentials
  const validPortals = data.portalCredentials.filter((p) => companyIdSet.has(p.companyId));
  if (validPortals.length > 0) {
    lines.push('-- 6. TRANG TRUY CẬP THUẾ / HÓA ĐƠN / BHXH / PHẦN MỀM');
    validPortals.forEach((p) => {
      lines.push(
        `INSERT INTO portal_credentials (id, workspace_id, company_id, category, portal_name, url, username, password, pin_code, software_version, data_file_name, contact_info, note, created_by) VALUES (${sqlStr(p.id)}, 'main', ${sqlStr(p.companyId)}, ${sqlStr(p.category)}, ${sqlStr(p.portalName)}, ${sqlStr(p.url)}, ${sqlStr(p.username)}, ${sqlStr(p.password)}, ${sqlStr(p.pinCode)}, ${sqlStr(p.softwareVersion)}, ${sqlStr(p.dataFileName)}, ${sqlStr(p.contactInfo)}, ${sqlStr(p.note)}, ${sqlStr(p.createdBy)}) ON CONFLICT (id) DO UPDATE SET url = EXCLUDED.url, username = EXCLUDED.username, password = EXCLUDED.password, pin_code = EXCLUDED.pin_code;`
      );
    });
    lines.push('');
  }

  // 7. Data Entries
  const validEntries = data.dataEntries.filter((e) => companyIdSet.has(e.companyId));
  if (validEntries.length > 0) {
    lines.push('-- 7. TIẾN ĐỘ NHẬP LIỆU HÓA ĐƠN');
    validEntries.forEach((e) => {
      lines.push(
        `INSERT INTO data_entries (id, workspace_id, company_id, year, software_mode, assigned_staff_name, last_completed_month, months, general_note, created_by) VALUES (${sqlStr(e.id)}, 'main', ${sqlStr(e.companyId)}, ${Math.trunc(e.year)}, ${sqlStr(e.softwareMode)}, ${sqlStr(e.assignedStaffName)}, ${Math.trunc(e.lastCompletedMonth)}, ${sqlJsonb(e.months)}, ${sqlStr(e.generalNote)}, ${sqlStr(e.createdBy)}) ON CONFLICT (company_id, year) DO UPDATE SET last_completed_month = EXCLUDED.last_completed_month, months = EXCLUDED.months, assigned_staff_name = EXCLUDED.assigned_staff_name;`
      );
    });
    lines.push('');
  }

  // 8. Daily Tasks
  const validTasks = data.dailyTasks.filter((t) => companyIdSet.has(t.companyId));
  if (validTasks.length > 0) {
    lines.push('-- 8. CÔNG VIỆC HẰNG NGÀY');
    validTasks.forEach((t) => {
      const assignedStaffSql =
        t.assignedToStaffId && staffIdSet.has(t.assignedToStaffId)
          ? sqlStr(t.assignedToStaffId)
          : 'NULL';
      lines.push(
        `INSERT INTO daily_tasks (id, workspace_id, request_date, due_date, company_id, company_name, title, description, status, priority, assigned_to_staff_id, assigned_to_uid, assigned_to_name, assigned_by_uid, assigned_by_name, assignee_note, attention_note, attachment_count, created_by) VALUES (${sqlStr(t.id)}, 'main', ${sqlDate(t.requestDate) === 'NULL' ? 'CURRENT_DATE' : sqlDate(t.requestDate)}, ${sqlDate(t.dueDate)}, ${sqlStr(t.companyId)}, ${sqlStr(t.companyName)}, ${sqlStr(t.title)}, ${sqlStr(t.description)}, ${sqlStr(t.status)}, ${sqlStr(t.priority)}, ${assignedStaffSql}, ${sqlStr(t.assignedToUid)}, ${sqlStr(t.assignedToName)}, ${sqlStr(t.assignedByUid)}, ${sqlStr(t.assignedByName)}, ${sqlStr(t.assigneeNote)}, ${sqlStr(t.attentionNote)}, ${Math.trunc(t.attachmentCount)}, ${sqlStr(t.createdBy)}) ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, assignee_note = EXCLUDED.assignee_note;`
      );
    });
    lines.push('');
  }

  // 9. Agency Contacts
  const validContacts = data.agencyContacts.filter((ct) => companyIdSet.has(ct.companyId));
  if (validContacts.length > 0) {
    lines.push('-- 9. CÁN BỘ QUẢN LÝ & NGƯỜI HƯỚNG DẪN (THUẾ, BHXH, HĐĐT, NGÂN HÀNG)');
    validContacts.forEach((ct) => {
      lines.push(
        `INSERT INTO agency_contacts (id, workspace_id, company_id, department, role_label, full_name, phone, zalo_name, zalo_image_data_url, note, created_by) VALUES (${sqlStr(ct.id)}, 'main', ${sqlStr(ct.companyId)}, ${sqlStr(ct.department)}, ${sqlStr(ct.roleLabel)}, ${sqlStr(ct.fullName)}, ${sqlStr(ct.phone)}, ${sqlStr(ct.zaloName)}, ${sqlStr(ct.zaloImageDataUrl)}, ${sqlStr(ct.note)}, ${sqlStr(ct.createdBy)}) ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone, zalo_name = EXCLUDED.zalo_name, note = EXCLUDED.note;`
      );
    });
    lines.push('');
  }

  lines.push('COMMIT;');
  return lines.join('\n');
}

export const POSTGRES_SAMPLE_SEED_SQL = `-- ============================================================================
-- ACCWORK — DỮ LIỆU MẪU CHUẨN ĐỂ TẠO DATA POSTGRESQL NHANH
-- Chạy file này sau khi đã chạy 01_schema_postgresql.sql
-- ============================================================================

BEGIN;

-- 1. Thêm Nhân sự kế toán mẫu
INSERT INTO staff_members (id, workspace_id, display_name, short_name, title, department, role, active)
VALUES
  ('staff_admin', 'main', 'Phạm Văn Quốc', 'Quốc', 'Kế toán trưởng', 'Ban Giám Đốc', 'ADMIN', TRUE),
  ('staff_hvan',  'main', 'Nguyễn Thị Hải Vân', 'H Vân', 'Kế toán tổng hợp', 'Kế toán Thuế', 'FULL_ACCESS', TRUE),
  ('staff_cthuy', 'main', 'Trần Thị Thúy', 'C Thúy', 'Kế toán viên', 'Kế toán Thuế', 'FULL_ACCESS', TRUE)
ON CONFLICT (id) DO NOTHING;

-- 2. Thêm 1 Doanh nghiệp + 1 Hộ kinh doanh mẫu vào bảng gốc
INSERT INTO companies (
  id, workspace_id, order_index, internal_code, name, tax_code,
  entity_type, business_type, filing_frequency,
  assigned_staff_id, assigned_staff_name, status,
  has_loan, loan_doc_status, loan_note,
  debt_reconciliation_sent, debt_note, notes
) VALUES
  (
    'comp_dn001', 'main', 1, 'DN001', 'Công ty TNHH Hà Nam Ninh', '0700765685',
    'DOANH_NGHIEP', 'Thương mại VLXD', 'THANG',
    'staff_hvan', 'H Vân', 'DANG_HOAT_DONG',
    TRUE, 'THIEU_HO_SO', 'Thiếu khế ước nhận nợ tháng 08',
    TRUE, 'Đã gửi ĐCCN hết Q3', 'Kê khai theo tháng + Tài nguyên'
  ),
  (
    'comp_hkd001', 'main', 1, 'HKD001', 'Hộ KD Cửa hàng Minh Phát', '8012345678',
    'HO_KINH_DOANH', 'Bán lẻ tạp hóa', 'QUY',
    'staff_cthuy', 'C Thúy', 'DANG_HOAT_DONG',
    FALSE, 'KHONG_VAY', '',
    FALSE, '', 'Xuất hóa đơn máy tính tiền'
  )
ON CONFLICT (id) DO NOTHING;

-- 3. Loại tờ khai chuẩn
INSERT INTO tax_types (id, workspace_id, code, name, default_period_type, apply_to_all)
VALUES
  ('tt_gtgt',     'main', 'GTGT',       'Tờ khai Thuế GTGT (01/GTGT)', 'QUY',   TRUE),
  ('tt_05kk',     'main', '05/KK-TNCN', 'Tờ khai khấu trừ TNCN (05/KK-TNCN)', 'QUY', TRUE),
  ('tt_tainguyen','main', 'TAI_NGUYEN', 'Tờ khai Thuế Tài nguyên (01/TAIN)', 'THANG', FALSE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO tax_type_companies (tax_type_id, company_id)
VALUES ('tt_tainguyen', 'comp_dn001')
ON CONFLICT DO NOTHING;

-- 4. Tiến độ kê khai mẫu (Thẻ 1)
INSERT INTO tax_filings (
  id, workspace_id, company_id, tax_type_id, year, period_type, period_key,
  has_bang_ke, has_to_khai, submitted_pending, accepted, note, updated_by_name
) VALUES
  ('tf_dn001_gtgt_t9', 'main', 'comp_dn001', 'tt_gtgt', 2026, 'THANG', 'T9',
   TRUE, TRUE, FALSE, TRUE, 'Còn khấu trừ chuyển kỳ sau', 'H Vân'),
  ('tf_hkd001_gtgt_q3', 'main', 'comp_hkd001', 'tt_gtgt', 2026, 'QUY', 'Q3',
   TRUE, TRUE, TRUE, FALSE, 'Đã nộp chờ cơ quan thuế chấp nhận', 'C Thúy')
ON CONFLICT (company_id, tax_type_id, year, period_key) DO NOTHING;

-- 5. Ngân hàng mẫu (Thẻ 2)
INSERT INTO bank_accounts (
  id, workspace_id, company_id, bank_name, account_number, year,
  client_sent_months, entered_months, note
) VALUES
  (
    'bank_dn001_vtb', 'main', 'comp_dn001', 'VietinBank', '102010002442152', 2026,
    ARRAY['T1','T2','T3','T4','T5','T6','T7','T8','T9'],
    ARRAY['T1','T2','T3','T4','T5','T6','T7','T8'],
    'Đã nhập xong T1-T8, còn T9 chờ đối chiếu phí'
  )
ON CONFLICT (id) DO NOTHING;

-- 6. Trang truy cập mẫu (Thẻ 3)
INSERT INTO portal_credentials (
  id, workspace_id, company_id, category, portal_name, url, username, password, pin_code
) VALUES
  ('pt_dn001_thue', 'main', 'comp_dn001', 'THUE_DVC', 'Dịch vụ công Thuế',
   'https://dichvucong.gdt.gov.vn/tthc/homelogin', '0700765685-QL', 'AccS2022@@', '123456'),
  ('pt_dn001_misa', 'main', 'comp_dn001', 'HD_BAN_RA', 'MISA Meinvoice',
   'https://app.meinvoice.vn', 'ketoan@hanamninh.vn', 'Misa@2026', '')
ON CONFLICT (id) DO NOTHING;

-- 7. Tiến độ nhập liệu mẫu (Thẻ 4)
INSERT INTO data_entries (
  id, workspace_id, company_id, year, software_mode, assigned_staff_name,
  last_completed_month, months, general_note
) VALUES
  (
    'de_dn001_2026', 'main', 'comp_dn001', 2026, 'MISA ASP', 'H Vân', 8,
    '{"T8":{"cm":24,"km":3,"mtt":0,"dauRa":18,"done":true,"note":"Đã khớp bảng kê"}}'::jsonb,
    'Đã khóa sổ nhập liệu hết Tháng 8/2026'
  )
ON CONFLICT (company_id, year) DO NOTHING;

-- 8. Cán bộ quản lý Thuế / BHXH mẫu
INSERT INTO agency_contacts (
  id, workspace_id, company_id, department, role_label, full_name, phone, zalo_name, note
) VALUES
  (
    'ac_dn001_thue', 'main', 'comp_dn001', 'CAN_BO_THUE',
    'Chuyên quản Thuế Chi cục khu vực', 'Anh Nguyễn Văn Tuấn', '0912345678',
    'Tuấn Thuế Phủ Lý', 'Liên hệ khi cần giải trình tờ khai bổ sung'
  )
ON CONFLICT (id) DO NOTHING;

-- 9. Công việc hằng ngày mẫu (Thẻ 5)
INSERT INTO daily_tasks (
  id, workspace_id, request_date, due_date, company_id, company_name,
  title, description, status, priority, assigned_to_staff_id, assigned_to_name,
  assigned_by_name, attention_note
) VALUES
  (
    'task_dn001_01', 'main', CURRENT_DATE, CURRENT_DATE + INTERVAL '3 days',
    'comp_dn001', 'Công ty TNHH Hà Nam Ninh',
    'Lấy khế ước nhận nợ T8 và hạch toán sao kê T9 VietinBank',
    'Nhắc giám đốc chụp ảnh khế ước qua Zalo và gửi bảng sao kê T9',
    'DA_NHAN', 'CAO', 'staff_hvan', 'H Vân', 'Quốc', 'Ưu tiên xử lý trước kỳ báo cáo'
  )
ON CONFLICT (id) DO NOTHING;

COMMIT;
`;
