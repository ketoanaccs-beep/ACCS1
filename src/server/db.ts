import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

export interface DbConfig {
  connectionString?: string;
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  ssl?: boolean | object;
}

function getPoolConfig(): DbConfig {
  const connectionString =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.PG_CONNECTION_STRING;

  if (connectionString) {
    const isLocal =
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1');
    return {
      connectionString,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    };
  }

  const host = process.env.PGHOST || 'localhost';
  const port = parseInt(process.env.PGPORT || '5432', 10);
  const user = process.env.PGUSER || 'postgres';
  const password = process.env.PGPASSWORD || 'postgres';
  const database = process.env.PGDATABASE || 'accwork_db';

  const isLocal = host === 'localhost' || host === '127.0.0.1';

  return {
    host,
    port,
    user,
    password,
    database,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  };
}

let pool: pg.Pool | null = null;
let isPostgresConnected = false;
let lastConnectionError: string | null = null;
let lastServerVersion: string | null = null;

export function getPool(): pg.Pool {
  if (!pool) {
    const config = getPoolConfig();
    pool = new Pool({
      ...config,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 4000,
    });

    pool.on('error', (err) => {
      console.warn('[PostgreSQL Pool Error]:', err.message);
      isPostgresConnected = false;
      lastConnectionError = err.message;
    });
  }
  return pool;
}

export async function testConnection(): Promise<{
  connected: boolean;
  database: string;
  host: string;
  version?: string;
  error?: string;
}> {
  const p = getPool();
  const config = getPoolConfig();
  const dbName =
    config.database ||
    (config.connectionString
      ? config.connectionString.split('/').pop()?.split('?')[0] || 'accwork_db'
      : 'accwork_db');
  const hostName = config.host || 'localhost';

  try {
    const client = await p.connect();
    try {
      const verRes = await client.query('SELECT version() AS ver');
      const ver = String(verRes.rows[0]?.ver || '').split(',')[0];
      isPostgresConnected = true;
      lastConnectionError = null;
      lastServerVersion = ver;
      return { connected: true, database: dbName, host: hostName, version: ver };
    } finally {
      client.release();
    }
  } catch (err: any) {
    isPostgresConnected = false;
    lastConnectionError = err.message;
    return {
      connected: false,
      database: dbName,
      host: hostName,
      error: err.message,
    };
  }
}

export function isConnected(): boolean {
  return isPostgresConnected;
}

export function getLastDbError(): string | null {
  return lastConnectionError;
}

export function getSqlReadiness() {
  const rootDir = process.cwd();
  const hasEnvFile = fs.existsSync(path.join(rootDir, '.env'));
  const hasEnvExample = fs.existsSync(path.join(rootDir, '.env.example'));
  const hasDockerCompose = fs.existsSync(path.join(rootDir, 'docker-compose.yml'));
  const hasSchemaSql = fs.existsSync(path.join(rootDir, 'database', '01_schema_postgresql.sql'));
  const hasSeedSql = fs.existsSync(path.join(rootDir, 'database', '02_seed_sample_data.sql'));
  const hasGuideMd = fs.existsSync(path.join(rootDir, 'HUONG_DAN_KET_NOI_SQL.md'));

  const hasExcelCompany = fs.existsSync(
    path.join(rootDir, 'public', 'templates', 'Mau_Nhap_Cong_Ty_Va_5_The.xlsx')
  );
  const hasExcelHkd = fs.existsSync(
    path.join(rootDir, 'public', 'templates', 'Mau_Nhap_Ho_Kinh_Doanh_Va_5_The.xlsx')
  );
  const hasExcelBank = fs.existsSync(
    path.join(rootDir, 'public', 'templates', 'Mau_Nhap_Ngan_Hang_Nhieu_TK.xlsx')
  );

  const envDatabaseConfigured = Boolean(
    process.env.DATABASE_URL ||
      process.env.POSTGRES_URL ||
      process.env.PG_CONNECTION_STRING ||
      process.env.PGHOST
  );

  return {
    sqlEngine: 'PostgreSQL 14+',
    driverInstalled: true,
    envDatabaseConfigured,
    postgresConnected: isPostgresConnected,
    serverVersion: lastServerVersion,
    files: {
      envFile: hasEnvFile,
      envExample: hasEnvExample,
      dockerCompose: hasDockerCompose,
      schemaSql: hasSchemaSql,
      seedSql: hasSeedSql,
      guideMd: hasGuideMd,
      excelTemplatesReady: hasExcelCompany && hasExcelHkd && hasExcelBank,
    },
  };
}

