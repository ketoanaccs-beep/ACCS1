import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, toClientTimestamp } from '../services/api';
import { useAuth } from './AuthContext';
import {
  ActivityAction,
  ActivityLog,
  ActivityModule,
  AgencyContact,
  AgencyContactDepartment,
  AppAccount,
  BankAccount,
  clampStr,
  Company,
  CompanyTaxTypeConfig,
  CreateAccountInput,
  DailyTask,
  DataEntry,
  DataEntryMonthCell,
  FIELD_LIMITS,
  LoanAccount,
  LoanDocStatus,
  MONTHS_LIST,
  PortalCredential,
  PortalPreset,
  StaffInvite,
  StaffMember,
  TaskAttachment,
  TaskStatus,
  TaxDeadlineConfig,
  TaxFiling,
  TaxType,
  UserProfile,
  UserRole,
  VietnamBank,
  WORKSPACE_ID,
} from '../types/models';

export interface CreateCompanyInput {
  orderIndex: number;
  internalCode: string;
  name: string;
  taxCode: string;
  entityType: Company['entityType'];
  businessType: string;
  filingFrequency: Company['filingFrequency'];
  assignedStaffId: string;
  assignedStaffName: string;
  performerNames?: string[];
  status: Company['status'];
  pauseFrom?: string;
  pauseTo?: string;
  contractEndedAt?: string;
  contractEndReason?: string;
  contractRenewedAt?: string;
  taxTypeConfigs?: Record<string, CompanyTaxTypeConfig>;
  hasLoan: boolean;
  loanDocStatus: Company['loanDocStatus'];
  loanNote: string;
  debtReconciliationSent: boolean;
  debtNote: string;
  bankReviewNote: string;
  notes: string;
}

export interface CreateTaxTypeInput {
  code: string;
  name: string;
  defaultPeriodType: TaxType['defaultPeriodType'];
  applyToAll: boolean;
  companyIds: string[];
  active: boolean;
}

export interface UpsertTaxFilingInput {
  companyId: string;
  taxTypeId: string;
  year: number;
  periodType: TaxFiling['periodType'];
  periodKey: string;
  hasBangKe: boolean;
  hasToKhai: boolean;
  submittedPending: boolean;
  accepted: boolean;
  note: string;
  responsibleStaffName?: string;
  performerNames?: string[];
}

export interface CreateBankAccountInput {
  companyId: string;
  bankName: string;
  bankCode?: string;
  accountNumber: string;
  isClosed: boolean;
  year: number;
  clientSentMonths: string[];
  enteredMonths: string[];
  monthNotes: Record<string, string>;
  monthPerformers?: Record<string, string[]>;
  responsibleStaffName?: string;
  performerNames?: string[];
  note: string;
}

export interface CreateLoanAccountInput {
  companyId: string;
  bankName: string;
  bankCode?: string;
  contractNumber: string;
  loanPurpose: string;
  year: number;
  docReceivedMonths: string[];
  enteredMonths: string[];
  monthNotes: Record<string, string>;
  monthPerformers?: Record<string, string[]>;
  responsibleStaffName?: string;
  performerNames?: string[];
  docStatus: LoanDocStatus;
  isClosed: boolean;
  note: string;
}

export interface BulkBankItemInput {
  companyId: string;
  bankName: string;
  accountNumber: string;
  isClosed?: boolean;
  year?: number;
  clientSentMonths?: string[];
  enteredMonths?: string[];
  note?: string;
  companyUpdate?: {
    hasLoan?: boolean;
    loanDocStatus?: LoanDocStatus;
    loanNote?: string;
    debtReconciliationSent?: boolean;
    debtNote?: string;
    bankReviewNote?: string;
  };
}

export interface CreatePortalInput {
  companyId: string;
  category: PortalCredential['category'];
  portalName: string;
  url: string;
  username: string;
  password: string;
  pinCode: string;
  softwareVersion: string;
  dataFileName: string;
  contactInfo: string;
  responsibleStaffName?: string;
  performerNames?: string[];
  colorHex?: string;
  note: string;
}

export interface UpsertDataEntryInput {
  companyId: string;
  year: number;
  softwareMode: string;
  assignedStaffName: string;
  responsibleStaffName?: string;
  performerNames?: string[];
  lastCompletedMonth: number;
  months: Record<string, DataEntryMonthCell>;
  generalNote: string;
}

export interface CreateTaskInput {
  requestDate: string;
  dueDate: string;
  companyId: string;
  companyName: string;
  title: string;
  description: string;
  priority: DailyTask['priority'];
  assignedToStaffId: string;
  assignedToUid: string;
  assignedToName: string;
  performerNames?: string[];
  attentionNote: string;
  attachments?: { fileName: string; mimeType: string; dataUrl: string }[];
}

export interface CreateStaffInput {
  displayName: string;
  shortName: string;
  title: string;
  department: string;
  role: UserRole;
  email?: string;
}

export interface CreateAgencyContactInput {
  companyId: string;
  department: AgencyContactDepartment;
  roleLabel: string;
  fullName: string;
  phone: string;
  zaloName: string;
  zaloImageDataUrl: string;
  note: string;
}

export interface BulkUnifiedRowInput {
  company: CreateCompanyInput;
  extraTaxCodes: string[];
  completedTaxPeriods: string[];
  banks: {
    bankName: string;
    accountNumber: string;
    clientSentMonths: string[];
    enteredMonths: string[];
    note: string;
  }[];
  portals: Omit<CreatePortalInput, 'companyId'>[];
  dataEntry?: {
    year: number;
    softwareMode: string;
    assignedStaffName: string;
    lastCompletedMonth: number;
    generalNote: string;
  };
  tasks: {
    title: string;
    assignedToStaffId: string;
    assignedToUid: string;
    assignedToName: string;
  }[];
  contacts: Omit<CreateAgencyContactInput, 'companyId'>[];
}

export interface BulkImportSummary {
  companies: number;
  taxFilings: number;
  banks: number;
  portals: number;
  dataEntries: number;
  tasks: number;
  contacts: number;
}

