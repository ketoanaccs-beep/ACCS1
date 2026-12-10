import { Timestamp } from 'firebase/firestore';

export type UserRole = 'ADMIN' | 'FULL_ACCESS' | 'ADD_ONLY' | 'READ_ONLY';
export type EntityType = 'DOANH_NGHIEP' | 'HO_KINH_DOANH';
export type FilingFrequency = 'THANG' | 'QUY';
export type PeriodType = 'THANG' | 'QUY' | 'NAM';
export type CompanyStatus = 'DANG_HOAT_DONG' | 'TAM_DUNG' | 'NGUNG_HOAT_DONG' | 'HET_HOP_DONG';
export type LoanDocStatus = 'KHONG_VAY' | 'DU_HO_SO' | 'THIEU_HO_SO';

export type PortalCategory =
  | 'THUE_DVC'
  | 'HDDT_TCT'
  | 'PHAN_MEM_KT'
  | 'HD_BAN_RA'
  | 'BHXH'
  | 'KHAC';

export type AgencyContactDepartment =
  | 'CAN_BO_THUE'
  | 'CAN_BO_BHXH'
  | 'HO_TRO_HDDT'
  | 'CAN_BO_NGAN_HANG'
  | 'HO_TRO_PM'
  | 'KHAC';

export type TaskStatus = 'GIAO_VIEC' | 'DA_NHAN' | 'CHO_KET_QUA' | 'DA_HOAN_THANH';
export type TaskPriority = 'THAP' | 'TRUNG_BINH' | 'CAO' | 'KHAN_CAP';

export type ActivityModule =
  | 'CONG_TY'
  | 'KE_KHAI'
  | 'NGAN_HANG'
  | 'TRANG_TRUY_CAP'
  | 'NHAP_LIEU'
  | 'CONG_VIEC'
  | 'PHAN_QUYEN'
  | 'HE_THONG';

export type ActivityAction = 'THEM' | 'SUA' | 'XOA' | 'TRANG_THAI' | 'TRICH_XUAT';

export const WORKSPACE_ID = 'main';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'phamvanquoc.hanam@gmail.com';

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Quản trị viên (Toàn quyền)',
  FULL_ACCESS: 'Thêm, Sửa, Xóa',
  ADD_ONLY: 'Xem & Thêm (Không sửa/xóa)',
  READ_ONLY: 'Chỉ đọc',
};

export const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  ADMIN: 'Quản trị viên',
  FULL_ACCESS: 'Thêm · Sửa · Xóa',
  ADD_ONLY: 'Xem & Thêm',
  READ_ONLY: 'Chỉ đọc',
};

export const PORTAL_CATEGORY_LABELS: Record<PortalCategory, string> = {
  THUE_DVC: 'Dịch vụ công Thuế',
  HDDT_TCT: 'Hóa đơn điện tử TCT',
  PHAN_MEM_KT: 'Phần mềm kế toán',
  HD_BAN_RA: 'Hóa đơn bán ra',
  BHXH: 'Bảo hiểm xã hội',
  KHAC: 'Trang khác',
};

export const AGENCY_CONTACT_DEPT_LABELS: Record<AgencyContactDepartment, string> = {
  CAN_BO_THUE: 'Cán bộ quản lý Thuế',
  CAN_BO_BHXH: 'Cán bộ / Hướng dẫn BHXH',
  HO_TRO_HDDT: 'Hỗ trợ Hóa đơn điện tử',
  CAN_BO_NGAN_HANG: 'Cán bộ Ngân hàng',
  HO_TRO_PM: 'Hỗ trợ Phần mềm KT / CKS',
  KHAC: 'Người hướng dẫn khác',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  GIAO_VIEC: 'Giao việc',
  DA_NHAN: 'Đã nhận',
  CHO_KET_QUA: 'Chờ kết quả',
  DA_HOAN_THANH: 'Đã hoàn thành',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  THAP: 'Thấp',
  TRUNG_BINH: 'Trung bình',
  CAO: 'Cao',
  KHAN_CAP: 'Khẩn cấp',
};

