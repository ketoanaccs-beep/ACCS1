import * as XLSX from 'xlsx';
import {
  AGENCY_CONTACT_DEPT_LABELS,
  AgencyContact,
  BankAccount,
  COMPANY_STATUS_LABELS,
  Company,
  DailyTask,
  DataEntry,
  LOAN_STATUS_LABELS,
  MONTHS_LIST,
  PORTAL_CATEGORY_LABELS,
  PortalCredential,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TaxFiling,
  TaxType,
} from '../types/models';

export interface CompanyExportBundle {
  company: Company;
  taxTypes: TaxType[];
  taxFilings: TaxFiling[];
  bankAccounts: BankAccount[];
  portals: PortalCredential[];
  dataEntries: DataEntry[];
  tasks: DailyTask[];
  agencyContacts?: AgencyContact[];
}

export function exportCompanyWorkbook(bundle: CompanyExportBundle) {
  const {
    company,
    taxTypes,
    taxFilings,
    bankAccounts,
    portals,
    dataEntries,
    tasks,
    agencyContacts = [],
  } = bundle;
  const wb = XLSX.utils.book_new();

  // 1. Thông tin chung
  const infoRows = [
    ['HỒ SƠ TỔNG HỢP CÔNG TY / HỘ KINH DOANH', ''],
    ['Ngày trích xuất', new Date().toLocaleString('vi-VN')],
    ['STT', company.orderIndex],
    ['Mã số công ty', company.internalCode],
    ['Tên công ty / Hộ KD', company.name],
    ['Mã số thuế', company.taxCode],
    ['Loại hình', company.entityType === 'DOANH_NGHIEP' ? 'Doanh nghiệp' : 'Hộ kinh doanh'],
    ['Hình thức kinh doanh', company.businessType],
    ['Kỳ kê khai mặc định', company.filingFrequency === 'THANG' ? 'Theo Tháng' : 'Theo Quý'],
    ['Nhân viên phụ trách', company.assignedStaffName || 'Chưa phân công'],
    ['Trạng thái hoạt động', COMPANY_STATUS_LABELS[company.status]],
    ['Hồ sơ vay', company.hasLoan ? LOAN_STATUS_LABELS[company.loanDocStatus] : 'Không vay'],
    ['Ghi chú hồ sơ vay', company.loanNote],
    ['Đối chiếu công nợ', company.debtReconciliationSent ? 'Đã gửi khách' : 'Chưa gửi khách'],
    ['Ghi chú đối chiếu công nợ', company.debtNote],
    ['Ghi chú kiểm tra ngân hàng', company.bankReviewNote],
    ['Ghi chú chung', company.notes],
  ];
  const wsInfo = XLSX.utils.aoa_to_sheet(infoRows);
  wsInfo['!cols'] = [{ wch: 28 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsInfo, 'ThongTinChung');

  // 2. Kê khai thuế
  const taxMap = new Map(taxTypes.map((t) => [t.id, t]));
  const taxRows = taxFilings
    .filter((f) => f.companyId === company.id)
    .map((f) => ({
      'Năm': f.year,
      'Loại kỳ': f.periodType === 'THANG' ? 'Tháng' : f.periodType === 'QUY' ? 'Quý' : 'Năm',
      'Kỳ kê khai': f.periodKey,
      'Loại tờ khai': taxMap.get(f.taxTypeId)?.name || f.taxTypeId,
      'Đã có bảng kê': f.hasBangKe ? 'Có' : 'Chưa',
      'Đã có tờ khai': f.hasToKhai ? 'Có' : 'Chưa',
      'Đã nộp chưa chấp nhận': f.submittedPending ? 'Có' : 'Không',
      'Đã chấp nhận': f.accepted ? 'Đã chấp nhận' : 'Chưa',
      'Ghi chú': f.note,
      'Người cập nhật': f.updatedByName,
    }));
  const wsTax = XLSX.utils.json_to_sheet(
    taxRows.length > 0 ? taxRows : [{ 'Thông báo': 'Chưa có dữ liệu kê khai thuế' }]
  );
  XLSX.utils.book_append_sheet(wb, wsTax, 'KeKhaiThue');

  // 3. Ngân hàng
  const bankRows = bankAccounts
    .filter((b) => b.companyId === company.id)
    .map((b) => ({
      'Năm': b.year,
      'Ngân hàng': b.bankName,
      'Số tài khoản': b.accountNumber,
      'Trạng thái TK': b.isClosed ? 'Đã đóng' : 'Đang hoạt động',
      'Khách gửi (số tháng)': b.clientSentMonths.length,
      'Các tháng khách đã gửi': b.clientSentMonths.join(', '),
      'NV đã nhập (số tháng)': b.enteredMonths.length,
      'Các tháng NV đã nhập': b.enteredMonths.join(', '),
      'Ghi chú': b.note,
    }));
  const wsBank = XLSX.utils.json_to_sheet(
    bankRows.length > 0 ? bankRows : [{ 'Thông báo': 'Chưa có tài khoản ngân hàng' }]
  );
  XLSX.utils.book_append_sheet(wb, wsBank, 'NganHang');

  // 4. Trang truy cập
  const portalRows = portals
    .filter((p) => p.companyId === company.id)
    .map((p) => ({
      'Nhóm trang': PORTAL_CATEGORY_LABELS[p.category],
      'Tên trang / Phần mềm': p.portalName,
      'Đường dẫn': p.url,
      'Tên đăng nhập': p.username,
      'Mật khẩu': p.password,
      'Mã PIN CKS': p.pinCode,
      'Phiên bản PM': p.softwareVersion,
      'Tên tệp dữ liệu': p.dataFileName,
      'Email / SĐT': p.contactInfo,
      'Ghi chú': p.note,
    }));
  const wsPortals = XLSX.utils.json_to_sheet(
    portalRows.length > 0 ? portalRows : [{ 'Thông báo': 'Chưa có thông tin trang truy cập' }]
  );
  XLSX.utils.book_append_sheet(wb, wsPortals, 'TrangTruyCap');

  // 5. Nhập liệu
  const entryRows: Record<string, string | number>[] = [];
  dataEntries
    .filter((e) => e.companyId === company.id)
    .forEach((entry) => {
      MONTHS_LIST.forEach((m) => {
        const cell = entry.months[m];
        if (cell) {
          entryRows.push({
            'Năm': entry.year,
            'Tháng': m,
            'Phiên bản PM': entry.softwareMode,
            'NV nhập liệu': entry.assignedStaffName,
            'HĐ Có mã (CM)': cell.cm,
            'HĐ Không mã (KM)': cell.km,
            'Máy tính tiền (MTT)': cell.mtt,
            'HĐ Đầu ra': cell.dauRa,
            'Hoàn thành': cell.done ? 'Đã nhập xong' : 'Chưa xong',
            'Ghi chú': cell.note,
          });
        }
      });
    });
  const wsEntry = XLSX.utils.json_to_sheet(
    entryRows.length > 0 ? entryRows : [{ 'Thông báo': 'Chưa có dữ liệu nhập liệu' }]
  );
  XLSX.utils.book_append_sheet(wb, wsEntry, 'NhapLieu');

  // 6. Công việc hằng ngày
  const taskRows = tasks
    .filter((t) => t.companyId === company.id)
    .map((t) => ({
      'Ngày yêu cầu': t.requestDate,
      'Hạn xử lý': t.dueDate,
      'Công việc cần xử lý': t.title,
      'Mô tả chi tiết': t.description,
      'Mức ưu tiên': TASK_PRIORITY_LABELS[t.priority],
      'Trạng thái': TASK_STATUS_LABELS[t.status],
      'Người nhận việc': t.assignedToName,
      'Người giao việc': t.assignedByName,
      'Ghi chú người nhận': t.assigneeNote,
      'Nội dung cần chú ý': t.attentionNote,
      'Số ảnh đính kèm': t.attachmentCount,
    }));
  const wsTasks = XLSX.utils.json_to_sheet(
    taskRows.length > 0 ? taskRows : [{ 'Thông báo': 'Chưa có công việc phát sinh' }]
  );
  XLSX.utils.book_append_sheet(wb, wsTasks, 'CongViec');

  // 7. Cán bộ quản lý & Người hướng dẫn (Thuế, BHXH, HĐĐT, Ngân hàng...)
  const contactRows = agencyContacts
    .filter((ct) => ct.companyId === company.id)
    .map((ct) => ({
      'Bộ phận / Cơ quan': AGENCY_CONTACT_DEPT_LABELS[ct.department],
      'Chức vụ / Vai trò': ct.roleLabel,
      'Họ và tên': ct.fullName,
      'Số điện thoại': ct.phone,
      'Tên Zalo': ct.zaloName,
      'Ảnh Zalo': ct.zaloImageDataUrl ? 'Có ảnh đính kèm trong ứng dụng' : 'Không',
      'Ghi chú': ct.note,
    }));
  const wsContacts = XLSX.utils.json_to_sheet(
    contactRows.length > 0
      ? contactRows
      : [{ 'Thông báo': 'Chưa có thông tin cán bộ quản lý / người hướng dẫn' }]
  );
  XLSX.utils.book_append_sheet(wb, wsContacts, 'CanBoQuanLy');

  const safeCode = (company.internalCode || 'CTY').replace(/[^a-zA-Z0-9_-]/g, '');
  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `HoSo_${safeCode}_${dateStr}.xlsx`);
}

export function exportCompanyListWorkbook(companies: Company[]) {
  const wb = XLSX.utils.book_new();
  const rows = companies.map((c) => ({
    'STT': c.orderIndex,
    'Mã số công ty': c.internalCode,
    'Tên công ty / Hộ KD': c.name,
    'Mã số thuế': c.taxCode,
    'Loại hình': c.entityType === 'DOANH_NGHIEP' ? 'Doanh nghiệp' : 'Hộ kinh doanh',
    'Ngành nghề': c.businessType,
    'Kỳ kê khai': c.filingFrequency === 'THANG' ? 'Theo tháng' : 'Theo quý',
    'NV phụ trách': c.assignedStaffName,
    'Trạng thái': COMPANY_STATUS_LABELS[c.status],
    'Có vay': c.hasLoan ? 'Có' : 'Không',
    'Hồ sơ vay': LOAN_STATUS_LABELS[c.loanDocStatus],
    'Đối chiếu công nợ': c.debtReconciliationSent ? 'Đã gửi' : 'Chưa gửi',
    'Ghi chú': c.notes,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'DanhSachCongTy');
  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `DanhSach_CongTy_${dateStr}.xlsx`);
}
