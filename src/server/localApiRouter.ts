import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import {
  readStore,
  writeStore,
  hashWithSalt,
  generateRandomSalt,
  genId,
  dispatchWebhooks,
} from './localStore';
import { testConnection, runAutoMigration, getLastDbError, getSqlReadiness } from './db';

export const localApiRouter = Router();

function nowIso() {
  return new Date().toISOString();
}

// ============================================================================
// SYSTEM & HEALTH
// ============================================================================
localApiRouter.get('/health', async (_req: Request, res: Response) => {
  const conn = await testConnection();
  const s = readStore();
  res.json({
    connected: true,
    postgresConnected: conn.connected,
    mode: conn.connected ? 'postgresql' : 'local_store',
    version: conn.version,
    database: conn.connected ? conn.database : 'accwork_local_store (.data/accwork_store.json)',
    host: conn.connected ? conn.host : 'localhost',
    postgresError: conn.connected ? undefined : conn.error || getLastDbError() || undefined,
    readiness: getSqlReadiness(),
    tableCounts: {
      accounts: s.accounts.length,
      companies: s.companies.length,
      tax_types: s.taxTypes.length,
      tax_filings: s.taxFilings.length,
      bank_accounts: s.bankAccounts.length,
      loan_accounts: s.loanAccounts.length,
      vietnam_banks: s.vietnamBanks.length,
      portal_credentials: s.portalCredentials.length,
      portal_presets: s.portalPresets.length,
      data_entries: s.dataEntries.length,
      daily_tasks: s.dailyTasks.length,
      agency_contacts: s.agencyContacts.length,
      activity_logs: s.activityLogs.length,
    },
  });
});

localApiRouter.get('/sql/readiness', async (_req: Request, res: Response) => {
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

localApiRouter.post('/migration/run', async (_req: Request, res: Response) => {
  const pgRes = await runAutoMigration();
  if (pgRes.success) {
    return res.json(pgRes);
  }
  readStore();
  return res.json({
    success: true,
    message: 'Kho lưu trữ cục bộ (Local Persistent Store) đã sẵn sàng. (PostgreSQL chưa bật trên máy chủ này).',
    tablesCreated: ['local_store'],
  });
});

localApiRouter.post('/logs/purge', (req: Request, res: Response) => {
  const months = parseInt(req.body?.months || '3', 10);
  const s = readStore();
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);
  const before = s.activityLogs.length;
  s.activityLogs = s.activityLogs.filter((l) => new Date(l.createdAt) >= cutoff);
  const deletedCount = before - s.activityLogs.length;
  writeStore(s);
  res.json({
    deletedCount,
    message: `Đã dọn dẹp ${deletedCount} bản ghi nhật ký cũ hơn ${months} tháng.`,
  });
});

// ============================================================================
// ACCOUNTS & AUTH
// ============================================================================
localApiRouter.get('/accounts/check-admin', (_req: Request, res: Response) => {
  const s = readStore();
  const hasAdmin = s.accounts.some((a) => a.role === 'ADMIN' || a.isSystemAdmin);
  res.json({ hasAdmin });
});

localApiRouter.post('/accounts/login', (req: Request, res: Response) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Vui lòng cung cấp tên đăng nhập và mật khẩu.' });
  }
  const s = readStore();
  const acc = s.accounts.find((a) => a.username === String(username).trim().toLowerCase());
  if (!acc) {
    return res.status(401).json({ error: 'Tên đăng nhập không tồn tại trong hệ thống.' });
  }
  if (!acc.active) {
    return res.status(403).json({ error: 'Tài khoản này đang bị tạm khóa.' });
  }
  const checkHash = hashWithSalt(String(password), acc.salt);
  if (checkHash !== acc.passwordHash) {
    return res.status(401).json({ error: 'Mật khẩu không chính xác.' });
  }
  const { passwordHash: _ph, salt: _sl, ...safeAcc } = acc;
  res.json({ success: true, account: safeAcc });
});

localApiRouter.get('/accounts', (_req: Request, res: Response) => {
  const s = readStore();
  const accounts = s.accounts.map(({ passwordHash: _ph, salt: _sl, ...rest }) => rest);
  res.json({ accounts });
});