export const LOAN_STATUS_LABELS: Record<LoanDocStatus, string> = {
  KHONG_VAY: 'Không vay',
  DU_HO_SO: 'Đủ hồ sơ vay',
  THIEU_HO_SO: 'Thiếu hồ sơ vay',
};

export const ENTITY_TYPE_LABELS: Record<EntityType, string> = {
  HO_KINH_DOANH: 'Hộ kinh doanh',
  DOANH_NGHIEP: 'Doanh nghiệp',
};

export const COMPANY_STATUS_LABELS: Record<CompanyStatus, string> = {
  DANG_HOAT_DONG: 'Đang hoạt động',
  TAM_DUNG: 'Tạm dừng',
  NGUNG_HOAT_DONG: 'Ngừng hoạt động',
  HET_HOP_DONG: 'Hết hợp đồng (Kho lưu trữ)',
};

export const MODULE_LABELS: Record<ActivityModule, string> = {
  CONG_TY: 'Công ty / Hộ KD',
  KE_KHAI: 'Kê khai thuế',
  NGAN_HANG: 'Ngân hàng & Vay',
  TRANG_TRUY_CAP: 'Trang truy cập',
  NHAP_LIEU: 'Nhập liệu',
  CONG_VIEC: 'Công việc hằng ngày',
  PHAN_QUYEN: 'Nhân sự & Phân quyền',
  HE_THONG: 'Hệ thống',
};

export const ACTION_LABELS: Record<ActivityAction, string> = {
  THEM: 'Thêm mới',
  SUA: 'Cập nhật',
  XOA: 'Xóa',
  TRANG_THAI: 'Đổi trạng thái',
  TRICH_XUAT: 'Trích xuất',
};

export const MONTHS_LIST = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'] as const;
export const QUARTERS_LIST = ['Q1', 'Q2', 'Q3', 'Q4'] as const;

export const FIELD_LIMITS = {
  id: 128,
  internalCode: 32,
  taxCode: 32,
  companyName: 200,
  businessType: 160,
  shortNote: 500,
  longNote: 1000,
  taskTitle: 300,
  taskDesc: 2000,
  taskNote: 1500,
  displayName: 120,
  shortName: 40,
  url: 500,
  username: 160,
  password: 200,
  pinCode: 64,
  summary: 600,
};