interface WorkspaceContextValue {
  loading: boolean;
  seeding: boolean;
  companies: Company[];
  staff: StaffMember[];
  staffInvites: StaffInvite[];
  allUsers: UserProfile[];
  accounts: AppAccount[];
  taxTypes: TaxType[];
  taxFilings: TaxFiling[];
  taxDeadlines: TaxDeadlineConfig[];
  vietnamBanks: VietnamBank[];
  bankAccounts: BankAccount[];
  loanAccounts: LoanAccount[];
  portalPresets: PortalPreset[];
  portalCredentials: PortalCredential[];
  dataEntries: DataEntry[];
  dailyTasks: DailyTask[];
  agencyContacts: AgencyContact[];
  activityLogs: ActivityLog[];
  toastMessage: string | null;
  showToast: (msg: string) => void;
  recordLog: (
    module: ActivityModule,
    action: ActivityAction,
    summary: string,
    companyId?: string,
    companyName?: string
  ) => Promise<void>;
  createCompany: (input: CreateCompanyInput) => Promise<string>;
  bulkCreateCompanies: (inputs: CreateCompanyInput[]) => Promise<number>;
  bulkImportUnified: (
    rows: BulkUnifiedRowInput[],
    importYear?: number,
    options?: { importMode?: 'MERGE' | 'REPLACE'; replaceEntityType?: string }
  ) => Promise<BulkImportSummary>;
  updateCompany: (id: string, patch: Partial<CreateCompanyInput>) => Promise<void>;
  deleteCompany: (id: string) => Promise<void>;
  createAgencyContact: (input: CreateAgencyContactInput, companyName?: string) => Promise<void>;
  updateAgencyContact: (id: string, patch: Partial<CreateAgencyContactInput>, companyName?: string) => Promise<void>;
  deleteAgencyContact: (id: string, companyName?: string) => Promise<void>;
  createTaxType: (input: CreateTaxTypeInput) => Promise<void>;
  updateTaxType: (id: string, patch: Partial<CreateTaxTypeInput>) => Promise<void>;
  deleteTaxType: (id: string) => Promise<void>;
  upsertTaxFiling: (input: UpsertTaxFilingInput, companyName?: string) => Promise<void>;
  saveTaxDeadlines: (deadlines: TaxDeadlineConfig[]) => Promise<void>;
  saveVietnamBank: (bank: Partial<VietnamBank>) => Promise<VietnamBank>;
  deleteVietnamBank: (id: string) => Promise<void>;
  createBankAccount: (input: CreateBankAccountInput, companyName?: string) => Promise<void>;
  bulkCreateBankAccounts: (
    items: BulkBankItemInput[],
    targetYear?: number
  ) => Promise<{ accountsCreated: number; companiesUpdated: number }>;
  updateBankAccount: (id: string, patch: Partial<CreateBankAccountInput>, companyName?: string) => Promise<void>;
  deleteBankAccount: (id: string, companyName?: string) => Promise<void>;
  createLoanAccount: (input: CreateLoanAccountInput, companyName?: string) => Promise<void>;
  updateLoanAccount: (id: string, patch: Partial<CreateLoanAccountInput>, companyName?: string) => Promise<void>;
  deleteLoanAccount: (id: string, companyName?: string) => Promise<void>;
  savePortalPresets: (items: Partial<PortalPreset>[]) => Promise<void>;
  deletePortalPreset: (id: string) => Promise<void>;
  createPortalCredential: (input: CreatePortalInput, companyName?: string) => Promise<void>;
  updatePortalCredential: (id: string, patch: Partial<CreatePortalInput>, companyName?: string) => Promise<void>;
  deletePortalCredential: (id: string, companyName?: string) => Promise<void>;
  upsertDataEntry: (input: UpsertDataEntryInput, companyName?: string) => Promise<void>;
  createDailyTask: (input: CreateTaskInput) => Promise<string>;
  updateDailyTask: (
    task: DailyTask,
    patch: Partial<{
      requestDate: string;
      dueDate: string;
      companyId: string;
      companyName: string;
      title: string;
      description: string;
      status: TaskStatus;
      priority: DailyTask['priority'];
      assignedToStaffId: string;
      assignedToUid: string;
      assignedToName: string;
      performerNames: string[];
      assigneeNote: string;
      attentionNote: string;
      completedAt: string;
    }>
  ) => Promise<void>;
  deleteDailyTask: (task: DailyTask) => Promise<void>;
  fetchTaskAttachments: (taskId: string) => Promise<TaskAttachment[]>;
  addTaskAttachment: (
    task: DailyTask,
    file: { fileName: string; mimeType: string; dataUrl: string }
  ) => Promise<void>;
  deleteTaskAttachment: (task: DailyTask, attachmentId: string) => Promise<void>;
  createAccount: (input: CreateAccountInput) => Promise<void>;
  updateAccount: (
    id: string,
    patch: Partial<{
      displayName: string;
      shortName: string;
      title: string;
      department: string;
      role: UserRole;
      active: boolean;
    }>
  ) => Promise<void>;
  resetUserPassword: (accountId: string, newPasswordPlain: string) => Promise<void>;
  toggleAccountActive: (accountId: string) => Promise<void>;
  deleteAccount: (accountId: string) => Promise<void>;
  createStaffMember: (input: CreateStaffInput) => Promise<void>;
  updateStaffMember: (id: string, patch: Partial<CreateStaffInput & { active: boolean }>) => Promise<void>;
  deleteStaffMember: (id: string) => Promise<void>;
  updateUserAccountRole: (uid: string, role: UserRole, staffId?: string) => Promise<void>;
  seedSampleWorkspace: () => Promise<void>;
  refreshAllData: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentAccount, isAdmin, canAdd } = useAuth();

  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [accounts, setAccounts] = useState<AppAccount[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [taxTypes, setTaxTypes] = useState<TaxType[]>([]);
  const [taxFilings, setTaxFilings] = useState<TaxFiling[]>([]);
  const [taxDeadlines, setTaxDeadlines] = useState<TaxDeadlineConfig[]>([]);
  const [vietnamBanks, setVietnamBanks] = useState<VietnamBank[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [loanAccounts, setLoanAccounts] = useState<LoanAccount[]>([]);
  const [portalPresets, setPortalPresets] = useState<PortalPreset[]>([]);
  const [portalCredentials, setPortalCredentials] = useState<PortalCredential[]>([]);
  const [dataEntries, setDataEntries] = useState<DataEntry[]>([]);
  const [dailyTasks, setDailyTasks] = useState<DailyTask[]>([]);
  const [agencyContacts, setAgencyContacts] = useState<AgencyContact[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4200);
  }, []);

  const refreshAllData = useCallback(async () => {
    if (!currentAccount) {
      setLoading(false);
      return;
    }

    try {
      const [
        comps,
        accs,
        tts,
        tfs,
        deadlines,
        vnBanks,
        banks,
        loans,
        presets,
        ports,
        entries,
        tasks,
        contacts,
        logs,
      ] = await Promise.all([
        api.getCompanies().catch(() => []),
        api.getAccounts().catch(() => []),
        api.getTaxTypes().catch(() => []),
        api.getTaxFilings().catch(() => []),
        api.getTaxDeadlines().catch(() => []),
        api.getVietnamBanks().catch(() => []),
        api.getBankAccounts().catch(() => []),
        api.getLoanAccounts().catch(() => []),
        api.getPortalPresets().catch(() => []),
        api.getPortals().catch(() => []),
        api.getDataEntries().catch(() => []),
        api.getDailyTasks().catch(() => []),
        api.getAgencyContacts().catch(() => []),
        api.getActivityLogs(200).catch(() => []),
      ]);

      setCompanies(comps.sort((a, b) => a.orderIndex - b.orderIndex));
      setAccounts(accs);

      // Derive staff members from accounts for assigned dropdowns
      const derivedStaff: StaffMember[] = accs.map((acc) => ({
        id: acc.id,
        displayName: acc.displayName,
        shortName: acc.shortName || acc.displayName.split(' ').slice(-1)[0],
        title: acc.title || '',
        department: acc.department || 'Kế toán',
        role: acc.role,
        linkedUid: acc.id,
        active: acc.active,
        workspaceId: WORKSPACE_ID,
        createdBy: acc.createdBy,
        createdAt: acc.createdAt,
        updatedAt: acc.updatedAt,
      }));
      setStaff(derivedStaff);

      setTaxTypes(tts.sort((a, b) => a.code.localeCompare(b.code)));
      setTaxFilings(tfs);
      setTaxDeadlines(deadlines);
      setVietnamBanks(vnBanks);
      setBankAccounts(banks.sort((a, b) => a.bankName.localeCompare(b.bankName, 'vi')));
      setLoanAccounts(loans);
      setPortalPresets(presets);
      setPortalCredentials(ports);
      setDataEntries(entries);
      setDailyTasks(tasks.sort((a, b) => (b.requestDate || '').localeCompare(a.requestDate || '')));
      setAgencyContacts(contacts.sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi')));
      setActivityLogs(logs);
    } catch (err: any) {
      console.warn('[WorkspaceContext] Error refreshing data:', err.message);
    } finally {
      setLoading(false);
    }
  }, [currentAccount]);

  useEffect(() => {
    refreshAllData();

    // Polling interval every 15 seconds for live multi-user synchronization
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshAllData();
      }
    }, 15000);

    return () => clearInterval(timer);
  }, [refreshAllData]);

  const currentUserUid = currentAccount?.id || 'system';
  const currentUserName = currentAccount?.displayName || currentAccount?.username || 'Người dùng';

  const recordLog = useCallback(
    async (
      module: ActivityModule,
      action: ActivityAction,
      summary: string,
      companyId = '',
      companyName = ''
    ) => {
      if (!currentAccount || !canAdd) return;
      try {
        await api.createActivityLog({
          workspaceId: WORKSPACE_ID,
          actorUid: currentUserUid,
          actorName: currentUserName,
          module,
          action,
          companyId,
          companyName,
          summary: clampStr(summary, FIELD_LIMITS.summary),
        });
      } catch (err) {
        console.warn('[WorkspaceContext] Log write warning:', err);
      }
    },
    [canAdd, currentAccount, currentUserUid, currentUserName]
  );

  // =========================================================================
  // COMPANIES
  // =========================================================================
  const createCompany = async (input: CreateCompanyInput): Promise<string> => {
    if (!currentAccount) throw new Error('Chưa đăng nhập');
    const orderNum = Number(input.orderIndex) || companies.length + 1;
    const fallbackCode = `${input.entityType === 'HO_KINH_DOANH' ? 'HKD' : 'DN'}${String(orderNum).padStart(3, '0')}`;
    const internalCode = clampStr(input.internalCode, FIELD_LIMITS.internalCode) || fallbackCode;

    const res = await api.createCompany({
      orderIndex: orderNum,
      internalCode,
      name: clampStr(input.name, FIELD_LIMITS.companyName),
      taxCode: clampStr(input.taxCode, FIELD_LIMITS.taxCode),
      entityType: input.entityType,
      businessType: clampStr(input.businessType, FIELD_LIMITS.businessType),
      filingFrequency: input.filingFrequency,
      assignedStaffId: clampStr(input.assignedStaffId, FIELD_LIMITS.id),
      assignedStaffName: clampStr(input.assignedStaffName, FIELD_LIMITS.displayName),
      performerNames: input.performerNames || [],
      status: input.status,
      pauseFrom: input.pauseFrom || '',
      pauseTo: input.pauseTo || '',
      contractEndedAt: input.contractEndedAt || '',
      contractEndReason: input.contractEndReason || '',
      contractRenewedAt: input.contractRenewedAt || '',
      taxTypeConfigs: input.taxTypeConfigs || {},
      hasLoan: Boolean(input.hasLoan),
      loanDocStatus: input.hasLoan ? input.loanDocStatus : 'KHONG_VAY',
      loanNote: clampStr(input.loanNote, FIELD_LIMITS.shortNote),
      debtReconciliationSent: Boolean(input.debtReconciliationSent),
      debtNote: clampStr(input.debtNote, FIELD_LIMITS.shortNote),
      bankReviewNote: clampStr(input.bankReviewNote, FIELD_LIMITS.shortNote),
      notes: clampStr(input.notes, FIELD_LIMITS.longNote),
      workspaceId: WORKSPACE_ID,
      createdBy: currentUserUid,
    });

    await recordLog('CONG_TY', 'THEM', `Thêm đơn vị ${input.internalCode} — ${input.name}`, res.id, input.name);
    showToast(`Đã thêm ${input.name}`);
    await refreshAllData();
    return res.id;
  };

  const bulkCreateCompanies = async (inputs: CreateCompanyInput[]): Promise<number> => {
    if (!currentAccount) throw new Error('Chưa đăng nhập');
    if (inputs.length === 0) return 0;

    const res = await api.syncBatch({ companies: inputs });
    const count = res.stats?.companiesSynced || inputs.length;
    await recordLog('CONG_TY', 'THEM', `Nhập hàng loạt ${count} công ty / hộ kinh doanh`);
    showToast(`Đã nhập thành công ${count} đơn vị`);
    await refreshAllData();
    return count;
  };

  const bulkImportUnified = async (
    rows: BulkUnifiedRowInput[],
    importYear = 2026,
    options?: { importMode?: 'MERGE' | 'REPLACE'; replaceEntityType?: string }
  ): Promise<BulkImportSummary> => {
    if (!currentAccount) throw new Error('Chưa đăng nhập');
    const summary: BulkImportSummary = {
      companies: 0,
      taxFilings: 0,
      banks: 0,
      portals: 0,
      dataEntries: 0,
      tasks: 0,
      contacts: 0,
    };
    if (rows.length === 0) return summary;

    const today = new Date().toISOString().slice(0, 10);
    const companiesPayload: any[] = [];
    const taxFilingsPayload: any[] = [];
    const bankAccountsPayload: any[] = [];
    const portalsPayload: any[] = [];
    const dataEntriesPayload: any[] = [];
    const tasksPayload: any[] = [];
    const contactsPayload: any[] = [];

    rows.forEach((row, idx) => {
      const orderNum = Number(row.company.orderIndex) || companies.length + idx + 1;
      const fallbackCode = `${row.company.entityType === 'HO_KINH_DOANH' ? 'HKD' : 'DN'}${String(orderNum).padStart(3, '0')}`;
      const compId = `comp_${Date.now()}_${idx}`;

      companiesPayload.push({
        id: compId,
        orderIndex: orderNum,
        internalCode: clampStr(row.company.internalCode, FIELD_LIMITS.internalCode) || fallbackCode,
        name: clampStr(row.company.name, FIELD_LIMITS.companyName),
        taxCode: clampStr(row.company.taxCode, FIELD_LIMITS.taxCode),
        entityType: row.company.entityType,
        businessType: clampStr(row.company.businessType, FIELD_LIMITS.businessType),
        filingFrequency: row.company.filingFrequency,
        assignedStaffId: clampStr(row.company.assignedStaffId, FIELD_LIMITS.id),
        assignedStaffName: clampStr(row.company.assignedStaffName, FIELD_LIMITS.displayName),
        status: row.company.status,
        hasLoan: Boolean(row.company.hasLoan),
        loanDocStatus: row.company.hasLoan ? row.company.loanDocStatus : 'KHONG_VAY',
        loanNote: clampStr(row.company.loanNote, FIELD_LIMITS.shortNote),
        debtReconciliationSent: Boolean(row.company.debtReconciliationSent),
        debtNote: clampStr(row.company.debtNote, FIELD_LIMITS.shortNote),
        bankReviewNote: clampStr(row.company.bankReviewNote, FIELD_LIMITS.shortNote),
        notes: clampStr(row.company.notes, FIELD_LIMITS.longNote),
        workspaceId: WORKSPACE_ID,
        createdBy: currentUserUid,
      });

      // 1. Tax Filings
      row.completedTaxPeriods.forEach((period) => {
        taxFilingsPayload.push({
          id: `tf_${compId}_${period}`,
          companyId: compId,
          taxTypeId: 'tt_gtgt',
          year: importYear,
          periodType: period.startsWith('Q') ? 'QUY' : 'THANG',
          periodKey: period,
          hasBangKe: true,
          hasToKhai: true,
          submittedPending: true,
          accepted: true,
          note: 'Nhập tự động hàng loạt',
          updatedByName: currentUserName,
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        });
      });

      // 2. Banks
      row.banks.forEach((b, bIdx) => {
        bankAccountsPayload.push({
          id: `bank_${compId}_${bIdx}`,
          companyId: compId,
          bankName: clampStr(b.bankName, 120),
          accountNumber: clampStr(b.accountNumber, 64),
          year: importYear,
          clientSentMonths: b.clientSentMonths || [],
          enteredMonths: b.enteredMonths || [],
          monthNotes: {},
          note: clampStr(b.note, FIELD_LIMITS.shortNote),
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        });
      });

      // 3. Portals
      row.portals.forEach((p, pIdx) => {
        portalsPayload.push({
          id: `port_${compId}_${pIdx}`,
          companyId: compId,
          category: p.category,
          portalName: clampStr(p.portalName, 160),
          url: clampStr(p.url, FIELD_LIMITS.url),
          username: clampStr(p.username, FIELD_LIMITS.username),
          password: clampStr(p.password, FIELD_LIMITS.password),
          pinCode: clampStr(p.pinCode, FIELD_LIMITS.pinCode),
          softwareVersion: clampStr(p.softwareVersion, 80),
          dataFileName: clampStr(p.dataFileName, 200),
          contactInfo: clampStr(p.contactInfo, 200),
          note: clampStr(p.note, FIELD_LIMITS.shortNote),
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        });
      });

      // 4. Data Entry
      if (row.dataEntry) {
        const monthsData: Record<string, DataEntryMonthCell> = {};
        for (let m = 1; m <= 12; m++) {
          const mKey = `T${m}`;
          const isDone = m <= row.dataEntry.lastCompletedMonth;
          monthsData[mKey] = {
            cm: isDone ? 1 : 0,
            km: isDone ? 1 : 0,
            mtt: 0,
            dauRa: isDone ? 1 : 0,
            done: isDone,
            note: isDone ? 'Đã nhập liệu' : '',
          };
        }
        dataEntriesPayload.push({
          id: `ent_${compId}_${row.dataEntry.year}`,
          companyId: compId,
          year: row.dataEntry.year,
          softwareMode: clampStr(row.dataEntry.softwareMode, 64),
          assignedStaffName: clampStr(row.dataEntry.assignedStaffName, FIELD_LIMITS.displayName),
          lastCompletedMonth: row.dataEntry.lastCompletedMonth,
          months: monthsData,
          generalNote: clampStr(row.dataEntry.generalNote, FIELD_LIMITS.shortNote),
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        });
      }

      // 5. Tasks
      row.tasks.forEach((t, tIdx) => {
        tasksPayload.push({
          id: `tsk_${compId}_${tIdx}`,
          workspaceId: WORKSPACE_ID,
          requestDate: today,
          dueDate: null,
          companyId: compId,
          companyName: row.company.name,
          title: clampStr(t.title, FIELD_LIMITS.taskTitle),
          description: '',
          status: 'GIAO_VIEC',
          priority: 'TRUNG_BINH',
          assignedToStaffId: t.assignedToStaffId || null,
          assignedToUid: t.assignedToUid || '',
          assignedToName: t.assignedToName || '',
          assignedByUid: currentUserUid,
          assignedByName: currentUserName,
          attachmentCount: 0,
          createdBy: currentUserUid,
        });
      });

      // Contacts
      row.contacts.forEach((ct, ctIdx) => {
        contactsPayload.push({
          id: `agc_${compId}_${ctIdx}`,
          workspaceId: WORKSPACE_ID,
          companyId: compId,
          department: ct.department,
          roleLabel: clampStr(ct.roleLabel, 120),
          fullName: clampStr(ct.fullName, FIELD_LIMITS.displayName),
          phone: clampStr(ct.phone, 32),
          zaloName: clampStr(ct.zaloName, FIELD_LIMITS.displayName),
          zaloImageDataUrl: ct.zaloImageDataUrl || '',
          note: clampStr(ct.note, FIELD_LIMITS.shortNote),
          createdBy: currentUserUid,
        });
      });
    });

    const res = await api.syncBatch({
      importMode: options?.importMode || 'MERGE',
      replaceEntityType: options?.replaceEntityType,
      companies: companiesPayload,
      taxFilings: taxFilingsPayload,
      bankAccounts: bankAccountsPayload,
      portalCredentials: portalsPayload,
      dataEntries: dataEntriesPayload,
      dailyTasks: tasksPayload,
      agencyContacts: contactsPayload,
    });

    summary.companies = res.stats?.companiesSynced || companiesPayload.length;
    summary.taxFilings = res.stats?.taxFilingsSynced || taxFilingsPayload.length;
    summary.banks = res.stats?.bankAccountsSynced || bankAccountsPayload.length;
    summary.portals = res.stats?.portalCredentialsSynced || portalsPayload.length;
    summary.dataEntries = res.stats?.dataEntriesSynced || dataEntriesPayload.length;
    summary.tasks = res.stats?.dailyTasksSynced || tasksPayload.length;
    summary.contacts = res.stats?.agencyContactsSynced || contactsPayload.length;

    await recordLog(
      'HE_THONG',
      'THEM',
      `Nhập dữ liệu 5 phân hệ vào PostgreSQL: ${summary.companies} công ty, ${summary.taxFilings} tờ khai, ${summary.banks} ngân hàng, ${summary.portals} trang truy cập`
    );

    showToast(`Đồng bộ thành công ${summary.companies} công ty và 5 phân hệ vào accwork_db`);
    await refreshAllData();
    return summary;
  };

  const updateCompany = async (id: string, patch: Partial<CreateCompanyInput>) => {
    await api.updateCompany(id, patch as any);
    await recordLog('CONG_TY', 'SUA', `Cập nhật thông tin công ty ${patch.name || id}`, id, patch.name);
    showToast('Đã lưu thay đổi thông tin công ty');
    await refreshAllData();
  };

  const deleteCompany = async (id: string) => {
    const comp = companies.find((c) => c.id === id);
    await api.deleteCompany(id);
    await recordLog('CONG_TY', 'XOA', `Xóa công ty ${comp?.name || id}`, id, comp?.name);
    showToast('Đã xóa công ty');
    await refreshAllData();
  };

  // =========================================================================
  // AGENCY CONTACTS
  // =========================================================================
  const createAgencyContact = async (input: CreateAgencyContactInput, companyName = '') => {
    await api.createAgencyContact({
      ...input,
      workspaceId: WORKSPACE_ID,
      createdBy: currentUserUid,
    });
    await recordLog('CONG_TY', 'THEM', `Thêm cán bộ liên hệ ${input.fullName} (${input.department})`, input.companyId, companyName);
    showToast(`Đã lưu cán bộ ${input.fullName}`);
    await refreshAllData();
  };

  const updateAgencyContact = async (id: string, patch: Partial<CreateAgencyContactInput>, companyName = '') => {
    await api.updateAgencyContact(id, patch);
    await recordLog('CONG_TY', 'SUA', `Cập nhật cán bộ ${patch.fullName || id}`, patch.companyId, companyName);
    showToast('Đã cập nhật cán bộ liên hệ');
    await refreshAllData();
  };

  const deleteAgencyContact = async (id: string, companyName = '') => {
    await api.deleteAgencyContact(id);
    await recordLog('CONG_TY', 'XOA', `Xóa cán bộ liên hệ ${id}`, '', companyName);
    showToast('Đã xóa cán bộ');
    await refreshAllData();
  };

  // =========================================================================
  // TAX TYPES & FILINGS
  // =========================================================================
  const createTaxType = async (input: CreateTaxTypeInput) => {
    await api.createTaxType({
      ...input,
      workspaceId: WORKSPACE_ID,
      createdBy: currentUserUid,
    });
    await recordLog('KE_KHAI', 'THEM', `Tạo loại tờ khai mới: ${input.name} (${input.code})`);
    showToast(`Đã thêm loại tờ khai ${input.name}`);
    await refreshAllData();
  };

  const updateTaxType = async (id: string, patch: Partial<CreateTaxTypeInput>) => {
    await api.updateTaxType(id, patch);
    await recordLog('KE_KHAI', 'SUA', `Cập nhật cấu hình loại tờ khai ${patch.name || id}`);
    showToast('Đã cập nhật loại tờ khai');
    await refreshAllData();
  };

  const deleteTaxType = async (id: string) => {
    await api.deleteTaxType(id);
    await recordLog('KE_KHAI', 'XOA', `Xóa loại tờ khai ${id}`);
    showToast('Đã xóa loại tờ khai');
    await refreshAllData();
  };

  const upsertTaxFiling = async (input: UpsertTaxFilingInput, companyName = '') => {
    await api.upsertTaxFiling({
      ...input,
      workspaceId: WORKSPACE_ID,
      updatedByName: currentUserName,
      createdBy: currentUserUid,
    });

    const statusSummary = input.accepted
      ? 'Đã chấp nhận'
      : input.submittedPending
      ? 'Đã nộp chờ duyệt'
      : input.hasToKhai
      ? 'Đã có tờ khai'
      : input.hasBangKe
      ? 'Đã có bảng kê'
      : 'Chưa xử lý';

    await recordLog(
      'KE_KHAI',
      'TRANG_THAI',
      `Cập nhật tờ khai kỳ ${input.periodKey}/${input.year} (${statusSummary})`,
      input.companyId,
      companyName
    );
    await refreshAllData();
  };

  // =========================================================================
  // BANK ACCOUNTS
  // =========================================================================
  const createBankAccount = async (input: CreateBankAccountInput, companyName = '') => {
    await api.createBankAccount({
      ...input,
      workspaceId: WORKSPACE_ID,
      createdBy: currentUserUid,
    });
    await recordLog('NGAN_HANG', 'THEM', `Thêm TK ngân hàng ${input.bankName} (${input.accountNumber})`, input.companyId, companyName);
    showToast(`Đã thêm tài khoản ${input.bankName}`);
    await refreshAllData();
  };

  const bulkCreateBankAccounts = async (
    items: BulkBankItemInput[],
    targetYear = 2026
  ): Promise<{ accountsCreated: number; companiesUpdated: number }> => {
    if (!currentAccount) throw new Error('Chưa đăng nhập');
    if (items.length === 0) return { accountsCreated: 0, companiesUpdated: 0 };

    const bankPayload = items.map((item) => ({
      companyId: item.companyId,
      bankName: clampStr(item.bankName, 120),
      accountNumber: clampStr(item.accountNumber, 64),
      isClosed: Boolean(item.isClosed),
      year: Number(item.year || targetYear),
      clientSentMonths: (item.clientSentMonths || []).slice(0, 12),
      enteredMonths: (item.enteredMonths || []).slice(0, 12),
      monthNotes: {},
      note: clampStr(item.note, FIELD_LIMITS.shortNote),
      workspaceId: WORKSPACE_ID,
      createdBy: currentUserUid,
    }));

    const res = await api.bulkCreateBankAccounts(bankPayload);
    const updatedCompanyIds = new Set<string>();

    // Deduplicate company updates and avoid overwriting existing flags with false
    for (const item of items) {
      if (!item.companyUpdate || updatedCompanyIds.has(item.companyId)) continue;
      const u = item.companyUpdate;
      const patch: Record<string, unknown> = {};
      if (u.hasLoan) {
        patch.hasLoan = true;
        if (u.loanDocStatus) patch.loanDocStatus = u.loanDocStatus;
      }
      if (u.loanNote && u.loanNote.trim()) patch.loanNote = u.loanNote.trim();
      if (u.debtReconciliationSent) patch.debtReconciliationSent = true;
      if (u.debtNote && u.debtNote.trim()) patch.debtNote = u.debtNote.trim();
      if (u.bankReviewNote && u.bankReviewNote.trim()) patch.bankReviewNote = u.bankReviewNote.trim();

      if (Object.keys(patch).length > 0) {
        await api.updateCompany(item.companyId, patch as any);
        updatedCompanyIds.add(item.companyId);
      }
    }

    const companiesUpdated = updatedCompanyIds.size;
    await recordLog('NGAN_HANG', 'THEM', `Nhập hàng loạt ${res.createdCount} tài khoản ngân hàng vào accwork_db`);
    showToast(`Đã nạp ${res.createdCount} tài khoản ngân hàng thành công!`);
    await refreshAllData();
    return { accountsCreated: res.createdCount, companiesUpdated };
  };

  const updateBankAccount = async (id: string, patch: Partial<CreateBankAccountInput>, companyName = '') => {
    await api.updateBankAccount(id, patch as any);
    await recordLog('NGAN_HANG', 'SUA', `Cập nhật sao kê ngân hàng ${patch.bankName || id}`, patch.companyId, companyName);
    showToast('Đã lưu thay đổi tài khoản ngân hàng');
    await refreshAllData();
  };

  const deleteBankAccount = async (id: string, companyName = '') => {
    await api.deleteBankAccount(id);
    await recordLog('NGAN_HANG', 'XOA', `Xóa tài khoản ngân hàng ${id}`, '', companyName);
    showToast('Đã xóa tài khoản');
    await refreshAllData();
  };

  // =========================================================================
  // VIETNAM BANKS, LOAN ACCOUNTS, TAX DEADLINES & PORTAL PRESETS
  // =========================================================================
  const saveTaxDeadlines = async (deadlines: TaxDeadlineConfig[]) => {
    await api.saveTaxDeadlines(deadlines);
    await recordLog('KE_KHAI', 'SUA', `Cập nhật ${deadlines.length} mốc hạn nộp tờ khai thuế`);
    showToast('Đã lưu cài đặt hạn nộp tờ khai');
    await refreshAllData();
  };

  const saveVietnamBank = async (bank: Partial<VietnamBank>): Promise<VietnamBank> => {
    const res = await api.saveVietnamBank(bank);
    await recordLog('NGAN_HANG', 'THEM', `Thêm/cập nhật ngân hàng ${res.bank.shortName} (${res.bank.fullName})`);
    showToast(`Đã lưu ngân hàng ${res.bank.shortName}`);
    await refreshAllData();
    return res.bank;
  };

  const deleteVietnamBank = async (id: string) => {
    await api.deleteVietnamBank(id);
    showToast('Đã xóa ngân hàng khỏi danh mục');
    await refreshAllData();
  };

  const createLoanAccount = async (input: CreateLoanAccountInput, companyName = '') => {
    await api.createLoanAccount({
      ...input,
      workspaceId: WORKSPACE_ID,
      createdBy: currentUserUid,
    });
    await recordLog('NGAN_HANG', 'THEM', `Thêm khoản vay ${input.bankName} (${input.contractNumber || 'HĐ vay'})`, input.companyId, companyName);
    showToast(`Đã thêm theo dõi khoản vay ${input.bankName}`);
    await refreshAllData();
  };

  const updateLoanAccount = async (id: string, patch: Partial<CreateLoanAccountInput>, companyName = '') => {
    await api.updateLoanAccount(id, patch as any);
    await recordLog('NGAN_HANG', 'SUA', `Cập nhật tiến độ khoản vay ${patch.bankName || id}`, patch.companyId, companyName);
    showToast('Đã lưu thay đổi khoản vay');
    await refreshAllData();
  };

  const deleteLoanAccount = async (id: string, companyName = '') => {
    await api.deleteLoanAccount(id);
    await recordLog('NGAN_HANG', 'XOA', `Xóa khoản vay ${id}`, '', companyName);
    showToast('Đã xóa khoản vay');
    await refreshAllData();
  };

  const savePortalPresets = async (items: Partial<PortalPreset>[]) => {
    await api.savePortalPresets(items);
    await recordLog('TRANG_TRUY_CAP', 'THEM', `Thêm/cập nhật ${items.length} nhà cung cấp vào kho dùng chung`);
    showToast(`Đã lưu ${items.length} mẫu nhà cung cấp vào kho dùng chung`);
    await refreshAllData();
  };

  const deletePortalPreset = async (id: string) => {
    await api.deletePortalPreset(id);
    showToast('Đã xóa mẫu nhà cung cấp');
    await refreshAllData();
  };

  // =========================================================================
  // PORTAL CREDENTIALS
  // =========================================================================
  const createPortalCredential = async (input: CreatePortalInput, companyName = '') => {
    await api.createPortal({
      ...input,
      workspaceId: WORKSPACE_ID,
      createdBy: currentUserUid,
    });
    await recordLog('TRANG_TRUY_CAP', 'THEM', `Thêm tài khoản cổng ${input.portalName}`, input.companyId, companyName);
    showToast(`Đã lưu cổng ${input.portalName}`);
    await refreshAllData();
  };

  const updatePortalCredential = async (id: string, patch: Partial<CreatePortalInput>, companyName = '') => {
    await api.updatePortal(id, patch as any);
    await recordLog('TRANG_TRUY_CAP', 'SUA', `Cập nhật cổng ${patch.portalName || id}`, patch.companyId, companyName);
    showToast('Đã cập nhật cổng truy cập');
    await refreshAllData();
  };

  const deletePortalCredential = async (id: string, companyName = '') => {
    await api.deletePortal(id);
    await recordLog('TRANG_TRUY_CAP', 'XOA', `Xóa cổng truy cập ${id}`, '', companyName);
    showToast('Đã xóa cổng truy cập');
    await refreshAllData();
  };

  // =========================================================================
  // DATA ENTRY
  // =========================================================================
  const upsertDataEntry = async (input: UpsertDataEntryInput, companyName = '') => {
    await api.upsertDataEntry({
      ...input,
      workspaceId: WORKSPACE_ID,
      createdBy: currentUserUid,
    });
    await recordLog(
      'NHAP_LIEU',
      'TRANG_THAI',
      `Tiến độ nhập liệu năm ${input.year}: Đã hoàn thành đến tháng ${input.lastCompletedMonth}/12`,
      input.companyId,
      companyName
    );
    await refreshAllData();
  };

  // =========================================================================
  // DAILY TASKS
  // =========================================================================
  const createDailyTask = async (input: CreateTaskInput): Promise<string> => {
    const res = await api.createDailyTask({
      requestDate: input.requestDate,
      dueDate: input.dueDate || undefined,
      companyId: input.companyId,
      companyName: input.companyName,
      title: clampStr(input.title, FIELD_LIMITS.taskTitle),
      description: clampStr(input.description, FIELD_LIMITS.taskDesc),
      priority: input.priority,
      status: 'GIAO_VIEC',
      assignedToStaffId: input.assignedToStaffId || undefined,
      assignedToUid: input.assignedToUid || '',
      assignedToName: clampStr(input.assignedToName, FIELD_LIMITS.displayName),
      performerNames: input.performerNames || [],
      assignedByUid: currentUserUid,
      assignedByName: currentUserName,
      attentionNote: clampStr(input.attentionNote, FIELD_LIMITS.taskNote),
      workspaceId: WORKSPACE_ID,
      createdBy: currentUserUid,
    });

    if (input.attachments && input.attachments.length > 0) {
      for (const att of input.attachments) {
        await api.addTaskAttachment(res.id, {
          ...att,
          uploadedByUid: currentUserUid,
          uploadedByName: currentUserName,
        });
      }
    }

    await recordLog('CONG_VIEC', 'THEM', `Giao việc mới: "${input.title}" (Người nhận: ${input.assignedToName || 'Chưa gán'})`, input.companyId, input.companyName);
    showToast(`Đã tạo công việc "${input.title}"`);
    await refreshAllData();
    return res.id;
  };

  const updateDailyTask = async (
    task: DailyTask,
    patch: Partial<{
      requestDate: string;
      dueDate: string;
      companyId: string;
      companyName: string;
      title: string;
      description: string;
      status: TaskStatus;
      priority: DailyTask['priority'];
      assignedToStaffId: string;
      assignedToUid: string;
      assignedToName: string;
      performerNames: string[];
      assigneeNote: string;
      attentionNote: string;
      completedAt: string;
    }>
  ) => {
    await api.updateDailyTask(task.id, patch as any);
    await recordLog('CONG_VIEC', 'SUA', `Cập nhật công việc "${task.title}"`, task.companyId, task.companyName);
    showToast('Đã lưu thay đổi công việc');
    await refreshAllData();
  };

  const deleteDailyTask = async (task: DailyTask) => {
    await api.deleteDailyTask(task.id);
    await recordLog('CONG_VIEC', 'XOA', `Xóa công việc "${task.title}"`, task.companyId, task.companyName);
    showToast('Đã xóa công việc');
    await refreshAllData();
  };

  const fetchTaskAttachments = async (taskId: string): Promise<TaskAttachment[]> => {
    return api.getTaskAttachments(taskId);
  };

  const addTaskAttachment = async (
    task: DailyTask,
    file: { fileName: string; mimeType: string; dataUrl: string }
  ) => {
    await api.addTaskAttachment(task.id, {
      ...file,
      uploadedByUid: currentUserUid,
      uploadedByName: currentUserName,
    });
    await recordLog('CONG_VIEC', 'SUA', `Đính kèm tệp "${file.fileName}" cho công việc "${task.title}"`, task.companyId, task.companyName);
    showToast(`Đã đính kèm ${file.fileName}`);
    await refreshAllData();
  };

  const deleteTaskAttachment = async (task: DailyTask, attachmentId: string) => {
    await api.deleteTaskAttachment(attachmentId);
    await recordLog('CONG_VIEC', 'SUA', `Xóa tệp đính kèm trong công việc "${task.title}"`, task.companyId, task.companyName);
    showToast('Đã gỡ tệp đính kèm');
    await refreshAllData();
  };

  // =========================================================================
  // ACCOUNTS & RBAC (ADMIN)
  // =========================================================================
  const createAccount = async (input: CreateAccountInput) => {
    await api.createAccount({
      ...input,
      createdBy: currentUserUid,
    });
    await recordLog('PHAN_QUYEN', 'THEM', `Cấp tài khoản mới [${input.username}] (quyền: ${input.role})`);
    showToast(`Đã cấp tài khoản cho ${input.displayName}`);
    await refreshAllData();
  };

  const updateAccount = async (
    id: string,
    patch: Partial<{
      displayName: string;
      shortName: string;
      title: string;
      department: string;
      role: UserRole;
      active: boolean;
    }>
  ) => {
    await api.updateAccount(id, patch);
    await recordLog('PHAN_QUYEN', 'SUA', `Cập nhật thông tin tài khoản ${patch.displayName || id}`);
    showToast('Đã cập nhật tài khoản');
    await refreshAllData();
  };

  const resetUserPassword = async (accountId: string, newPasswordPlain: string) => {
    await api.changeAccountPassword(accountId, {
      newPasswordPlain,
      adminOverride: true,
    });
    const target = accounts.find((a) => a.id === accountId);
    await recordLog('PHAN_QUYEN', 'SUA', `Quản trị viên đặt lại mật khẩu cho [${target?.username || accountId}]`);
    showToast(`Đã đổi mật khẩu cho ${target?.username}`);
  };

  const toggleAccountActive = async (accountId: string) => {
    const target = accounts.find((a) => a.id === accountId);
    if (!target) return;
    const nextActive = !target.active;
    await api.updateAccount(accountId, { active: nextActive });
    await recordLog('PHAN_QUYEN', 'TRANG_THAI', `${nextActive ? 'Kích hoạt' : 'Khóa'} tài khoản [${target.username}]`);
    showToast(`Đã ${nextActive ? 'mở khóa' : 'khóa'} tài khoản ${target.username}`);
    await refreshAllData();
  };

  const deleteAccount = async (accountId: string) => {
    const target = accounts.find((a) => a.id === accountId);
    if (target?.isSystemAdmin) {
      showToast('Không thể xóa tài khoản Quản trị viên hệ thống.');
      return;
    }
    await api.deleteAccount(accountId);
    await recordLog('PHAN_QUYEN', 'XOA', `Xóa tài khoản [${target?.username || accountId}]`);
    showToast(`Đã xóa tài khoản ${target?.username}`);
    await refreshAllData();
  };

  const createStaffMember = async (input: CreateStaffInput) => {
    await createAccount({
      username: input.displayName.toLowerCase().replace(/\s+/g, '') + Math.floor(Math.random() * 100),
      passwordPlain: '123456',
      displayName: input.displayName,
      shortName: input.shortName,
      title: input.title,
      department: input.department,
      role: input.role,
    });
  };

  const updateStaffMember = async (
    id: string,
    patch: Partial<CreateStaffInput & { active: boolean }>
  ) => {
    await updateAccount(id, patch);
  };

  const deleteStaffMember = async (id: string) => {
    await deleteAccount(id);
  };

  const updateUserAccountRole = async (uid: string, role: UserRole) => {
    await updateAccount(uid, { role });
  };

  // =========================================================================
  // SEED SAMPLE DATA (POSTGRESQL REALISTIC DATA SEEDER)
  // =========================================================================
  const seedSampleWorkspace = async () => {
    if (!currentAccount || !isAdmin) return;
    setSeeding(true);

    try {
      const sampleCompanies = [
        {
          id: 'comp_dn001',
          orderIndex: 1,
          internalCode: 'DN001',
          name: 'Công ty Cổ phần Thương mại & Dịch vụ An Phát',
          taxCode: '0700812345',
          entityType: 'DOANH_NGHIEP' as const,
          businessType: 'Bán buôn vật liệu xây dựng, sắt thép',
          filingFrequency: 'QUY' as const,
          assignedStaffId: 'acc_admin',
          assignedStaffName: 'Admin',
          status: 'DANG_HOAT_DONG' as const,
          hasLoan: true,
          loanDocStatus: 'DU_HO_SO' as const,
          loanNote: 'Vay hạn mức Vietcombank 5 tỷ, đáo hạn T11/2026',
          debtReconciliationSent: true,
          debtNote: 'Đã gửi biên bản đối chiếu công nợ quý 1',
          bankReviewNote: 'Sao kê đầy đủ',
          notes: 'Khách hàng lâu năm, chứng từ nộp đúng hạn',
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
        {
          id: 'comp_dn002',
          orderIndex: 2,
          internalCode: 'DN002',
          name: 'Công ty TNHH Sản xuất & May mặc Bảo Minh',
          taxCode: '0700823456',
          entityType: 'DOANH_NGHIEP' as const,
          businessType: 'Gia công và may mặc xuất khẩu',
          filingFrequency: 'THANG' as const,
          assignedStaffId: 'acc_admin',
          assignedStaffName: 'Admin',
          status: 'DANG_HOAT_DONG' as const,
          hasLoan: true,
          loanDocStatus: 'THIEU_HO_SO' as const,
          loanNote: 'Thiếu hợp đồng thế chấp kho hàng BIDV',
          debtReconciliationSent: false,
          debtNote: 'Còn vướng công nợ NCC vải Nam Định',
          bankReviewNote: 'Chờ sao kê MB Bank tháng 4',
          notes: 'Cần đốc thúc bổ sung hồ sơ vay',
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
        {
          id: 'comp_hkd001',
          orderIndex: 3,
          internalCode: 'HKD001',
          name: 'Hộ kinh doanh Điện Máy Hùng Cường',
          taxCode: '8099887766',
          entityType: 'HO_KINH_DOANH' as const,
          businessType: 'Bán lẻ thiết bị điện tử gia dụng',
          filingFrequency: 'QUY' as const,
          assignedStaffId: 'acc_admin',
          assignedStaffName: 'Admin',
          status: 'DANG_HOAT_DONG' as const,
          hasLoan: false,
          loanDocStatus: 'KHONG_VAY' as const,
          loanNote: '',
          debtReconciliationSent: true,
          debtNote: 'Đối chiếu doanh thu máy tính tiền',
          bankReviewNote: 'TK cá nhân kết hợp hộ KD',
          notes: 'Kê khai thuế theo phương pháp khoán & máy tính tiền',
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
      ];

      const sampleTaxTypes = [
        {
          id: 'tt_gtgt',
          code: 'GTGT',
          name: 'Thuế Giá trị gia tăng (01/GTGT)',
          defaultPeriodType: 'QUY' as const,
          applyToAll: true,
          companyIds: [],
          active: true,
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
        {
          id: 'tt_tncn',
          code: 'TNCN',
          name: 'Thuế Thu nhập cá nhân (05/KK-TNCN)',
          defaultPeriodType: 'QUY' as const,
          applyToAll: true,
          companyIds: [],
          active: true,
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
        {
          id: 'tt_bctc',
          code: 'BCTC',
          name: 'Báo cáo tài chính & Quyết toán năm',
          defaultPeriodType: 'NAM' as const,
          applyToAll: true,
          companyIds: [],
          active: true,
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
      ];

      const sampleFilings = [
        {
          id: 'tf_dn001_gtgt_q1',
          companyId: 'comp_dn001',
          taxTypeId: 'tt_gtgt',
          year: 2026,
          periodType: 'QUY' as const,
          periodKey: 'Q1',
          hasBangKe: true,
          hasToKhai: true,
          submittedPending: true,
          accepted: true,
          note: 'Đã nộp thành công qua Thuế điện tử',
          updatedByName: currentUserName,
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
        {
          id: 'tf_dn002_gtgt_t1',
          companyId: 'comp_dn002',
          taxTypeId: 'tt_gtgt',
          year: 2026,
          periodType: 'THANG' as const,
          periodKey: 'T1',
          hasBangKe: true,
          hasToKhai: true,
          submittedPending: true,
          accepted: true,
          note: 'Chấp nhận tờ khai T1',
          updatedByName: currentUserName,
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
      ];

      const sampleBanks = [
        {
          id: 'bank_dn001_vcb',
          companyId: 'comp_dn001',
          bankName: 'Vietcombank',
          accountNumber: '0011004567890',
          isClosed: false,
          year: 2026,
          clientSentMonths: ['T1', 'T2', 'T3'],
          enteredMonths: ['T1', 'T2'],
          monthNotes: { T1: 'Khớp số dư', T2: 'Đang rà soát' },
          note: 'Tài khoản thanh toán chính',
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
        {
          id: 'bank_dn001_mb',
          companyId: 'comp_dn001',
          bankName: 'MB Bank',
          accountNumber: '888899990001',
          isClosed: false,
          year: 2026,
          clientSentMonths: ['T1', 'T2'],
          enteredMonths: ['T1'],
          monthNotes: {},
          note: 'Tài khoản phụ dự phòng',
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
        {
          id: 'bank_dn002_bidv',
          companyId: 'comp_dn002',
          bankName: 'BIDV',
          accountNumber: '12410000889988',
          isClosed: false,
          year: 2026,
          clientSentMonths: ['T1', 'T2', 'T3'],
          enteredMonths: ['T1', 'T2', 'T3'],
          monthNotes: { T3: 'Đã hạch toán đủ' },
          note: 'Tài khoản vay vốn',
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
      ];

      const samplePortals = [
        {
          id: 'port_dn001_thue',
          companyId: 'comp_dn001',
          category: 'THUE_DVC' as const,
          portalName: 'Thuế điện tử Tổng cục Thuế (eTax)',
          url: 'https://thuedientu.gdt.gov.vn',
          username: '0700812345-QL',
          password: 'Password@2026',
          pinCode: '12345678',
          softwareVersion: 'eTax 2.0',
          dataFileName: '',
          contactInfo: 'Chi cục Thuế khu vực Phủ Lý - Kim Bảng',
          note: 'Chữ ký số Viettel-CA hết hạn 12/2027',
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
        {
          id: 'port_dn001_misa',
          companyId: 'comp_dn001',
          category: 'HD_BAN_RA' as const,
          portalName: 'Hóa đơn điện tử MISA meInvoice',
          url: 'https://www.meinvoice.vn',
          username: 'anphat_kt@meinvoice.vn',
          password: 'MisaAnPhat#2026',
          pinCode: '123456',
          softwareVersion: 'meInvoice Web',
          dataFileName: '',
          contactInfo: 'Support MISA: 024-9999-8888',
          note: 'Đã cấu hình tự động điền form',
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
      ];

      const sampleEntries = [
        {
          id: 'ent_dn001_2026',
          companyId: 'comp_dn001',
          year: 2026,
          softwareMode: 'MISA SME 2023',
          assignedStaffName: 'Admin',
          lastCompletedMonth: 2,
          months: {
            T1: { cm: 1, km: 1, mtt: 0, dauRa: 1, done: true, note: 'Đã khóa sổ' },
            T2: { cm: 1, km: 1, mtt: 0, dauRa: 1, done: true, note: 'Khớp hóa đơn TCT' },
            T3: { cm: 1, km: 0, mtt: 0, dauRa: 1, done: false, note: 'Đang đợi chứng từ mua vào' },
          },
          generalNote: 'Tiến độ nhập liệu ổn định',
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
      ];

      const sampleTasks = [
        {
          id: 'tsk_001',
          workspaceId: WORKSPACE_ID,
          requestDate: new Date().toISOString().slice(0, 10),
          dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
          companyId: 'comp_dn001',
          companyName: 'Công ty Cổ phần Thương mại & Dịch vụ An Phát',
          title: 'Rà soát bảng kê thuế GTGT Q1/2026 và nộp tờ khai',
          description: 'Đối chiếu hóa đơn đầu ra trên meInvoice và hóa đơn đầu vào trên trang TCT trước khi gửi tờ khai chính thức.',
          status: 'DA_NHAN' as const,
          priority: 'CAO' as const,
          assignedToStaffId: 'acc_admin',
          assignedToUid: currentUserUid,
          assignedToName: currentUserName,
          assignedByUid: currentUserUid,
          assignedByName: currentUserName,
          attachmentCount: 0,
          createdBy: currentUserUid,
        },
      ];

      const sampleContacts = [
        {
          id: 'agc_001',
          workspaceId: WORKSPACE_ID,
          companyId: 'comp_dn001',
          department: 'CAN_BO_THUE' as const,
          roleLabel: 'Cán bộ quản lý thuế phụ trách',
          fullName: 'Đỗ Thị Minh Nguyệt',
          phone: '0912.345.678',
          zaloName: 'Minh Nguyệt Thuế Hà Nam',
          zaloImageDataUrl: '',
          note: 'Phòng Kê khai & Kế toán thuế, hỗ trợ qua Zalo giờ hành chính',
          createdBy: currentUserUid,
        },
      ];

      const sampleLoans = [
        {
          id: 'loan_dn001_vcb',
          companyId: 'comp_dn001',
          bankName: 'Vietcombank',
          contractNumber: 'HDTD-01/2026-VCB',
          loanPurpose: 'Vay bổ sung vốn lưu động (Hạn mức 5 tỷ)',
          year: 2026,
          docReceivedMonths: ['T1', 'T2', 'T3', 'T4'],
          enteredMonths: ['T1', 'T2', 'T3'],
          monthNotes: { T4: 'Đã nhận khế ước nhận nợ T4' },
          monthPerformers: { T1: ['Admin'], T2: ['Admin'] },
          responsibleStaffName: 'Admin',
          performerNames: ['Admin'],
          docStatus: 'DU_HO_SO' as const,
          isClosed: false,
          note: 'Lãi suất 6.8%/năm, đối chiếu dư nợ cuối quý',
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
        {
          id: 'loan_dn002_bidv',
          companyId: 'comp_dn002',
          bankName: 'BIDV',
          contractNumber: 'HDTD-88/2026-BIDV',
          loanPurpose: 'Vay trung hạn đầu tư máy may công nghiệp',
          year: 2026,
          docReceivedMonths: ['T1', 'T2'],
          enteredMonths: ['T1'],
          monthNotes: { T2: 'Chờ bổ sung hợp đồng thế chấp' },
          monthPerformers: { T1: ['Admin'] },
          responsibleStaffName: 'Admin',
          performerNames: ['Admin'],
          docStatus: 'THIEU_HO_SO' as const,
          isClosed: false,
          note: 'Cần nhắc khách gửi khế ước nhận nợ T3',
          workspaceId: WORKSPACE_ID,
          createdBy: currentUserUid,
        },
      ];

      await api.syncBatch({
        companies: sampleCompanies,
        taxTypes: sampleTaxTypes,
        taxFilings: sampleFilings,
        bankAccounts: sampleBanks,
        loanAccounts: sampleLoans,
        portalCredentials: samplePortals,
        dataEntries: sampleEntries,
        dailyTasks: sampleTasks,
        agencyContacts: sampleContacts,
      });

      await recordLog('HE_THONG', 'THEM', 'Khởi tạo dữ liệu mẫu thực tế cho toàn bộ phân hệ');
      showToast('Đã nạp bộ dữ liệu mẫu thành công!');
      await refreshAllData();
    } catch (err: any) {
      showToast(`Lỗi nạp dữ liệu mẫu: ${err.message}`);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <WorkspaceContext.Provider
      value={{
        loading,
        seeding,
        companies,
        staff,
        staffInvites,
        allUsers,
        accounts,
        taxTypes,
        taxFilings,
        taxDeadlines,
        vietnamBanks,
        bankAccounts,
        loanAccounts,
        portalPresets,
        portalCredentials,
        dataEntries,
        dailyTasks,
        agencyContacts,
        activityLogs,
        toastMessage,
        showToast,
        recordLog,
        createCompany,
        bulkCreateCompanies,
        bulkImportUnified,
        updateCompany,
        deleteCompany,
        createAgencyContact,
        updateAgencyContact,
        deleteAgencyContact,
        createTaxType,
        updateTaxType,
        deleteTaxType,
        upsertTaxFiling,
        saveTaxDeadlines,
        saveVietnamBank,
        deleteVietnamBank,
        createBankAccount,
        bulkCreateBankAccounts,
        updateBankAccount,
        deleteBankAccount,
        createLoanAccount,
        updateLoanAccount,
        deleteLoanAccount,
        savePortalPresets,
        deletePortalPreset,
        createPortalCredential,
        updatePortalCredential,
        deletePortalCredential,
        upsertDataEntry,
        createDailyTask,
        updateDailyTask,
        deleteDailyTask,
        fetchTaskAttachments,
        addTaskAttachment,
        deleteTaskAttachment,
        createAccount,
        updateAccount,
        resetUserPassword,
        toggleAccountActive,
        deleteAccount,
        createStaffMember,
        updateStaffMember,
        deleteStaffMember,
        updateUserAccountRole,
        seedSampleWorkspace,
        refreshAllData,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