localApiRouter.post('/accounts', (req: Request, res: Response) => {
  const {
    id = genId('acc'),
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
  const s = readStore();
  const cleanUser = String(username).trim().toLowerCase();
  const salt = generateRandomSalt(16);
  const passwordHash = hashWithSalt(String(passwordPlain), salt);
  const existingIdx = s.accounts.findIndex(
    (a) => a.workspaceId === workspaceId && a.username === cleanUser
  );
  const record = {
    id: existingIdx >= 0 ? s.accounts[existingIdx].id : id,
    workspaceId,
    username: cleanUser,
    displayName: String(displayName).trim(),
    shortName: String(shortName).trim(),
    title: String(title).trim(),
    department: String(department).trim(),
    role,
    passwordHash,
    salt,
    isSystemAdmin: existingIdx >= 0 ? s.accounts[existingIdx].isSystemAdmin : !!isSystemAdmin,
    active: !!active,
    createdBy,
    createdAt: existingIdx >= 0 ? s.accounts[existingIdx].createdAt : nowIso(),
    updatedAt: nowIso(),
  };
  if (existingIdx >= 0) s.accounts[existingIdx] = record;
  else s.accounts.push(record);
  writeStore(s);
  res.json({ success: true, id: record.id, username: cleanUser });
});

localApiRouter.put('/accounts/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const { displayName, shortName, title, department, role, active } = req.body;
  const s = readStore();
  const idx = s.accounts.findIndex((a) => a.id === id);
  if (idx < 0) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
  const prev = s.accounts[idx];
  s.accounts[idx] = {
    ...prev,
    displayName: displayName ?? prev.displayName,
    shortName: shortName ?? prev.shortName,
    title: title ?? prev.title,
    department: department ?? prev.department,
    role: role ?? prev.role,
    active: active !== undefined ? active : prev.active,
    updatedAt: nowIso(),
  };
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.put('/accounts/:id/password', (req: Request, res: Response) => {
  const { id } = req.params;
  const { oldPasswordPlain, newPasswordPlain, adminOverride } = req.body;
  if (!newPasswordPlain || String(newPasswordPlain).trim().length < 6) {
    return res.status(400).json({ error: 'Mật khẩu mới phải có tối thiểu 6 ký tự.' });
  }
  const s = readStore();
  const idx = s.accounts.findIndex((a) => a.id === id);
  if (idx < 0) return res.status(404).json({ error: 'Tài khoản không tồn tại.' });
  const acc = s.accounts[idx];
  if (!adminOverride) {
    if (!oldPasswordPlain) {
      return res.status(400).json({ error: 'Vui lòng cung cấp mật khẩu cũ.' });
    }
    if (hashWithSalt(String(oldPasswordPlain), acc.salt) !== acc.passwordHash) {
      return res.status(401).json({ error: 'Mật khẩu cũ không chính xác.' });
    }
  }
  const newSalt = generateRandomSalt(16);
  acc.salt = newSalt;
  acc.passwordHash = hashWithSalt(String(newPasswordPlain), newSalt);
  acc.updatedAt = nowIso();
  writeStore(s);
  res.json({ success: true, message: 'Đổi mật khẩu thành công!' });
});

localApiRouter.delete('/accounts/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  s.accounts = s.accounts.filter((a) => a.id !== id || a.isSystemAdmin);
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.post('/accounts/reset-admin', (req: Request, res: Response) => {
  const { newPasswordPlain = 'admin123' } = req.body || {};
  const s = readStore();
  const salt = generateRandomSalt(16);
  const passwordHash = hashWithSalt(String(newPasswordPlain), salt);
  const idx = s.accounts.findIndex((a) => a.isSystemAdmin || a.role === 'ADMIN');
  let username = 'admin';
  if (idx >= 0) {
    s.accounts[idx].salt = salt;
    s.accounts[idx].passwordHash = passwordHash;
    s.accounts[idx].active = true;
    s.accounts[idx].updatedAt = nowIso();
    username = s.accounts[idx].username;
  } else {
    s.accounts.push({
      id: 'acc_admin',
      workspaceId: 'main',
      username: 'admin',
      displayName: 'Quản trị viên Hệ thống',
      shortName: 'ADMIN',
      title: 'Quản trị viên',
      department: 'Ban Quản trị',
      role: 'ADMIN',
      passwordHash,
      salt,
      isSystemAdmin: true,
      active: true,
      createdBy: 'system',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
  }
  writeStore(s);
  res.json({
    success: true,
    username,
    message: `Đã khởi tạo/khôi phục tài khoản Quản trị (${username}) với mật khẩu mới.`,
  });
});

// ============================================================================
// COMPANIES
// ============================================================================
localApiRouter.get('/companies', (_req: Request, res: Response) => {
  const s = readStore();
  const companies = [...s.companies].sort(
    (a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0) || String(a.internalCode).localeCompare(String(b.internalCode))
  );
  res.json({ companies });
});

localApiRouter.post('/companies', (req: Request, res: Response) => {
  const c = req.body;
  const s = readStore();
  const cleanCode = String(c.internalCode || '').trim().toUpperCase();
  const existingIdx = s.companies.findIndex(
    (x) => x.id === c.id || (cleanCode && x.internalCode === cleanCode && x.workspaceId === (c.workspaceId || 'main'))
  );
  const id = existingIdx >= 0 ? s.companies[existingIdx].id : c.id || genId('comp');
  const record = {
    id,
    workspaceId: c.workspaceId || 'main',
    orderIndex: c.orderIndex ?? s.companies.length + 1,
    internalCode: cleanCode,
    name: String(c.name || '').trim(),
    taxCode: c.taxCode || '',
    entityType: c.entityType || 'DOANH_NGHIEP',
    businessType: c.businessType || '',
    filingFrequency: c.filingFrequency || 'QUY',
    assignedStaffId: c.assignedStaffId || '',
    assignedStaffName: c.assignedStaffName || '',
    performerNames: Array.isArray(c.performerNames) ? c.performerNames : [],
    status: c.status || 'DANG_HOAT_DONG',
    pauseFrom: c.pauseFrom || '',
    pauseTo: c.pauseTo || '',
    contractEndedAt: c.contractEndedAt || '',
    contractEndReason: c.contractEndReason || '',
    contractRenewedAt: c.contractRenewedAt || '',
    taxTypeConfigs: c.taxTypeConfigs || {},
    hasLoan: !!c.hasLoan,
    loanDocStatus: c.loanDocStatus || 'KHONG_VAY',
    loanNote: c.loanNote || '',
    debtReconciliationSent: !!c.debtReconciliationSent,
    debtNote: c.debtNote || '',
    bankReviewNote: c.bankReviewNote || '',
    notes: c.notes || '',
    createdBy: c.createdBy || '',
    createdAt: existingIdx >= 0 ? s.companies[existingIdx].createdAt : nowIso(),
    updatedAt: nowIso(),
  };
  if (existingIdx >= 0) s.companies[existingIdx] = record;
  else s.companies.push(record);
  writeStore(s);
  dispatchWebhooks('company.saved', record).catch(() => {});
  res.json({ success: true, id });
});

localApiRouter.put('/companies/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  const idx = s.companies.findIndex((x) => x.id === id);
  if (idx < 0) return res.status(404).json({ error: 'Không tìm thấy công ty.' });
  s.companies[idx] = {
    ...s.companies[idx],
    ...req.body,
    id,
    updatedAt: nowIso(),
  };
  writeStore(s);
  dispatchWebhooks('company.updated', s.companies[idx]).catch(() => {});
  res.json({ success: true });
});

localApiRouter.delete('/companies/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  s.companies = s.companies.filter((x) => x.id !== id);
  s.taxFilings = s.taxFilings.filter((x) => x.companyId !== id);
  s.bankAccounts = s.bankAccounts.filter((x) => x.companyId !== id);
  s.loanAccounts = s.loanAccounts.filter((x) => x.companyId !== id);
  s.portalCredentials = s.portalCredentials.filter((x) => x.companyId !== id);
  s.dataEntries = s.dataEntries.filter((x) => x.companyId !== id);
  s.dailyTasks = s.dailyTasks.filter((x) => x.companyId !== id);
  s.agencyContacts = s.agencyContacts.filter((x) => x.companyId !== id);
  writeStore(s);
  res.json({ success: true });
});

// ============================================================================
// TAX TYPES, TAX FILINGS & TAX DEADLINES
// ============================================================================
localApiRouter.get('/tax-types', (_req: Request, res: Response) => {
  const s = readStore();
  res.json({ taxTypes: s.taxTypes });
});

localApiRouter.post('/tax-types', (req: Request, res: Response) => {
  const t = req.body;
  const s = readStore();
  const code = String(t.code || '').trim();
  const existingIdx = s.taxTypes.findIndex(
    (x) => x.id === t.id || (code && x.code === code && x.workspaceId === (t.workspaceId || 'main'))
  );
  const id = existingIdx >= 0 ? s.taxTypes[existingIdx].id : t.id || genId('tax');
  const record = {
    id,
    workspaceId: t.workspaceId || 'main',
    code,
    name: String(t.name || '').trim(),
    defaultPeriodType: t.defaultPeriodType || 'THANG',
    applyToAll: t.applyToAll ?? true,
    companyIds: Array.isArray(t.companyIds) ? t.companyIds : [],
    active: t.active ?? true,
    createdBy: t.createdBy || '',
    createdAt: existingIdx >= 0 ? s.taxTypes[existingIdx].createdAt : nowIso(),
    updatedAt: nowIso(),
  };
  if (existingIdx >= 0) s.taxTypes[existingIdx] = record;
  else s.taxTypes.push(record);
  writeStore(s);
  res.json({ success: true, id });
});

localApiRouter.put('/tax-types/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  const idx = s.taxTypes.findIndex((x) => x.id === id);
  if (idx < 0) return res.status(404).json({ error: 'Không tìm thấy loại tờ khai.' });
  s.taxTypes[idx] = { ...s.taxTypes[idx], ...req.body, id, updatedAt: nowIso() };
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.delete('/tax-types/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  s.taxTypes = s.taxTypes.filter((x) => x.id !== id);
  s.taxFilings = s.taxFilings.filter((x) => x.taxTypeId !== id);
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.get('/tax-filings', (req: Request, res: Response) => {
  const s = readStore();
  const year = req.query.year ? Number(req.query.year) : null;
  const filings = year ? s.taxFilings.filter((f) => f.year === year) : s.taxFilings;
  res.json({ filings });
});

localApiRouter.post('/tax-filings', (req: Request, res: Response) => {
  const f = req.body;
  const s = readStore();
  const existingIdx = s.taxFilings.findIndex(
    (x) =>
      x.companyId === f.companyId &&
      x.taxTypeId === f.taxTypeId &&
      Number(x.year) === Number(f.year) &&
      x.periodKey === f.periodKey
  );
  const id = existingIdx >= 0 ? s.taxFilings[existingIdx].id : f.id || genId('fil');
  const record = {
    id,
    workspaceId: f.workspaceId || 'main',
    companyId: f.companyId,
    taxTypeId: f.taxTypeId,
    year: Number(f.year),
    periodType: f.periodType || 'THANG',
    periodKey: f.periodKey,
    hasBangKe: !!f.hasBangKe,
    hasToKhai: !!f.hasToKhai,
    submittedPending: !!f.submittedPending,
    accepted: !!f.accepted,
    note: f.note || '',
    responsibleStaffName: f.responsibleStaffName ?? (existingIdx >= 0 ? s.taxFilings[existingIdx].responsibleStaffName : ''),
    performerNames: Array.isArray(f.performerNames)
      ? f.performerNames
      : existingIdx >= 0
      ? s.taxFilings[existingIdx].performerNames || []
      : [],
    updatedByName: f.updatedByName || '',
    createdBy: f.createdBy || '',
    createdAt: existingIdx >= 0 ? s.taxFilings[existingIdx].createdAt : nowIso(),
    updatedAt: nowIso(),
  };
  if (existingIdx >= 0) s.taxFilings[existingIdx] = record;
  else s.taxFilings.push(record);
  writeStore(s);
  dispatchWebhooks('tax.filing.updated', record).catch(() => {});
  res.json({ success: true, id });
});

localApiRouter.put('/tax-filings/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  const idx = s.taxFilings.findIndex((x) => x.id === id);
  if (idx < 0) return res.status(404).json({ error: 'Không tìm thấy tờ khai.' });
  s.taxFilings[idx] = { ...s.taxFilings[idx], ...req.body, id, updatedAt: nowIso() };
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.get('/tax-deadlines', (req: Request, res: Response) => {
  const s = readStore();
  const year = req.query.year ? Number(req.query.year) : null;
  const deadlines = year ? s.taxDeadlines.filter((d) => d.year === year) : s.taxDeadlines;
  res.json({ deadlines });
});

localApiRouter.put('/tax-deadlines', (req: Request, res: Response) => {
  const { deadlines } = req.body as { deadlines: any[] };
  if (!Array.isArray(deadlines)) {
    return res.status(400).json({ error: 'Danh sách hạn nộp không hợp lệ.' });
  }
  const s = readStore();
  for (const d of deadlines) {
    const idx = s.taxDeadlines.findIndex(
      (x) => x.year === Number(d.year) && x.periodType === d.periodType && x.periodKey === d.periodKey
    );
    const rec = {
      id: d.id || `dl_${d.year}_${d.periodType}_${d.periodKey}`,
      year: Number(d.year),
      periodType: d.periodType,
      periodKey: d.periodKey,
      dueDate: d.dueDate,
      note: d.note || '',
    };
    if (idx >= 0) s.taxDeadlines[idx] = rec;
    else s.taxDeadlines.push(rec);
  }
  writeStore(s);
  res.json({ success: true, count: deadlines.length });
});

// ============================================================================
// VIETNAM BANKS DIRECTORY
// ============================================================================
localApiRouter.get('/vietnam-banks', (_req: Request, res: Response) => {
  const s = readStore();
  res.json({ banks: s.vietnamBanks });
});

localApiRouter.post('/vietnam-banks', (req: Request, res: Response) => {
  const b = req.body;
  if (!b.shortName || !b.fullName) {
    return res.status(400).json({ error: 'Vui lòng nhập tên viết tắt và tên đầy đủ của ngân hàng.' });
  }
  const s = readStore();
  const id = b.id || genId('vnb');
  const existingIdx = s.vietnamBanks.findIndex(
    (x) => x.shortName.toLowerCase() === String(b.shortName).trim().toLowerCase()
  );
  const rec = {
    id: existingIdx >= 0 ? s.vietnamBanks[existingIdx].id : id,
    shortName: String(b.shortName).trim(),
    fullName: String(b.fullName).trim(),
    binCode: b.binCode || '',
    swiftCode: b.swiftCode || '',
    colorHex: b.colorHex || '#1d4ed8',
    bgTint: b.bgTint || '#eff6ff',
    isCustom: true,
  };
  if (existingIdx >= 0) s.vietnamBanks[existingIdx] = rec;
  else s.vietnamBanks.unshift(rec);
  writeStore(s);
  res.json({ success: true, bank: rec });
});

localApiRouter.delete('/vietnam-banks/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  s.vietnamBanks = s.vietnamBanks.filter((x) => x.id !== id);
  writeStore(s);
  res.json({ success: true });
});

// ============================================================================
// BANK ACCOUNTS & LOAN ACCOUNTS
// ============================================================================
localApiRouter.get('/bank-accounts', (req: Request, res: Response) => {
  const s = readStore();
  const year = req.query.year ? Number(req.query.year) : null;
  const accounts = year ? s.bankAccounts.filter((b) => b.year === year) : s.bankAccounts;
  res.json({ bankAccounts: accounts, accounts });
});

localApiRouter.post('/bank-accounts', (req: Request, res: Response) => {
  const b = req.body;
  const s = readStore();
  const id = b.id || genId('bank');
  const rec = {
    id,
    workspaceId: b.workspaceId || 'main',
    companyId: b.companyId,
    bankName: String(b.bankName || '').trim(),
    bankCode: b.bankCode || '',
    accountNumber: b.accountNumber || '',
    isClosed: !!b.isClosed,
    year: Number(b.year || 2026),
    clientSentMonths: Array.isArray(b.clientSentMonths) ? b.clientSentMonths : [],
    enteredMonths: Array.isArray(b.enteredMonths) ? b.enteredMonths : [],
    monthNotes: b.monthNotes || {},
    monthPerformers: b.monthPerformers || {},
    responsibleStaffName: b.responsibleStaffName || '',
    performerNames: Array.isArray(b.performerNames) ? b.performerNames : [],
    note: b.note || '',
    createdBy: b.createdBy || '',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  s.bankAccounts.push(rec);
  writeStore(s);
  res.json({ success: true, id });
});

localApiRouter.put('/bank-accounts/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  const idx = s.bankAccounts.findIndex((x) => x.id === id);
  if (idx < 0) return res.status(404).json({ error: 'Không tìm thấy tài khoản ngân hàng.' });
  s.bankAccounts[idx] = { ...s.bankAccounts[idx], ...req.body, id, updatedAt: nowIso() };
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.delete('/bank-accounts/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  s.bankAccounts = s.bankAccounts.filter((x) => x.id !== id);
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.post('/bank-accounts/bulk', (req: Request, res: Response) => {
  const { items } = req.body;
  if (!Array.isArray(items)) return res.status(400).json({ error: 'Danh sách không hợp lệ.' });
  const s = readStore();
  let createdCount = 0;
  for (const b of items) {
    const id = b.id || genId('bank');
    const existingIdx = s.bankAccounts.findIndex(
      (x) =>
        x.companyId === b.companyId &&
        x.year === Number(b.year || 2026) &&
        x.bankName.toLowerCase() === String(b.bankName || '').trim().toLowerCase() &&
        x.accountNumber === (b.accountNumber || '')
    );
    const rec = {
      id: existingIdx >= 0 ? s.bankAccounts[existingIdx].id : id,
      workspaceId: b.workspaceId || 'main',
      companyId: b.companyId,
      bankName: String(b.bankName || '').trim(),
      bankCode: b.bankCode || '',
      accountNumber: b.accountNumber || '',
      isClosed: !!b.isClosed,
      year: Number(b.year || 2026),
      clientSentMonths: Array.isArray(b.clientSentMonths) ? b.clientSentMonths : [],
      enteredMonths: Array.isArray(b.enteredMonths) ? b.enteredMonths : [],
      monthNotes: b.monthNotes || {},
      monthPerformers: b.monthPerformers || {},
      responsibleStaffName: b.responsibleStaffName || '',
      performerNames: Array.isArray(b.performerNames) ? b.performerNames : [],
      note: b.note || '',
      createdBy: b.createdBy || '',
      createdAt: existingIdx >= 0 ? s.bankAccounts[existingIdx].createdAt : nowIso(),
      updatedAt: nowIso(),
    };
    if (existingIdx >= 0) s.bankAccounts[existingIdx] = rec;
    else s.bankAccounts.push(rec);
    createdCount++;
  }
  writeStore(s);
  res.json({ success: true, createdCount });
});

// LOAN ACCOUNTS (2-row tracking per loan facility)
localApiRouter.get('/loan-accounts', (req: Request, res: Response) => {
  const s = readStore();
  const year = req.query.year ? Number(req.query.year) : null;
  const loans = year ? s.loanAccounts.filter((l) => l.year === year) : s.loanAccounts;
  res.json({ loans });
});

localApiRouter.post('/loan-accounts', (req: Request, res: Response) => {
  const l = req.body;
  const s = readStore();
  const id = l.id || genId('loan');
  const rec = {
    id,
    workspaceId: l.workspaceId || 'main',
    companyId: l.companyId,
    bankName: String(l.bankName || '').trim(),
    bankCode: l.bankCode || '',
    contractNumber: l.contractNumber || '',
    loanPurpose: l.loanPurpose || '',
    year: Number(l.year || 2026),
    docReceivedMonths: Array.isArray(l.docReceivedMonths) ? l.docReceivedMonths : [],
    enteredMonths: Array.isArray(l.enteredMonths) ? l.enteredMonths : [],
    monthNotes: l.monthNotes || {},
    monthPerformers: l.monthPerformers || {},
    responsibleStaffName: l.responsibleStaffName || '',
    performerNames: Array.isArray(l.performerNames) ? l.performerNames : [],
    docStatus: l.docStatus || 'DU_HO_SO',
    isClosed: !!l.isClosed,
    note: l.note || '',
    createdBy: l.createdBy || '',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  s.loanAccounts.push(rec);
  writeStore(s);
  res.json({ success: true, id });
});

localApiRouter.put('/loan-accounts/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  const idx = s.loanAccounts.findIndex((x) => x.id === id);
  if (idx < 0) return res.status(404).json({ error: 'Không tìm thấy khoản vay.' });
  s.loanAccounts[idx] = { ...s.loanAccounts[idx], ...req.body, id, updatedAt: nowIso() };
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.delete('/loan-accounts/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  s.loanAccounts = s.loanAccounts.filter((x) => x.id !== id);
  writeStore(s);
  res.json({ success: true });
});

// ============================================================================
// PORTAL PRESETS (SHARED PROVIDER CATALOG) & PORTAL CREDENTIALS
// ============================================================================
localApiRouter.get('/portal-presets', (_req: Request, res: Response) => {
  const s = readStore();
  res.json({ presets: s.portalPresets });
});

localApiRouter.post('/portal-presets', (req: Request, res: Response) => {
  const body = req.body;
  const items = Array.isArray(body.items) ? body.items : [body];
  const s = readStore();
  const createdIds: string[] = [];
  for (const p of items) {
    if (!p.label && !p.portalName) continue;
    const id = p.id || genId('preset');
    const rec = {
      id,
      label: String(p.label || p.portalName).trim(),
      category: p.category || 'HD_BAN_RA',
      portalName: String(p.portalName || p.label).trim(),
      urlTemplate: p.urlTemplate || '',
      colorHex: p.colorHex || '#0284c7',
      bgTint: p.bgTint || '#f0f9ff',
      note: p.note || '',
      isCustom: true,
    };
    const existingIdx = s.portalPresets.findIndex(
      (x) => x.id === id || x.label.toLowerCase() === rec.label.toLowerCase()
    );
    if (existingIdx >= 0) s.portalPresets[existingIdx] = rec;
    else s.portalPresets.push(rec);
    createdIds.push(id);
  }
  writeStore(s);
  res.json({ success: true, createdIds });
});

localApiRouter.delete('/portal-presets/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  s.portalPresets = s.portalPresets.filter((x) => x.id !== id);
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.get('/portal-credentials', (_req: Request, res: Response) => {
  const s = readStore();
  res.json({ portals: s.portalCredentials });
});

localApiRouter.post('/portal-credentials', (req: Request, res: Response) => {
  const p = req.body;
  const s = readStore();
  const id = p.id || genId('port');
  const rec = {
    id,
    workspaceId: p.workspaceId || 'main',
    companyId: p.companyId,
    category: p.category || 'KHAC',
    portalName: String(p.portalName || '').trim(),
    url: p.url || '',
    username: p.username || '',
    password: p.password || '',
    pinCode: p.pinCode || '',
    softwareVersion: p.softwareVersion || '',
    dataFileName: p.dataFileName || '',
    contactInfo: p.contactInfo || '',
    responsibleStaffName: p.responsibleStaffName || '',
    performerNames: Array.isArray(p.performerNames) ? p.performerNames : [],
    colorHex: p.colorHex || '',
    note: p.note || '',
    createdBy: p.createdBy || '',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  s.portalCredentials.push(rec);
  writeStore(s);
  res.json({ success: true, id });
});

localApiRouter.put('/portal-credentials/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  const idx = s.portalCredentials.findIndex((x) => x.id === id);
  if (idx < 0) return res.status(404).json({ error: 'Không tìm thấy trang truy cập.' });
  s.portalCredentials[idx] = { ...s.portalCredentials[idx], ...req.body, id, updatedAt: nowIso() };
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.delete('/portal-credentials/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  s.portalCredentials = s.portalCredentials.filter((x) => x.id !== id);
  writeStore(s);
  res.json({ success: true });
});

// ============================================================================
// DATA ENTRIES
// ============================================================================
localApiRouter.get('/data-entries', (req: Request, res: Response) => {
  const s = readStore();
  const year = req.query.year ? Number(req.query.year) : null;
  const entries = year ? s.dataEntries.filter((e) => e.year === year) : s.dataEntries;
  res.json({ entries });
});

localApiRouter.post('/data-entries', (req: Request, res: Response) => {
  const d = req.body;
  const s = readStore();
  const existingIdx = s.dataEntries.findIndex(
    (x) => x.companyId === d.companyId && Number(x.year) === Number(d.year)
  );
  const id = existingIdx >= 0 ? s.dataEntries[existingIdx].id : d.id || genId('ent');
  const rec = {
    id,
    workspaceId: d.workspaceId || 'main',
    companyId: d.companyId,
    year: Number(d.year),
    softwareMode: d.softwareMode || '',
    assignedStaffName: d.assignedStaffName || '',
    responsibleStaffName: d.responsibleStaffName ?? (existingIdx >= 0 ? s.dataEntries[existingIdx].responsibleStaffName : d.assignedStaffName || ''),
    performerNames: Array.isArray(d.performerNames)
      ? d.performerNames
      : existingIdx >= 0
      ? s.dataEntries[existingIdx].performerNames || []
      : [],
    lastCompletedMonth: Number(d.lastCompletedMonth || 0),
    months: d.months || {},
    generalNote: d.generalNote || '',
    createdBy: d.createdBy || '',
    createdAt: existingIdx >= 0 ? s.dataEntries[existingIdx].createdAt : nowIso(),
    updatedAt: nowIso(),
  };
  if (existingIdx >= 0) s.dataEntries[existingIdx] = rec;
  else s.dataEntries.push(rec);
  writeStore(s);
  res.json({ success: true, id });
});

localApiRouter.put('/data-entries/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  const idx = s.dataEntries.findIndex((x) => x.id === id);
  if (idx < 0) return res.status(404).json({ error: 'Không tìm thấy dữ liệu nhập liệu.' });
  s.dataEntries[idx] = { ...s.dataEntries[idx], ...req.body, id, updatedAt: nowIso() };
  writeStore(s);
  res.json({ success: true });
});

// ============================================================================
// DAILY TASKS & ATTACHMENTS
// ============================================================================
localApiRouter.get('/daily-tasks', (_req: Request, res: Response) => {
  const s = readStore();
  res.json({ tasks: s.dailyTasks });
});

localApiRouter.post('/daily-tasks', (req: Request, res: Response) => {
  const t = req.body;
  const s = readStore();
  const id = t.id || genId('tsk');
  const rec = {
    id,
    workspaceId: t.workspaceId || 'main',
    requestDate: t.requestDate || nowIso().slice(0, 10),
    dueDate: t.dueDate || '',
    companyId: t.companyId,
    companyName: t.companyName || '',
    title: String(t.title || '').trim(),
    description: t.description || '',
    status: t.status || 'GIAO_VIEC',
    priority: t.priority || 'TRUNG_BINH',
    assignedToStaffId: t.assignedToStaffId || '',
    assignedToUid: t.assignedToUid || '',
    assignedToName: t.assignedToName || '',
    performerNames: Array.isArray(t.performerNames) ? t.performerNames : [],
    assignedByUid: t.assignedByUid || '',
    assignedByName: t.assignedByName || '',
    assigneeNote: t.assigneeNote || '',
    attentionNote: t.attentionNote || '',
    attachmentCount: Number(t.attachmentCount || 0),
    completedAt: t.completedAt || '',
    createdBy: t.createdBy || '',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  s.dailyTasks.unshift(rec);
  writeStore(s);
  dispatchWebhooks('task.created', rec).catch(() => {});
  res.json({ success: true, id });
});

localApiRouter.put('/daily-tasks/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  const idx = s.dailyTasks.findIndex((x) => x.id === id);
  if (idx < 0) return res.status(404).json({ error: 'Không tìm thấy công việc.' });
  s.dailyTasks[idx] = { ...s.dailyTasks[idx], ...req.body, id, updatedAt: nowIso() };
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.delete('/daily-tasks/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  s.dailyTasks = s.dailyTasks.filter((x) => x.id !== id);
  s.taskAttachments = s.taskAttachments.filter((a) => a.taskId !== id);
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.get('/daily-tasks/:taskId/attachments', (req: Request, res: Response) => {
  const { taskId } = req.params;
  const s = readStore();
  res.json({ attachments: s.taskAttachments.filter((a) => a.taskId === taskId) });
});

localApiRouter.post('/daily-tasks/:taskId/attachments', (req: Request, res: Response) => {
  const { taskId } = req.params;
  const a = req.body;
  const s = readStore();
  const id = a.id || genId('att');
  s.taskAttachments.push({
    id,
    taskId,
    fileName: a.fileName,
    mimeType: a.mimeType,
    dataUrl: a.dataUrl,
    uploadedByUid: a.uploadedByUid || '',
    uploadedByName: a.uploadedByName || '',
    createdAt: nowIso(),
  });
  const tIdx = s.dailyTasks.findIndex((t) => t.id === taskId);
  if (tIdx >= 0) {
    s.dailyTasks[tIdx].attachmentCount = s.taskAttachments.filter((x) => x.taskId === taskId).length;
  }
  writeStore(s);
  res.json({ success: true, id });
});

localApiRouter.delete('/task-attachments/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  const target = s.taskAttachments.find((a) => a.id === id);
  s.taskAttachments = s.taskAttachments.filter((a) => a.id !== id);
  if (target) {
    const tIdx = s.dailyTasks.findIndex((t) => t.id === target.taskId);
    if (tIdx >= 0) {
      s.dailyTasks[tIdx].attachmentCount = s.taskAttachments.filter((x) => x.taskId === target.taskId).length;
    }
  }
  writeStore(s);
  res.json({ success: true });
});

// ============================================================================
// AGENCY CONTACTS
// ============================================================================
localApiRouter.get('/agency-contacts', (_req: Request, res: Response) => {
  const s = readStore();
  res.json({ contacts: s.agencyContacts });
});

localApiRouter.post('/agency-contacts', (req: Request, res: Response) => {
  const c = req.body;
  const s = readStore();
  const id = c.id || genId('agc');
  s.agencyContacts.push({
    id,
    workspaceId: c.workspaceId || 'main',
    companyId: c.companyId,
    department: c.department || 'KHAC',
    roleLabel: c.roleLabel || '',
    fullName: String(c.fullName || '').trim(),
    phone: c.phone || '',
    zaloName: c.zaloName || '',
    zaloImageDataUrl: c.zaloImageDataUrl || '',
    note: c.note || '',
    createdBy: c.createdBy || '',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });
  writeStore(s);
  res.json({ success: true, id });
});

localApiRouter.put('/agency-contacts/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  const idx = s.agencyContacts.findIndex((x) => x.id === id);
  if (idx < 0) return res.status(404).json({ error: 'Không tìm thấy cán bộ.' });
  s.agencyContacts[idx] = { ...s.agencyContacts[idx], ...req.body, id, updatedAt: nowIso() };
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.delete('/agency-contacts/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  s.agencyContacts = s.agencyContacts.filter((x) => x.id !== id);
  writeStore(s);
  res.json({ success: true });
});

// ============================================================================
// ACTIVITY LOGS
// ============================================================================
localApiRouter.get('/activity-logs', (req: Request, res: Response) => {
  const s = readStore();
  const limit = Number(req.query.limit || 200);
  res.json({ logs: s.activityLogs.slice(0, limit) });
});

localApiRouter.post('/activity-logs', (req: Request, res: Response) => {
  const l = req.body;
  const s = readStore();
  const id = l.id || genId('log');
  s.activityLogs.unshift({
    id,
    workspaceId: l.workspaceId || 'main',
    actorUid: l.actorUid || '',
    actorName: l.actorName || '',
    module: l.module || 'HE_THONG',
    action: l.action || 'THEM',
    companyId: l.companyId || '',
    companyName: l.companyName || '',
    summary: l.summary || '',
    createdAt: nowIso(),
  });
  if (s.activityLogs.length > 1000) {
    s.activityLogs = s.activityLogs.slice(0, 1000);
  }
  writeStore(s);
  res.json({ success: true, id });
});

// ============================================================================
// BATCH SYNC & SMART EXCEL IMPORT (MERGE vs REPLACE)
// ============================================================================
localApiRouter.post('/sync/batch', (req: Request, res: Response) => {
  const payload = req.body || {};
  const mode: 'MERGE' | 'REPLACE' = payload.importMode === 'REPLACE' ? 'REPLACE' : 'MERGE';
  const replaceScopeEntityType: string | undefined = payload.replaceEntityType;
  const s = readStore();

  const stats = {
    companiesSynced: 0,
    companiesUpdated: 0,
    companiesCreated: 0,
    taxTypesSynced: 0,
    taxFilingsSynced: 0,
    bankAccountsSynced: 0,
    loanAccountsSynced: 0,
    portalCredentialsSynced: 0,
    dataEntriesSynced: 0,
    dailyTasksSynced: 0,
    agencyContactsSynced: 0,
    errors: [] as string[],
  };

  if (mode === 'REPLACE') {
    if (replaceScopeEntityType) {
      const removedIds = new Set(
        s.companies.filter((c) => c.entityType === replaceScopeEntityType).map((c) => c.id)
      );
      s.companies = s.companies.filter((c) => c.entityType !== replaceScopeEntityType);
      s.taxFilings = s.taxFilings.filter((x) => !removedIds.has(x.companyId));
      s.bankAccounts = s.bankAccounts.filter((x) => !removedIds.has(x.companyId));
      s.loanAccounts = s.loanAccounts.filter((x) => !removedIds.has(x.companyId));
      s.portalCredentials = s.portalCredentials.filter((x) => !removedIds.has(x.companyId));
      s.dataEntries = s.dataEntries.filter((x) => !removedIds.has(x.companyId));
      s.dailyTasks = s.dailyTasks.filter((x) => !removedIds.has(x.companyId));
      s.agencyContacts = s.agencyContacts.filter((x) => !removedIds.has(x.companyId));
    } else if (Array.isArray(payload.companies) && payload.companies.length > 0) {
      s.companies = [];
      s.taxFilings = [];
      s.bankAccounts = [];
      s.loanAccounts = [];
      s.portalCredentials = [];
      s.dataEntries = [];
      s.dailyTasks = [];
      s.agencyContacts = [];
    }
  }

  // Remap incoming companyIds if matched by internalCode/taxCode in MERGE mode
  const companyIdRemap = new Map<string, string>();

  if (Array.isArray(payload.companies)) {
    for (const c of payload.companies) {
      const cleanCode = String(c.internalCode || '').trim().toUpperCase();
      const cleanTax = String(c.taxCode || '').trim();
      const cleanTaxNoZero = cleanTax.replace(/\D/g, '').replace(/^0+/, '');
      const idx = s.companies.findIndex(
        (x) =>
          (c.id && x.id === c.id) ||
          (cleanCode && x.internalCode === cleanCode) ||
          (cleanTax && x.taxCode === cleanTax) ||
          (cleanTaxNoZero &&
            String(x.taxCode || '').replace(/\D/g, '').replace(/^0+/, '') === cleanTaxNoZero)
      );
      if (idx >= 0) {
        const prev = s.companies[idx];
        if (c.id && c.id !== prev.id) companyIdRemap.set(c.id, prev.id);
        // MERGE: Only update fields that are non-empty and different
        const merged = { ...prev };
        const mergeKeys = [
          'name',
          'taxCode',
          'entityType',
          'businessType',
          'filingFrequency',
          'assignedStaffId',
          'assignedStaffName',
          'status',
          'pauseFrom',
          'pauseTo',
          'loanNote',
          'debtNote',
          'bankReviewNote',
          'notes',
        ];
        let changed = false;
        for (const k of mergeKeys) {
          const val = c[k];
          if (val !== undefined && val !== null && String(val).trim() !== '' && val !== prev[k]) {
            merged[k] = val;
            changed = true;
          }
        }
        if (typeof c.hasLoan === 'boolean' && c.hasLoan && !prev.hasLoan) {
          merged.hasLoan = true;
          merged.loanDocStatus = c.loanDocStatus || prev.loanDocStatus;
          changed = true;
        }
        if (typeof c.debtReconciliationSent === 'boolean' && c.debtReconciliationSent && !prev.debtReconciliationSent) {
          merged.debtReconciliationSent = true;
          changed = true;
        }
        if (changed) {
          merged.updatedAt = nowIso();
          s.companies[idx] = merged;
          stats.companiesUpdated++;
        }
        stats.companiesSynced++;
      } else {
        const id = c.id || genId('comp');
        s.companies.push({
          ...c,
          id,
          internalCode: cleanCode,
          workspaceId: c.workspaceId || 'main',
          performerNames: Array.isArray(c.performerNames) ? c.performerNames : [],
          taxTypeConfigs: c.taxTypeConfigs || {},
          createdAt: nowIso(),
          updatedAt: nowIso(),
        });
        stats.companiesCreated++;
        stats.companiesSynced++;
      }
    }
  }

  const resolveCid = (cid: string) => companyIdRemap.get(cid) || cid;

  if (Array.isArray(payload.taxTypes)) {
    for (const t of payload.taxTypes) {
      const idx = s.taxTypes.findIndex((x) => x.id === t.id || x.code === t.code);
      if (idx >= 0) {
        const mergedIds = Array.from(
          new Set([...(s.taxTypes[idx].companyIds || []), ...(t.companyIds || []).map(resolveCid)])
        );
        s.taxTypes[idx] = { ...s.taxTypes[idx], ...t, id: s.taxTypes[idx].id, companyIds: mergedIds, updatedAt: nowIso() };
      } else {
        s.taxTypes.push({
          ...t,
          id: t.id || genId('tax'),
          companyIds: (t.companyIds || []).map(resolveCid),
          createdAt: nowIso(),
          updatedAt: nowIso(),
        });
      }
      stats.taxTypesSynced++;
    }
  }

  if (Array.isArray(payload.taxFilings)) {
    for (const f of payload.taxFilings) {
      const cid = resolveCid(f.companyId);
      const idx = s.taxFilings.findIndex(
        (x) => x.companyId === cid && x.taxTypeId === f.taxTypeId && Number(x.year) === Number(f.year) && x.periodKey === f.periodKey
      );
      if (idx >= 0) {
        const prev = s.taxFilings[idx];
        s.taxFilings[idx] = {
          ...prev,
          hasBangKe: prev.hasBangKe || !!f.hasBangKe,
          hasToKhai: prev.hasToKhai || !!f.hasToKhai,
          submittedPending: prev.submittedPending || !!f.submittedPending,
          accepted: prev.accepted || !!f.accepted,
          note: f.note || prev.note || '',
          updatedAt: nowIso(),
        };
      } else {
        s.taxFilings.push({ ...f, id: f.id || genId('fil'), companyId: cid, createdAt: nowIso(), updatedAt: nowIso() });
      }
      stats.taxFilingsSynced++;
    }
  }

  if (Array.isArray(payload.bankAccounts)) {
    for (const b of payload.bankAccounts) {
      const cid = resolveCid(b.companyId);
      const idx = s.bankAccounts.findIndex(
        (x) =>
          x.companyId === cid &&
          Number(x.year) === Number(b.year) &&
          x.bankName.toLowerCase() === String(b.bankName || '').trim().toLowerCase() &&
          (x.accountNumber || '') === (b.accountNumber || '')
      );
      if (idx >= 0) {
        const prev = s.bankAccounts[idx];
        s.bankAccounts[idx] = {
          ...prev,
          clientSentMonths: Array.from(new Set([...(prev.clientSentMonths || []), ...(b.clientSentMonths || [])])),
          enteredMonths: Array.from(new Set([...(prev.enteredMonths || []), ...(b.enteredMonths || [])])),
          note: b.note || prev.note || '',
          updatedAt: nowIso(),
        };
      } else {
        s.bankAccounts.push({
          ...b,
          id: b.id || genId('bank'),
          companyId: cid,
          monthNotes: b.monthNotes || {},
          monthPerformers: b.monthPerformers || {},
          createdAt: nowIso(),
          updatedAt: nowIso(),
        });
      }
      stats.bankAccountsSynced++;
    }
  }

  if (Array.isArray(payload.loanAccounts)) {
    for (const l of payload.loanAccounts) {
      const cid = resolveCid(l.companyId);
      s.loanAccounts.push({
        ...l,
        id: l.id || genId('loan'),
        companyId: cid,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });
      stats.loanAccountsSynced++;
    }
  }

  if (Array.isArray(payload.portalCredentials)) {
    for (const p of payload.portalCredentials) {
      const cid = resolveCid(p.companyId);
      const idx = s.portalCredentials.findIndex(
        (x) =>
          x.companyId === cid &&
          x.category === p.category &&
          x.portalName.toLowerCase() === String(p.portalName || '').trim().toLowerCase()
      );
      if (idx >= 0) {
        const prev = s.portalCredentials[idx];
        s.portalCredentials[idx] = {
          ...prev,
          url: p.url || prev.url,
          username: p.username || prev.username,
          password: p.password || prev.password,
          pinCode: p.pinCode || prev.pinCode,
          softwareVersion: p.softwareVersion || prev.softwareVersion,
          dataFileName: p.dataFileName || prev.dataFileName,
          contactInfo: p.contactInfo || prev.contactInfo,
          note: p.note || prev.note,
          updatedAt: nowIso(),
        };
      } else {
        s.portalCredentials.push({ ...p, id: p.id || genId('port'), companyId: cid, createdAt: nowIso(), updatedAt: nowIso() });
      }
      stats.portalCredentialsSynced++;
    }
  }

  if (Array.isArray(payload.dataEntries)) {
    for (const d of payload.dataEntries) {
      const cid = resolveCid(d.companyId);
      const idx = s.dataEntries.findIndex((x) => x.companyId === cid && Number(x.year) === Number(d.year));
      if (idx >= 0) {
        const prev = s.dataEntries[idx];
        const mergedMonths = { ...(prev.months || {}) };
        Object.entries(d.months || {}).forEach(([mKey, mVal]: [string, any]) => {
          if (!mergedMonths[mKey] || !mergedMonths[mKey].done) {
            mergedMonths[mKey] = mVal;
          }
        });
        s.dataEntries[idx] = {
          ...prev,
          softwareMode: d.softwareMode || prev.softwareMode,
          assignedStaffName: d.assignedStaffName || prev.assignedStaffName,
          lastCompletedMonth: Math.max(prev.lastCompletedMonth || 0, d.lastCompletedMonth || 0),
          months: mergedMonths,
          generalNote: d.generalNote || prev.generalNote,
          updatedAt: nowIso(),
        };
      } else {
        s.dataEntries.push({ ...d, id: d.id || genId('ent'), companyId: cid, createdAt: nowIso(), updatedAt: nowIso() });
      }
      stats.dataEntriesSynced++;
    }
  }

  if (Array.isArray(payload.dailyTasks)) {
    for (const t of payload.dailyTasks) {
      const cid = resolveCid(t.companyId);
      const exists = s.dailyTasks.some((x) => x.companyId === cid && x.title === t.title);
      if (!exists || mode === 'REPLACE') {
        s.dailyTasks.unshift({ ...t, id: t.id || genId('tsk'), companyId: cid, createdAt: nowIso(), updatedAt: nowIso() });
        stats.dailyTasksSynced++;
      }
    }
  }

  if (Array.isArray(payload.agencyContacts)) {
    for (const a of payload.agencyContacts) {
      const cid = resolveCid(a.companyId);
      const exists = s.agencyContacts.some(
        (x) => x.companyId === cid && x.department === a.department && x.fullName.toLowerCase() === String(a.fullName || '').toLowerCase()
      );
      if (!exists || mode === 'REPLACE') {
        s.agencyContacts.push({ ...a, id: a.id || genId('agc'), companyId: cid, createdAt: nowIso(), updatedAt: nowIso() });
        stats.agencyContactsSynced++;
      }
    }
  }

  writeStore(s);
  res.json({
    success: true,
    stats,
    message:
      mode === 'REPLACE'
        ? 'Đã xóa dữ liệu cũ và nhập mới hoàn toàn từ Excel thành công!'
        : `Đã cập nhật thông minh (${stats.companiesCreated} thêm mới, ${stats.companiesUpdated} cập nhật khác biệt).`,
  });
});

// ============================================================================
// INTEGRATION GATEWAY & EXTERNAL SOFTWARE API (/api/v1/integration/*)
// ============================================================================
function requireIntegrationKey(req: Request, res: Response, next: NextFunction) {
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const apiKey = String(req.headers['x-api-key'] || bearer || req.query.apiKey || '').trim();
  const s = readStore();
  if (!apiKey) {
    return res.status(401).json({ error: 'Thiếu API Key (header x-api-key hoặc Authorization: Bearer).' });
  }
  const matched = s.integrationKeys.find((k) => k.apiKey === apiKey && k.active);
  if (!matched) {
    return res.status(403).json({ error: 'API Key không hợp lệ hoặc đã bị thu hồi.' });
  }
  matched.lastUsedAt = nowIso();
  writeStore(s);
  (req as any).integrationKey = matched;
  next();
}

localApiRouter.get('/integration/config', (_req: Request, res: Response) => {
  const s = readStore();
  res.json({
    keys: s.integrationKeys,
    webhooks: s.integrationWebhooks,
    webhookLogs: s.webhookLogs.slice(0, 50),
  });
});

localApiRouter.post('/integration/keys', (req: Request, res: Response) => {
  const { name, scopes } = req.body;
  const s = readStore();
  const rawKey = 'accw_live_' + crypto.randomBytes(16).toString('hex');
  const rec = {
    id: genId('ikey'),
    name: String(name || 'Kết nối phần mềm nội bộ').trim(),
    keyPrefix: 'accw_live_',
    apiKey: rawKey,
    scopes: Array.isArray(scopes) && scopes.length > 0 ? scopes : ['companies:read', 'tax:read', 'banks:read'],
    active: true,
    createdAt: nowIso(),
  };
  s.integrationKeys.unshift(rec);
  writeStore(s);
  res.json({ success: true, key: rec });
});

localApiRouter.delete('/integration/keys/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  s.integrationKeys = s.integrationKeys.filter((k) => k.id !== id);
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.post('/integration/webhooks', (req: Request, res: Response) => {
  const { name, targetUrl, secret, events } = req.body;
  if (!targetUrl) return res.status(400).json({ error: 'Thiếu đường dẫn URL nhận Webhook.' });
  const s = readStore();
  const rec = {
    id: genId('wh'),
    name: String(name || 'Webhook nội bộ').trim(),
    targetUrl: String(targetUrl).trim(),
    secret: secret || crypto.randomBytes(12).toString('hex'),
    events: Array.isArray(events) && events.length > 0 ? events : ['*'],
    active: true,
    lastStatus: 'READY',
    lastTriggeredAt: '',
  };
  s.integrationWebhooks.push(rec);
  writeStore(s);
  res.json({ success: true, webhook: rec });
});

localApiRouter.delete('/integration/webhooks/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  s.integrationWebhooks = s.integrationWebhooks.filter((w) => w.id !== id);
  writeStore(s);
  res.json({ success: true });
});

localApiRouter.post('/integration/webhooks/:id/test', async (req: Request, res: Response) => {
  const { id } = req.params;
  const s = readStore();
  const hook = s.integrationWebhooks.find((w) => w.id === id);
  if (!hook) return res.status(404).json({ error: 'Không tìm thấy Webhook.' });
  await dispatchWebhooks('integration.test', { message: 'Kiểm tra kết nối từ AccWork Gateway', webhookId: id });
  res.json({ success: true, status: hook.lastStatus || 'SENT' });
});

// Public v1 Open API Endpoints for External Internal Software
localApiRouter.get('/v1/integration/ping', requireIntegrationKey, (req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'AccWork Integration Gateway',
    version: '1.0.0',
    keyName: (req as any).integrationKey?.name,
    timestamp: nowIso(),
  });
});

localApiRouter.get('/v1/integration/export', requireIntegrationKey, (_req: Request, res: Response) => {
  const s = readStore();
  res.json({
    exportedAt: nowIso(),
    companies: s.companies,
    taxTypes: s.taxTypes,
    taxFilings: s.taxFilings,
    taxDeadlines: s.taxDeadlines,
    bankAccounts: s.bankAccounts,
    loanAccounts: s.loanAccounts,
    vietnamBanks: s.vietnamBanks,
    portalCredentials: s.portalCredentials,
    dataEntries: s.dataEntries,
    agencyContacts: s.agencyContacts,
  });
});

localApiRouter.get('/v1/integration/companies', requireIntegrationKey, (_req: Request, res: Response) => {
  const s = readStore();
  res.json({ total: s.companies.length, companies: s.companies });
});

localApiRouter.get('/v1/integration/tax-filings', requireIntegrationKey, (req: Request, res: Response) => {
  const s = readStore();
  const year = req.query.year ? Number(req.query.year) : null;
  const filings = year ? s.taxFilings.filter((f) => f.year === year) : s.taxFilings;
  res.json({ total: filings.length, filings });
});

localApiRouter.get('/v1/integration/bank-accounts', requireIntegrationKey, (_req: Request, res: Response) => {
  const s = readStore();
  res.json({ total: s.bankAccounts.length, bankAccounts: s.bankAccounts, loanAccounts: s.loanAccounts });
});

localApiRouter.get('/v1/integration/contacts', requireIntegrationKey, (_req: Request, res: Response) => {
  const s = readStore();
  res.json({ total: s.agencyContacts.length, contacts: s.agencyContacts });
});

localApiRouter.post('/v1/integration/import', requireIntegrationKey, (req: Request, res: Response) => {
  const payload = req.body || {};
  const s = readStore();
  let updated = 0;
  let created = 0;
  if (Array.isArray(payload.companies)) {
    for (const c of payload.companies) {
      const cleanCode = String(c.internalCode || '').trim().toUpperCase();
      const idx = s.companies.findIndex((x) => (cleanCode && x.internalCode === cleanCode) || (c.taxCode && x.taxCode === c.taxCode));
      if (idx >= 0) {
        s.companies[idx] = { ...s.companies[idx], ...c, id: s.companies[idx].id, updatedAt: nowIso() };
        updated++;
      } else {
        s.companies.push({ ...c, id: c.id || genId('comp'), internalCode: cleanCode, createdAt: nowIso(), updatedAt: nowIso() });
        created++;
      }
    }
  }
  writeStore(s);
  res.json({ success: true, created, updated });
});