export function clampStr(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

export interface AppAccount {
  id: string;
  username: string;
  displayName: string;
  shortName: string;
  title: string;
  department: string;
  role: UserRole;
  passwordHash: string;
  salt: string;
  isSystemAdmin: boolean;
  active: boolean;
  workspaceId: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CreateAccountInput {
  username: string;
  passwordPlain: string;
  displayName: string;
  shortName: string;
  title?: string;
  department?: string;
  role: UserRole;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  staffId: string;
  active: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface StaffInvite {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  staffId: string;
  department: string;
  title: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface StaffMember {
  id: string;
  displayName: string;
  shortName: string;
  title: string;
  department: string;
  role: UserRole;
  linkedUid: string;
  active: boolean;
  workspaceId: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CompanyTaxTypeConfig {
  enabled: boolean;
  periodType: PeriodType;
}

export interface Company {
  id: string;
  orderIndex: number;
  internalCode: string;
  name: string;
  taxCode: string;
  entityType: EntityType;
  businessType: string;
  filingFrequency: FilingFrequency;
  assignedStaffId: string;
  assignedStaffName: string;
  performerNames?: string[];
  status: CompanyStatus;
  pauseFrom?: string;
  pauseTo?: string;
  contractEndedAt?: string;
  contractEndReason?: string;
  contractRenewedAt?: string;
  taxTypeConfigs?: Record<string, CompanyTaxTypeConfig>;
  hasLoan: boolean;
  loanDocStatus: LoanDocStatus;
  loanNote: string;
  debtReconciliationSent: boolean;
  debtNote: string;
  bankReviewNote: string;
  notes: string;
  workspaceId: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TaxType {
  id: string;
  code: string;
  name: string;
  defaultPeriodType: PeriodType;
  applyToAll: boolean;
  companyIds: string[];
  active: boolean;
  workspaceId: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TaxFiling {
  id: string;
  companyId: string;
  taxTypeId: string;
  year: number;
  periodType: PeriodType;
  periodKey: string;
  hasBangKe: boolean;
  hasToKhai: boolean;
  submittedPending: boolean;
  accepted: boolean;
  note: string;
  responsibleStaffName?: string;
  performerNames?: string[];
  updatedByName: string;
  workspaceId: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TaxDeadlineConfig {
  id: string;
  year: number;
  periodType: PeriodType;
  periodKey: string;
  dueDate: string; // YYYY-MM-DD
  note?: string;
}

export interface VietnamBank {
  id: string;
  shortName: string;
  fullName: string;
  binCode?: string;
  swiftCode?: string;
  colorHex: string;
  bgTint: string;
  isCustom?: boolean;
}

export interface BankAccount {
  id: string;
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
  workspaceId: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LoanAccount {
  id: string;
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
  workspaceId: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PortalPreset {
  id: string;
  label: string;
  category: PortalCategory;
  portalName: string;
  urlTemplate: string;
  colorHex: string;
  bgTint: string;
  note?: string;
  isCustom?: boolean;
}

export interface PortalCredential {
  id: string;
  companyId: string;
  category: PortalCategory;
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
  workspaceId: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DataEntryMonthCell {
  cm: number;
  km: number;
  mtt: number;
  dauRa: number;
  done: boolean;
  note: string;
  staffNames?: string[];
  responsibleName?: string;
}

export interface DataEntry {
  id: string;
  companyId: string;
  year: number;
  softwareMode: string;
  assignedStaffName: string;
  responsibleStaffName?: string;
  performerNames?: string[];
  lastCompletedMonth: number;
  months: Record<string, DataEntryMonthCell>;
  generalNote: string;
  workspaceId: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DailyTask {
  id: string;
  requestDate: string;
  dueDate: string;
  companyId: string;
  companyName: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignedToStaffId: string;
  assignedToUid: string;
  assignedToName: string;
  performerNames?: string[];
  assignedByUid: string;
  assignedByName: string;
  assigneeNote: string;
  attentionNote: string;
  attachmentCount: number;
  completedAt: string;
  workspaceId: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TaskAttachment {
  id: string;
  taskId: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  uploadedByUid: string;
  uploadedByName: string;
  createdAt: Timestamp;
}

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorName: string;
  module: ActivityModule;
  action: ActivityAction;
  companyId: string;
  companyName: string;
  summary: string;
  workspaceId: string;
  createdAt: Timestamp;
}

export interface AgencyContact {
  id: string;
  companyId: string;
  department: AgencyContactDepartment;
  roleLabel: string;
  fullName: string;
  phone: string;
  zaloName: string;
  zaloImageDataUrl: string;
  note: string;
  workspaceId: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface IntegrationApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  apiKey: string;
  scopes: string[];
  active: boolean;
  lastUsedAt?: string;
  createdAt: string;
}

export interface IntegrationWebhook {
  id: string;
  name: string;
  targetUrl: string;
  secret: string;
  events: string[];
  active: boolean;
  lastStatus?: string;
  lastTriggeredAt?: string;
}

export type NavSection =
  | 'dashboard'
  | 'companies'
  | 'tax'
  | 'banks'
  | 'portals'
  | 'data-entry'
  | 'tasks'
  | 'contacts'
  | 'logs'
  | 'staff'
  | 'postgres';
