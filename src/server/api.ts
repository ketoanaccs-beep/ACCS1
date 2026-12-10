import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { getPool, testConnection, runAutoMigration, purgeOldActivityLogs, isConnected, getLastDbError, getSqlReadiness } from './db';
import { localApiRouter } from './localApiRouter';

export const apiRouter = Router();

// Extended endpoints always handled cleanly (also available alongside PostgreSQL)
const EXTENDED_PREFIXES = [
  '/vietnam-banks',
  '/loan-accounts',
  '/portal-presets',
  '/tax-deadlines',
  '/integration',
  '/v1/integration',
];

apiRouter.use((req: Request, res: Response, next: NextFunction) => {
  const isExtended = EXTENDED_PREFIXES.some((p) => req.path.startsWith(p));
  if (!isConnected() || isExtended) {
    return localApiRouter(req, res, next);
  }
  return next();
});

// Helper to hash password with salt using SHA-256
function hashWithSalt(password: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${password.trim()}`).digest('hex');
}

function generateRandomSalt(bytes = 16): string {
  return crypto.randomBytes(bytes).toString('hex');
}

function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ============================================================================
// SYSTEM & HEALTH
// ============================================================================

apiRouter.get('/health', async (_req: Request, res: Response) => {
  const conn = await testConnection();
  if (!conn.connected) {
    return res.status(200).json({
      connected: false,
      postgresConnected: false,
      mode: 'local_store',
      database: conn.database,
      host: conn.host,
      error: conn.error || getLastDbError() || 'Không thể kết nối tới cơ sở dữ liệu PostgreSQL',
      readiness: getSqlReadiness(),
      tableCounts: {},
    });
  }

  try {
    const p = getPool();
    const tables = [
      'accounts',
      'companies',
      'tax_types',
      'tax_filings',
      'bank_accounts',
      'loan_accounts',
      'portal_credentials',
      'data_entries',
      'daily_tasks',
      'agency_contacts',
      'activity_logs',
    ];

    const counts: Record<string, number> = {};
    for (const t of tables) {
      try {
        const countRes = await p.query(`SELECT COUNT(*) AS total FROM ${t}`);
        counts[t] = parseInt(countRes.rows[0].total, 10);
      } catch {
        counts[t] = 0;
      }
    }

    res.json({
      connected: true,
      postgresConnected: true,
      mode: 'postgresql',
      version: conn.version,
      database: conn.database,
      host: conn.host,
      readiness: getSqlReadiness(),
      tableCounts: counts,
    });
  } catch (err: any) {
    res.json({
      connected: false,
      postgresConnected: false,
      mode: 'local_store',
      database: conn.database,
      host: conn.host,
      error: err.message,
      readiness: getSqlReadiness(),
      tableCounts: {},
    });
  }
});

apiRouter.get('/sql/readiness', async (_req: Request, res: Response) => {
  const conn = await testConnection();
  res.json({
    ...getSqlReadiness(),
    postgresConnected: conn.connected,
    database: conn.database,
    host: conn.host,
    serverVersion: conn.version || null,
    error: conn.connected ? null : conn.error || getLastDbError(),
  });
});

apiRouter.post('/migration/run', async (_req: Request, res: Response) => {
  try {
    const result = await runAutoMigration();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

apiRouter.post('/logs/purge', async (req: Request, res: Response) => {
  const months = parseInt(req.body?.months || '3', 10);
  try {
    const result = await purgeOldActivityLogs(months);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ deletedCount: 0, message: err.message });
  }
});

// ============================================================================
// ACCOUNTS & AUTH
// ============================================================================

apiRouter.get('/accounts/check-admin', async (_req: Request, res: Response) => {
  try {
    const p = getPool();
    const result = await p.query(
      `SELECT COUNT(*) AS total FROM accounts WHERE role = 'ADMIN' OR is_system_admin = TRUE`
    );
    const count = parseInt(result.rows[0]?.total || '0', 10);
    res.json({ hasAdmin: count > 0 });
  } catch (err: any) {
    res.status(500).json({ hasAdmin: false, error: err.message });
  }
});

apiRouter.post('/accounts/login', async (req: Request, res: Response) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Vui lòng cung cấp tên đăng nhập và mật khẩu.' });
  }

  try {
    const p = getPool();
    const result = await p.query(
      `SELECT * FROM accounts WHERE LOWER(username) = LOWER($1) AND active = TRUE LIMIT 1`,
      [username.trim()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không đúng.' });
    }

    const user = result.rows[0];
    const calcHash = hashWithSalt(password, user.salt);
    if (calcHash !== user.password_hash) {
      return res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không đúng.' });
    }

    res.json({
      account: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        shortName: user.short_name,
        title: user.title,
        department: user.department,
        role: user.role,
        isSystemAdmin: user.is_system_admin,
        active: user.active,
        workspaceId: user.workspace_id,
        createdBy: user.created_by,
        createdAt: user.created_at,
        updatedAt: user.updated_at,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.get('/accounts', async (_req: Request, res: Response) => {
  try {
    const p = getPool();
    const result = await p.query(
      `SELECT id, workspace_id, username, display_name, short_name, title, department, role, is_system_admin, active, created_by, created_at, updated_at
       FROM accounts
       ORDER BY is_system_admin DESC, created_at ASC`
    );

    const accounts = result.rows.map((row) => ({
      id: row.id,
      workspaceId: row.workspace_id,
      username: row.username,
      displayName: row.display_name,
      shortName: row.short_name,
      title: row.title,
      department: row.department,
      role: row.role,
      isSystemAdmin: row.is_system_admin,
      active: row.active,
      createdBy: row.created_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    res.json({ accounts });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/accounts', async (req: Request, res: Response) => {
  const {
    id = generateId('acc'),
    workspaceId = 'main',
    username,
    displayName,
    shortName,
    title = '',
    department = 'Kế toán',
    role = 'ADD_ONLY',
    passwordPlain,
    isSystemAdmin = false,
    active = true,
    createdBy = '',
  } = req.body;

  if (!username || !passwordPlain || !displayName || !shortName) {
    return res.status(400).json({ error: 'Thiếu thông tin bắt buộc để tạo tài khoản.' });
  }

  try {
    const p = getPool();
    const salt = generateRandomSalt(16);
    const passwordHash = hashWithSalt(passwordPlain, salt);

    await p.query(
      `INSERT INTO accounts (
        id, workspace_id, username, display_name, short_name, title, department, role,
        password_hash, salt, is_system_admin, active, created_by, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW(), NOW())
      ON CONFLICT (workspace_id, username)
      DO UPDATE SET
        display_name = EXCLUDED.display_name,
        short_name = EXCLUDED.short_name,
        title = EXCLUDED.title,
        department = EXCLUDED.department,
        role = EXCLUDED.role,
        password_hash = EXCLUDED.password_hash,
        salt = EXCLUDED.salt,
        active = EXCLUDED.active,
        updated_at = NOW()`,
      [
        id,
        workspaceId,
        username.trim().toLowerCase(),
        displayName.trim(),
        shortName.trim(),
        title.trim(),
        department.trim(),
        role,
        passwordHash,
        salt,
        isSystemAdmin,
        active,
        createdBy,
      ]
    );

    res.json({ success: true, id, username: username.trim().toLowerCase() });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.put('/accounts/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { displayName, shortName, title, department, role, active } = req.body;

  try {
    const p = getPool();
    await p.query(
      `UPDATE accounts
       SET display_name = COALESCE($1, display_name),
           short_name = COALESCE($2, short_name),
           title = COALESCE($3, title),
           department = COALESCE($4, department),
           role = COALESCE($5, role),
           active = COALESCE($6, active),
           updated_at = NOW()
       WHERE id = $7`,
      [displayName, shortName, title, department, role, active, id]
    );
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.put('/accounts/:id/password', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { newPasswordPlain, oldPasswordPlain, adminOverride } = req.body;

  if (!newPasswordPlain) {
    return res.status(400).json({ error: 'Mật khẩu mới không được để trống.' });
  }

  try {
    const p = getPool();
    const userRes = await p.query(`SELECT password_hash, salt FROM accounts WHERE id = $1`, [id]);
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    }

    const user = userRes.rows[0];
    if (!adminOverride) {
      if (!oldPasswordPlain) {
        return res.status(400).json({ error: 'Vui lòng nhập mật khẩu hiện tại.' });
      }
      const oldHash = hashWithSalt(oldPasswordPlain, user.salt);
      if (oldHash !== user.password_hash) {
        return res.status(401).json({ error: 'Mật khẩu hiện tại không chính xác.' });
      }
    }

    const newSalt = generateRandomSalt(16);
    const newHash = hashWithSalt(newPasswordPlain, newSalt);

    await p.query(
      `UPDATE accounts SET password_hash = $1, salt = $2, updated_at = NOW() WHERE id = $3`,
      [newHash, newSalt, id]
    );

    res.json({ success: true, message: 'Đổi mật khẩu thành công!' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.delete('/accounts/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const p = getPool();
    await p.query(`DELETE FROM accounts WHERE id = $1 AND is_system_admin = FALSE`, [id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/accounts/reset-admin', async (req: Request, res: Response) => {
  const { newPasswordPlain = 'Admin@123' } = req.body;
  try {
    const p = getPool();
    const adminRes = await p.query(
      `SELECT id, username FROM accounts WHERE is_system_admin = TRUE OR role = 'ADMIN' ORDER BY is_system_admin DESC LIMIT 1`
    );

    const salt = generateRandomSalt(16);
    const passwordHash = hashWithSalt(newPasswordPlain, salt);

    if (adminRes.rows.length > 0) {
      const adminId = adminRes.rows[0].id;
      const username = adminRes.rows[0].username;
      await p.query(
        `UPDATE accounts
         SET password_hash = $1, salt = $2, active = TRUE, updated_at = NOW()
         WHERE id = $3`,
        [passwordHash, salt, adminId]
      );
      res.json({
        success: true,
        message: `Đã đặt lại mật khẩu cho tài khoản quản trị viên [${username}] thành [${newPasswordPlain}].`,
        username,
      });
    } else {
      // Create fresh default admin
      const adminId = generateId('acc_admin');
      const username = 'admin';
      await p.query(
        `INSERT INTO accounts (
          id, workspace_id, username, display_name, short_name, title, department, role,
          password_hash, salt, is_system_admin, active, created_by, created_at, updated_at
        )
        VALUES ($1, 'main', $2, 'Quản trị viên Hệ thống', 'Admin', 'Trưởng phòng KT', 'Ban Quản trị', 'ADMIN', $3, $4, TRUE, TRUE, 'system', NOW(), NOW())`,
        [adminId, username, passwordHash, salt]
      );
      res.json({
        success: true,
        message: `Đã khởi tạo tài khoản quản trị viên mặc định [${username}] với mật khẩu [${newPasswordPlain}].`,
        username,
      });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// COMPANIES & BUSINESS HOUSEHOLDS
// ============================================================================

apiRouter.get('/companies', async (_req: Request, res: Response) => {
  try {
    const p = getPool();
    const result = await p.query(`SELECT * FROM companies ORDER BY order_index ASC, internal_code ASC`);
    const companies = result.rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      orderIndex: r.order_index,
      internalCode: r.internal_code,
      name: r.name,
      taxCode: r.tax_code,
      entityType: r.entity_type,
      businessType: r.business_type,
      filingFrequency: r.filing_frequency,
      assignedStaffId: r.assigned_staff_id,
      assignedStaffName: r.assigned_staff_name,
      performerNames: Array.isArray(r.performer_names) ? r.performer_names : [],
      status: r.status,
      pauseFrom: r.pause_from ? new Date(r.pause_from).toISOString().slice(0, 10) : '',
      pauseTo: r.pause_to ? new Date(r.pause_to).toISOString().slice(0, 10) : '',
      contractEndedAt: r.contract_ended_at ? new Date(r.contract_ended_at).toISOString().slice(0, 10) : '',
      contractEndReason: r.contract_end_reason || '',
      contractRenewedAt: r.contract_renewed_at ? new Date(r.contract_renewed_at).toISOString().slice(0, 10) : '',
      taxTypeConfigs: r.tax_type_configs || {},
      hasLoan: r.has_loan,
      loanDocStatus: r.loan_doc_status,
      loanNote: r.loan_note,
      debtReconciliationSent: r.debt_reconciliation_sent,
      debtNote: r.debt_note,
      bankReviewNote: r.bank_review_note,
      notes: r.notes,
      createdBy: r.created_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
    res.json({ companies });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/companies', async (req: Request, res: Response) => {
  const c = req.body;
  const id = c.id || generateId('comp');

  try {
    const p = getPool();
    await p.query(
      `INSERT INTO companies (
        id, workspace_id, order_index, internal_code, name, tax_code,
        entity_type, business_type, filing_frequency, assigned_staff_id, assigned_staff_name,
        performer_names, status, pause_from, pause_to, contract_ended_at, contract_end_reason,
        contract_renewed_at, tax_type_configs, has_loan, loan_doc_status, loan_note,
        debt_reconciliation_sent, debt_note, bank_review_note, notes, created_by, created_at, updated_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11,
        $12, $13, $14, $15, $16, $17,
        $18, $19, $20, $21, $22,
        $23, $24, $25, $26, $27, NOW(), NOW()
      )
      ON CONFLICT (workspace_id, internal_code)
      DO UPDATE SET
        name = EXCLUDED.name,
        tax_code = EXCLUDED.tax_code,
        entity_type = EXCLUDED.entity_type,
        business_type = EXCLUDED.business_type,
        filing_frequency = EXCLUDED.filing_frequency,
        assigned_staff_id = EXCLUDED.assigned_staff_id,
        assigned_staff_name = EXCLUDED.assigned_staff_name,
        performer_names = EXCLUDED.performer_names,
        status = EXCLUDED.status,
        pause_from = EXCLUDED.pause_from,
        pause_to = EXCLUDED.pause_to,
        contract_ended_at = EXCLUDED.contract_ended_at,
        contract_end_reason = EXCLUDED.contract_end_reason,
        contract_renewed_at = EXCLUDED.contract_renewed_at,
        tax_type_configs = EXCLUDED.tax_type_configs,
        has_loan = EXCLUDED.has_loan,
        loan_doc_status = EXCLUDED.loan_doc_status,
        loan_note = EXCLUDED.loan_note,
        debt_reconciliation_sent = EXCLUDED.debt_reconciliation_sent,
        debt_note = EXCLUDED.debt_note,
        bank_review_note = EXCLUDED.bank_review_note,
        notes = EXCLUDED.notes,
        order_index = EXCLUDED.order_index,
        updated_at = NOW()`,
      [
        id,
        c.workspaceId || 'main',
        c.orderIndex || 1,
        c.internalCode.trim().toUpperCase(),
        c.name.trim(),
        c.taxCode || '',
        c.entityType || 'DOANH_NGHIEP',
        c.businessType || '',
        c.filingFrequency || 'QUY',
        c.assignedStaffId || null,
        c.assignedStaffName || '',
        Array.isArray(c.performerNames) ? c.performerNames : [],
        c.status || 'DANG_HOAT_DONG',
        c.pauseFrom || null,
        c.pauseTo || null,
        c.contractEndedAt || null,
        c.contractEndReason || '',
        c.contractRenewedAt || null,
        JSON.stringify(c.taxTypeConfigs || {}),
        !!c.hasLoan,
        c.loanDocStatus || 'KHONG_VAY',
        c.loanNote || '',
        !!c.debtReconciliationSent,
        c.debtNote || '',
        c.bankReviewNote || '',
        c.notes || '',
        c.createdBy || '',
      ]
    );

    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.put('/companies/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const c = req.body;

  try {
    const p = getPool();
    await p.query(
      `UPDATE companies
       SET order_index = COALESCE($1, order_index),
           internal_code = COALESCE($2, internal_code),
           name = COALESCE($3, name),
           tax_code = COALESCE($4, tax_code),
           entity_type = COALESCE($5, entity_type),
           business_type = COALESCE($6, business_type),
           filing_frequency = COALESCE($7, filing_frequency),
           assigned_staff_id = COALESCE($8, assigned_staff_id),
           assigned_staff_name = COALESCE($9, assigned_staff_name),
           performer_names = COALESCE($10, performer_names),
           status = COALESCE($11, status),
           pause_from = CASE WHEN $12::text IS NULL THEN pause_from WHEN $12::text = '' THEN NULL ELSE $12::date END,
           pause_to = CASE WHEN $13::text IS NULL THEN pause_to WHEN $13::text = '' THEN NULL ELSE $13::date END,
           contract_ended_at = CASE WHEN $14::text IS NULL THEN contract_ended_at WHEN $14::text = '' THEN NULL ELSE $14::date END,
           contract_end_reason = COALESCE($15, contract_end_reason),
           contract_renewed_at = CASE WHEN $16::text IS NULL THEN contract_renewed_at WHEN $16::text = '' THEN NULL ELSE $16::date END,
           tax_type_configs = COALESCE($17, tax_type_configs),
           has_loan = COALESCE($18, has_loan),
           loan_doc_status = COALESCE($19, loan_doc_status),
           loan_note = COALESCE($20, loan_note),
           debt_reconciliation_sent = COALESCE($21, debt_reconciliation_sent),
           debt_note = COALESCE($22, debt_note),
           bank_review_note = COALESCE($23, bank_review_note),
           notes = COALESCE($24, notes),
           updated_at = NOW()
       WHERE id = $25`,
      [
        c.orderIndex,
        c.internalCode,
        c.name,
        c.taxCode,
        c.entityType,
        c.businessType,
        c.filingFrequency,
        c.assignedStaffId,
        c.assignedStaffName,
        Array.isArray(c.performerNames) ? c.performerNames : null,
        c.status,
        c.pauseFrom === undefined ? null : c.pauseFrom,
        c.pauseTo === undefined ? null : c.pauseTo,
        c.contractEndedAt === undefined ? null : c.contractEndedAt,
        c.contractEndReason,
        c.contractRenewedAt === undefined ? null : c.contractRenewedAt,
        c.taxTypeConfigs ? JSON.stringify(c.taxTypeConfigs) : null,
        c.hasLoan,
        c.loanDocStatus,
        c.loanNote,
        c.debtReconciliationSent,
        c.debtNote,
        c.bankReviewNote,
        c.notes,
        id,
      ]
    );

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.delete('/companies/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const p = getPool();
    await p.query(`DELETE FROM companies WHERE id = $1`, [id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// TAX TYPES & ASSIGNMENTS
// ============================================================================

apiRouter.get('/tax-types', async (_req: Request, res: Response) => {
  try {
    const p = getPool();
    const typesRes = await p.query(`SELECT * FROM tax_types ORDER BY created_at ASC`);
    const linksRes = await p.query(`SELECT tax_type_id, company_id FROM tax_type_companies`);

    const linkMap = new Map<string, string[]>();
    for (const row of linksRes.rows) {
      if (!linkMap.has(row.tax_type_id)) {
        linkMap.set(row.tax_type_id, []);
      }
      linkMap.get(row.tax_type_id)!.push(row.company_id);
    }

    const taxTypes = typesRes.rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      code: r.code,
      name: r.name,
      defaultPeriodType: r.default_period_type,
      applyToAll: r.apply_to_all,
      companyIds: linkMap.get(r.id) || [],
      active: r.active,
      createdBy: r.created_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    res.json({ taxTypes });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/tax-types', async (req: Request, res: Response) => {
  const t = req.body;
  const id = t.id || generateId('tt');
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO tax_types (
        id, workspace_id, code, name, default_period_type, apply_to_all, active, created_by, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
      ON CONFLICT (workspace_id, code)
      DO UPDATE SET
        name = EXCLUDED.name,
        default_period_type = EXCLUDED.default_period_type,
        apply_to_all = EXCLUDED.apply_to_all,
        active = EXCLUDED.active,
        updated_at = NOW()`,
      [
        id,
        t.workspaceId || 'main',
        t.code.trim().toUpperCase(),
        t.name.trim(),
        t.defaultPeriodType || 'QUY',
        !!t.applyToAll,
        t.active !== false,
        t.createdBy || '',
      ]
    );

    await client.query(`DELETE FROM tax_type_companies WHERE tax_type_id = $1`, [id]);
    if (Array.isArray(t.companyIds) && t.companyIds.length > 0 && !t.applyToAll) {
      for (const compId of t.companyIds) {
        await client.query(
          `INSERT INTO tax_type_companies (tax_type_id, company_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [id, compId]
        );
      }
    }

    await client.query('COMMIT');
    res.json({ success: true, id });
  } catch (err: any) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

apiRouter.put('/tax-types/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const t = req.body;
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE tax_types
       SET name = COALESCE($1, name),
           code = COALESCE($2, code),
           default_period_type = COALESCE($3, default_period_type),
           apply_to_all = COALESCE($4, apply_to_all),
           active = COALESCE($5, active),
           updated_at = NOW()
       WHERE id = $6`,
      [t.name, t.code, t.defaultPeriodType, t.applyToAll, t.active, id]
    );

    if (t.companyIds !== undefined) {
      await client.query(`DELETE FROM tax_type_companies WHERE tax_type_id = $1`, [id]);
      if (Array.isArray(t.companyIds) && t.companyIds.length > 0 && !t.applyToAll) {
        for (const compId of t.companyIds) {
          await client.query(
            `INSERT INTO tax_type_companies (tax_type_id, company_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [id, compId]
          );
        }
      }
    }

    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err: any) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

apiRouter.delete('/tax-types/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const p = getPool();
    await p.query(`DELETE FROM tax_types WHERE id = $1`, [id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// TAX FILINGS (KÊ KHAI THUẾ)
// ============================================================================

apiRouter.get('/tax-filings', async (req: Request, res: Response) => {
  const year = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
  try {
    const p = getPool();
    let query = `SELECT * FROM tax_filings`;
    const params: any[] = [];
    if (year) {
      query += ` WHERE year = $1`;
      params.push(year);
    }
    query += ` ORDER BY year DESC, period_key ASC`;

    const result = await p.query(query, params);
    const filings = result.rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      companyId: r.company_id,
      taxTypeId: r.tax_type_id,
      year: r.year,
      periodType: r.period_type,
      periodKey: r.period_key,
      hasBangKe: r.has_bang_ke,
      hasToKhai: r.has_to_khai,
      submittedPending: r.submitted_pending,
      accepted: r.accepted,
      note: r.note,
      responsibleStaffName: r.responsible_staff_name || '',
      performerNames: Array.isArray(r.performer_names) ? r.performer_names : [],
      updatedByName: r.updated_by_name,
      createdBy: r.created_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    res.json({ filings });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/tax-filings', async (req: Request, res: Response) => {
  const f = req.body;
  const id = f.id || generateId('tf');

  try {
    const p = getPool();
    await p.query(
      `INSERT INTO tax_filings (
        id, workspace_id, company_id, tax_type_id, year, period_type, period_key,
        has_bang_ke, has_to_khai, submitted_pending, accepted, note,
        responsible_staff_name, performer_names, updated_by_name, created_by,
        created_at, updated_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12,
        $13, $14, $15, $16,
        NOW(), NOW()
      )
      ON CONFLICT (company_id, tax_type_id, year, period_key)
      DO UPDATE SET
        has_bang_ke = EXCLUDED.has_bang_ke,
        has_to_khai = EXCLUDED.has_to_khai,
        submitted_pending = EXCLUDED.submitted_pending,
        accepted = EXCLUDED.accepted,
        note = EXCLUDED.note,
        responsible_staff_name = EXCLUDED.responsible_staff_name,
        performer_names = EXCLUDED.performer_names,
        updated_by_name = EXCLUDED.updated_by_name,
        updated_at = NOW()`,
      [
        id,
        f.workspaceId || 'main',
        f.companyId,
        f.taxTypeId,
        f.year,
        f.periodType,
        f.periodKey,
        !!f.hasBangKe,
        !!f.hasToKhai,
        !!f.submittedPending,
        !!f.accepted,
        f.note || '',
        f.responsibleStaffName || '',
        Array.isArray(f.performerNames) ? f.performerNames : [],
        f.updatedByName || '',
        f.createdBy || '',
      ]
    );

    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.put('/tax-filings/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const f = req.body;

  try {
    const p = getPool();
    await p.query(
      `UPDATE tax_filings
       SET has_bang_ke = COALESCE($1, has_bang_ke),
           has_to_khai = COALESCE($2, has_to_khai),
           submitted_pending = COALESCE($3, submitted_pending),
           accepted = COALESCE($4, accepted),
           note = COALESCE($5, note),
           responsible_staff_name = COALESCE($6, responsible_staff_name),
           performer_names = COALESCE($7, performer_names),
           updated_by_name = COALESCE($8, updated_by_name),
           updated_at = NOW()
       WHERE id = $9`,
      [
        f.hasBangKe,
        f.hasToKhai,
        f.submittedPending,
        f.accepted,
        f.note,
        f.responsibleStaffName,
        Array.isArray(f.performerNames) ? f.performerNames : null,
        f.updatedByName,
        id,
      ]
    );

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// BANK ACCOUNTS (NGÂN HÀNG & SAO KÊ)
// ============================================================================

apiRouter.get('/bank-accounts', async (req: Request, res: Response) => {
  const year = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
  try {
    const p = getPool();
    let query = `SELECT * FROM bank_accounts`;
    const params: any[] = [];
    if (year) {
      query += ` WHERE year = $1`;
      params.push(year);
    }
    query += ` ORDER BY year DESC, bank_name ASC`;

    const result = await p.query(query, params);
    const bankAccounts = result.rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      companyId: r.company_id,
      bankName: r.bank_name,
      bankCode: r.bank_code || '',
      accountNumber: r.account_number,
      isClosed: r.is_closed,
      year: r.year,
      clientSentMonths: Array.isArray(r.client_sent_months) ? r.client_sent_months : [],
      enteredMonths: Array.isArray(r.entered_months) ? r.entered_months : [],
      monthNotes: r.month_notes || {},
      monthPerformers: r.month_performers || {},
      responsibleStaffName: r.responsible_staff_name || '',
      performerNames: Array.isArray(r.performer_names) ? r.performer_names : [],
      note: r.note,
      createdBy: r.created_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    res.json({ bankAccounts });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/bank-accounts', async (req: Request, res: Response) => {
  const b = req.body;
  const id = b.id || generateId('bank');

  try {
    const p = getPool();
    await p.query(
      `INSERT INTO bank_accounts (
        id, workspace_id, company_id, bank_name, bank_code, account_number, is_closed, year,
        client_sent_months, entered_months, month_notes, month_performers,
        responsible_staff_name, performer_names, note, created_by, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW(), NOW())`,
      [
        id,
        b.workspaceId || 'main',
        b.companyId,
        b.bankName.trim(),
        b.bankCode || '',
        b.accountNumber || '',
        !!b.isClosed,
        b.year,
        Array.isArray(b.clientSentMonths) ? b.clientSentMonths : [],
        Array.isArray(b.enteredMonths) ? b.enteredMonths : [],
        JSON.stringify(b.monthNotes || {}),
        JSON.stringify(b.monthPerformers || {}),
        b.responsibleStaffName || '',
        Array.isArray(b.performerNames) ? b.performerNames : [],
        b.note || '',
        b.createdBy || '',
      ]
    );

    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.put('/bank-accounts/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const b = req.body;

  try {
    const p = getPool();
    await p.query(
      `UPDATE bank_accounts
       SET bank_name = COALESCE($1, bank_name),
           bank_code = COALESCE($2, bank_code),
           account_number = COALESCE($3, account_number),
           is_closed = COALESCE($4, is_closed),
           client_sent_months = COALESCE($5, client_sent_months),
           entered_months = COALESCE($6, entered_months),
           month_notes = COALESCE($7, month_notes),
           month_performers = COALESCE($8, month_performers),
           responsible_staff_name = COALESCE($9, responsible_staff_name),
           performer_names = COALESCE($10, performer_names),
           note = COALESCE($11, note),
           updated_at = NOW()
       WHERE id = $12`,
      [
        b.bankName,
        b.bankCode,
        b.accountNumber,
        b.isClosed,
        b.clientSentMonths,
        b.enteredMonths,
        b.monthNotes ? JSON.stringify(b.monthNotes) : null,
        b.monthPerformers ? JSON.stringify(b.monthPerformers) : null,
        b.responsibleStaffName,
        Array.isArray(b.performerNames) ? b.performerNames : null,
        b.note,
        id,
      ]
    );

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.delete('/bank-accounts/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const p = getPool();
    await p.query(`DELETE FROM bank_accounts WHERE id = $1`, [id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Bulk Insert Bank Accounts (bọc Transaction)
apiRouter.post('/bank-accounts/bulk', async (req: Request, res: Response) => {
  const { items } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Không có dữ liệu tài khoản ngân hàng để thêm.' });
  }

  const client = await getPool().connect();
  let createdCount = 0;
  const errors: string[] = [];

  try {
    await client.query('BEGIN');

    for (let i = 0; i < items.length; i++) {
      const b = items[i];
      try {
        const cleanBank = String(b.bankName || '').trim();
        const cleanAcc = String(b.accountNumber || '').trim();
        const yr = Number(b.year || 2026);

        const existingRes = await client.query(
          `SELECT id, client_sent_months, entered_months FROM bank_accounts
           WHERE company_id = $1 AND year = $2 AND LOWER(bank_name) = LOWER($3) AND COALESCE(account_number, '') = $4
           LIMIT 1`,
          [b.companyId, yr, cleanBank, cleanAcc]
        );

        if (existingRes.rows.length > 0) {
          const ex = existingRes.rows[0];
          const mergedSent = Array.from(new Set([...(ex.client_sent_months || []), ...(Array.isArray(b.clientSentMonths) ? b.clientSentMonths : [])]));
          const mergedEntered = Array.from(new Set([...(ex.entered_months || []), ...(Array.isArray(b.enteredMonths) ? b.enteredMonths : [])]));
          await client.query(
            `UPDATE bank_accounts
             SET client_sent_months = $1,
                 entered_months = $2,
                 is_closed = $3,
                 note = COALESCE(NULLIF($4, ''), note),
                 updated_at = NOW()
             WHERE id = $5`,
            [mergedSent, mergedEntered, !!b.isClosed, b.note || '', ex.id]
          );
        } else {
          const id = b.id || generateId('bank');
          await client.query(
            `INSERT INTO bank_accounts (
              id, workspace_id, company_id, bank_name, account_number, is_closed, year,
              client_sent_months, entered_months, month_notes, note, created_by, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW(), NOW())`,
            [
              id,
              b.workspaceId || 'main',
              b.companyId,
              cleanBank,
              cleanAcc,
              !!b.isClosed,
              yr,
              Array.isArray(b.clientSentMonths) ? b.clientSentMonths : [],
              Array.isArray(b.enteredMonths) ? b.enteredMonths : [],
              JSON.stringify(b.monthNotes || {}),
              b.note || '',
              b.createdBy || '',
            ]
          );
        }
        createdCount++;
      } catch (itemErr: any) {
        errors.push(`Dòng ${i + 1} (${b.bankName}): ${itemErr.message}`);
      }
    }

    if (errors.length > 0 && createdCount === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        createdCount: 0,
        errors,
        message: 'Lỗi nạp danh sách ngân hàng.',
      });
    }

    await client.query('COMMIT');
    res.json({
      success: true,
      createdCount,
      errors,
      message: `Đã nạp thành công ${createdCount}/${items.length} tài khoản ngân hàng vào accwork_db.`,
    });
  } catch (err: any) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, error: err.message });
  } finally {
    client.release();
  }
});

// ============================================================================
// PORTAL CREDENTIALS (TRANG TRUY CẬP)
// ============================================================================

apiRouter.get('/portal-credentials', async (_req: Request, res: Response) => {
  try {
    const p = getPool();
    const result = await p.query(`SELECT * FROM portal_credentials ORDER BY category ASC, portal_name ASC`);
    const portals = result.rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      companyId: r.company_id,
      category: r.category,
      portalName: r.portal_name,
      url: r.url,
      username: r.username,
      password: r.password,
      pinCode: r.pin_code,
      softwareVersion: r.software_version,
      dataFileName: r.data_file_name,
      contactInfo: r.contact_info,
      responsibleStaffName: r.responsible_staff_name || '',
      performerNames: Array.isArray(r.performer_names) ? r.performer_names : [],
      colorHex: r.color_hex || '',
      note: r.note,
      createdBy: r.created_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    res.json({ portals });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/portal-credentials', async (req: Request, res: Response) => {
  const p = req.body;
  const id = p.id || generateId('port');

  try {
    const pool = getPool();
    await pool.query(
      `INSERT INTO portal_credentials (
        id, workspace_id, company_id, category, portal_name, url, username, password, pin_code,
        software_version, data_file_name, contact_info, responsible_staff_name, performer_names, color_hex,
        note, created_by, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, NOW(), NOW())`,
      [
        id,
        p.workspaceId || 'main',
        p.companyId,
        p.category,
        p.portalName.trim(),
        p.url || '',
        p.username || '',
        p.password || '',
        p.pinCode || '',
        p.softwareVersion || '',
        p.dataFileName || '',
        p.contactInfo || '',
        p.responsibleStaffName || '',
        Array.isArray(p.performerNames) ? p.performerNames : [],
        p.colorHex || '',
        p.note || '',
        p.createdBy || '',
      ]
    );

    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.put('/portal-credentials/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const p = req.body;

  try {
    const pool = getPool();
    await pool.query(
      `UPDATE portal_credentials
       SET category = COALESCE($1, category),
           portal_name = COALESCE($2, portal_name),
           url = COALESCE($3, url),
           username = COALESCE($4, username),
           password = COALESCE($5, password),
           pin_code = COALESCE($6, pin_code),
           software_version = COALESCE($7, software_version),
           data_file_name = COALESCE($8, data_file_name),
           contact_info = COALESCE($9, contact_info),
           responsible_staff_name = COALESCE($10, responsible_staff_name),
           performer_names = COALESCE($11, performer_names),
           color_hex = COALESCE($12, color_hex),
           note = COALESCE($13, note),
           updated_at = NOW()
       WHERE id = $14`,
      [
        p.category,
        p.portalName,
        p.url,
        p.username,
        p.password,
        p.pinCode,
        p.softwareVersion,
        p.dataFileName,
        p.contactInfo,
        p.responsibleStaffName,
        Array.isArray(p.performerNames) ? p.performerNames : null,
        p.colorHex,
        p.note,
        id,
      ]
    );

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.delete('/portal-credentials/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const p = getPool();
    await p.query(`DELETE FROM portal_credentials WHERE id = $1`, [id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// DATA ENTRIES (NHẬP LIỆU)
// ============================================================================

apiRouter.get('/data-entries', async (req: Request, res: Response) => {
  const year = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
  try {
    const p = getPool();
    let query = `SELECT * FROM data_entries`;
    const params: any[] = [];
    if (year) {
      query += ` WHERE year = $1`;
      params.push(year);
    }
    query += ` ORDER BY year DESC`;

    const result = await p.query(query, params);
    const entries = result.rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      companyId: r.company_id,
      year: r.year,
      softwareMode: r.software_mode,
      assignedStaffName: r.assigned_staff_name,
      responsibleStaffName: r.responsible_staff_name || '',
      performerNames: Array.isArray(r.performer_names) ? r.performer_names : [],
      lastCompletedMonth: r.last_completed_month,
      months: r.months || {},
      generalNote: r.general_note,
      createdBy: r.created_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    res.json({ entries });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/data-entries', async (req: Request, res: Response) => {
  const d = req.body;
  const id = d.id || generateId('ent');

  try {
    const p = getPool();
    await p.query(
      `INSERT INTO data_entries (
        id, workspace_id, company_id, year, software_mode, assigned_staff_name,
        responsible_staff_name, performer_names,
        last_completed_month, months, general_note, created_by, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW(), NOW())
      ON CONFLICT (company_id, year)
      DO UPDATE SET
        software_mode = EXCLUDED.software_mode,
        assigned_staff_name = EXCLUDED.assigned_staff_name,
        responsible_staff_name = EXCLUDED.responsible_staff_name,
        performer_names = EXCLUDED.performer_names,
        last_completed_month = EXCLUDED.last_completed_month,
        months = EXCLUDED.months,
        general_note = EXCLUDED.general_note,
        updated_at = NOW()`,
      [
        id,
        d.workspaceId || 'main',
        d.companyId,
        d.year,
        d.softwareMode || '',
        d.assignedStaffName || '',
        d.responsibleStaffName || '',
        Array.isArray(d.performerNames) ? d.performerNames : [],
        d.lastCompletedMonth || 0,
        JSON.stringify(d.months || {}),
        d.generalNote || '',
        d.createdBy || '',
      ]
    );

    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.put('/data-entries/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const d = req.body;

  try {
    const p = getPool();
    await p.query(
      `UPDATE data_entries
       SET software_mode = COALESCE($1, software_mode),
           assigned_staff_name = COALESCE($2, assigned_staff_name),
           responsible_staff_name = COALESCE($3, responsible_staff_name),
           performer_names = COALESCE($4, performer_names),
           last_completed_month = COALESCE($5, last_completed_month),
           months = COALESCE($6, months),
           general_note = COALESCE($7, general_note),
           updated_at = NOW()
       WHERE id = $8`,
      [
        d.softwareMode,
        d.assignedStaffName,
        d.responsibleStaffName,
        Array.isArray(d.performerNames) ? d.performerNames : null,
        d.lastCompletedMonth,
        d.months ? JSON.stringify(d.months) : null,
        d.generalNote,
        id,
      ]
    );

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// DAILY TASKS & ATTACHMENTS (CÔNG VIỆC HẰNG NGÀY)
// ============================================================================

apiRouter.get('/daily-tasks', async (_req: Request, res: Response) => {
  try {
    const p = getPool();
    const result = await p.query(`SELECT * FROM daily_tasks ORDER BY request_date DESC, created_at DESC`);
    const tasks = result.rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      requestDate: r.request_date ? new Date(r.request_date).toISOString().slice(0, 10) : '',
      dueDate: r.due_date ? new Date(r.due_date).toISOString().slice(0, 10) : null,
      companyId: r.company_id,
      companyName: r.company_name,
      title: r.title,
      description: r.description,
      status: r.status,
      priority: r.priority,
      assignedToStaffId: r.assigned_to_staff_id,
      assignedToUid: r.assigned_to_uid,
      assignedToName: r.assigned_to_name,
      performerNames: Array.isArray(r.performer_names) ? r.performer_names : [],
      assignedByUid: r.assigned_by_uid,
      assignedByName: r.assigned_by_name,
      assigneeNote: r.assignee_note,
      attentionNote: r.attention_note,
      attachmentCount: r.attachment_count,
      completedAt: r.completed_at,
      createdBy: r.created_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    res.json({ tasks });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/daily-tasks', async (req: Request, res: Response) => {
  const t = req.body;
  const id = t.id || generateId('tsk');

  try {
    const p = getPool();
    await p.query(
      `INSERT INTO daily_tasks (
        id, workspace_id, request_date, due_date, company_id, company_name, title, description,
        status, priority, assigned_to_staff_id, assigned_to_uid, assigned_to_name, performer_names,
        assigned_by_uid, assigned_by_name, assignee_note, attention_note,
        attachment_count, created_by, created_at, updated_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13, $14,
        $15, $16, $17, $18,
        $19, $20, NOW(), NOW()
      )`,
      [
        id,
        t.workspaceId || 'main',
        t.requestDate || new Date().toISOString().slice(0, 10),
        t.dueDate || null,
        t.companyId,
        t.companyName || '',
        t.title.trim(),
        t.description || '',
        t.status || 'GIAO_VIEC',
        t.priority || 'TRUNG_BINH',
        t.assignedToStaffId || null,
        t.assignedToUid || '',
        t.assignedToName || '',
        Array.isArray(t.performerNames) ? t.performerNames : [],
        t.assignedByUid || '',
        t.assignedByName || '',
        t.assigneeNote || '',
        t.attentionNote || '',
        t.attachmentCount || 0,
        t.createdBy || '',
      ]
    );

    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.put('/daily-tasks/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const t = req.body;

  try {
    const p = getPool();
    await p.query(
      `UPDATE daily_tasks
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           status = COALESCE($3, status),
           priority = COALESCE($4, priority),
           assigned_to_staff_id = COALESCE($5, assigned_to_staff_id),
           assigned_to_name = COALESCE($6, assigned_to_name),
           performer_names = COALESCE($7, performer_names),
           assignee_note = COALESCE($8, assignee_note),
           attention_note = COALESCE($9, attention_note),
           due_date = COALESCE($10, due_date),
           completed_at = COALESCE($11, completed_at),
           attachment_count = COALESCE($12, attachment_count),
           updated_at = NOW()
       WHERE id = $13`,
      [
        t.title,
        t.description,
        t.status,
        t.priority,
        t.assignedToStaffId,
        t.assignedToName,
        Array.isArray(t.performerNames) ? t.performerNames : null,
        t.assigneeNote,
        t.attentionNote,
        t.dueDate,
        t.completedAt,
        t.attachmentCount,
        id,
      ]
    );

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.delete('/daily-tasks/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const p = getPool();
    await p.query(`DELETE FROM daily_tasks WHERE id = $1`, [id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.get('/daily-tasks/:taskId/attachments', async (req: Request, res: Response) => {
  const { taskId } = req.params;
  try {
    const p = getPool();
    const result = await p.query(
      `SELECT * FROM task_attachments WHERE task_id = $1 ORDER BY created_at ASC`,
      [taskId]
    );

    const attachments = result.rows.map((r) => ({
      id: r.id,
      taskId: r.task_id,
      fileName: r.file_name,
      mimeType: r.mime_type,
      dataUrl: r.data_url,
      uploadedByUid: r.uploaded_by_uid,
      uploadedByName: r.uploaded_by_name,
      createdAt: r.created_at,
    }));

    res.json({ attachments });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/daily-tasks/:taskId/attachments', async (req: Request, res: Response) => {
  const { taskId } = req.params;
  const a = req.body;
  const id = a.id || generateId('att');
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO task_attachments (id, task_id, file_name, mime_type, data_url, uploaded_by_uid, uploaded_by_name, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [id, taskId, a.fileName, a.mimeType, a.dataUrl, a.uploadedByUid || '', a.uploadedByName || '']
    );

    await client.query(
      `UPDATE daily_tasks
       SET attachment_count = (SELECT COUNT(*) FROM task_attachments WHERE task_id = $1),
           updated_at = NOW()
       WHERE id = $1`,
      [taskId]
    );

    await client.query('COMMIT');
    res.json({ success: true, id });
  } catch (err: any) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

apiRouter.delete('/task-attachments/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    const findRes = await client.query(`SELECT task_id FROM task_attachments WHERE id = $1`, [id]);
    const taskId = findRes.rows[0]?.task_id;

    await client.query(`DELETE FROM task_attachments WHERE id = $1`, [id]);
    if (taskId) {
      await client.query(
        `UPDATE daily_tasks
         SET attachment_count = (SELECT COUNT(*) FROM task_attachments WHERE task_id = $1),
             updated_at = NOW()
         WHERE id = $1`,
        [taskId]
      );
    }

    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err: any) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// ============================================================================
// AGENCY CONTACTS (CÁN BỘ QUẢN LÝ THUẾ, BHXH, NGÂN HÀNG...)
// ============================================================================

apiRouter.get('/agency-contacts', async (_req: Request, res: Response) => {
  try {
    const p = getPool();
    const result = await p.query(`SELECT * FROM agency_contacts ORDER BY created_at ASC`);
    const contacts = result.rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      companyId: r.company_id,
      department: r.department,
      roleLabel: r.role_label,
      fullName: r.full_name,
      phone: r.phone,
      zaloName: r.zalo_name,
      zaloImageDataUrl: r.zalo_image_data_url,
      note: r.note,
      createdBy: r.created_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    res.json({ contacts });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/agency-contacts', async (req: Request, res: Response) => {
  const c = req.body;
  const id = c.id || generateId('agc');

  try {
    const p = getPool();
    await p.query(
      `INSERT INTO agency_contacts (
        id, workspace_id, company_id, department, role_label, full_name, phone,
        zalo_name, zalo_image_data_url, note, created_by, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())`,
      [
        id,
        c.workspaceId || 'main',
        c.companyId,
        c.department,
        c.roleLabel || '',
        c.fullName.trim(),
        c.phone || '',
        c.zaloName || '',
        c.zaloImageDataUrl || '',
        c.note || '',
        c.createdBy || '',
      ]
    );

    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.put('/agency-contacts/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const c = req.body;

  try {
    const p = getPool();
    await p.query(
      `UPDATE agency_contacts
       SET department = COALESCE($1, department),
           role_label = COALESCE($2, role_label),
           full_name = COALESCE($3, full_name),
           phone = COALESCE($4, phone),
           zalo_name = COALESCE($5, zalo_name),
           zalo_image_data_url = COALESCE($6, zalo_image_data_url),
           note = COALESCE($7, note),
           updated_at = NOW()
       WHERE id = $8`,
      [c.department, c.roleLabel, c.fullName, c.phone, c.zaloName, c.zaloImageDataUrl, c.note, id]
    );

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.delete('/agency-contacts/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const p = getPool();
    await p.query(`DELETE FROM agency_contacts WHERE id = $1`, [id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// ACTIVITY LOGS
// ============================================================================

apiRouter.get('/activity-logs', async (req: Request, res: Response) => {
  const limit = Math.min(parseInt(req.query.limit as string || '200', 10), 1000);
  try {
    const p = getPool();
    const result = await p.query(
      `SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT $1`,
      [limit]
    );

    const logs = result.rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      actorUid: r.actor_uid,
      actorName: r.actor_name,
      module: r.module,
      action: r.action,
      companyId: r.company_id,
      companyName: r.company_name,
      summary: r.summary,
      createdAt: r.created_at,
    }));

    res.json({ logs });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/activity-logs', async (req: Request, res: Response) => {
  const l = req.body;
  const id = l.id || generateId('log');

  try {
    const p = getPool();
    await p.query(
      `INSERT INTO activity_logs (id, workspace_id, actor_uid, actor_name, module, action, company_id, company_name, summary, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())`,
      [
        id,
        l.workspaceId || 'main',
        l.actorUid || '',
        l.actorName || '',
        l.module,
        l.action,
        l.companyId || '',
        l.companyName || '',
        l.summary,
      ]
    );

    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// BATCH SYNC ENGINE (Idempotent, Transactional, Chunked 500-1000 items)
// ============================================================================

export interface SyncBatchPayload {
  companies?: any[];
  taxTypes?: any[];
  taxFilings?: any[];
  bankAccounts?: any[];
  portalCredentials?: any[];
  dataEntries?: any[];
  dailyTasks?: any[];
  agencyContacts?: any[];
  accounts?: any[];
}

apiRouter.post('/sync/batch', async (req: Request, res: Response) => {
  const payload: SyncBatchPayload = req.body || {};
  const client = await getPool().connect();

  const stats = {
    companiesSynced: 0,
    taxTypesSynced: 0,
    taxFilingsSynced: 0,
    bankAccountsSynced: 0,
    portalCredentialsSynced: 0,
    dataEntriesSynced: 0,
    dailyTasksSynced: 0,
    agencyContactsSynced: 0,
    accountsSynced: 0,
    errors: [] as string[],
  };

  try {
    // 1. Tách riêng bước Schema (Auto-Migration) trước khi nạp data
    await runAutoMigration();

    // 2. Bọc toàn bộ các lô đồng bộ trong Transaction (BEGIN ... COMMIT / ROLLBACK)
    await client.query('BEGIN');

    // Sync Accounts (Idempotent)
    if (Array.isArray(payload.accounts) && payload.accounts.length > 0) {
      for (const acc of payload.accounts) {
        try {
          const salt = acc.salt || generateRandomSalt(16);
          const passwordHash = acc.passwordHash || (acc.passwordPlain ? hashWithSalt(acc.passwordPlain, salt) : hashWithSalt('123456', salt));
          await client.query(
            `INSERT INTO accounts (
              id, workspace_id, username, display_name, short_name, title, department, role,
              password_hash, salt, is_system_admin, active, created_by, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW(), NOW())
            ON CONFLICT (workspace_id, username)
            DO UPDATE SET
              display_name = EXCLUDED.display_name,
              short_name = EXCLUDED.short_name,
              title = EXCLUDED.title,
              department = EXCLUDED.department,
              role = EXCLUDED.role,
              active = EXCLUDED.active,
              updated_at = NOW()`,
            [
              acc.id || generateId('acc'),
              acc.workspaceId || 'main',
              acc.username.trim().toLowerCase(),
              acc.displayName.trim(),
              acc.shortName.trim(),
              acc.title || '',
              acc.department || '',
              acc.role || 'ADD_ONLY',
              passwordHash,
              salt,
              !!acc.isSystemAdmin,
              acc.active !== false,
              acc.createdBy || '',
            ]
          );
          stats.accountsSynced++;
        } catch (e: any) {
          stats.errors.push(`Account ${acc.username}: ${e.message}`);
        }
      }
    }

    // Sync Companies (Idempotent ON CONFLICT (workspace_id, internal_code) DO UPDATE)
    if (Array.isArray(payload.companies) && payload.companies.length > 0) {
      for (const c of payload.companies) {
        try {
          await client.query(
            `INSERT INTO companies (
              id, workspace_id, order_index, internal_code, name, tax_code,
              entity_type, business_type, filing_frequency, assigned_staff_id, assigned_staff_name,
              performer_names, status, pause_from, pause_to, contract_ended_at, contract_end_reason,
              contract_renewed_at, tax_type_configs, has_loan, loan_doc_status, loan_note,
              debt_reconciliation_sent, debt_note, bank_review_note, notes, created_by, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, NOW(), NOW())
            ON CONFLICT (workspace_id, internal_code)
            DO UPDATE SET
              name = EXCLUDED.name,
              tax_code = EXCLUDED.tax_code,
              entity_type = EXCLUDED.entity_type,
              business_type = EXCLUDED.business_type,
              filing_frequency = EXCLUDED.filing_frequency,
              assigned_staff_id = EXCLUDED.assigned_staff_id,
              assigned_staff_name = EXCLUDED.assigned_staff_name,
              performer_names = EXCLUDED.performer_names,
              status = EXCLUDED.status,
              pause_from = EXCLUDED.pause_from,
              pause_to = EXCLUDED.pause_to,
              contract_ended_at = EXCLUDED.contract_ended_at,
              contract_end_reason = EXCLUDED.contract_end_reason,
              contract_renewed_at = EXCLUDED.contract_renewed_at,
              tax_type_configs = EXCLUDED.tax_type_configs,
              has_loan = EXCLUDED.has_loan,
              loan_doc_status = EXCLUDED.loan_doc_status,
              loan_note = EXCLUDED.loan_note,
              debt_reconciliation_sent = EXCLUDED.debt_reconciliation_sent,
              debt_note = EXCLUDED.debt_note,
              bank_review_note = EXCLUDED.bank_review_note,
              notes = EXCLUDED.notes,
              order_index = EXCLUDED.order_index,
              updated_at = NOW()`,
            [
              c.id || generateId('comp'),
              c.workspaceId || 'main',
              c.orderIndex || 1,
              c.internalCode.trim().toUpperCase(),
              c.name.trim(),
              c.taxCode || '',
              c.entityType || 'DOANH_NGHIEP',
              c.businessType || '',
              c.filingFrequency || 'QUY',
              c.assignedStaffId || null,
              c.assignedStaffName || '',
              Array.isArray(c.performerNames) ? c.performerNames : [],
              c.status || 'DANG_HOAT_DONG',
              c.pauseFrom || null,
              c.pauseTo || null,
              c.contractEndedAt || null,
              c.contractEndReason || '',
              c.contractRenewedAt || null,
              JSON.stringify(c.taxTypeConfigs || {}),
              !!c.hasLoan,
              c.loanDocStatus || 'KHONG_VAY',
              c.loanNote || '',
              !!c.debtReconciliationSent,
              c.debtNote || '',
              c.bankReviewNote || '',
              c.notes || '',
              c.createdBy || '',
            ]
          );
          stats.companiesSynced++;
        } catch (e: any) {
          stats.errors.push(`Company ${c.internalCode}: ${e.message}`);
        }
      }
    }

    // Sync Tax Types
    if (Array.isArray(payload.taxTypes) && payload.taxTypes.length > 0) {
      for (const t of payload.taxTypes) {
        try {
          const typeId = t.id || generateId('tt');
          await client.query(
            `INSERT INTO tax_types (
              id, workspace_id, code, name, default_period_type, apply_to_all, active, created_by, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
            ON CONFLICT (workspace_id, code)
            DO UPDATE SET
              name = EXCLUDED.name,
              default_period_type = EXCLUDED.default_period_type,
              apply_to_all = EXCLUDED.apply_to_all,
              active = EXCLUDED.active,
              updated_at = NOW()`,
            [
              typeId,
              t.workspaceId || 'main',
              t.code.trim().toUpperCase(),
              t.name.trim(),
              t.defaultPeriodType || 'QUY',
              !!t.applyToAll,
              t.active !== false,
              t.createdBy || '',
            ]
          );

          if (Array.isArray(t.companyIds) && t.companyIds.length > 0 && !t.applyToAll) {
            for (const cid of t.companyIds) {
              await client.query(
                `INSERT INTO tax_type_companies (tax_type_id, company_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                [typeId, cid]
              );
            }
          }
          stats.taxTypesSynced++;
        } catch (e: any) {
          stats.errors.push(`TaxType ${t.code}: ${e.message}`);
        }
      }
    }

    // Sync Tax Filings (Idempotent ON CONFLICT (company_id, tax_type_id, year, period_key))
    if (Array.isArray(payload.taxFilings) && payload.taxFilings.length > 0) {
      for (const f of payload.taxFilings) {
        try {
          await client.query(
            `INSERT INTO tax_filings (
              id, workspace_id, company_id, tax_type_id, year, period_type, period_key,
              has_bang_ke, has_to_khai, submitted_pending, accepted, note, updated_by_name, created_by,
              created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW(), NOW())
            ON CONFLICT (company_id, tax_type_id, year, period_key)
            DO UPDATE SET
              has_bang_ke = EXCLUDED.has_bang_ke,
              has_to_khai = EXCLUDED.has_to_khai,
              submitted_pending = EXCLUDED.submitted_pending,
              accepted = EXCLUDED.accepted,
              note = EXCLUDED.note,
              updated_by_name = EXCLUDED.updated_by_name,
              updated_at = NOW()`,
            [
              f.id || generateId('tf'),
              f.workspaceId || 'main',
              f.companyId,
              f.taxTypeId,
              f.year,
              f.periodType,
              f.periodKey,
              !!f.hasBangKe,
              !!f.hasToKhai,
              !!f.submittedPending,
              !!f.accepted,
              f.note || '',
              f.updatedByName || '',
              f.createdBy || '',
            ]
          );
          stats.taxFilingsSynced++;
        } catch (e: any) {
          stats.errors.push(`Filing ${f.companyId}/${f.year}/${f.periodKey}: ${e.message}`);
        }
      }
    }

    // Sync Bank Accounts (Idempotent ON CONFLICT (id) DO UPDATE)
    if (Array.isArray(payload.bankAccounts) && payload.bankAccounts.length > 0) {
      for (const b of payload.bankAccounts) {
        try {
          const bankId = b.id || generateId('bank');
          await client.query(
            `INSERT INTO bank_accounts (
              id, workspace_id, company_id, bank_name, account_number, is_closed, year,
              client_sent_months, entered_months, month_notes, note, created_by, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW(), NOW())
            ON CONFLICT (id)
            DO UPDATE SET
              bank_name = EXCLUDED.bank_name,
              account_number = EXCLUDED.account_number,
              is_closed = EXCLUDED.is_closed,
              client_sent_months = EXCLUDED.client_sent_months,
              entered_months = EXCLUDED.entered_months,
              month_notes = EXCLUDED.month_notes,
              note = EXCLUDED.note,
              updated_at = NOW()`,
            [
              bankId,
              b.workspaceId || 'main',
              b.companyId,
              b.bankName.trim(),
              b.accountNumber || '',
              !!b.isClosed,
              b.year,
              Array.isArray(b.clientSentMonths) ? b.clientSentMonths : [],
              Array.isArray(b.enteredMonths) ? b.enteredMonths : [],
              JSON.stringify(b.monthNotes || {}),
              b.note || '',
              b.createdBy || '',
            ]
          );
          stats.bankAccountsSynced++;
        } catch (e: any) {
          stats.errors.push(`Bank ${b.bankName}: ${e.message}`);
        }
      }
    }

    // Sync Portal Credentials
    if (Array.isArray(payload.portalCredentials) && payload.portalCredentials.length > 0) {
      for (const p of payload.portalCredentials) {
        try {
          const portId = p.id || generateId('port');
          await client.query(
            `INSERT INTO portal_credentials (
              id, workspace_id, company_id, category, portal_name, url, username, password, pin_code,
              software_version, data_file_name, contact_info, note, created_by, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW(), NOW())
            ON CONFLICT (id)
            DO UPDATE SET
              category = EXCLUDED.category,
              portal_name = EXCLUDED.portal_name,
              url = EXCLUDED.url,
              username = EXCLUDED.username,
              password = EXCLUDED.password,
              pin_code = EXCLUDED.pin_code,
              software_version = EXCLUDED.software_version,
              data_file_name = EXCLUDED.data_file_name,
              contact_info = EXCLUDED.contact_info,
              note = EXCLUDED.note,
              updated_at = NOW()`,
            [
              portId,
              p.workspaceId || 'main',
              p.companyId,
              p.category,
              p.portalName.trim(),
              p.url || '',
              p.username || '',
              p.password || '',
              p.pinCode || '',
              p.softwareVersion || '',
              p.dataFileName || '',
              p.contactInfo || '',
              p.note || '',
              p.createdBy || '',
            ]
          );
          stats.portalCredentialsSynced++;
        } catch (e: any) {
          stats.errors.push(`Portal ${p.portalName}: ${e.message}`);
        }
      }
    }

    // Sync Data Entries (Idempotent ON CONFLICT (company_id, year))
    if (Array.isArray(payload.dataEntries) && payload.dataEntries.length > 0) {
      for (const d of payload.dataEntries) {
        try {
          await client.query(
            `INSERT INTO data_entries (
              id, workspace_id, company_id, year, software_mode, assigned_staff_name,
              last_completed_month, months, general_note, created_by, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
            ON CONFLICT (company_id, year)
            DO UPDATE SET
              software_mode = EXCLUDED.software_mode,
              assigned_staff_name = EXCLUDED.assigned_staff_name,
              last_completed_month = EXCLUDED.last_completed_month,
              months = EXCLUDED.months,
              general_note = EXCLUDED.general_note,
              updated_at = NOW()`,
            [
              d.id || generateId('ent'),
              d.workspaceId || 'main',
              d.companyId,
              d.year,
              d.softwareMode || '',
              d.assignedStaffName || '',
              d.lastCompletedMonth || 0,
              JSON.stringify(d.months || {}),
              d.generalNote || '',
              d.createdBy || '',
            ]
          );
          stats.dataEntriesSynced++;
        } catch (e: any) {
          stats.errors.push(`DataEntry ${d.companyId}/${d.year}: ${e.message}`);
        }
      }
    }

    // Sync Daily Tasks
    if (Array.isArray(payload.dailyTasks) && payload.dailyTasks.length > 0) {
      for (const t of payload.dailyTasks) {
        try {
          const taskId = t.id || generateId('tsk');
          await client.query(
            `INSERT INTO daily_tasks (
              id, workspace_id, request_date, due_date, company_id, company_name, title, description,
              status, priority, assigned_to_staff_id, assigned_to_uid, assigned_to_name,
              assigned_by_uid, assigned_by_name, assignee_note, attention_note,
              attachment_count, created_by, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, NOW(), NOW())
            ON CONFLICT (id)
            DO UPDATE SET
              title = EXCLUDED.title,
              description = EXCLUDED.description,
              status = EXCLUDED.status,
              priority = EXCLUDED.priority,
              due_date = EXCLUDED.due_date,
              assigned_to_name = EXCLUDED.assigned_to_name,
              assignee_note = EXCLUDED.assignee_note,
              attention_note = EXCLUDED.attention_note,
              attachment_count = EXCLUDED.attachment_count,
              updated_at = NOW()`,
            [
              taskId,
              t.workspaceId || 'main',
              t.requestDate || new Date().toISOString().slice(0, 10),
              t.dueDate || null,
              t.companyId,
              t.companyName || '',
              t.title.trim(),
              t.description || '',
              t.status || 'GIAO_VIEC',
              t.priority || 'TRUNG_BINH',
              t.assignedToStaffId || null,
              t.assignedToUid || '',
              t.assignedToName || '',
              t.assignedByUid || '',
              t.assignedByName || '',
              t.assigneeNote || '',
              t.attentionNote || '',
              t.attachmentCount || 0,
              t.createdBy || '',
            ]
          );
          stats.dailyTasksSynced++;
        } catch (e: any) {
          stats.errors.push(`Task ${t.title}: ${e.message}`);
        }
      }
    }

    // Sync Agency Contacts
    if (Array.isArray(payload.agencyContacts) && payload.agencyContacts.length > 0) {
      for (const a of payload.agencyContacts) {
        try {
          const contactId = a.id || generateId('agc');
          await client.query(
            `INSERT INTO agency_contacts (
              id, workspace_id, company_id, department, role_label, full_name, phone,
              zalo_name, zalo_image_data_url, note, created_by, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
            ON CONFLICT (id)
            DO UPDATE SET
              department = EXCLUDED.department,
              role_label = EXCLUDED.role_label,
              full_name = EXCLUDED.full_name,
              phone = EXCLUDED.phone,
              zalo_name = EXCLUDED.zalo_name,
              zalo_image_data_url = EXCLUDED.zalo_image_data_url,
              note = EXCLUDED.note,
              updated_at = NOW()`,
            [
              contactId,
              a.workspaceId || 'main',
              a.companyId,
              a.department,
              a.roleLabel || '',
              a.fullName.trim(),
              a.phone || '',
              a.zaloName || '',
              a.zaloImageDataUrl || '',
              a.note || '',
              a.createdBy || '',
            ]
          );
          stats.agencyContactsSynced++;
        } catch (e: any) {
          stats.errors.push(`Contact ${a.fullName}: ${e.message}`);
        }
      }
    }

    await client.query('COMMIT');
    res.json({
      success: true,
      stats,
      message: 'Đồng bộ lô dữ liệu vào PostgreSQL accwork_db thành công!',
    });
  } catch (err: any) {
    await client.query('ROLLBACK');
    res.status(500).json({
      success: false,
      stats,
      error: err.message,
    });
  } finally {
    client.release();
  }
});