// ============================================================================
// AUTO-MIGRATION ENGINE (Idempotent Schema Definition & Migration)
// ============================================================================
export async function runAutoMigration(): Promise<{
  success: boolean;
  message: string;
  tablesCreated: string[];
}> {
  const p = getPool();
  const client = await p.connect();

  const tables = [
    'workspaces',
    'accounts',
    'staff_members',
    'companies',
    'tax_types',
    'tax_type_companies',
    'tax_filings',
    'tax_deadlines',
    'vietnam_banks',
    'bank_accounts',
    'loan_accounts',
    'portal_presets',
    'portal_credentials',
    'data_entries',
    'daily_tasks',
    'task_attachments',
    'agency_contacts',
    'activity_logs',
    'integration_api_keys',
    'integration_webhooks',
    'webhook_logs',
  ];

  try {
    await client.query('BEGIN');

    // 1. Extensions & Trigger Helpers
    await client.query(`
      CREATE EXTENSION IF NOT EXISTS "pgcrypto";

      CREATE OR REPLACE FUNCTION set_updated_at()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    // 2. Workspaces
    await client.query(`
      CREATE TABLE IF NOT EXISTS workspaces (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(160) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      INSERT INTO workspaces (id, name)
      VALUES ('main', 'AccWork — Không gian làm việc chính')
      ON CONFLICT (id) DO NOTHING;
    `);

    // 3. Accounts
    await client.query(`
      CREATE TABLE IF NOT EXISTS accounts (
        id VARCHAR(64) PRIMARY KEY,
        workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
        username VARCHAR(64) NOT NULL,
        display_name VARCHAR(120) NOT NULL,
        short_name VARCHAR(40) NOT NULL,
        title VARCHAR(120) NOT NULL DEFAULT '',
        department VARCHAR(120) NOT NULL DEFAULT '',
        role VARCHAR(20) NOT NULL DEFAULT 'ADD_ONLY'
             CHECK (role IN ('ADMIN', 'FULL_ACCESS', 'ADD_ONLY', 'READ_ONLY')),
        password_hash VARCHAR(128) NOT NULL,
        salt VARCHAR(64) NOT NULL,
        is_system_admin BOOLEAN NOT NULL DEFAULT FALSE,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_by VARCHAR(128) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (workspace_id, username)
      );

      CREATE INDEX IF NOT EXISTS idx_accounts_username ON accounts(workspace_id, username);
    `);

    // 4. Staff Members
    await client.query(`
      CREATE TABLE IF NOT EXISTS staff_members (
        id VARCHAR(64) PRIMARY KEY,
        workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
        display_name VARCHAR(120) NOT NULL,
        short_name VARCHAR(40) NOT NULL,
        title VARCHAR(120) NOT NULL DEFAULT '',
        department VARCHAR(120) NOT NULL DEFAULT 'Kế toán',
        role VARCHAR(20) NOT NULL DEFAULT 'READ_ONLY'
             CHECK (role IN ('ADMIN', 'FULL_ACCESS', 'ADD_ONLY', 'READ_ONLY')),
        linked_uid VARCHAR(128) NOT NULL DEFAULT '',
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_by VARCHAR(128) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_staff_workspace ON staff_members(workspace_id);
    `);

    // 5. Companies & Business Households
    await client.query(`
      CREATE TABLE IF NOT EXISTS companies (
        id VARCHAR(64) PRIMARY KEY,
        workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
        order_index INTEGER NOT NULL DEFAULT 1,
        internal_code VARCHAR(32) NOT NULL,
        name VARCHAR(200) NOT NULL,
        tax_code VARCHAR(32) NOT NULL DEFAULT '',
        entity_type VARCHAR(20) NOT NULL DEFAULT 'DOANH_NGHIEP'
                    CHECK (entity_type IN ('DOANH_NGHIEP', 'HO_KINH_DOANH')),
        business_type VARCHAR(160) NOT NULL DEFAULT '',
        filing_frequency VARCHAR(10) NOT NULL DEFAULT 'QUY'
                         CHECK (filing_frequency IN ('THANG', 'QUY')),
        assigned_staff_id VARCHAR(64) REFERENCES staff_members(id) ON DELETE SET NULL,
        assigned_staff_name VARCHAR(80) NOT NULL DEFAULT '',
        performer_names TEXT[] NOT NULL DEFAULT '{}',
        status VARCHAR(24) NOT NULL DEFAULT 'DANG_HOAT_DONG'
               CHECK (status IN ('DANG_HOAT_DONG', 'TAM_DUNG', 'NGUNG_HOAT_DONG', 'HET_HOP_DONG')),
        pause_from DATE,
        pause_to DATE,
        contract_ended_at DATE,
        contract_end_reason VARCHAR(500) NOT NULL DEFAULT '',
        contract_renewed_at DATE,
        tax_type_configs JSONB NOT NULL DEFAULT '{}'::jsonb,
        has_loan BOOLEAN NOT NULL DEFAULT FALSE,
        loan_doc_status VARCHAR(20) NOT NULL DEFAULT 'KHONG_VAY'
                        CHECK (loan_doc_status IN ('KHONG_VAY', 'DU_HO_SO', 'THIEU_HO_SO')),
        loan_note VARCHAR(500) NOT NULL DEFAULT '',
        debt_reconciliation_sent BOOLEAN NOT NULL DEFAULT FALSE,
        debt_note VARCHAR(500) NOT NULL DEFAULT '',
        bank_review_note VARCHAR(500) NOT NULL DEFAULT '',
        notes VARCHAR(1000) NOT NULL DEFAULT '',
        created_by VARCHAR(128) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (workspace_id, internal_code)
      );

      CREATE INDEX IF NOT EXISTS idx_companies_scope ON companies(workspace_id, entity_type, order_index);
      CREATE INDEX IF NOT EXISTS idx_companies_tax_code ON companies(tax_code);
    `);

    // 6. Tax Types & Bridge Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS tax_types (
        id VARCHAR(64) PRIMARY KEY,
        workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(160) NOT NULL,
        default_period_type VARCHAR(10) NOT NULL DEFAULT 'QUY'
                            CHECK (default_period_type IN ('THANG', 'QUY', 'NAM')),
        apply_to_all BOOLEAN NOT NULL DEFAULT FALSE,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_by VARCHAR(128) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (workspace_id, code)
      );

      CREATE TABLE IF NOT EXISTS tax_type_companies (
        tax_type_id VARCHAR(64) NOT NULL REFERENCES tax_types(id) ON DELETE CASCADE,
        company_id VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        PRIMARY KEY (tax_type_id, company_id)
      );
    `);

    // 7. Tax Filings & Deadlines
    await client.query(`
      CREATE TABLE IF NOT EXISTS tax_filings (
        id VARCHAR(64) PRIMARY KEY,
        workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
        company_id VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        tax_type_id VARCHAR(64) NOT NULL REFERENCES tax_types(id) ON DELETE CASCADE,
        year INTEGER NOT NULL CHECK (year BETWEEN 2020 AND 2100),
        period_type VARCHAR(10) NOT NULL CHECK (period_type IN ('THANG', 'QUY', 'NAM')),
        period_key VARCHAR(16) NOT NULL,
        has_bang_ke BOOLEAN NOT NULL DEFAULT FALSE,
        has_to_khai BOOLEAN NOT NULL DEFAULT FALSE,
        submitted_pending BOOLEAN NOT NULL DEFAULT FALSE,
        accepted BOOLEAN NOT NULL DEFAULT FALSE,
        note VARCHAR(500) NOT NULL DEFAULT '',
        responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '',
        performer_names TEXT[] NOT NULL DEFAULT '{}',
        updated_by_name VARCHAR(120) NOT NULL DEFAULT '',
        created_by VARCHAR(128) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, tax_type_id, year, period_key)
      );

      CREATE INDEX IF NOT EXISTS idx_tax_filings_lookup ON tax_filings(workspace_id, year, period_key);

      CREATE TABLE IF NOT EXISTS tax_deadlines (
        id VARCHAR(64) PRIMARY KEY,
        year INTEGER NOT NULL,
        period_type VARCHAR(10) NOT NULL CHECK (period_type IN ('THANG', 'QUY', 'NAM')),
        period_key VARCHAR(16) NOT NULL,
        due_date DATE NOT NULL,
        note VARCHAR(300) NOT NULL DEFAULT '',
        UNIQUE (year, period_type, period_key)
      );
    `);

    // 8. Vietnam Banks Directory, Bank Accounts & Loan Accounts
    await client.query(`
      CREATE TABLE IF NOT EXISTS vietnam_banks (
        id VARCHAR(64) PRIMARY KEY,
        short_name VARCHAR(60) NOT NULL,
        full_name VARCHAR(200) NOT NULL,
        bin_code VARCHAR(20) NOT NULL DEFAULT '',
        swift_code VARCHAR(20) NOT NULL DEFAULT '',
        color_hex VARCHAR(32) NOT NULL DEFAULT '#1d4ed8',
        bg_tint VARCHAR(32) NOT NULL DEFAULT '#eff6ff',
        is_custom BOOLEAN NOT NULL DEFAULT FALSE
      );

      CREATE TABLE IF NOT EXISTS bank_accounts (
        id VARCHAR(64) PRIMARY KEY,
        workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
        company_id VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        bank_name VARCHAR(120) NOT NULL,
        bank_code VARCHAR(40) NOT NULL DEFAULT '',
        account_number VARCHAR(64) NOT NULL DEFAULT '',
        is_closed BOOLEAN NOT NULL DEFAULT FALSE,
        year INTEGER NOT NULL CHECK (year BETWEEN 2020 AND 2100),
        client_sent_months TEXT[] NOT NULL DEFAULT '{}',
        entered_months TEXT[] NOT NULL DEFAULT '{}',
        month_notes JSONB NOT NULL DEFAULT '{}'::jsonb,
        month_performers JSONB NOT NULL DEFAULT '{}'::jsonb,
        responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '',
        performer_names TEXT[] NOT NULL DEFAULT '{}',
        note VARCHAR(500) NOT NULL DEFAULT '',
        created_by VARCHAR(128) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_bank_accounts_company_year ON bank_accounts(company_id, year);

      CREATE TABLE IF NOT EXISTS loan_accounts (
        id VARCHAR(64) PRIMARY KEY,
        workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
        company_id VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        bank_name VARCHAR(120) NOT NULL,
        bank_code VARCHAR(40) NOT NULL DEFAULT '',
        contract_number VARCHAR(80) NOT NULL DEFAULT '',
        loan_purpose VARCHAR(300) NOT NULL DEFAULT '',
        year INTEGER NOT NULL CHECK (year BETWEEN 2020 AND 2100),
        doc_received_months TEXT[] NOT NULL DEFAULT '{}',
        entered_months TEXT[] NOT NULL DEFAULT '{}',
        month_notes JSONB NOT NULL DEFAULT '{}'::jsonb,
        month_performers JSONB NOT NULL DEFAULT '{}'::jsonb,
        responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '',
        performer_names TEXT[] NOT NULL DEFAULT '{}',
        doc_status VARCHAR(20) NOT NULL DEFAULT 'THIEU_HO_SO',
        is_closed BOOLEAN NOT NULL DEFAULT FALSE,
        note VARCHAR(500) NOT NULL DEFAULT '',
        created_by VARCHAR(128) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_loan_accounts_company_year ON loan_accounts(company_id, year);
    `);

    // 9. Portal Presets & Credentials
    await client.query(`
      CREATE TABLE IF NOT EXISTS portal_presets (
        id VARCHAR(64) PRIMARY KEY,
        label VARCHAR(120) NOT NULL,
        category VARCHAR(20) NOT NULL,
        portal_name VARCHAR(160) NOT NULL,
        url_template VARCHAR(500) NOT NULL DEFAULT '',
        color_hex VARCHAR(32) NOT NULL DEFAULT '#1d4ed8',
        bg_tint VARCHAR(32) NOT NULL DEFAULT '#eff6ff',
        note VARCHAR(500) NOT NULL DEFAULT '',
        is_custom BOOLEAN NOT NULL DEFAULT FALSE
      );

      CREATE TABLE IF NOT EXISTS portal_credentials (
        id VARCHAR(64) PRIMARY KEY,
        workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
        company_id VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        category VARCHAR(20) NOT NULL
                 CHECK (category IN ('THUE_DVC', 'HDDT_TCT', 'PHAN_MEM_KT', 'HD_BAN_RA', 'BHXH', 'KHAC')),
        portal_name VARCHAR(160) NOT NULL,
        url VARCHAR(500) NOT NULL DEFAULT '',
        username VARCHAR(160) NOT NULL DEFAULT '',
        password VARCHAR(200) NOT NULL DEFAULT '',
        pin_code VARCHAR(64) NOT NULL DEFAULT '',
        software_version VARCHAR(80) NOT NULL DEFAULT '',
        data_file_name VARCHAR(200) NOT NULL DEFAULT '',
        contact_info VARCHAR(200) NOT NULL DEFAULT '',
        responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '',
        performer_names TEXT[] NOT NULL DEFAULT '{}',
        color_hex VARCHAR(32) NOT NULL DEFAULT '',
        note VARCHAR(500) NOT NULL DEFAULT '',
        created_by VARCHAR(128) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_portals_company ON portal_credentials(company_id);
    `);

    // 10. Data Entries
    await client.query(`
      CREATE TABLE IF NOT EXISTS data_entries (
        id VARCHAR(64) PRIMARY KEY,
        workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
        company_id VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        year INTEGER NOT NULL CHECK (year BETWEEN 2020 AND 2100),
        software_mode VARCHAR(64) NOT NULL DEFAULT '',
        assigned_staff_name VARCHAR(160) NOT NULL DEFAULT '',
        responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '',
        performer_names TEXT[] NOT NULL DEFAULT '{}',
        last_completed_month INTEGER NOT NULL DEFAULT 0 CHECK (last_completed_month BETWEEN 0 AND 12),
        months JSONB NOT NULL DEFAULT '{}'::jsonb,
        general_note VARCHAR(500) NOT NULL DEFAULT '',
        created_by VARCHAR(128) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, year)
      );
    `);

    // 11. Daily Tasks & Attachments
    await client.query(`
      CREATE TABLE IF NOT EXISTS daily_tasks (
        id VARCHAR(64) PRIMARY KEY,
        workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
        request_date DATE NOT NULL,
        due_date DATE,
        company_id VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        company_name VARCHAR(200) NOT NULL DEFAULT '',
        title VARCHAR(300) NOT NULL,
        description VARCHAR(2000) NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'GIAO_VIEC'
               CHECK (status IN ('GIAO_VIEC', 'DA_NHAN', 'CHO_KET_QUA', 'DA_HOAN_THANH')),
        priority VARCHAR(20) NOT NULL DEFAULT 'TRUNG_BINH'
                 CHECK (priority IN ('THAP', 'TRUNG_BINH', 'CAO', 'KHAN_CAP')),
        assigned_to_staff_id VARCHAR(64) REFERENCES staff_members(id) ON DELETE SET NULL,
        assigned_to_uid VARCHAR(128) NOT NULL DEFAULT '',
        assigned_to_name VARCHAR(120) NOT NULL DEFAULT '',
        performer_names TEXT[] NOT NULL DEFAULT '{}',
        assigned_by_uid VARCHAR(128) NOT NULL DEFAULT '',
        assigned_by_name VARCHAR(120) NOT NULL DEFAULT '',
        assignee_note VARCHAR(1500) NOT NULL DEFAULT '',
        attention_note VARCHAR(1500) NOT NULL DEFAULT '',
        attachment_count INTEGER NOT NULL DEFAULT 0,
        completed_at TIMESTAMPTZ,
        created_by VARCHAR(128) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_company_status ON daily_tasks(company_id, status);
      CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON daily_tasks(due_date);

      CREATE TABLE IF NOT EXISTS task_attachments (
        id VARCHAR(64) PRIMARY KEY,
        task_id VARCHAR(64) NOT NULL REFERENCES daily_tasks(id) ON DELETE CASCADE,
        file_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(100) NOT NULL,
        data_url TEXT NOT NULL,
        uploaded_by_uid VARCHAR(128) NOT NULL DEFAULT '',
        uploaded_by_name VARCHAR(120) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 12. Agency Contacts
    await client.query(`
      CREATE TABLE IF NOT EXISTS agency_contacts (
        id VARCHAR(64) PRIMARY KEY,
        workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
        company_id VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        department VARCHAR(24) NOT NULL
                   CHECK (department IN ('CAN_BO_THUE', 'CAN_BO_BHXH', 'HO_TRO_HDDT', 'CAN_BO_NGAN_HANG', 'HO_TRO_PM', 'KHAC')),
        role_label VARCHAR(120) NOT NULL DEFAULT '',
        full_name VARCHAR(120) NOT NULL,
        phone VARCHAR(32) NOT NULL DEFAULT '',
        zalo_name VARCHAR(120) NOT NULL DEFAULT '',
        zalo_image_data_url TEXT NOT NULL DEFAULT '',
        note VARCHAR(500) NOT NULL DEFAULT '',
        created_by VARCHAR(128) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_agency_contacts_company ON agency_contacts(company_id, department);
    `);

    // 13. Activity Logs
    await client.query(`
      CREATE TABLE IF NOT EXISTS activity_logs (
        id VARCHAR(64) PRIMARY KEY,
        workspace_id VARCHAR(64) NOT NULL DEFAULT 'main' REFERENCES workspaces(id) ON DELETE CASCADE,
        actor_uid VARCHAR(128) NOT NULL DEFAULT '',
        actor_name VARCHAR(120) NOT NULL DEFAULT '',
        module VARCHAR(24) NOT NULL,
        action VARCHAR(24) NOT NULL,
        company_id VARCHAR(64) NOT NULL DEFAULT '',
        company_name VARCHAR(200) NOT NULL DEFAULT '',
        summary VARCHAR(600) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(workspace_id, created_at DESC);
    `);

    // 14. Integration Keys & Webhooks
    await client.query(`
      CREATE TABLE IF NOT EXISTS integration_api_keys (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(160) NOT NULL,
        key_prefix VARCHAR(32) NOT NULL,
        api_key VARCHAR(160) NOT NULL UNIQUE,
        scopes TEXT[] NOT NULL DEFAULT '{}',
        active BOOLEAN NOT NULL DEFAULT TRUE,
        last_used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS integration_webhooks (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(160) NOT NULL,
        target_url VARCHAR(500) NOT NULL,
        secret VARCHAR(200) NOT NULL DEFAULT '',
        events TEXT[] NOT NULL DEFAULT '{"*"}',
        active BOOLEAN NOT NULL DEFAULT TRUE,
        last_status VARCHAR(64) NOT NULL DEFAULT 'READY',
        last_triggered_at TIMESTAMPTZ
      );

      CREATE TABLE IF NOT EXISTS webhook_logs (
        id VARCHAR(64) PRIMARY KEY,
        webhook_id VARCHAR(64) REFERENCES integration_webhooks(id) ON DELETE CASCADE,
        event VARCHAR(120) NOT NULL,
        target_url VARCHAR(500) NOT NULL,
        status VARCHAR(64) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 15. Idempotent Column & Constraint Check for Non-Destructive Upgrades
    await client.query(`
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS department VARCHAR(120) NOT NULL DEFAULT '';
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS title VARCHAR(120) NOT NULL DEFAULT '';
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS is_system_admin BOOLEAN NOT NULL DEFAULT FALSE;

      ALTER TABLE companies DROP CONSTRAINT IF EXISTS companies_status_check;
      ALTER TABLE companies ADD CONSTRAINT companies_status_check
        CHECK (status IN ('DANG_HOAT_DONG', 'TAM_DUNG', 'NGUNG_HOAT_DONG', 'HET_HOP_DONG'));
      ALTER TABLE companies ADD COLUMN IF NOT EXISTS performer_names TEXT[] NOT NULL DEFAULT '{}';
      ALTER TABLE companies ADD COLUMN IF NOT EXISTS pause_from DATE;
      ALTER TABLE companies ADD COLUMN IF NOT EXISTS pause_to DATE;
      ALTER TABLE companies ADD COLUMN IF NOT EXISTS contract_ended_at DATE;
      ALTER TABLE companies ADD COLUMN IF NOT EXISTS contract_end_reason VARCHAR(500) NOT NULL DEFAULT '';
      ALTER TABLE companies ADD COLUMN IF NOT EXISTS contract_renewed_at DATE;
      ALTER TABLE companies ADD COLUMN IF NOT EXISTS tax_type_configs JSONB NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE companies ADD COLUMN IF NOT EXISTS loan_doc_status VARCHAR(20) NOT NULL DEFAULT 'KHONG_VAY';
      ALTER TABLE companies ADD COLUMN IF NOT EXISTS bank_review_note VARCHAR(500) NOT NULL DEFAULT '';

      ALTER TABLE tax_filings ADD COLUMN IF NOT EXISTS responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '';
      ALTER TABLE tax_filings ADD COLUMN IF NOT EXISTS performer_names TEXT[] NOT NULL DEFAULT '{}';

      ALTER TABLE bank_accounts ADD COLUMN IF NOT EXISTS is_closed BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE bank_accounts ADD COLUMN IF NOT EXISTS bank_code VARCHAR(40) NOT NULL DEFAULT '';
      ALTER TABLE bank_accounts ADD COLUMN IF NOT EXISTS month_performers JSONB NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE bank_accounts ADD COLUMN IF NOT EXISTS responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '';
      ALTER TABLE bank_accounts ADD COLUMN IF NOT EXISTS performer_names TEXT[] NOT NULL DEFAULT '{}';

      ALTER TABLE portal_credentials ADD COLUMN IF NOT EXISTS responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '';
      ALTER TABLE portal_credentials ADD COLUMN IF NOT EXISTS performer_names TEXT[] NOT NULL DEFAULT '{}';
      ALTER TABLE portal_credentials ADD COLUMN IF NOT EXISTS color_hex VARCHAR(32) NOT NULL DEFAULT '';

      ALTER TABLE data_entries ADD COLUMN IF NOT EXISTS responsible_staff_name VARCHAR(120) NOT NULL DEFAULT '';
      ALTER TABLE data_entries ADD COLUMN IF NOT EXISTS performer_names TEXT[] NOT NULL DEFAULT '{}';

      ALTER TABLE daily_tasks ADD COLUMN IF NOT EXISTS performer_names TEXT[] NOT NULL DEFAULT '{}';
    `);

    // 16. Set up updated_at triggers
    await client.query(`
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
    `);

    await client.query('COMMIT');
    isPostgresConnected = true;
    lastConnectionError = null;

    console.log('[Auto-Migration] PostgreSQL schema đã cập nhật hoàn tất!');
    return {
      success: true,
      message: 'Khởi tạo cấu trúc PostgreSQL accwork_db thành công!',
      tablesCreated: tables,
    };
  } catch (err: any) {
    await client.query('ROLLBACK');
    console.error('[Auto-Migration Error]:', err.message);
    lastConnectionError = err.message;
    return {
      success: false,
      message: `Lỗi Auto-Migration: ${err.message}`,
      tablesCreated: [],
    };
  } finally {
    client.release();
  }
}

// ============================================================================
// PURGE OLD ACTIVITY LOGS (Chu kỳ 3 tháng 1 lần)
// ============================================================================
export async function purgeOldActivityLogs(months = 3): Promise<{
  deletedCount: number;
  message: string;
}> {
  if (!isPostgresConnected) {
    return {
      deletedCount: 0,
      message: 'Chưa kết nối PostgreSQL accwork_db.',
    };
  }

  const p = getPool();
  try {
    const res = await p.query(
      `DELETE FROM activity_logs WHERE created_at < NOW() - make_interval(months => $1)`,
      [months]
    );
    const count = res.rowCount || 0;
    console.log(
      `[Log Purge] Đã dọn dẹp ${count} bản ghi nhật ký cũ hơn ${months} tháng.`
    );
    return {
      deletedCount: count,
      message: `Đã dọn dẹp ${count} bản ghi nhật ký cũ hơn ${months} tháng thành công!`,
    };
  } catch (err: any) {
    console.error('[Log Purge Error]:', err.message);
    return {
      deletedCount: 0,
      message: `Lỗi dọn dẹp log: ${err.message}`,
    };
  }
}
