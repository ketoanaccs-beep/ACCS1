-- ============================================================================
-- ACCWORK — CẤU TRÚC CƠ SỞ DỮ LIỆU POSTGRESQL (PostgreSQL 14+)
-- Hệ thống quản lý công việc Kế toán Doanh nghiệp & Hộ kinh doanh
-- Phiên bản đầy đủ tương thích 100% với toàn bộ 12 nhóm tính năng mới
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Không gian làm việc
CREATE TABLE IF NOT EXISTS workspaces (
  id           VARCHAR(64) PRIMARY KEY,
  name         VARCHAR(160) NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO workspaces (id, name)
VALUES ('main', 'AccWork — Không gian làm việc chính')
ON CONFLICT (id) DO NOTHING;

-- 2. Tài khoản đăng nhập & Phân quyền nội bộ
CREATE TABLE IF NOT EXISTS accounts (
  id              VARCHAR(64) PRIMARY KEY,
  workspace_id    VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
  username        VARCHAR(64) NOT NULL,
  display_name    VARCHAR(120) NOT NULL,
  short_name      VARCHAR(40) NOT NULL,
  title           VARCHAR(120) NOT NULL DEFAULT '',
  department      VARCHAR(120) NOT NULL DEFAULT '',
  role            VARCHAR(20) NOT NULL DEFAULT 'ADD_ONLY'
                  CHECK (role IN ('ADMIN', 'FULL_ACCESS', 'ADD_ONLY', 'READ_ONLY')),
  password_hash   VARCHAR(128) NOT NULL,
  salt            VARCHAR(64) NOT NULL,
  is_system_admin BOOLEAN NOT NULL DEFAULT FALSE,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_by      VARCHAR(128) NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, username)
);

CREATE INDEX IF NOT EXISTS idx_accounts_username ON accounts(workspace_id, username);

-- 3. Nhân sự & Phân quyền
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

-- 4. Bảng danh mục gốc Công ty & Hộ kinh doanh (hỗ trợ Tạm dừng từ/đến & Kho hết hợp đồng)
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

-- 5. Loại tờ khai thuế & Bảng trung gian chọn công ty áp dụng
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

CREATE TABLE IF NOT EXISTS tax_type_companies (
  tax_type_id  VARCHAR(64) NOT NULL REFERENCES tax_types(id) ON DELETE CASCADE,
  company_id   VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  PRIMARY KEY (tax_type_id, company_id)
);

-- 6. Nghiệp vụ 1: Kê khai thuế & Cấu hình thời hạn nộp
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

-- 7. Danh mục Ngân hàng Việt Nam & Nghiệp vụ 2: Ngân hàng + Khoản vay (2 dòng)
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

-- 8. Nghiệp vụ 3: Trang truy cập & Kho mẫu nhà cung cấp dùng chung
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

-- 9. Nghiệp vụ 4: Quản lý nhập liệu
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

-- 10. Nghiệp vụ 5: Công việc hằng ngày & Ảnh đính kèm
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

-- 11. Cán bộ quản lý & Người hướng dẫn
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

-- 12. Nhật ký lưu trữ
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

-- 13. Cổng kết nối phần mềm nội bộ (API Keys & Webhooks)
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

CREATE TABLE IF NOT EXISTS webhook_logs (
  id         VARCHAR(64) PRIMARY KEY,
  webhook_id VARCHAR(64) REFERENCES integration_webhooks(id) ON DELETE CASCADE,
  event      VARCHAR(120) NOT NULL,
  target_url VARCHAR(500) NOT NULL,
  status     VARCHAR(64)  NOT NULL,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Trigger cập nhật updated_at
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'accounts', 'staff_members', 'companies', 'tax_types', 'tax_filings',
    'bank_accounts', 'loan_accounts', 'portal_credentials', 'data_entries',
    'daily_tasks', 'agency_contacts'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', tbl, tbl);
  END LOOP;
END $$;
